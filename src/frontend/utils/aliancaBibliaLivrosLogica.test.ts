import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { _bookSearch } from "json-bible/lib/search"
import { desempatar, interpretarBusca, lerTrecho, linhasDaLista, montarChaves, numerosDoId, podeUsarOEnter, REGRA_DO_EMPATE, RECUSAR_CAPITULO_SEM_VERSICULO_DE_FORA, referenciasDaBusca, resolverReferencia, separarBusca, sugerirLivros, textoAoEscolher, type Busca } from "./aliancaBibliaLivrosLogica"
import { acharLivro, LIVROS, lerReferencia } from "./aliancaSpotlightLogica"
import type { RegraDoEmpate } from "./aliancaBibliaEmpate"

// So NOMES e abreviaturas dos livros das Biblias embutidas (bundled-bibles, .fsb nao versionados), sem texto biblico.
const NVI_TXT =
    "Gênesis|Gn,Êxodo|Êx,Levítico|Lv,Números|Nm,Deuteronômio|Dt,Josué|Js,Juízes|Jz,Rute|Rt,1 Samuel|1Sm,2 Samuel|2Sm,1 Reis|1Rs,2 Reis|2Rs,1 Crônicas|1Cr,2 Crônicas|2Cr,Esdras|Ed,Neemias|Ne,Ester|Et,Jó|Jó,Salmos|Sl,Provérbios|Pv,Eclesiastes|Ec,Cântico dos Cânticos|Ct,Isaías|Is,Jeremias|Jr,Lamentações|Lm,Ezequiel|Ez,Daniel|Dn,Oseias|Os,Joel|Jl,Amós|Am,Obadias|Ob,Jonas|Jn,Miqueias|Mq,Naum|Na,Habacuque|Hc,Sofonias|Sf,Ageu|Ag,Zacarias|Zc,Malaquias|Ml,Mateus|Mt,Marcos|Mc,Lucas|Lc,João|Jo,Atos|At,Romanos|Rm,1 Coríntios|1Co,2 Coríntios|2Co,Gálatas|Gl,Efésios|Ef,Filipenses|Fp,Colossenses|Cl,1 Tessalonicenses|1Ts,2 Tessalonicenses|2Ts,1 Timóteo|1Tm,2 Timóteo|2Tm,Tito|Tt,Filemon|Fm,Hebreus|Hb,Tiago|Tg,1 Pedro|1Pe,2 Pedro|2Pe,1 João|1Jo,2 João|2Jo,3 João|3Jo,Judas|Jd,Apocalipse|Ap"
const ARA_TXT =
    "Gênesis|Gn,Êxodo|Êx,Levítico|Lv,Números|Nm,Deuteronômio|Dt,Josué|Js,Juízes|Jz,Rute|Rt,1Samuel|1Sm,2Samuel|2Sm,1Reis|1Rs,2Reis|2Rs,1Crônicas|1Cr,2Crônicas|2Cr,Esdras|Ed,Neemias|Ne,Ester|Et,Jó|Jó,Salmos|Sl,Provérbios|Pv,Eclesiastes|Ec,Cântico|Ct,Isaías|Is,Jeremias|Jr,Lamentações|Lm,Ezequiel|Ez,Daniel|Dn,Oseias|Os,Joel|Jl,Amós|Am,Obadias|Ob,Jonas|Jn,Miqueias|Mq,Naum|Na,Habacuque|Hc,Sofonias|Sf,Ageu|Ag,Zacarias|Zc,Malaquias|Ml,Mateus|Mt,Marcos|Mc,Lucas|Lc,João|Jo,Atos|At,Romanos|Rm,1Coríntios|1Co,2Coríntios|2Co,Gálatas|Gl,Efésios|Ef,Filipenses|Fp,Colossenses|Cl,1Tessalonicenses|1Ts,2Tessalonicenses|2Ts,1Timóteo|1Tm,2Timóteo|2Tm,Tito|Tt,Filemom|Fm,Hebreus|Hb,Tiago|Tg,1Pedro|1Pe,2Pedro|2Pe,1João|1Jo,2João|2Jo,3João|3Jo,Judas|Jd,Apocalipse|Ap"
