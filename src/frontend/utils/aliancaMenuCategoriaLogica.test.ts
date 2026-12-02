import { describe, expect, it } from "vitest"
import { resumoDaPasta, rotuloDosAjustes, textoDaCamadaComMidias, textoDeApagarCategoria, textoDeCategoriaApagada, textoDoToastDeComportamento } from "./aliancaMenuCategoriaLogica"

describe("leva 33: textos do menu da categoria", () => {
    it("resumoDaPasta: repete/para, fundo/frente, com e sem ajuste", () => {
        expect(resumoDaPasta({ fim: "repetir", camada: "fundo" })).toBe("repete · fundo")
        expect(resumoDaPasta({ fim: "parar", camada: "frente" })).toBe("para no último quadro · frente")
        expect(resumoDaPasta({ fim: "repetir", camada: "fundo", ajuste: "contain" })).toBe("repete · fundo · encaixar")
        expect(resumoDaPasta({ fim: "parar", camada: "fundo", ajuste: "blur" })).toBe("para no último quadro · fundo · fundo desfocado")
        expect(resumoDaPasta(null)).toBe("")
    })
    it("textoDeApagarCategoria com 0, 1 e N; nenhum arquivo e apagado", () => {
        expect(textoDeApagarCategoria("Fundos", 0)).toBe('Apagar a categoria "Fundos"? Ela não tem mídias. Nenhum arquivo é apagado do computador. Ctrl+Z desfaz.')
        expect(textoDeApagarCategoria("Fundos", 1)).toContain("A mídia volta para Mídias.")
        expect(textoDeApagarCategoria("Fundos", 12)).toBe('Apagar a categoria "Fundos"? As 12 mídias voltam para Mídias. Nenhum arquivo é apagado do computador. Ctrl+Z desfaz.')
        expect(textoDeCategoriaApagada("Fundos", 12)).toBe('Categoria "Fundos" apagada · 12 mídias voltaram para Mídias · Ctrl+Z desfaz')
    })
    it("rotuloDosAjustes com 0, 1 e N", () => {
        expect(rotuloDosAjustes(0)).toBe("Nenhuma mídia com ajuste próprio")
        expect(rotuloDosAjustes(1)).toBe("Tirar o ajuste próprio de 1 mídia")
        expect(rotuloDosAjustes(4)).toBe("Tirar o ajuste próprio de 4 mídias")
    })
    it("toast com e sem 'vale na próxima vez que tocar'", () => {
        expect(textoDoToastDeComportamento("Fundos", "fim", "parar", false)).toBe('Categoria "Fundos": para no último quadro. Ctrl+Z desfaz')
        expect(textoDoToastDeComportamento("Fundos", "ajuste", "", true)).toBe('Categoria "Fundos": segue a tela da saída. Ctrl+Z desfaz · vale na próxima vez que tocar')
        expect(textoDaCamadaComMidias(3, true)).toBe("3 mídias mudam de camada, inclusive as que são fundo de slide em shows · vale na próxima vez que tocar · Ctrl+Z desfaz")
        expect(textoDaCamadaComMidias(1, false)).not.toContain("próxima vez")
    })
})
