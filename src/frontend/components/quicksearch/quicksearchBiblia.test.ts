import { describe, expect, it, vi } from "vitest"

// Leva J: getBibleResults (busca rapida) com a conta da pasta Biblia. A Biblia de mentira tem os nomes da NVI para os livros 18 e 43 e capitulos
// suficientes; o texto do versiculo e so um marcador.
const { biblia } = vi.hoisted(() => {
    const nomes: { [n: number]: string } = { 18: "Jó", 43: "João" }
    const books = Array.from({ length: 66 }, (_, i) => ({
        number: i + 1,
        name: nomes[i + 1] || `Livro ${i + 1}`,
        abbreviation: i + 1 === 18 ? "Jó" : i + 1 === 43 ? "Jo" : "",
        chapters: Array.from({ length: 21 }, (_, c) => ({ number: c + 1, verses: Array.from({ length: 36 }, (_, v) => ({ number: v + 1 })) }))
    }))
    return {
        biblia: {
            data: { books },
            getBook: async (n: number) => ({ name: nomes[n], getChapter: async (c: number) => ({ getVerse: (v: number) => ({ getHTML: () => `<b>${nomes[n]} ${c}:${v}</b>` }) }) }),
            textSearch: async () => [],
            bookSearch: () => {
                throw new Error("a busca rapida nao usa mais a bookSearch da json-bible")
            }
        }
    }
})
vi.mock("svelte/store", () => ({ get: (s: any) => s?.valor ?? {} }))
vi.mock("../../stores", () => ({ drawerTabsData: { valor: { scripture: { activeSubTab: "nvi" } } }, scriptures: { valor: { nvi: { api: true } } }, scripturesCache: { valor: {} }, textCache: { valor: {} } }))
vi.mock("../../IPC/main", () => ({ requestMain: () => null }))
vi.mock("../../utils/searchFast", () => ({ buildBibleIndex: () => null, fastBibleSearch: () => [] }))
vi.mock("../actions/apiHelper", () => ({ sortByClosestMatch: (l: any[]) => l }))
vi.mock("../drawer/bible/scripture", () => ({ loadJsonBible: async () => biblia }))
vi.mock("../helpers/media", () => ({ getExtension: () => "", getMediaType: () => "video" }))
vi.mock("./searchHighlight", () => ({ getTextSnippet: () => "" }))
vi.mock("../../converters/txt", () => ({ similarity: () => 0 }))
vi.mock("../helpers/array", () => ({ sortObjectNumbers: (x: any) => x }))

import { getBibleResults } from "./quicksearchData"

describe("getBibleResults: referência com a conta da pasta Bíblia", () => {
    it('"jo 3 16" abre Jó 3:16 (leva K, André 15/dez: "nomeSempre"), com João 3:16 logo depois', async () => {
        const r = (await getBibleResults("jo 3 16")).filter((x) => x.type === "bible")
        expect(r.map((x) => x.name)).toEqual(["Jó 3:16", "João 3:16"])
        expect(r[0].data).toEqual({ reference: { book: 18, chapter: 3, verses: [[16]] }, play: true })
        expect(r[0].description).toBe("Jó 3:16")
        expect(r[1].data).toEqual({ reference: { book: 43, chapter: 3, verses: [[16]] }, play: true })
    })
    it('capítulo que a Bíblia não tem: nenhum resultado de referência ("jo 33 16")', async () => {
        expect((await getBibleResults("jo 33 16")).filter((x) => x.type === "bible")).toEqual([])
    })
})
