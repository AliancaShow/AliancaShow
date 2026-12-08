import { describe, expect, it } from "vitest"
import { criarFilaDeMiniaturas } from "./aliancaFilaMiniaturas"

function relogioFalso() {
    let agora = 0
    let seq = 0
    const timers = new Map<number, { em: number; fn: () => void }>()
    return {
        relogio: {
            agora: () => agora,
            agendar: (fn: () => void, ms: number) => {
                const id = ++seq
                timers.set(id, { em: agora + ms, fn })
                return id
            },
            cancelar: (id: number) => void timers.delete(id)
        },
        andar(ms: number) {
            agora += ms
            for (const [id, t] of [...timers.entries()].sort((a, b) => a[1].em - b[1].em)) {
                if (t.em <= agora && timers.has(id)) {
                    timers.delete(id)
                    t.fn()
                }
            }
        }
    }
}

describe("criarFilaDeMiniaturas (E1)", () => {
    it("serial: um por vez", () => {
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({ gerar: (id) => gerados.push(id), relogio: relogioFalso().relogio })
        f.pedir("a", 1)
        f.pedir("b", 2)
        f.pedir("c", 3)
        expect(gerados).toEqual(["a"])
        expect(f.esperando).toBe(2)
        f.terminou("a", true)
        expect(gerados).toEqual(["a", "b"])
    })
    it("limite 2", () => {
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({ limite: 2, gerar: (id) => gerados.push(id), relogio: relogioFalso().relogio })
        ;["a", "b", "c"].forEach((x) => f.pedir(x, 0))
        expect(gerados).toEqual(["a", "b"])
    })
    it("o teto libera a vaga e a falha resolve a Promise com ok:false", async () => {
        const r = relogioFalso()
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({ teto: 15000, gerar: (id) => gerados.push(id), relogio: r.relogio })
        const pa = f.pedir("a", 0)
        const pb = f.pedir("b", 0)
        r.andar(15000)
        expect(await pa).toEqual({ ok: false })
        expect(gerados).toEqual(["a", "b"])
        f.terminou("b", true)
        expect(await pb).toEqual({ ok: true })
    })
    it("fim duplicado (SAVE_IMAGE atrasado depois do teto) não solta outra vaga", () => {
        const r = relogioFalso()
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({ teto: 100, gerar: (id) => gerados.push(id), relogio: r.relogio })
        ;["a", "b", "c"].forEach((x) => f.pedir(x, 0))
        r.andar(100) // a estoura; b começa
        expect(f.terminou("a", true)).toBe(false) // o atrasado
        expect(gerados).toEqual(["a", "b"])
        expect(f.gerando).toBe(1)
    })
    it("o mesmo id pedido duas vezes: uma geração, a mesma Promise", () => {
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({ gerar: (id) => gerados.push(id), relogio: relogioFalso().relogio })
        const p1 = f.pedir("a", 0)
        const p2 = f.pedir("a", 0)
        expect(p1).toBe(p2)
        expect(gerados).toEqual(["a"])
    })
    it("falha lembrada por um tempo; depois tenta de novo", async () => {
        const r = relogioFalso()
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({ memoriaDeFalha: 1000, gerar: (id) => gerados.push(id), relogio: r.relogio })
        f.pedir("a", 0)
        f.terminou("a", false)
        expect(await f.pedir("a", 0)).toEqual({ ok: false })
        expect(gerados).toEqual(["a"])
        r.andar(1001)
        f.pedir("a", 0)
        expect(gerados).toEqual(["a", "a"])
    })
    it("gerar que lança não trava a fila", () => {
        const gerados: string[] = []
        const f = criarFilaDeMiniaturas({
            gerar: (id) => {
                gerados.push(id)
                if (id === "a") throw new Error("x")
            },
            relogio: relogioFalso().relogio
        })
        f.pedir("a", 0)
        f.pedir("b", 0)
        expect(gerados).toEqual(["a", "b"])
    })
})
