import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { _bookSearch } from "json-bible/lib/search"
import { destaqueInicial, interpretarBusca, lerTrecho, linhaDaFaixa, montarChaves, mostrarOpcoes, podeUsarOEnter, separarBusca, sugerirLivros, textoAoEscolher, type Busca } from "./aliancaBibliaLivrosLogica"

// So NOMES e abreviaturas dos livros das Biblias embutidas (bundled-bibles, .fsb nao versionados), sem texto biblico.
const NVI_TXT =
    "Gênesis|Gn,Êxodo|Êx,Levítico|Lv,Números|Nm,Deuteronômio|Dt,Josué|Js,Juízes|Jz,Rute|Rt,1 Samuel|1Sm,2 Samuel|2Sm,1 Reis|1Rs,2 Reis|2Rs,1 Crônicas|1Cr,2 Crônicas|2Cr,Esdras|Ed,Neemias|Ne,Ester|Et,Jó|Jó,Salmos|Sl,Provérbios|Pv,Eclesiastes|Ec,Cântico dos Cânticos|Ct,Isaías|Is,Jeremias|Jr,Lamentações|Lm,Ezequiel|Ez,Daniel|Dn,Oseias|Os,Joel|Jl,Amós|Am,Obadias|Ob,Jonas|Jn,Miqueias|Mq,Naum|Na,Habacuque|Hc,Sofonias|Sf,Ageu|Ag,Zacarias|Zc,Malaquias|Ml,Mateus|Mt,Marcos|Mc,Lucas|Lc,João|Jo,Atos|At,Romanos|Rm,1 Coríntios|1Co,2 Coríntios|2Co,Gálatas|Gl,Efésios|Ef,Filipenses|Fp,Colossenses|Cl,1 Tessalonicenses|1Ts,2 Tessalonicenses|2Ts,1 Timóteo|1Tm,2 Timóteo|2Tm,Tito|Tt,Filemon|Fm,Hebreus|Hb,Tiago|Tg,1 Pedro|1Pe,2 Pedro|2Pe,1 João|1Jo,2 João|2Jo,3 João|3Jo,Judas|Jd,Apocalipse|Ap"
const ARA_TXT =
    "Gênesis|Gn,Êxodo|Êx,Levítico|Lv,Números|Nm,Deuteronômio|Dt,Josué|Js,Juízes|Jz,Rute|Rt,1Samuel|1Sm,2Samuel|2Sm,1Reis|1Rs,2Reis|2Rs,1Crônicas|1Cr,2Crônicas|2Cr,Esdras|Ed,Neemias|Ne,Ester|Et,Jó|Jó,Salmos|Sl,Provérbios|Pv,Eclesiastes|Ec,Cântico|Ct,Isaías|Is,Jeremias|Jr,Lamentações|Lm,Ezequiel|Ez,Daniel|Dn,Oseias|Os,Joel|Jl,Amós|Am,Obadias|Ob,Jonas|Jn,Miqueias|Mq,Naum|Na,Habacuque|Hc,Sofonias|Sf,Ageu|Ag,Zacarias|Zc,Malaquias|Ml,Mateus|Mt,Marcos|Mc,Lucas|Lc,João|Jo,Atos|At,Romanos|Rm,1Coríntios|1Co,2Coríntios|2Co,Gálatas|Gl,Efésios|Ef,Filipenses|Fp,Colossenses|Cl,1Tessalonicenses|1Ts,2Tessalonicenses|2Ts,1Timóteo|1Tm,2Timóteo|2Tm,Tito|Tt,Filemom|Fm,Hebreus|Hb,Tiago|Tg,1Pedro|1Pe,2Pedro|2Pe,1João|1Jo,2João|2Jo,3João|3Jo,Judas|Jd,Apocalipse|Ap"
const livros = (txt: string) =>
    txt.split(",").map((x, i) => {
        const [name, abbreviation] = x.split("|")
        return { number: i + 1, name, abbreviation, chapters: [{ number: 1, verses: [] }] }
    })
const NVI = livros(NVI_TXT)
const ARA = livros(ARA_TXT)
const BIBLIAS = [
    ["NVI", montarChaves(NVI)],
    ["ARA", montarChaves(ARA)]
] as const

