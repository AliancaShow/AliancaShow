import { describe, expect, it } from "vitest"
import { cartoesMudados, showComLingua, showSemLingua, alinhar, aplicarSecao, cartoesDoShow, escreverLinha, linhaALinha, linhasUsadas, moverCorte, moverLinha, paraGravar, porMaquina, rodape, secoesDoOriginal, secoesUnicas, selosDoCartao, vaziasParaMaquina, type Cartao } from "./aliancaLinguaAlinhar"

const sl = (linhas: string[], extra: any = {}) => ({ items: [{ type: "text", lines: linhas.map((l) => ({ text: [{ value: l }] })) }], ...extra })
// "Rendido estou" (letra inventada para o teste): verso em 2 slides (pai + filho), refrao 1 slide (repetido no arranjo), ponte
const show = () => ({
    name: "Rendido estou",
    slides: {
        v1: sl(["AQUI ESTOU DE MÃOS ABERTAS", "NADA ESCONDO, TUDO É TEU"], { group: "Verso", globalGroup: "verse", children: ["v1b"] }),
        v1b: sl(["EM CADA TEMPO, EM CADA MAR", "TU ÉS FIEL, ÉS MEU SENHOR"]),
        c: sl(["EU ME RENDO A TI", "TUDO ENTREGO A TI"], { group: "Refrão", globalGroup: "chorus" }),
        p: sl(["LEVANTO OS OLHOS PARA O CÉU", "TU ÉS A LUZ QUE ME CONDUZ"], { group: "Ponte", globalGroup: "bridge" })
    },
    layouts: { l: { slides: [{ id: "v1" }, { id: "c" }, { id: "c" }, { id: "p" }, { id: "c" }] } },
    settings: { activeLayout: "l" }
})
const ORIGINAL = `[Verse 1]
G           D
Here I am with open hands
Nothing hidden, all I am
Every season, every shore
You are faithful, you are Lord

[Chorus]
All to you I surrender, every part of me,
Here I lay it down, Lord, at your feet
Take my life and let it be (2x)

[Chorus]
All to you I surrender, every part of me,
Here I lay it down, Lord, at your feet
Take my life and let it be

[Bridge]
Oh, oh, I lift my eyes
Oh, oh, you are the light

[Outro]
Let it be, let it be`

describe("secoesDoOriginal", () => {
    it("rotulos, acordes e (2x) saem, caixa e acentos ficam", () => {
        const s = secoesDoOriginal(ORIGINAL)
        expect(s.map((x) => x.rotulo)).toEqual(["verse", "chorus", "chorus", "bridge", "outro"])
        expect(s[0].linhas[0]).toBe("Here I am with open hands")
        expect(s[1].linhas[2]).toBe("Take my life and let it be")
        expect(secoesUnicas(s)).toEqual([0, 1, 3, 4])
    })
    it("sem rotulos: paragrafos", () => {
        const s = secoesDoOriginal("a\nb\n\nc\nd\n\n\ne")
        expect(s.map((x) => [x.rotulo, x.linhas])).toEqual([
            [null, ["a", "b"]],
            [null, ["c", "d"]],
            [null, ["e"]]
        ])
    })
    it('"Chorus:" solto e cabecalho; linha de letra comum nao', () => {
        const s = secoesDoOriginal("Chorus:\nla la\nfinal of the song")
        expect(s).toEqual([{ rotulo: "chorus", cabecalho: "Chorus", linhas: ["la la", "final of the song"] }])
    })
})

describe("alinhar", () => {
    it("por tipo e ordem; refrao repetido traduz uma vez; mesmo numero -> linha a linha pelos slides do pai e filhos", () => {
        const r = alinhar(cartoesDoShow(show(), "en"), secoesDoOriginal(ORIGINAL))
        const [v1, v1b, c, p] = r.cartoes
        expect(r.cartoes.map((x) => x.id)).toEqual(["v1", "v1b", "c", "p"])
        expect(v1.trad).toEqual(["Here I am with open hands", "Nothing hidden, all I am"])
        expect(v1b.trad).toEqual(["Every season, every shore", "You are faithful, you are Lord"])
        expect([v1.bloco, v1b.bloco]).toEqual([false, false])
        // numero diferente (2 PT / 3 EN) -> bloco
        expect(c.bloco).toBe(true)
        expect(c.trad.length).toBe(3)
        expect(p.trad).toEqual(["Oh, oh, I lift my eyes", "Oh, oh, you are the light"])
        // [Outro] sobra
        expect(r.sobrando).toEqual([4])
        expect(r.pares.map((x) => x.secao)).toEqual([0, 1, 3])
    })
    it("sem rotulos: paragrafo com parte na ordem", () => {
        const r = alinhar(cartoesDoShow(show(), "en"), secoesDoOriginal("a1\na2\na3\na4\n\nb1\nb2\n\nc1\nc2"))
        expect(r.cartoes.map((c) => c.trad)).toEqual([["a1", "a2"], ["a3", "a4"], ["b1", "b2"], ["c1", "c2"]])
    })
    it("parte sem secao do tipo: fica vazia (sai so PT, acende vermelho com a lingua ligada)", () => {
        const r = alinhar(cartoesDoShow(show(), "en"), secoesDoOriginal("[Verse]\na\nb\nc\nd"))
        expect(r.cartoes[2].trad).toEqual(["", ""])
        expect(selosDoCartao(r.cartoes[2])[0].tipo).toBe("sem")
    })
})

