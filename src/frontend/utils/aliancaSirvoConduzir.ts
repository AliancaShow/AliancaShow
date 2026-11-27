// ----- AliançaShow · conduzir o BLOCO do Sirvo: o módulo de ação único (revisão 27/nov, 03#10 e 03#11, arquitetura 4) -----
//
// Encerrar o bloco no ar, desfazer (30 s), ajustar a duração e iniciar/encerrar/reabrir o culto. AliancaBlocoVivo, SirvoConduzir,
// SirvoBlocoConduzir e o avanço sugerido da SirvoProjetoFaixa chamam daqui e só desenham. A regra está em aliancaSirvoConduzirLogica.ts.
// O Show pede, o Sirvo decide, o resultado chega pelo roteiro: nada aqui muda o roteiro antes da resposta.
// Falha nunca calada: toda recusa vira aviso (newToast).
// Este arquivo NÃO entra no fecho da janela de saída: só componentes da janela principal o importam. Nada assina store no nível do módulo.
import { get, writable } from "svelte/store"
import { newToast } from "./common"
import { pedirAoSirvo, porQueNaoConduz, sirvoRoteiro, type FuncaoDeEscrita, type RespostaPedido } from "./aliancaSirvo"
import { cultoZeraDesfazer, DESFAZER_MS, novaDuracao, planoDesfazer, planoEncerrar, resultadoDesfazer, resultadoEncerrar, type BlocoConduzir, type Encerrado, type RoteiroConduzir } from "./aliancaSirvoConduzirLogica"

/** o último bloco que ESTE Show encerrou: o "Desfazer" vive 30 s, mesmo se o operador trocar de projeto e voltar */
export const ultimoEncerrado = writable<Encerrado | null>(null)

/** os blocos que têm a linha AO VIVO desenhada no roteiro agora (AliancaBlocoVivo se registra): decide quem mostra os controles */
export const blocosVivosNaTela = writable<string[]>([])
export function registrarBlocoVivo(blocoId: string): () => void {
    blocosVivosNaTela.update((l) => [...l, blocoId])
    return () =>
        blocosVivosNaTela.update((l) => {
            const i = l.indexOf(blocoId)
            return i < 0 ? l : [...l.slice(0, i), ...l.slice(i + 1)]
        })
}

/** o avanço sugerido da faixa também oferece o Desfazer (quando encerra um bloco só) */
export function marcarEncerrado(blocoId: string, titulo: string) {
    ultimoEncerrado.set({ blocoId, titulo, ate: Date.now() + DESFAZER_MS })
}

async function pedir(funcao: FuncaoDeEscrita, args: { [key: string]: any }): Promise<RespostaPedido> {
    const res = await pedirAoSirvo(funcao, args)
    if (!res.ok) newToast(res.mensagem || "O Sirvo não aceitou.")
    return res
}

const roteiroAgora = () => get(sirvoRoteiro) as RoteiroConduzir | null

/**
 * Encerra o bloco no ar. `bloco` é o que o operador VIU ao tocar: capturado antes do pedido, nunca relido depois do await.
 * Devolve true quando o Sirvo encerrou (o Desfazer fica valendo).
 */
export async function encerrarBloco(bloco: BlocoConduzir | null): Promise<boolean> {
    const r = roteiroAgora()
    const plano = planoEncerrar(r, bloco, porQueNaoConduz())
    if (!plano.pedir) {
        if (plano.motivo) newToast(plano.motivo)
        return false
    }
    const alvo = { id: bloco!.id, titulo: bloco!.titulo }
    const res = await pedirAoSirvo("show_avancar", plano.args)
    const fim = resultadoEncerrar(alvo, res, Date.now())
    if (fim.aviso) newToast(fim.aviso)
    if (fim.encerrado) ultimoEncerrado.set(fim.encerrado)
    return !!fim.encerrado
}

/** Desfaz o último bloco encerrado por este Show. O Desfazer só some no ok; na falha fica e o erro aparece. */
export async function desfazerUltimo(): Promise<boolean> {
    const d = get(ultimoEncerrado)
    const plano = planoDesfazer(d, roteiroAgora(), porQueNaoConduz())
    if (plano.acao === "nada") {
        if (plano.motivo) newToast(plano.motivo)
        return false
    }
    if (plano.acao === "limpar") {
        ultimoEncerrado.set(null)
        return false
    }
    const res = await pedirAoSirvo("show_desfazer_bloco", plano.args)
    const fim = resultadoDesfazer(d!, res, get(ultimoEncerrado))
    if (fim.aviso) newToast(fim.aviso)
    if (fim.zerar) ultimoEncerrado.set(null)
    return res.ok
}

/** −5/−1/+1/+5 min na duração do bloco (0 a 600) */
export function ajustarDuracao(blocoId: string, base: number, delta: number) {
    const novo = novaDuracao(base, delta)
    if (novo === null) return
    pedir("show_ajustar_duracao", { p_bloco: blocoId, p_base: base, p_novo: novo })
}

/** iniciar, encerrar ou reabrir o CULTO; iniciar/encerrar apagam o Desfazer de bloco, só depois do ok */
export async function conduzirCulto(funcao: "show_iniciar" | "show_encerrar" | "show_reabrir"): Promise<boolean> {
    const r = roteiroAgora()
    const motivo = porQueNaoConduz()
    if (motivo) {
        newToast(motivo)
        return false
    }
    if (!r) return false
    const res = await pedir(funcao, { p_event: r.event_id })
    if (res.ok && cultoZeraDesfazer(funcao)) ultimoEncerrado.set(null)
    return res.ok
}
