// Leva K (registro de queda): toda saida do app deixa rastro, inclusive as que nenhum handler ve (queda nativa, processo morto de fora,
// codigo 7 do uncaughtException que lanca). Em 15/dez a 1.9.20 fechou sozinha entre 12:52:16 e 12:52:47 e nada ficou registrado.
//
// Tudo em <pasta de dados do app>/registro/ (no instalado: %APPDATA%\aliancashow\registro\):
//   sessao.json  a sentinela: "rodando" na partida, batida a cada 15 s com as ultimas 30 migalhas, "fechando" no before-quit, "fechou" no
//                quit/exit. Na partida seguinte, se ainda diz "rodando" (ou "fechando", ou codigo != 0), vira um registro "saida-anormal".
//   quedas.log   uma linha JSON por evento (so acrescenta; gira em ~1 MB para quedas.1.log): inicio, saida-anormal, render-process-gone de
//                qualquer janela, child-process-gone, unresponsive/responsive, before-quit (com a origem), quit, exit (com o codigo),
//                excecao (a primeira de cada mensagem; as repetidas so contam), rejeicao.
//   main.log     espelho do console.error/console.warn do processo principal (e dos console.info que comecam com "["), em lotes; gira em 1 MB.
//   dumps/       minidumps locais (crashReporter, sem envio). Ficam so os 10 mais novos.
//
// Regras: as migalhas nao tocam o disco (aliancaMigalhas.ts, so memoria); so a batida grava. Nada aqui pode lancar para quem chamou
// (tudo blindado). Nunca letra nem dado pessoal: so ids e nomes de shows e de fontes.
import { app, crashReporter, dialog, ipcMain, shell, type BrowserWindow, type WebContents } from "electron"
import { appendFileSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "fs"
import { join } from "path"
import { format } from "util"
import { getMainWindow } from ".."
import { quedaDeVerdade } from "../output/aliancaVigiaLogica"
import { OutputHelper } from "../output/OutputHelper"
import { definirPrincipalSemTela, marcarFechar, migalha, migalhas, origemDoFechar, quandoFiltrarErro, quandoSairDeVez } from "./aliancaMigalhas"
import { analisarSessaoAnterior, BATIDA_MS, blindado, Contador, curto, dumpsNovos, dumpsParaApagar, horaCurta, linhaJson, novaSessao, precisaGirar, textoDoErro, TETO_ARQUIVO, type Sessao } from "./aliancaRegistroQuedaLogica"

export const PASTA_REGISTRO = "registro"
/** canais crus (o preload nao filtra canal): a tela pede o aviso pendente, manda migalhas e pede para abrir a pasta */
export const CANAL_AVISO = "ALIANCA_REGISTRO_QUEDA"
export const CANAL_PEDIR_AVISO = "ALIANCA_REGISTRO_QUEDA_PEDIR"
export const CANAL_ABRIR = "ALIANCA_REGISTRO_ABRIR"
export const CANAL_MIGALHA = "ALIANCA_MIGALHA"
const MIGALHAS_DA_TELA = new Set(["pagina", "show", "editor"])
const CONSOLE_PENDENTE_MAX = 400
const CONSOLE_LOTE_MS = 2000

let ligado = false
let dir = ""
let arqSessao = ""
let arqQuedas = ""
let arqMain = ""
let dirDumps = ""
let sessao: Sessao | null = null
let encerrando = false
let avisoPendente: { aviso: string; quando: number } | null = null
const tamanhos = new Map<string, number>()
const excecoes = new Contador()
const filtrados = new Contador()
const contadores: Record<string, number> = {}
const conta = (k: string) => (contadores[k] = (contadores[k] || 0) + 1)

/** o console original (antes do espelho): as falhas do proprio registro vao para ele, nunca de volta ao espelho */
const consoleOriginal = { error: console.error.bind(console), warn: console.warn.bind(console), info: console.info.bind(console) }
const queixa = (...a: unknown[]) => {
    try {
        consoleOriginal.error("[registro]", ...a)
    } catch {
        // sem saida padrao: nada a fazer
    }
}

// ---------------------------------------------------------------- arquivos

/** acrescenta, girando antes se passar do teto. Nunca lanca */
function acrescentar(arq: string, texto: string) {
    if (!arq) return
    try {
        let tam = tamanhos.get(arq)
        if (tam === undefined) {
            try {
                tam = statSync(arq).size
            } catch {
                tam = 0
            }
        }
        const novo = Buffer.byteLength(texto, "utf8")
        if (precisaGirar(tam, novo, TETO_ARQUIVO)) {
            try {
                renameSync(arq, arq.replace(/\.log$/, "") + ".1.log")
            } catch (e) {
                conta("falha-girar")
                queixa("nao girei", arq, e)
            }
            tam = 0
        }
        appendFileSync(arq, texto, "utf8")
        tamanhos.set(arq, tam + novo)
    } catch (e) {
        conta("falha-escrita")
        tamanhos.delete(arq)
        queixa("nao gravei em", arq, e)
    }
}

/** uma linha no quedas.log */
export function registrarQueda(evento: string, dados: Record<string, unknown> = {}) {
    try {
        acrescentar(arqQuedas, linhaJson(evento, dados))
    } catch (e) {
        queixa("registrarQueda", e)
    }
}

function gravarSessao() {
    if (!sessao || !arqSessao) return
    try {
        const txt = JSON.stringify(sessao)
        const tmp = arqSessao + ".tmp"
        try {
            writeFileSync(tmp, txt, "utf8")
            renameSync(tmp, arqSessao)
        } catch (e) {
            // rename preso (antivirus/indexador): grava direto. Nao e calado: conta e avisa no console espelhado
            conta("sessao-direto")
            queixa("sessao.json: rename falhou, gravei direto", e)
            writeFileSync(arqSessao, txt, "utf8")
        }
    } catch (e) {
        conta("falha-sessao")
        queixa("nao gravei sessao.json", e)
    }
}

function bater() {
    if (!sessao) return
    try {
        sessao.ultimaBatida = Date.now()
        sessao.batidas++
        sessao.migalhas = migalhas()
        sessao.contadores = { ...contadores, ...prefixar("excecao:", excecoes.paraObjeto()), ...prefixar("filtrado:", filtrados.paraObjeto()) }
        const { origem, caminho } = origemDoFechar()
        sessao.origem = origem
        sessao.caminho = caminho
        try {
            const m = process.memoryUsage()
            sessao.memoria = { rssMB: Math.round(m.rss / 1048576), heapMB: Math.round(m.heapUsed / 1048576) }
        } catch {
            // sem memoria nesta batida
        }
    } catch (e) {
        queixa("batida", e)
    }
    gravarSessao()
}
const prefixar = (p: string, o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]))

