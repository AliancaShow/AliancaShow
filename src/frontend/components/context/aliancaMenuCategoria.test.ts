import { beforeEach, describe, expect, it, vi } from "vitest"

const chamadas = vi.hoisted(() => ({ toasts: [] as string[], acesso: {} as any }))
vi.mock("../../utils/common", () => ({ newToast: (t: string) => chamadas.toasts.push(t) }))
vi.mock("../../utils/profile", () => ({ getAccess: () => chamadas.acesso }))
vi.mock("../../utils/aliancaBibliotecaMidia", () => ({ apagarCategoria: () => true }))
vi.mock("../helpers/output", () => ({ findMatchingOut: () => null }))
vi.mock("../../utils/popup", () => ({ confirmCustom: async () => false }))
vi.mock("../../utils/aliancaFalha", () => ({ falhaAlta: () => {} }))
vi.mock("../../utils/aliancaPastasMidia", async () => {
    const { mediaTags } = await import("../../stores")
    const { derived } = await import("svelte/store")
    return {
        membros: derived(mediaTags, () => ({}) as { [id: string]: string[] }),
        mudarComportamento: (id: string, parcial: any) => mediaTags.update((t: any) => ({ ...t, [id]: { ...t[id], aliancaPasta: { ...t[id].aliancaPasta, ...parcial } } })),
        quantasComAjuste: () => 0,
        voltarTodasPraPasta: () => {}
    }
})

import { get } from "svelte/store"
import { mediaTags } from "../../stores"
import { trocarTela } from "../../utils/aliancaTela"
import { acaoDaCategoria, categoriaDoElemento, criarItensDaCategoria } from "./aliancaMenuCategoria"

// um elemento falso com data-categoria (o cabecalho da pasta aberta)
const el = (id: string) => ({ closest: (sel: string) => (sel === "[data-categoria]" ? { dataset: { categoria: id } } : null) }) as any

beforeEach(() => {
    chamadas.toasts.length = 0
    chamadas.acesso = {}
    mediaTags.set({ cat_x: { name: "Fundos", color: "", aliancaPasta: { fim: "repetir", camada: "fundo" } } } as any)
    trocarTela("edit", "botao-direito")
})

describe("leva 33: menu da categoria (botao direito)", () => {
    it("categoriaDoElemento so devolve categoria que existe", () => {
        expect(categoriaDoElemento(el("cat_x"))).toBe("cat_x")
        expect(categoriaDoElemento(el("sumiu"))).toBe(null)
        expect(categoriaDoElemento(null)).toBe(null)
    })
    it("enabled do fim_parar vira verdadeiro depois de mediaTags.update; ajuste_seguir e verdadeiro sem ajuste", () => {
        const itens = criarItensDaCategoria(() => el("cat_x"))
        expect(itens.alianca_cat_fim_parar.enabled).toBe(false)
        expect(itens.alianca_cat_fim_repetir.enabled).toBe(true)
        expect(itens.alianca_cat_ajuste_seguir.enabled).toBe(true)
        mediaTags.update((t: any) => ({ ...t, cat_x: { ...t.cat_x, aliancaPasta: { ...t.cat_x.aliancaPasta, fim: "parar", ajuste: "cover" } } }))
        expect(itens.alianca_cat_fim_parar.enabled).toBe(true)
        expect(itens.alianca_cat_ajuste_seguir.enabled).toBe(false)
        expect(itens.alianca_cat_ajuste_cover.enabled).toBe(true)
    })
    it("todo id em items de um alianca_cat_* existe no objeto devolvido", () => {
        const itens = criarItensDaCategoria(() => null)
        for (const [id, item] of Object.entries(itens)) for (const filho of item.items || []) expect(itens[filho], `${id} -> ${filho}`).toBeTruthy()
    })
    it("o rotulo de tirar os ajustes e o resumo do Mostrar", () => {
        const itens = criarItensDaCategoria(() => el("cat_x"))
        expect(itens.alianca_cat_voltar.label).toBe("Nenhuma mídia com ajuste próprio")
        expect(itens.alianca_cat_voltar.style).toContain("opacity")
        expect(itens.alianca_cat_info.label).toBe("repete · fundo · muda no Editar, em Biblioteca")
    })
    it("acaoDaCategoria devolve false para item que nao e da categoria", () => {
        expect(acaoDaCategoria({ id: "alianca_roteiro", menu: {}, contextElem: el("cat_x"), sel: null })).toBe(false)
    })
    it("no Editar o clique muda e da o toast com Ctrl+Z", () => {
        acaoDaCategoria({ id: "alianca_cat_fim_parar", menu: {}, contextElem: el("cat_x"), sel: null })
        expect((get(mediaTags) as any).cat_x.aliancaPasta.fim).toBe("parar")
        expect(chamadas.toasts).toContain('Categoria "Fundos": para no último quadro. Ctrl+Z desfaz')
    })
    it("revisao M5: a opcao que ja tem ✓ nao grava nem da toast", () => {
        const antes = JSON.stringify(get(mediaTags))
        acaoDaCategoria({ id: "alianca_cat_fim_repetir", menu: {}, contextElem: el("cat_x"), sel: null })
        acaoDaCategoria({ id: "alianca_cat_ajuste_seguir", menu: {}, contextElem: el("cat_x"), sel: null })
        expect(JSON.stringify(get(mediaTags))).toBe(antes)
        expect(chamadas.toasts).toEqual([])
    })
    it("no Mostrar o clique nao muda mediaTags (e avisa onde muda)", () => {
        trocarTela("show", "botao-direito")
        const antes = JSON.stringify(get(mediaTags))
        expect(acaoDaCategoria({ id: "alianca_cat_fim_parar", menu: {}, contextElem: el("cat_x"), sel: null })).toBe(true)
        expect(JSON.stringify(get(mediaTags))).toBe(antes)
        expect(chamadas.toasts).toContain("As propriedades da categoria mudam no Editar, em Biblioteca")
    })
    it("perfil so-leitura: tambem nao muda", () => {
        chamadas.acesso = { global: "read" }
        const antes = JSON.stringify(get(mediaTags))
        acaoDaCategoria({ id: "alianca_cat_camada_frente", menu: {}, contextElem: el("cat_x"), sel: null })
        expect(JSON.stringify(get(mediaTags))).toBe(antes)
    })
    it("categoria que sumiu com o menu aberto: avisa e nao faz nada", () => {
        expect(acaoDaCategoria({ id: "alianca_cat_fim_parar", menu: {}, contextElem: el("sumiu"), sel: null })).toBe(true)
        expect(chamadas.toasts).toContain("A categoria não existe mais. Abra o menu de novo.")
    })
})
