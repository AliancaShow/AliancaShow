import { describe, expect, it } from "vitest"
import { comIgnorados, ehPassageiro, novosNaPasta, paraGuardar, pastaDaCategoria, pastaLigada, trocaPelaCopia } from "./aliancaAcervoLogica"

const U = "C:\\Users\\igreja"
const A = U + "\\OneDrive\\ACERVO"
const SIRVO = U + "\\Documents\\AliancaShow\\Online\\Sirvo\\Avisos__a7b9a33a\\Avisos__9a7affed.png"
const DOWN = U + "\\Downloads\\lote\\foto.jpg"
const mediaFolders = {
    pictures: { path: U + "\\Pictures", default: true },
    fundos: { path: A + "\\01 FUNDOS" },
    eventos: { path: A + "\\04 EVENTOS\\" },
    dia: { path: U + "\\OneDrive\\MIDIAS DO DIA" },
    batismo: { path: U + "\\Downloads\\BATISMO" }
}
const pasta = (name: string, extra = {}) => ({ name, aliancaPasta: { fim: "repetir", camada: "fundo" }, ...extra })
const mediaTags: any = {
    ev: pasta("Eventos", { aliancaDeDisco: ["sumida", "eventos"] }),
    im: pasta("Imagens", { aliancaDeDisco: ["pictures"] }),
    ba: pasta("Batismo", { aliancaDeDisco: ["batismo"] }),
    me: pasta("Mensagem"),
    nova: pasta('Nova: pasta / "2".'),
    azul: { name: "Azul" }
}
const media = {
    [A + "\\09 MENSAGEM\\a.jpg"]: { tags: ["me", "alianca:bib"] },
    [A + "\\09 MENSAGEM\\b.jpg"]: { tags: ["me", "alianca:bib"] },
    [A + "\\04 EVENTOS\\c.jpg"]: { tags: ["me", "alianca:bib"] },
    [DOWN]: { tags: ["nova", "alianca:bib"] },
    [U + "\\Pictures\\p.png"]: { tags: ["im", "alianca:bib"] }
}
const e = { mediaTags, mediaFolders, media }

describe("leva 46: onde guardar", () => {
    it("lugar passageiro: a pasta do Sirvo e os Downloads, com qualquer barra", () => {
        for (const c of [SIRVO, SIRVO.replace(/\\/g, "/"), DOWN]) expect(ehPassageiro(c)).toBe(true)
        for (const c of [A + "\\Downloads\\x.png", A + "\\01 FUNDOS\\x.mp4", U + "\\Pictures\\p.png", "https://x/online/sirv/a.png"]) expect(ehPassageiro(c)).toBe(false)
    })
    it("categoria nascida de pasta: a propria pasta", () => {
        expect(pastaDaCategoria("ev", e)).toBe(A + "\\04 EVENTOS")
        expect(pastaLigada("me", mediaTags, mediaFolders)).toBeNull()
    })
    it("sem pasta: onde ja mora a maioria; senao, uma pasta com o nome dela na raiz do acervo", () => {
        expect(pastaDaCategoria("me", e)).toBe(A + "\\09 MENSAGEM")
        expect(pastaDaCategoria("nova", e)).toBe(A + "\\Nova pasta 2")
    })
    it("Imagens do Windows e Downloads nunca sao o acervo", () => {
        expect(pastaDaCategoria("im", e)).toBe(A + "\\Imagens")
        expect(pastaDaCategoria("ba", e)).toBe(A + "\\Batismo")
    })
    it("sem acervo reconhecivel: null", () => {
        expect(pastaDaCategoria("nova", { ...e, mediaFolders: { pictures: mediaFolders.pictures, dia: mediaFolders.dia } })).toBeNull()
    })
})

describe("leva 46: o que guardar e a troca", () => {
    it("so o que entrou em categoria e mora em lugar passageiro", () => {
        const midia = { [SIRVO]: { tags: ["ev", "alianca:bib"] }, [DOWN]: { tags: ["alianca:bib"] }, [A + "\\x.png"]: { tags: ["ev"] }, "C:/Users/a/Downloads/z.mp4": { tags: null } }
        expect(paraGuardar(midia, mediaTags)).toEqual([{ caminho: SIRVO, categoria: "ev" }])
        expect(paraGuardar(undefined, mediaTags)).toEqual([])
    })
    it("a copia herda etiquetas e ajustes; o original sai da biblioteca e continua tocando igual", () => {
        const r = trocaPelaCopia({ tags: ["azul", "ev", "alianca:bib"], fit: "cover" }, "ev", mediaTags)
        expect(r.copia).toEqual({ tags: ["azul", "ev", "alianca:bib"], fit: "cover" })
        expect(r.original).toEqual({ tags: ["azul"], aliancaFim: "repetir", videoType: "background" })
    })
    it("o ajuste proprio do original ganha do da categoria", () => {
        const r = trocaPelaCopia({ tags: ["ev"], aliancaFim: "parar", videoType: "foreground" }, "ev", mediaTags)
        expect(r.original).toMatchObject({ aliancaFim: "parar", videoType: "foreground" })
        expect(trocaPelaCopia({ tags: ["ev"], loop: false }, "ev", mediaTags).original.aliancaFim).toBeNull()
    })
})

describe("leva 46: arquivos novos na pasta", () => {
    it("fora o que ja esta na biblioteca (em qualquer categoria, com qualquer barra) e o dispensado", () => {
        const arquivos = [A + "/09 mensagem/A.jpg", A + "\\n1.png", A + "\\n2.png"]
        expect(novosNaPasta(arquivos, media, mediaTags)).toEqual([A + "\\n1.png", A + "\\n2.png"])
        expect(novosNaPasta(arquivos, media, mediaTags, comIgnorados(undefined, [A + "/N1.png"]))).toEqual([A + "\\n2.png"])
        expect(novosNaPasta(["C:/x.png"], { "C:\\x.png": { tags: ["ev"] } }, mediaTags)).toEqual([])
        expect(trocaPelaCopia({ tags: ["ev"] }, "ev", mediaTags).copia.tags).toEqual(["ev", "alianca:bib"])
        expect(comIgnorados(["a"], ["A", "b"])).toEqual(["a", "b"])
    })
})
