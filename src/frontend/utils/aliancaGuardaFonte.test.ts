import { describe, expect, it } from "vitest"
import { linhaDe, linhasDoTrecho, returnsDoNivel, semComentarios, soCodigo } from "./aliancaGuardaFonte"

// leva K (revisão): o lexer leve das guardas. Se ele errar, as guardas erram calado; por isso os casos que enganavam a leitura por linha
describe("aliancaGuardaFonte: comentário, texto e regex separados do código", () => {
    it("comentário de linha e de bloco somem; o comprimento e as quebras ficam", () => {
        const f = 'a = 1 // key: "shows"\n/* .shows.push(x)\n */ b = 2'
        const t = semComentarios(f)
        expect(t.length).toBe(f.length)
        expect(t.split("\n").length).toBe(f.split("\n").length)
        expect(t).not.toMatch(/shows/)
        expect(t).toMatch(/b = 2/)
    })
    it('"//" dentro de texto e de regex não é comentário', () => {
        const f = 'const u = "http://x"; const r = /a\\/\\/b/; c.shows.push(1)'
        expect(semComentarios(f)).toMatch(/c\.shows\.push\(1\)/)
        expect(semComentarios(f)).toMatch(/http:\/\/x/)
    })
    it("soCodigo apaga o conteúdo de textos, crases e regex, mas não o código dentro de ${}", () => {
        const f = "x = 'return'; y = `a ${ b.shows.push(1) } return`; z = /return/; return w"
        const t = soCodigo(f)
        expect(t.match(/return/g)).toHaveLength(1)
        expect(t).toMatch(/b\.shows\.push\(1\)/)
    })
    it("regex depois de return e divisão depois de nome", () => {
        expect(soCodigo("return /'/.test(a); b = 'x'")).not.toMatch(/x/)
        expect(soCodigo("a = b / c; d = 'shows'")).toMatch(/b \/ c/)
    })
    it("linhaDe e linhasDoTrecho", () => {
        const f = "a\nbb\nccc\n"
        expect(linhaDe(f, f.indexOf("bb"))).toBe(2)
        expect(linhasDoTrecho(f, f.indexOf("bb") + 1, f.indexOf("ccc") + 1)).toBe("bb\nccc\n")
    })
    it("returnsDoNivel: só o return da própria função (não o do callback, da arrow, do function nem do método)", () => {
        const corpo = soCodigo(`
            const r = 1
            projects.update((p) => { return p })
            const f = function () { return 1 }
            const o = { m() { return 2 } }
            if (r) { x() } else { y() }
            try { z() } finally { w() }
        `)
        expect(returnsDoNivel(corpo)).toEqual([])
        expect(returnsDoNivel(soCodigo("if (a) { return }\n gancho()"))).toHaveLength(1)
        expect(returnsDoNivel(soCodigo("if (a) return\n gancho()"))).toHaveLength(1)
        expect(returnsDoNivel(soCodigo("for (const x of l) { if (x) { return } }"))).toHaveLength(1)
        expect(returnsDoNivel(soCodigo("const s = 'return'; // return\n gancho()"))).toEqual([])
    })
})
