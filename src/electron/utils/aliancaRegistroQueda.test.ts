// Leva K: o registro de queda de ponta a ponta numa pasta temporaria (electron falso). A "queda" e o modulo recarregado sem quit/exit,
// como o processo morto de fora (taskkill /F) ou a queda nativa: a execucao seguinte acha o sessao.json ainda "rodando".
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ principal: null as any, dialogo: 0 as number }))
vi.mock("electron", async () => {
    const { EventEmitter } = await import("node:events")
    const app: any = new EventEmitter()
    Object.assign(app, { whenReady: () => Promise.resolve(), hasSingleInstanceLock: () => true, getVersion: () => "9.9.9", setPath: vi.fn() })
    return {
        app,
        crashReporter: { start: vi.fn() },
        dialog: { showMessageBox: vi.fn(async () => ({ response: m.dialogo })) },
        ipcMain: new EventEmitter(),
        shell: { openPath: vi.fn(async () => "") }
    }
})
vi.mock("..", () => ({ getMainWindow: () => m.principal }))
vi.mock("../output/OutputHelper", () => ({ OutputHelper: { getAllOutputs: () => [] } }))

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

beforeEach(() => {
    vi.useFakeTimers()
    pasta = mkdtempSync(join(tmpdir(), "alianca-registro-"))
    m.principal = null
    m.dialogo = 0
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
        // "taskkill /F": nada roda. Nova execucao:
        const b = await rodar()
        const linhas = quedas()
        const anormal = linhas.find((l) => l.evento === "saida-anormal")
        expect(anormal).toBeTruthy()
        expect(anormal.tipo).toBe("rodando")
        expect(anormal.migalhas.map((x: any) => x.t)).toEqual(["editor", "gc-forcado"])
        expect(anormal.janela.de).toBeTruthy()
        expect(linhas.map((l) => l.evento)).toEqual(["inicio", "saida-anormal", "inicio"])
        expect(sessao().estado).toBe("rodando")
        // a tela principal pede o aviso: so ela recebe, uma vez
        const enviados: any[] = []
        m.principal = { isDestroyed: () => false, webContents: { id: 7 } }
        const sender = { id: 7, isDestroyed: () => false, send: (c: string, d: any) => enviados.push([c, d]) }
        b.electron.ipcMain.emit(b.reg.CANAL_PEDIR_AVISO, { sender })
        b.electron.ipcMain.emit(b.reg.CANAL_PEDIR_AVISO, { sender })
        expect(enviados.length).toBe(1)
        expect(enviados[0][0]).toBe(b.reg.CANAL_AVISO)
        expect(enviados[0][1].aviso).toMatch(/^O AliançaShow fechou sozinho às \d\d:\d\d\. Registro salvo\.$/)
    })

    it("fechar normal (x -> before-quit -> quit 0): 'fechou', e a partida seguinte nao acusa nada", async () => {
        const a = await rodar()
        a.mig.marcarFechar("x")
        a.electron.app.emit("before-quit")
        expect(sessao().estado).toBe("fechando")
        a.electron.app.emit("quit", {}, 0)
        expect(sessao().estado).toBe("fechou")
        expect(sessao().origem).toBe("x")
        expect(sessao().caminho).toEqual(["x", "before-quit", "quit"])
        await rodar()
        expect(quedas().some((l) => l.evento === "saida-anormal")).toBe(false)
        expect(quedas().find((l) => l.evento === "before-quit").origem).toBe("x")
    })

    it("travou fechando (before-quit sem quit): a seguinte acusa 'fechando'", async () => {
        const a = await rodar()
        a.electron.app.emit("before-quit")
        await rodar()
        expect(quedas().find((l) => l.evento === "saida-anormal").tipo).toBe("fechando")
    })

    it("process exit com codigo 7: linha 'exit' e a seguinte acusa 'codigo'", async () => {
        await rodar()
        processo.exit(7)
        expect(quedas().find((l) => l.evento === "exit").codigo).toBe(7)
        await rodar()
        expect(quedas().find((l) => l.evento === "saida-anormal").tipo).toBe("codigo")
    })

    it("app.exit direto (vaiSairDeVez): grava 'fechou' antes", async () => {
        const a = await rodar()
        a.mig.vaiSairDeVez("app.exit depois de 500 ms")
        expect(sessao().estado).toBe("fechou")
        expect(sessao().codigo).toBe(0)
    })

    it("excecao solta (monitor): a primeira vai inteira, as repetidas so contam; throw de nao-Error nao quebra", async () => {
        await rodar()
        processo.uncaughtExceptionMonitor(new Error("boom"), "uncaughtException")
        processo.uncaughtExceptionMonitor(new Error("boom"), "uncaughtException")
        processo.uncaughtExceptionMonitor(null, "uncaughtException")
        processo.unhandledRejection("texto")
        const ex = quedas().filter((l) => l.evento === "excecao")
        expect(ex.map((l) => l.mensagem)).toEqual(["boom", "null"])
        expect(quedas().find((l) => l.evento === "rejeicao").mensagem).toBe("texto")
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().contadores["excecao:excecao:boom"]).toBe(2)
    })

    it("erro do ERROR_FILTER: a primeira de cada padrao vai ao arquivo, as outras contam", async () => {
        const a = await rodar()
        a.mig.erroFiltrado("::internal::", "x ::internal:: y")
        a.mig.erroFiltrado("::internal::", "x ::internal:: y")
        expect(quedas().filter((l) => l.evento === "erro-filtrado").length).toBe(1)
        await vi.advanceTimersByTimeAsync(15_000)
        expect(sessao().contadores["filtrado:::internal::"]).toBe(2)
    })

    it("render-process-gone da principal: linha, caixa com Recarregar, a tela recarrega e o X passa a fechar direto", async () => {
        const reload = vi.fn()
        m.principal = { isDestroyed: () => false, webContents: { id: 3, reload }, close: vi.fn() }
        const a = await rodar()
        a.electron.app.emit("render-process-gone", {}, { id: 3 }, { reason: "crashed", exitCode: -1073741819 })
        expect(quedas().find((l) => l.evento === "render-process-gone")).toMatchObject({ janela: "principal", motivo: "crashed", codigo: -1073741819 })
        expect(a.mig.principalEstaSemTela()).toBe(true)
        expect(a.electron.dialog.showMessageBox).toHaveBeenCalledTimes(1)
        await vi.advanceTimersByTimeAsync(0)
        expect(reload).toHaveBeenCalled()
        expect(sessao().telaPrincipal).toMatch(/^caiu: crashed/)
    })

    it("render-process-gone 'Fechar o AliançaShow': fecha a janela (sem renderer)", async () => {
        m.dialogo = 1
        const close = vi.fn()
        m.principal = { isDestroyed: () => false, webContents: { id: 3, reload: vi.fn() }, close }
        const a = await rodar()
        a.electron.app.emit("render-process-gone", {}, { id: 3 }, { reason: "oom", exitCode: 0 })
        await vi.advanceTimersByTimeAsync(0)
        expect(close).toHaveBeenCalled()
        expect(a.mig.origemDoFechar().origem).toBe("fechar-sem-tela")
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

    it("console.error/warn do main vao em lote para main.log (info so com '[')", async () => {
        await rodar()
        console.error("[fechar] algo", { a: 1 })
        console.warn("aviso solto")
        console.info("info sem colchete")
        console.info("[fim-de-sessao] info com colchete")
        expect(existsSync(join(dir(), "main.log"))).toBe(false)
        await vi.advanceTimersByTimeAsync(2000)
        const log = readFileSync(join(dir(), "main.log"), "utf8")
        expect(log).toContain("ERROR [fechar] algo { a: 1 }")
        expect(log).toContain("WARN aviso solto")
        expect(log).toContain("[fim-de-sessao] info com colchete")
        expect(log).not.toContain("info sem colchete")
    })

    it("sessao.json ilegivel da vez anterior: registra 'ilegivel'", async () => {
        const { mkdirSync } = await import("fs")
        mkdirSync(dir(), { recursive: true })
        writeFileSync(join(dir(), "sessao.json"), '{"estado":"rod')
        await rodar()
        expect(quedas().find((l) => l.evento === "saida-anormal").tipo).toBe("ilegivel")
    })

    it("segunda instancia (sem a trava): nao toca no sessao.json", async () => {
        const a = await rodar()
        a.mig.migalha("x")
        await vi.advanceTimersByTimeAsync(15_000)
        const antes = readFileSync(join(dir(), "sessao.json"), "utf8")
        await rodar(false)
        await vi.advanceTimersByTimeAsync(15_000)
        expect(readFileSync(join(dir(), "sessao.json"), "utf8")).toBe(antes)
        expect(quedas().some((l) => l.evento === "saida-anormal")).toBe(false)
    })
})