function fimDaSessao(estado: "fechando" | "fechou", codigo?: number | null) {
    if (!sessao) return
    sessao.estado = estado
    if (codigo !== undefined) sessao.codigo = codigo
    bater()
}

// ---------------------------------------------------------------- console do main -> main.log

let pendentes: string[] = []
let perdidas = 0
let relogioConsole: NodeJS.Timeout | null = null
function descarregarConsole() {
    if (!pendentes.length && !perdidas) return
    const texto = (perdidas ? `${new Date().toISOString()} [registro] ${perdidas} linhas do console perdidas (mais de ${CONSOLE_PENDENTE_MAX} num lote)\n` : "") + pendentes.join("")
    pendentes = []
    perdidas = 0
    acrescentar(arqMain, texto)
}
function espelharConsole() {
    for (const nivel of ["error", "warn", "info"] as const) {
        const orig = consoleOriginal[nivel]
        console[nivel] = (...a: unknown[]) => {
            try {
                if (nivel !== "info" || (typeof a[0] === "string" && a[0].startsWith("["))) {
                    let txt: string
                    try {
                        txt = format(...a)
                    } catch {
                        txt = "(console ilegivel)"
                    }
                    if (txt.length > 4000) txt = txt.slice(0, 4000) + "…"
                    if (pendentes.length >= CONSOLE_PENDENTE_MAX) {
                        pendentes.shift()
                        perdidas++
                    }
                    pendentes.push(`${new Date().toISOString()} ${nivel.toUpperCase()} ${txt}\n`)
                    if (!relogioConsole) {
                        relogioConsole = setTimeout(() => {
                            relogioConsole = null
                            descarregarConsole()
                        }, CONSOLE_LOTE_MS)
                        relogioConsole.unref?.()
                    }
                }
            } catch {
                // o espelho nunca derruba o console
            }
            orig(...a)
        }
    }
}

// ---------------------------------------------------------------- minidumps

