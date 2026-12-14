// Leva J, fatia 4: Ctrl+V / Ctrl+D / botão direito no roteiro (aliancaColarRoteiro), com os stores e o histórico falsos
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ history: vi.fn(), toast: vi.fn(), falha: vi.fn(), gravar: vi.fn(), load: vi.fn(async () => {}), fileInfo: vi.fn(async () => ({})) }))
vi.mock("../stores", async () => {
    const { writable } = await import("svelte/store")
    return {
        activePage: writable("show"),
        activeProject: writable("p1"),
        clipboard: writable({ id: null, data: [] }),
        editingProjectTemplate: writable(null),
        effects: writable({}),
        folders: writable({}),
        overlays: writable({}),
        projects: writable({}),
        projectTemplates: writable({}),
        selected: writable({ id: null, data: [] }),
        shows: writable({}),
        showsCache: writable({})
    }
})
vi.mock("../components/helpers/history", () => ({ history: m.history }))
vi.mock("../components/helpers/setShow", () => ({ loadShows: m.load }))
vi.mock("../IPC/main", () => ({ requestMain: m.fileInfo }))
vi.mock("./common", () => ({ newToast: m.toast }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: m.falha }))
vi.mock("./aliancaGravarShow", () => ({ gravarNoDisco: m.gravar }))
vi.mock("./profile", () => ({ getAccess: () => ({}) }))

import { activePage, projects, selected, shows, showsCache } from "../stores"
import { colarNoRoteiro, colarPeloMenu, copiarBloco, temBlocoCopiado, temItensCopiados } from "./aliancaColarRoteiro"

const sec = (id: string, extra: object = {}) => ({ id, type: "section", name: id, ...extra })
const it_ = (id: string) => ({ id, type: "show" })
const alvo = (indice: number, id: string) => {
    const el: any = { getAttribute: (n: string) => (n === "data-indice" ? String(indice) : id) }
    return { closest: () => el } as any
}
const espera = () => new Promise((r) => setTimeout(r, 0))
const ultimaLista = () =>
    m.history.mock.calls
        .filter((c) => c[0].id === "UPDATE")
        .pop()?.[0]
        .newData.data.map((i: any) => i.id)

beforeEach(() => {
    for (const f of [m.history, m.toast, m.falha, m.gravar, m.load]) f.mockClear()
    ;(activePage as any).set("show")
    ;(selected as any).set({ id: null, data: [] })
    ;(shows as any).set({ lirios: { name: "Lírios" }, jo: { name: "João 3:16", category: "scripture" } })
    ;(showsCache as any).set({ jo: { name: "João 3:16", slides: { a: {} } } })
    ;(projects as any).set({ p1: { shows: [sec("sirvo_a", { name: "Louvor", data: { sirvo: { blocoId: "a" } } }), it_("lirios"), it_("jo"), sec("b", { name: "Palavra" }), it_("x"), sec("sirvo_fim")] } })
})

describe("copiar e colar no roteiro", () => {
    it("Copiar bloco → Ctrl+V com seleção num item da Palavra: o bloco entra depois da Palavra, sem Sirvo, com a Bíblia duplicada", async () => {
        copiarBloco(alvo(0, "sirvo_a"))
        expect(temBlocoCopiado()).toBe(true)
        expect(temItensCopiados()).toBe(false)
        expect(m.toast).toHaveBeenLastCalledWith("Bloco “Louvor” copiado (2 itens)")
        ;(selected as any).set({ id: "show", data: [{ id: "x", index: 4 }] })
        const { get } = await import("svelte/store")
        const { clipboard } = await import("../stores")
        colarNoRoteiro(get(clipboard).data, "colar")
        await espera()
        await espera()
        const ids = ultimaLista()
        expect(ids.slice(0, 5)).toEqual(["sirvo_a", "lirios", "jo", "b", "x"])
        expect(ids[5]).not.toBe("sirvo_a") // cabeçalho novo, do operador
        expect(ids[6]).toBe("lirios")
        expect(ids[7]).not.toBe("jo") // a passagem virou show novo
        expect(ids[8]).toBe("sirvo_fim")
        const showsCall = m.history.mock.calls.find((c) => c[0].id === "SHOWS")![0]
        expect(showsCall.newData.data[0].id).toBe(ids[7])
        expect(m.gravar).toHaveBeenCalledWith(ids[7])
        expect(m.toast).toHaveBeenLastCalledWith("Bloco “Louvor” colado depois de “Palavra”")
    })
    it("a passagem não abre: nada é colado e o aviso diz qual", async () => {
        ;(showsCache as any).set({})
        copiarBloco(alvo(0, "sirvo_a"))
        colarPeloMenu(null, "fim")
        await espera()
        await espera()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.falha).toHaveBeenCalled()
        expect(m.toast).toHaveBeenLastCalledWith("Não colei: a passagem “João 3:16” não abriu neste computador.")
    })
    it("Ctrl+D: a seleção entra no fim do bloco dela", async () => {
        colarNoRoteiro([{ ...it_("lirios"), index: 1 }], "duplicar")
        await espera()
        await espera()
        expect(ultimaLista()).toEqual(["sirvo_a", "lirios", "jo", "lirios", "b", "x", "sirvo_fim"])
    })
    it("itens sem lugar: recusa; fora do Mostrar: recusa", async () => {
        colarNoRoteiro([it_("lirios")], "colar")
        await espera()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenLastCalledWith("Escolha o bloco: botão direito num item ou bloco → Colar aqui.")
        ;(activePage as any).set("edit")
        colarNoRoteiro([it_("lirios")], "duplicar")
        expect(m.toast).toHaveBeenLastCalledWith("Abra o Mostrar para colar no roteiro.")
    })
    it("roteiro travado: recusa", async () => {
        ;(projects as any).set({ p1: { shows: [sec("b"), it_("x")], sectionsLocked: true } })
        colarNoRoteiro([{ ...it_("x"), index: 1 }], "duplicar")
        await espera()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenLastCalledWith("Não colei: o roteiro está travado.")
    })
    it("item que não existe mais neste computador: entra e avisa alto", async () => {
        colarNoRoteiro([{ id: "sumiu", type: "show", name: "Sumiu", index: 4 }], "duplicar")
        await espera()
        await espera()
        expect(ultimaLista()).toContain("sumiu")
        expect(m.falha).toHaveBeenCalled()
        expect(m.toast.mock.calls.pop()![0]).toMatch(/1 item não existe mais neste computador: Sumiu/)
    })
})
