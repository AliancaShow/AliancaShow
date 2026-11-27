import { describe, expect, it } from "vitest"
import { textoExternoParaSlide, textoExternoSimples } from "./aliancaTextoExterno"

describe("texto que vem de fora (Sirvo)", () => {
    it("no slide, HTML vira texto e nao executa", () => {
        expect(textoExternoParaSlide('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror="alert(1)"&gt;')
        expect(textoExternoParaSlide("Tu és <santo>")).toBe("Tu és &lt;santo&gt;")
    })
    it("no slide, & e preservado como texto (sem virar entidade dupla)", () => {
        expect(textoExternoParaSlide("Pai & Filho")).toBe("Pai &amp; Filho")
    })
    it("no slide, chaves nao viram valor dinamico", () => {
        expect(textoExternoParaSlide("{hora}")).toBe("&#123;hora&#125;")
        expect(textoExternoParaSlide("{hora}")).not.toContain("{")
    })
    it("no slide, caractere de controle vira espaco e respeita o tamanho maximo", () => {
        expect(textoExternoParaSlide("a\u0007b")).toBe("a b")
        expect(textoExternoParaSlide("x".repeat(400)).length).toBe(300)
    })
    it("em nome, sem HTML nem chaves", () => {
        expect(textoExternoSimples("<b>Refrão</b> {x}")).toBe("‹b›Refrão‹/b› (x)")
        expect(textoExternoSimples(null)).toBe("")
        expect(textoExternoSimples("y".repeat(300), 120).length).toBe(120)
    })
    it("texto comum passa igual", () => {
        expect(textoExternoParaSlide("Grande é o Senhor")).toBe("Grande é o Senhor")
        expect(textoExternoSimples("Refrão")).toBe("Refrão")
    })
})
