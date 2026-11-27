import { describe, expect, it } from "vitest"
import { roteiroValido } from "./aliancaSirvoValidacao"

describe("resposta do Sirvo conferida antes de usar", () => {
    it("aceita o roteiro com id, rev e blocos", () => {
        expect(roteiroValido({ event_id: "e1", rev: 3, blocos: [] })).toBe(true)
        expect(roteiroValido({ event_id: "e1", rev: "3", blocos: [{ id: "b" }] })).toBe(true)
    })
    it("recusa corpo nulo, HTML de proxy ou roteiro sem blocos", () => {
        expect(roteiroValido(null)).toBe(false)
        expect(roteiroValido("<html>")).toBe(false)
        expect(roteiroValido({})).toBe(false)
        expect(roteiroValido({ event_id: "e1", rev: 1 })).toBe(false)
        expect(roteiroValido({ event_id: "", rev: 1, blocos: [] })).toBe(false)
        expect(roteiroValido({ event_id: "e1", rev: "x", blocos: [] })).toBe(false)
    })
})
