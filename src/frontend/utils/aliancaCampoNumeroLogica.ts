// Cabine 4, pedido 2: o campo de numero COM REGUA da prancha C4 (o controle deslizante mora dentro do campo, com - e + de 22 px).
// Aqui mora so a conta (pura); o componente e components/main/AliancaCampoNumero.svelte. Mesmo contrato do MaterialNumberInput (que a saida usa).

/** Texto digitado -> numero. Aceita virgula e conta simples (+ - * / parenteses), como o campo de antes; qualquer outra coisa e invalida (null).
 *  A conta e feita por um leitor proprio (contaSimples), sem `new Function`/eval: o CSP nao precisa de 'unsafe-eval' por causa deste campo. */
export function lerNumero(texto: string | number): number | null {
    if (typeof texto === "number") return Number.isFinite(texto) ? texto : null
    const t = String(texto).replace(/,/g, ".").trim()
    if (!t || t.length > LIMITE_DA_CONTA || !/^[0-9+\-*/().\s]+$/.test(t)) return null
    const v = contaSimples(t)
    return v !== null && Number.isFinite(v) ? v : null
}

/** conta mais longa que isto nao e digitacao de campo: recusada (e a profundidade dos parenteses fica limitada junto) */
const LIMITE_DA_CONTA = 200
const PROFUNDIDADE_MAXIMA = 32

/**
 * Leitor de conta aritmetica (descida recursiva), puro. Gramatica:
 *   conta  := termo (("+" | "-") termo)*
 *   termo  := sinal (("*" | "/") sinal)*
 *   sinal  := ("+" | "-") sinal | atomo
 *   atomo  := numero | "(" conta ")"
 *   numero := digitos ["." digitos] | "." digitos | digitos "."     (o ponto ja veio da virgula)
 * Qualquer outro caractere, numero com dois pontos, "**", parenteses sem par ou sobra no fim = null.
 */
export function contaSimples(texto: string): number | null {
    const s = texto
    let i = 0
    let profundidade = 0
    const pularEspaco = () => {
        while (i < s.length && /\s/.test(s[i])) i++
    }
    const espiar = () => (pularEspaco(), s[i])
    const numero = (): number | null => {
        const m = /^(\d+(\.\d*)?|\.\d+)/.exec(s.slice(i))
        if (!m) return null
        i += m[0].length
        return Number(m[0])
    }
    const atomo = (): number | null => {
        const c = espiar()
        if (c === "(") {
            if (++profundidade > PROFUNDIDADE_MAXIMA) return null
            i++
            const v = conta()
            if (v === null || espiar() !== ")") return null
            i++
            profundidade--
            return v
        }
        return numero()
    }
    const sinal = (): number | null => {
        const c = espiar()
        if (c === "+" || c === "-") {
            if (++profundidade > PROFUNDIDADE_MAXIMA) return null
            i++
            const v = sinal()
            profundidade--
            return v === null ? null : c === "-" ? -v : v
        }
        return atomo()
    }
    const termo = (): number | null => {
        let v = sinal()
        while (v !== null) {
            const c = espiar()
            if (c !== "*" && c !== "/") break
            i++
            if (espiar() === "*") return null // "**" nao e conta de campo
            const d = sinal()
            if (d === null) return null
            v = c === "*" ? v * d : v / d
        }
        return v
    }
    const conta = (): number | null => {
        let v = termo()
        while (v !== null) {
            const c = espiar()
            if (c !== "+" && c !== "-") break
            i++
            const d = termo()
            if (d === null) return null
            v = c === "+" ? v + d : v - d
        }
        return v
    }
    const v = conta()
    if (v === null || espiar() !== undefined) return null
    return v
}

/** Preso em [min, max] (null = sem limite daquele lado) e arredondado para `casas` casas. */
export function prender(v: number, min: number | null, max: number | null, casas = 2): number {
    let r = v
    if (min !== null) r = Math.max(min, r)
    if (max !== null) r = Math.min(max, r)
    return Number(r.toFixed(casas))
}

/** Valor mostrado no campo: sem zeros sobrando ("1,10" vira 1.1), com no maximo `casas` casas. */
export function mostrarNumero(v: number, casas = 2): string {
    return String(Number(Number(v || 0).toFixed(casas)))
}

/** 0..1 da posicao do valor na regua; regua sem extensao = 0. */
export function fracaoNaRegua(v: number, min: number, max: number): number {
    if (!(max > min)) return 0
    return Math.min(1, Math.max(0, (v - min) / (max - min)))
}

/** A regua so aparece quando o campo PEDE (`showSlider: true`), como no MaterialNumberInput de antes, e com os dois extremos conhecidos: ter `max` nao basta (Posicao tem -200..200 e nunca teve regua). */
export function temRegua(showSlider: boolean | undefined | null, min: number | null, max: number | null, sliderMin?: number, sliderMax?: number): boolean {
    if (showSlider !== true) return false
    const lo = sliderMin ?? min
    const hi = sliderMax ?? max
    if (lo === null || lo === undefined || hi === null || hi === undefined) return false
    return hi > lo
}

/** Uma linha de campos em que TODOS sao numero: cada um que tem regua ganha a linha toda (regua precisa de largura). */
export function linhaSoDeNumeros(tipos: string[]): boolean {
    return tipos.length > 0 && tipos.every((t) => t === "number")
}

/** O valor esta fora do padrao? (o pontinho do rotulo). Sem padrao conhecido = nunca marca. */
export function mudouDoPadrao(valor: number, padrao: number | null | undefined): boolean {
    if (padrao === null || padrao === undefined || Number.isNaN(Number(padrao))) return false
    return Number(valor) !== Number(padrao)
}

/** "X (%)" -> { rotulo: "X", unidade: "%" }: a unidade que o rotulo ja traz vale mais que a extensao gravada (a posicao grava "px" e fala em %). */
export function separarUnidade(rotulo: string, extensao = ""): { rotulo: string; unidade: string } {
    const m = String(rotulo ?? "").match(/^(.*?)\s*\(([^()]{1,4})\)\s*$/)
    if (m && m[1]) return { rotulo: m[1], unidade: m[2] }
    return { rotulo: String(rotulo ?? ""), unidade: extensao }
}
