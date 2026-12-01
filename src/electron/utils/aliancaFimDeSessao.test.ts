// riscos do fechar (A2): Windows desligando com o app aberto. Janela = EventEmitter; close e electron mockados; timers falsos.
import { EventEmitter } from "events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ janela: null as any, isWindows: true }))
vi.mock("electron", () => ({ app: { exit: vi.fn() } }))
vi.mock("..", () => ({
    getMainWindow: () => m.janela,
    get isWindows() {
        return m.isWindows
    }
}))
vi.mock("./close", () => ({ exitApp: vi.fn(), saveAndClose: vi.fn() }))

let mod: typeof import("./aliancaFimDeSessao")
let close: any
let electron: any
const evento = (reasons: string[]) => ({ reasons, preventDefault: vi.fn() })

beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers()
    vi.spyOn(console, "info").mockImplementation(() => {})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.janela = new EventEmitter()
    m.isWindows = true
    close = await import("./close")
    electron = await import("electron")
    close.exitApp.mockClear()
    close.saveAndClose.mockClear()
    electron.app.exit.mockClear()
    mod = await import("./aliancaFimDeSessao")
    mod._zerarFimDeSessao()
    mod.ligarFimDeSessao()
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

describe("fim de sessao do Windows", () => {
    it("query-session-end 2x: bloqueia as duas, pede o fechar 1x", () => {
        const a = evento(["shutdown"])
        const b = evento(["shutdown"])
        m.janela.emit("query-session-end", a)
        m.janela.emit("query-session-end", b)
        expect(a.preventDefault).toHaveBeenCalledTimes(1)
        expect(b.preventDefault).toHaveBeenCalledTimes(1)
        expect(close.saveAndClose).toHaveBeenCalledTimes(1)
    })
    it("o app nao fechou: aos 25 s exitApp; 5 s depois app.exit(0)", async () => {
        m.janela.emit("query-session-end", evento([]))
        await vi.advanceTimersByTimeAsync(24900)
        expect(close.exitApp).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(200)
        expect(close.exitApp).toHaveBeenCalledTimes(1)
        expect(electron.app.exit).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(5000)
        expect(electron.app.exit).toHaveBeenCalledWith(0)
    })
    it("critical: nao bloqueia, mas pede o fechar", () => {
        const e = evento(["critical"])
        m.janela.emit("query-session-end", e)
        expect(e.preventDefault).not.toHaveBeenCalled()
        expect(close.saveAndClose).toHaveBeenCalledTimes(1)
    })
    it("close-app (Restart Manager): trata como desligamento", () => {
        const e = evento(["close-app"])
        m.janela.emit("query-session-end", e)
        expect(e.preventDefault).toHaveBeenCalledTimes(1)
        expect(close.saveAndClose).toHaveBeenCalledTimes(1)
    })
    it("session-end sozinho: pede o fechar 1x; depois do query-session-end nao pede de novo", () => {
        m.janela.emit("session-end", evento(["shutdown"]))
        expect(close.saveAndClose).toHaveBeenCalledTimes(1)
        m.janela.emit("query-session-end", evento([]))
        expect(close.saveAndClose).toHaveBeenCalledTimes(1)
    })
    it("B6: ligar de novo (reload do renderer manda LOADED de novo) nao duplica os ouvintes", () => {
        mod.ligarFimDeSessao()
        mod.ligarFimDeSessao()
        expect(m.janela.listenerCount("query-session-end")).toBe(1)
        expect(m.janela.listenerCount("session-end")).toBe(1)
    })
    it("fora do Windows ou sem janela: nao liga nada", async () => {
        const j = new EventEmitter()
        m.janela = j
        m.isWindows = false
        mod.ligarFimDeSessao()
        expect(j.listenerCount("query-session-end")).toBe(0)
    })
})
