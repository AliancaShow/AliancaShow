import { afterEach, describe, expect, it, vi } from "vitest"
import { gravarCampoAberto } from "./aliancaCampoAberto"

const campoFalso = (tagName: string, passos: string[]) => ({
    tagName,
    selectionStart: 2,
    selectionEnd: 3,
    isConnected: true,
    blur: () => {
        passos.push("solta")
        ;(globalThis as any).document.activeElement = null
    },
    focus: () => passos.push("volta"),
    setSelectionRange: (a: number, b: number) => passos.push(`cursor ${a}-${b}`)
})
const comFoco = (tagName: string) => {
    const passos: string[] = []
    ;(globalThis as any).document = { body: {}, activeElement: campoFalso(tagName, passos) }
    return passos
}

describe("gravarCampoAberto", () => {
    afterEach(() => {
        delete (globalThis as any).document
        vi.useRealTimers()
    })

    it("sem campo aberto salva na hora", () => {
        const salvar = vi.fn()
        gravarCampoAberto(salvar)
        expect(salvar).toHaveBeenCalledTimes(1)
        comFoco("BUTTON")
        gravarCampoAberto(salvar)
        expect(salvar).toHaveBeenCalledTimes(2)
    })
    it("Ctrl+S: solta, devolve o cursor onde estava e so entao salva", () => {
        vi.useFakeTimers()
        const passos = comFoco("INPUT")
        gravarCampoAberto(() => passos.push("salva"), { devolver: true })
        expect(passos).toEqual(["solta"])
        vi.runAllTimers()
        expect(passos).toEqual(["solta", "volta", "cursor 2-3", "salva"])
    })
    it("Windows desligando: solta e salva sem esperar", () => {
        const passos = comFoco("TEXTAREA")
        gravarCampoAberto(() => passos.push("salva"), { agora: true })
        expect(passos).toEqual(["solta", "salva"])
    })
})
