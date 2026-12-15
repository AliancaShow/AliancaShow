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
import { cultoZeraDesfazer, DESFAZER_MS, novaDuracao, planoArrastarBloco, planoDesfazer, planoEncerrar, planoMoverBloco, resultadoDesfazer, resultadoEncerrar, textoDoMovido, type BlocoConduzir, type ContextoMover, type Encerrado, type PlanoMover, type RoteiroConduzir } from "./aliancaSirvoConduzirLogica"
import { activeProject, projects } from "../stores"
import { sirvoMontagem } from "./aliancaSirvoMontar"
import { ordemDoSirvoNoProjeto } from "./aliancaRoteiroBlocosLogica"
import { falhaAlta } from "./aliancaFalha"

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
    pedir("show_ajustar_duracao", {
        p_bloco: blocoId,
        p_base: base,
        p_novo: novo
    })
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

// ----- leva J (roteiro, André 14/dez): mover um bloco do Sirvo (botão direito, arrasto do cabeçalho e o painel Conduzir) -----
// A regra é a de aliancaSirvoConduzirLogica (planoMoverBloco / planoArrastarBloco). O "pedindo ao Sirvo…" dura até a ordem que o Show
// pediu aparecer no roteiro (AliancaRoteiro chama `conferirPedidoMover` a cada mudança da lista); se em 8 s não aparecer, aviso alto.
// Revisão B7: eram 3 s, falso alarme numa rede lenta (pedido → buscar o roteiro → montar); o caminho normal leva menos de 2 s.
export const ESPERA_DA_ORDEM_MS = 8000

/** o pedido de mover que ainda espera a ordem nova chegar ao projeto */
export const pedidoMover = writable<{
    blocoId: string
    ordem: string[]
    vez: number
} | null>(null)
let vez = 0

/** o bloco que está sendo arrastado pelo cabeçalho (o roteiro desenha os alvos e barra o resto) */
export const arrastandoBloco = writable<string | null>(null)

function contextoMover(): ContextoMover {
    const aberto = get(activeProject)
    const projeto: any = aberto ? (get(projects) as any)[aberto] : null
    return {
        r: roteiroAgora(),
        visivel: ordemDoSirvoNoProjeto(projeto?.shows || []),
        pendencia: get(sirvoMontagem),
        eventoDoProjeto: projeto?.sirvo?.eventId || null,
        motivo: porQueNaoConduz(),
        pedindo: !!get(pedidoMover)
    }
}

/** a ordem visível chegou à que foi pedida? então o "pedindo ao Sirvo…" acaba */
export function conferirPedidoMover(visivel: string[]) {
    const p = get(pedidoMover)
    if (p && visivel.join("\n") === p.ordem.join("\n")) pedidoMover.set(null)
}

async function executarMover(plano: PlanoMover): Promise<boolean> {
    if ("nada" in plano) return false
    if ("recusa" in plano) {
        newToast(plano.recusa)
        return false
    }
    const antes = roteiroAgora()?.blocos.map((b) => b.id) || []
    const minha = ++vez
    pedidoMover.set({
        blocoId: plano.args.p_bloco,
        ordem: plano.ordem,
        vez: minha
    })
    const res = await pedirAoSirvo("show_mover_bloco", plano.args)
    if (!res.ok) {
        if (get(pedidoMover)?.vez === minha) pedidoMover.set(null)
        newToast(res.mensagem || "O Sirvo não aceitou.")
        return false
    }
    newToast(textoDoMovido(plano.titulo, antes, plano.ordem, plano.args.p_bloco))
    // a ordem pode já ter chegado (a montagem roda logo depois do roteiro); senão espera até 3 s
    const aberto = get(activeProject)
    conferirPedidoMover(ordemDoSirvoNoProjeto(((aberto && (get(projects) as any)[aberto]?.shows) || []) as any[]))
    setTimeout(() => {
        if (get(pedidoMover)?.vez !== minha) return
        pedidoMover.set(null)
        falhaAlta("sirvo-mover", `a ordem nova do Sirvo nao chegou ao roteiro em ${ESPERA_DA_ORDEM_MS} ms`)
        newToast("O Sirvo aceitou, mas a ordem nova não chegou ao roteiro. Confira a faixa acima.")
    }, ESPERA_DA_ORDEM_MS)
    return true
}

/** "Subir no roteiro" / "Descer no roteiro" (botão direito e painel Conduzir) */
export function moverBlocoNoSirvo(blocoId: string, sentido: "subir" | "descer"): Promise<boolean> {
    return executarMover(planoMoverBloco(contextoMover(), blocoId, sentido))
}

/** soltar o cabeçalho arrastado antes/depois de outro cabeçalho do Sirvo */
export function arrastarBlocoNoSirvo(blocoId: string, alvoId: string, lado: "antes" | "depois"): Promise<boolean> {
    return executarMover(planoArrastarBloco(contextoMover(), blocoId, alvoId, lado))
}
