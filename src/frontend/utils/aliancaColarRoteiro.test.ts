// Leva J, fatia 4: Ctrl+V / Ctrl+D / botão direito no roteiro (aliancaColarRoteiro), com os stores e o histórico falsos
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    history: vi.fn(),
    toast: vi.fn(),
    falha: vi.fn(),
    gravar: vi.fn(),
    load: vi.fn(async () => {}),
    fileInfo: vi.fn(async () => ({}))
}))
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

const sec = (id: string, extra: object = {}) => ({
    id,
    type: "section",
    name: id,
    ...extra
})
const it_ = (id: string) => ({ id, type: "show" })
const alvo = (indice: number, id: string) => {
    const el: any = {
        getAttribute: (n: string) => (n === "data-indice" ? String(indice) : id)
    }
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
    ;(shows as any).set({
        lirios: { name: "Lírios" },
        jo: { name: "João 3:16", category: "scripture" }
    })
    ;(showsCache as any).set({ jo: { name: "João 3:16", slides: { a: {} } } })
    ;(projects as any).set({
        p1: {
            shows: [sec("sirvo_a", { name: "Louvor", data: { sirvo: { blocoId: "a" } } }), it_("lirios"), it_("jo"), sec("b", { name: "Palavra" }), it_("x"), sec("sirvo_fim")]
        }
    })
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
        expect(m.toast).toHaveBeenLastCalledWith("Nada entrou: a passagem “João 3:16” não abriu neste computador.")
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
        ;(projects as any).set({
            p1: { shows: [sec("b"), it_("x")], sectionsLocked: true }
        })
        colarNoRoteiro([{ ...it_("x"), index: 1 }], "duplicar")
        await espera()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenLastCalledWith("Nada foi colado: o roteiro está travado.")
    })
    it("item que não existe mais neste computador: entra e avisa alto", async () => {
        ;(projects as any).set({
            p1: {
                shows: [sec("sirvo_a", { name: "Louvor" }), it_("lirios"), sec("b", { name: "Palavra" }), it_("sumiu"), sec("sirvo_fim")]
            }
        })
        colarNoRoteiro([{ id: "sumiu", type: "show", name: "Sumiu", index: 3 }], "duplicar")
        await espera()
        await espera()
        expect(ultimaLista()).toEqual(["sirvo_a", "lirios", "b", "sumiu", "sumiu", "sirvo_fim"])
        expect(m.falha).toHaveBeenCalled()
        expect(m.toast.mock.calls.pop()![0]).toMatch(/1 item não existe mais neste computador/)
    })
    it("revisão M3: a seleção velha (o índice aponta para outro item) recusa, não cola no bloco errado", async () => {
        copiarBloco(alvo(0, "sirvo_a"))
        // o Sirvo pôs uma música acima: o índice 4 agora é "b", não mais "x"
        ;(projects as any).update((p: any) => ({
            p1: { shows: [p.p1.shows[0], it_("nova"), ...p.p1.shows.slice(1)] }
        }))
        ;(selected as any).set({ id: "show", data: [{ id: "x", index: 4 }] })
        const { get } = await import("svelte/store")
        const { clipboard } = await import("../stores")
        m.history.mockClear()
        colarNoRoteiro(get(clipboard).data, "colar")
        await espera()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenLastCalledWith("O roteiro mudou. Selecione de novo.")
    })
    it("revisão M3: Copiar com seleção velha recusa", () => {
        ;(selected as any).set({
            id: "show",
            data: [
                { id: "lirios", index: 1 },
                { id: "jo", index: 4 }
            ]
        })
        const el = alvo(1, "lirios")
        return import("./aliancaColarRoteiro").then(({ copiarItens }) => {
            copiarItens(el)
            expect(m.toast).toHaveBeenLastCalledWith("O roteiro mudou. Selecione de novo.")
        })
    })
    it("revisão B9: o nome de exibição do show não vai para o item colado", async () => {
        ;(selected as any).set({
            id: "show",
            data: [{ id: "lirios", type: "show", name: "Lírios (ao vivo)", index: 1 }]
        })
        colarNoRoteiro([{ id: "lirios", type: "show", name: "Lírios (ao vivo)", index: 1 }], "duplicar")
        await espera()
        await espera()
        const nova = m.history.mock.calls.filter((c) => c[0].id === "UPDATE").pop()![0].newData.data
        expect(nova.filter((i: any) => i.id === "lirios").every((i: any) => i.name === undefined)).toBe(true)
    })
    it("revisão B4: arquivo que não deu para conferir avisa alto (não engole)", async () => {
        m.fileInfo.mockRejectedValueOnce(new Error("ipc"))
        ;(projects as any).set({
            p1: {
                shows: [sec("b", { name: "Palavra" }), { id: "C:/v.mp4", type: "video", name: "v" }]
            }
        })
        colarNoRoteiro([{ id: "C:/v.mp4", type: "video", name: "v", index: 1 }], "duplicar")
        await espera()
        await espera()
        expect(m.falha.mock.calls.some((c) => String(c[1]).includes("nao deu para conferir"))).toBe(true)
    })
})