function listarDumps(): { nome: string; mtime: number }[] {
    const out: { nome: string; mtime: number }[] = []
    for (const sub of ["reports", "completed", ""]) {
        const d = sub ? join(dirDumps, sub) : dirDumps
        let nomes: string[] = []
        try {
            nomes = readdirSync(d)
        } catch {
            continue
        }
        for (const n of nomes) {
            if (!n.toLowerCase().endsWith(".dmp")) continue
            try {
                out.push({ nome: sub ? sub + "/" + n : n, mtime: statSync(join(d, n)).mtimeMs })
            } catch {
                // sumiu entre o readdir e o stat
            }
        }
    }
    return out
}
function ligarDumps() {
    try {
        dirDumps = join(dir, "dumps")
        mkdirSync(dirDumps, { recursive: true })
        app.setPath("crashDumps", dirDumps)
        // sem envio: so grava o minidump local. Com o crashpad ligado, a queda nativa do main deixa o .dmp aqui (o WER continua recebendo:
        // ignoreSystemCrashHandler fica no padrao, false)
        crashReporter.start({ uploadToServer: false })
    } catch (e) {
        conta("falha-dumps")
        queixa("crashReporter nao ligou", e)
    }
}
function podarDumps() {
    try {
        for (const nome of dumpsParaApagar(listarDumps())) {
            try {
                unlinkSync(join(dirDumps, nome))
            } catch (e) {
                queixa("nao apaguei o dump", nome, e)
            }
        }
    } catch (e) {
        queixa("podarDumps", e)
    }
}

// ---------------------------------------------------------------- janelas