describe("ajuste a mao", () => {
    const base = () => alinhar(cartoesDoShow(show(), "en"), secoesDoOriginal(ORIGINAL)).cartoes
    it("corte desce: o de cima ganha a 1a linha do de baixo (vira bloco porque a conta nao bate)", () => {
        const cs = moverCorte(base(), 0, 1)
        expect(cs[0].trad).toEqual(["Here I am with open hands", "Nothing hidden, all I am", "Every season, every shore"])
        expect(cs[0].bloco).toBe(true)
        // o de baixo ficou com menos: segue linha a linha, com a vaga vazia
        expect(cs[1].trad).toEqual(["You are faithful, you are Lord", ""])
        expect(cs[1].bloco).toBe(false)
        // e volta
        const volta = moverCorte(cs, 0, -1)
        expect(volta[0].trad).toEqual(base()[0].trad)
        expect(volta[0].bloco).toBe(false)
        expect(volta[1].bloco).toBe(false)
    })
    it("Alt+↓ na ultima linha passa para o proximo cartao; Alt+↑ na primeira volta", () => {
        const r = moverLinha(base(), 0, 1, 1)
        expect(r.i).toBe(1)
        expect(r.j).toBe(0)
        expect(r.cartoes[1].trad[0]).toBe("Nothing hidden, all I am")
        // o que ficou com menos linhas segue linha a linha (vaga vazia), e grava assim (nao vira bloco)
        expect(r.cartoes[0].bloco).toBe(false)
        expect(r.cartoes[0].trad).toEqual(["Here I am with open hands", ""])
        expect(paraGravar(r.cartoes[0])).toMatchObject({ linhas: ["Here I am with open hands", ""] })
        const v = moverLinha(r.cartoes, 1, 0, -1)
        expect(v.cartoes[0].trad).toEqual(base()[0].trad)
        // no meio troca com a vizinha
        const t = moverLinha(base(), 0, 0, 1)
        expect(t.cartoes[0].trad).toEqual(["Nothing hidden, all I am", "Here I am with open hands"])
    })
    it("aplicar secao e tentar linha a linha", () => {
        let cs = aplicarSecao(base(), 3, ["x", "y", "z"])
        expect(cs[3].bloco).toBe(true)
        cs = linhaALinha(cs, 2)
        expect(cs[2].trad).toEqual(["All to you I surrender, every part of me,", "Here I lay it down, Lord, at your feet"])
        expect(cs[2].bloco).toBe(false)
        expect(cs[3].trad[0]).toBe("Take my life and let it be")
    })
    it("linhas usadas riscadas", () => {
        const s = secoesDoOriginal(ORIGINAL)
        const u = linhasUsadas(s, base())
        expect(u.has("0:0")).toBe(true)
        expect(u.has("4:0")).toBe(false)
        const curta = secoesDoOriginal("[Verse]\nHoly\nHoly is the Lord\nWe sing")
        const com = (t: string) => [...linhasUsadas(curta, [{ ...base()[0], trad: [t] }])]
        expect(com("Holy is the Lord")).toEqual(["0:1"])
        expect(com("holy, is the Lord! We sing").sort()).toEqual(["0:1", "0:2"])
        expect(com("Holy")).toEqual(["0:0"])
    })
})

describe("maquina: so linhas vazias, marcadas", () => {
    it("preenche so o vazio; resposta vazia nao muda nada; bloco nao recebe", () => {
        const cs = alinhar(cartoesDoShow(show(), "en"), secoesDoOriginal("[Verse]\na\n\nb\nc\nd")).cartoes
        cs[0].trad = ["a", ""]
        cs[0].bloco = false
        const vazias = vaziasParaMaquina(cs)
        expect(vazias[0]).toEqual({ i: 0, j: 1, pt: "NADA ESCONDO, TUDO É TEU" })
        const r = porMaquina(cs, [
            { i: 0, j: 1, texto: "I hide nothing" },
            { i: 0, j: 0, texto: "nao pode sobrescrever" },
            { i: 2, j: 0, texto: "" }
        ])
        expect(r[0].trad).toEqual(["a", "I hide nothing"])
        expect(r[0].maquina).toEqual([false, true])
        expect(r[2].trad[0]).toBe("")
        expect(selosDoCartao(r[0]).map((s) => s.tipo)).toContain("maquina")
        // escrever por cima tira a marca
        expect(escreverLinha(r, 0, 1, "I hide nothing at all")[0].maquina).toEqual([false, false])
    })
})

