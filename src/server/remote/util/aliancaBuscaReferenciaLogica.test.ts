import { describe, expect, it } from "vitest"
import { chavesDaBiblia, livroDaBuscaCombinada, resultadosDaBusca } from "./aliancaBuscaReferenciaLogica"

// so os nomes e o numero de capitulos/versiculos que importam aqui (sem texto biblico)
const NOMES =
    "Gênesis,Êxodo,Levítico,Números,Deuteronômio,Josué,Juízes,Rute,1 Samuel,2 Samuel,1 Reis,2 Reis,1 Crônicas,2 Crônicas,Esdras,Neemias,Ester,Jó,Salmos,Provérbios,Eclesiastes,Cântico dos Cânticos,Isaías,Jeremias,Lamentações,Ezequiel,Daniel,Oseias,Joel,Amós,Obadias,Jonas,Miqueias,Naum,Habacuque,Sofonias,Ageu,Zacarias,Malaquias,Mateus,Marcos,Lucas,João,Atos,Romanos,1 Coríntios,2 Coríntios,Gálatas,Efésios,Filipenses,Colossenses,1 Tessalonicenses,2 Tessalonicenses,1 Timóteo,2 Timóteo,Tito,Filemon,Hebreus,Tiago,1 Pedro,2 Pedro,1 João,2 João,3 João,Judas,Apocalipse".split(
        ","
    )
const CAPITULOS: { [n: number]: number } = { 18: 42, 39: 4, 40: 28, 41: 16, 43: 21, 62: 5 }
const LIVROS = NOMES.map((name, i) => ({ number: i + 1, name, chapters: Array.from({ length: CAPITULOS[i + 1] || 10 }, (_, c) => ({ number: c + 1, verses: Array.from({ length: 40 }, (_, v) => ({ number: v + 1 })) })) }))
const chaves = chavesDaBiblia(LIVROS)
const res = (t: string) => resultadosDaBusca(t, chaves).map((r) => `${r.rotulo}|${r.capitulo}|${r.versiculos.join(",")}`)

describe("leva K (A5): a busca de referência do celular usa a conta do painel", () => {
    it('"jo 3 16": Jó 3:16 primeiro (nomeSempre), João 3:16 logo depois; nenhum escolhido sozinho', () => {
        expect(res("jo 3 16")).toEqual(["Jó 3:16|3|16", "João 3:16|3|16"])
    })
    it('"jo3:16" (sem espaço) também é referência; "1 jo 4 8" é 1 João', () => {
        expect(res("jo3:16")).toEqual(["Jó 3:16|3|16", "João 3:16|3|16"])
        expect(res("1 jo 4 8")).toEqual(["1 João 4:8|4|8"])
    })
    it('"ma 5": Mateus 5 e Marcos 5 (Malaquias tem 4 capítulos), cada um abre o capítulo', () => {
        expect(res("ma 5")).toEqual(["Mateus 5|5|", "Marcos 5|5|"])
    })
    it('"jo 3": uma linha por livro, capítulo sem versículo (o toque só abre)', () => {
        expect(res("jo 3")).toEqual(["Jó 3|3|", "João 3|3|"])
    })
    it("só o livro, ou texto: não é referência (a busca por texto segue)", () => {
        for (const t of ["jo", "os filhos", "na cruz", "de graça", "amor"]) expect(res(t), t).toEqual([])
    })
    it("busca combinada: o livro só com nome exato, ou sigla exata de 3+ letras ou com número", () => {
        expect(livroDaBuscaCombinada(chaves, "os")).toBe(null)
        expect(livroDaBuscaCombinada(chaves, "na")).toBe(null)
        expect(livroDaBuscaCombinada(chaves, "de")).toBe(null)
        expect(livroDaBuscaCombinada(chaves, "filhos")).toBe(null)
        expect(livroDaBuscaCombinada(chaves, "cruz")).toBe(null)
        expect(livroDaBuscaCombinada(chaves, "joão")).toBe(43)
        expect(livroDaBuscaCombinada(chaves, "jo")).toBe(18)
        expect(livroDaBuscaCombinada(chaves, "rm")).toBe(null) // sigla de 2 letras: não filtra
        expect(livroDaBuscaCombinada(chaves, "rom")).toBe(45)
        expect(livroDaBuscaCombinada(chaves, "romanos")).toBe(45)
        expect(livroDaBuscaCombinada(chaves, "1 jo")).toBe(62)
        expect(livroDaBuscaCombinada(chaves, "3")).toBe(null)
    })
    it("as chaves são guardadas por Bíblia", () => {
        expect(chavesDaBiblia(LIVROS)).toBe(chaves)
        expect(chavesDaBiblia(null)).toEqual([])
    })
})
