import { describe, expect, it } from "vitest"
import { abaDepoisDaSelecao, abaQueSeVe, abasDoPainel } from "./aliancaEditarPainelLogica"

const nomes = (e: any) => abasDoPainel({ tipo: "show", vista: "visual", caixas: 1, tipoDaCaixa: "text", ...e }).map((a) => a.nome)

describe("abas da coluna da direita", () => {
    it("musica: Ficha, Slide e, com caixa, Texto (ou o nome do item)", () => {
        expect(nomes({})).toEqual(["Ficha", "Slide", "Texto"])
        expect(nomes({ caixas: 0 })).toEqual(["Ficha", "Slide"])
        expect(nomes({ tipoDaCaixa: "media" })).toEqual(["Ficha", "Slide", "Mídia"])
        expect(nomes({ tipoDaCaixa: "table" })).toEqual(["Ficha", "Slide", "Item"])
    })
    it("modelo nao tem Ficha; sobreposicao so tem a caixa; na Letra a coluna mostra como fica", () => {
        expect(nomes({ tipo: "template" })).toEqual(["Modelo", "Texto"])
        expect(nomes({ tipo: "overlay" })).toEqual(["Texto"])
        expect(nomes({ vista: "letra" })).toEqual(["Como fica no telão", "Ficha"])
    })
    it("aba que sumiu cai na primeira", () => {
        expect(abaQueSeVe([{ id: "ficha" }, { id: "slide" }], "texto")).toBe("ficha")
        expect(abaQueSeVe([], "texto")).toBe("")
    })
    it("escolher a caixa abre Texto, soltar volta a Slide, trocar de slide nao mexe", () => {
        const l = (lugar: string, escolhidas: number) => ({ lugar, escolhidas })
        expect(abaDepoisDaSelecao(l("a", 0), l("a", 1), "ficha")).toBe("texto")
        expect(abaDepoisDaSelecao(l("a", 1), l("a", 0), "texto")).toBe("slide")
        expect(abaDepoisDaSelecao(l("a", 1), l("a", 0), "ficha")).toBeNull()
        expect(abaDepoisDaSelecao(l("a", 1), l("b", 0), "texto")).toBeNull()
        expect(abaDepoisDaSelecao(l("a", 0), l("b", 1), "ficha")).toBeNull()
    })
})
