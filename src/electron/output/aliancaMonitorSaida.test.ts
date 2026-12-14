// Leva J (revisao M5): a fiacao da regra da cabine no processo principal (aliancaMonitorSaida), com electron e a janela principal falsos.
// Telas: cabine 0..1920, projetor 1920..3840. Janelas = EventEmitter com bounds. Nada de janela real.
import { EventEmitter } from "events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const CABINE = { id: 111, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, internal: false }
const PROJETOR = { id: 222, label: "EPSON", bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, internal: false }

const m = vi.hoisted(() => ({
    telas: [] as any[],
    principal: null as any,
    ipc: new Map<string, (...a: any[]) => void>(),
    telaOn: new Map<string, () => void>(),
    toApp: [] as any[][]
}))

vi.mock("electron", () => ({
    ipcMain: { on: (canal: string, fn: any) => m.ipc.set(canal, fn) },
    screen: {
        getAllDisplays: () => m.telas,
        on: (ev: string, fn: any) => m.telaOn.set(ev, fn)
    }
}))
vi.mock("..", () => ({
    getMainWindow: () => m.principal,
    toApp: (...a: any[]) => m.toApp.push(a)
}))

type Janela = EventEmitter & { bounds: any; visivel: boolean; minimizada: boolean; normal: any; [k: string]: any }
function janela(bounds: any, visivel = false): Janela {
    const j = new EventEmitter() as Janela
    j.bounds = { ...bounds }
    j.visivel = visivel
    j.minimizada = false
    j.normal = { ...bounds }
    j.getBounds = () => (j.minimizada ? { x: -32000, y: -32000, width: 160, height: 28 } : { ...j.bounds })
    j.getNormalBounds = () => ({ ...j.normal })
    j.isMinimized = () => j.minimizada
    j.isDestroyed = () => false
    j.isVisible = () => j.visivel
    j.setProgressBar = vi.fn()
    j.flashFrame = vi.fn()
    return j
}

let mod: typeof import("./aliancaMonitorSaida")
let saida: Janela
let janelasFn: { janelaDe: any; mostrar: any; esconder: any; posicionar: any }
const avisos = () => m.toApp.filter((a) => a[0] === "ALIANCA_MONITOR_AVISO").map((a) => a[1].estado)
const moves = () => m.toApp.filter((a) => a[0] === "OUTPUT" && a[1]?.channel === "MOVE").map((a) => a[1].data)

beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers()
    vi.spyOn(console, "info").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.telas = [CABINE, PROJETOR]
    m.principal = janela({ x: 100, y: 100, width: 1600, height: 900 }, true)
    m.ipc.clear()
    m.telaOn.clear()
    m.toApp = []
    saida = janela({ x: 1920, y: 0, width: 1920, height: 1080 })
    janelasFn = {
        janelaDe: () => saida,
        mostrar: vi.fn(() => (saida.visivel = true)),
        esconder: vi.fn(() => (saida.visivel = false)),
        posicionar: vi.fn((_id: string, b: any) => (saida.bounds = { ...b }))
    }
    mod = await import("./aliancaMonitorSaida")
    mod.ligarMonitores(janelasFn as any)
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

const telao = (extra: any = {}) => ({ id: "s1", outputId: "s1", name: "Telão", enabled: true, invisible: false, alwaysOnTop: true, screen: String(PROJETOR.id), aliancaMonitor: { id: String(PROJETOR.id), nome: "EPSON", dx: 0, dy: 0 }, bounds: { ...PROJETOR.bounds }, ...extra })
const naCabineSalva = (extra: any = {}) => telao({ screen: String(CABINE.id), aliancaMonitor: { id: String(CABINE.id), nome: "E2241", dx: 0, dy: 0 }, bounds: { ...CABINE.bounds }, ...extra })

describe("cabineAtual (uma fonte so)", () => {
    it("o monitor de maior area da principal", () => {
        expect(mod.cabineAtual()).toBe(String(CABINE.id))
        m.principal.bounds = { x: 2000, y: 0, width: 1600, height: 900 }
        expect(mod.cabineAtual()).toBe(String(PROJETOR.id))
    })
    it("principal minimizada: usa getNormalBounds (nao os -32000)", () => {
        m.principal.minimizada = true
        m.principal.normal = { x: 2000, y: 0, width: 1600, height: 900 }
        expect(mod.cabineAtual()).toBe(String(PROJETOR.id))
    })
    it("cache de 1,5 s: fora de todos logo depois de uma cabine boa = a cabine velha; depois de 1,5 s = a mais perto", () => {
        expect(mod.cabineAtual()).toBe(String(CABINE.id))
        m.principal.bounds = { x: 3900, y: 0, width: 800, height: 600 } // fora das telas, mais perto do projetor
        vi.advanceTimersByTime(1000)
        expect(mod.cabineAtual()).toBe(String(CABINE.id))
        vi.advanceTimersByTime(600)
        expect(mod.cabineAtual()).toBe(String(PROJETOR.id))
    })
    it("cache nao vale para a cabine que sumiu", () => {
        expect(mod.cabineAtual()).toBe(String(CABINE.id))
        m.telas = [PROJETOR]
        m.principal.bounds = { x: -2000, y: 0, width: 800, height: 600 }
        expect(mod.cabineAtual()).toBe(String(PROJETOR.id))
    })
    it("sem janela principal: null", () => {
        m.principal = null
        expect(mod.cabineAtual()).toBeNull()
    })
})

