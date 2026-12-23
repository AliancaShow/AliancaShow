import { describe, expect, it } from "vitest"
import { ajusteAceso, emPastaTemporaria, lerAjuste, trocasDeAjuste, alternarNaOrdem, alvoDoSoltar, avisoDosQueFicaram, comFotos, comFundo, fotosDaGaveta, pastasDaGaveta, quantosArquivos, separarArquivos, SEM_PASTA, TODAS, type Caixa } from "./aliancaFotosLogica"

// 2 colunas: 0 1 / 2 3 / 4
const grade: Caixa[] = [0, 1, 2, 3, 4].map((index) => {
    const [c, l] = [index % 2, Math.floor(index / 2)]
    return { index, left: c * 110, right: c * 110 + 100, top: l * 70, bottom: l * 70 + 60 }
})
const coluna: Caixa[] = [0, 1, 2].map((index) => ({ index, left: 0, right: 200, top: index * 120, bottom: index * 120 + 110 }))

describe("onde cai", () => {
    it("uma foto em cima do slide = fundo dele", () => {
        for (const x of [1, 50, 99]) expect(alvoDoSoltar(grade, x, 30, 1)).toMatchObject({ tipo: "fundo", index: 0 })
    })
    it("varias em cima do slide = entram antes ou depois, conforme a metade", () => {
        expect(alvoDoSoltar(grade, 120, 30, 3)).toMatchObject({ tipo: "entre", index: 1 })
        expect(alvoDoSoltar(grade, 200, 30, 3)).toMatchObject({ tipo: "entre", index: 2 })
    })
    it("no vao entre dois slides, uma ou varias entram ali; a linha fica no meio do vao", () => {
        const a = alvoDoSoltar(grade, 104, 30, 1)
        expect(a).toMatchObject({ tipo: "entre", index: 1 })
        expect(a.linha).toMatchObject({ left: 103.5, top: 0, height: 60 })
    })
    it("depois do ultimo e embaixo de tudo = no fim", () => {
        expect(alvoDoSoltar(grade, 200, 170, 2)).toMatchObject({ tipo: "entre", index: 5 })
        expect(alvoDoSoltar(grade, 10, 900, 2)).toMatchObject({ tipo: "entre", index: 5 })
    })
    it("uma coluna so: vale a altura, e a linha deita", () => {
        const a = alvoDoSoltar(coluna, 190, 125, 2)
        expect(a).toMatchObject({ tipo: "entre", index: 1 })
        expect(a.linha!.width).toBe(200)
        expect(alvoDoSoltar(coluna, 5, 225, 2)).toMatchObject({ index: 2 })
    })
    it("uma midia da biblioteca: a beirada continua sendo 'entre' e o meio, fundo", () => {
        expect(alvoDoSoltar(grade, 50, 30, 1, { bordaTambem: true })).toMatchObject({ tipo: "fundo", index: 0 })
        expect(alvoDoSoltar(grade, 95, 30, 1, { bordaTambem: true })).toMatchObject({ tipo: "entre", index: 1 })
    })
    it("musica sem slide", () => expect(alvoDoSoltar([], 1, 1, 2)).toEqual({ tipo: "entre", index: 0, linha: null }))
})

describe("arquivos", () => {
    const tipo = (n: string) => (/\.(jpg|mp4)$/.test(n) ? "foto" : /\.mp3$/.test(n) ? "audio" : "") as any
    it("separa sem mudar a ordem, seja qual for o primeiro", () => {
        const r = separarArquivos([{ name: "a.txt" }, { name: "c.jpg" }, { name: "x.mp3" }, { name: "b.mp4" }, { name: "a.jpg" }], tipo)
        expect(r.servem.map((f) => f.name)).toEqual(["c.jpg", "b.mp4", "a.jpg"])
        expect([r.audios.length, r.fora.length]).toEqual([1, 1])
    })
    it("o aviso diz quantos", () => {
        expect(avisoDosQueFicaram(0, 3)).toBe("")
        expect(avisoDosQueFicaram(2, 3)).toContain("2 arquivos")
        expect(avisoDosQueFicaram(1, 0)).toContain("não vira slide")
    })
    it("conta so arquivos no arrasto", () => expect(quantosArquivos([{ kind: "file" }, { kind: "string" }, { kind: "file" }])).toBe(2))
    it("a escolha guarda a ordem dos cliques", () => {
        expect(["a", "b", "c", "b", "b"].reduce(alternarNaOrdem, [] as string[])).toEqual(["a", "c", "b"])
    })
})

