import { describe, expect, it } from "vitest"
import { coberturaDoShow, entradaDoIndice, estadoDoSlide, irmaoDoModelo, musicasComLingua, precisaRefazer, problemaDoModelo, resumoDoRoteiro, seloDaCobertura, slidesDaMusica, vermelhoDaPilula, type Cobertura } from "./aliancaLinguaLogica"
import { separarModeloDaLingua } from "./aliancaLinguaSaida"
import { desejadoDaSaida, linguaNaSaida, Pendencias, planoDeEscrita, CAMPOS_DE_MODELO, type Visual } from "./aliancaVisualLogica"

const sl = (linhas: string[], linguas?: any, extra: any = {}) => ({ items: [{ type: "text", lines: linhas.map((l) => ({ text: [{ value: l }] })) }], ...(linguas ? { aliancaLinguas: linguas } : {}), ...extra })
const show = (slides: any, arranjo: string[], modified = 1) => ({ name: "M", slides, layouts: { l: { slides: arranjo.map((id) => ({ id })) } }, settings: { activeLayout: "l" }, timestamps: { modified } })

describe("estadoDoSlide", () => {
    it("ok / falta / sem / bloco", () => {
        expect(estadoDoSlide(sl(["A", "B"], { en: { linhas: ["a", "b"], base: ["A", "B"] } }), "en")).toMatchObject({ estado: "ok", faltam: 0, mudou: false })
        expect(estadoDoSlide(sl(["A", "B"], { en: { linhas: ["a", ""] } }), "en")).toMatchObject({ estado: "falta", faltam: 1 })
        expect(estadoDoSlide(sl(["A", "B"]), "en")).toMatchObject({ estado: "sem", faltam: 2 })
        expect(estadoDoSlide(sl(["A", "B"], { en: { bloco: ["x", "y", "z"] } }), "en")).toMatchObject({ estado: "bloco" })
        expect(estadoDoSlide(sl(["A", "B"], { es: { linhas: ["a", "b"] } }), "en").estado).toBe("sem")
    })
    it("PT editado com mesmo numero de linhas: mudou (rev), continua ok", () => {
        const e = estadoDoSlide(sl(["A NOVO", "B"], { en: { linhas: ["a", "b"], base: ["A", "B"] } }), "en")
        expect(e).toMatchObject({ estado: "ok", mudou: true })
        // caixa/espacos nao contam como mudanca
        expect(estadoDoSlide(sl(["a ", "B"], { en: { linhas: ["a", "b"], base: ["A", "B"] } }), "en").mudou).toBe(false)
    })
    it("PT com numero de linhas diferente: bloco + mudou (D8)", () => {
        expect(estadoDoSlide(sl(["A", "B", "C"], { en: { linhas: ["a", "b"], base: ["A", "B"] } }), "en")).toMatchObject({ estado: "bloco", mudou: true })
    })
    it("maquina", () => {
        expect(estadoDoSlide(sl(["A"], { en: { linhas: ["a"], maquina: [true] } }), "en").maquina).toBe(true)
        expect(estadoDoSlide(sl(["A"], { en: { linhas: ["a"], origem: "maquina" } }), "en").maquina).toBe(true)
        expect(estadoDoSlide(sl(["A"], { en: { linhas: ["a"], origem: "original" } }), "en").maquina).toBe(false)
    })
})