describe("aoAlternar + avaliarCabine (toggle nunca esconde; so avisa)", () => {
    it("telao no projetor: sem aviso e sem sinal na barra", () => {
        const d = mod.aoAlternar(telao(), true)
        expect(d.tipo).toBe("monitor-inteiro")
        expect(avisos()).toEqual([])
        expect(m.principal.setProgressBar).not.toHaveBeenCalled()
    })
    it("lugar salvo na cabine: aviso 'ligada' e barra vermelha; nunca flashFrame (G1)", () => {
        mod.aoAlternar(naCabineSalva(), true)
        expect(avisos()).toEqual(["na-cabine-ligada"])
        expect(m.principal.setProgressBar).toHaveBeenCalledWith(1, { mode: "error" })
        expect(m.principal.flashFrame).not.toHaveBeenCalled()
        expect(janelasFn.esconder).not.toHaveBeenCalled()
    })
    it("partida e forcada: o motivo certo", () => {
        mod.aoAlternar(naCabineSalva(), true, { partida: true })
        expect(avisos()).toEqual(["na-cabine-partida"])
        mod.aoAlternar(naCabineSalva(), true, { forcada: true })
        expect(avisos()).toEqual(["na-cabine-partida", "na-cabine-forcada"])
    })
    it("desligar: 'fim' e a barra apaga", () => {
        mod.aoAlternar(naCabineSalva(), true)
        mod.aoAlternar(naCabineSalva(), false)
        expect(avisos()).toEqual(["na-cabine-ligada", "na-cabine-fim"])
        expect(m.principal.setProgressBar).toHaveBeenLastCalledWith(-1)
        expect(m.principal.flashFrame).not.toHaveBeenCalled()
    })
    it("janela que nao fica por cima: sem aviso (M3)", () => {
        mod.aoAlternar(naCabineSalva({ alwaysOnTop: false }), true)
        expect(avisos()).toEqual([])
    })
})

describe("vigiarPrincipal (a principal vai para o monitor do telao)", () => {
    it("move da principal: aviso 'principal' 400 ms depois; voltar: 'voltou'; nunca esconde", () => {
        mod.aoAlternar(telao(), true)
        saida.visivel = true
        m.principal.bounds = { x: 2000, y: 0, width: 1600, height: 900 }
        m.principal.emit("move")
        vi.advanceTimersByTime(399)
        expect(avisos()).toEqual([])
        vi.advanceTimersByTime(1)
        expect(avisos()).toEqual(["na-cabine-principal"])
        expect(m.principal.setProgressBar).toHaveBeenCalledWith(1, { mode: "error" })
        m.principal.bounds = { x: 100, y: 100, width: 1600, height: 900 }
        m.principal.emit("restore")
        vi.advanceTimersByTime(400)
        expect(avisos()).toEqual(["na-cabine-principal", "na-cabine-voltou"])
        expect(janelasFn.esconder).not.toHaveBeenCalled()
        expect(m.principal.flashFrame).not.toHaveBeenCalled()
    })
})

describe("aoSoltar (arrasto da janela de uma saida)", () => {
    it("solto na cabine: volta para o destino e manda o MOVE corretivo", () => {
        mod.aoAlternar(telao(), true)
        saida.visivel = true
        saida.bounds = { x: 100, y: 100, width: 1920, height: 1080 }
        saida.emit("moved")
        expect(janelasFn.posicionar).toHaveBeenCalledWith("s1", PROJETOR.bounds)
        expect(moves()).toEqual([{ id: "s1", bounds: PROJETOR.bounds }])
        expect(avisos()).toEqual(["arrasto-recusado"])
    })
    it("solto fora da cabine: aceita (sem MOVE)", () => {
        mod.aoAlternar(telao(), true)
        saida.bounds = { x: 2100, y: 50, width: 800, height: 600 }
        saida.emit("moved")
        expect(janelasFn.posicionar).not.toHaveBeenCalled()
        expect(moves()).toEqual([])
    })
    it("janela que nao fica por cima: aceita a cabine (M3)", () => {
        mod.aoAlternar(telao({ alwaysOnTop: false }), true)
        saida.bounds = { x: 100, y: 100, width: 800, height: 600 }
        saida.emit("moved")
        expect(moves()).toEqual([])
    })
})

describe("alinharNaCabine", () => {
    it("cabine + visivel: recusa com aviso; escondida: recusa calada (B9); projetor: deixa", () => {
        mod.aoAlternar(telao(), true)
        expect(mod.alinharNaCabine("s1", CABINE.id, true)).toBe(true)
        expect(mod.alinharNaCabine("s1", CABINE.id, false)).toBe(true)
        expect(mod.alinharNaCabine("s1", PROJETOR.id, true)).toBe(false)
        expect(avisos()).toEqual(["alinhar-recusado"])
    })
    it("janela que nao fica por cima: alinha (M3)", () => {
        mod.aoAlternar(telao({ alwaysOnTop: false }), true)
        expect(mod.alinharNaCabine("s1", CABINE.id, true)).toBe(false)
    })
})

describe("canal ALIANCA_MONITOR_CABINE", () => {
    it("responde ao remetente com a cabine e as telas", () => {
        const reply = vi.fn()
        m.ipc.get("ALIANCA_MONITOR_CABINE")!({ sender: { isDestroyed: () => false }, reply }, {}, "id1")
        expect(reply).toHaveBeenCalledWith("ALIANCA_MONITOR_CABINE", expect.objectContaining({ cabine: String(CABINE.id) }), "id1")
    })
})
