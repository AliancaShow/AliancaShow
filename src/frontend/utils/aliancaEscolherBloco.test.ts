// Leva K, parte B (B2.3/B2.4): o seletor "Adicionar em qual bloco?" com semPreSelecao e os jeitos de terminar, com stores falsos
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ toast: vi.fn(), motivo: vi.fn((): string | null => null) }))
vi.mock("../stores", async () => {
    const { writable } = await import("svelte/store")
    return {
        activePopup: writable(null),
        activeProject: writable("c1"),
        popupData: writable({}),
        projects: writable({})
    }
})
vi.mock("./common", () => ({ newToast: m.toast }))
vi.mock("./aliancaGaveta", () => ({ motivoSemCulto: m.motivo }))
vi.mock("./aliancaPortaRoteiro", () => ({ porNoBloco: vi.fn() }))
vi.mock("./aliancaSirvo", async () => {
    const { writable } = await import("svelte/store")
    return { sirvo: writable({ cultoId: null }), sirvoRoteiro: writable(null) }
})

import { get } from "svelte/store"
import { activePopup, popupData, projects } from "../stores"
import { escolherBloco, escolherBlocoComFim } from "./aliancaEscolherBloco"
import { seletorAberto } from "./aliancaSeletorAberto"

const sec = (id: string, name: string) => ({ id, type: "section", name })
const pedido = () => (get(popupData) as any).blocos

beforeEach(() => {
    m.toast.mockReset()
    m.motivo.mockReset()
    m.motivo.mockReturnValue(null)
    activePopup.set(null)
    popupData.set({})
    projects.set({ c1: { shows: [sec("a", "Abertura")] } } as any)
})

describe("semPreSelecao", () => {
    it("com UM bloco: sem a opção vem marcado (como antes); com ela, nada marcado", async () => {
        const a = escolherBlocoComFim({ subtitulo: "x" })
        expect(pedido().marcada).toBe(0)
        activePopup.set(null)
        await a
        const b = escolherBlocoComFim({ subtitulo: "x", semPreSelecao: true })
        expect(pedido().marcada).toBe(null)
        activePopup.set(null)
        await b
    })
})

describe("como o seletor terminou", () => {
    it("escolheu: devolve o bloco", async () => {
        const r = escolherBlocoComFim({ subtitulo: "x", semPreSelecao: true })
        expect(get(activePopup)).toBe("confirm")
        expect(get(seletorAberto)).toBe(true)
        ;(get(popupData) as any).trigger(0)
        activePopup.set(null)
        expect(await r).toEqual({ como: "escolheu", escolha: { destino: { cabecalhoId: "a" }, projetoId: "c1", nome: "Abertura" } })
        expect(get(seletorAberto)).toBe(false)
        expect(get(popupData)).toEqual({})
    })
    it("fechou: activePopup virou null sem escolha", async () => {
        const r = escolherBlocoComFim({ subtitulo: "x" })
        activePopup.set(null)
        expect(await r).toEqual({ como: "fechou" })
    })
    it("outraJanela: activePopup virou outra janela", async () => {
        const r = escolherBlocoComFim({ subtitulo: "x" })
        activePopup.set("settings" as any)
        expect(await r).toEqual({ como: "outraJanela" })
        expect(get(seletorAberto)).toBe(false)
    })
    it("naoAbriu: janela já aberta, ou sem culto (com o motivo em toast)", async () => {
        activePopup.set("settings" as any)
        expect(await escolherBlocoComFim({ subtitulo: "x" })).toEqual({ como: "naoAbriu" })
        expect(m.toast).toHaveBeenLastCalledWith("Feche a janela aberta antes de pôr no roteiro.")
        activePopup.set(null)
        m.motivo.mockReturnValue("abra um culto primeiro")
        expect(await escolherBlocoComFim({ subtitulo: "x" })).toEqual({ como: "naoAbriu" })
        expect(m.toast).toHaveBeenLastCalledWith("Não entrou no roteiro: abra um culto primeiro")
    })
    it("escolherBloco (as portas da leva J) continua devolvendo a escolha ou null", async () => {
        const a = escolherBloco({ subtitulo: "x" })
        ;(get(popupData) as any).trigger(0)
        activePopup.set(null)
        expect((await a)?.nome).toBe("Abertura")
        const b = escolherBloco({ subtitulo: "x" })
        activePopup.set("settings" as any)
        expect(await b).toBe(null)
    })
})