const sugeridos = (chaves: ReturnType<typeof montarChaves>, texto: string) => {
    const s = separarBusca(texto)!
    return sugerirLivros(chaves, s.prefixo, s.palavra).map((o) => o.numero)
}
const abre = (chaves: ReturnType<typeof montarChaves>, texto: string) => {
    const b = interpretarBusca(texto, chaves)
    return b.tipo === "livro" ? (b.escolhido?.numero ?? null) : null
}

// a tabela do desenho (4.4): [digitado, sugestoes em ordem (numeros), o que abre sem escolher]
const TABELA: [string, number[], number | null][] = [
    ["Jo", [43, 18, 6, 29, 32, 62, 63, 64], 43],
    ["jo", [43, 18, 6, 29, 32, 62, 63, 64], 43],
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
        ["jo 3 16", 43, "João 3:16", [16]],
        ["joão 3:16", 43, "João 3:16", [16]],
        ["jo 3,16", 43, "João 3:16", [16]],
        ["jo 3.16", 43, "João 3:16", [16]],
        ["jo3:16", 43, "João 3:16", [16]],
        ["jó 1 1", 18, "Jó 1:1", [1]],
        ["1 jo 4:8", 62, "1 João 4:8", [8]],
        ["1º jo 4 8", 62, "1 João 4:8", [8]],
        ["sl 23", 19, "Salmos 23", []],
        ["sl 23 ", 19, "Salmos 23", []],
        ["jo 3:", 43, "João 3", []],
        ["jo 3 16 18", 43, "João 3:16-18", [16, 17, 18]],
        ["jo 3:16 18", 43, "João 3:16-18", [16, 17, 18]],
        ["jo 3:16-18", 43, "João 3:16-18", [16, 17, 18]],
        ["jo 3:16–18", 43, "João 3:16-18", [16, 17, 18]],
        ["jo 3:16-", 43, "João 3:16", [16]],
        ["jo 3:16,18", 43, "João 3:16+18", [16, 18]],
        ["jo 3:16-17+20", 43, "João 3:16-17+20", [16, 17, 20]],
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
        expect(alvo("jo 3:16; jo 4:1").alvo).toMatchObject({ canonico: "João 3:16;4:1", multiplo: true })
        expect(alvo("jo 3:16-4:2").alvo).toMatchObject({ canonico: "João 3:16-4:2", multiplo: true })
        expect(alvo("jo 3:16;").alvo).toMatchObject({ canonico: "João 3:16", multiplo: false })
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
    it('a faixa: com "jo" (ou "jo 3 16") mostra as opções com João em destaque; ambíguo sem destaque; livro único sem lista', () => {
        expect(mostrarOpcoes(b("jo"))).toBe(true)
        expect(mostrarOpcoes(b("jo 3 16"))).toBe(true)
        expect(destaqueInicial(b("jo 3 16"))).toBe(0)
        expect(mostrarOpcoes(b("ma 5"))).toBe(true)
        expect(destaqueInicial(b("ma 5"))).toBe(-1)
        expect(mostrarOpcoes(b("joa"))).toBe(true)
        expect(mostrarOpcoes(b("joão 3 16"))).toBe(false)
        expect(mostrarOpcoes(b("rm 8"))).toBe(false)
        expect(mostrarOpcoes(b("ja"))).toBe(false)
    })
    it("a linha da faixa sempre diz o que abre, também com o capítulo já digitado", () => {
        expect(linhaDaFaixa(b("jo 3 16"), false).texto).toBe('Abre: João 3:16 · para Jó, escolha ao lado ou escreva "jó"')
        expect(linhaDaFaixa(b("joão 3 16"), false).texto).toBe("Abre: João 3:16")
        expect(linhaDaFaixa(b("ma 5"), false).texto).toMatch(/Qual livro/)
        expect(linhaDaFaixa(b("ja"), false)).toEqual({ texto: 'Nenhum livro começa com "ja". Confira o nome ou a abreviatura (ex.: Tg, Tiago).', alerta: true })
        expect(linhaDaFaixa(b("jo"), true).texto).toBe("Carregando a Bíblia…")
        expect(linhaDaFaixa(b(""), false).alerta).toBe(false)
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
    it("ainda abrindo: avisa e pede para reabrir", () => {
        expect(podeUsarOEnter(b("jo 3 16"), SALMO_ANTERIOR)).toEqual({ pode: false, motivo: "Ainda abrindo João 3:16. Aperte Enter de novo.", reabrir: true })
        expect(podeUsarOEnter(b("jo 3 16"), aberta(43, [3], [15]))).toMatchObject({ pode: false, reabrir: true })
    })
    it("aberto o que o campo diz: pode (versículo dividido em partes conta pelo número)", () => {
        expect(podeUsarOEnter(b("jo 3 16"), aberta(43, [3], [16]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("jo 3 16"), aberta(43, [3], ["16_1", "16_2"]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("jo 3:16-18"), aberta(43, [3], [16, 17, 18]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("sl 23"), aberta(19, [23], [1, 2, 3, 4, 5, 6]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("gn 1:1-2;2:1"), aberta(1, [1, 2], [1, 2]))).toEqual({ pode: true })
        expect(podeUsarOEnter(b("jo 3:16-4:2"), aberta(43, [3, 4]))).toEqual({ pode: true })
    })
    it("campo vazio: vale a seleção feita no clique", () => {
        expect(podeUsarOEnter(b(""), SALMO_ANTERIOR)).toEqual({ pode: true })
    })
    it("o motivo do ambíguo e do livro sem capítulo", () => {
        expect(podeUsarOEnter(b("ma 5"), SALMO_ANTERIOR)).toMatchObject({ motivo: 'Mais de um livro começa com "ma". Escolha um ao lado (↓ e Enter) ou clique. Nada foi enviado.' })
        expect(podeUsarOEnter(b("joão"), aberta(43, [1], [1]))).toMatchObject({ motivo: "Falta o capítulo: escreva João 3 ou João 3:16. Nada foi enviado." })
    })
})

describe("leva J: outras Bíblias", () => {
    it("Bíblia de 66 livros em inglês: a tabela vale pelo número (jo abre John), e os nomes dela valem", () => {
        const KJV = ["Genesis", "Exodus", ...Array.from({ length: 15 }, (_, i) => "Livro" + (i + 3)), "Job", ...Array.from({ length: 24 }, (_, i) => "Livro" + (i + 19)), "John", ...Array.from({ length: 23 }, (_, i) => "Livro" + (i + 44))].map((name, i) => ({ number: i + 1, name }))
        expect(KJV.length).toBe(66)
        const chaves = montarChaves(KJV)
        expect(abre(chaves, "jo")).toBe(43)
        expect(abre(chaves, "john")).toBe(43)
        expect(abre(chaves, "job")).toBe(18)
        expect(abre(chaves, "genesis")).toBe(1)
    })
    it("Bíblia de 73 livros sem abreviaturas: a tabela casa pelo NOME ('jo' continua João, não Jó)", () => {
        const nomes = NVI.map((l) => l.name)
        const catolica = [...nomes.slice(0, 17), "Tobias", "Judite", ...nomes.slice(17, 39), "Sabedoria", "Eclesiástico", "Baruc", "1 Macabeus", "2 Macabeus", ...nomes.slice(39)].map((name, i) => ({ number: i + 1, name }))
        expect(catolica.length).toBe(73)
        const chaves = montarChaves(catolica)
        const joao = catolica.find((l) => l.name === "João")!.number
        expect(abre(chaves, "jo")).toBe(joao)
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
    it("o Enter da busca passa pela guarda antes do roteiro e do ar, e continua chamando bibliaNoRoteiro", () => {
        const ramo = fonte.slice(fonte.indexOf('if (e.target?.closest(".search")) {'))
        expect(ramo.indexOf("recusaDoEnter()")).toBeGreaterThan(-1)
        expect(ramo.indexOf("recusaDoEnter()")).toBeLessThan(ramo.indexOf("tocarDaGaveta()"))
        expect(ramo.indexOf("recusaDoEnter()")).toBeLessThan(ramo.indexOf("bibliaNoRoteiro()"))
    })
    it("os botões da faixa não tiram o foco do campo; teclas da faixa em captura", () => {
        expect(fonte).toMatch(/class="opcao"[^>]*on:mousedown\|preventDefault/)
        expect(fonte).toMatch(/addEventListener\("keydown", teclaDaFaixa, true\)/)
        expect(fonte).toMatch(/addEventListener\("compositionstart", composicao, true\)/)
    })
})
