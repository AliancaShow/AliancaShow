import { get } from "svelte/store"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PRAZO_NUMERO_MS } from "./aliancaMostrarLogica"
import { numeroAgora, numeroDigitado, somarDigito, zerarNumero } from "./aliancaNumeroPendente"

// revisao A1: o selo e o numero escondido andam juntos; qualquer cancelamento zera os dois
describe("numero pendente (Mostrar)", () => {
    afterEach(() => {
        zerarNumero()
        vi.useRealTimers()
    })

    it("digitos somam e o selo mostra", () => {
        somarDigito("1", 1000)
        somarDigito("2", 1100)
        expect(numeroAgora(1200)?.texto).toBe("12")
        expect(get(numeroDigitado)).toBe("12")
    })

    it("zerar (Esc, clique, parte, Z, setas) apaga o selo E o valor: Enter depois nao acha numero", () => {
        somarDigito("1", 1000)
        zerarNumero()
        expect(get(numeroDigitado)).toBe("")
        expect(numeroAgora(1100)).toBeNull()
    })

    it("digito, cancelado, digito: vale so o digito novo (3, nao 13)", () => {
        somarDigito("1", 1000)
        zerarNumero()
        somarDigito("3", 1200)
        expect(numeroAgora(1300)?.texto).toBe("3")
    })

    it("o prazo sem tecla zera o selo e o valor", () => {
        vi.useFakeTimers()
        const t0 = Date.now()
        somarDigito("4", t0)
        vi.advanceTimersByTime(PRAZO_NUMERO_MS + 10)
        expect(get(numeroDigitado)).toBe("")
        expect(numeroAgora(t0 + 100)).toBeNull()
    })
})
