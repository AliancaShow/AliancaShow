import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { contaSimples, separarUnidade, fracaoNaRegua, linhaSoDeNumeros, lerNumero, mostrarNumero, mudouDoPadrao, prender, temRegua } from "./aliancaCampoNumeroLogica"

describe("lerNumero", () => {
    it.each([
        ["12", 12],
        ["1,5", 1.5],
        ["10+5", 15],
        ["(2+3)*4", 20],
        ["-300", -300],
        [" 7 ", 7]
    ])("%s -> %s", (t, v) => expect(lerNumero(t as string)).toBe(v))
    it("lixo e codigo nao passam", () => {
        for (const t of ["", "abc", "alert(1)", "1;2", "process.exit()", "1/0", "NaN"]) expect(lerNumero(t), t).toBeNull()
    })
    it.each([
        ["1,5*2", 3],
        ["10 / 4", 2.5],
        ["2+3*4", 14],
        ["2*(3+4)-1", 13],
        ["8-2-1", 5],
        ["12/3/2", 2],
        ["-(2+3)", -5],
        ["+7", 7],
        ["- -5", 5],
        ["3*-2", -6],
        [".5", 0.5],
        ["1.", 1],
        ["0,25 + 0,5", 0.75],
        ["((((4))))", 4],
        ["010", 10]
    ])("conta %s -> %s", (t, v) => expect(lerNumero(t as string)).toBe(v))
    it("numero de verdade passa direto; infinito e NaN nao", () => {
        expect(lerNumero(3.5)).toBe(3.5)
        expect(lerNumero(Infinity)).toBeNull()
        expect(lerNumero(NaN)).toBeNull()
    })
    it("entradas maliciosas ou malformadas sao recusadas", () => {
        const ruins = ["constructor.constructor('alert(1)')()", "this", "globalThis", "window.close()", "1+1;alert(1)", "`1`", "1e3", "0x10", "2**3", "1..2", "1,2,3", "1 2", "()", "(1", "1)", ")(", "1+", "*2", "/2", "--", "0/0", "-1/0", "(".repeat(40) + "1" + ")".repeat(40), "-".repeat(40) + "1", "1+".repeat(150) + "1"]
        for (const t of ruins) expect(lerNumero(t), t).toBeNull()
    })
    it("contaSimples sozinha recusa sobra no fim", () => {
        expect(contaSimples("1+2")).toBe(3)
        expect(contaSimples("1+2 3")).toBeNull()
        expect(contaSimples("")).toBeNull()
    })
    it("o modulo nao usa new Function nem eval (o CSP nao precisa de unsafe-eval por causa dele)", () => {
        const fonte = readFileSync(join(__dirname, "aliancaCampoNumeroLogica.ts"), "utf8")
            .split(/\r?\n/)
            .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
            .join("\n")
        expect(fonte).not.toMatch(/new\s+Function|\beval\s*\(/)
    })
})

describe("prender e mostrar", () => {
    it("limites e casas", () => {
        expect(prender(150, 0, 100)).toBe(100)
        expect(prender(-5, 0, null)).toBe(0)
        expect(prender(-500, -300, 100)).toBe(-300)
        expect(prender(1.23456, null, null, 2)).toBe(1.23)
        expect(prender(9999, 0, null)).toBe(9999)
    })
    it("mostrar sem zeros sobrando", () => {
        expect(mostrarNumero(1.1)).toBe("1.1")
        expect(mostrarNumero(100)).toBe("100")
        expect(mostrarNumero(NaN)).toBe("0")
    })
})

describe("regua", () => {
    it("fracao presa nas pontas; regua sem extensao = 0", () => {
        expect(fracaoNaRegua(0, -300, 100)).toBe(0.75)
        expect(fracaoNaRegua(500, 0, 100)).toBe(1)
        expect(fracaoNaRegua(-5, 0, 100)).toBe(0)
        expect(fracaoNaRegua(3, 5, 5)).toBe(0)
    })
    it("so tem regua com os dois extremos; showSlider false desliga", () => {
        expect(temRegua(undefined, 0, 100)).toBe(false)
        expect(temRegua(undefined, -200, 200)).toBe(false)
        expect(temRegua(true, 0, 100)).toBe(true)
        expect(temRegua(undefined, 0, null)).toBe(false)
        expect(temRegua(false, 0, 100)).toBe(false)
        expect(temRegua(true, 0, null, 0, 50)).toBe(true)
        expect(temRegua(undefined, 5, 5)).toBe(false)
    })
    it("linha so de numeros", () => {
        expect(linhaSoDeNumeros(["number", "number"])).toBe(true)
        expect(linhaSoDeNumeros(["number", "dropdown"])).toBe(false)
        expect(linhaSoDeNumeros([])).toBe(false)
    })
    it("mudou do padrao", () => {
        expect(mudouDoPadrao(5, 0)).toBe(true)
        expect(mudouDoPadrao(0, 0)).toBe(false)
        expect(mudouDoPadrao(5, null)).toBe(false)
    })
})

describe("separarUnidade", () => {
    it("a unidade do rotulo vale mais que a extensao", () => {
        expect(separarUnidade("X (%)", "px")).toEqual({ rotulo: "X", unidade: "%" })
        expect(separarUnidade("Velocidade (s)", "")).toEqual({ rotulo: "Velocidade", unidade: "s" })
    })
    it("sem parenteses usa a extensao; rotulo vazio nao quebra", () => {
        expect(separarUnidade("Tamanho", "px")).toEqual({ rotulo: "Tamanho", unidade: "px" })
        expect(separarUnidade("", "")).toEqual({ rotulo: "", unidade: "" })
        expect(separarUnidade("(%)", "px")).toEqual({ rotulo: "(%)", unidade: "px" })
    })
})
