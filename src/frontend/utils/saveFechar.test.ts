// AliancaShow (riscos do fechar N1, N2, A2): o fechar do save.ts (vigiado; so teste aqui). 21 casos do desenho v3 (fechar.test.ts do
// desenho, levado ao repo). Lojas reais; IPC, nuvem, Drive, acoes e controle remoto mockados. Cada caso carrega save.ts de novo.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
const m = vi.hoisted(() => ({ sync: [] as ((v: any) => void)[], syncLento: false, isSyncing: false, S: null as any }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), receiveMain: vi.fn(), receiveToMain: vi.fn(), destroyMain: vi.fn(), requestMain: vi.fn() }))
vi.mock("./cloudSync", () => ({
    // imita o isSyncing do cloudSync.ts:115: a 2a chamada volta false na hora
    syncWithCloud: vi.fn(() => {
        if (!m.syncLento) return Promise.resolve(false)
        if (m.isSyncing) return Promise.resolve(false)
        m.isSyncing = true
        return new Promise((r) => m.sync.push((v) => { m.isSyncing = false; r(v) }))
    }),
    socketDisconnect: vi.fn(async () => {})
}))
vi.mock("./drive", () => ({ syncDrive: vi.fn() }))
// setStatus escreve na loja da rodada atual (vi.resetModules troca as lojas a cada caso)
vi.mock("./common", () => ({ setStatus: vi.fn((id: string) => m.S?.statusIndicator.set(id)), startAutosave: vi.fn(), newToast: vi.fn() }))
vi.mock("./remoteController", () => ({ autoDisableRemoteController: vi.fn(), stopRemoteController: vi.fn(async () => {}) }))
vi.mock("../components/actions/actions", () => ({ customActionActivation: vi.fn() }))
vi.mock("../components/drawer/pages/interactions", () => ({ stopAllInteractions: vi.fn(async () => {}) }))
vi.mock("../components/helpers/output", () => ({ isOutCleared: vi.fn(() => true) }))
vi.mock("./aliancaShowsSalvos", () => ({ rastreioDeSalvos: { salvando: vi.fn(), salvo: vi.fn() } }))

import { get } from "svelte/store"
let ipc: any, cloud: any, S: any

let save: any
const enviados = (canal: string) => (ipc.sendMain as any).mock.calls.filter((c: any) => c[0] === canal)
const closes = () => enviados("CLOSE").length
/** o ultimo Main.SAVE enviado (o save manda dentro de setTimeout) */
const ultimoSave = () => enviados("SAVE").at(-1)?.[1]
/** resposta do main a um Main.SAVE (como data/save.ts:175) */
const responder = async (d: any, falhou = false) => {
    await save.saveComplete({ closeWhenFinished: d.closeWhenFinished, customTriggers: { ...d.customTriggers, aliancaChaves: [], aliancaFalhas: falhou ? [{ chave: "SETTINGS", arquivo: "settings.json", erro: "EBUSY" }] : [] } })
    await vi.advanceTimersByTimeAsync(1100)
}

beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers()
    ipc = await import("../IPC/main")
    cloud = await import("./cloudSync")
    S = await import("../stores")
    m.S = S
    ipc.sendMain.mockClear()
    cloud.syncWithCloud.mockClear()
    m.sync = []
    m.syncLento = false
    m.isSyncing = false
    S.saved.set(true)
    S.statusIndicator.set("")
    S.activePopup.set(null)
    S.errorHasOccurred.set(false)
    S.special.set({})
    S.providerConnections.set({} as any)
    S.driveData.set({} as any)
    save = await import("./save")
})
afterEach(() => vi.useRealTimers())

