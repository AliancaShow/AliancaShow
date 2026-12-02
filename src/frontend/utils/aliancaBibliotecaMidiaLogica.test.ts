import { describe, expect, it } from "vitest"
import { BIB, caminhosDaRaiz, categoriaDe, destinoDaPasta, idDaCategoria, idLivreDaCategoria, NOME_BACKGROUNDS, pastaJaMigrada, pastasPendentes, planejarPasta, registrarApagada, resumoDaLixeira, tagsAoImportar, tagsAoTirar, usosDaMidia } from "./aliancaBibliotecaMidiaLogica"

const PASTA = { name: "Aberturas", color: "", aliancaPasta: { fim: "parar", camada: "frente" } }

describe("biblioteca de mídia (cabine-5)", () => {
    it("raiz = na biblioteca e sem categoria", () => {
        const tags = { p1: PASTA, comum: { name: "x" } }
        const media = { a: { tags: [BIB] }, b: { tags: [BIB, "p1"] }, c: { tags: ["comum"] }, d: { tags: [BIB, "comum"] } }
        expect(caminhosDaRaiz(media, tags).sort()).toEqual(["a", "d"])
        expect(categoriaDe(["comum", "p1"], tags)).toBe("p1")
    })

    it("importar: entra a BIB e a categoria pedida, a categoria velha sai, as comuns ficam", () => {
        const tags = { p1: PASTA, p2: PASTA, comum: { name: "x" } }
        expect(tagsAoImportar(["comum", "p1"], tags, "p2")).toEqual(["comum", "p2", BIB])
        expect(tagsAoImportar(undefined, tags, null)).toEqual([BIB])
    })

    it("tirar: sai a BIB e a categoria, ficam as comuns", () => {
        expect(tagsAoTirar([BIB, "p1", "comum"], { p1: PASTA, comum: { name: "x" } })).toEqual(["comum"])
    })

    it("destino das pastas do disco (decisão do André, 19/nov)", () => {
        expect(destinoDaPasta({ id: "1", name: "Fundos" })).toEqual({ nome: NOME_BACKGROUNDS, comportamento: { fim: "repetir", camada: "fundo" } })
        expect(destinoDaPasta({ id: "2", name: "Fundos OneDrive" }).nome).toBe(NOME_BACKGROUNDS)
        expect(destinoDaPasta({ id: "3", name: "Institucional e logos", mediaType: "background" })).toEqual({ nome: "Institucional e logos", comportamento: { fim: "repetir", camada: "fundo" } })
        expect(destinoDaPasta({ id: "4", name: "Aberturas e contadores" })).toEqual({ nome: "Aberturas e contadores", comportamento: { fim: "parar", camada: "frente" } })
        expect(destinoDaPasta({ id: "5", name: "category.pictures", mediaType: "background" }).nome).toBe("Imagens")
    })

    it("plano: duas pastas de fundos caem na MESMA categoria Backgrounds; só vídeo/imagem entra", () => {
        let n = 0
        const novo = () => "c" + ++n
        const estado = { media: {}, mediaTags: {} }
        let plano = planejarPasta({ id: "f1", name: "Fundos" }, ["C:/a/1.mp4", "C:/a/sub/2.jpg", "C:/a/3.mp3"], estado, novo)
        plano = planejarPasta({ id: "f2", name: "Fundos OneDrive" }, ["C:/b/4.mov"], estado, novo, plano)
        expect(Object.keys(plano.mediaTags)).toEqual(["c1"])
        expect(plano.mediaTags.c1.aliancaDeDisco).toEqual(["f1", "f2"])
        expect(Object.keys(plano.midia).sort()).toEqual(["C:/a/1.mp4", "C:/a/sub/2.jpg", "C:/b/4.mov"])
        expect(plano.midia["C:/b/4.mov"]).toEqual(["c1", BIB])
        expect(pastaJaMigrada(plano.mediaTags, "f2")).toBe(true)
    })

    it("id fixo da categoria pelo nome (a Prova do Culto compara)", () => {
        expect(idDaCategoria("Backgrounds")).toBe("cat_backgrounds")
        expect(idDaCategoria("Aberturas e contadores")).toBe("cat_aberturas_e_contadores")
        expect(idDaCategoria("Do ProPresenter (triar)")).toBe("cat_do_propresenter_triar")
        expect(idDaCategoria("Vídeos")).toBe("cat_videos")
    })

    it("plano: mídia que já tem categoria não muda de categoria; pasta vazia não cria categoria", () => {
        const estado = { media: { "C:/x.mp4": { tags: ["p1"] } }, mediaTags: { p1: PASTA } }
        const plano = planejarPasta({ id: "f1", name: "Eventos" }, ["C:/x.mp4", "C:/y.mp4"], estado, () => "novo")
        expect(plano.midia["C:/x.mp4"]).toEqual(["p1", BIB])
        expect(plano.midia["C:/y.mp4"]).toEqual(["novo", BIB])
        // ja na biblioteca (importada na raiz antes da migracao): fica onde o André pos
        const ja = planejarPasta({ id: "f3", name: "Eventos" }, ["C:/z.mp4"], { media: { "C:/z.mp4": { tags: [BIB] } }, mediaTags: {} }, () => "novo")
        expect(ja.midia).toEqual({})
        // o mesmo arquivo com "/" no media e "\" vindo do disco: usa a chave que ja existe (nao duplica)
        const barra = planejarPasta({ id: "f2", name: "Eventos" }, ["C:\\x.mp4"], estado, () => "novo")
        expect(Object.keys(barra.midia)).toEqual(["C:/x.mp4"])
        const vazio = planejarPasta({ id: "v", name: "category.videos" }, [], { media: {}, mediaTags: {} }, () => "z")
        expect(vazio.mediaTags).toEqual({})
    })
})

