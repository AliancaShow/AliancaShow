import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { NOVOS, REMOVIDOS } from "../components/context/aliancaMenusBibliotecaLayouts"
import { AVISO_CARREGANDO, classeDoMenu, faltaNoCapitulo, mesmaReferencia, pedidoDaBibliaNoMenu, voltaParaONoAr } from "./aliancaBibliaRoteiroLogica"

const ler = (rel: string) => readFileSync(join(__dirname, rel), "utf8")
const joao3 = Array.from({ length: 36 }, (_, i) => String(i + 1))

describe("capitulo inteiro no roteiro: a selecao e mesmo o capitulo clicado? (cabine 30/nov)", () => {
    it("capitulo inteiro passa; numero ou texto tanto faz (capitulo e versiculos)", () => {
        expect(faltaNoCapitulo({ capitulo: "3", selecao: { book: 43, chapters: ["3"], verses: [joao3] }, naTela: joao3 })).toBeNull()
        expect(faltaNoCapitulo({ capitulo: "3", selecao: { book: 43, chapters: [3], verses: [joao3.map(Number)] }, naTela: joao3 })).toBeNull()
    })
    it("versiculos partidos (1_1, 1_2) contam como os da tela", () => {
        const partidos = ["1_1", "1_2", "2"]
        expect(faltaNoCapitulo({ capitulo: 1, selecao: { book: 1, chapters: [1], verses: [partidos] }, naTela: partidos })).toBeNull()
    })
    it("Biblia lenta: o [[1]] do openChapter, a tela vazia (Loader) e o capitulo errado viram aviso", () => {
        expect(faltaNoCapitulo({ capitulo: "3", selecao: { book: 43, chapters: ["3"], verses: [["1"]] }, naTela: joao3 })).toBe(AVISO_CARREGANDO)
        expect(faltaNoCapitulo({ capitulo: "4", selecao: { book: 43, chapters: ["3"], verses: [joao3] }, naTela: joao3 })).toBe(AVISO_CARREGANDO)
        expect(faltaNoCapitulo({ capitulo: "3", selecao: undefined, naTela: joao3 })).toBe(AVISO_CARREGANDO)
    })
    it("tela vazia com a selecao ANTERIOR do mesmo capitulo inteiro tambem e aviso (o selectAll vazio nao atualiza a selecao)", () => {
        expect(faltaNoCapitulo({ capitulo: "3", selecao: { book: 43, chapters: ["3"], verses: [joao3] }, naTela: [] })).toBe(AVISO_CARREGANDO)
    })
    it("selecao que cruza capitulos nao e o capitulo clicado", () => {
        expect(faltaNoCapitulo({ capitulo: "3", selecao: { book: 43, chapters: ["3", "4"], verses: [joao3, ["1"]] }, naTela: joao3 })).toBe(AVISO_CARREGANDO)
    })
})

describe("a selecao mudou enquanto a Biblia montava?", () => {
    it("igual com numeros e textos e ordem diferente dos versiculos", () => {
        expect(mesmaReferencia({ book: 43, chapters: [3], verses: [[16, 17]] }, { book: "43", chapters: ["3"], verses: [["17", "16"]] })).toBe(true)
    })
    it("livro, capitulo ou versiculos diferentes", () => {
        const a = { book: 43, chapters: [3], verses: [[16]] }
        expect(mesmaReferencia(a, { ...a, book: 45 })).toBe(false)
        expect(mesmaReferencia(a, { ...a, chapters: [4] })).toBe(false)
        expect(mesmaReferencia(a, { ...a, verses: [[16, 17]] })).toBe(false)
        expect(mesmaReferencia(a, undefined)).toBe(false)
    })
})

describe("com a Biblia no ar a gaveta volta ao versiculo do ar (o avancar anda a partir da selecao)", () => {
    const tocado = { tabId: "bib", book: 43, chapter: 3, verse: [16] }
    it("capitulo inteiro selecionado com Jo 3:16 no ar: volta para Jo 3:16, sem tocar", () => {
        expect(voltaParaONoAr({ noAr: true, aba: "bib", ultimoTocado: tocado, selecao: { book: 45, chapters: ["8"], verses: [["1", "2", "3"]] } })).toEqual({ book: 43, chapter: 3, verses: [16], play: false })
    })
    it("nada a fazer: Biblia fora do ar, sem historico, outra aba ou a selecao ja e a do ar", () => {
        const sel = { book: 45, chapters: [8], verses: [[1]] }
        expect(voltaParaONoAr({ noAr: false, aba: "bib", ultimoTocado: tocado, selecao: sel })).toBeNull()
        expect(voltaParaONoAr({ noAr: true, aba: "bib", ultimoTocado: undefined, selecao: sel })).toBeNull()
        expect(voltaParaONoAr({ noAr: true, aba: "outra", ultimoTocado: tocado, selecao: sel })).toBeNull()
        expect(voltaParaONoAr({ noAr: true, aba: "bib", ultimoTocado: tocado, selecao: { book: "43", chapters: ["3"], verses: [["16"]] } })).toBeNull()
    })
})

