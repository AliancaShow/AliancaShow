import { describe, expect, it } from "vitest"
import { categoriasDaLetra, comAmostra, lugarDaGaleria, modelosDaAba, outrasComOMesmo, tipoDoModelo, valendoNaTela, versiculoNoAr } from "./aliancaGaleriaLogica"

const modelos: any = {
    a: { name: "Branco", category: "louvor", items: [] },
    b: { name: "Rodapé", category: null, items: [] },
    v: { name: "Bíblia LED", category: "scripture", items: [], settings: { aliancaVersoes: { "2": "v2", "3": "" } } },
    v2: { name: "Bíblia dupla", category: "scripture", items: [] },
    l: { name: "Aniversário", category: "alianca_lista", items: [] },
    l2: { name: "Outra lista", category: null, items: [], settings: { aliancaLista: true } }
}
const cats: any = { louvor: { name: "Louvor" }, scripture: { name: "category.scripture", default: true }, alianca_lista: { name: "Modelos da Lista" }, nova: { name: "Nova" } }
const visual: any = { id: "x", nome: "x", retorno: {}, saidas: { tel: { musica: "slide", biblia: "v" }, led: { musica: "a", biblia: "v" }, obs: { biblia: "slide", biblia2: "v2" } } }

describe("abas", () => {
    it("cada modelo mora numa aba so", () => expect(Object.values(modelos).map(tipoDoModelo)).toEqual(["letra", "letra", "biblia", "biblia", "listas", "listas"]))
    it("filtra por aba, categoria e busca", () => {
        expect(modelosDaAba(modelos, cats, { tipo: "letra" }).map((m) => m.id)).toEqual(["a", "b"])
        expect(modelosDaAba(modelos, cats, { tipo: "letra", categoria: "louvor" }).map((m) => m.id)).toEqual(["a"])
        expect(modelosDaAba(modelos, cats, { tipo: "biblia", busca: "biblia d" }).map((m) => m.id)).toEqual(["v2"])
    })
    it("o que esta valendo aparece mesmo sendo de outra aba", () => {
        expect(modelosDaAba(modelos, cats, { tipo: "biblia", valendo: "b" }).map((m) => m.id)).toEqual(["b", "v2", "v"])
        expect(modelosDaAba(modelos, cats, { tipo: "biblia", valendo: "sumiu" })).toHaveLength(2)
    })
    it("as categorias da Letra nao trazem Biblia nem Lista, e a vazia aparece", () => {
        expect(categoriasDaLetra(modelos, cats).map((c) => [c.id, c.total])).toEqual([
            ["todos", 2],
            ["louvor", 1],
            ["nova", 0],
            ["sem_categoria", 1]
        ])
    })
})

describe("o que vale em cada tela", () => {
    it("letra e biblia; 'slide' = sem troca", () => {
        expect(valendoNaTela(visual, modelos, "tel", "letra")).toBe("")
        expect(valendoNaTela(visual, modelos, "led", "letra")).toBe("a")
        expect(valendoNaTela(visual, modelos, "tel", "biblia")).toBe("v")
        expect(valendoNaTela(null, modelos, "tel", "biblia")).toBe("")
    })
    it("2 versoes: do modelo da Biblia; sem modelo na tela, da propria tela", () => {
        expect(valendoNaTela(visual, modelos, "tel", "biblia", "2")).toBe("v2")
        expect(valendoNaTela(visual, modelos, "tel", "biblia", "3")).toBe("")
        expect(valendoNaTela(visual, modelos, "obs", "biblia", "2")).toBe("v2")
    })
    it("diz as telas que mudam junto", () => {
        const telas = ["tel", "led", "obs"].map((id) => ({ id, nome: id.toUpperCase() }))
        expect(outrasComOMesmo(visual, telas, "tel").map((t) => t.nome)).toEqual(["LED"])
        expect(outrasComOMesmo(visual, telas, "obs")).toEqual([])
    })
    it("versiculo no ar", () => {
        const s = { m: { reference: {} }, b: { reference: { type: "scripture" } } }
        expect(versiculoNoAr({ out: { slide: { id: "temp" } } }, s)).toBe(true)
        expect(versiculoNoAr({ out: { slide: { id: "b" } } }, s)).toBe(true)
        expect(versiculoNoAr({ out: { slide: { id: "m" } } }, s)).toBe(false)
        expect(versiculoNoAr({ out: {} }, s)).toBe(false)
        expect(versiculoNoAr({ enabled: false, out: { slide: { id: "temp" } } }, s)).toBe(false)
    })
})

describe("onde a galeria abre", () => {
    const q = { w: 700, h: 600 }
    const j = { w: 1920, h: 1080 }
    it("sem botao, no centro", () => expect(lugarDaGaleria(null, j, q)).toEqual({ left: 610, top: 240, width: 700, height: 600 }))
    it("em cima do botao quando cabe; senao embaixo, sem sair da tela", () => {
        expect(lugarDaGaleria({ left: 300, top: 700, right: 380, bottom: 732 }, j, q)).toMatchObject({ left: 300, top: 92 })
        expect(lugarDaGaleria({ left: 1800, top: 100, right: 1880, bottom: 132 }, j, q)).toMatchObject({ left: 1204, top: 140 })
        expect(lugarDaGaleria({ left: 0, top: 500, right: 80, bottom: 532 }, { w: 1000, h: 640 }, q)).toEqual({ left: 16, top: 24, width: 700, height: 600 })
    })
})

it("a miniatura troca os codigos por um versiculo, sem mexer no modelo", () => {
    const itens = [{ lines: [{ text: [{ value: "{scripture_text}" }, { value: "{scripture1_reference}" }] }] }, { style: "x" }]
    const r = comAmostra(itens)
    expect(r[0].lines[0].text.map((t: any) => t.value)).toEqual(["O Senhor é o meu pastor; nada me faltará.", "Salmos 23.1"])
    expect(itens[0].lines![0].text[0].value).toBe("{scripture_text}")
    expect(r[1]).toBe(itens[1])
})