// quantos versiculos tem cada capitulo (por livro, separados por "|"), contados nas .fsb: so numeros, sem texto
const NVI_VERSOS =
    "31 25 24 26 32 22 24 22 29 32 32 20 18 24 21 16 27 33 38 18 34 24 20 67 34 35 46 22 35 43 55 32 20 31 29 43 36 30 23 23 57 38 34 34 28 34 31 22 33 26|22 25 22 31 23 30 25 32 35 29 10 51 22 31 27 36 16 27 25 26 36 31 33 18 40 37 21 43 46 38 18 35 23 35 35 38 29 31 43 38|17 16 17 35 19 30 38 36 24 20 47 8 59 57 33 34 16 30 37 27 24 33 44 23 55 46 34|54 34 51 49 31 27 89 26 23 36 35 16 33 45 41 50 13 32 22 29 35 41 30 25 18 65 23 31 40 16 54 42 56 29 34 13|46 37 29 49 33 25 26 20 29 22 32 32 18 29 23 22 20 22 21 20 23 30 25 22 19 19 26 68 29 20 30 52 29 12|18 24 17 24 15 27 26 35 27 43 23 24 33 15 63 10 18 28 51 9 45 34 16 33|36 23 31 24 31 40 25 35 57 18 40 15 25 20 20 31 13 31 30 48 25|22 23 18 22|28 36 21 22 12 21 17 22 27 27 15 25 23 52 35 23 58 30 24 43 15 23 29 22 44 25 12 25 11 31 13|27 32 39 12 25 23 29 18 13 19 27 31 39 33 37 23 29 33 43 26 22 51 39 25|53 46 28 34 18 38 51 66 28 29 43 33 34 31 34 34 24 46 21 43 29 53|18 25 27 44 27 33 20 29 37 36 21 21 25 29 38 20 41 37 37 21 26 20 37 20 30|54 55 24 43 26 81 40 40 44 14 47 40 14 17 29 43 27 17 19 8 30 19 32 31 31 32 34 21 30|17 18 17 22 14 42 22 18 31 19 23 16 22 15 19 14 19 34 11 37 20 12 21 27 28 23 9 27 36 27 21 33 25 33 27 23|11 70 13 24 17 22 28 36 15 44|11 20 32 23 19 19 73 18 38 39 36 47 31|22 23 15 17 14 14 10 17 32 3|22 13 26 21 27 30 21 22 35 22 20 25 28 22 35 22 16 21 29 29 34 30 17 25 6 14 23 28 25 31 40 22 33 37 16 33 24 41 30 24 34 17|6 12 8 8 12 10 17 9 20 18 7 8 6 7 5 11 15 50 14 9 13 31 6 10 22 12 14 9 11 12 24 11 22 22 28 12 40 22 13 17 13 11 5 26 17 11 9 14 20 23 19 9 6 7 23 13 11 11 17 12 8 12 11 10 13 20 7 35 36 5 24 20 28 23 10 12 20 72 13 19 16 8 18 12 13 17 7 18 52 17 16 15 5 23 11 13 12 9 9 5 8 28 22 35 45 48 43 13 31 7 10 10 9 8 18 19 2 29 176 7 8 9 4 8 5 6 5 6 8 8 3 18 3 3 21 26 9 8 24 13 10 7 12 15 21 10 20 14 9 6|33 22 35 27 23 35 27 36 18 32 31 28 25 35 33 33 28 24 29 30 31 29 35 34 28 28 27 28 27 33 31|18 26 22 16 20 12 29 17 18 20 10 14|17 17 11 16 16 13 13 14|31 22 26 6 30 13 25 22 21 34 16 6 22 32 9 14 14 7 25 6 17 25 18 23 12 21 13 29 24 33 9 20 24 17 10 22 38 22 8 31 29 25 28 28 25 13 15 22 26 11 23 15 12 17 13 12 21 14 21 22 11 12 19 12 25 24|19 37 25 31 31 30 34 22 26 25 23 17 27 22 21 21 27 23 15 18 14 30 40 10 38 24 22 17 32 24 40 44 26 22 19 32 21 28 18 16 18 22 13 30 5 28 7 47 39 46 64 34|22 22 66 22 22|28 10 27 17 17 14 27 18 11 22 25 28 23 23 8 63 24 32 14 49 32 31 49 27 17 21 36 26 21 26 18 32 33 31 15 38 28 23 29 49 26 20 27 31 25 24 23 35|21 49 30 37 31 28 28 27 27 21 45 13|11 23 5 19 15 11 16 14 17 15 12 14 16 9|20 32 21|15 16 15 13 27 14 17 14 15|21|17 10 10 11|16 13 12 13 15 16 20|15 13 19|17 20 19|18 15 20|15 23|21 13 10 14 11 15 14 23 17 12 17 14 9 21|14 17 18 6|25 23 17 25 48 34 29 34 38 42 30 50 58 36 39 28 27 35 30 34 46 46 39 51 46 75 66 20|45 28 35 41 43 56 37 38 50 52 33 44 37 72 47 20|80 52 38 44 39 49 50 56 62 42 54 59 35 35 32 31 37 43 48 47 38 71 56 53|51 25 36 54 47 71 53 59 41 42 57 50 38 31 27 33 26 40 42 31 25|26 47 26 37 42 15 60 40 43 48 30 25 52 28 41 40 34 28 41 38 40 30 35 27 27 32 44 31|32 29 31 25 21 23 25 39 33 21 36 21 14 23 33 27|31 16 23 21 13 20 40 13 27 33 34 31 13 40 58 24|24 17 18 18 21 18 16 24 15 18 33 21 14|24 21 29 31 26 18|23 22 21 32 33 24|30 30 21 23|29 23 25 18|10 20 13 18 28|12 17 18|20 15 16 16 25 21|18 26 17 22|16 15 15|25|14 18 19 16 14 20 28 13 28 39 40 29 25|27 26 18 17 20|25 25 22 19 14|21 22 18|10 29 24 21 21|13|15|25|20 29 22 11 14 17 17 13 21 11 19 18 18 20 8 21 18 24 21 15 27 21"
const ARA_VERSOS =
    "31 25 24 26 32 22 24 22 29 32 32 20 18 24 21 16 27 33 38 18 34 24 20 67 34 35 46 22 35 43 55 32 20 31 29 43 36 30 23 23 57 38 34 34 28 34 31 22 33 26|22 25 22 31 23 30 25 32 35 29 10 51 22 31 27 36 16 27 25 26 36 31 33 18 40 37 21 43 46 38 18 35 23 35 35 38 29 31 43 38|17 16 17 35 19 30 38 36 24 20 47 8 59 57 33 34 16 30 37 27 24 33 44 23 55 46 34|54 34 51 49 31 27 89 26 23 36 35 16 33 45 41 50 13 32 22 29 35 41 30 25 18 65 23 31 40 16 54 42 56 29 34 13|46 37 29 49 33 25 26 20 29 22 32 32 18 29 23 22 20 22 21 20 23 30 25 22 19 19 26 68 29 20 30 52 29 12|18 24 17 24 15 27 26 35 27 43 23 24 33 15 63 10 18 28 51 9 45 34 16 33|36 23 31 24 31 40 25 35 57 18 40 15 25 20 20 31 13 31 30 48 25|22 23 18 22|28 36 21 22 12 21 17 22 27 27 15 25 23 52 35 23 58 30 24 43 15 23 29 22 44 25 12 25 11 31 13|27 32 39 12 25 23 29 18 13 19 27 31 39 33 37 23 29 33 43 26 22 51 39 25|53 46 28 34 18 38 51 66 28 29 43 33 34 31 34 34 24 46 21 43 29 54|18 25 27 44 27 33 20 29 37 36 21 21 25 29 38 20 41 37 37 21 26 20 37 20 30|54 55 24 43 26 81 40 40 44 14 47 40 14 17 29 43 27 17 19 8 30 19 32 31 31 32 34 21 30|17 18 17 22 14 42 22 18 31 19 23 16 22 15 19 14 19 34 11 37 20 12 21 27 28 23 9 27 36 27 21 33 25 33 27 23|11 70 13 24 17 22 28 36 15 44|11 20 32 23 19 19 73 18 38 39 36 47 31|22 23 15 17 14 14 10 17 32 3|22 13 26 21 27 30 21 22 35 22 20 25 28 22 35 22 16 21 29 29 34 30 17 25 6 14 23 28 25 31 40 22 33 37 16 33 24 41 30 24 34 17|6 12 8 8 12 10 17 9 20 18 7 8 6 7 5 11 15 50 14 9 13 31 6 10 22 12 14 9 11 12 24 11 22 22 28 12 40 22 13 17 13 11 5 26 17 11 9 14 20 23 19 9 6 7 23 13 11 11 17 12 8 12 11 10 13 20 7 35 36 5 24 20 28 23 10 12 20 72 13 19 16 8 18 12 13 17 7 18 52 17 16 15 5 23 11 13 12 9 9 5 8 28 22 35 45 48 43 13 31 7 10 10 9 8 18 19 2 29 176 7 8 9 4 8 5 6 5 6 8 8 3 18 3 3 21 26 9 8 24 13 10 7 12 15 21 10 20 14 9 6|33 22 35 27 23 35 27 36 18 32 31 28 25 35 33 33 28 24 29 30 31 29 35 34 28 28 27 28 27 33 31|18 26 22 16 20 12 29 17 18 20 10 14|17 17 11 16 16 13 13 14|31 22 26 6 30 13 25 22 21 34 16 6 22 32 9 14 14 7 25 6 17 25 18 23 12 21 13 29 24 33 9 20 24 17 10 22 38 22 8 31 29 25 28 28 25 13 15 22 26 11 23 15 12 17 13 12 21 14 21 22 11 12 19 12 25 24|19 37 25 31 31 30 34 22 26 25 23 17 27 22 21 21 27 23 15 18 14 30 40 10 38 24 22 17 32 24 40 44 26 22 19 32 21 28 18 16 18 22 13 30 5 28 7 47 39 46 64 34|22 22 66 22 22|28 10 27 17 17 14 27 18 11 22 25 28 23 23 8 63 24 32 14 49 32 31 49 27 17 21 36 26 21 26 18 32 33 31 15 38 28 23 29 49 26 20 27 31 25 24 23 35|21 49 30 37 31 28 28 27 27 21 45 13|11 23 5 19 15 11 16 14 17 15 12 14 16 9|20 32 21|15 16 15 13 27 14 17 14 15|21|17 10 10 11|16 13 12 13 15 16 20|15 13 19|17 20 19|18 15 20|15 23|21 13 10 14 11 15 14 23 17 12 17 14 9 21|14 17 18 6|25 23 17 25 48 34 29 34 38 42 30 50 58 36 39 28 27 35 30 34 46 46 39 51 46 75 66 20|45 28 35 41 43 56 37 38 50 52 33 44 37 72 47 20|80 52 38 44 39 49 50 56 62 42 54 59 35 35 32 31 37 43 48 47 38 71 56 53|51 25 36 54 47 71 53 59 41 42 57 50 38 31 27 33 26 40 42 31 25|26 47 26 37 42 15 60 40 43 48 30 25 52 28 41 40 34 28 41 38 40 30 35 27 27 32 44 31|32 29 31 25 21 23 25 39 33 21 36 21 14 23 33 27|31 16 23 21 13 20 40 13 27 33 34 31 13 40 58 24|24 17 18 18 21 18 16 24 15 18 33 21 13|24 21 29 31 26 18|23 22 21 32 33 24|30 30 21 23|29 23 25 18|10 20 13 18 28|12 17 18|20 15 16 16 25 21|18 26 17 22|16 15 15|25|14 18 19 16 14 20 28 13 28 39 40 29 25|27 26 18 17 20|25 25 22 19 14|21 22 18|10 29 24 21 21|13|15|25|20 29 22 11 14 17 17 13 21 11 19 17 18 20 8 21 18 24 21 15 27 21"
