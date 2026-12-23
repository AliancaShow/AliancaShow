import { describe, expect, it } from "vitest"
import { telaQueSeVe, telasComProblema } from "./aliancaVerTela"

describe("aliancaVerTela", () => {
    it("escolhida que sumiu volta para a principal", () => {
        expect(telaQueSeVe("b", ["a", "b"], "a")).toBe("b")
        expect(telaQueSeVe("x", ["a", "b"], "a")).toBe("a")
        expect(telaQueSeVe("", ["a", "b"], "a")).toBe("a")
        expect(telaQueSeVe("", [], "")).toBe("")
    })
    it("so aviso de erro da propria tela conta como problema", () => {
        const avisos = [
            { chave: "queda-saida:a", nivel: "erro" },
            { chave: "monitor-saida:b", nivel: "erro" },
            { chave: "monitor-saida:c", nivel: "info" },
            { chave: "outra", nivel: "erro" }
        ]
        expect([...telasComProblema(avisos, ["a", "b", "c", "d"])]).toEqual(["a", "b"])
    })
})
