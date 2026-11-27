import { describe, expect, it } from "vitest"
import { criarGeracao } from "./aliancaUltimoClique"

describe("criarGeracao: o ultimo clique vence", () => {
    it("so o pedido mais novo vale, mesmo que o antigo termine depois", async () => {
        const g = criarGeracao()
        const noAr: string[] = []
        const pedir = async (nome: string, demora: number) => {
            const minha = g.nova()
            await new Promise((r) => setTimeout(r, demora))
            if (g.vale(minha)) noAr.push(nome)
        }
        await Promise.all([pedir("A", 30), pedir("B", 5)])
        expect(noAr).toEqual(["B"])
    })
    it("contadores separados nao se atrapalham", () => {
        const a = criarGeracao()
        const b = criarGeracao()
        const n = a.nova()
        b.nova()
        expect(a.vale(n)).toBe(true)
    })
})