describe("cobertura e indice", () => {
    const s = show(
        {
            v: sl(["V1", "V2"], { en: { linhas: ["v1", "v2"] } }, { group: "Verso", globalGroup: "verse", children: ["v2"] }),
            v2: sl(["V3", "V4"], { en: { linhas: ["v3", ""] } }),
            c: sl(["C1", "C2"], { en: { linhas: ["c1", "c2"] } }, { group: "Refrão", globalGroup: "chorus" }),
            t: sl([""], undefined, { group: "Título" })
        },
        ["t", "v", "c", "v", "c", "c"]
    )
    it("refrao repetido conta uma vez; filhos entram; slide sem letra nao conta", () => {
        expect(slidesDaMusica(s).map((x) => x.id)).toEqual(["v", "v2", "c"])
        const c = coberturaDoShow(s, "en")
        expect(c).toMatchObject({ slides: 3, com: 3, faltam: 1, bloco: 0 })
        expect(coberturaDoShow(s, "es")).toMatchObject({ slides: 3, com: 0, faltam: 3 })
    })
    it("entrada do indice: so linguas com algo; refaz com modificado; naoCabe medido so vale sem mudanca", () => {
        const e = entradaDoIndice(s)
        expect(e.modificado).toBe(1)
        expect(e.en).toBeTruthy()
        expect(e.es).toBeUndefined()
        expect(precisaRefazer(e, 1)).toBe(false)
        expect(precisaRefazer(e, 2)).toBe(true)
        expect(precisaRefazer(undefined, 1)).toBe(true)
        const medida = { ...e, en: { ...e.en!, naoCabe: 2 } }
        expect(entradaDoIndice(s, medida).en!.naoCabe).toBe(2)
        expect(entradaDoIndice({ ...s, timestamps: { modified: 5 } }, medida).en!.naoCabe).toBe(0)
        expect(musicasComLingua({ a: e, b: { modificado: 1 }, c: e }, "en", (id) => id !== "c")).toBe(1)
    })
})

const cob = (x: Partial<Cobertura>): Cobertura => ({ slides: 9, com: 9, faltam: 0, bloco: 0, mudou: 0, maquina: 0, naoCabe: 0, ...x })

describe("selo do roteiro", () => {
    it("EN completo, parcial, sem, nao cabe; maq e rev como extras", () => {
        expect(seloDaCobertura(cob({}), "en")).toMatchObject({ texto: "EN", tipo: "tem" })
        expect(seloDaCobertura(cob({ faltam: 2 }), "en")).toMatchObject({ texto: "EN 7/9", tipo: "parcial" })
        expect(seloDaCobertura(null, "en")).toMatchObject({ texto: "EN", tipo: "sem" })
        expect(seloDaCobertura(cob({ naoCabe: 1 }), "en")).toMatchObject({ texto: "EN", tipo: "parcial" })
        expect(seloDaCobertura(cob({ maquina: 1, mudou: 1 }), "es").extras.map((x) => x.texto)).toEqual(["máq", "rev"])
    })
})

describe("vermelhoDaPilula (§5)", () => {
    const itens = [
        { id: "abertura", nome: "Abertura", ehMusica: false },
        { id: "passou", nome: "Já passou", ehMusica: true },
        { id: "noar", nome: "Rendido", ehMusica: true },
        { id: "sem", nome: "Grande é o Senhor", ehMusica: true },
        { id: "ok", nome: "Ele vem", ehMusica: true },
        { id: "rev", nome: "Vaso novo", ehMusica: true },
        { id: "biblia", nome: "Bíblia", ehMusica: false }
    ]
    const cobs: { [id: string]: Cobertura | null } = { passou: null, noar: cob({ faltam: 2 }), sem: null, ok: cob({}), rev: cob({ mudou: 3, maquina: 2 }), abertura: null, biblia: null }
    it("desligada: nada", () => {
        expect(vermelhoDaPilula({ codigo: null, itens, indiceNoAr: 2, cobertura: (id) => cobs[id] })).toEqual({ vermelho: false, linhas: [], problema: null })
    })
    it("so do item no ar em diante, so musica; rev/maq nao acendem; ● no que esta no ar", () => {
        const r = vermelhoDaPilula({ codigo: "en", itens, indiceNoAr: 2, cobertura: (id) => cobs[id] })
        expect(r.vermelho).toBe(true)
        expect(r.linhas).toEqual([
            { id: "noar", nome: "Rendido", motivo: "2 slides", noAr: true },
            { id: "sem", nome: "Grande é o Senhor", motivo: "sem EN", noAr: false }
        ])
    })
    it("musica que ja passou sem EN nao acende", () => {
        const r = vermelhoDaPilula({ codigo: "en", itens, indiceNoAr: 4, cobertura: (id) => cobs[id] })
        expect(r.vermelho).toBe(false)
    })
    it("nada no ar: o culto inteiro conta", () => {
        const r = vermelhoDaPilula({ codigo: "en", itens, indiceNoAr: null, cobertura: (id) => cobs[id] })
        expect(r.linhas.map((l) => l.id)).toEqual(["passou", "noar", "sem"])
    })
    it("modelo irmao faltando acende sozinho", () => {
        const r = vermelhoDaPilula({ codigo: "en", itens: [], indiceNoAr: null, cobertura: () => null, problemaDoModelo: "Telão: o modelo da 2ª língua não existe mais" })
        expect(r).toMatchObject({ vermelho: true, problema: "Telão: o modelo da 2ª língua não existe mais" })
    })
    it("resumo do roteiro", () => {
        expect(resumoDoRoteiro(itens, (id) => cobs[id], "en")).toBe("EN 2 de 5")
    })
})

