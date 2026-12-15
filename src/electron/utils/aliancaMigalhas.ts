// Leva K (registro de queda): as "migalhas" do processo principal e a origem do fechar. So memoria: deixar uma migalha custa um push num anel
// (nada de disco). Quem grava e a batida de aliancaRegistroQueda.ts (a cada 15 s). Este modulo nao importa electron nem nada do app, para
// que close.ts, save.ts, talk.ts e os outros possam chamar sem arrastar dependencias (nem para os testes deles).
// Regra: so ids e nomes de shows e de fontes. Nunca letra, nunca texto de slide, nunca dado pessoal.
import { Anel, curto, MIGALHAS_MAX, type Migalha } from "./aliancaRegistroQuedaLogica"

const anel = new Anel<Migalha>(MIGALHAS_MAX)
let ultima = ""

/** deixa uma migalha (tipo curto + detalhe curto). A mesma repetida em seguida nao entra de novo. Nunca lanca */
export function migalha(t: string, d?: unknown) {
    try {
        const det = d === undefined ? undefined : curto(d)
        const chave = t + "|" + (det ?? "")
        if (chave === ultima) return
        ultima = chave
        anel.empurrar(det === undefined ? { em: Date.now(), t } : { em: Date.now(), t, d: det })
    } catch {
        // migalha nunca derruba quem chamou
    }
}

export function migalhas(): Migalha[] {
    return anel.lista()
}

// ----- o fechar -----
// PEDIDO (o X): o renderer ainda pode perguntar e o operador cancelar. Fica so na memoria; vira a origem se o fechar for confirmado em ate
// PEDIDO_VALE_MS, e sai no cancelar (JanelaSair).
// MARCA (closeMain, exitApp, saveAndClose, sistema, before-quit, quit, exit...): o fechar vai acontecer. A primeira marca grava "fechando" no
// sessao.json na hora (uma gravacao pequena e sincrona por fechamento); uma marca do sistema grava de novo (desligamento = registro neutro).

export const PEDIDO_VALE_MS = 120_000
let pedido: { passo: string; em: number } | null = null
let origem = ""
const caminho: string[] = []
let aoMarcar: ((passo: string) => void) | null = null

export function quandoMarcarFechar(fn: ((passo: string) => void) | null) {
    aoMarcar = fn
}

/** o X: um pedido de fechar que o operador ainda pode cancelar */
export function pedidoDeFechar(passo: string) {
    try {
        pedido = { passo, em: Date.now() }
        migalha("pedido-fechar", passo)
    } catch {
        // idem
    }
}

/** o operador cancelou o fechar (JanelaSair): o pedido sai */
export function cancelarFechar() {
    if (!pedido) return
    migalha("fechar-cancelado", pedido.passo)
    pedido = null
}

/** o fechar vai acontecer: a primeira marca define a origem (o pedido recente, se houver) */
export function marcarFechar(passo: string) {
    try {
        const primeira = !origem
        if (primeira) {
            const p = pedido && Date.now() - pedido.em <= PEDIDO_VALE_MS ? pedido.passo : ""
            origem = p || passo
            if (p) caminho.push(p)
            pedido = null
        }
        if (caminho.length < 20 && caminho[caminho.length - 1] !== passo) caminho.push(passo)
        if (primeira || passo.startsWith("sistema:")) aoMarcar?.(passo)
    } catch {
        // idem
    }
}
export function origemDoFechar(): { origem: string; caminho: string[]; pedido?: string } {
    return pedido ? { origem, caminho: [...caminho], pedido: pedido.passo } : { origem, caminho: [...caminho] }
}
/** ha um fechar confirmado em andamento */
export function fechandoDeVerdade(): boolean {
    return !!origem
}

// ----- saida "de vez" (app.exit): o registro grava o fim antes -----

let aoSairDeVez: ((passo: string) => void) | null = null
export function quandoSairDeVez(fn: ((passo: string) => void) | null) {
    aoSairDeVez = fn
}
/** chame logo antes de app.exit(): grava "fechou" de forma sincrona. Nunca lanca */
export function vaiSairDeVez(passo: string) {
    try {
        marcarFechar(passo)
        aoSairDeVez?.(passo)
    } catch {
        // idem
    }
}

/** so testes */
export function _zerarMigalhas() {
    anel.limpar()
    ultima = ""
    pedido = null
    origem = ""
    caminho.length = 0
    aoSairDeVez = null
    aoMarcar = null
}
