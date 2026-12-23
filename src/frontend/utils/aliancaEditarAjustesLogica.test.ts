import { describe, expect, it, vi } from "vitest"
// boxes.ts importa helpers/array, que puxa o app todo (pdfjs precisa de DOM): so o clone interessa aqui
vi.mock("../components/helpers/array", () => ({ clone: (x: any) => JSON.parse(JSON.stringify(x)) }))
import { itemBoxes, textSections } from "../components/edit/values/boxes"
import { itemSections } from "../components/edit/values/item"
import { gruposDaBusca, planoDeAjustes, type SecaoBruta } from "./aliancaEditarAjustesLogica"

const idsDe = (s: SecaoBruta) => [
    ...new Set(
        s.inputs
            .flat()
            .filter((c) => c.type !== "tip")
            .map((c) => c.id + (c.key || ""))
    )
]
const casos: ["box" | "item", string, any][] = [
    ["box", "text", textSections],
    ["item", "item", itemSections],
    ["box", "media", itemBoxes.media!.sections]
]

describe("ajustes do painel Texto", () => {
    it.each(casos)("todo campo de %s/%s tem uma casa, e uma so", (origem, tipo, secoes) => {
        const p = planoDeAjustes(origem, tipo, secoes)!
        for (const [id, s] of Object.entries(secoes as { [k: string]: SecaoBruta })) {
            for (const campo of idsDe(s)) {
                const casas = [...p.fixas, ...p.ajustes].filter((a) => a.secao === id && (a.ids === null || a.ids.includes(campo)))
                expect(casas.length, `${id}/${campo}`).toBe(1)
            }
        }
        expect(new Set(p.ajustes.map((a) => a.chave)).size).toBe(p.ajustes.length)
    })
    it("tipo sem plano devolve null (as secoes ficam inteiras)", () => {
        expect(planoDeAjustes("box", "timer", {})).toBeNull()
        expect(planoDeAjustes("box", "clock", {})).toBeNull()
    })
    it("campo novo do FreeShow aparece com o proprio rotulo", () => {
        const p = planoDeAjustes("box", "text", { nova: { inputs: [[{ id: "style", key: "xpto", values: { label: "Xpto" } }]] } })!
        expect(p.ajustes).toEqual([{ chave: "box:nova:stylexpto", secao: "nova", ids: ["stylexpto"], rotulo: "Xpto", grupo: "Texto" }])
    })
    it("fonte, tamanho, cor, alinhar e posicao ficam sempre a vista", () => {
        const t = planoDeAjustes("box", "text", textSections as any)!
        expect(t.fixas.map((f) => f.secao)).toEqual(["default", "align"])
        expect(planoDeAjustes("item", "item", itemSections as any)!.fixas).toEqual([{ secao: "position", ids: null }])
    })
    it("a busca ignora acento, esconde o que ja esta em uso e agrupa", () => {
        const l = [
            { rotulo: "Rotação", grupo: "Caixa" as const, emUso: false },
            { rotulo: "Sombra do texto", grupo: "Texto" as const, emUso: false },
            { rotulo: "Contorno", grupo: "Texto" as const, emUso: true }
        ]
        expect(gruposDaBusca(l, "rotacao").map((g) => g.itens.length)).toEqual([1])
        expect(gruposDaBusca(l, "").map((g) => g.grupo)).toEqual(["Texto", "Caixa"])
        expect(gruposDaBusca(l, "contorno")).toEqual([])
    })
})
