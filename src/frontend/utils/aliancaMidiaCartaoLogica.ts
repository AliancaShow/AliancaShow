// Rodada da cabine 18/nov, C1: o cartao de midia da biblioteca. Pura (sem store, sem DOM): o que o clique faz e como a duracao aparece.

import { CLIQUE_MIDIA_MS } from "./aliancaToqueLogica"

/** o clique repetido no MESMO cartao dentro desta janela e ignorado (decisao do dono: 0,7 s; so o cartao de midia, o resto de Mostrar segue com a trava de 400 ms) */
export const TRAVA_CARTAO_MS = CLIQUE_MIDIA_MS

/** `72` -> `1:12`; `3725` -> `1:02:05`; sem duracao valida -> "" (imagem e video que ainda nao leu nao mostram selo) */
export function formatarDuracao(segundos: number | null | undefined): string {
    if (typeof segundos !== "number" || !Number.isFinite(segundos) || segundos <= 0) return ""
    const total = Math.round(segundos)
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    const dois = (n: number) => String(n).padStart(2, "0")
    return h > 0 ? `${h}:${dois(m)}:${dois(s)}` : `${m}:${dois(s)}`
}

export type AcaoDoClique = "ao-ar" | "reiniciar" | "nada"

/**
 * O que o clique no THUMB faz. Midia ja no ar: video REINICIA (nunca limpa: limpar com um clique foi o acidente de 09/ago do Sirvo); imagem ja no ar nao
 * tem o que reiniciar, entao nao faz nada. Arquivo que sumiu nunca vai ao ar. Fora da trava de 700 ms (quem chama engole o repetido).
 */
export function acaoDoClique(e: { noAr: boolean; falta: boolean; tipo: string }): AcaoDoClique {
    if (e.falta) return "nada"
    if (e.noAr) return e.tipo === "video" ? "reiniciar" : "nada"
    return "ao-ar"
}

/** estados que o cartao desenha (um so vence; a ordem e a prioridade: arquivo sumido > no ar > trava) */
export function estadoDoCartao(e: { falta: boolean; noAr: boolean; trava: boolean }): "falta" | "ar" | "trava" | "repouso" {
    if (e.falta) return "falta"
    if (e.noAr) return "ar"
    if (e.trava) return "trava"
    return "repouso"
}

/**
 * cache de duracao por arquivo: uma leitura por caminho, mesmo com varios cartoes pedindo ao mesmo tempo; no maximo `limite` leituras em curso.
 * Leva 33 (I3a): `desistir(caminho)` tira da fila o pedido AINDA NAO INICIADO (o cartao saiu da tela) e o resolve com 0, sem guardar; o que ja
 * esta lendo termina normalmente.
 */
export function criarCacheDeDuracao(ler: (caminho: string) => Promise<number>, limite = 2) {
    const prontos = new Map<string, number>()
    const emCurso = new Map<string, Promise<number>>()
    const fila: { caminho: string; iniciar: () => void; desistir: () => void }[] = []
    // quantos ainda esperam cada pedido em curso (cartoes, o centro): so quando o ultimo desiste o pedido sai da fila
    const interessados = new Map<string, number>()
    let rodando = 0
    const proximo = () => {
        while (rodando < limite && fila.length) fila.shift()!.iniciar()
    }
    return {
        /** o que ja se sabe (0 = ainda nao leu) */
        sabida: (caminho: string): number => prontos.get(caminho) || 0,
        pedir(caminho: string): Promise<number> {
            if (prontos.has(caminho)) return Promise.resolve(prontos.get(caminho)!)
            const feita = emCurso.get(caminho)
            if (feita) {
                interessados.set(caminho, (interessados.get(caminho) || 0) + 1)
                return feita
            }
            interessados.set(caminho, 1)
            const p = new Promise<number>((resolve) => {
                fila.push({
                    caminho,
                    iniciar: () => {
                        rodando++
                        ler(caminho)
                            .catch(() => 0)
                            .then((d) => {
                                const v = Number.isFinite(d) && d > 0 ? d : 0
                                // duracao 0 (nao leu) nao entra no cache: o proximo pedido tenta de novo
                                if (v > 0) prontos.set(caminho, v)
                                emCurso.delete(caminho)
                                interessados.delete(caminho)
                                rodando--
                                resolve(v)
                                proximo()
                            })
                    },
                    desistir: () => {
                        emCurso.delete(caminho)
                        interessados.delete(caminho)
                        resolve(0)
                    }
                })
                proximo()
            })
            emCurso.set(caminho, p)
            return p
        },
        /** um interessado a menos; quando ninguem mais espera, o pedido ainda na fila sai dela e resolve 0 (em leitura, segue) */
        desistir(caminho: string): void {
            const n = interessados.get(caminho) || 0
            if (n > 1) return void interessados.set(caminho, n - 1)
            const i = fila.findIndex((f) => f.caminho === caminho)
            if (i < 0) return
            const [f] = fila.splice(i, 1)
            f.desistir()
        },
        _lidos: () => prontos.size
    }
}

/**
 * Teste real do vídeo na cabine (24/nov): até 1080p o telão não perde quadro; um arquivo 4K satura o decodificador da RX 580 e trava.
 * Selo de AVISO (não bloqueia, pedido do André): vídeo maior que 1920×1080 (em pé ou deitado). null = dentro do recomendado ou ainda não lido.
 */
export function resolucaoAcimaDoRecomendado(largura: number, altura: number): { rotulo: string; dica: string } | null {
    const maior = Math.max(largura || 0, altura || 0)
    const menor = Math.min(largura || 0, altura || 0)
    if (!maior || (maior <= 1920 && menor <= 1080)) return null
    const rotulo = maior >= 7680 ? "8K" : maior >= 5760 ? "6K" : maior >= 3840 ? "4K" : maior >= 2560 ? "2.5K" : "HD+"
    return { rotulo, dica: `Vídeo ${largura}×${altura}, acima de 1080p: pode travar o telão. Prefira uma versão em 1080p.` }
}
