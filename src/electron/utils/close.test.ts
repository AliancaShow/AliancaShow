// riscos do fechar (item 4): o exitApp nao corta uma gravacao do main no meio; espera ate 5 s a fila (gravacaoEmAndamento)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ gravando: false, ordem: [] as string[], janela: null as any }))
vi.mock("electron", () => ({ app: { quit: vi.fn(), exit: vi.fn() }, ipcMain: { removeAllListeners: vi.fn() }, powerSaveBlocker: { stop: vi.fn() } }))
vi.mock("..", () => ({
    get mainWindow() {
        return m.janela
    },
    powerSaveBlockerId: null,
    resetMainWindow: vi.fn()
}))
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
    m.janela = null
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

// leva K (registro de queda): a origem do fechar e o X com a tela principal caida
describe("callClose e a origem do fechar", () => {
    it("X normal: preventDefault (o renderer grava e responde); o X so PEDE (vira origem quando o fechar e confirmado)", async () => {
        const { callClose, closeMain } = await import("./close")
        const mig = await import("./aliancaMigalhas")
        m.janela = { isDestroyed: () => false, close: vi.fn(), webContents: { isCrashed: () => false } }
        const e = { preventDefault: vi.fn() } as any
        callClose(e)
        expect(e.preventDefault).toHaveBeenCalled()
        expect(mig.origemDoFechar()).toEqual({ origem: "", caminho: [], pedido: "x" })
        closeMain()
        expect(mig.origemDoFechar()).toEqual({ origem: "x", caminho: ["x", "closeMain"] })
    })
    it("X cancelado: o pedido sai e um fechar depois (sinal) nao vira 'x'", async () => {
        const { callClose, saveAndClose } = await import("./close")
        const mig = await import("./aliancaMigalhas")
        callClose({ preventDefault: vi.fn() } as any)
        mig.cancelarFechar()
        saveAndClose()
        expect(mig.origemDoFechar().origem).toBe("saveAndClose")
    })
    it("tela principal caida (webContents.isCrashed): o X fecha direto, origem 'x-sem-tela'; recarregada, o X volta a pedir", async () => {
        const { callClose } = await import("./close")
        const mig = await import("./aliancaMigalhas")
        let caida = true
        m.janela = { isDestroyed: () => false, webContents: { isCrashed: () => caida } }
        const e = { preventDefault: vi.fn() } as any
        callClose(e)
        expect(e.preventDefault).not.toHaveBeenCalled()
        expect(mig.origemDoFechar().origem).toBe("x-sem-tela")
        caida = false
        const e2 = { preventDefault: vi.fn() } as any
        callClose(e2)
        expect(e2.preventDefault).toHaveBeenCalled()
    })
    it("exitApp: grava 'fechou' antes do app.exit de 500 ms", async () => {
        const { exitApp } = await import("./close")
        const mig = await import("./aliancaMigalhas")
        const passos: string[] = []
        mig.quandoSairDeVez((p) => passos.push(p))
        await exitApp()
        await vi.advanceTimersByTimeAsync(600)
        expect(passos).toEqual(["app.exit depois de 500 ms"])
        expect(mig.origemDoFechar().caminho).toEqual(["exitApp", "app.exit depois de 500 ms"])
    })
})
