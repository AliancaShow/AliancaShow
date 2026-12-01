// leva B ("aprovo salvar-logo"): a fila do save, o "salvo" no clone, a falha do main e a espera antes de fechar (save.ts, vigiado; so teste aqui).
// sendMain, stores reais, common/nuvem/acoes mockados. Cada teste carrega save.ts de novo (o estado da fila e do modulo).
import { get } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../IPC/main", () => ({ sendMain: vi.fn() }))
vi.mock("../components/actions/actions", () => ({ customActionActivation: vi.fn() }))
vi.mock("../components/drawer/pages/interactions", () => ({ stopAllInteractions: vi.fn(async () => {}) }))
vi.mock("../components/helpers/output", () => ({ isOutCleared: vi.fn(() => true) }))
vi.mock("../components/helpers/array", () => ({
    clone: (o: any) => (o === undefined ? o : JSON.parse(JSON.stringify(o))),
    keysToID: (o: any) => Object.entries(o || {}).map(([id, v]: any) => ({ ...v, id })),
    removeDeleted: (a: any[]) => a.filter((x) => !x?.deleted)
}))
vi.mock("./aliancaShowsSalvos", () => ({ rastreioDeSalvos: { salvando: vi.fn(), salvo: vi.fn() } }))
vi.mock("./cloudSync", () => ({ socketDisconnect: vi.fn(async () => {}), syncWithCloud: vi.fn(async () => {}) }))
vi.mock("./drive", () => ({ syncDrive: vi.fn() }))
vi.mock("./remoteController", () => ({ autoDisableRemoteController: vi.fn(), stopRemoteController: vi.fn(async () => {}) }))
// o mock de common fica guardado entre os resetModules: as lojas da vez vem por aqui
const m = vi.hoisted(() => ({ lojas: null as any }))
vi.mock("./common", () => ({ newToast: vi.fn(), startAutosave: vi.fn(), setStatus: vi.fn((x: string) => m.lojas.statusIndicator.set(x)) }))

import { Main } from "../../types/IPC/Main"
import { sendMain } from "../IPC/main"

type Mod = typeof import("./save")
type Lojas = typeof import("../stores")
let sv: Mod
let S: Lojas

const enviados = () => (sendMain as any).mock.calls.filter((c: any[]) => c[0] === Main.SAVE).map((c: any[]) => c[1])
const fechou = () => (sendMain as any).mock.calls.some((c: any[]) => c[0] === Main.CLOSE)
/** a resposta do main (SAVE2) para o ultimo envio */
const responder = (extra: any = {}) => {
    const ultimo = enviados().at(-1)
    return sv.saveComplete({ closeWhenFinished: !!ultimo?.closeWhenFinished, customTriggers: { ...(ultimo?.customTriggers || {}), ...extra } })
}
const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
}

beforeEach(async () => {
    vi.useFakeTimers()
    vi.resetModules()
    vi.clearAllMocks()
    S = await import("../stores")
    m.lojas = S
    sv = await import("./save")
    S.statusIndicator.set(null as any)
    S.saved.set(false)
    S.activePopup.set(null)
    S.driveData.set({ disabled: true } as any)
    S.special.set({})
})
afterEach(() => {
    vi.useRealTimers()
})

