// leva B: a fila de pedidos do processo principal (parte pura)
import { describe, expect, it } from "vitest"
import { CHAVES_LEVES, chavesLevesPresentes, juntarNaFila } from "./aliancaGravacaoLogica"

const leve = (dados: any) => ({ ...dados, customTriggers: { aliancaLeve: true } }) as any
const completo = (n: number) => ({ n, closeWhenFinished: false, customTriggers: {} }) as any

describe("juntarNaFila", () => {
    it("duas leves seguidas no fim viram uma; a de depois vence por chave", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ TEMPLATES: { a: 1 }, THEMES: { t: 1 } }))
        juntarNaFila(fila, leve({ TEMPLATES: { a: 2 } }))
        expect(fila).toHaveLength(1)
        expect(fila[0].TEMPLATES).toEqual({ a: 2 })
        expect(fila[0].THEMES).toEqual({ t: 1 })
        expect(fila[0].customTriggers.aliancaLeve).toBe(true)
    })
    it("leve + completo mantem a ordem; completo nunca some", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ TEMPLATES: {} }))
        juntarNaFila(fila, completo(1))
        juntarNaFila(fila, leve({ THEMES: {} }))
        juntarNaFila(fila, completo(2))
        expect(fila.map((f) => (f.customTriggers.aliancaLeve ? "leve" : "completo:" + f.n))).toEqual(["leve", "completo:1", "leve", "completo:2"])
    })
    it("completo seguido de completo: os dois ficam", () => {
        const fila: any[] = []
        juntarNaFila(fila, completo(1))
        juntarNaFila(fila, completo(2))
        expect(fila).toHaveLength(2)
    })
})

describe("juntarNaFila (salvar logo ampliado)", () => {
    it("duas leves com musicas: juntam por id (a de depois vence); renomear e apagar concatenados na ordem", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ showsCache: { a: { n: 1 }, b: { n: 1 } }, renamedShows: [{ id: "a", name: "B", oldName: "A" }], deletedShows: [{ id: "x", name: "X" }] }))
        juntarNaFila(fila, leve({ showsCache: { a: { n: 2 } }, renamedShows: [{ id: "c", name: "D", oldName: "C" }] }))
        expect(fila).toHaveLength(1)
        expect(fila[0].showsCache).toEqual({ a: { n: 2 }, b: { n: 1 } })
        expect(fila[0].renamedShows.map((r: any) => r.id)).toEqual(["a", "c"])
        expect(fila[0].deletedShows).toEqual([{ id: "x", name: "X" }])
    })
    it("B3: musica editada e depois apagada: a versao velha sai do cache juntado (o apagar nao e pulado)", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ showsCache: { a: { n: 1 }, b: { n: 1 } } }))
        juntarNaFila(fila, leve({ deletedShows: [{ id: "a", name: "A" }] }))
        expect(fila[0].showsCache).toEqual({ b: { n: 1 } })
        expect(fila[0].deletedShows).toEqual([{ id: "a", name: "A" }])
    })
    it("B3: apagada e depois de volta (Ctrl+Z): o apagar da 1a sai e a musica fica", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ deletedShows: [{ id: "a", name: "A" }] }))
        juntarNaFila(fila, leve({ showsCache: { a: { n: 2 } } }))
        expect(fila[0].showsCache).toEqual({ a: { n: 2 } })
        expect(fila[0].deletedShows).toEqual([])
    })
    it("leve sem musicas depois de leve com musicas: as musicas ficam", () => {
        const fila: any[] = []
        juntarNaFila(fila, leve({ showsCache: { a: { n: 1 } } }))
        juntarNaFila(fila, leve({ TEMPLATES: { t: 1 } }))
        expect(fila[0].showsCache).toEqual({ a: { n: 1 } })
        expect(fila[0].TEMPLATES).toEqual({ t: 1 })
    })
})

describe("CHAVES_LEVES", () => {
    it("SHOWS e MEDIA entram (salvar logo ampliado); HISTORY, CACHE e USAGE ficam fora", () => {
        expect(CHAVES_LEVES).toContain("MEDIA" as any)
        expect(CHAVES_LEVES).toContain("SHOWS" as any)
        expect(chavesLevesPresentes({ MEDIA: { m: 1 }, TEMPLATES: { a: 1 }, SHOWS: { s: 1 }, HISTORY: {}, CACHE: {}, USAGE: {} } as any)).toEqual(["TEMPLATES", "SHOWS", "MEDIA"])
    })
})
