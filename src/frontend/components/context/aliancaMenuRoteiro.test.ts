// Leva J: "Novo bloco" em qualquer ponto do roteiro (cabeçalho do Sirvo, item, rodapé, espaço vazio)
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ history: vi.fn(), toast: vi.fn(), mover: vi.fn(), colar: vi.fn(), copiarBloco: vi.fn() }))
vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return { activeProject: writable("p1"), projects: writable({}), editingProjectTemplate: writable(false) }
})
vi.mock("../helpers/history", () => ({ history: m.history }))
vi.mock("../../utils/common", () => ({ newToast: m.toast }))
vi.mock("../../utils/aliancaFalha", () => ({ falhaAlta: vi.fn() }))
vi.mock("../../utils/aliancaSirvoConduzir", () => ({ moverBlocoNoSirvo: m.mover }))
vi.mock("../../utils/aliancaColarRoteiro", () => ({ colarPeloMenu: m.colar, copiarBloco: m.copiarBloco, copiarItens: vi.fn(), temBlocoCopiado: () => true, temItensCopiados: () => false }))

import { activeProject, projects } from "../../stores"
import { acaoDoRoteiro } from "./aliancaMenuRoteiro"
import { DO_ROTEIRO, NOVOS } from "./aliancaMenusBibliotecaLayouts"

const sec = (id: string) => ({ id, type: "section", name: id })
const lista = [sec("sirvo_a"), { id: "x", type: "show" }, sec("sirvo_b"), sec("sirvo_fim"), { id: "y", type: "show" }]
const alvo = (indice?: number, id?: string) => {
    if (indice === undefined) return { closest: () => null } as any
    const el: any = { getAttribute: (n: string) => (n === "data-indice" ? String(indice) : id) }
    return { closest: () => el } as any
}
const novo = (contextElem: any) => acaoDoRoteiro({ id: "alianca_novo_bloco", contextElem })

beforeEach(() => {
    m.history.mockReset()
    m.toast.mockReset()
    ;(activeProject as any).set("p1")
    ;(projects as any).set({ p1: { shows: lista, sirvo: { eventId: "e" } } })
})

describe("Novo bloco (leva J)", () => {
    it("só trata o próprio item", () => expect(acaoDoRoteiro({ id: "alianca_tirar", contextElem: null })).toBe(false))
    it("espaço vazio: antes do rodapé", () => {
        expect(novo(alvo())).toBe(true)
        expect(m.history.mock.calls[0][0].newData).toEqual({ key: "shows", index: 3 })
    })
    it("cabeçalho do Sirvo: depois do bloco dele (não recusa)", () => {
        novo(alvo(0, "sirvo_a"))
        expect(m.history.mock.calls[0][0].newData.index).toBe(2)
    })
    it("item abaixo do rodapé: antes do rodapé", () => {
        novo(alvo(4, "y"))
        expect(m.history.mock.calls[0][0].newData.index).toBe(3)
    })
    it("lista mudou com o menu aberto: avisa e não cria", () => {
        novo(alvo(1, "outro"))
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenCalledWith("O roteiro mudou. Abra o menu de novo.")
    })
    it("roteiro travado: recusa com o motivo", () => {
        ;(projects as any).set({ p1: { shows: lista, sectionsLocked: true } })
        novo(alvo())
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast.mock.calls[0][0]).toMatch(/travado/)
    })
    it("Subir/Descer no roteiro: pede ao Sirvo com o id do bloco", () => {
        expect(acaoDoRoteiro({ id: "alianca_sirvo_descer", contextElem: alvo(2, "sirvo_b") })).toBe(true)
        expect(m.mover).toHaveBeenCalledWith("b", "descer")
    })
    it("copiar e colar vão para aliancaColarRoteiro com o lugar do menu", () => {
        const el = alvo(1, "x")
        acaoDoRoteiro({ id: "alianca_copiar_bloco", contextElem: el })
        expect(m.copiarBloco).toHaveBeenCalledWith(el)
        acaoDoRoteiro({ id: "alianca_colar_fim", contextElem: el })
        expect(m.colar).toHaveBeenCalledWith(el, "fim")
    })
    it("os layouts: todo item e cabeçalho editável do roteiro têm Novo bloco; o do Sirvo, o rodapé e o vazio só ele", () => {
        for (const k of Object.keys(NOVOS).filter((k) => k.startsWith("project_") && !k.startsWith("project_leitura") && !k.endsWith("_outro") && !k.endsWith("_biblioteca"))) expect(NOVOS[k], k).toContain("alianca_novo_bloco")
        expect(NOVOS.project_section_sirvo).toEqual(["alianca_sirvo_subir", "alianca_sirvo_descer", "SEPARATOR", "alianca_copiar_bloco", "alianca_colar_bloco", "alianca_colar_aqui", "SEPARATOR", "alianca_novo_bloco"])
        expect(NOVOS.project_section_rodape).toEqual(["alianca_colar_fim", "SEPARATOR", "alianca_novo_bloco"])
        expect(NOVOS.project_roteiro).toEqual(["alianca_colar_fim", "SEPARATOR", "alianca_novo_bloco"])
        expect(NOVOS.project_leitura_section).toEqual(["alianca_copiar_bloco"])
        expect(NOVOS.project_leitura).toEqual(["alianca_copiar"])
        expect(DO_ROTEIRO).toEqual(["project_section_sirvo", "project_section_rodape", "project_roteiro", "project_leitura_section", "project_leitura"])
        // só leitura nunca cola nem cria
        for (const k of Object.keys(NOVOS).filter((k) => k.startsWith("project_leitura")))
            expect(
                NOVOS[k].filter((i) => i.startsWith("alianca_colar")),
                k
            ).toEqual([])
        for (const k of Object.keys(NOVOS).filter((k) => k.startsWith("project_leitura"))) expect(NOVOS[k], k).not.toContain("alianca_novo_bloco")
    })
})
