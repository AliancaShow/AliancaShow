import { describe, expect, it } from "vitest"
import { motivoDoSoRetorno, rotuloCurtoDoTelao, telaoVisivel } from "./aliancaSaidaMenuLogica"

// leva E (E5): o "Só retorno" no menu do botao do telao
describe("botao do telao: Só retorno", () => {
    it("telaoVisivel: so as saidas do telao (o retorno e as invisiveis nao contam)", () => {
        const saidas = { t: { enabled: true }, r: { enabled: true, stageOutput: "x" }, i: { enabled: true, invisible: true }, d: { enabled: false } }
        expect(telaoVisivel(saidas, [{ id: "t", active: true }, { id: "r", active: false }])).toBe(true)
        expect(telaoVisivel(saidas, [{ id: "t", active: false }, { id: "r", active: true }])).toBe(false)
        expect(telaoVisivel(saidas, [{ id: "r", active: false }, { id: "i", active: false }, { id: "d", active: false }])).toBe(null)
        expect(telaoVisivel(saidas, [{ id: "t", active: "invisible" }])).toBe(null)
        expect(telaoVisivel(null, null)).toBe(null)
    })
    it("rotulo curto: Desligado > Congelado (· Só retorno) > Só retorno > No ar", () => {
        expect(rotuloCurtoDoTelao("ligado", false, true)).toEqual({ texto: "Só retorno", tom: "soRetorno" })
        expect(rotuloCurtoDoTelao("ligado", true, true)).toEqual({ texto: "Congelado · Só retorno", tom: "congelado" })
        expect(rotuloCurtoDoTelao("ligado", true, false)).toEqual({ texto: "Congelado", tom: "congelado" })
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