const livros = (txt: string, versos: string) => {
    const porLivro = versos.split("|")
    return txt.split(",").map((x, i) => {
        const [name, abbreviation] = x.split("|")
        const chapters = porLivro[i].split(" ").map((n, c) => ({ number: c + 1, verses: Array.from({ length: Number(n) }, (_, k) => ({ number: k + 1 })) }))
        return { number: i + 1, name, abbreviation, chapters }
    })
}
const NVI = livros(NVI_TXT, NVI_VERSOS)
const ARA = livros(ARA_TXT, ARA_VERSOS)
const BIBLIAS = [
    ["NVI", montarChaves(NVI)],
    ["ARA", montarChaves(ARA)]
] as const

const sugeridos = (chaves: ReturnType<typeof montarChaves>, texto: string) => {
    const s = separarBusca(texto)!
    // a ordem da lista do painel (com o desempate da regra em vigor)
    return desempatar(sugerirLivros(chaves, s.prefixo, s.palavra)).map((o) => o.numero)
}
const abre = (chaves: ReturnType<typeof montarChaves>, texto: string) => {
    const b = interpretarBusca(texto, chaves)
    return b.tipo === "livro" ? (b.escolhido?.numero ?? null) : null
}

// a tabela do desenho (4.4): [digitado, sugestoes em ordem (numeros), o que abre sem escolher]
// leva K (André 15/dez, "nomeSempre"): "jo" e o nome inteiro de Jó e a sigla de João: o nome vem primeiro (era João na leva J)
const TABELA: [string, number[], number | null][] = [
    ["Jo", [18, 43, 6, 29, 32, 62, 63, 64], 18],
    ["jo", [18, 43, 6, 29, 32, 62, 63, 64], 18],
    ["Jó", [18, 43, 6, 29, 32, 62, 63, 64], 18],
    ["joa", [43, 62, 63, 64], 43],
    ["joã", [43, 62, 63, 64], 43],
    ["joao", [43, 62, 63, 64], 43],
    ["João", [43, 62, 63, 64], 43],
    ["Ju", [7, 65], null],
    ["Ma", [39, 40, 41], null],
    ["Mi", [33], 33],
    ["Na", [34], 34],
    ["Ne", [16], 16],
    ["Ob", [31], 31],
    ["Co", [51, 46, 47], null],
    ["Ti", [56, 59, 54, 55], null],
    ["Re", [11, 12], null],
    ["Ap", [66], 66],
    ["Ez", [26], 26],
    ["Ex", [2], 2],
    ["Is", [23], 23],
    ["Ja", [], null],
    ["1jo", [62], 62],
    ["1 jo", [62], 62],
    ["1João", [62], 62],
    ["1 joao", [62], 62],
    ["1º jo", [62], 62],
    ["I Jo", [62], 62],
    ["II Co", [47], 47],
    ["job", [18], 18],
    ["Cânticos", [22], 22],
    ["Cantares", [22], 22],
    ["Filemom", [57], 57],
    ["Filemon", [57], 57],
    ["jon", [32], 32],
    ["Sl", [19], 19],
    ["Rm", [45], 45]
]

describe("leva J: a lista de livros da busca da Bíblia (NVI e ARA)", () => {
    for (const [nome, chaves] of BIBLIAS) {
        it.each(TABELA)(`${nome}: "%s"`, (texto, ordem, livro) => {
            expect(sugeridos(chaves, texto)).toEqual(ordem)
            expect(abre(chaves, texto)).toBe(livro)
        })
    }

    it('tecla morta no meio do João (ABNT2: "Jo~" antes de "Joã") da a mesma lista do "Jo", nunca "nenhum livro"', () => {
        const [, chaves] = BIBLIAS[0]
        for (const t of ["Jo~", "Jo´", "Jo^", "Jo¨", "Jo`"]) expect(sugeridos(chaves, t)).toEqual(sugeridos(chaves, "Jo"))
    })

    it("letra a letra J, Jo, Joã, João: a lista acompanha e o último abre João (nenhum passo some com o João)", () => {
        const [, chaves] = BIBLIAS[0]
        const passos = ["J", "Jo", "Joã", "João"].map((t) => ({ t, lista: sugeridos(chaves, t), abre: abre(chaves, t) }))
        expect(passos.every((p) => p.lista.includes(43))).toBe(true)
        expect(passos[0].abre).toBe(null)
        expect(passos[3].abre).toBe(43)
    })

    it('sem "contém": "na" não acha Jonas (a json-bible achava)', () => {
        expect(sugeridos(BIBLIAS[0][1], "na")).not.toContain(32)
    })
})