describe("leva 33: categoria apagada que veio do disco nao renasce", () => {
    const PASTAS = { f1: { name: "Vídeos", path: "C:/v" }, f2: { name: "Fundos", path: "C:/f" } }
    it("pastaJaMigrada: marca so na etiqueta; so no registro; nenhuma", () => {
        expect(pastaJaMigrada({ c: { ...PASTA, aliancaDeDisco: ["f1"] } }, "f1")).toBe(true)
        expect(pastaJaMigrada({}, "f1", { cat_x: ["f1"] })).toBe(true)
        expect(pastaJaMigrada({ c: PASTA }, "f1", { cat_x: ["f2"] })).toBe(false)
    })
    it("o bug: apagar a categoria (a etiqueta sai, como no aplicarEstado) deixava a pasta do disco pendente; com o registro, nao", () => {
        const tags: any = { cat_x: { ...PASTA, aliancaDeDisco: ["f1"] } }
        const apagadas = registrarApagada({}, "cat_x", tags.cat_x.aliancaDeDisco)
        delete tags.cat_x
        expect(pastasPendentes(PASTAS, tags, {}).map((p) => p.id)).toContain("f1")
        expect(pastasPendentes(PASTAS, tags, apagadas).map((p) => p.id)).toEqual(["f2"])
    })
    it("renomear mantem a marca (a etiqueta leva aliancaDeDisco junto)", () => {
        const tags = { cat_x: { ...PASTA, name: "Outro nome", aliancaDeDisco: ["f1"] } }
        expect(pastasPendentes(PASTAS, tags, {}).map((p) => p.id)).toEqual(["f2"])
    })
    it("rollback da migracao + apagar (I9): o rollback tira f1 de uma etiqueta que nao existe mais; f1 continua nao pendente", () => {
        const tags: any = {}
        const apagadas = registrarApagada({}, "cat_x", ["f1"])
        for (const id of ["cat_x"]) if (tags[id]) tags[id].aliancaDeDisco = tags[id].aliancaDeDisco.filter((x: string) => x !== "f1")
        expect(pastasPendentes(PASTAS, tags, apagadas).map((p) => p.id)).toEqual(["f2"])
    })
    it("registrarApagada junta sem duplicar e devolve objeto novo", () => {
        const a = { cat_x: ["f1"] }
        const b = registrarApagada(a, "cat_x", ["f1", "f2"])
        expect(b).toEqual({ cat_x: ["f1", "f2"] })
        expect(b).not.toBe(a)
        expect(a).toEqual({ cat_x: ["f1"] })
    })
    it("idLivreDaCategoria: id fixo apagado (ou existente) da o uid; livre, o fixo", () => {
        expect(idLivreDaCategoria("Backgrounds", {}, { cat_backgrounds: ["f1"] }, () => "uid1")).toBe("uid1")
        expect(idLivreDaCategoria("Backgrounds", { cat_backgrounds: PASTA }, {}, () => "uid2")).toBe("uid2")
        expect(idLivreDaCategoria("Backgrounds", {}, {}, () => "uid3")).toBe("cat_backgrounds")
    })
    it("destino por nome (M1, decisao de 19/nov): categoria renomeada para Vídeos recebe a pasta do disco Vídeos", () => {
        const estado = { media: {}, mediaTags: { cat_antiga: { ...PASTA, name: "Vídeos", aliancaDeDisco: ["outra"] } } }
        const plano = planejarPasta({ id: "f1", name: "Vídeos" }, ["C:/v/1.mp4"], estado, () => "novo")
        expect(plano.midia["C:/v/1.mp4"]).toEqual(["cat_antiga", BIB])
        expect(plano.mediaTags.cat_antiga.aliancaDeDisco).toEqual(["outra", "f1"])
    })
    it("pasta vazia continua sem marca (relê na proxima vez)", () => {
        const plano = planejarPasta({ id: "fv", name: "Vazia" }, [], { media: {}, mediaTags: {} }, () => "z")
        expect(pastaJaMigrada(plano.mediaTags, "fv")).toBe(false)
    })
})

