import { describe, expect, it } from "vitest"
import { camposDaFicha, sugestaoDaInfo } from "./aliancaEditarFichaLogica"

describe("Ficha", () => {
    it("so os preenchidos aparecem; o resto vai para Adicionar informação", () => {
        const r = camposDaFicha({ meta: { artist: "Fulano", key: "", original: "X (Y)" } })
        expect(r.preenchidos.map((c) => c.chave)).toEqual(["artist", "original"])
        expect(r.livres.map((c) => c.chave)).toContain("key")
        expect(r.livres.map((c) => c.chave)).toContain("tradutor")
    })
    it("campo recem-aberto aparece vazio; campo da igreja entra; objeto (aliancaLinguas) nao vira campo", () => {
        const r = camposDaFicha({ meta: { aliancaLinguas: { en: {} } } as any, extras: ["pregador"], abertos: ["year"] })
        expect(r.preenchidos.map((c) => c.chave)).toEqual(["year"])
        expect(r.livres.find((c) => c.chave === "pregador")?.rotulo).toBe("Pregador")
        expect([...r.livres, ...r.preenchidos].some((c) => c.chave === "aliancaLinguas")).toBe(false)
    })
    it("campo desligado pela igreja some da lista, mas com valor continua a vista", () => {
        expect(camposDaFicha({ meta: {}, desligados: ["CCLI"] }).livres.some((c) => c.chave === "CCLI")).toBe(false)
        expect(camposDaFicha({ meta: { CCLI: "1" }, desligados: ["CCLI"] }).preenchidos.map((c) => c.chave)).toEqual(["CCLI"])
    })
    it("sugere numero e titulo a partir do nome", () => {
        expect(sugestaoDaInfo("number", "123 Canção")).toBe("123")
        expect(sugestaoDaInfo("title", "123 - Canção")).toBe("Canção")
        expect(sugestaoDaInfo("artist", "x")).toBe("")
    })
})