/** principal | saida:<id> "<titulo>" | outra(<tipo>) */
export function qualJanela(wc: WebContents | null | undefined): string {
    try {
        if (!wc) return "?"
        const id = wc.id
        const principal = getMainWindow()
        if (principal && !principal.isDestroyed() && principal.webContents.id === id) return "principal"
        const saida = OutputHelper.getAllOutputs().find((o: any) => o.window && !o.window.isDestroyed() && o.window.webContents.id === id)
        if (saida) {
            let titulo = ""
            try {
                titulo = (saida as any).window.getTitle() || ""
            } catch {
                titulo = ""
            }
            return `saida:${saida.id}${titulo ? ' "' + curto(titulo, 60) + '"' : ""}`
        }
        let tipo = "?"
        try {
            tipo = wc.getType()
        } catch {
            tipo = "?"
        }
        let pagina = ""
        try {
            pagina = (wc.getURL() || "").split(/[?#]/)[0].split("/").pop() || ""
        } catch {
            pagina = ""
        }
        return `outra(${tipo}${pagina ? " " + curto(pagina, 40) : ""})`
    } catch {
        return "?"
    }
}

let dialogoAberto = false
function telaPrincipalCaiu(win: BrowserWindow, motivo: string) {
    definirPrincipalSemTela(true)
    if (sessao) sessao.telaPrincipal = "caiu: " + motivo
    bater()
    avisoPendente = { aviso: `A tela do AliançaShow parou às ${horaCurta(Date.now())} (${motivo}) e foi recarregada. Registro salvo.`, quando: Date.now() }
    if (dialogoAberto) return
    dialogoAberto = true
    // quebrar alto: a janela nao fica escura e muda. O que esta no telao segue no ar (cada saida tem o proprio processo)
    dialog
        .showMessageBox(win, {
            type: "error",
            title: "AliançaShow",
            message: "A tela do AliançaShow parou.",
            detail: `Motivo: ${motivo}.\nO que está no telão continua no ar. O registro foi salvo.\n\nRecarregar a tela traz o AliançaShow de volta.`,
            buttons: ["Recarregar a tela", "Fechar o AliançaShow"],
            defaultId: 0,
            cancelId: 0,
            noLink: true
        })
        .then(({ response }) => {
            dialogoAberto = false
            if (win.isDestroyed()) return
            if (response === 1) {
                marcarFechar("fechar-sem-tela")
                migalha("principal", "fechar sem tela")
                win.close() // callClose deixa passar (principalEstaSemTela): sem renderer nao ha quem grave
                return
            }
            migalha("principal", "recarregar")
            registrarQueda("principal-recarregar", {})
            try {
                win.webContents.reload()
            } catch (e) {
                registrarQueda("principal-recarregar-falhou", { erro: textoDoErro(e).mensagem })
            }
        })
        .catch((e) => {
            dialogoAberto = false
            queixa("dialogo da tela parada", e)
        })
}

function vigiarJanela(win: BrowserWindow) {
    let rotulo = "?"
    const rotular = () => {
        try {
            if (win.isDestroyed()) return
            rotulo = qualJanela(win.webContents)
        } catch {
            // fica o rotulo anterior
        }
    }
    setTimeout(
        blindado(() => {
            rotular()
            migalha("janela-abriu", rotulo)
        }),
        0
    )
    win.on(
        "unresponsive",
        blindado(() => {
            rotular()
            migalha("nao-responde", rotulo)
            registrarQueda("unresponsive", { janela: rotulo })
            if (rotulo === "principal" && sessao) sessao.telaPrincipal = "nao responde"
            bater()
        })
    )
    win.on(
        "responsive",
        blindado(() => {
            migalha("respondeu", rotulo)
            registrarQueda("responsive", { janela: rotulo })
            if (rotulo === "principal" && sessao) sessao.telaPrincipal = "ok"
        })
    )
    win.webContents.on(
        "did-finish-load",
        blindado(() => {
            rotular()
            if (rotulo === "principal") {
                definirPrincipalSemTela(false)
                if (sessao) sessao.telaPrincipal = "ok"
            }
        })
    )
    win.once(
        "closed",
        blindado(() => {
            migalha("janela-fechou", rotulo)
        })
    )
}

// ---------------------------------------------------------------- a sessao

function iniciarSessao() {
    const agora = Date.now()
    let anterior: string | null = null
    try {
        anterior = readFileSync(arqSessao, "utf8")
    } catch {
        anterior = null
    }
    const a = analisarSessaoAnterior(anterior, agora)
    if (a.anormal) {
        let dumps: string[] = []
        try {
            const inicio = Number((a.registro as any).inicio ? Date.parse(String((a.registro as any).inicio)) : 0) || 0
            dumps = dumpsNovos(listarDumps(), inicio)
        } catch {
            dumps = []
        }
        let pidVivo: boolean | null = null
        try {
            const pid = Number((a.registro as any).pid)
            if (pid && pid !== process.pid) {
                process.kill(pid, 0)
                pidVivo = true
            }
        } catch {
            pidVivo = false
        }
        registrarQueda("saida-anormal", { ...a.registro, dumps, pidAnteriorAindaExiste: pidVivo })
        avisoPendente = { aviso: a.aviso, quando: agora }
        consoleOriginal.warn("[registro] saida anormal da execucao anterior:", a.tipo)
    }
    podarDumps()
    let versao = "0.0.0"
    try {
        versao = app.getVersion()
    } catch {
        versao = "0.0.0"
    }
    sessao = novaSessao(process.pid, versao, agora)
    registrarQueda("inicio", { pid: process.pid, versao, electron: process.versions.electron })
    gravarSessao()
    const relogio = setInterval(bater, BATIDA_MS)
    relogio.unref?.()
}

function ligarEventos() {
    app.on(
        "before-quit",
        blindado(() => {
            encerrando = true
            marcarFechar("before-quit")
            registrarQueda("before-quit", origemDoFechar())
            fimDaSessao("fechando")
        })
    )
    app.on(
        "will-quit",
        blindado(() => {
            marcarFechar("will-quit")
            bater()
        })
    )
    app.on(
        "quit",
        blindado((_e: unknown, codigo: number) => {
            marcarFechar("quit")
            registrarQueda("quit", { codigo, ...origemDoFechar() })
            fimDaSessao("fechou", typeof codigo === "number" ? codigo : 0)
            descarregarConsole()
        })
    )
    app.on(
        "window-all-closed",
        blindado(() => marcarFechar("window-all-closed"))
    )
    process.on(
        "exit",
        blindado((codigo: number) => {
            marcarFechar("exit")
            registrarQueda("exit", { codigo, ...origemDoFechar() })
            fimDaSessao("fechou", codigo)
            descarregarConsole()
        })
    )
    quandoSairDeVez(
        blindado((passo: string) => {
            registrarQueda("sair-de-vez", { passo, ...origemDoFechar() })
            fimDaSessao("fechou", 0)
            descarregarConsole()
        })
    )

    app.on(
        "render-process-gone",
        blindado((_e: unknown, wc: WebContents, d: Electron.RenderProcessGoneDetails) => {
            const janela = qualJanela(wc)
            migalha("tela-caiu", `${janela} ${d?.reason}`)
            registrarQueda("render-process-gone", { janela, motivo: d?.reason, codigo: d?.exitCode, encerrando })
            descarregarConsole()
            if (janela !== "principal" || encerrando || !quedaDeVerdade(d?.reason)) return bater()
            const win = getMainWindow()
            if (win) telaPrincipalCaiu(win, `${d?.reason}${d?.exitCode ? ", código " + d.exitCode : ""}`)
        })
    )
    app.on(
        "child-process-gone",
        blindado((_e: unknown, d: Electron.Details) => {
            migalha("processo-caiu", `${d?.type} ${d?.reason}`)
            registrarQueda("child-process-gone", { tipo: d?.type, motivo: d?.reason, codigo: d?.exitCode, servico: d?.serviceName, nome: d?.name, encerrando })
            bater()
        })
    )
    app.on(
        "browser-window-created",
        blindado((_e: unknown, win: BrowserWindow) => vigiarJanela(win))
    )

    ipcMain.on(
        CANAL_MIGALHA,
        blindado((_e: unknown, d: { t?: unknown; d?: unknown } | undefined) => {
            const t = String(d?.t || "")
            if (MIGALHAS_DA_TELA.has(t)) migalha(t, d?.d)
        })
    )
    ipcMain.on(
        CANAL_PEDIR_AVISO,
        blindado((e: Electron.IpcMainEvent) => {
            if (!avisoPendente || e.sender.isDestroyed()) return
            const principal = getMainWindow()
            if (!principal || principal.webContents.id !== e.sender.id) return
            e.sender.send(CANAL_AVISO, { ...avisoPendente, pasta: dir })
            avisoPendente = null
        })
    )
    ipcMain.on(
        CANAL_ABRIR,
        blindado(() => {
            shell.openPath(dir).then((erro) => erro && queixa("abrir a pasta do registro:", erro))
        })
    )
}

// ---------------------------------------------------------------- excecoes

/** teto de excecoes inteiras por execucao (ENOENT com caminhos diferentes sao mensagens diferentes): o resto so conta */
const EXCECOES_INTEIRAS_MAX = 50
let excecoesInteiras = 0
/** a primeira excecao de cada mensagem vai inteira ao quedas.log; as repetidas so contam (na batida) */
function excecao(evento: "excecao" | "rejeicao", err: unknown, origem?: string) {
    const t = textoDoErro(err)
    const { vezes, primeira } = excecoes.contar(evento + ":" + t.mensagem)
    migalha(evento, t.mensagem)
    if (primeira && excecoesInteiras >= EXCECOES_INTEIRAS_MAX) conta("excecao-alem-do-teto")
    else if (primeira && ++excecoesInteiras === EXCECOES_INTEIRAS_MAX) registrarQueda(evento, { origem, tipo: t.tipo, mensagem: t.mensagem, pilha: t.pilha, aviso: "teto de " + EXCECOES_INTEIRAS_MAX + " atingido: as proximas so contam" })
    else if (primeira) registrarQueda(evento, { origem, tipo: t.tipo, mensagem: t.mensagem, pilha: t.pilha })
    else if (vezes === 10 || vezes === 100 || vezes === 1000) registrarQueda(evento + "-repetida", { mensagem: t.mensagem, vezes })
}

/**
 * Uma vez, o mais cedo possivel (init.ts, parseCommandLineArgs: roda no topo do index.ts, antes do ready e da trava de instancia unica).
 * `pasta` = a pasta de dados do app (a mesma do config/error_log). A sessao so comeca no ready e so na instancia que tem a trava: a segunda
 * instancia (que sai sozinha) nao pode tomar o sessao.json da primeira por "saida anormal".
 */
export function ligarRegistroDeQueda(pasta: string) {
    if (ligado) return
    ligado = true
    try {
        dir = join(pasta, PASTA_REGISTRO)
        mkdirSync(dir, { recursive: true })
        arqSessao = join(dir, "sessao.json")
        arqQuedas = join(dir, "quedas.log")
        arqMain = join(dir, "main.log")
    } catch (e) {
        queixa("nao criei a pasta do registro", pasta, e)
        return
    }
    espelharConsole()
    ligarDumps()
    // monitor: ve TODA excecao solta antes do handler (e antes do codigo 7, se o handler lancar), sem mudar o comportamento
    process.on(
        "uncaughtExceptionMonitor",
        blindado((err: unknown, origem: string) => {
            excecao("excecao", err, origem)
            descarregarConsole()
            bater()
        })
    )
    process.on(
        "unhandledRejection",
        blindado((motivo: unknown) => {
            excecao("rejeicao", motivo)
            consoleOriginal.error("[registro] promessa rejeitada sem tratamento:", textoDoErro(motivo).mensagem)
        })
    )
    quandoFiltrarErro(
        blindado((padrao: string, mensagem: string) => {
            const { primeira } = filtrados.contar(padrao)
            if (primeira) registrarQueda("erro-filtrado", { padrao, mensagem: curto(mensagem, 300) })
        })
    )
    app.whenReady()
        .then(
            blindado(() => {
                if (!app.hasSingleInstanceLock()) return
                iniciarSessao()
                ligarEventos()
            })
        )
        .catch((e) => queixa("registro: whenReady", e))
}

/** a pasta do registro (vazia antes de ligar) */
export function pastaDoRegistro(): string {
    return dir
}