describe("fila do save", () => {
    it("Ctrl+S durante save vai para a fila e roda no SAVE2; o 'saved' so aparece depois do segundo", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        expect(get(S.statusIndicator)).toBe("saving")
        sv.save()
        vi.runOnlyPendingTimers()
        expect(enviados()).toHaveLength(1)
        await responder()
        vi.runOnlyPendingTimers()
        expect(enviados()).toHaveLength(2)
        expect(get(S.statusIndicator)).toBe("saving")
        await responder()
        expect(get(S.statusIndicator)).toBe("saved")
        expect(sv.salvamentoEmVoo()).toBe(false)
    })

    it("tres pedidos durante um save viram um; com fechar no meio, o da fila fecha", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        sv.save()
        sv.save(true)
        sv.save()
        await responder()
        vi.runOnlyPendingTimers()
        const e = enviados()
        expect(e).toHaveLength(2)
        expect(e[1].closeWhenFinished).toBe(true)
    })

    it("mudanca depois do clone deixa saved=false depois do SAVE2", async () => {
        sv.save()
        expect(get(S.saved)).toBe(true) // salvo vale a partir do clone
        vi.runOnlyPendingTimers()
        S.saved.set(false) // mudou enquanto o disco gravava
        await responder()
        expect(get(S.saved)).toBe(false)
    })

    it("o backup automatico (backup+isAutoBackup) nao marca saved=true", () => {
        sv.save(false, { backup: true, isAutoBackup: true })
        expect(get(S.saved)).toBe(false)
    })

    it("SAVE2 com aliancaFalhas: saved=false, fila e status limpos; com closeWhenFinished abre 'unsaved' e NAO manda Main.CLOSE", async () => {
        sv.save(true)
        vi.runOnlyPendingTimers()
        sv.save() // na fila
        await responder({ aliancaFalhas: [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }] })
        vi.runOnlyPendingTimers()
        await flush()
        expect(get(S.saved)).toBe(false)
        expect(get(S.statusIndicator)).toBe("")
        expect(get(S.activePopup)).toBe("unsaved")
        expect(enviados()).toHaveLength(1) // a fila foi limpa
        expect(fechou()).toBe(false)
    })

    it("A3: o fechar que estava na fila nao some calado quando o save em voo falha", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        sv.save(true) // X durante o Ctrl+S
        await responder({ aliancaFalhas: [{ chave: "geral", arquivo: "", erro: "x" }] })
        expect(get(S.activePopup)).toBe("unsaved")
        expect(fechou()).toBe(false)
    })

    it("I2: fechar direto (tudo 'salvo') durante um save que falha nao manda Main.CLOSE", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        expect(get(S.saved)).toBe(true)
        const direto = sv.saveComplete({ closeWhenFinished: true })
        await vi.advanceTimersByTimeAsync(300)
        await responder({ aliancaFalhas: [{ chave: "SETTINGS", arquivo: "settings.json", erro: "EPERM" }] })
        await vi.advanceTimersByTimeAsync(300)
        await direto
        expect(get(S.activePopup)).toBe("unsaved")
        expect(get(S.saved)).toBe(false)
        expect(fechou()).toBe(false)
    })

    it("A2: falha antiga + algo pos saved=true sem gravar: o fechar direto (sem save em voo) nao fecha calado", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        await responder({ aliancaFalhas: [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }] })
        S.saved.set(true) // ex.: setShow/cloudSync
        await sv.saveComplete({ closeWhenFinished: true })
        expect(get(S.activePopup)).toBe("unsaved")
        expect(fechou()).toBe(false)
    })

    // riscos do fechar (N2): a espera direta nao fecha mais calada aos 10 s; espera a resposta (teto de 20 s, depois pergunta)
    it("fechar direto espera o save em voo; com mudanca no meio, pede save(true) quando ele responde", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        const direto = sv.saveComplete({ closeWhenFinished: true })
        S.saved.set(false)
        await vi.advanceTimersByTimeAsync(10200)
        expect(fechou()).toBe(false)
        expect(enviados()).toHaveLength(1)
        await responder()
        await vi.advanceTimersByTimeAsync(200)
        await direto
        expect(fechou()).toBe(false)
        expect(enviados().at(-1).closeWhenFinished).toBe(true)
    })

    it("fechar direto com o main sem responder: aos 20 s pergunta (janela Sair) e nao fecha", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        const direto = sv.saveComplete({ closeWhenFinished: true })
        await vi.advanceTimersByTimeAsync(11000)
        expect(fechou()).toBe(false)
        await vi.advanceTimersByTimeAsync(9500)
        await direto
        await vi.advanceTimersByTimeAsync(1100)
        expect(fechou()).toBe(false)
        expect(get(S.activePopup)).toBe("unsaved")
        expect(get(sv.fecharParouNoTeto)).toBe(true)
    })

    it("SAVE2 leve nao mexe em saved, no status, na fila nem no emVoo", async () => {
        sv.save()
        vi.runOnlyPendingTimers()
        sv.save() // na fila
        S.saved.set(false)
        await sv.saveComplete({ closeWhenFinished: false, customTriggers: { aliancaLeve: true } })
        expect(get(S.saved)).toBe(false)
        expect(get(S.statusIndicator)).toBe("saving")
        expect(sv.salvamentoEmVoo()).toBe(true)
        expect(enviados()).toHaveLength(1)
        await responder()
        vi.runOnlyPendingTimers()
        expect(enviados()).toHaveLength(2) // a fila seguiu intacta
    })

    it("montarConfiguracoes devolve as mesmas chaves que o save manda no SETTINGS e no SYNCED_SETTINGS", () => {
        const cfg = sv.montarConfiguracoes()
        sv.save()
        vi.runOnlyPendingTimers()
        const e = enviados()[0]
        expect(Object.keys(cfg.SETTINGS).sort()).toEqual(Object.keys(e.SETTINGS).sort())
        expect(Object.keys(cfg.SYNCED_SETTINGS).sort()).toEqual(Object.keys(sv.getSyncedSettings()).sort())
        expect(JSON.stringify(cfg.SYNCED_SETTINGS)).toBe(JSON.stringify(e.SYNCED_SETTINGS))
        expect(Object.keys(cfg.SETTINGS)).toContain("outputs")
        expect(Object.keys(cfg.SETTINGS)).toContain("special")
    })
})

describe("unsavedUpdater (leva B, f)", () => {
    it("esvaziar deletedShows no save nao marca 'nao salvo'; apagar um show marca", async () => {
        sv.unsavedUpdater()
        S.saved.set(true)
        S.deletedShows.set([])
        S.renamedShows.set([])
        await vi.advanceTimersByTimeAsync(10)
        expect(get(S.saved)).toBe(true)
        S.deletedShows.set([{ id: "x", name: "X" }])
        await vi.advanceTimersByTimeAsync(10)
        expect(get(S.saved)).toBe(false)
    })
})