describe("modelo irmao", () => {
    const base = {
        name: "Aliança Letras",
        settings: { firstSlideTemplate: "capa" },
        items: [{ type: "text", style: "left:100px;top:132px;width:1720px;height:343px;", lines: [{ align: "text-align: center;", text: [{ value: "", style: "font-family: 'Archivo Condensed';font-size: 84px;text-shadow: 0 0 18px #000;" }] }] }]
    }
    it("irmaoDoModelo: caixa 580, PT 76, caixa 2 marcada, sem capa", () => {
        const i = irmaoDoModelo(base, "Aliança Letras + 2ª língua")
        expect(i.settings).toEqual({ aliancaLinguaIrmao: true })
        expect(i.items[0].style).toContain("height: 580px")
        expect(i.items[0].lines[0].text[0].style).toContain("font-size: 76px")
        const sep = separarModeloDaLingua(i.items)
        expect(sep.itens.length).toBe(1)
        expect(sep.estilo!.texto).toContain("font-size: 44px")
        expect(sep.estilo!.texto).toContain("text-shadow: 0 0 18px #000")
        expect(base.items[0].style).toContain("343px") // nao mexe no original
    })
    it("problemaDoModelo", () => {
        const irmao = irmaoDoModelo(base, "x")
        expect(problemaDoModelo("m", { m: base })).toBe("semIrmao")
        expect(problemaDoModelo("m", { m: { ...base, settings: { aliancaLingua: "i" } } })).toBe("irmaoSumiu")
        expect(problemaDoModelo("m", { m: { ...base, settings: { aliancaLingua: "i" } }, i: base })).toBe("semCaixa")
        expect(problemaDoModelo("m", { m: { ...base, settings: { aliancaLingua: "i" } }, i: irmao })).toBeNull()
        expect(problemaDoModelo("", {})).toBeNull()
    })
})

