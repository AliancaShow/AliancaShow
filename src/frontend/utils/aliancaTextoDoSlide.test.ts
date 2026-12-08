import { describe, expect, it } from "vitest"
import { linhasDoSlide, textoDaEstrofe } from "./aliancaTextoDoSlide"

const item = (...linhas: string[]) => ({ type: "text", lines: linhas.map((l) => ({ text: [{ value: l }] })) })

describe("texto do slide linha a linha (leva F)", () => {
    it("uma linha por linha do item, sem vazias e sem marcacao", () => {
        expect(linhasDoSlide({ items: [item("Santo, santo", "", "<b>é o Senhor</b>")] })).toEqual(["Santo, santo", "é o Senhor"])
        expect(linhasDoSlide(undefined)).toEqual([])
    })
    it("a estrofe = pai + filhos (estrofe quebrada em varios slides)", () => {
        const slides = { p: { items: [item("Linha 1", "Linha 2")], children: ["f"] }, f: { items: [item("Linha 3")] } }
        expect(textoDaEstrofe("p", slides)).toBe("Linha 1\nLinha 2\nLinha 3")
    })
})
