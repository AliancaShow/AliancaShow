import { describe, expect, it } from "vitest"
import { anotar, lerLista, noVisivelNoCentro, RASTROS_GUARDADOS, vistaAoEntrar, type RastroEditar } from "./aliancaEditarRastro"

const r = (n: number): RastroEditar => ({ em: n, tipo: "abriu-em-texto", show: "s" + n, modo: "text_edit" })
const caixa = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height })

describe("G6: o Editar sempre abre na vista Slide", () => {
    it("Texto grudado da visita anterior volta a Slide e avisa que grudou", () => {
        expect(vistaAoEntrar("text_edit")).toEqual({ modo: "default", grudou: true })
        expect(vistaAoEntrar("chords")).toEqual({ modo: "default", grudou: true })
    })
    it("já em Slide: nada grudou", () => {
        expect(vistaAoEntrar("default")).toEqual({ modo: "default", grudou: false })
        expect(vistaAoEntrar(undefined)).toEqual({ modo: "default", grudou: false })
    })
})

describe("G6: rastro (os últimos 20)", () => {
    it("acrescenta no fim e corta os mais antigos", () => {
        let l: RastroEditar[] = []
        for (let i = 0; i < 25; i++) l = anotar(l, r(i))
        expect(l.length).toBe(RASTROS_GUARDADOS)
        expect(l[0].em).toBe(5)
        expect(l[19].em).toBe(24)
    })
    it("texto ilegível ou estranho vira lista vazia", () => {
        expect(lerLista("{")).toEqual([])
        expect(lerLista('{"a":1}')).toEqual([])
        expect(lerLista(null)).toEqual([])
        expect(lerLista(JSON.stringify([r(1), 3, null]))).toEqual([r(1)])
    })
})

describe("G6: o detector só acende a faixa se o nó estiver à vista no centro", () => {
    const centro = caixa(300, 60, 1200, 600)
    it("nó dentro do centro: visível", () => expect(noVisivelNoCentro(caixa(400, 100, 300, 200), centro)).toBe(true))
    it("nó sem tamanho (display:none): não", () => expect(noVisivelNoCentro(caixa(0, 0, 0, 0), centro)).toBe(false))
    it("nó fora do centro (ex.: injetado no canto): não", () => expect(noVisivelNoCentro(caixa(0, 900, 100, 100), centro)).toBe(false))
    it("sem centro: não", () => expect(noVisivelNoCentro(caixa(400, 100, 300, 200), null)).toBe(false))
})
