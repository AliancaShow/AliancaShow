// riscos do fechar (A2): a decisao do fim de sessao do Windows (parte pura)
import { describe, expect, it } from "vitest"
import { decidirFimDeSessao, TETO_FIM_DE_SESSAO_MS } from "./aliancaFimDeSessaoLogica"

describe("decidirFimDeSessao", () => {
    it("desligar, sair, close-app e sem motivo: bloqueia", () => {
        for (const r of [[], ["shutdown"], ["logoff"], ["close-app"]]) expect(decidirFimDeSessao(false, r).bloquear).toBe(true)
        expect(decidirFimDeSessao(false, undefined).bloquear).toBe(true)
    })
    it("critical: nao bloqueia (o Windows nao deixa), mas pede o fechar", () => {
        expect(decidirFimDeSessao(false, ["critical"])).toEqual({ bloquear: false, pedirFechar: true })
    })
    it("so a 1a vez pede o fechar", () => {
        expect(decidirFimDeSessao(false, []).pedirFechar).toBe(true)
        expect(decidirFimDeSessao(true, []).pedirFechar).toBe(false)
    })
    it("teto de 25 s (20 s do save + a espera da fila no exitApp)", () => {
        expect(TETO_FIM_DE_SESSAO_MS).toBe(25000)
    })
})
