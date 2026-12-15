import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
import { musicaTemLingua, ehAutomatico, proporcaoNoAutomatico, estiloDoPedaco, indiceDaLetra, intercalarLingua, linhasDaLetra, oQueMostrar, separarModeloDaLingua, temConteudoNaLingua } from "./aliancaLinguaSaida"

const txt = (value: string, style = "font-size: 76px;text-transform: uppercase;") => ({ value, style })
const item = (linhas: string[], extra: any = {}) => ({ type: "text", style: "left:100px;", lines: linhas.map((l) => ({ align: "text-align: center;", text: l ? [txt(l)] : [] })), ...extra })
const ESTILO = { texto: "font-size: 44px;font-style: italic;color: rgb(255 236 179 / .88)", alinhamento: "" }
const slide = (linguas: any) => ({ items: [item(["TU ÉS FIEL", "TUA LUZ"])], aliancaLinguas: linguas })

describe("intercalarLingua", () => {
    it("sem o campo: devolve o MESMO array (byte a byte o de hoje)", () => {
        const itens = [item(["A", "B"])]
        expect(intercalarLingua(itens, { items: itens }, "en", ESTILO)).toBe(itens)
        expect(intercalarLingua(itens, slide({}), "en", ESTILO)).toBe(itens)
        expect(intercalarLingua(itens, slide({ en: { linhas: ["x", "y"] } }), "en", null)).toBe(itens)
        expect(intercalarLingua(itens, slide({ en: { linhas: ["", ""] } }), "en", ESTILO)).toBe(itens)
    })
    for (const n of [1, 2, 3, 4]) {
        it(`${n} par(es): cada linha PT leva a sua, em bloco, sem caixa alta, numero de linhas igual`, () => {
            const pt = Array.from({ length: n }, (_x, i) => `PT ${i}`)
            const en = Array.from({ length: n }, (_x, i) => `EN ${i}`)
            const itens = [item(pt)]
            const antes = JSON.stringify(itens)
            const r = intercalarLingua(itens, { items: itens, aliancaLinguas: { en: { linhas: en } } }, "en", ESTILO)
            expect(JSON.stringify(itens)).toBe(antes) // nao muda o que recebeu
            expect(r[0].lines.length).toBe(n)
            r[0].lines.forEach((l: any, i: number) => {
                expect(l.text.map((t: any) => t.value)).toEqual([`PT ${i}`, `EN ${i}`])
                expect(l.text[1].style).toContain("display: block;")
                expect(l.text[1].style).toContain("text-transform: none;")
                expect(l.text[1].style).toContain("font-size: 44px")
                expect(l.text[1].style).toContain("margin-bottom: 10px;")
            })
        })
    }
    it("linha vazia na traducao: so aquela sai PT sozinha", () => {
        const itens = [item(["A", "B"])]
        const r = intercalarLingua(itens, slide({ en: { linhas: ["", "b"] } }), "en", ESTILO)
        expect(r[0].lines[0].text.length).toBe(1)
        expect(r[0].lines[1].text.map((t: any) => t.value)).toEqual(["B", "b"])
    })
    it("bloco: tudo sob a ultima linha com texto, primeira com respiro de 14 px", () => {
        const itens = [item(["A", "B", ""])]
        const r = intercalarLingua(itens, slide({ en: { bloco: ["x", "y", "z"], linhas: ["ignorada"] } }), "en", ESTILO)
        expect(r[0].lines.length).toBe(3)
        expect(r[0].lines[1].text.map((t: any) => t.value)).toEqual(["B", "x", "y", "z"])
        expect(r[0].lines[1].text[1].style).toContain("margin-top: 14px;")
        expect(r[0].lines[1].text[2].style).not.toContain("margin-top")
    })
    it("D8: linhas gravadas com outro numero de linhas viram bloco (a traducao antiga ainda mostra)", () => {
        const itens = [item(["A", "B", "C"])]
        const r = intercalarLingua(itens, slide({ en: { linhas: ["a", "b"] } }), "en", ESTILO)
        expect(r[0].lines[2].text.map((t: any) => t.value)).toEqual(["C", "a", "b"])
    })
    it('"es" ligada nao mostra "en"', () => {
        const itens = [item(["A"])]
        expect(intercalarLingua(itens, slide({ en: { linhas: ["a"] } }), "es", ESTILO)).toBe(itens)
        const r = intercalarLingua(itens, slide({ en: { linhas: ["a"] }, es: { linhas: ["á"] } }), "es", ESTILO)
        expect(r[0].lines[0].text[1].value).toBe("á")
    })
    it("pula caixas do modelo (fromTemplate) e vazias: a letra e a 1a caixa de texto com texto", () => {
        const itens = [item(["LOGO"], { fromTemplate: true }), item([""]), { type: "media" }, item(["A"])]
        expect(indiceDaLetra(itens as any)).toBe(3)
        const r = intercalarLingua(itens as any, slide({ en: { linhas: ["a"] } }), "en", ESTILO)
        expect(r[3].lines[0].text[1].value).toBe("a")
        expect(r[0]).toEqual(itens[0])
    })
    it('"linhas por vez" conta linhas PT: o par fica na mesma linha (o corte de linhas leva o par)', () => {
        const itens = [item(["A", "B", "C", "D"])]
        const r = intercalarLingua(itens, slide({ en: { linhas: ["a", "b", "c", "d"] } }), "en", ESTILO)
        // a saida esconde linhas por indice (TextboxLines: i < start || i >= end); com 2 por vez, a 2a metade leva "c" e "d"
        const segundaMetade = r[0].lines.slice(2, 4).map((l: any) => l.text.map((t: any) => t.value))
        expect(segundaMetade).toEqual([
            ["C", "c"],
            ["D", "d"]
        ])
    })
})

