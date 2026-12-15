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

// ----- a origem do fechar: o primeiro passo ganha; os seguintes entram no caminho -----

let origem = ""
const caminho: string[] = []
export function marcarFechar(passo: string) {
    try {
        if (!origem) origem = passo
        if (caminho.length < 20 && caminho[caminho.length - 1] !== passo) caminho.push(passo)
    } catch {
        // idem
    }
}
export function origemDoFechar(): { origem: string; caminho: string[] } {
    return { origem, caminho: [...caminho] }
}

// ----- a janela principal sem tela (render-process-gone): o X fecha direto, sem pedir ao renderer morto -----

let principalSemTela = false
export function definirPrincipalSemTela(v: boolean) {
    principalSemTela = v
}
export function principalEstaSemTela(): boolean {
    return principalSemTela
}

// ----- saida "de vez" (app.exit sem before-quit/quit): o registro grava o fim antes -----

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

// ----- erros engolidos pelo ERROR_FILTER (contagem; o registro le) -----

let aoFiltrar: ((padrao: string, mensagem: string) => void) | null = null
export function quandoFiltrarErro(fn: ((padrao: string, mensagem: string) => void) | null) {
    aoFiltrar = fn
}
export function erroFiltrado(padrao: string, mensagem: string) {
    try {
        aoFiltrar?.(padrao, mensagem)
    } catch {
        // idem
    }
}

/** so testes */
export function _zerarMigalhas() {
    anel.limpar()
    ultima = ""
    origem = ""
    caminho.length = 0
    principalSemTela = false
    aoSairDeVez = null
    aoFiltrar = null
}
