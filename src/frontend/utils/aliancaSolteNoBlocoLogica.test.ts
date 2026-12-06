import { describe, expect, it } from "vitest"
import { alvoDoBloco, indiceDoBloco, gatilhoDoBloco, SOMA_NO_FIM } from "./aliancaSolteNoBlocoLogica"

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

describe("gatilhoDoBloco (E2, revisao)", () => {
    // a conta do ondrop (drop.ts:59) e do dropActions (acao: "end" tira 1), reproduzida aqui
    const ondrop = (alvo: { indice: number; gatilho: string }, tipo: string) => (alvo.gatilho === "end" && SOMA_NO_FIM.includes(tipo) ? alvo.indice + 1 : alvo.indice)
    const acao = (alvo: { indice: number; gatilho: string }) => ondrop(alvo, "action") - (alvo.gatilho === "end" ? 1 : 0)

    it("item entra logo abaixo do cabecalho, qualquer que seja o tipo", () => {
        for (const tipo of ["show", "media", "audio", "player", "overlay", "scripture", "camera", ""]) expect(ondrop(gatilhoDoBloco(4, tipo), tipo)).toBe(5)
    })
    it("acao vai para o cabecalho DESTE bloco (nunca o seguinte)", () => {
        const alvo = gatilhoDoBloco(4, "action")
        expect(alvo).toEqual({ indice: 4, gatilho: "end" })
        expect(acao(alvo)).toBe(4)
    })
})
