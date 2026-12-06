import { describe, expect, it } from "vitest"
import { alvoDoBloco, indiceDoBloco } from "./aliancaSolteNoBlocoLogica"

// leva E (E2): soltar item em bloco trancado, no ar ou vazio
describe("roteiro: soltar no bloco", () => {
    it("o item entra logo abaixo do cabecalho", () => {
        expect(indiceDoBloco(0)).toBe(1)
        expect(indiceDoBloco(7)).toBe(8)
    })
    it("cabecalho trancado e bloco no ar viram um alvo so", () => {
        expect(alvoDoBloco({ papel: "cabecalho", trancado: true, noAr: false, vazio: false }).cobrir).toBe(true)
        expect(alvoDoBloco({ papel: "cabecalho", trancado: true, noAr: true, vazio: false }).cobrir).toBe(true)
        expect(alvoDoBloco({ papel: null, trancado: true, noAr: false, vazio: false }).cobrir).toBe(true)
        expect(alvoDoBloco({ papel: null, trancado: false, noAr: false, vazio: false }).cobrir).toBe(false)
    })
    it("bloco vazio ganha a faixa; lapide e rodape nao", () => {
        expect(alvoDoBloco({ papel: "cabecalho", trancado: true, noAr: false, vazio: true }).faixa).toBe(true)
        expect(alvoDoBloco({ papel: null, trancado: false, noAr: false, vazio: true }).faixa).toBe(true)
        expect(alvoDoBloco({ papel: "lapide", trancado: false, noAr: false, vazio: true }).faixa).toBe(false)
        expect(alvoDoBloco({ papel: "rodape", trancado: false, noAr: false, vazio: true }).faixa).toBe(false)
        expect(alvoDoBloco({ papel: "cabecalho", trancado: true, noAr: false, vazio: false }).faixa).toBe(false)
    })
})