describe("gravar", () => {
    it("linhas por linha PT (vazias da letra viram vazias), base, maquina so quando ha", () => {
        const c: Cartao = { id: "x", pai: "x", rotulo: null, parte: "", cor: null, pt: ["A", "", "B"], trad: ["a", "b"], maquina: [false, true], bloco: false, base: null }
        expect(paraGravar(c)).toEqual({ linhas: ["a", "", "b"], base: ["A", "", "B"], origem: "maquina", revisado: false, maquina: [false, false, true] })
        expect(paraGravar({ ...c, maquina: [false, false] })).toEqual({ linhas: ["a", "", "b"], base: ["A", "", "B"], origem: "original", revisado: true })
        expect(paraGravar({ ...c, trad: ["a", "b", "c"], maquina: [false, false, false], bloco: true })).toMatchObject({ bloco: ["a", "b", "c"] })
        expect(paraGravar({ ...c, trad: ["", ""] })).toBeNull()
    })
    it("os cartoes relidos do que foi gravado batem (ida e volta)", () => {
        const s: any = show()
        const cs = alinhar(cartoesDoShow(s, "en"), secoesDoOriginal(ORIGINAL)).cartoes
        for (const c of cs) {
            const d = paraGravar(c)
            if (d) s.slides[c.id].aliancaLinguas = { en: d }
        }
        const relidos = cartoesDoShow(s, "en")
        expect(relidos.map((c) => [c.trad, c.bloco])).toEqual(cs.map((c) => [c.trad, c.bloco]))
        // PT editado depois: selo "PT mudou"
        s.slides.v1.items[0].lines[0].text[0].value = "AQUI ESTOU, SENHOR"
        const r2 = cartoesDoShow(s, "en")
        expect(selosDoCartao(r2[0]).map((x) => x.tipo)).toContain("mudou")
        expect(rodape(r2, "en")).toBe("4 de 4 slides com EN · 1 bloco · 1 PT mudou · nada passa da caixa")
    })
})

describe("gravar (revisao B1 e 7)", () => {
    it("showComLingua sobe timestamps.modified e nao muda o original", () => {
        const s0: any = show()
        s0.timestamps = { created: 1, modified: null }
        const cs = cartoesDoShow(s0, "en")
        cs[0].trad = ["a", "b"]
        const novo = showComLingua(s0, "en", [cs[0]], { titulo: "T" }, 12345)
        expect(novo.timestamps).toEqual({ created: 1, modified: 12345 })
        expect(novo.slides.v1.aliancaLinguas.en.linhas).toEqual(["a", "b"])
        expect(novo.meta.aliancaLinguas.en.titulo).toBe("T")
        expect(s0.timestamps.modified).toBeNull()
        expect(s0.slides.v1.aliancaLinguas).toBeUndefined()
    })
    it("showSemLingua sobe modified; sem nada a tirar devolve null", () => {
        const s0: any = show()
        expect(showSemLingua(s0, "en", 5)).toBeNull()
        s0.slides.c.aliancaLinguas = { en: { linhas: ["x", "y"] }, es: { linhas: ["z", "w"] } }
        const novo = showSemLingua(s0, "en", 5)
        expect(novo.timestamps.modified).toBe(5)
        expect(novo.slides.c.aliancaLinguas).toEqual({ es: { linhas: ["z", "w"] } })
    })
    it("cartoesMudados: so os mexidos; cartao intocado guarda a base antiga (rev) porque nao e regravado", () => {
        const s0: any = show()
        s0.slides.c.aliancaLinguas = { en: { linhas: ["I surrender", "All to you"], base: ["EU ME RENDO", "TUDO ENTREGO"] } }
        const antes = cartoesDoShow(s0, "en")
        const depois = escreverLinha(antes, 0, 0, "Here I am")
        const mexidos = cartoesMudados(antes, depois)
        expect(mexidos.map((c) => c.id)).toEqual(["v1"])
        const novo = showComLingua(s0, "en", mexidos, null, 1)
        expect(novo.slides.c.aliancaLinguas.en.base).toEqual(["EU ME RENDO", "TUDO ENTREGO"])
        expect(cartoesMudados(antes, antes)).toEqual([])
    })
})