describe("leva J: livro + capítulo + versículos", () => {
    const [, chaves] = BIBLIAS[0]
    const alvo = (t: string) => {
        const b = interpretarBusca(t, chaves)
        if (b.tipo !== "livro") throw new Error(b.tipo)
        return b
    }
    it.each([
        ["jo 3 16", 18, "Jó 3:16", [16]],
        ["joao 3 16", 43, "João 3:16", [16]],
        ["joão 3:16", 43, "João 3:16", [16]],
        ["joao 3,16", 43, "João 3:16", [16]],
        ["joao 3.16", 43, "João 3:16", [16]],
        ["jo3:16", 18, "Jó 3:16", [16]],
        ["joao3:16", 43, "João 3:16", [16]],
        ["jó 1 1", 18, "Jó 1:1", [1]],
        ["1 jo 4:8", 62, "1 João 4:8", [8]],
        ["1º jo 4 8", 62, "1 João 4:8", [8]],
        ["sl 23", 19, "Salmos 23", []],
        ["sl 23 ", 19, "Salmos 23", []],
        ["joao 3:", 43, "João 3", []],
        ["joao 3 16 18", 43, "João 3:16-18", [16, 17, 18]],
        ["joao 3:16 18", 43, "João 3:16-18", [16, 17, 18]],
        ["joao 3:16-18", 43, "João 3:16-18", [16, 17, 18]],
        ["joao 3:16–18", 43, "João 3:16-18", [16, 17, 18]],
        ["joao 3:16-", 43, "João 3:16", [16]],
        ["joao 3:16,18", 43, "João 3:16+18", [16, 18]],
        ["joao 3:16-17+20", 43, "João 3:16-17+20", [16, 17, 20]],
        ["Cânticos 2", 22, "Cântico dos Cânticos 2", []],
        ["Filemom 1", 57, "Filemon 1", []]
    ])("%s", (texto, livro, rotulo, numeros) => {
        const b = alvo(texto)
        expect(b.alvo?.livro).toBe(livro)
        expect(b.alvo?.rotulo).toBe(rotulo)
        expect(b.alvo?.multiplo).toBe(false)
        expect(b.alvo?.trechos[0]?.numeros || []).toEqual(numeros)
        expect(b.alvo?.canonico).toBe(rotulo)
    })

    it("vários trechos e de um capítulo a outro: vão pelo caminho de referência múltipla", () => {
        expect(alvo("gn 1:1-12;2:1-10").alvo).toMatchObject({ canonico: "Gênesis 1:1-12;2:1-10", rotulo: "Gênesis 1:1-12; 2:1-10", multiplo: true })
        expect(alvo("joao 3:16; joao 4:1").alvo).toMatchObject({ canonico: "João 3:16;4:1", multiplo: true })
        expect(alvo("joao 3:16-4:2").alvo).toMatchObject({ canonico: "João 3:16-4:2", multiplo: true })
        expect(alvo("joao 3:16;").alvo).toMatchObject({ canonico: "João 3:16", multiplo: false })
    })

    it("o que não é a regra não é adivinhado: volta o motivo", () => {
        expect(alvo("jo 3 16 18 20").erro).toMatch(/Não entendi "3 16 18 20"/)
        expect(alvo("jo 3:18-16").erro).toMatch(/ao contrário/)
        expect(alvo("jo 0").erro).toMatch(/capítulo 0/)
        expect(alvo("jo 3:0").erro).toMatch(/versículo 0/)
        expect(alvo("jo 3:16; rm 8:28").erro).toMatch(/Um livro por vez/)
        expect(alvo("jo 3:16 nvi").erro).toMatch(/Não entendi/)
        expect(alvo("sl 119:1-999").erro).toMatch(/máximo/)
    })

    it("lerTrecho: as formas aceitas", () => {
        expect(lerTrecho("3")).toMatchObject({ capitulo: 3, versos: "" })
        expect(lerTrecho("3 16")).toMatchObject({ capitulo: 3, versos: "16" })
        expect(lerTrecho("3:16-4:2")).toMatchObject({ capitulo: 3, versos: "16-4:2", ate: { capitulo: 4, verso: 2 } })
        expect(lerTrecho("3:16-3:18")).toMatchObject({ capitulo: 3, versos: "16-18" })
        expect(lerTrecho("")).toBe(null)
    })

    it("o que não começa com livro", () => {
        expect(interpretarBusca("3:16", chaves).tipo).toBe("naoEReferencia")
        expect(interpretarBusca("", chaves).tipo).toBe("vazio")
        expect(interpretarBusca("   ", chaves).tipo).toBe("vazio")
        expect(sugeridos(chaves, "1")).toEqual([9, 11, 13, 46, 52, 54, 60, 62])
    })
})

describe("leva J: escolher na faixa troca só a parte do livro", () => {
    const [, chaves] = BIBLIAS[0]
    const b = (t: string) => interpretarBusca(t, chaves)
    const opcao = (busca: Busca, numero: number) => (busca.tipo === "livro" ? busca.opcoes.find((o) => o.numero === numero)! : null!)
    it('ma 5 + Mateus = Mateus 5; jo + Jó = "Jó "; 1 jo 4:8 + 1 João mantém o resto', () => {
        expect(textoAoEscolher(b("ma 5"), opcao(b("ma 5"), 40))).toBe("Mateus 5")
        expect(textoAoEscolher(b("jo"), opcao(b("jo"), 18))).toBe("Jó ")
        expect(textoAoEscolher(b("jo 3 16"), opcao(b("jo 3 16"), 18))).toBe("Jó 3 16")
        expect(textoAoEscolher(b("1 jo 4:8"), opcao(b("1 jo 4:8"), 62))).toBe("1 João 4:8")
    })
    it("o escolhido relido abre o mesmo livro (o nome que se escreve no campo volta a casar)", () => {
        for (const n of [1, 18, 22, 43, 57, 62]) {
            const nome = montarChaves(NVI).find((c) => c.numero === n)!.mostrar
            expect(abre(chaves, nome + " 1")).toBe(n)
        }
    })
    const linhas = (t: string, campo = t) => linhasDaLista(b(t), chaves, campo).map((l) => `${l.rotulo}|${l.acao}`)
    it('leva K (rodada 2): "jo" lista Jó primeiro (nomeSempre), depois João, Josué, Joel, Jonas; tudo "escolher"; sem os numerados', () => {
        expect(linhas("jo")).toEqual(["Jó|escolher", "João|escolher", "Josué|escolher", "Joel|escolher", "Jonas|escolher"])
    })
    it('"jo 3 16": Jó 3:16 vai (enviar), João 3:16 só escolhe; "joao 3 16": uma linha', () => {
        expect(linhas("jo 3 16")).toEqual(["Jó 3:16|enviar", "João 3:16|escolher"])
        expect(linhasDaLista(b("jo 3 16"), chaves, "jo 3 16")[1].texto).toBe("João 3 16")
        expect(linhas("joão 3 16")).toEqual(["João 3:16|enviar"])
        expect(linhas("joao 3 16")).toEqual(["João 3:16|enviar"])
        expect(linhas("rm 8")).toEqual(["Romanos 8|enviar"])
    })
    it('"ma 5": só os livros que têm o capítulo 5, todos "escolher", com o resto relido; "ma": os três', () => {
        expect(linhas("ma 5")).toEqual(["Mateus 5|escolher", "Marcos 5|escolher"])
        expect(linhasDaLista(b("ma 5"), chaves, "ma 5").map((l) => l.texto)).toEqual(["Mateus 5", "Marcos 5"])
        expect(linhas("ma")).toEqual(["Malaquias|escolher", "Mateus|escolher", "Marcos|escolher"])
    })
    it('"gn": uma linha Gênesis, que some quando o campo já diz "Gênesis "', () => {
        expect(linhas("gn")).toEqual(["Gênesis|escolher"])
        expect(linhas("Gênesis ", "Gênesis ")).toEqual([])
    })
    it("erro de digitação, capítulo/versículo que não existe, texto fora da regra e vazio: nenhuma linha (sem aviso enquanto se digita)", () => {
        for (const t of ["ja", "ja 3", "jx", "joao 33 16", "jo 43 16", "jo 3:99", "joao 3:16;3:99", "jo 3 16 18 20", "3:16", ""]) expect(linhas(t), t).toEqual([])
    })
})