describe("leva 33: Apagar do computador (usos e resumo)", () => {
    it("usosDaMidia: roteiro, show carregado, barra e maiusculas diferentes", () => {
        const roteiro = [{ id: "C:\\Midia\\A.mp4" }, { id: "show1" }]
        const showsCache = { s: { media: { m1: { path: "c:/midia/b.JPG" } } }, t: {} }
        expect(usosDaMidia(["C:/midia/a.mp4", "C:/Midia/B.jpg", "C:/midia/c.png"], { roteiro, showsCache })).toBe(2)
        expect(usosDaMidia(["C:/x.mp4"], { roteiro: [], showsCache: {} })).toBe(0)
    })
    const falha = (c: string) => ({ caminho: c, mensagem: "A Lixeira não aceitou o arquivo (rede/OneDrive?): " + c })
    it("resumoDaLixeira: todos, parte, nenhum, cancelado, com noAr", () => {
        expect(resumoDaLixeira({ apagados: ["a", "b"], falhas: [], cancelado: false }, 0)).toEqual({ toast: "2 arquivos foram para a Lixeira do Windows · Ctrl+Z devolve à biblioteca (o arquivo fica na Lixeira)", falha: null })
        expect(resumoDaLixeira({ apagados: ["a"], falhas: [], cancelado: false }, 0).toast).toMatch(/^1 arquivo foi para a Lixeira/)
        const parte = resumoDaLixeira({ apagados: ["a", "b"], falhas: [falha("c")], cancelado: false }, 0)
        expect(parte.toast).toBe("2 foram para a Lixeira; 1 não foi (veja a faixa de falha)")
        expect(parte.falha).toContain("c")
        const nenhum = resumoDaLixeira({ apagados: [], falhas: [falha("a"), falha("b")], cancelado: false }, 0)
        expect(nenhum.toast).toMatch(/^Nada foi para a Lixeira: 2 arquivos não foram/)
        expect(resumoDaLixeira({ apagados: [], falhas: [], cancelado: true }, 3)).toEqual({ toast: null, falha: null })
        expect(resumoDaLixeira({ apagados: ["a"], falhas: [], cancelado: false }, 2).toast).toMatch(/ · 2 estão no ar e não foram apagados$/)
        const muitas = resumoDaLixeira({ apagados: [], falhas: ["1", "2", "3", "4", "5", "6", "7"].map(falha), cancelado: false }, 0)
        expect(muitas.falha).toContain("… e mais 2")
        expect(muitas.falha).not.toContain(": 6")
    })
})

describe("leva 33 (revisao M1/M3): no ar e chaves do mesmo arquivo, normalizados", () => {
    it("noArNormalizado: fundo com outra barra/maiusculas conta; saida desligada nao", async () => {
        const { noArNormalizado, normalizar } = await import("./aliancaBibliotecaMidiaLogica")
        const s = noArNormalizado([{ enabled: true, out: { background: { path: "C:\\Midia\\A.mp4" }, overlays: ["ov1"] } }, { enabled: false, out: { background: { path: "C:/b.mp4" } } }])
        expect(s.has(normalizar("c:/midia/a.mp4"))).toBe(true)
        expect(s.has("ov1")).toBe(true)
        expect(s.has(normalizar("C:/b.mp4"))).toBe(false)
    })
    it("chavesDoMesmoArquivo: as duas chaves do mesmo arquivo saem juntas", async () => {
        const { chavesDoMesmoArquivo } = await import("./aliancaBibliotecaMidiaLogica")
        const media = { "C:\\a\\X.mp4": {}, "c:/a/x.mp4": {}, "C:/a/y.mp4": {} }
        expect(chavesDoMesmoArquivo(media, ["C:\\a\\X.mp4"]).sort()).toEqual(["C:\\a\\X.mp4", "c:/a/x.mp4"].sort())
    })
})
