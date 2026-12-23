import { describe, expect, it } from "vitest"
import { coresDaLuz } from "./aliancaLuzAmbienteLogica"

const pontos = (...c: number[][]) => c.flatMap(([r, g, b, a = 255]) => [r, g, b, a])

describe("coresDaLuz", () => {
    it("preto, vazio e transparente nao acendem luz", () => {
        expect(coresDaLuz([])).toBeNull()
        expect(coresDaLuz(pontos([0, 0, 0], [4, 4, 4]))).toBeNull()
        expect(coresDaLuz(pontos([255, 0, 0, 0]))).toBeNull()
    })
    it("a primeira cor e a mais viva, e o brilho tem teto", () => {
        const [viva, base] = coresDaLuz(pontos([20, 40, 90], [20, 40, 90], [20, 40, 90], [0, 128, 255])) as [string, string]
        expect(viva).toBe("rgb(67, 122, 176)")
        expect(base).toBe("rgb(43, 71, 112)")
    })
    it("fundo branco vira cinza preso ao teto, nunca branco", () => {
        expect(coresDaLuz(pontos([255, 255, 255]))).toEqual(["rgb(176, 176, 176)", "rgb(112, 112, 112)"])
    })

    it("cor pura nao vira neon: a saturacao tem teto, o tom fica", () => {
        const [viva] = coresDaLuz(pontos([0, 0, 255]))!
        expect(viva).toBe("rgb(67, 67, 176)")
    })
})
