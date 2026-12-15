// Leva K: recarregar a tela sem apagar o telao (decisoes puras do principal)
import { describe, expect, it } from "vitest"
import { dadosDaRecarga, estadosDasSaidas, MARCA_RECARGA, urlDeRecarga } from "./aliancaRecargaTelaLogica"

describe("recarga da tela (principal)", () => {
    it("o endereco ganha a marca no hash, sem o hash antigo; vazio fica vazio", () => {
        expect(urlDeRecarga("http://localhost:3000/")).toBe("http://localhost:3000/#" + MARCA_RECARGA)
        expect(urlDeRecarga("file:///C:/app/public/index.html#velho")).toBe("file:///C:/app/public/index.html#" + MARCA_RECARGA)
        expect(urlDeRecarga("")).toBe("")
    })
    it("estados: so as saidas que a tela conhece; visivel = no ar", () => {
        expect(
            estadosDasSaidas(
                [
                    { id: "default", visivel: true },
                    { id: "outra", visivel: false },
                    { id: "solta", visivel: true }
                ],
                { default: {}, outra: {} }
            )
        ).toEqual([
            { id: "default", active: true },
            { id: "outra", active: false }
        ])
        expect(estadosDasSaidas([{ id: "a", visivel: true }], null)).toEqual([])
        // so captura/NDI = "invisible"; monitor desconectado = continua ligada (janela escondida)
        expect(
            estadosDasSaidas(
                [
                    { id: "n", visivel: false, invisivel: true },
                    { id: "d", visivel: false, desconectada: true },
                    { id: "i", visivel: false }
                ],
                { n: {}, d: {}, i: { invisible: true } }
            )
        ).toEqual([
            { id: "n", active: "invisible" },
            { id: "d", active: true },
            { id: "i", active: "invisible" }
        ])
    })
    it("sem retrato nao ha reconexao (nunca inventa um estado vazio)", () => {
        expect(dadosDaRecarga(null, []).ok).toBe(false)
        expect(dadosDaRecarga({}, []).ok).toBe(false)
        const r = dadosDaRecarga({ default: { out: { slide: { id: "s" } } } }, [{ id: "default", visivel: true }])
        expect(r).toEqual({ ok: true, outputs: { default: { out: { slide: { id: "s" } } } }, estados: [{ id: "default", active: true }], reenviarTudo: false })
        expect(dadosDaRecarga({ a: {} }, [], true)).toMatchObject({ ok: true, reenviarTudo: true })
    })
})
