import { describe, expect, it } from "vitest"
import { atrasoSemAutoSize, esperaParaMostrar, quemSomeDeVez } from "./aliancaCruzadoLogica"

describe("esperaParaMostrar (E3)", () => {
    it("sem fadeInOffset gravado: cruzado (0)", () => {
        expect(esperaParaMostrar(500, undefined)).toBe(0)
        expect(esperaParaMostrar(500, null)).toBe(0)
    })
    it("fadeInOffset gravado é respeitado, inclusive 50", () => {
        expect(esperaParaMostrar(500, 50)).toBe(250)
        expect(esperaParaMostrar(800, 25)).toBe(200)
        expect(esperaParaMostrar(500, 0)).toBe(0)
    })
    it("duração 0, torta ou fora da faixa", () => {
        expect(esperaParaMostrar(0, 50)).toBe(0)
        expect(esperaParaMostrar(undefined, 50)).toBe(0)
        expect(esperaParaMostrar(400, 150)).toBe(400)
        expect(esperaParaMostrar(400, -10)).toBe(0)
    })
})

describe("atrasoSemAutoSize (E3)", () => {
    it("pré-cálculo pronto: tira a parte do autosize da saída (500) e da entrada (490)", () => {
        expect(atrasoSemAutoSize(500, 500, true)).toBe(0)
        expect(atrasoSemAutoSize(490, 490, true)).toBe(0)
    })
    it("caminho legado (sem pré-cálculo): os dois atrasados juntos, como antes", () => {
        expect(atrasoSemAutoSize(500, 500, false)).toBe(500)
        expect(atrasoSemAutoSize(490, 490, false)).toBe(490)
    })
    it("atraso do usuário (showTimer/hideTimer) não é descontado", () => {
        expect(atrasoSemAutoSize(2000, 0, true)).toBe(2000)
        expect(atrasoSemAutoSize(300, 500, true)).toBe(0)
    })
})

describe("quemSomeDeVez (E3, cliques rápidos)", () => {
    it("o terceiro clique apaga de vez o que já saía", () => {
        expect(quemSomeDeVez([0], 200)).toEqual([0])
        expect(quemSomeDeVez([0, 150], 300)).toEqual([0, 1])
    })
    it("caixas do mesmo slide que saíram juntas ficam", () => {
        expect(quemSomeDeVez([1000, 1002], 1003)).toEqual([])
    })
    it("sem ninguém saindo, nada some", () => {
        expect(quemSomeDeVez([], 10)).toEqual([])
    })
})
