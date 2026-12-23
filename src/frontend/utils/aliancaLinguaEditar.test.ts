import { describe, expect, it } from "vitest"
import { cartoesDoShow, vaziasParaMaquina, type Cartao } from "./aliancaLinguaAlinhar"
import { aGravar, agruparIguais, escreverNoLugar, igualarGrupos, juntarEm, porNoLugar, proximoLugar, semBloco } from "./aliancaLinguaEditar"

const c = (id: string, pt: string[], trad: string[] = [], extra: Partial<Cartao> = {}): Cartao => {
    const n = pt.filter(Boolean).length
    const t = trad.length ? trad : Array(n).fill("")
    return { id, pai: id, rotulo: null, parte: "", cor: null, pt, trad: t, maquina: t.map(() => false), bloco: false, base: null, ...extra }
}

describe("editor da segunda lingua: linha no lugar escolhido", () => {
    const musica = () => [c("a", ["um", "dois"]), c("r", ["refrao", "canta"]), c("b", ["tres"]), c("r2", ["Refrao ", "canta"])]

    it("uma linha entra so onde foi posta", () => {
        const cs = musica()
        const r = porNoLugar(cs, agruparIguais(cs), { g: 0, j: 1 }, ["two"])
        expect(r.cartoes.map((x) => x.trad)).toEqual([["", "two"], ["", ""], [""], ["", ""]])
        expect(r.depois).toEqual({ g: 1, j: 0 })
        expect(cs[0].trad).toEqual(["", ""])
    })
    it("varias linhas descem a partir do lugar e nao empurram o resto", () => {
        const cs = musica()
        cs[2].trad = ["three"]
        const r = porNoLugar(cs, agruparIguais(cs), { g: 0, j: 1 }, ["two", "", "chorus"])
        expect(r.cartoes.map((x) => x.trad)).toEqual([["", "two"], ["chorus", ""], ["three"], ["chorus", ""]])
        expect(r.sobrou).toBe(0)
    })
    it("diz quantas linhas ficaram sem lugar", () => {
        const cs = musica()
        const r = porNoLugar(cs, agruparIguais(cs), { g: 2, j: 0 }, ["three", "four", "five"])
        expect(r.sobrou).toBe(2)
        expect(r.depois).toBeNull()
    })
    it("slide repetido aparece uma vez e recebe o mesmo texto; traducoes diferentes ficam separadas", () => {
        const cs = musica()
        expect(agruparIguais(cs).map((g) => g.indices)).toEqual([[0], [1, 3], [2]])
        const n = escreverNoLugar(cs, agruparIguais(cs), { g: 1, j: 1 }, "sing")
        expect([n[1].trad, n[3].trad]).toEqual([
            ["", "sing"],
            ["", "sing"]
        ])
        const d = [c("x", ["oi"], ["hi"]), c("y", ["oi"], ["hey"]), c("z", ["oi"])]
        expect(agruparIguais(d).map((g) => g.indices)).toEqual([[0, 2], [1]])
    })
    it("anda pelos slides pulando os sem letra", () => {
        const cs = [c("a", ["um"]), c("v", [""]), c("b", ["dois"])]
        expect(proximoLugar(cs, agruparIguais(cs), { g: 0, j: 0 })).toEqual({ g: 2, j: 0 })
        expect(proximoLugar(cs, agruparIguais(cs), { g: 2, j: 0 })).toBeNull()
    })
    it("bloco antigo vira uma linha por linha do PT, sem perder texto", () => {
        expect(juntarEm(["a", "b"], 3)).toEqual(["a", "b", ""])
        expect(juntarEm(["aaaa", "b", "c"], 2)).toEqual(["aaaa", "b c"])
        const b = semBloco(c("a", ["um", "", "dois"], ["one", "and", "two too"], { bloco: true }))
        expect(b.bloco).toBe(false)
        expect(b.trad).toHaveLength(2)
        expect(b.trad.join(" ")).toBe("one and two too")
        const ja = c("a", ["um"], ["one"])
        expect(semBloco(ja)).toBe(ja)
    })
})

describe("refrao repetido", () => {
    it("acabou a musica: nao ha proximo lugar", () => {
        const cs = [c("a", ["um"])]
        expect(porNoLugar(cs, agruparIguais(cs), { g: 0, j: 0 }, ["one"]).depois).toBeNull()
    })
    it("o 1o vazio recebe o texto revisado do 2o, e a maquina nao tem o que preencher", () => {
        const cs = [c("r", ["refrao"]), c("r2", ["refrao"], ["Holy"])]
        const iguais = igualarGrupos(cs, agruparIguais(cs))
        expect(iguais.map((x) => x.trad)).toEqual([["Holy"], ["Holy"]])
        expect(vaziasParaMaquina(iguais)).toEqual([])
    })
    it("traducoes gravadas diferentes no mesmo refrao continuam diferentes", () => {
        const cs = [c("r", ["refrao"], ["A"]), c("r2", ["refrao"], ["B"])]
        expect(igualarGrupos(cs, agruparIguais(cs)).map((x) => x.trad)).toEqual([["A"], ["B"]])
    })
})

describe("Gravar so escreve onde a pessoa mexeu", () => {
    const abrir = (gravados: Cartao[]) => {
        const abertos = gravados.map(semBloco)
        const grupos = agruparIguais(abertos)
        return { gravados, abertos, grupos, cartoes: igualarGrupos(abertos, grupos) }
    }
    const ids = (m: ReturnType<typeof abrir>, cartoes = m.cartoes) => aGravar(m.gravados, m.abertos, cartoes, m.grupos).map((x) => x.id)

    it("bloco arrumado so na tela nao e regravado ao mexer noutro slide", () => {
        const m = abrir([c("velho", ["um", "novo", "dois"], ["one", "two"], { bloco: true, base: ["um", "dois"] }), c("b", ["tres"], ["three"])])
        expect(ids(m)).toEqual([])
        expect(ids(m, escreverNoLugar(m.cartoes, m.grupos, { g: 1, j: 0 }, "THREE"))).toEqual(["b"])
        expect(ids(m, escreverNoLugar(m.cartoes, m.grupos, { g: 0, j: 0 }, "ONE"))).toEqual(["velho"])
    })
    it("o repetido vazio recebe o texto conferido, mas nao o de um cartao com o PT mudado", () => {
        expect(ids(abrir([c("r", ["refrao"], ["Holy"]), c("r2", ["refrao"])]))).toEqual(["r2"])
        expect(ids(abrir([c("r", ["refrao"], ["Holy"], { base: ["outro"] }), c("r2", ["refrao"])]))).toEqual([])
        expect(ids(abrir([c("r", ["refrao"], ["a", "b"], { bloco: true }), c("r2", ["refrao"])]))).toEqual([])
    })
    it("encaixar de novo e limpar gravam os slides mexidos", () => {
        const m = abrir([c("a", ["um"], ["one"]), c("b", ["dois"], ["two"])])
        const limpos = m.cartoes.map((x) => ({ ...x, trad: [""], maquina: [false] }))
        expect(ids(m, limpos)).toEqual(["a", "b"])
    })
    it("bloco de maquina continua marcado como maquina", () => {
        const show: any = { settings: { activeLayout: "l" }, layouts: { l: { slides: [{ id: "a" }] } }, slides: { a: { items: [{ type: "text", lines: [{ text: [{ value: "um" }] }] }], aliancaLinguas: { en: { bloco: ["one", "two"], origem: "maquina" } } } } }
        expect(cartoesDoShow(show, "en")[0].maquina).toEqual([true, true])
    })
})
