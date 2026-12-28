import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("../components/helpers/history", async () => {
    const { undoHistory, media, mediaTags } = await import("../stores")
    const { aplicarEstado } = await import("./aliancaPastasMidiaLogica")
    return {
        history: vi.fn((o: any) => {
            media.update((m) => (aplicarEstado(o.newData, { media: m, mediaTags: get(mediaTags) as any }), m))
            undoHistory.update((h: any) => [...h, { ...o, time: Date.now() + 5 }])
        })
    }
})
vi.mock("./common", () => ({ newToast: vi.fn() }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: vi.fn() }))
vi.mock("./aliancaConfigRascunho", () => ({ aceitarCaminhosNaFoto: vi.fn() }))
const { history } = await import("../components/helpers/history")
const { falhaAlta } = await import("./aliancaFalha")
const { media, mediaFolders, mediaTags, undoHistory } = await import("../stores")
const { copiador, guardarNoAcervo, ligarAcervo } = await import("./aliancaAcervo")

const A = "C:\\Users\\i\\OneDrive\\ACERVO"
const S = "C:\\Users\\i\\Documents\\AliancaShow\\Online\\Sirvo\\Av__a7b9a33a\\Av__9a7affed.png"
const COPIA = A + "\\04 EVENTOS\\Av.png"
beforeEach(() => {
    vi.clearAllMocks()
    undoHistory.set([])
    mediaFolders.set({ a: { path: A + "\\01" }, e: { path: A + "\\04 EVENTOS" } } as any)
    mediaTags.set({ ev: { name: "Eventos", color: "", aliancaPasta: { fim: "parar", camada: "frente" }, aliancaDeDisco: ["e"] } } as any)
    media.set({ [S]: { tags: ["ev", "alianca:bib"], filter: "blur" } } as any)
    copiador.perguntar = vi.fn(async () => ({ ok: true as const, caminho: COPIA, reaproveitado: false }))
})

describe("leva 46: guardar no acervo", () => {
    it("a categoria passa a usar a copia (com os ajustes) e o original sai dela", async () => {
        expect(await guardarNoAcervo([{ caminho: S, categoria: "ev" }])).toBe(1)
        expect(copiador.perguntar).toHaveBeenCalledWith({ origem: S, pasta: A + "\\04 EVENTOS" })
        expect((get(media) as any)[COPIA]).toEqual({ filter: "blur", tags: ["ev", "alianca:bib"] })
        expect((get(media) as any)[S].tags).toBeUndefined()
        expect(history).toHaveBeenCalledTimes(1)
    })
    it("copia falhou: nada sai do lugar e a falha aparece", async () => {
        copiador.perguntar = vi.fn(async () => ({ ok: false as const, erro: "não há espaço no disco" }))
        expect(await guardarNoAcervo([{ caminho: S, categoria: "ev" }])).toBe(0)
        expect((get(media) as any)[S].tags).toEqual(["ev", "alianca:bib"])
        expect(falhaAlta).toHaveBeenCalled()
    })
    it("mudou de categoria (ou Ctrl+Z) durante a copia: nao troca", async () => {
        copiador.perguntar = vi.fn(async () => (media.set({ [S]: { tags: [] } } as any), { ok: true as const, caminho: COPIA, reaproveitado: false }))
        expect(await guardarNoAcervo([{ caminho: S, categoria: "ev" }])).toBe(0)
        expect(history).not.toHaveBeenCalled()
    })
    it("o vigia: acao nova copia uma vez; historico antigo, desfazer e refazer nao copiam", async () => {
        const acao = (time: number) => ({ id: "MEDIA_PASTA", time, newData: { midia: { [S]: { tags: ["ev", "alianca:bib"] } } } }) as any
        const desligar = ligarAcervo()
        const antiga = acao(Date.now() - 1000)
        undoHistory.set([antiga])
        const nova = acao(Date.now() + 1)
        undoHistory.set([antiga, nova])
        await vi.waitFor(() => expect(history).toHaveBeenCalledTimes(1))
        undoHistory.set([antiga])
        undoHistory.set([antiga, nova])
        await new Promise((r) => setTimeout(r, 30))
        expect(copiador.perguntar).toHaveBeenCalledTimes(1)
        desligar()
    })
})
