import { describe, expect, it } from "vitest"
import { descreverCor } from "./aliancaCampoCorLogica"

describe("campo de cor da pele Luz", () => {
    it("descreve a cor como o operador le", () => {
        expect(descreverCor("#ffffff")).toBe("#FFFFFF")
        expect(descreverCor("#fff")).toBe("#FFFFFF")
        expect(descreverCor("#00000080")).toBe("#000000 · 50%")
        expect(descreverCor("rgb(255, 0, 0)")).toBe("#FF0000")
        expect(descreverCor("rgba(0, 0, 0, 0.25)")).toBe("#000000 · 25%")
        expect(descreverCor("rgb(0 0 0 / 40%)")).toBe("#000000 · 40%")
        expect(descreverCor("linear-gradient(90deg, #f00 0%, #00f 100%)")).toBe("Degradê")
        expect(descreverCor("")).toBe("Sem cor")
        expect(descreverCor("transparent")).toBe("Sem cor")
        expect(descreverCor(undefined)).toBe("Sem cor")
    })
})