describe("tamanho automatico (revisao 10)", () => {
    it("caixa de tamanho fixo: sem zoom (vale o font-size 44 do estilo)", () => {
        const itens = [item(["A"])]
        const r = intercalarLingua(itens, { items: itens, aliancaLinguas: { en: { linhas: ["a"] } } }, "en", ESTILO)
        expect(r[0].lines[0].text[1].style).not.toContain("zoom")
        expect(proporcaoNoAutomatico(itens[0], ESTILO)).toBeNull()
    })
    it("caixa automatica (textFit ou auto): o pedaco leva zoom 44/76, a proporcao do desenho, nos pares e no bloco", () => {
        for (const extra of [{ textFit: "growToFit" }, { auto: true }]) {
            const itens = [item(["A", "B"], extra)]
            expect(ehAutomatico(itens[0])).toBe(true)
            const r = intercalarLingua(itens, { items: itens, aliancaLinguas: { en: { linhas: ["a", "b"] } } }, "en", ESTILO)
            expect(r[0].lines[0].text[1].style).toContain(`zoom: ${Math.round((44 / 76) * 1000) / 1000};`)
            const b = intercalarLingua(itens, { items: itens, aliancaLinguas: { en: { bloco: ["x"] } } }, "en", ESTILO)
            expect(b[0].lines[1].text[1].style).toContain("zoom: 0.579;")
        }
        expect(ehAutomatico(item(["A"], { textFit: "none" }))).toBe(false)
    })
})

describe("separarModeloDaLingua e oQueMostrar", () => {
    it("a caixa marcada sai do merge e vira estilo; sem marca, a 2a caixa de texto", () => {
        const pt = item(["{x}"])
        const l2 = { type: "text", aliancaLingua: true, lines: [{ align: "text-align: left;", text: [{ value: "Second", style: "font-size: 44px;" }] }] }
        const r = separarModeloDaLingua([{ type: "media" } as any, pt, l2])
        expect(r.itens.length).toBe(2)
        expect(r.estilo).toEqual({ texto: "font-size: 44px;", alinhamento: "text-align: left;" })
        const semMarca = separarModeloDaLingua([pt, { ...l2, aliancaLingua: undefined }])
        expect(semMarca.itens).toEqual([pt])
        expect(separarModeloDaLingua([pt]).estilo).toBeNull()
    })
    it("oQueMostrar", () => {
        expect(oQueMostrar(null, 2)).toBeNull()
        expect(oQueMostrar({ linhas: ["", ""] }, 2)).toBeNull()
        expect(oQueMostrar({ linhas: ["a", ""] }, 2)).toEqual({ pares: ["a", ""], bloco: null })
        expect(oQueMostrar({ bloco: [" x "] }, 2)).toEqual({ pares: null, bloco: ["x"] })
    })
    it("15/dez: musicaTemLingua decide pela musica (um slide com a lingua basta; so os slides do arranjo; vazio nao conta)", () => {
        const slides: any = { a: slide({ en: { linhas: ["x", ""] } }), b: slide(undefined), fora: slide({ es: { bloco: ["y"] } }), vazio: slide({ es: { linhas: ["", ""] } }) }
        expect(musicaTemLingua(slides, ["b", "a"], "en")).toBe(true)
        expect(musicaTemLingua(slides, ["b"], "en")).toBe(false)
        expect(musicaTemLingua(slides, ["a", "b", "vazio"], "es")).toBe(false)
        expect(musicaTemLingua(slides, ["fora"], "es")).toBe(true)
        expect(musicaTemLingua(slides, ["a"], "")).toBe(false)
        expect(musicaTemLingua(null, ["a"], "en")).toBe(false)
    })
    it("temConteudoNaLingua e linhasDaLetra", () => {
        expect(temConteudoNaLingua(slide({ en: { linhas: ["", "b"] } }), "en")).toBe(true)
        expect(temConteudoNaLingua(slide({ en: { linhas: ["", ""] } }), "en")).toBe(false)
        expect(temConteudoNaLingua(slide({ en: { bloco: ["b"] } }), "es")).toBe(false)
        expect(temConteudoNaLingua(null, "en")).toBe(false)
        expect(linhasDaLetra(slide({}))).toEqual(["TU ÉS FIEL", "TUA LUZ"])
    })
    it("estilo do pedaco respeita text-transform do modelo", () => {
        expect(estiloDoPedaco({ texto: "text-transform: lowercase", alinhamento: "" }, "bloco")).toBe("text-transform: lowercase;display: block;")
    })
})

describe("guarda: o modulo da saida e puro (entra no fecho da janela de saida)", () => {
    it("aliancaLinguaSaida.ts nao importa nada", () => {
        const src = readFileSync(join(__dirname, "aliancaLinguaSaida.ts"), "utf8")
        expect(src).not.toMatch(/^\s*import\s/m)
        expect(src).not.toMatch(/require\(|import\(/)
    })
    it("output.ts so importa da lingua o modulo puro", () => {
        const src = readFileSync(join(__dirname, "..", "components", "helpers", "output.ts"), "utf8")
        const daLingua = [...src.matchAll(/from "([^"]*aliancaLingua[^"]*)"/g)].map((m) => m[1])
        expect(daLingua).toEqual(["../../utils/aliancaLinguaSaida"])
    })
})
