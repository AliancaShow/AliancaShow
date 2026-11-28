import { describe, expect, it } from "vitest"
import { textoDaGravacao } from "./aliancaGravacaoAvisosLogica"

describe("aviso de musica nao gravada", () => {
    it("outro id: pede para renomear, com o nome", () => {
        expect(textoDaGravacao("outro_id", "Saudade")).toContain("“Saudade”")
        expect(textoDaGravacao("outro_id", "Saudade")).toContain("Renomeie")
    })
    it("falha de disco, sem nome conhecido", () => {
        expect(textoDaGravacao("no_write", "")).toBe("Não consegui salvar a música no disco. Confira o espaço livre e a pasta de dados.")
    })
    it("id que nao e musica (Biblia, nuvem): texto de arquivo de dados", () => {
        expect(textoDaGravacao("no_write", "", true)).toContain("arquivo de dados")
    })
    it("nome com HTML vira texto", () => {
        expect(textoDaGravacao("no_write", "<b>x</b>")).not.toContain("<")
    })
})