describe("N1", () => {
    it("N1-a: nuvem lenta, dois X com tudo salvo: nenhum CLOSE antes de a 1a nuvem terminar; depois 1 CLOSE", async () => {
        m.syncLento = true
        S.providerConnections.set({ churchApps: true } as any)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(1100)
        expect(closes()).toBe(0)
        m.sync[0](true)
        await vi.advanceTimersByTimeAsync(1100)
        expect(closes()).toBe(1)
    })
    it("N1-b: nao salvo, dois X: um SAVE; a resposta fecha uma vez", async () => {
        S.saved.set(false)
        save.initializeClosing()
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        expect(enviados("SAVE").length).toBe(1)
        await responder(ultimoSave())
        expect(closes()).toBe(1)
    })
    it("N1-c: closeApp 2x manda CLOSE 1x", async () => {
        save.closeApp()
        save.closeApp()
        await vi.advanceTimersByTimeAsync(1100)
        expect(closes()).toBe(1)
    })
    it("N1-d: a nuvem lanca no fechar: o proximo X volta a agir", async () => {
        S.providerConnections.set({ churchApps: true } as any)
        ;(cloud.syncWithCloud as any).mockImplementationOnce(() => Promise.reject(new Error("rede")))
        await save.saveComplete({ closeWhenFinished: true }).catch(() => {})
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(1100)
        expect(closes()).toBe(1)
    })
    it("N1-e: falha de gravacao no fechar abre a janela Sair e solta a marca", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        await responder(ultimoSave(), true)
        expect(get(S.activePopup)).toBe("unsaved")
        expect(closes()).toBe(0)
        save.save(true)
        await vi.advanceTimersByTimeAsync(10)
        await responder(ultimoSave())
        expect(closes()).toBe(1)
    })
})

describe("N2", () => {
    it("N2-a: save(true) sem resposta: 20 s -> janela Sair, nao salvo, parou no teto, nenhum CLOSE; SAVE2 atrasado nao fecha", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        const a = ultimoSave()
        await vi.advanceTimersByTimeAsync(20000)
        expect(get(S.activePopup)).toBe("unsaved")
        expect(get(S.saved)).toBe(false)
        expect(get(save.fecharParouNoTeto)).toBe(true)
        await responder(a)
        expect(closes()).toBe(0)
    })
    it("N2-b: fechar na fila mostra 'Fechando...'", async () => {
        S.statusIndicator.set("saving")
        S.saved.set(false)
        save.initializeClosing()
        expect(get(S.alertMessage)).toBe("actions.closing")
        expect(get(S.activePopup)).toBe("alert")
    })
    it("N2-c: espera direta com save em voo sem resposta: 20 s -> pergunta, nao fecha", async () => {
        save.save(false)
        await vi.advanceTimersByTimeAsync(10)
        S.statusIndicator.set("")
        save.saveComplete({ closeWhenFinished: true })
        await vi.advanceTimersByTimeAsync(21000)
        expect(closes()).toBe(0)
        expect(get(S.activePopup)).toBe("unsaved")
    })
    it("N2-d: save responde em 5 s: fecha normal", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(5000)
        await responder(ultimoSave())
        expect(closes()).toBe(1)
    })
    it("N2-f: SAVE2 atrasado do fechar velho nao fecha com o fechar novo pendente; o novo fecha", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        const a = ultimoSave()
        await vi.advanceTimersByTimeAsync(20000) // teto
        await vi.advanceTimersByTimeAsync(61000)
        S.statusIndicator.set("")
        save.save(true) // "Salvar e sair"
        await vi.advanceTimersByTimeAsync(10)
        const b = ultimoSave()
        expect(b.customTriggers.aliancaFechar).not.toBe(a.customTriggers.aliancaFechar)
        await responder(a)
        expect(closes()).toBe(0)
        await responder(b)
        expect(closes()).toBe(1)
    })
    it("item 1c: fechar na fila sem save em voo nunca prende: 20 s -> janela Sair", async () => {
        S.statusIndicator.set("saving")
        S.saved.set(false)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(20100)
        expect(get(S.activePopup)).toBe("unsaved")
        save.initializeClosing() // volta a agir
        expect(get(S.activePopup)).not.toBe(null)
    })
    it("item 1: marca vencida (6 min) nao prende o X", async () => {
        S.providerConnections.set({ churchApps: true } as any)
        m.syncLento = true
        save.initializeClosing() // fica na nuvem para sempre
        await vi.advanceTimersByTimeAsync(10)
        m.isSyncing = false
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        expect((cloud.syncWithCloud as any).mock.calls.length).toBe(1)
        await vi.advanceTimersByTimeAsync(6 * 60 * 1000 + 1000)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        expect((cloud.syncWithCloud as any).mock.calls.length).toBe(2)
    })
})

