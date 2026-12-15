// Leva K: recarregar a tela sem apagar o telao (decisoes puras da tela)
import { describe, expect, it } from "vitest"
import { conferirDados, ehRecargaDaQueda, marcaDoNoAr, showsNoAr, telaoLigado, textoDaFalha } from "./aliancaRecargaTelaLogica"

describe("recarga da tela (tela)", () => {
    it("a marca no hash", () => {
        expect(ehRecargaDaQueda("#alianca-recarga")).toBe(true)
        expect(ehRecargaDaQueda("#x&alianca-recarga")).toBe(true)
        expect(ehRecargaDaQueda("")).toBe(false)
        expect(ehRecargaDaQueda("#alianca-recarga-nao")).toBe(false)
        expect(ehRecargaDaQueda(undefined)).toBe(false)
    })
    it("os shows no ar: o slide de cada saida (sem repetir; so show)", () => {
        expect(
            showsNoAr({
                a: { out: { slide: { id: "s1", layout: "L", index: 0 } } },
                b: { out: { slide: { id: "s1" } } },
                c: { out: { slide: { id: "pdf1", type: "pdf" } } },
                d: { out: {} },
                e: {}
            })
        ).toEqual(["s1"])
        expect(showsNoAr(null)).toEqual([])
    })
    it("B1: a Biblia no ar (slide 'temp' com tempItems, sem type) nao e show: nada a carregar", () => {
        expect(showsNoAr({ default: { out: { slide: { id: "temp", tempItems: [{ lines: [] }], index: 0 } } } })).toEqual([])
        expect(showsNoAr({ default: { out: { slide: { id: "temp" } } }, b: { out: { slide: { id: "s2", tempItems: [] } } } })).toEqual([])
    })
    it("confere a resposta: retrato vazio ou recusa = falha com motivo (nunca aplica um vazio)", () => {
        expect(conferirDados(null)).toEqual({ ok: false, motivo: "resposta vazia do processo principal" })
        expect(conferirDados({ ok: false, motivo: "sem retrato" })).toEqual({ ok: false, motivo: "sem retrato" })
        expect(conferirDados({ ok: true, outputs: {} }).ok).toBe(false)
        expect(conferirDados({ ok: true, outputs: { default: {} }, estados: [{ id: "default", active: true }, { id: 3 }, null] })).toEqual({
            ok: true,
            outputs: { default: {} },
            estados: [{ id: "default", active: true }],
            reenviarTudo: false
        })
        expect(conferirDados({ ok: true, outputs: { n: {} }, estados: [{ id: "n", active: "invisible" }], reenviarTudo: true })).toMatchObject({ estados: [{ id: "n", active: "invisible" }], reenviarTudo: true })
    })
    it("o botao do telao: so os estados booleanos; invisible nao liga", () => {
        expect(telaoLigado([{ id: "n", active: "invisible" }])).toBe(false)
        expect(
            telaoLigado([
                { id: "n", active: "invisible" },
                { id: "d", active: true }
            ])
        ).toBe(true)
    })
    it("a marca do no ar muda quando o operador mexe no out (e so no out)", () => {
        const a = marcaDoNoAr({ d: { name: "x", out: {} } })
        expect(marcaDoNoAr({ d: { name: "y", out: {} } })).toBe(a)
        expect(marcaDoNoAr({ d: { name: "x", out: { slide: { id: "s" } } } })).not.toBe(a)
    })
    it("o texto da falha diz que o telao ficou como estava e o que o botao faz", () => {
        expect(textoDaFalha("x")).toMatch(/não se reconectou ao telão \(x\)\. O telão continua como estava/)
    })
})
