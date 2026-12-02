import { describe, expect, it } from "vitest"
import { chegou, janelaDaGrade, proximoPasso, type Faixa } from "./aliancaGradeLogica"

const base = { alturaVista: 300, alturaCartao: 100, colunas: 5, folga: 2, total: 200 }

describe("leva 33: janela da grade virtual (fileiras inteiras)", () => {
    it("topo: visivel 0..3 fileiras (0..19); folga so para baixo", () => {
        const j = janelaDaGrade({ ...base, scrollTop: 0 })
        expect(j).toEqual({ primeiroVisivel: 0, ultimoVisivel: 19, primeiro: 0, ultimo: 29 })
    })
    it("meio: folga dos dois lados", () => {
        const j = janelaDaGrade({ ...base, scrollTop: 1050 })
        // fileiras 10..13 visiveis
        expect(j).toEqual({ primeiroVisivel: 50, ultimoVisivel: 69, primeiro: 40, ultimo: 79 })
    })
    it("fim: nunca passa de total-1 (fileira incompleta)", () => {
        const j = janelaDaGrade({ ...base, total: 203, scrollTop: 100000 })
        expect(j.ultimo).toBe(202)
        expect(j.ultimoVisivel).toBe(202)
        expect(j.primeiroVisivel).toBe(200)
        expect(j.primeiro).toBe(190)
    })
    it("folga 1, 2 e 3", () => {
        for (const folga of [1, 2, 3]) {
            const j = janelaDaGrade({ ...base, folga, scrollTop: 1000 })
            expect(j.primeiroVisivel - j.primeiro).toBe(folga * 5)
            expect(j.ultimo - j.ultimoVisivel).toBe(folga * 5)
        }
    })
    it("colunas 1 e 5", () => {
        expect(janelaDaGrade({ ...base, colunas: 1, scrollTop: 0 })).toEqual({ primeiroVisivel: 0, ultimoVisivel: 3, primeiro: 0, ultimo: 5 })
        expect(janelaDaGrade({ ...base, colunas: 5, scrollTop: 0 }).ultimoVisivel).toBe(19)
    })
    it("altura do cartao 0: so a primeira fileira", () => {
        expect(janelaDaGrade({ ...base, alturaCartao: 0, scrollTop: 500 })).toEqual({ primeiroVisivel: 0, ultimoVisivel: 4, primeiro: 0, ultimo: 4 })
    })
    it("lista vazia", () => {
        const j = janelaDaGrade({ ...base, total: 0, scrollTop: 0 })
        expect(j.ultimo).toBeLessThan(j.primeiro)
    })
})

describe("leva 33: proximoPasso (visivel inteiro; folga uma fileira por passo)", () => {
    it("na abertura o visivel entra inteiro e a folga cresce 1 fileira por passo", () => {
        const alvo = janelaDaGrade({ ...base, folga: 3, scrollTop: 1000 })
        let f: Faixa = { primeiro: 0, ultimo: -1 }
        f = proximoPasso(f, alvo, 5)
        expect(f).toEqual({ primeiro: alvo.primeiroVisivel, ultimo: alvo.ultimoVisivel })
        f = proximoPasso(f, alvo, 5)
        expect(f).toEqual({ primeiro: alvo.primeiroVisivel - 5, ultimo: alvo.ultimoVisivel + 5 })
        f = proximoPasso(f, alvo, 5)
        f = proximoPasso(f, alvo, 5)
        expect(chegou(f, alvo)).toBe(true)
        expect(proximoPasso(f, alvo, 5)).toEqual(f)
    })
    it("ao rolar 10 fileiras de uma vez, o visivel novo entra inteiro no primeiro passo", () => {
        const antes = janelaDaGrade({ ...base, scrollTop: 0 })
        const depois = janelaDaGrade({ ...base, scrollTop: 1000 })
        const f = proximoPasso({ primeiro: antes.primeiro, ultimo: antes.ultimo }, depois, 5)
        expect(f.primeiro).toBeLessThanOrEqual(depois.primeiroVisivel)
        expect(f.ultimo).toBeGreaterThanOrEqual(depois.ultimoVisivel)
        expect(f.primeiro).toBeGreaterThanOrEqual(depois.primeiro)
    })
    it("rolar uma fileira com a folga cheia: continua cobrindo o visivel e o que passou sai", () => {
        const a = janelaDaGrade({ ...base, scrollTop: 1000 })
        const b = janelaDaGrade({ ...base, scrollTop: 1100 })
        const f = proximoPasso({ primeiro: a.primeiro, ultimo: a.ultimo }, b, 5)
        expect(f.primeiro).toBe(b.primeiro)
        expect(f.ultimo).toBeGreaterThanOrEqual(b.ultimoVisivel)
        expect(f.ultimo).toBeLessThanOrEqual(b.ultimo)
    })
    it("folga maior que o alvo (zoom/Mostrar) encolhe na hora", () => {
        const alvo = janelaDaGrade({ ...base, folga: 1, scrollTop: 1000 })
        const f = proximoPasso({ primeiro: 0, ultimo: 199 }, alvo, 5)
        expect(f).toEqual({ primeiro: alvo.primeiro, ultimo: alvo.ultimo })
    })
})
