import { describe, expect, it } from "vitest"
import { ehCampoDeDigitar } from "./aliancaCampoDeTexto"

// elemento minimo: tagName, type e o closest que a regra usa
const el = (tagName: string, extra: { type?: string; dentroDeEdit?: boolean; isContentEditable?: boolean } = {}) => ({
    tagName,
    type: extra.type,
    isContentEditable: extra.isContentEditable,
    closest: () => (extra.dentroDeEdit ? {} : null)
})

describe("a tecla e do campo? (regra unica)", () => {
    it("campos nativos de texto e escolha contam, com ou sem a classe edit", () => {
        expect(ehCampoDeDigitar(el("INPUT"))).toBe(true)
        expect(ehCampoDeDigitar(el("INPUT", { type: "number" }))).toBe(true)
        expect(ehCampoDeDigitar(el("INPUT", { type: "search" }))).toBe(true)
        expect(ehCampoDeDigitar(el("TEXTAREA"))).toBe(true)
        expect(ehCampoDeDigitar(el("SELECT"))).toBe(true)
    })
    it("input que nao recebe texto continua deixando o atalho passar", () => {
        for (const type of ["checkbox", "radio", "range", "button", "color"]) expect(ehCampoDeDigitar(el("INPUT", { type }))).toBe(false)
    })
    it("area de edicao do slide (contenteditable ou dentro de .edit) conta", () => {
        expect(ehCampoDeDigitar(el("DIV", { isContentEditable: true }))).toBe(true)
        expect(ehCampoDeDigitar(el("SPAN", { dentroDeEdit: true }))).toBe(true)
    })
    it("botao, corpo da pagina ou nada nao contam", () => {
        expect(ehCampoDeDigitar(el("BUTTON"))).toBe(false)
        expect(ehCampoDeDigitar(el("BODY"))).toBe(false)
        expect(ehCampoDeDigitar(null)).toBe(false)
    })
})
