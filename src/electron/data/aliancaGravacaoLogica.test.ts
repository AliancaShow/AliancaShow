// leva B: a fila de pedidos do processo principal (parte pura)
import { describe, expect, it } from "vitest"
import { CHAVES_LEVES, chavesLevesPresentes, juntarNaFila } from "./aliancaGravacaoLogica"

const leve = (dados: any) => ({ ...dados, customTriggers: { aliancaLeve: true } }) as any
const completo = (n: number) => ({ n, closeWhenFinished: false, customTriggers: {} }) as any

describe("juntarNaFila", () => {
    it("duas leves seguidas no fim viram uma; a de depois vence por chave", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ TEMPLATES: { a: 1 }, THEMES: { t: 1 } }))
        juntarNaFila(fila, leve({ TEMPLATES: { a: 2 } }))
        expect(fila).toHaveLength(1)
        expect(fila[0].TEMPLATES).toEqual({ a: 2 })
        expect(fila[0].THEMES).toEqual({ t: 1 })
        expect(fila[0].customTriggers.aliancaLeve).toBe(true)
    })
    it("leve + completo mantem a ordem; completo nunca some", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ TEMPLATES: {} }))
        juntarNaFila(fila, completo(1))
        juntarNaFila(fila, leve({ THEMES: {} }))
        juntarNaFila(fila, completo(2))
        expect(fila.map((f) => (f.customTriggers.aliancaLeve ? "leve" : "completo:" + f.n))).toEqual(["leve", "completo:1", "leve", "completo:2"])
    })
    it("completo seguido de completo: os dois ficam", () => {
        const fila: any[] = []
        juntarNaFila(fila, completo(1))
        juntarNaFila(fila, completo(2))
        expect(fila).toHaveLength(2)
    })
})

describe("CHAVES_LEVES", () => {
    it("MEDIA fica fora (media.json pode ser grande)", () => {
        expect(CHAVES_LEVES).not.toContain("MEDIA" as any)
        expect(chavesLevesPresentes({ MEDIA: {}, TEMPLATES: { a: 1 }, SHOWS: {} } as any)).toEqual(["TEMPLATES"])
    })
})
