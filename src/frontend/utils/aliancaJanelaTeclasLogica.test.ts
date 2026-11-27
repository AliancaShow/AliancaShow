import { describe, expect, it } from "vitest"
import { enterEDeOutroBotao } from "./aliancaJanelaTeclasLogica"

// elemento minimo: so o closest("button") que a regra usa
const no = (botao: object | null) => ({ closest: (s: string) => (s === "button" ? botao : null) })

describe("Enter nas janelas proprias", () => {
    const principal = no(null) as any
    principal.closest = () => principal
    const cancelar = no(null) as any
    cancelar.closest = () => cancelar
    const iconeDoCancelar = no(cancelar)
    it("no botao principal ou fora de botao, a janela confirma", () => {
        expect(enterEDeOutroBotao(principal, principal)).toBe(false)
        expect(enterEDeOutroBotao(no(null) as any, principal)).toBe(false)
        expect(enterEDeOutroBotao(null, principal)).toBe(false)
    })
    it("com o foco em outro botao (ou num filho dele), o Enter e daquele botao", () => {
        expect(enterEDeOutroBotao(cancelar, principal)).toBe(true)
        expect(enterEDeOutroBotao(iconeDoCancelar as any, principal)).toBe(true)
    })
})