describe("a musica com as fotos", () => {
    const show = () => ({
        slides: { v: { group: "Verso", children: ["v2", "v3"] }, v2: { group: null }, v3: { group: null }, r: { group: "Refrao" } } as any,
        layouts: { L: { slides: [{ id: "v", children: { v2: { background: "m0" } } }, { id: "r" }, { id: "v" }] }, M: { slides: [{ id: "v" }] } } as any,
        media: { m0: { path: "ja.jpg" } } as any
    })
    const ids = () => {
        let n = 0
        return () => `n${++n}`
    }
    const fotos = [1, 2, 3].map((n) => ({ path: `${n}.jpg`, name: `${n}` }))
    const ordem = (s: any, l = "L") => s.layouts[l].slides.flatMap((x: any) => [x.id, ...(s.slides[x.id].children || [])])
    const caminhos = (s: any, lista: string[]) => lista.map((id) => s.media[s.layouts.L.slides.find((x: any) => x.id === id).background].path)

    it("entre dois grupos: soltos, na ordem, com o nome do arquivo; o original nao muda", () => {
        const s = show()
        const r = comFotos(s, "L", 3, fotos, ids())!
        expect(ordem(r.show)).toEqual(["v", "v2", "v3", ...r.ids, "r", "v", "v2", "v3"])
        expect(caminhos(r.show, r.ids)).toEqual(["1.jpg", "2.jpg", "3.jpg"])
        expect(r.show.slides[r.ids[0]].group).toBe("1")
        expect(s).toEqual(show())
    })
    it("no comeco e no fim", () => {
        expect(ordem(comFotos(show(), "L", 0, fotos, ids())!.show).slice(3, 4)).toEqual(["v"])
        const fim = comFotos(show(), "L", 99, fotos, ids())!
        expect(ordem(fim.show).slice(-3)).toEqual(fim.ids)
        expect(fim.primeiro).toBe(7)
    })
    it("no meio de um grupo: naquele ponto, com o fundo em toda repeticao do grupo", () => {
        const r = comFotos(show(), "L", 2, fotos, ids())!
        expect(ordem(r.show)).toEqual(["v", "v2", ...r.ids, "v3", "r", "v", "v2", ...r.ids, "v3"])
        expect(ordem(r.show, "M")).toEqual(["v", "v2", ...r.ids, "v3"])
        for (const l of [r.show.layouts.L.slides[0], r.show.layouts.L.slides[2], r.show.layouts.M.slides[0]]) expect(r.show.media[l.children[r.ids[1]].background].path).toBe("2.jpg")
        expect(r.show.layouts.L.slides[0].children.v2).toEqual({ background: "m0" })
    })
    it("usar neste slide: troca so o fundo daquele slide, pai ou filho", () => {
        const pai = comFundo(show(), "L", 3, fotos[0], ids())
        expect(pai.media[pai.layouts.L.slides[1].background].path).toBe("1.jpg")
        const filho = comFundo(show(), "L", 1, fotos[1], ids())
        expect(filho.media[filho.layouts.L.slides[0].children.v2.background].path).toBe("2.jpg")
        expect(filho.layouts.L.slides[2]).toEqual({ id: "v" })
        expect(comFundo(show(), "L", 99, fotos[0], ids())).toBeNull()
    })
    it("grupo travado: nada muda", () => {
        const s = show()
        s.slides.v.locked = true
        expect(comFotos(s, "L", 1, fotos, ids())).toBeNull()
        expect(comFotos(s, "L", 3, fotos, ids())).not.toBeNull()
    })
    it("foto que a musica ja tem nao repete na lista de midias; musica vazia aceita", () => {
        const r = comFotos({ slides: {}, layouts: { L: { slides: [] } }, media: { m0: { path: "ja.jpg" } } }, "L", 0, [{ path: "ja.jpg", name: "ja" }], ids())!
        expect(Object.keys(r.show.media)).toEqual(["m0"])
        expect(r.show.layouts.L.slides[0].background).toBe("m0")
    })
})

describe("gaveta", () => {
    const f = (nome: string, pasta: string, nomeDaPasta = pasta) => ({ path: pasta + "/" + nome, nome, pasta, nomeDaPasta })
    const fotos = [f("IMG 10", "ev", "Eventos"), f("IMG 2", "ev", "Eventos"), f("Cruz", "im", "Imagens"), f("Evento antigo", SEM_PASTA, "")]
    it("pastas com a conta, ate as vazias; 'Sem pasta' so se houver", () => {
        const p = pastasDaGaveta(fotos, [
            { id: "ev", nome: "Eventos" },
            { id: "im", nome: "Imagens" },
            { id: "vz", nome: "Vazia" }
        ])
        expect(p.map((x) => x.total)).toEqual([4, 2, 1, 0, 1])
        expect(pastasDaGaveta(fotos.slice(0, 1), []).map((x) => x.id)).toEqual([TODAS])
    })
    it("a pasta aberta, com numero em ordem de gente", () => expect(fotosDaGaveta(fotos, "ev", "").map((x) => x.nome)).toEqual(["IMG 2", "IMG 10"]))
    it("a busca vale em todas as pastas, sem acento, com o nome do arquivo primeiro", () => {
        expect(fotosDaGaveta(fotos, "im", "évento").map((x) => x.nome)).toEqual(["Evento antigo", "IMG 2", "IMG 10"])
    })
})

it("arquivo da pasta temporaria (arrastado de um site) nao serve como caminho; o da pasta de fotos serve", () => {
    expect(emPastaTemporaria("C:\\Users\\x\\AppData\\Local\\Temp\\a.png")).toBe(true)
    expect(emPastaTemporaria("C:\\Fotos\\Templo\\a.png")).toBe(false)
})

describe("foto inteira ou preencher", () => {
    const m = { a: { fit: "cover" }, b: {}, c: { fit: "blur" } }
    it("guarda o antes e o depois so do que muda", () => {
        expect(trocasDeAjuste(m, ["a", "b", "b", "c", "nova"], "cover", new Set())).toEqual({ antes: { b: "", c: "blur", nova: "" }, depois: { b: "cover", c: "cover", nova: "cover" } })
        expect(trocasDeAjuste(m, ["a"], "cover", new Set())).toBeNull()
    })
    it("nao toca no fundo de tela ou de modelo (a saida le a midia ao vivo)", () => expect(trocasDeAjuste(m, ["b"], "cover", new Set(["b"]))).toBeNull())
    it("sem escolha, acende o que vale hoje; misturado ou desfocado, nenhum", () => {
        expect(ajusteAceso("", ["contain", "contain"])).toBe("contain")
        expect(ajusteAceso("", ["contain", "cover"])).toBe("")
        expect(ajusteAceso("", ["blur"])).toBe("")
        expect(ajusteAceso("cover", ["contain"])).toBe("cover")
        expect(lerAjuste("xx")).toBe("")
    })
})