describe("desejadoDaSaida e a coluna 2ª língua (§4)", () => {
    const v: Visual = { id: "v", nome: "V", saidas: { tel: { musica: "m" }, led: { musica: "m", lingua: "nao" }, ndi: { musica: "m", lingua: "sim" } }, retorno: {} }
    const outs = { tel: { name: "Telão", style: "s1" }, led: { name: "LED", style: "s2" }, ndi: { name: "OBS", style: "s3", ndi: true }, ret: { name: "Retorno", stageOutput: "p" } }
    const est = () => ({ s1: { name: "a", template: "m" }, s2: { name: "b", template: "m" }, s3: { name: "c", template: "m" } })
    it("ligada: projetor sim; coluna nao; NDI nunca (mesmo marcada sim)", () => {
        expect(desejadoDaSaida(v, "tel", outs.tel, {}, "en").aliancaLingua).toBe("en")
        expect(desejadoDaSaida(v, "led", outs.led, {}, "en").aliancaLingua).toBeUndefined()
        expect(desejadoDaSaida(v, "ndi", outs.ndi, {}, "en").aliancaLingua).toBeUndefined()
        expect(linguaNaSaida(v, "ndi", outs.ndi)).toBe(false)
        expect(linguaNaSaida(null, "x", {})).toBe(true)
    })
    it("desligada nao escreve valor (so apaga); sem passar a lingua nao mexe no campo", () => {
        const d = desejadoDaSaida(v, "tel", outs.tel, {}, null)
        expect("aliancaLingua" in d && d.aliancaLingua === undefined).toBe(true)
        expect("aliancaLingua" in desejadoDaSaida(v, "tel", outs.tel, {})).toBe(false)
    })
    it("plano: ligar escreve so no projetor e espera o proximo slide (D15); retorno nunca", () => {
        const p = planoDeEscrita(v, outs, est(), { m: {} }, {}, "en")
        const daLingua = p.escritas.filter((e: any) => e.campo === "aliancaLingua")
        expect(daLingua).toEqual([{ tipo: "estilo", estilo: "s1", campo: "aliancaLingua", valor: "en", saidas: ["tel"], espera: true }])
        expect(CAMPOS_DE_MODELO).toContain("aliancaLingua")
        // desligar com o campo gravado: apaga; sem o campo: nada
        const com = est() as any
        com.s1.aliancaLingua = "en"
        expect(planoDeEscrita(v, outs, com, { m: {} }, {}, null).escritas.filter((e: any) => e.campo === "aliancaLingua")).toEqual([{ tipo: "estilo", estilo: "s1", campo: "aliancaLingua", valor: undefined, saidas: ["tel"], espera: true }])
        expect(planoDeEscrita(v, outs, est(), { m: {} }, {}, null).escritas.filter((e: any) => e.campo === "aliancaLingua")).toEqual([])
        // quem nao passa a lingua (divergencias, telas) nao ve o campo
        expect(planoDeEscrita(v, outs, com, { m: {} }, {}).escritas.filter((e: any) => e.campo === "aliancaLingua")).toEqual([])
    })
    it("D15: com slide no ar a escrita espera; trocar de slide libera", () => {
        const p = planoDeEscrita(v, outs, est(), { m: {} }, {}, "en")
        const pend = new Pendencias()
        const noAr = { ...outs, tel: { ...outs.tel, out: { slide: { id: "show", layout: "l", index: 1 } } } }
        const ja = pend.registrar(p.escritas, noAr)
        expect(ja.filter((e: any) => e.campo === "aliancaLingua")).toEqual([])
        expect(pend.aoMudar({ ...noAr, tel: { ...noAr.tel, out: { slide: { id: "show", layout: "l", index: 1, line: 2 } } } })).toEqual([])
        expect(pend.aoMudar({ ...noAr, tel: { ...noAr.tel, out: { slide: { id: "show", layout: "l", index: 2 } } } }).map((e: any) => e.campo)).toContain("aliancaLingua")
    })
})

describe("filtro da biblioteca", () => {
    it("Sem EN / Com EN: so musicas, pela lingua; sem filtro devolve igual", async () => {
        const { filtrarPorLingua } = await import("./aliancaLinguaLogica")
        const linhas = [{ id: "a" }, { id: "b" }, { id: "p" }]
        const musica = (id: string) => id !== "p"
        const tem = (id: string) => id === "a"
        expect(filtrarPorLingua(linhas, "", musica, tem)).toBe(linhas)
        expect(filtrarPorLingua(linhas, "com", musica, tem).map((l) => l.id)).toEqual(["a"])
        expect(filtrarPorLingua(linhas, "sem", musica, tem).map((l) => l.id)).toEqual(["b"])
    })
})