describe("leva J: o Enter da busca só manda o que o campo diz, já aberto (B1)", () => {
    const [, chaves] = BIBLIAS[0]
    const b = (t: string) => interpretarBusca(t, chaves)
    const aberta = (book: number | null, chapters: number[], verses: (number | string)[] = []) => ({ book, chapters, verses: [verses] })
    const SALMO_ANTERIOR = aberta(19, [23], [1])
    it.each(["ma 5", "ma", "ja 3", "co 13", "ti 3", "re 2", "ju 1", "3:16", "jo 3 16 18 20", "jo"])('"%s" com o Salmo 23 aberto antes: não manda nada', (t) => {
        const r = podeUsarOEnter(b(t), SALMO_ANTERIOR)
        expect(r.pode).toBe(false)
    })
    it("ainda abrindo (a gaveta carrega o que o campo pediu): avisa, sem reabrir", () => {
        expect(podeUsarOEnter(b("joao 3 16"), SALMO_ANTERIOR, { abrindo: true })).toEqual({ pode: false, motivo: "Ainda abrindo João 3:16. Aperte Enter de novo.", reabrir: false })
    })
    it("revisao B2: nada abrindo e a seleção é outra (clicou noutro versículo): diz isso e reabre o que o campo diz", () => {
        expect(podeUsarOEnter(b("joao 3 16"), aberta(43, [3], [18]))).toEqual({ pode: false, motivo: "A seleção da gaveta não é João 3:16: abri João 3:16 de novo. Confira e aperte Enter.", reabrir: true })
    })
    it("revisao B5: Bíblia carregando: não diz 'Nenhum livro'", () => {
        expect(podeUsarOEnter(interpretarBusca("joao 3 16", []), SALMO_ANTERIOR, { bibliaCarregando: true })).toMatchObject({ pode: false, motivo: expect.stringMatching(/^Carregando a Bíblia/) })
    })
    it('revisao B1: versículos juntos (id "16-17") e partes ("16_1-17") contam pelos números que cobrem', () => {
        expect(numerosDoId("16-17")).toEqual([16, 17])
        expect(numerosDoId("16_1-17")).toEqual([16, 17])
        expect(numerosDoId("16_2")).toEqual([16])
        expect(numerosDoId(16)).toEqual([16])
        expect(podeUsarOEnter(b("joao 3 16"), aberta(43, [3], ["16-17"]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("joao 3 16-17"), aberta(43, [3], ["16-17"]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("joao 3 16"), aberta(43, [3], ["16-17", "18"]))).toMatchObject({ pode: false })
    })
    it("aberto o que o campo diz: pode (versículo dividido em partes conta pelo número)", () => {
        expect(podeUsarOEnter(b("joao 3 16"), aberta(43, [3], [16]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("joao 3 16"), aberta(43, [3], ["16_1", "16_2"]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("joao 3:16-18"), aberta(43, [3], [16, 17, 18]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("sl 23"), aberta(19, [23], [1, 2, 3, 4, 5, 6]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("gn 1:1-2;2:1"), aberta(1, [1, 2], [1, 2]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("joao 3:16-4:2"), aberta(43, [3, 4]))).toEqual({ pode: true })
    })
    it("campo vazio: vale a seleção feita no clique", () => {
        expect(podeUsarOEnter(b(""), SALMO_ANTERIOR)).toEqual({ pode: true })
    })
    it("o motivo do ambíguo e do livro sem capítulo", () => {
        expect(podeUsarOEnter(b("ma 5"), SALMO_ANTERIOR)).toMatchObject({ motivo: 'Mais de um livro começa com "ma". Escolha um abaixo (↓ e Enter) ou clique. Nada foi enviado.' })
        expect(podeUsarOEnter(b("joão"), aberta(43, [1], [1]))).toMatchObject({ motivo: "Falta o capítulo: escreva João 3 ou João 3:16. Nada foi enviado." })
    })
})

describe("leva J: outras Bíblias", () => {
    it("Bíblia de 66 livros em inglês: a tabela vale pelo número (jo é Job pelo nome da tabela, nomeSempre), e os nomes dela valem", () => {
        const KJV = ["Genesis", "Exodus", ...Array.from({ length: 15 }, (_, i) => "Livro" + (i + 3)), "Job", ...Array.from({ length: 24 }, (_, i) => "Livro" + (i + 19)), "John", ...Array.from({ length: 23 }, (_, i) => "Livro" + (i + 44))].map((name, i) => ({ number: i + 1, name }))
        expect(KJV.length).toBe(66)
        const chaves = montarChaves(KJV)
        expect(abre(chaves, "jo")).toBe(18)
        expect(abre(chaves, "john")).toBe(43)
        expect(abre(chaves, "job")).toBe(18)
        expect(abre(chaves, "genesis")).toBe(1)
    })
    it("Bíblia de 73 livros sem abreviaturas: a tabela casa pelo NOME ('jo' é Jó pelo nome, nomeSempre; 'joao' é João)", () => {
        const nomes = NVI.map((l) => l.name)
        const catolica = [...nomes.slice(0, 17), "Tobias", "Judite", ...nomes.slice(17, 39), "Sabedoria", "Eclesiástico", "Baruc", "1 Macabeus", "2 Macabeus", ...nomes.slice(39)].map((name, i) => ({ number: i + 1, name }))
        expect(catolica.length).toBe(73)
        const chaves = montarChaves(catolica)
        const joao = catolica.find((l) => l.name === "João")!.number
        expect(abre(chaves, "joao")).toBe(joao)
        expect(abre(chaves, "jo")).toBe(catolica.find((l) => l.name === "Jó")!.number)
        expect(abre(chaves, "jó")).toBe(catolica.find((l) => l.name === "Jó")!.number)
        expect(abre(chaves, "tob")).toBe(18)
    })
    it("livro renomeado pela igreja: a faixa mostra o nome da coluna e o nome novo também acha", () => {
        const chaves = montarChaves(
            NVI,
            NVI.map((l) => (l.number === 19 ? "Salmo" : undefined))
        )
        const b = interpretarBusca("sl 23", chaves)
        expect(b.tipo === "livro" && b.alvo).toMatchObject({ rotulo: "Salmo 23", canonico: "Salmos 23" })
        expect(abre(chaves, "salmo 23")).toBe(19)
    })
    it("sem livros (Bíblia carregando): lista vazia, sem quebrar", () => {
        expect(montarChaves(null)).toEqual([])
        expect(interpretarBusca("jo", [])).toMatchObject({ tipo: "livro", opcoes: [] })
    })
})

describe("leva J: o porquê (a json-bible troca Jo por Jó) e o caminho que fica", () => {
    it('_bookSearch("Jo") devolve Jó e escreve "Jó ": por isso o campo não usa mais o autocompleted', () => {
        const biblia = { name: "NVI", books: NVI } as any
        _bookSearch(biblia, "")
        expect(_bookSearch(biblia, "Jo")).toMatchObject({ book: 18, autocompleted: "Jó " })
    })
    it("o canônico (nome da Bíblia + capítulo) acha o livro certo na json-bible, nas duas Bíblias, para os 66", () => {
        for (const lista of [NVI, ARA]) {
            const biblia = { name: "x", books: lista } as any
            for (const l of lista) {
                _bookSearch(biblia, "")
                expect(_bookSearch(biblia, `${l.name} 1`).book).toBe(l.number)
            }
        }
    })
})

describe("leva J: guarda do fonte (o campo não é reescrito enquanto se digita)", () => {
    const fonte = readFileSync(join(__dirname, "../components/drawer/bible/Scripture.svelte"), "utf8")
    it("sem o autocompletar da json-bible, sem a trava de 1,5 s, sem o rótulo da referência múltipla no campo", () => {
        expect(fonte).not.toMatch(/freezeInput/)
        expect(fonte).not.toMatch(/searchValue\s*=\s*result\.autocompleted/)
        expect(fonte).not.toMatch(/searchValue\s*=\s*multiReference\.referenceLabel/)
        expect(fonte).not.toMatch(/\.autocompleted/)
    })
    it("revisao K: o Enter de composicao (IME, tecla morta) sai antes da guarda; a lista nunca abre para cima (sai do painel)", () => {
        const enter = fonte.slice(fonte.indexOf("// revisao (A2)"))
        expect(enter.indexOf("if (e.isComposing || e.keyCode === 229) return")).toBeGreaterThan(0)
        expect(enter.indexOf("if (e.isComposing || e.keyCode === 229) return")).toBeLessThan(enter.indexOf("recusaDoEnter()"))
        expect(fonte).not.toMatch(/paraCima/)
        expect(fonte).not.toMatch(/\.sugestoesBiblia[^{]*\{[^}]*\bbottom:/)
    })
    it("o Enter da busca passa pela guarda antes do roteiro e do ar, e continua chamando bibliaNoRoteiro", () => {
        const ramo = fonte.slice(fonte.indexOf('if (e.target?.closest(".search")) {'))
        expect(ramo.indexOf("recusaDoEnter()")).toBeGreaterThan(-1)
        expect(ramo.indexOf("recusaDoEnter()")).toBeLessThan(ramo.indexOf("tocarDaGaveta()"))
        expect(ramo.indexOf("recusaDoEnter()")).toBeLessThan(ramo.indexOf("bibliaNoRoteiro()"))
    })
    it("revisao G2 (leva K): o Enter com qualquer modificador numa linha de livro só escolhe, ANTES de sair pelos modificadores", () => {
        const faixa = fonte.slice(fonte.indexOf("function teclaDaFaixa"), fonte.indexOf("function composicao"))
        const g2 = faixa.indexOf('if (e.key === "Enter" && linha?.acao === "escolher") {')
        expect(g2).toBeGreaterThan(-1)
        expect(g2).toBeLessThan(faixa.indexOf("if (e.ctrlKey || e.metaKey || e.altKey) return"))
    })
    it("revisao M1/M4: versículo comparado com Number(); dica do ＋ roteiro diz que o bloco é escolhido (seletor junto na leva39); foco só volta se ninguém o pegou", () => {
        expect(fonte).toMatch(/result\.verses\.includes\(Number\(a\.number\)\)/)
        expect(fonte).toMatch(/title="Pôr os versículos selecionados no roteiro \(você escolhe o bloco\), um versículo por slide/)
        expect(fonte).toMatch(/agora === document\.body \|\| agora === searchElem/)
    })
    it("leva K: a lista (listbox) não tira o foco do campo, vai para a .buscaCaixa; teclas e foco em captura; a faixa de 32 px saiu", () => {
        expect(fonte).toMatch(/class="opcao"[\s\S]{0,200}role="option"[\s\S]{0,300}on:mousedown\|preventDefault/)
        expect(fonte).toMatch(/class="sugestoesBiblia"[^>]*role="listbox"[^>]*use:ancorar/)
        expect(fonte).toMatch(/closest\("\.buscaCaixa"\)/)
        expect(fonte).toMatch(/addEventListener\("keydown", teclaDaFaixa, true\)/)
        expect(fonte).toMatch(/addEventListener\("compositionstart", composicao, true\)/)
        expect(fonte).toMatch(/addEventListener\("focusin", foco, true\)/)
        expect(fonte).not.toMatch(/faixaLivros|linhaDaBusca/)
    })
    it('leva K: a linha laranja "recusa" só vem do Enter recusado e some na próxima tecla', () => {
        const atribuicoes = [...fonte.matchAll(/avisoDoEnter = ([^\n]+)/g)].map((m) => m[1].trim())
        expect(atribuicoes.filter((x) => x !== '""')).toEqual(["recusa"])
        const faixa = fonte.slice(fonte.indexOf("function teclaDaFaixa"), fonte.indexOf("function composicao"))
        expect(faixa).toMatch(/if \(avisoDoEnter && !SO_MODIFICADOR\.includes\(e\.key\)\) avisoDoEnter = ""/)
    })
})

describe("revisao G1/M3: capítulo ou versículo que a Bíblia não tem é recusado alto (a json-bible abria o capítulo 1 com o número pedido)", () => {
    for (const [nome, chaves] of BIBLIAS) {
        it.each([
            ["joao 22", /^João tem 21 capítulos: não existe João 22\./],
            ["joao 33 16", /^João tem 21 capítulos: não existe João 33\./],
            ["sl 151", /^Salmos tem 150 capítulos/],
            ["fm 2", /^Filemo[mn] tem 1 capítulo: não existe/],
            ["joao 3:99", /^João 3 tem 36 versículos: não existe o 99\./],
            ["joao 3:16;3:99", /^João 3 tem 36 versículos: não existe o 99/],
            ["joao 3:16;33:1", /^João tem 21 capítulos: não existe João 33/],
            ["joao 3:16-22:1", /^João tem 21 capítulos/],
            ["joao 3:16-4:99", /^João 4 tem 54 versículos: não existe o 99/]
        ])(`${nome}: "%s"`, (texto, motivo) => {
            const busca = interpretarBusca(texto, chaves)
            expect(busca.tipo === "livro" && busca.erro).toMatch(motivo)
            expect(busca.tipo === "livro" && busca.alvo).toBe(null)
            expect(linhasDaLista(busca, chaves, texto)).toEqual([])
            expect(podeUsarOEnter(busca, { book: 43, chapters: [1], verses: [[16]] }).pode).toBe(false)
        })
        it(`${nome}: o que existe continua abrindo (último capítulo, último versículo)`, () => {
            for (const t of ["joao 21", "joao 21:25", "joao 3:36", "jo 42:17", "sl 150", "sl 119:176", "fm 1:25", "ap 22:21"]) {
                const busca = interpretarBusca(t, chaves)
                expect(busca.tipo === "livro" && busca.erro, t).toBe(null)
            }
        })
    }
    it("Bíblia que não traz os capítulos (API): não recusa aqui (a gaveta confere o capítulo carregado)", () => {
        const chaves = montarChaves(NVI.map((l) => ({ number: l.number, name: l.name, abbreviation: l.abbreviation })))
        expect(interpretarBusca("joao 33 16", chaves)).toMatchObject({ erro: null, alvo: { livro: 43 } })
    })
})

describe("revisao M2: sigla curta que mais de um livro usa não abre sozinha", () => {
    for (const [nome, chaves] of BIBLIAS) {
        it(`${nome}: "fl" lista Filipenses e Filemom, sem abrir; "fl 4 13" pede a escolha`, () => {
            expect(sugeridos(chaves, "fl")).toEqual([50, 57])
            expect(abre(chaves, "fl")).toBe(null)
            expect(abre(chaves, "fl 4 13")).toBe(null)
            expect(linhasDaLista(interpretarBusca("fl 4 13", chaves), chaves, "fl 4 13").map((l) => l.acao)).toEqual(["escolher"])
            expect(podeUsarOEnter(interpretarBusca("fl 4 13", chaves), { book: 50, chapters: [4], verses: [[13]] }).pode).toBe(false)
        })
        it(`${nome}: nenhuma combinação de 2 letras abre sozinha um livro que só casou pelo começo de uma abreviatura`, () => {
            const letras = "abcdefghijklmnopqrstuvwxyz"
            for (const x of letras)
                for (const y of letras) {
                    const busca = interpretarBusca(x + y, chaves)
                    if (busca.tipo !== "livro" || !busca.escolhido) continue
                    expect(busca.escolhido.soPorSigla, x + y).toBeFalsy()
                }
        })
        it(`${nome}: com 3 letras o começo da abreviatura volta a valer ("flm" e "fil")`, () => {
            expect(abre(chaves, "flm")).toBe(57)
            expect(abre(chaves, "fil 4 13")).toBe(50)
        })
    }
})

describe("revisao B6: escolher escreve o nome da Bíblia (o renomeado pela igreja pode ter pontuação)", () => {
    it('"S. João" renomeado: o campo recebe "João 3 16", que a busca relê', () => {
        const chaves = montarChaves(
            NVI,
            NVI.map((l) => (l.number === 43 ? "S. João" : undefined))
        )
        const busca = interpretarBusca("joa 3 16", chaves)
        const joao = busca.tipo === "livro" ? busca.opcoes.find((o) => o.numero === 43)! : null!
        expect(joao.mostrar).toBe("S. João")
        expect(textoAoEscolher(busca, joao)).toBe("João 3 16")
        expect(abre(chaves, "João 3 16")).toBe(43)
    })
})

describe("leva J: a busca rápida (quicksearchData) usa a mesma conta", () => {
    for (const [nome, chaves] of BIBLIAS) {
        const refs = (t: string) => referenciasDaBusca(interpretarBusca(t, chaves), chaves).map((r) => `${r.livro}|${r.rotulo}|${r.capitulo}|${r.versiculos.join(",")}`)
        it(`${nome}: "jo 3 16" é Jó 3:16 primeiro (nomeSempre), João 3:16 logo depois`, () => {
            expect(refs("jo 3 16")[0]).toBe("18|Jó 3:16|3|16")
            expect(refs("jo 3 16")[1]).toBe("43|João 3:16|3|16")
            expect(refs("jo 3 16")).toHaveLength(2)
        })
        it(`${nome}: "joão 3:16" só João; "jó 1 1" Jó primeiro`, () => {
            expect(refs("joão 3:16")).toEqual(["43|João 3:16|3|16"])
            expect(refs("jó 1 1")[0]).toBe("18|Jó 1:1|1|1")
        })
        it(`${nome}: ambíguo lista um resultado por livro, cada um relido para o livro (capítulo que ele não tem fica fora)`, () => {
            expect(refs("ma 5").map((r) => r.split("|")[0])).toEqual(["40", "41"]) // Malaquias tem 4 capítulos
            expect(refs("ma").map((r) => r.split("|")[0])).toEqual(["39", "40", "41"])
            expect(refs("fl 4 13").map((r) => r.split("|")[0])).toEqual(["50"]) // Filemom tem 1 capítulo
        })
        it(`${nome}: capítulo ou versículo que não existe, texto fora da regra e referência múltipla: nenhum resultado`, () => {
            for (const t of ["joao 33 16", "jo 3:99", "jo 3 16 18 20", "gn 1:1;2:1", "ja 3", "3:16"]) expect(refs(t), t).toEqual([])
        })
        it(`${nome}: só o livro`, () => {
            expect(refs("rm")).toEqual(["45|Romanos|null|"])
        })
    }
})

describe('leva K: empates sigla x nome ("nomeSempre", André 15/dez)', () => {
    it("a regra em vigor é nomeSempre e o capítulo sem versículo de fora é recusado", () => {
        expect(REGRA_DO_EMPATE).toBe("nomeSempre")
        expect(RECUSAR_CAPITULO_SEM_VERSICULO_DE_FORA).toBe(true)
    })
    // os empates do mesmo tipo do "jo": o digitado é a sigla exata de um livro e o nome inteiro (sem acento) de outro. Se aparecer outro, este
    // teste reprova e a lista da resposta ao André muda junto
    it('na tabela e nas duas Bíblias embutidas, o único empate é "jo" (sigla de João, nome de Jó); "am" e "at" não empatam', () => {
        const tabela = LIVROS.map((l, i) => ({ number: i + 1, name: l.nome }))
        for (const lista of [tabela, NVI, ARA]) {
            const ch = montarChaves(lista)
            const empates = ch.flatMap((a) => a.abrevs.flatMap((s) => ch.filter((b) => b.numero !== a.numero && b.nomes.includes(s)).map((b) => `${s}:${a.numero}>${b.numero}`)))
            expect([...new Set(empates)]).toEqual(["jo:43>18"])
        }
        const [, chaves] = BIBLIAS[0]
        expect(abre(chaves, "am")).toBe(30)
        expect(abre(chaves, "at")).toBe(44)
    })
    it("desempatar: listarFora no painel e nomeFora no painel mantêm a ordem da leva J (sigla primeiro)", () => {
        const [, chaves] = BIBLIAS[0]
        const s = separarBusca("jo")!
        const bruta = sugerirLivros(chaves, s.prefixo, s.palavra)
        expect(bruta.map((o) => o.numero).slice(0, 2)).toEqual([43, 18])
        expect(
            desempatar(bruta, "painel", "listarFora")
                .map((o) => o.numero)
                .slice(0, 2)
        ).toEqual([43, 18])
        expect(
            desempatar(bruta, "painel", "nomeFora")
                .map((o) => o.numero)
                .slice(0, 2)
        ).toEqual([43, 18])
        expect(
            desempatar(bruta, "fora", "nomeFora")
                .map((o) => o.numero)
                .slice(0, 2)
        ).toEqual([18, 43])
        expect(
            desempatar(bruta, "painel", "nomeSempre")
                .map((o) => o.numero)
                .slice(0, 2)
        ).toEqual([18, 43])
    })
})

describe("leva K (A1): resolverReferencia, a referência que vem de fora", () => {
    const r = (t: string, ...resto: any[]) => resolverReferencia(t, NVI, ...resto)
    it("resolvidas: jó 3 16, joao 3 16, 1jo 4:8, jo 3 16 (Jó, nomeSempre), John 3:16 numa Bíblia inglesa", () => {
        expect(r("jó 3 16")).toMatchObject({ ok: true, livro: 18, capitulo: 3, versiculos: [16] })
        expect(r("joao 3 16")).toMatchObject({ ok: true, livro: 43, capitulo: 3, versiculos: [16], rotulo: "João 3:16" })
        expect(r("1jo 4:8")).toMatchObject({ ok: true, livro: 62 })
        expect(r("jo 3 16")).toMatchObject({ ok: true, livro: 18, rotulo: "Jó 3:16" })
        // o ok tambem leva as opcoes do painel (o celular lista Jó 3:16 e João 3:16, como a conta local)
        expect(r("jo 3 16").opcoes.map((o) => [o.livro, o.capitulo, o.versiculos])).toEqual([
            [18, 3, [16]],
            [43, 3, [16]]
        ])
        expect(r("joao 3 16").opcoes.map((o) => o.livro)).toEqual([43])
        const KJV = NVI.map((l, i) => ({ ...l, name: i === 42 ? "John" : i === 17 ? "Job" : l.name }))
        expect(resolverReferencia("John 3:16", KJV)).toMatchObject({ ok: true, livro: 43 })
    })
    it("com listarFora o empate vira lista; com nomeFora vai Jó", () => {
        const amb = r("jo 3 16", "listarFora")
        expect(amb).toMatchObject({ ok: false, motivo: "ambiguo" })
        expect(!amb.ok && amb.opcoes.map((o) => o.livro)).toEqual([43, 18])
        expect(r("jo 3 16", "nomeFora")).toMatchObject({ ok: true, livro: 18 })
    })
    it("recusas, cada uma com o motivo certo", () => {
        const ma = r("ma 5")
        expect(ma).toMatchObject({ ok: false, motivo: "ambiguo" })
        expect(!ma.ok && ma.opcoes.map((o) => o.livro)).toEqual([40, 41]) // sem Malaquias (4 capítulos)
        expect(r("jo")).toMatchObject({ ok: false, motivo: "faltaCapitulo" })
        // as opcoes do "falta o versículo" sao os capitulos (versiculos vazios): o celular so abre, nunca projeta um versiculo inventado
        expect(r("rm 8")).toMatchObject({ ok: false, motivo: "faltaVersiculo", opcoes: [{ livro: 45, rotulo: "Romanos 8", capitulo: 8, versiculos: [] }] })
        const jo3 = r("jo 3")
        expect(jo3).toMatchObject({ ok: false, motivo: "faltaVersiculo" })
        expect(jo3.opcoes.map((o) => [o.livro, o.capitulo, o.versiculos])).toEqual([
            [18, 3, []],
            [43, 3, []]
        ])
        expect(r("joao 99")).toMatchObject({ ok: false, motivo: "naoExiste" })
        expect(r("jo 99")).toMatchObject({ ok: false, motivo: "naoExiste" })
        expect(r("joao 3:16; 4:1")).toMatchObject({ ok: false, motivo: "variosTrechos" })
        expect(r("Avisos")).toMatchObject({ ok: false, motivo: "nenhumLivro", texto: 'não há livro chamado "Avisos"', opcoes: [] })
        expect(r("3:16")).toMatchObject({ ok: false, motivo: "naoEReferencia" })
        expect(r("")).toMatchObject({ ok: false, motivo: "naoEReferencia" })
        expect(resolverReferencia("joao 3 16", null)).toMatchObject({ ok: false, motivo: "nenhumLivro" })
    })
    it("com a recusa do capítulo desligada, o capítulo inteiro passa (versículos vazios)", () => {
        expect(resolverReferencia("rm 8", NVI, "nomeSempre", false)).toMatchObject({ ok: true, livro: 45, capitulo: 8, versiculos: [] })
    })
})

describe("leva K: painel, pedido de fora e Ctrl+K seguem a MESMA regra do empate", () => {
    // toda sigla e todo nome da tabela, para cada regra: o livro do Ctrl+K (acharLivro/lerReferencia) e o 1o do painel (interpretarBusca);
    // com a regra em vigor, o pedido de fora (resolverReferencia) abre o mesmo. Se a chave mudar so num lugar, este teste reprova
    const tabela = LIVROS.map((l, i) => ({ number: i + 1, name: l.nome }))
    const chaves = montarChaves(tabela)
    const digitados = [
        ...new Set(
            LIVROS.flatMap((l) => [
                ...l.abrevs,
                l.nome
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .toLowerCase()
            ])
        )
    ].filter((x) => !/^\d/.test(x) && !/\s/.test(x))
    const regras: RegraDoEmpate[] = ["listarFora", "nomeFora", "nomeSempre"]
    for (const regra of regras)
        it(`com ${regra}: o Ctrl+K e o painel abrem o mesmo livro em toda sigla e nome`, () => {
            const diferentes = digitados.filter((x) => {
                const b = interpretarBusca(x, chaves, "painel", regra)
                const painel = b.tipo === "livro" ? b.escolhido?.numero : undefined
                return acharLivro(null, x, regra)?.n !== painel || lerReferencia(`${x} 3:1`, regra)?.livro !== painel
            })
            expect(diferentes).toEqual([])
        })
    it("com a regra em vigor, o pedido de fora abre o mesmo livro que o painel e o Ctrl+K", () => {
        const diferentes = digitados.filter((x) => {
            const b = interpretarBusca(x, chaves)
            const painel = b.tipo === "livro" ? b.escolhido?.numero : undefined
            const fora = resolverReferencia(`${x} 1:1`, tabela)
            return !fora.ok || fora.livro !== painel || acharLivro(null, x)?.n !== painel
        })
        expect(diferentes).toEqual([])
        expect(acharLivro(null, "jo")?.n).toBe(18)
    })
})
