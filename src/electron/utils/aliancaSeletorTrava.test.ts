import { describe, expect, it } from "vitest"
import { criarTravaDeSeletor } from "./aliancaSeletorTrava"

describe("criarTravaDeSeletor (E1)", () => {
    it("o segundo pedido com a caixa aberta é ignorado", async () => {
        const t = criarTravaDeSeletor()
        let soltar: (v: string[]) => void = () => {}
        const primeira = t.uma(() => new Promise<string[]>((r) => (soltar = r)), [])
        expect(t.aberta).toBe(true)
        let abriuDeNovo = false
        const segunda = await t.uma(async () => ((abriuDeNovo = true), ["x"]), [])
        expect(abriuDeNovo).toBe(false)
        expect(segunda).toEqual([])
        soltar(["a.mp4"])
        expect(await primeira).toEqual(["a.mp4"])
        expect(t.aberta).toBe(false)
    })
    it("solta a trava mesmo se a caixa falhar", async () => {
        const t = criarTravaDeSeletor()
        await expect(t.uma(() => Promise.reject(new Error("x")), [])).rejects.toThrow("x")
        expect(t.aberta).toBe(false)
        expect(await t.uma(async () => ["b"], [])).toEqual(["b"])
    })
})
