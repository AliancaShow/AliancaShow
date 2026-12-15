// Leva K: o registro de queda de ponta a ponta numa pasta temporaria (electron falso). A "queda" e o modulo recarregado sem quit/exit,
// como o processo morto de fora (taskkill /F) ou a queda nativa: a execucao seguinte acha o sessao.json ainda "rodando".
// O close.ts e o aliancaFimDeSessao.ts sao os REAIS (as dependencias pesadas deles sao falsas), ligados ao registro real.
// Limite: process.on e trocado por um registro de ouvintes (o codigo 7 real do Node nao e provado aqui; e argumentado no codigo).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import * as fs from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ principal: null as any, dialogo: 0 as number, fecharSaidas: null as null | (() => Promise<void>), empacotado: true, userDataDir: "" }))
vi.mock("fs", async (original) => {
    const real: any = await original()
    return { ...real, writeFileSync: vi.fn(real.writeFileSync), appendFileSync: vi.fn(real.appendFileSync) }
})
vi.mock("electron", async () => {
    const { EventEmitter } = await import("node:events")
    const app: any = new EventEmitter()
    Object.assign(app, {
        whenReady: () => Promise.resolve(),
        hasSingleInstanceLock: () => true,
        getVersion: () => "9.9.9",
        setPath: vi.fn(),
        quit: vi.fn(),
        exit: vi.fn(),
        commandLine: { getSwitchValue: () => m.userDataDir }
    })
    Object.defineProperty(app, "isPackaged", { get: () => m.empacotado })
    return {
        app,
        crashReporter: { start: vi.fn() },
        dialog: { showMessageBox: vi.fn(async () => ({ response: m.dialogo })) },
        ipcMain: new EventEmitter(),
        powerMonitor: new EventEmitter(),
        powerSaveBlocker: { stop: vi.fn() },
        shell: { openPath: vi.fn(async () => "") }
    }
})
vi.mock("..", () => ({
    getMainWindow: () => m.principal,
    get mainWindow() {
        return m.principal
    },
    powerSaveBlockerId: null,
    resetMainWindow: vi.fn(),
    isWindows: true
}))
vi.mock("../output/OutputHelper", () => ({ OutputHelper: { receiveOutput: () => {}, getAllOutputs: () => [], Lifecycle: { closeAllOutputs: () => (m.fecharSaidas ? m.fecharSaidas() : Promise.resolve()) } } }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("../ndi/NdiReceiver", () => ({ NdiReceiver: { stopReceiversNDI: vi.fn() } }))
vi.mock("../servers", () => ({ closeServers: vi.fn() }))
vi.mock("../streaming/RtmpStreamer", () => ({ RtmpStreamer: { stopAll: vi.fn() } }))
vi.mock("./api", () => ({ stopApiListener: vi.fn() }))
vi.mock("./midi", () => ({ stopMidi: vi.fn() }))
vi.mock("../data/save", () => ({ gravacaoEmAndamento: () => false }))

let pasta = ""
let processo: Record<string, (...a: any[]) => void> = {}
const consoleSalvo = { error: console.error, warn: console.warn, info: console.info }

/** uma "execucao" do app: o modulo do zero, e o electron falso sem os ouvintes da execucao anterior (o mock e um so) */
async function rodar(trava = true) {
    vi.clearAllTimers()
    vi.resetModules()
    Object.assign(console, consoleSalvo)
    processo = {}
    vi.spyOn(process, "on").mockImplementation(((ev: string, fn: any) => {
        processo[ev] = fn
        return process
    }) as any)
    const electron: any = await import("electron")
    electron.app.removeAllListeners()
    electron.ipcMain.removeAllListeners()
    // o ouvinte do canal OUTPUT que o index.ts liga no topo (a recarga da tela o embrulha: aliancaRecargaTela.ts)
    electron.ipcMain.on("OUTPUT", (await import("../output/OutputHelper")).OutputHelper.receiveOutput)
    electron.powerMonitor.removeAllListeners()
    electron.app.hasSingleInstanceLock = () => trava
    electron.dialog.showMessageBox.mockClear()
    electron.crashReporter.start.mockClear()
    electron.app.setPath.mockClear()
    const reg = await import("./aliancaRegistroQueda")
    const mig = await import("./aliancaMigalhas")
    reg.ligarRegistroDeQueda(pasta)
    await vi.advanceTimersByTimeAsync(0)
    return { electron, reg, mig }
}
const dir = () => join(pasta, "registro")
const sessao = () => JSON.parse(readFileSync(join(dir(), "sessao.json"), "utf8"))
const quedas = () =>
    readFileSync(join(dir(), "quedas.log"), "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l))
const anormal = () => quedas().find((l) => l.evento === "saida-anormal")

/** a janela principal falsa (BrowserWindow + webContents), criada pelo app.emit("browser-window-created") como no Electron */
async function janelaPrincipal(electron: any, id = 3) {
    const { EventEmitter } = await import("node:events")
    const wc: any = Object.assign(new EventEmitter(), { id, reload: vi.fn(), loadURL: vi.fn(async () => {}), getURL: () => "http://localhost:3000/", isCrashed: () => false, isDestroyed: () => false })
    const win: any = Object.assign(new EventEmitter(), { webContents: wc, isDestroyed: () => false, close: vi.fn() })
    m.principal = win
    electron.app.emit("browser-window-created", {}, win)
    await vi.advanceTimersByTimeAsync(0)
    return win
}
/** o aviso que a tela principal receberia ao pedir (CANAL_PEDIR_AVISO) */
function avisoDaTela(electron: any, reg: any): string | null {
    const enviados: any[] = []
    const sender = { id: m.principal?.webContents?.id ?? 7, isDestroyed: () => false, send: (_c: string, d: any) => enviados.push(d) }
    if (!m.principal) m.principal = { isDestroyed: () => false, webContents: { id: 7 } }
    electron.ipcMain.emit(reg.CANAL_PEDIR_AVISO, { sender })
    return enviados[0]?.aviso ?? null
}

beforeEach(() => {
    vi.useFakeTimers()
    pasta = mkdtempSync(join(tmpdir(), "alianca-registro-"))
    m.principal = null
    m.dialogo = 0
    m.fecharSaidas = null
    m.empacotado = true
    m.userDataDir = ""
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    Object.assign(console, consoleSalvo)
    rmSync(pasta, { recursive: true, force: true })
})

describe("registro de queda", () => {
    it("partida: sessao 'rodando', linha 'inicio', crashReporter sem envio na pasta dumps", async () => {
        const { electron } = await rodar()
        expect(sessao().estado).toBe("rodando")
        expect(quedas().map((l) => l.evento)).toEqual(["inicio"])
        expect(electron.crashReporter.start).toHaveBeenCalledWith({ uploadToServer: false })
        expect(electron.app.setPath).toHaveBeenCalledWith("crashDumps", join(dir(), "dumps"))
    })

    it("M6: nao empacotado = registro-dev (o dev nunca faz o instalado avisar); com --user-data-dir, dentro dele", async () => {
        m.empacotado = false
        await rodar()
        expect(existsSync(join(pasta, "registro-dev", "sessao.json"))).toBe(true)
        expect(existsSync(join(pasta, "registro"))).toBe(false)
        const ud = join(pasta, "ud")
        m.userDataDir = ud
        await rodar()
        expect(existsSync(join(ud, "registro-dev", "sessao.json"))).toBe(true)
    })

    it("migalha nao grava; a batida de 15 s grava as migalhas", async () => {
        const { mig } = await rodar()
        mig.migalha("editor", 'show abc "TESTE NDI"')
        mig.migalha("fonte-on", "nome:CAM1")
        expect(sessao().migalhas).toEqual([])
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().migalhas.map((x: any) => x.t)).toEqual(["editor", "fonte-on"])
        expect(sessao().batidas).toBe(1)
    })

    it("morto de fora (sem quit/exit): a partida seguinte registra a saida anormal com as migalhas e guarda o aviso para a tela", async () => {
        const a = await rodar()
        a.mig.migalha("editor", 'show abc "TESTE NDI"')
        a.mig.migalha("gc-forcado")
        await vi.advanceTimersByTimeAsync(15_000)
        const b = await rodar()
        const r = anormal()
        expect(r.tipo).toBe("rodando")
        expect(r.migalhas.map((x: any) => x.t)).toEqual(["editor", "gc-forcado"])
        expect(r.janela.de).toBeTruthy()
        expect(quedas().map((l) => l.evento)).toEqual(["inicio", "saida-anormal", "inicio"])
        expect(sessao().estado).toBe("rodando")
        expect(avisoDaTela(b.electron, b.reg)).toMatch(/^O AliançaShow fechou sozinho por volta de \d\d:\d\d\. Registro salvo\.$/)
        expect(avisoDaTela(b.electron, b.reg)).toBeNull() // uma vez so
    })

    it("fechar normal (X confirmado -> closeMain -> exitApp -> before-quit -> quit 0): 'fechou' com origem x; a seguinte nao acusa nada", async () => {
        const a = await rodar()
        await janelaPrincipal(a.electron)
        const close = await import("./close")
        close.callClose({ preventDefault: vi.fn() } as any)
        close.closeMain()
        await close.exitApp()
        a.electron.app.emit("before-quit")
        a.electron.app.emit("quit", {}, 0)
        expect(sessao().estado).toBe("fechou")
        expect(sessao().origem).toBe("x")
        expect(sessao().caminho.slice(0, 3)).toEqual(["x", "closeMain", "exitApp"])
        await rodar()
        expect(anormal()).toBeUndefined()
    })

    it("M5/M2: exitApp TRAVADO (closeAllOutputs nao volta) e o processo morto: a seguinte diz 'nao terminou de fechar', origem x", async () => {
        const a = await rodar()
        await janelaPrincipal(a.electron)
        m.fecharSaidas = () => new Promise(() => {}) // trava para sempre (os zumbis de 14/dez)
        const close = await import("./close")
        close.callClose({ preventDefault: vi.fn() } as any)
        close.closeMain()
        void close.exitApp()
        await vi.advanceTimersByTimeAsync(0)
        // ja no disco, antes de qualquer batida: "fechando" com a origem
        expect(sessao()).toMatchObject({ estado: "fechando", origem: "x" })
        await vi.advanceTimersByTimeAsync(30_000) // as batidas nao voltam a "rodando"
        expect(sessao().estado).toBe("fechando")
        const b = await rodar()
        expect(anormal()).toMatchObject({ tipo: "fechando", origem: "x" })
        expect(avisoDaTela(b.electron, b.reg)).toMatch(/não terminou de fechar por volta de/)
    })

    it("D2: X cancelado (JanelaSair) nao deixa origem; uma queda depois e 'fechou sozinho', sem 'x'", async () => {
        const a = await rodar()
        await janelaPrincipal(a.electron)
        const close = await import("./close")
        close.callClose({ preventDefault: vi.fn() } as any)
        a.electron.ipcMain.emit(a.reg.CANAL_FECHAR_CANCELADO, {})
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao()).toMatchObject({ estado: "rodando", origem: "" })
        await rodar()
        expect(anormal()).toMatchObject({ tipo: "rodando", origem: "" })
    })

    it("M2: Windows desligando (session-end na janela) e o processo encerrado antes do fim: registro neutro 'sistema', SEM aviso", async () => {
        const a = await rodar()
        const win = await janelaPrincipal(a.electron)
        win.emit("session-end", { reasons: ["shutdown"] })
        expect(sessao()).toMatchObject({ estado: "fechando", origem: "sistema:desligando" })
        const b = await rodar()
        expect(anormal()).toMatchObject({ tipo: "sistema", origem: "sistema:desligando" })
        expect(avisoDaTela(b.electron, b.reg)).toBeNull()
    })

    it("M2: fim de sessao pelo aliancaFimDeSessao real (query-session-end -> pedirFechar) grava a origem do sistema na hora", async () => {
        const a = await rodar()
        const win = await janelaPrincipal(a.electron)
        const fim = await import("./aliancaFimDeSessao")
        fim.ligarFimDeSessao()
        win.emit("query-session-end", { reasons: [], preventDefault: vi.fn() })
        expect(sessao().estado).toBe("fechando")
        expect(sessao().origem.startsWith("sistema:")).toBe(true)
        const b = await rodar()
        expect(anormal().tipo).toBe("sistema")
        expect(avisoDaTela(b.electron, b.reg)).toBeNull()
    })

    it("M2: powerMonitor 'shutdown' tambem marca o sistema", async () => {
        const a = await rodar()
        a.electron.powerMonitor.emit("shutdown")
        expect(sessao().origem).toBe("sistema:desligando")
    })

    it("process exit com codigo 7: linha 'exit' e a seguinte acusa 'codigo'", async () => {
        await rodar()
        processo.exit(7)
        expect(quedas().find((l) => l.evento === "exit").codigo).toBe(7)
        await rodar()
        expect(anormal().tipo).toBe("codigo")
    })

    it("app.exit direto (vaiSairDeVez): grava 'fechou' antes", async () => {
        const a = await rodar()
        a.mig.vaiSairDeVez("app.exit depois de 500 ms")
        expect(sessao().estado).toBe("fechou")
        expect(sessao().codigo).toBe(0)
    })

    it("B1: 1000 excecoes iguais = no maximo UMA gravacao do sessao.json; as repetidas so contam", async () => {
        await rodar()
        const w = fs.writeFileSync as any
        w.mockClear()
        for (let i = 0; i < 1000; i++) processo.uncaughtExceptionMonitor(new Error("boom"), "uncaughtException")
        expect(w.mock.calls.filter((c: any[]) => String(c[0]).includes("sessao.json")).length).toBeLessThanOrEqual(1)
        expect(
            quedas()
                .filter((l) => l.evento === "excecao")
                .map((l) => l.mensagem)
        ).toEqual(["boom"])
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().contadores["excecao:boom"]).toBe(1000)
    })

    it("B1: muitas excecoes diferentes = no maximo 1 gravacao por segundo", async () => {
        await rodar()
        await vi.advanceTimersByTimeAsync(5000)
        const w = fs.writeFileSync as any
        const ap = fs.appendFileSync as any
        w.mockClear()
        ap.mockClear()
        for (let i = 0; i < 30; i++) processo.uncaughtExceptionMonitor(new Error("e" + i), "uncaughtException")
        expect(w.mock.calls.length).toBe(1) // a primeira descarrega na hora
        await vi.advanceTimersByTimeAsync(999)
        expect(w.mock.calls.length).toBe(1)
        await vi.advanceTimersByTimeAsync(1)
        expect(w.mock.calls.length).toBe(2) // a marcada, uma so, com as outras 29 linhas
        expect(quedas().filter((l) => l.evento === "excecao").length).toBe(30)
    })

    it("B1: erro do ERROR_FILTER so conta na memoria (nenhuma gravacao), sai com a batida", async () => {
        await rodar()
        const w = fs.writeFileSync as any
        const ap = fs.appendFileSync as any
        w.mockClear()
        ap.mockClear()
        processo.uncaughtExceptionMonitor(new Error("x ::internal:: y"), "uncaughtException")
        processo.uncaughtExceptionMonitor(new Error("ENOENT: no such file or directory, open 'C:/a'"), "uncaughtException")
        expect(w).not.toHaveBeenCalled()
        expect(ap).not.toHaveBeenCalled()
        expect(quedas().some((l) => l.evento === "excecao")).toBe(false)
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().contadores).toMatchObject({ "filtrado:::internal::": 1, "filtrado:ENOENT: no such file or directory": 1 })
    })

    it("excecao de nao-Error e rejeicao: a primeira vai inteira, sem prefixo dobrado na contagem", async () => {
        await rodar()
        processo.uncaughtExceptionMonitor(null, "uncaughtException")
        processo.unhandledRejection("texto")
        processo.unhandledRejection("texto")
        await vi.advanceTimersByTimeAsync(1000)
        expect(quedas().find((l) => l.evento === "excecao").mensagem).toBe("null")
        expect(
            quedas()
                .filter((l) => l.evento === "rejeicao")
                .map((l) => l.mensagem)
        ).toEqual(["texto"])
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().contadores["rejeicao:texto"]).toBe(2)
    })

    it("render-process-gone da principal: caixa; Recarregar recarrega e SO ENTAO guarda o aviso; did-finish-load = tela ok", async () => {
        const a = await rodar()
        const win = await janelaPrincipal(a.electron)
        win.webContents.isCrashed = () => true
        a.electron.app.emit("render-process-gone", {}, win.webContents, { reason: "crashed", exitCode: -1073741819 })
        expect(quedas().find((l) => l.evento === "render-process-gone")).toMatchObject({ janela: "principal", motivo: "crashed", codigo: -1073741819 })
        expect(a.electron.dialog.showMessageBox).toHaveBeenCalledTimes(1)
        expect(sessao().telaPrincipal).toMatch(/^caiu: crashed/)
        await vi.advanceTimersByTimeAsync(0)
        // recarrega com a marca (a tela nova nao refaz a partida das saidas e se reconecta ao telao), nunca o reload cru
        expect(win.webContents.loadURL).toHaveBeenCalledWith("http://localhost:3000/#alianca-recarga")
        expect(win.webContents.reload).not.toHaveBeenCalled()
        win.webContents.isCrashed = () => false
        win.webContents.emit("did-finish-load")
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().telaPrincipal).toBe("ok")
        expect(avisoDaTela(a.electron, a.reg)).toMatch(/^A tela do AliançaShow parou às \d\d:\d\d \(crashed.*\) e foi recarregada\. Registro salvo\.$/)
    })

    it("M5: depois de recarregar, o X volta a pedir ao renderer (preventDefault = gravar antes de fechar)", async () => {
        const a = await rodar()
        const win = await janelaPrincipal(a.electron)
        const close = await import("./close")
        win.webContents.isCrashed = () => true
        const e1 = { preventDefault: vi.fn() }
        close.callClose(e1 as any)
        expect(e1.preventDefault).not.toHaveBeenCalled() // sem renderer: fecha direto
        // recarregou
        win.webContents.isCrashed = () => false
        const close2 = await rodarClose()
        const e2 = { preventDefault: vi.fn() }
        close2.callClose(e2 as any)
        expect(e2.preventDefault).toHaveBeenCalled()
    })

    it("D4: 'Fechar o AliançaShow' na caixa: fecha a janela e NAO guarda o aviso de recarga", async () => {
        m.dialogo = 1
        const a = await rodar()
        const win = await janelaPrincipal(a.electron)
        a.electron.app.emit("render-process-gone", {}, win.webContents, { reason: "oom", exitCode: 0 })
        await vi.advanceTimersByTimeAsync(0)
        expect(win.close).toHaveBeenCalled()
        expect(a.mig.origemDoFechar().origem).toBe("fechar-sem-tela")
        expect(sessao().estado).toBe("fechando")
        expect(avisoDaTela(a.electron, a.reg)).toBeNull()
    })

    it("M3: a principal cai com um fechar em andamento (X confirmado ou sistema): so a linha, sem caixa", async () => {
        const a = await rodar()
        const win = await janelaPrincipal(a.electron)
        a.mig.marcarFechar("sistema:desligando")
        a.electron.app.emit("render-process-gone", {}, win.webContents, { reason: "killed", exitCode: 1 })
        expect(a.electron.dialog.showMessageBox).not.toHaveBeenCalled()
        expect(quedas().find((l) => l.evento === "render-process-gone")).toMatchObject({ fechando: true, origem: "sistema:desligando" })
    })

    it("render-process-gone de outra janela e child-process-gone: so linha, sem caixa", async () => {
        const a = await rodar()
        a.electron.app.emit("render-process-gone", {}, { id: 9, getType: () => "window", getURL: () => "file:///x/loading.html" }, { reason: "killed", exitCode: 1 })
        a.electron.app.emit("child-process-gone", {}, { type: "GPU", reason: "crashed", exitCode: 3, name: "GPU" })
        const l = quedas()
        expect(l.find((x) => x.evento === "render-process-gone").janela).toBe("outra(window loading.html)")
        expect(l.find((x) => x.evento === "child-process-gone")).toMatchObject({ tipo: "GPU", motivo: "crashed", codigo: 3 })
        expect(a.electron.dialog.showMessageBox).not.toHaveBeenCalled()
    })

    it("quedas.log gira em ~1 MB para quedas.1.log", async () => {
        const a = await rodar()
        const grande = "x".repeat(300_000)
        for (let i = 0; i < 4; i++) a.reg.registrarQueda("teste", { grande })
        expect(existsSync(join(dir(), "quedas.1.log"))).toBe(true)
        expect(readFileSync(join(dir(), "quedas.log"), "utf8").length).toBeLessThan(1024 * 1024)
    })

    it("console.error/warn do main vao em lote para main.log (info so com '['), com token redigido e linha cortada em 500", async () => {
        await rodar()
        console.error("[fechar] algo", { a: 1 })
        console.warn("aviso solto")
        console.info("info sem colchete")
        console.info("[fim-de-sessao] info com colchete")
        console.error("Failed to get token:", { headers: { Authorization: "Bearer abc.def-123" } }, "<html>" + "y".repeat(3000))
        expect(existsSync(join(dir(), "main.log"))).toBe(false)
        await vi.advanceTimersByTimeAsync(2000)
        const log = readFileSync(join(dir(), "main.log"), "utf8")
        expect(log).toContain("ERROR [fechar] algo { a: 1 }")
        expect(log).toContain("WARN aviso solto")
        expect(log).toContain("[fim-de-sessao] info com colchete")
        expect(log).not.toContain("info sem colchete")
        expect(log).not.toContain("abc.def-123")
        for (const l of log.trim().split("\n")) expect(l.length).toBeLessThanOrEqual(540) // data + nivel + 500
    })

    it("D3: enxurrada no console: ficam as primeiras linhas, o meio vira 'N linhas omitidas'", async () => {
        await rodar()
        for (let i = 0; i < 1000; i++) console.warn("linha " + i)
        await vi.advanceTimersByTimeAsync(2000)
        const log = readFileSync(join(dir(), "main.log"), "utf8")
        expect(log).toContain("WARN linha 0\n")
        expect(log).toContain("WARN linha 999\n")
        expect(log).toContain("600 linhas omitidas")
    })

    it("sessao.json ilegivel da vez anterior: registra 'ilegivel'", async () => {
        mkdirSync(dir(), { recursive: true })
        writeFileSync(join(dir(), "sessao.json"), '{"estado":"rod')
        await rodar()
        expect(anormal().tipo).toBe("ilegivel")
    })

    it("segunda instancia (sem a trava): nao toca no sessao.json", async () => {
        const a = await rodar()
        a.mig.migalha("x")
        await vi.advanceTimersByTimeAsync(15_000)
        const antes = readFileSync(join(dir(), "sessao.json"), "utf8")
        await rodar(false)
        await vi.advanceTimersByTimeAsync(15_000)
        expect(readFileSync(join(dir(), "sessao.json"), "utf8")).toBe(antes)
        expect(anormal()).toBeUndefined()
    })
})

/** o close.ts de novo (o mesmo processo; so para ler o isCrashed atual) */
async function rodarClose() {
    return await import("./close")
}
