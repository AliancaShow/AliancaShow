// ----- AliançaShow · leva E (E1, culto de 6/dez): a fila de miniaturas SERIAL de verdade -----
// Antes o `working` estava comentado: importar N vídeos disparava N decodificações de uma vez na janela principal (com vídeo no ar, a GPU
// estrangulava). Aqui: no máximo `limite` gerações ao mesmo tempo; cada uma tem teto (`teto` ms) e, se não terminar, libera a vaga e segue.
// O fim é idempotente por geração (um SAVE_IMAGE atrasado depois do teto não solta uma segunda vaga). Quem pede espera a conclusão DAQUELE item
// (uma Promise por id), não um tempo fixo. Uma falha fica lembrada por `memoriaDeFalha` ms (o cartão que volta à vista não refila o arquivo
// quebrado toda vez). Pura (sem electron): os relógios entram por parâmetro, para o vitest.

export type ResultadoDaMiniatura = { ok: boolean }

type Relogio = { agora: () => number; agendar: (fn: () => void, ms: number) => any; cancelar: (t: any) => void }

export function criarFilaDeMiniaturas<T>(e: { limite?: number; teto?: number; memoriaDeFalha?: number; gerar: (id: string, item: T) => void; relogio?: Partial<Relogio> }) {
    const limite = Math.max(1, e.limite ?? 1)
    const teto = e.teto ?? 15000
    const memoriaDeFalha = e.memoriaDeFalha ?? 5 * 60 * 1000
    const relogio: Relogio = { agora: () => Date.now(), agendar: (fn, ms) => setTimeout(fn, ms), cancelar: (t) => clearTimeout(t), ...(e.relogio || {}) }

    const espera: { id: string; item: T }[] = []
    const trabalhando = new Map<string, { tetoT: any }>()
    const promessas = new Map<string, { promessa: Promise<ResultadoDaMiniatura>; resolver: (r: ResultadoDaMiniatura) => void }>()
    const falhas = new Map<string, number>()

    function proximo() {
        while (trabalhando.size < limite && espera.length) {
            const { id, item } = espera.shift()!
            const tetoT = relogio.agendar(() => terminou(id, false), teto)
            trabalhando.set(id, { tetoT })
            try {
                e.gerar(id, item)
            } catch {
                terminou(id, false)
            }
        }
    }

    /** pede a miniatura `id`; um pedido do mesmo id que já está na fila ou gerando devolve a mesma Promise */
    function pedir(id: string, item: T): Promise<ResultadoDaMiniatura> {
        const ja = promessas.get(id)
        if (ja) return ja.promessa
        const falhou = falhas.get(id)
        if (falhou !== undefined) {
            if (relogio.agora() - falhou < memoriaDeFalha) return Promise.resolve({ ok: false })
            falhas.delete(id)
        }
        let resolver: (r: ResultadoDaMiniatura) => void = () => {}
        const promessa = new Promise<ResultadoDaMiniatura>((r) => (resolver = r))
        promessas.set(id, { promessa, resolver })
        espera.push({ id, item })
        proximo()
        return promessa
    }

    /** a geração `id` terminou (ok ou não). Idempotente: só vale para quem está gerando agora; o resto é ignorado */
    function terminou(id: string, ok: boolean): boolean {
        const t = trabalhando.get(id)
        if (!t) return false
        relogio.cancelar(t.tetoT)
        trabalhando.delete(id)
        if (ok) falhas.delete(id)
        else falhas.set(id, relogio.agora())
        const p = promessas.get(id)
        promessas.delete(id)
        p?.resolver({ ok })
        proximo()
        return true
    }

    return {
        pedir,
        terminou,
        /** está na fila ou gerando */
        pendente: (id: string) => promessas.has(id),
        get gerando() {
            return trabalhando.size
        },
        get esperando() {
            return espera.length
        }
    }
}
