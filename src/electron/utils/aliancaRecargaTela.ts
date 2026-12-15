// Leva K (recarregar a tela sem apagar o telao). Quando a tela principal cai, as saidas seguem no ar (cada uma no proprio processo), mas a tela
// recarregada fazia a PARTIDA de novo: mandava as lojas vazias para as saidas (o telao apagava em ~5 s) e recriava as janelas escondidas
// (restartOutputs). Agora:
//   1. o principal guarda o retrato da ultima mensagem OUTPUTS da tela (o `outputs` com o `out` = o que esta no ar);
//   2. "Recarregar a tela" liga a BARREIRA (as mensagens do canal OUTPUT que vem da tela principal nao chegam as saidas) e recarrega com a
//      marca #alianca-recarga no endereco (updateSettings pula a partida das saidas: nada de CREATE nem de ligar o telao);
//   3. a tela recarregada pede o retrato (CANAL_RECARGA_PEDIR), poe nas lojas dela e avisa (CANAL_RECARGA_PRONTA): so entao a barreira cai.
// A barreira NUNCA fica fechada calada: sem PRONTA nenhum em 30 s (a tela nao montou o gancho, travou, ou recarregou sem a marca) o principal
// abre uma caixa nativa (nao depende da tela) com "Retomar o telão" / "Deixar como está". Se a tela respondeu que nao conseguiu, ela mesma ja
// mostrou o aviso fixo com "Retomar o telão" (CANAL_RECARGA_LIBERAR). Sem barreira (o ouvinte do OUTPUT nao foi achado): recarrega como antes e
// quem chama diz alto que o telao pode apagar.
import { dialog, ipcMain, type BrowserWindow, type IpcMainEvent } from "electron"
import { OUTPUT } from "../../types/Channels"
import { OutputHelper } from "../output/OutputHelper"
import { dadosDaRecarga, detalheDaCaixaBarreira, TEXTO_CAIXA_BARREIRA, urlDeRecarga, type SaidaViva } from "./aliancaRecargaTelaLogica"

export const CANAL_RECARGA_PEDIR = "ALIANCA_RECARGA_PEDIR"
export const CANAL_RECARGA_DADOS = "ALIANCA_RECARGA_DADOS"
export const CANAL_RECARGA_PRONTA = "ALIANCA_RECARGA_PRONTA"
export const CANAL_RECARGA_LIBERAR = "ALIANCA_RECARGA_LIBERAR"
/** sem PRONTA da tela neste tempo: registra e abre a caixa nativa (a tela tem o proprio prazo de 25 s, que termina em aviso alto) */
export const RECARGA_SEM_RESPOSTA_MS = 30_000

type Registrar = (evento: string, dados?: Record<string, unknown>) => void
type Principal = () => BrowserWindow | null | undefined

let principal: Principal = () => null
let registrar: Registrar = () => {}
let ligada = false
let temBarreira = false
let barreira = false
let barradas = 0
let respondeu = false
let saidaPediuDados = false
let retrato: Record<string, unknown> | null = null
let semResposta: NodeJS.Timeout | null = null
let caixaAberta = false

function daPrincipal(e: IpcMainEvent | undefined): boolean {
    try {
        const p = principal()
        return !!p && !p.isDestroyed() && !!e?.sender && e.sender.id === p.webContents.id
    } catch {
        return false
    }
}

function desconectada(id: string): boolean {
    try {
        // carregado so aqui (o modulo dos monitores arrasta o `screen` do electron): falhou = nao sabe = false
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        return !!require("../output/aliancaMonitorSaida").estaDesconectada(id)
    } catch {
        return false
    }
}

function saidasVivas(): SaidaViva[] {
    try {
        return OutputHelper.getAllOutputs()
            .filter((o: any) => o?.window && !o.window.isDestroyed())
            .map((o: any) => ({ id: String(o.id), visivel: !!o.window.isVisible() && !o.window.webContents.isCrashed(), invisivel: !!o.invisible, desconectada: desconectada(String(o.id)) }))
    } catch {
        return []
    }
}

function soltarBarreira(motivo: string) {
    if (!barreira) return
    barreira = false
    if (semResposta) clearTimeout(semResposta)
    semResposta = null
    registrar("recarga-barreira-solta", { motivo, barradas })
}

/** a caixa nativa dos 30 s: nao depende da tela (nem do AliancaAvisos nem do window.api) */
function caixaDaBarreira() {
    if (caixaAberta || !barreira) return
    const win = principal()
    caixaAberta = true
    const opcoes = {
        type: "warning" as const,
        title: "AliançaShow",
        message: TEXTO_CAIXA_BARREIRA,
        detail: detalheDaCaixaBarreira(RECARGA_SEM_RESPOSTA_MS / 1000),
        buttons: ["Retomar o telão", "Deixar como está"],
        defaultId: 1,
        cancelId: 1,
        noLink: true
    }
    const p = win && !win.isDestroyed() ? dialog.showMessageBox(win, opcoes) : dialog.showMessageBox(opcoes)
    p.then(({ response }) => {
        caixaAberta = false
        registrar("recarga-caixa", { resposta: response === 0 ? "retomar" : "deixar", barreira })
        if (response === 0) soltarBarreira("o operador pediu Retomar o telão (caixa)")
    }).catch((e: unknown) => {
        caixaAberta = false
        registrar("recarga-caixa-falhou", { erro: String((e as any)?.message || e) })
    })
}

