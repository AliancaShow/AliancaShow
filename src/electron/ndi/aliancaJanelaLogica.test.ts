import { describe, expect, it } from "vitest"
import { ehNossa, filtrarJanelas, hwndDoId, resolverJanela } from "./aliancaJanelaLogica"

const salvo = { fonteId: "window:100:0", name: "Bloco de notas", icone: "sha-np" }

describe("resolverJanela", () => {
    it("regra 1: o mesmo id com o mesmo icone, mesmo com o titulo mudado (aba do navegador)", () => {
        const r = resolverJanela(salvo, [{ fonteId: "window:100:0", name: "Outra aba", icone: "sha-np" }], [])
        expect(r).toEqual({ fonteId: "window:100:0", motivo: "regra1" })
    })
    it("hwnd reaproveitado por outro programa (icone diferente): recusa", () => {
        const r = resolverJanela(salvo, [{ fonteId: "window:100:0", name: "WhatsApp", icone: "sha-wa" }], [])
        expect(r).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
    it("regra 2: o programa foi reaberto (id novo, titulo e icone iguais)", () => {
        const r = resolverJanela(salvo, [{ fonteId: "window:555:0", name: "Bloco de notas", icone: "sha-np" }], [])
        // G1: a reaberta NAO volta sozinha; vem como candidata para o operador confirmar
        expect(r).toEqual({ fonteId: null, motivo: "reabriu", candidato: { fonteId: "window:555:0", icone: salvo.icone } })
    })
    it("dois titulos iguais: ambigua", () => {
        const l = [
            { fonteId: "window:1:0", name: "Bloco de notas", icone: "sha-np" },
            { fonteId: "window:2:0", name: "Bloco de notas", icone: "sha-np" }
        ]
        expect(resolverJanela(salvo, l, [])).toEqual({ fonteId: null, motivo: "ambigua" })
    })
    it("nenhuma: nao_encontrada (titulo igual com icone diferente nao vale)", () => {
        expect(resolverJanela(salvo, [], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
        expect(resolverJanela(salvo, [{ fonteId: "window:9:0", name: "Bloco de notas", icone: "outro" }], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
    it("janela nossa: recusa, mesmo pelo titulo", () => {
        expect(resolverJanela({ ...salvo, fonteId: "window:77:0" }, [], ["window:77:1"])).toEqual({ fonteId: null, motivo: "nossa" })
        const l = [{ fonteId: "window:88:0", name: "Bloco de notas", icone: "sha-np" }]
        expect(resolverJanela(salvo, l, ["window:88:1"])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
})

describe("ajudantes", () => {
    it("hwnd e nossas pelo hwnd (getMediaSourceId termina em :1)", () => {
        expect(hwndDoId("window:198880:1")).toBe("198880")
        expect(hwndDoId("screen:0:0")).toBe("")
        expect(ehNossa("window:198880:0", ["window:198880:1"])).toBe(true)
        expect(ehNossa(undefined, ["window:1:1"])).toBe(false)
    })
    it("filtra sem titulo e as nossas", () => {
        const l = [
            { fonteId: "window:1:0", name: "  " },
            { fonteId: "window:2:0", name: "AliancaShow" },
            { fonteId: "window:3:0", name: "Bloco" },
            { fonteId: "window:4:0", name: "Developer Tools - http://localhost:3000/" }
        ]
        expect(filtrarJanelas(l, ["window:2:1"])).toEqual([{ fonteId: "window:3:0", name: "Bloco" }])
    })
})

describe("programa sem icone (B6)", () => {
    const semIcone = { fonteId: "window:100:0", name: "Janela X", icone: "" }
    it("regra 1 exige o titulo igual", () => {
        expect(resolverJanela(semIcone, [{ fonteId: "window:100:0", name: "Janela X", icone: "" }], [])).toEqual({ fonteId: "window:100:0", motivo: "regra1" })
        expect(resolverJanela(semIcone, [{ fonteId: "window:100:0", name: "Outra coisa", icone: "" }], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
    it("regra 2 nao vale", () => {
        expect(resolverJanela(semIcone, [{ fonteId: "window:7:0", name: "Janela X", icone: "" }], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
})
