import { describe, expect, it } from "vitest"
import { linhasComLingua } from "./aliancaLinguaTexto"

const item = (linhas: string[]) => ({ type: "text", lines: linhas.map((value) => ({ align: "", text: [{ value }] })) })
const slide = (linguas: any): any => ({ items: [item(["TU ÉS FIEL", "TUA LUZ"]), item(["outra caixa"])], aliancaLinguas: linguas })

describe("linhasComLingua (modo So texto)", () => {
    const linhas = ["TU ÉS FIEL", "TUA LUZ", "outra caixa"]
    it("cada linha com a sua; sem lingua, so o PT", () => {
        expect(linhasComLingua(linhas, slide({ en: { linhas: ["you", "light"] } }), "en").map((l) => l.trad)).toEqual([["you"], ["light"], []])
        expect(linhasComLingua(linhas, slide({ en: { linhas: ["you", ""] } }), null).every((l) => !l.trad.length)).toBe(true)
        expect(linhasComLingua([], slide({ en: { linhas: ["you", "light"] } }), "en")).toEqual([])
    })
    it("bloco e contagem diferente vao sob a ultima linha da letra", () => {
        expect(linhasComLingua(linhas, slide({ en: { bloco: ["a", "b"] } }), "en").map((l) => l.trad)).toEqual([[], ["a", "b"], []])
        expect(linhasComLingua(linhas, slide({ en: { linhas: ["a", "b", "c"] } }), "en")[1].trad).toEqual(["a", "b", "c"])
    })
})