/**
 * Uma vez, depois do ready (o index.ts ja ligou `ipcMain.on(OUTPUT, OutputHelper.receiveOutput)` no topo). Troca esse ouvinte por um embrulho
 * que guarda o retrato e respeita a barreira; o resto do canal segue igual. Devolve se a barreira existe.
 */
export function ligarRecargaDaTela(o: { principal: Principal; registrar: Registrar }): boolean {
    if (ligada) return temBarreira
    ligada = true
    principal = o.principal
    registrar = o.registrar
    const original = ipcMain.listeners(OUTPUT).find((f) => f === (OutputHelper as any).receiveOutput) as ((e: IpcMainEvent, ...a: any[]) => void) | undefined
    if (!original) {
        registrar("recarga-sem-barreira", { motivo: "o ouvinte do canal OUTPUT nao foi achado" })
    } else {
        const embrulho = (e: IpcMainEvent, msg: any, ...resto: any[]) => {
            const daTela = daPrincipal(e)
            if (daTela && barreira) {
                barradas++
                return
            }
            // uma saida recarregada (vigia) durante a barreira pediu os dados a uma tela morta: a tela reconectada manda tudo de novo
            if (!daTela && barreira && msg?.channel === "REQUEST_DATA_MAIN") saidaPediuDados = true
            if (daTela && msg?.channel === "OUTPUTS" && msg.data && typeof msg.data === "object") retrato = msg.data
            return original(e, msg, ...resto)
        }
        ipcMain.removeListener(OUTPUT, original)
        ipcMain.on(OUTPUT, embrulho)
        temBarreira = true
    }

    ipcMain.on(CANAL_RECARGA_PEDIR, (e: IpcMainEvent) => {
        if (!daPrincipal(e)) return
        const d = barreira ? dadosDaRecarga(retrato, saidasVivas(), saidaPediuDados) : ({ ok: false, motivo: "não há recarga em curso" } as const)
        registrar("recarga-pedido", { ok: d.ok, ...(d.ok ? { saidas: d.estados, reenviarTudo: d.reenviarTudo } : { motivo: d.motivo }) })
        e.sender.send(CANAL_RECARGA_DADOS, d)
    })
    ipcMain.on(CANAL_RECARGA_PRONTA, (e: IpcMainEvent, r: { ok?: boolean; motivo?: string; mexeram?: boolean; semCarregar?: string[] } | undefined) => {
        if (!daPrincipal(e)) return
        respondeu = true
        if (r?.ok) {
            if (r.mexeram || r.semCarregar?.length) registrar("recarga-detalhe", { mexeram: !!r.mexeram, semCarregar: r.semCarregar || [] })
            return soltarBarreira("tela reconectada ao telao")
        }
        // a tela nao reconectou: a barreira FICA (o telao segue como esta); a tela ja disse alto e oferece "Retomar o telão"
        registrar("recarga-sem-reconectar", { motivo: String(r?.motivo || "?"), barradas })
    })
    ipcMain.on(CANAL_RECARGA_LIBERAR, (e: IpcMainEvent) => {
        if (!daPrincipal(e)) return
        soltarBarreira("o operador pediu Retomar o telão")
    })
    return temBarreira
}

/**
 * "Recarregar a tela" da caixa: com barreira, recarrega com a marca (a tela nova nao refaz a partida das saidas e se reconecta ao que esta no
 * ar). Sem barreira: recarrega como antes e devolve o motivo (quem chama registra e avisa: o telao pode apagar).
 */
export function recarregarSemApagarOTelao(win: BrowserWindow): { ok: true } | { ok: false; motivo: string } {
    const url = urlDeRecarga(win.webContents.getURL())
    if (!temBarreira || !url) {
        win.webContents.reload()
        return { ok: false, motivo: !temBarreira ? "sem barreira no canal OUTPUT" : "endereço da tela vazio" }
    }
    barreira = true
    barradas = 0
    respondeu = false
    saidaPediuDados = false
    if (semResposta) clearTimeout(semResposta)
    semResposta = setTimeout(() => {
        semResposta = null
        if (!barreira) return
        registrar("recarga-sem-resposta", { ms: RECARGA_SEM_RESPOSTA_MS, barradas, respondeu })
        // a tela que respondeu "nao consegui" ja mostrou o aviso fixo com Retomar; sem resposta nenhuma, so a caixa nativa fala
        if (!respondeu) caixaDaBarreira()
    }, RECARGA_SEM_RESPOSTA_MS)
    semResposta.unref?.()
    win.webContents.loadURL(url).catch(() => {
        // a navegacao interrompida (outra recarga) tambem rejeita: o resultado real aparece no did-finish-load/render-process-gone
    })
    return { ok: true }
}

/** para os testes */
export function estadoDaRecarga() {
    return { temBarreira, barreira, barradas, retrato, respondeu, saidaPediuDados }
}
