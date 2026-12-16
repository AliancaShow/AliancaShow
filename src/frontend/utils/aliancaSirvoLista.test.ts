// Leva K, revisão M2/M3: a passada das Listas com os stores falsos (show que não abre não vira laço; pendência limpa)
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ load: vi.fn(async (_ids: string[]) => {}), set: vi.fn(), falha: vi.fn(), gravar: vi.fn() }))
vi.mock("../stores", async () => {
    const { writable } = await import("svelte/store")
    return { activeEdit: writable({}), historyCacheCount: writable(100), outputs: writable({}), redoHistory: writable([]), saved: writable(true), shows: writable({}), showsCache: writable({}), special: writable({}), templateCategories: writable({}), templates: writable({}), undoHistory: writable([]) }
})
vi.mock("../components/helpers/setShow", () => ({ loadShows: m.load, setShow: m.set }))
vi.mock("../components/helpers/array", () => ({ clone: (x: any) => JSON.parse(JSON.stringify(x)) }))
vi.mock("../components/helpers/show", () => ({ checkName: (n: string) => n }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn() }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: m.falha }))
vi.mock("./aliancaGravarShow", () => ({ gravarNoDisco: m.gravar }))
vi.mock("./aliancaSirvoMaterial", async () => {
    const { writable } = await import("svelte/store")
    return { sirvoMaterialEstado: writable({ baixados: [], falhas: [], habilitado: true }) }
})
vi.mock("./aliancaSirvoMusicas", () => ({ marcaDe: () => null }))
vi.mock("./aliancaSirvoMaterialConta", () => ({ marcaDoMaterial: () => null }))
vi.mock("./aliancaSirvoProjeto", () => ({ ordemMudaAteOPonteiro: () => false, papelDoItem: () => null, PREFIXO_SIRVO: "sirvo_" }))
vi.mock("./profile", () => ({ getAccess: () => ({}) }))

import { get } from "svelte/store"
import { shows, showsCache } from "../stores"
import { idDoShow } from "./aliancaListaLogica"
import { aoPedirPassadaDaLista, limparPendentesDaLista, listasPendentes, sincronizarListas, temListaPendente } from "./aliancaSirvoLista"

const LISTA = "d43a0000-77aa-4b1c-9d2e-3f4a5b6c7d8e"
const roteiro = () => ({ event_id: "ev", blocos: [{ id: "b1", lista: { id: LISTA, titulo: "Batizandos", rev: 1, itens: [{ id: "a", ordem: 1, nome: "Ana" }] } }] })
const espera = () => new Promise((r) => setTimeout(r, 0))
const pedir = vi.fn()
aoPedirPassadaDaLista(pedir)

beforeEach(() => {
    m.load.mockReset()
    m.falha.mockReset()
    m.set.mockReset()
    pedir.mockReset()
    showsCache.set({})
    shows.set({})
})

describe("revisão M2: show da Lista no índice que não carrega", () => {
    it("não abriu: UMA falha alta, sem pedir outra passada, e as passadas seguintes não insistem", async () => {
        const id = idDoShow(LISTA)
        shows.set({ [id]: { name: "Batizandos" } } as any)
        m.load.mockImplementation(async () => {}) // resolve, mas o show não entra no cache
        for (let i = 0; i < 4; i++) {
            sincronizarListas(roteiro())
            await espera()
        }
        expect(m.load).toHaveBeenCalledTimes(1)
        expect(pedir).not.toHaveBeenCalled()
        expect(m.falha.mock.calls.filter((c) => c[0] === "lista-carregar")).toHaveLength(1)
        expect(m.set).not.toHaveBeenCalled()
    })
    it("abriu: pede outra passada (e só então escreve)", async () => {
        const id = idDoShow("e43a0000-77aa-4b1c-9d2e-3f4a5b6c7d8e")
        const r = { event_id: "ev", blocos: [{ id: "b1", lista: { id: "e43a0000-77aa-4b1c-9d2e-3f4a5b6c7d8e", titulo: "Outra", rev: 1, itens: [{ id: "a", ordem: 1, nome: "Ana" }] } }] }
        shows.set({ [id]: { name: "Outra" } } as any)
        m.load.mockImplementation(async () => {
            showsCache.set({ [id]: { name: "Outra", slides: {}, layouts: {}, settings: {} } } as any)
        })
        sincronizarListas(r)
        await espera()
        expect(m.load).toHaveBeenCalledTimes(1)
        expect(pedir).toHaveBeenCalledTimes(1)
        expect(m.falha).not.toHaveBeenCalled()
    })
})

describe("revisão M3: a linha 'atualizou' não fica presa", () => {
    it("limparPendentesDaLista e o roteiro sumido zeram a pendência", () => {
        listasPendentes.set([{ showId: "x", titulo: "T", resumo: "r" }])
        expect(temListaPendente()).toBe(true)
        limparPendentesDaLista()
        expect(temListaPendente()).toBe(false)
        listasPendentes.set([{ showId: "x", titulo: "T", resumo: "r" }])
        sincronizarListas(null)
        expect(get(listasPendentes)).toEqual([])
    })
})