describe("A2 (fechar do sistema: Main.CLOSE com true)", () => {
    it("tudo salvo: faz um save completo mesmo assim e fecha sem nuvem", async () => {
        S.providerConnections.set({ churchApps: true } as any)
        save.initializeClosing(true)
        await vi.advanceTimersByTimeAsync(10)
        expect(enviados("SAVE").length).toBe(1)
        await responder(ultimoSave())
        expect((cloud.syncWithCloud as any).mock.calls.length).toBe(0)
        expect(closes()).toBe(1)
    })
    it("gravacao falhou: fecha mesmo assim e nao abre a janela Sair", async () => {
        save.initializeClosing(true)
        await vi.advanceTimersByTimeAsync(10)
        await responder(ultimoSave(), true)
        expect(get(S.activePopup)).not.toBe("unsaved")
        expect(closes()).toBe(1)
    })
    it("save sem resposta: 20 s e fecha", async () => {
        save.initializeClosing(true)
        await vi.advanceTimersByTimeAsync(21500)
        expect(closes()).toBe(1)
    })
    it("X do operador em curso + desligamento: vira fechar do sistema (sem janela Sair na falha)", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await vi.advanceTimersByTimeAsync(10)
        save.initializeClosing(true)
        await responder(ultimoSave(), true)
        expect(closes()).toBe(1)
    })
})

const avancar = (ms: number) => vi.advanceTimersByTimeAsync(ms)
describe("critica v2", () => {
    it("C1: espera direta (X com tudo salvo, autosave em voo) + desligamento + autosave falha -> deveria fechar", async () => {
        save.save(false, { autosave: true })
        await avancar(1)
        const auto = ultimoSave()
        save.initializeClosing() // X operador, saved=true -> espera direta
        await avancar(200)
        save.initializeClosing(true) // Windows desligando: vira sistema
        await responder(auto, true) // autosave falha
        await avancar(500)
        expect(closes()).toBe(1)
    })
    it("C2: SAVE2 duplicado do fechar com nuvem lenta -> CLOSE antes de a nuvem terminar?", async () => {
        S.providerConnections.set({ churchApps: true } as any)
        m.syncLento = true
        S.saved.set(false)
        save.initializeClosing()
        await avancar(1)
        const d = ultimoSave()
        void save.saveComplete({ closeWhenFinished: true, customTriggers: { ...d.customTriggers, aliancaChaves: [], aliancaFalhas: [] } })
        await avancar(10)
        void save.saveComplete({ closeWhenFinished: true, customTriggers: { ...d.customTriggers, aliancaChaves: [], aliancaFalhas: [] } })
        await avancar(2000)
        expect(closes()).toBe(0)
    })
    it("C3: Ctrl+S na fila durante o save do fechar: o 2o save(true) herda o teto que sobrou", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await avancar(1)
        const a = ultimoSave()
        save.save(false) // Ctrl+S, vai para a fila (saving)
        await avancar(15000)
        await responder(a) // o main respondeu aos 15 s; drena a fila com save(true)
        const b = ultimoSave()
        await avancar(6000) // 2o save demora 6 s
        await responder(b)
        expect(get(S.activePopup)).not.toBe("unsaved")
    })
    it("C4: falha, Salvar e sair de novo, ok -> fecha 1x", async () => {
        S.saved.set(false)
        save.initializeClosing()
        await avancar(1)
        await responder(ultimoSave(), true)
        expect(get(S.activePopup)).toBe("unsaved")
        S.statusIndicator.set("")
        save.save(true)
        await avancar(1)
        await responder(ultimoSave())
        expect(closes()).toBe(1)
    })
})

describe("critica v2, menores", () => {
    it("C5 (item 11): o CLOSE nao fechou em 15 s: o X volta a valer", async () => {
        save.closeApp()
        await avancar(1100)
        expect(closes()).toBe(1)
        await avancar(15000)
        save.initializeClosing()
        await avancar(1100)
        expect(closes()).toBe(2)
    })
})