describe("＋ roteiro no botao direito da Biblia: os menus e os caminhos", () => {
    it("acha a classe #layout do elemento do menu", () => {
        expect(classeDoMenu(["chapters", "context", "#scripture_chapter"])).toBe("#scripture_chapter")
        expect(classeDoMenu(["verses", "context"])).toBe("")
        expect(classeDoMenu(null)).toBe("")
    })
    it("capitulo pede o capitulo inteiro; versiculo pede a selecao; o resto nao e da Biblia", () => {
        expect(pedidoDaBibliaNoMenu("alianca_roteiro", "#scripture_chapter")).toBe("capitulo")
        expect(pedidoDaBibliaNoMenu("alianca_roteiro", "#scripture_verse")).toBe("selecao")
        expect(pedidoDaBibliaNoMenu("alianca_roteiro", "#media_card")).toBeNull()
        expect(pedidoDaBibliaNoMenu("alianca_agora", "#scripture_verse")).toBeNull()
        expect(pedidoDaBibliaNoMenu("create_show", "#scripture_chapter")).toBeNull()
    })
    it("capitulo: so o ＋ roteiro; versiculo: Mostrar agora e ＋ roteiro; o 'Criar show' saiu com o destino escrito", () => {
        expect(NOVOS.scripture_chapter).toEqual(["alianca_roteiro"])
        expect(NOVOS.scripture_verse).toContain("alianca_agora")
        expect(NOVOS.scripture_verse).toContain("alianca_roteiro")
        for (const layout of ["scripture_chapter", "scripture_verse"]) {
            expect(NOVOS[layout], layout).not.toContain("create_show")
            expect(REMOVIDOS[layout]?.create_show, layout).toMatch(/Adicionar ao roteiro/)
        }
    })
    it("o clique da Biblia e tratado ANTES do da biblioteca (la o ＋ roteiro de #scripture_* nao tem destino e acende a falha)", () => {
        expect(ler("../components/context/aliancaMenusItens.ts")).toMatch(/acaoDeEditar\(chamada\) \|\| bibliaNoMenu\(chamada\) \|\| acaoDaBiblioteca\(chamada\)/)
        // o motivo (sem culto, so leitura, modelo) vem antes de qualquer selectAll ou montagem
        const noCulto = ler("aliancaBibliaNoCulto.ts")
        expect(noCulto).toMatch(/function capituloNoRoteiro[\s\S]{0,200}motivoSemCulto\(\)[\s\S]{0,250}triggerFunction\("scripture_selectAll"\)/)
        expect(noCulto).toMatch(/export async function bibliaNoRoteiro[\s\S]{0,120}motivoSemCulto\(\)/)
    })
    it("o capitulo vem do numero clicado (marca no contextmenu da gaveta), nunca do capitulo ativo, que pode estar carregando", () => {
        const gaveta = ler("../components/drawer/bible/Scripture.svelte")
        expect(gaveta).toMatch(/class="chapters context #scripture_chapter" on:contextmenu\|capture=\{\(e\) => marcarCapituloDoMenu\(/)
        expect(ler("aliancaBibliaNoCulto.ts")).toMatch(/const capitulo = capituloDoMenu\s*capituloDoMenu = null/)
    })
    it("o caminho da Biblia para o roteiro e a porta unica, nunca o createScriptureShow (Enter da busca incluido)", () => {
        const noCulto = ler("aliancaBibliaNoCulto.ts")
        expect(noCulto).toContain("porNoFimDoRoteiro(")
        expect(noCulto).not.toContain("createScriptureShow")
        expect(noCulto).toMatch(/finally \{\s*montando = false\s*voltarAoNoAr\(\)/)
        const gaveta = ler("../components/drawer/bible/Scripture.svelte")
        expect(gaveta).not.toMatch(/createScriptureShow\(\)/)
        expect(gaveta).toMatch(/e\.target\?\.closest\("\.search"\)[\s\S]{0,700}bibliaNoRoteiro\(\)/)
    })
    it("o envio ao vivo da gaveta segue com um slide so (onlyOne)", () => {
        const scripture = ler("../components/drawer/bible/scripture.ts")
        expect(scripture).toMatch(/export async function playScripture\(\)[\s\S]{0,700}getScriptureSlidesNew\(\{ biblesContent, selectedChapters, selectedVerses \}, true\)/)
    })
})
