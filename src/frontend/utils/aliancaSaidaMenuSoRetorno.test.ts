import { describe, expect, it } from "vitest"
import { motivoDoSoRetorno, rotuloCurtoDoTelao } from "./aliancaSaidaMenuLogica"

// leva E (E5): o "Só retorno" no menu do botao do telao
describe("botao do telao: Só retorno", () => {
    it("rotulo curto: Desligado > Congelado > Só retorno > No ar", () => {
        expect(rotuloCurtoDoTelao("ligado", false, true)).toEqual({ texto: "Só retorno", tom: "soRetorno" })
        expect(rotuloCurtoDoTelao("ligado", true, true)).toEqual({ texto: "Congelado", tom: "congelado" })
        expect(rotuloCurtoDoTelao("desligado", true, true)).toEqual({ texto: "Desligado", tom: "desligado" })
        expect(rotuloCurtoDoTelao("armado", false, true).tom).toBe("soRetorno")
        expect(rotuloCurtoDoTelao("ligado", false)).toEqual({ texto: "No ar", tom: "noAr" })
    })
    it("item inerte com motivo: telao desligado, congelado, sem retorno", () => {
        const base = { ligado: true, congelado: false, soRetorno: false, motivoRetorno: "" }
        expect(motivoDoSoRetorno(base)).toBe("")
        expect(motivoDoSoRetorno({ ...base, ligado: false })).toBe("Ligue o telão primeiro")
        expect(motivoDoSoRetorno({ ...base, congelado: true })).toBe("Descongele o telão primeiro")
        expect(motivoDoSoRetorno({ ...base, ligado: false, congelado: true })).toBe("Ligue o telão primeiro")
        expect(motivoDoSoRetorno({ ...base, motivoRetorno: "Nenhum monitor de retorno ligado." })).toBe("Nenhum monitor de retorno ligado.")
    })
    it("desligar o modo sempre pode", () => {
        expect(motivoDoSoRetorno({ ligado: false, congelado: true, soRetorno: true, motivoRetorno: "x" })).toBe("")
    })
})
