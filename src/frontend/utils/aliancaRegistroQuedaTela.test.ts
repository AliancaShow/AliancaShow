// Leva K: a migalha do item aberto (so id, nome do show e nome do arquivo; nunca a pasta)
import { describe, expect, it, vi } from "vitest"

vi.mock("../stores", async () => {
    const { writable } = await import("svelte/store")
    return { activePage: writable("show"), activeShow: writable(null), shows: writable({}) }
})
vi.mock("./aliancaAvisos", () => ({ avisar: vi.fn() }))

describe("migalhaDoItem", () => {
    it("show: id e nome", async () => {
        const { migalhaDoItem } = await import("./aliancaRegistroQuedaTela")
        expect(migalhaDoItem({ id: "abc", type: "show" }, "TESTE NDI")).toBe('show abc "TESTE NDI"')
        expect(migalhaDoItem({ id: "abc" }, undefined)).toBe("show abc")
    })
    it("midia: tipo e so o nome do arquivo", async () => {
        const { migalhaDoItem } = await import("./aliancaRegistroQuedaTela")
        expect(migalhaDoItem({ id: "C:\\Users\\fulano\\Videos\\culto.mp4", type: "video" }, undefined)).toBe("video culto.mp4")
        expect(migalhaDoItem({ id: "C:/x/y/f.png", type: "image", name: "f.png" }, undefined)).toBe("image f.png")
    })
    it("sem item: null", async () => {
        const { migalhaDoItem } = await import("./aliancaRegistroQuedaTela")
        expect(migalhaDoItem(null, undefined)).toBeNull()
        expect(migalhaDoItem({}, undefined)).toBeNull()
    })
})

describe("ligarRegistroDeQuedaNaTela", () => {
    it("pede o aviso, poe na linha com 'Abrir registro' e manda as migalhas da pagina e do show", async () => {
        const enviados: any[] = []
        const ouvintes: Record<string, (d: any) => void> = {}
        ;(globalThis as any).window = { api: { send: (c: string, d: any) => enviados.push([c, d]), receive: (c: string, f: any) => (ouvintes[c] = f), removeListener: vi.fn() } }
        const tela = await import("./aliancaRegistroQuedaTela")
        const stores: any = await import("../stores")
        const { avisar } = (await import("./aliancaAvisos")) as any
        const soltar = tela.ligarRegistroDeQuedaNaTela()
        expect(enviados.some(([c]) => c === tela.CANAL_PEDIR_AVISO)).toBe(true)
        ouvintes[tela.CANAL_AVISO]({ aviso: "O AliançaShow fechou sozinho às 12:52. Registro salvo." })
        expect(avisar).toHaveBeenCalledWith("O AliançaShow fechou sozinho às 12:52. Registro salvo.", "aviso", "registro-queda", expect.objectContaining({ acao: expect.objectContaining({ rotulo: "Abrir registro" }) }))
        stores.shows.set({ abc: { name: "TESTE NDI" } })
        stores.activeShow.set({ id: "abc", type: "show" })
        stores.activePage.set("edit")
        const migs = enviados.filter(([c]) => c === tela.CANAL_MIGALHA).map(([, d]) => d)
        expect(migs).toContainEqual({ t: "show", d: 'show abc "TESTE NDI"' })
        expect(migs).toContainEqual({ t: "pagina", d: "edit" })
        expect(migs).toContainEqual({ t: "editor", d: 'show abc "TESTE NDI"' })
        soltar()
        delete (globalThis as any).window
    })
})
