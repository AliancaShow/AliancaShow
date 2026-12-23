import { describe, expect, it } from "vitest"
import { telaoLigadoEm } from "./aliancaAoVivoLogica"

const on = (id: string) => ({ id, active: true as const })
const off = (id: string) => ({ id, active: false as const })

describe("telaoLigadoEm (por saida, nao por outputDisplay)", () => {
    const saidas = { a: { enabled: true, out: {} }, b: { enabled: true, out: {} } }
    it("basta uma saida de tela ligada (estado misto)", () => {
        expect(telaoLigadoEm(saidas, [on("a"), off("b")])).toBe(true)
        expect(telaoLigadoEm(saidas, [off("a"), off("b")])).toBe(false)
    })
    it("invisible (so NDI), palco e chave nao sao telao", () => {
        expect(telaoLigadoEm(saidas, [{ id: "a", active: "invisible" }, off("b")])).toBe(false)
        expect(telaoLigadoEm({ p: { enabled: true, stageOutput: "s" } }, [on("p")])).toBe(false)
        expect(telaoLigadoEm({ k: { enabled: true, isKeyOutput: true } }, [on("k")])).toBe(false)
    })
})
