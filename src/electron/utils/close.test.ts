// riscos do fechar (item 4): o exitApp nao corta uma gravacao do main no meio; espera ate 5 s a fila (gravacaoEmAndamento)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ gravando: false, ordem: [] as string[] }))
vi.mock("electron", () => ({ app: { quit: vi.fn(), exit: vi.fn() }, ipcMain: { removeAllListeners: vi.fn() }, powerSaveBlocker: { stop: vi.fn() } }))
vi.mock("..", () => ({ mainWindow: null, powerSaveBlockerId: null, resetMainWindow: vi.fn() }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("../ndi/NdiReceiver", () => ({ NdiReceiver: { stopReceiversNDI: vi.fn() } }))
vi.mock("../output/OutputHelper", () => ({ OutputHelper: { Lifecycle: { closeAllOutputs: vi.fn(async () => m.ordem.push("closeAllOutputs")) } } }))
vi.mock("../servers", () => ({ closeServers: vi.fn() }))
vi.mock("../streaming/RtmpStreamer", () => ({ RtmpStreamer: { stopAll: vi.fn() } }))
vi.mock("./api", () => ({ stopApiListener: vi.fn() }))
vi.mock("./midi", () => ({ stopMidi: vi.fn() }))
vi.mock("../data/save", () => ({ gravacaoEmAndamento: vi.fn(() => m.gravando) }))

beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
    m.gravando = false
    m.ordem = []
})
afterEach(() => vi.useRealTimers())

describe("exitApp espera a gravacao do main", () => {
    it("gravando por 300 ms: closeAllOutputs so depois", async () => {
        const { exitApp } = await import("./close")
        m.gravando = true
        setTimeout(() => {
            m.ordem.push("gravou")
            m.gravando = false
        }, 300)
        const p = exitApp()
        await vi.advanceTimersByTimeAsync(200)
        expect(m.ordem).toEqual([])
        await vi.advanceTimersByTimeAsync(200)
        await p
        expect(m.ordem).toEqual(["gravou", "closeAllOutputs"])
    })
    it("gravando para sempre: segue aos 5 s com aviso no console", async () => {
        const { exitApp } = await import("./close")
        const aviso = vi.spyOn(console, "warn").mockImplementation(() => {})
        m.gravando = true
        const p = exitApp()
        await vi.advanceTimersByTimeAsync(4800)
        expect(m.ordem).toEqual([])
        await vi.advanceTimersByTimeAsync(400)
        await p
        expect(m.ordem).toEqual(["closeAllOutputs"])
        expect(aviso.mock.calls.some((c) => String(c[0]).includes("gravacao em andamento"))).toBe(true)
        aviso.mockRestore()
    })
    it("sem gravacao: nao espera", async () => {
        const { exitApp } = await import("./close")
        await exitApp()
        expect(m.ordem).toEqual(["closeAllOutputs"])
    })
})
