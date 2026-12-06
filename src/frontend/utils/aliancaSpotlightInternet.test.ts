import { describe, expect, it } from "vitest"
import { acaoDaTecla, listaComInternet, ofereceInternet } from "./aliancaSpotlightLogica"

// leva E (E6): Ctrl+K sem resultado oferece procurar a letra na internet
describe("spotlight: buscar na internet quando nada foi encontrado", () => {
    it("oferece com mais de uma letra, como a biblioteca", () => {
        expect(ofereceInternet("")).toBe(false)
        expect(ofereceInternet("  a ")).toBe(false)
        expect(ofereceInternet("oceanos")).toBe(true)
        expect(ofereceInternet("  te louvo  ")).toBe(true)
    })
    it("referencia biblica e nome de livro nao viram busca de letra", () => {
        expect(ofereceInternet("Rm 99:1")).toBe(false)
        expect(ofereceInternet("Romanos")).toBe(false)
        expect(ofereceInternet("1 Co 13")).toBe(false)
    })
    it("a linha so entra com a lista vazia e a busca terminada", () => {
        const linha = () => "web"
        expect(listaComInternet(["musica"], "oceanos", true, linha)).toEqual(["musica"])
        expect(listaComInternet([], "oceanos", false, linha)).toEqual([])
        expect(listaComInternet([], "oceanos", true, linha)).toEqual(["web"])
        expect(listaComInternet([], "a", true, linha)).toEqual([])
    })
    it("Enter e Ctrl+Enter na linha fazem a mesma coisa, em qualquer tela", () => {
        for (const tela of ["mostrar", "editar", "pagina"] as const) {
            expect(acaoDaTecla("web", tela, false)).toBe("buscar-web")
            expect(acaoDaTecla("web", tela, true)).toBe("buscar-web")
        }
    })
})
