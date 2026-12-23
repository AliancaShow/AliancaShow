import { describe, expect, it } from "vitest"
import { cortarNaFolha, escrever, juntarNaFolha, partirLinha, quebrarLinha, trocarTextoDaLinha, unirComACima, unirLinhas } from "./aliancaEditarLetraLogica"
import { textoDaLinha } from "./aliancaTesouraLogica"

const linha = (...p: [string, string][]): any => ({ align: "", text: p.map(([value, style]) => ({ value, style })) })
const show = (): any => ({
    slides: {
        a: { group: "V", globalGroup: "verse", color: "#111", settings: {}, notes: "", children: ["b"], items: [{ style: "", lines: [linha(["um dois", "x"]), linha(["tres", "x"])] }], aliancaLinguas: { en: { linhas: ["one two", "three"], base: ["um dois", "tres"], origem: "original", revisado: true } } },
        b: { group: null, color: null, settings: {}, notes: "", items: [{ style: "", lines: [linha(["quatro", "x"])] }], aliancaLinguas: { en: { linhas: ["four"], base: ["quatro"], origem: "maquina", revisado: false, maquina: [true] } } }
    },
    layouts: { l: { name: "", notes: "", slides: [{ id: "a" }] } }
})
const textos = (r: any, id: string) => r.slides[id].items[0].lines.map(textoDaLinha)
const en = (r: any, id: string) => r.slides[id].aliancaLinguas?.en

describe("a linha", () => {
    it("trocar so o pedaco que mudou guarda o estilo dos outros pedacos", () => {
        const l = trocarTextoDaLinha(linha(["Santo ", "bold"], ["nome", "normal"]), "Santo grande nome")
        expect(textoDaLinha(l)).toBe("Santo grande nome")
        expect(l.text[0].style).toBe("bold")
        expect(l.text[l.text.length - 1]).toMatchObject({ style: "normal" })
        expect(textoDaLinha(trocarTextoDaLinha(linha(["abc", "x"]), ""))).toBe("")
        expect(textoDaLinha(trocarTextoDaLinha(linha(["ab", "x"], ["cd", "y"]), "aZd"))).toBe("aZd")
        expect(textoDaLinha(trocarTextoDaLinha({ align: "", text: [] } as any, "novo"))).toBe("novo")
    })
    it("qualquer troca devolve exatamente o texto novo", () => {
        const pedacos = ["", "a", "ab", "aba", "xaby", "b", "aab"]
        for (const v of pedacos) for (const n of pedacos) for (let c = 0; c <= v.length; c++) expect(textoDaLinha(trocarTextoDaLinha(linha([v.slice(0, c), "1"], [v.slice(c), "2"]), n)), `${v}|${c}>${n}`).toBe(n)
    })
    it("os acordes andam com a palavra", () => {
        const l: any = {
            ...linha(["um dois", ""]),
            chords: [
                { id: "1", pos: 0, key: "C" },
                { id: "2", pos: 3, key: "G" }
            ]
        }
        expect(trocarTextoDaLinha(l, "um belo dois").chords!.map((c) => c.pos)).toEqual([0, 8])
        const [a, b] = partirLinha(l, 3)
        expect([textoDaLinha(a), textoDaLinha(b)]).toEqual(["um ", "dois"])
        expect([a.chords!.map((c) => c.key), b.chords!.map((c) => [c.key, c.pos])]).toEqual([["C"], [["G", 0]]])
        expect(unirLinhas(a, b).chords!.map((c) => c.pos)).toEqual([0, 3])
    })
})

describe("a folha", () => {
    it("escrever nao cria nada quando o texto e o mesmo", () => {
        const r = show()
        expect(escrever(r, "a", 0, 0, "um dois")).toBe(false)
        expect(escrever(r, "a", 0, 0, "um  dois")).toBe(true)
    })
    it("quebrar e unir devolvem a mesma linha, com o EN junto", () => {
        const r = show()
        quebrarLinha(r, "a", 0, 0, 3)
        expect(textos(r, "a")).toEqual(["um ", "dois", "tres"])
        expect(en(r, "a").linhas).toEqual(["one two", "", "three"])
        expect(en(r, "a").base).toEqual(["um ", "dois", "tres"])
        expect(unirComACima(r, "a", 0, 1)).toBe(3)
        expect(textos(r, "a")).toEqual(["um dois", "tres"])
        expect(en(r, "a").linhas).toEqual(["one two", "three"])
    })
    it("colar varias linhas entra no lugar do cursor", () => {
        const r = show()
        quebrarLinha(r, "a", 0, 1, 4, ["x", "y"])
        expect(textos(r, "a")).toEqual(["um dois", "tres", "x", "y", ""])
    })
    it("cortar reparte o EN; juntar volta a somar", () => {
        const r = show()
        cortarNaFolha(r, "a", 0, 1, "n")
        expect(r.slides.a.children).toEqual(["n", "b"])
        expect([en(r, "a").linhas, en(r, "n").linhas, en(r, "n").base]).toEqual([["one two"], ["three"], ["tres"]])
        juntarNaFolha(r, "n")
        expect(textos(r, "a")).toEqual(["um dois", "tres"])
        expect(en(r, "a").linhas).toEqual(["one two", "three"])
    })
    it("juntar slides com e sem maquina guarda a marca linha a linha", () => {
        const r = show()
        juntarNaFolha(r, "b")
        expect(en(r, "a")).toMatchObject({ linhas: ["one two", "three", "four"], maquina: [false, false, true], revisado: false })
        expect(r.slides.b).toBeUndefined()
    })
    it("EN em bloco nao se duplica ao cortar", () => {
        const r = show()
        r.slides.a.aliancaLinguas = { en: { bloco: ["x", "y", "z"] } }
        cortarNaFolha(r, "a", 0, 1, "n")
        expect(en(r, "a").bloco).toEqual(["x", "y", "z"])
        expect(en(r, "n")).toBeUndefined()
    })
})
