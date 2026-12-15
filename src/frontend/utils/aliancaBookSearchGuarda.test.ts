import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, expect, it } from "vitest"
import { linhasDoTrecho, semComentarios } from "./aliancaGuardaFonte"

// Leva K (A6): o `bookSearch` da json-bible adivinha o livro ("Jo" vira Jó, livro que nao existe abre o capitulo 1). A referencia que o operador
// digita e a que vem de fora (API, Companion, celular, importacao) passam pela conta do painel (aliancaBibliaLivrosLogica, gancho
// resolverReferenciaBiblica). Sobram 4 usos, todos no Scripture.svelte da gaveta, dentro de parseMultiChapterReference/normalizeSegment, que so
// recebem `alvo.canonico` (o nome exato da Biblia, ja resolvido pela conta). Cada uso fica preso pelo texto da linha, com o motivo.
const SRC = join(__dirname, "../..")
const CANONICO = "parseMultiChapterReference/normalizeSegment: só recebe alvo.canonico (nome exato da Bíblia, já resolvido pela conta do painel)"
const LIBERADOS: { arquivo: string; linha: string; motivo: string }[] = [
    { arquivo: "frontend/components/drawer/bible/Scripture.svelte", linha: "let baseResult = bibleData.bookSearch(firstSegment)", motivo: CANONICO },
    { arquivo: "frontend/components/drawer/bible/Scripture.svelte", linha: "if (fallbackTarget) baseResult = bibleData.bookSearch(fallbackTarget)", motivo: CANONICO },
    { arquivo: "frontend/components/drawer/bible/Scripture.svelte", linha: "const parsed = bibleData.bookSearch(segment)", motivo: CANONICO },
    { arquivo: "frontend/components/drawer/bible/Scripture.svelte", linha: "const attempt = bibleData.bookSearch(trimmed)", motivo: CANONICO }
]

function arquivos(dir: string): string[] {
    const saida: string[] = []
    for (const nome of readdirSync(dir)) {
        const p = join(dir, nome)
        if (statSync(p).isDirectory()) saida.push(...arquivos(p))
        else if (/\.(svelte|ts)$/.test(nome) && !/\.test\.ts$/.test(nome) && nome !== "aliancaGuardaFonte.ts") saida.push(p)
    }
    return saida
}
// revisão K (G1): lido no ARQUIVO INTEIRO sem comentários (aliancaGuardaFonte), cada ocorrência vira a linha dela. Assim pegam também
// `bible["bookSearch"](t)`, `const busca = bible.bookSearch` (apelido), `bible.bookSearch.call(...)` e o que quebra em várias linhas
const linhasCom = (re: RegExp, dir = SRC) =>
    arquivos(dir).flatMap((p) => {
        const rel = relative(SRC, p).split(sep).join("/")
        const original = readFileSync(p, "utf8")
        const codigo = semComentarios(original)
        const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")
        return [...codigo.matchAll(g)].map((m) => ({ rel, texto: linhasDoTrecho(original, m.index!, m.index! + m[0].length).trim() }))
    })

describe("leva K (A6): bookSearch só onde o livro já veio resolvido", () => {
    it("QUALQUER menção a bookSearch (nome, texto entre aspas, apelido, .call) são exatamente os 4 usos da lista, cada um com o motivo", () => {
        const usos = linhasCom(/bookSearch/)
        expect(usos.map((u) => `${u.rel}: ${u.texto}`).sort()).toEqual(LIBERADOS.map((l) => `${l.arquivo}: ${l.linha}`).sort())
        expect(LIBERADOS.every((l) => l.motivo.length > 20)).toBe(true)
    })
    it("revisão K (G1): a leitura pega colchetes, apelido, .call e várias linhas; comentário não conta", () => {
        const pega = (t: string) => [...semComentarios(t).matchAll(/bookSearch/g)].map((m) => linhasDoTrecho(t, m.index!, m.index! + 10).trim())
        expect(pega('const r = bible["bookSearch"](t)')).toEqual(['const r = bible["bookSearch"](t)'])
        expect(pega("const busca = bible.bookSearch\nbusca(t)")).toEqual(["const busca = bible.bookSearch"])
        expect(pega("bible.bookSearch.call(bible, t)")).toEqual(["bible.bookSearch.call(bible, t)"])
        expect(pega("// bible.bookSearch(t)\n/* bookSearch */ x()")).toEqual([])
    })
    it("nada de _bookSearch fora de teste, nem bookSearch desestruturado", () => {
        expect(linhasCom(/\b_bookSearch\b/)).toEqual([])
        expect(linhasCom(/\{\s*[^}]*\bbookSearch\b[^}]*\}\s*=/)).toEqual([])
    })
    it("o celular não tem mais a conta própria de livro (findBookInArray, normalizeBookName(…).includes)", () => {
        const remote = join(SRC, "server/remote")
        expect(linhasCom(/findBookInArray/, remote)).toEqual([])
        expect(linhasCom(/normalizeBookName\([^)]*\)\.includes\(/, remote)).toEqual([])
    })
    it("a referência de fora passa pelo gancho (scripture.ts e remoteTalk.ts)", () => {
        for (const rel of ["frontend/components/drawer/bible/scripture.ts", "frontend/utils/remoteTalk.ts"]) expect(readFileSync(join(SRC, rel), "utf8"), rel).toMatch(/gancho\("resolverReferenciaBiblica"/)
    })
})
