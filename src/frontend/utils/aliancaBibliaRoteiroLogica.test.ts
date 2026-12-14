import { get } from "svelte/store"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NOVOS, REMOVIDOS } from "../components/context/aliancaMenusBibliotecaLayouts"
import { AVISO_CAPITULO_INCOMPLETO, classeDoMenu, conferirCapitulo, mesmaReferencia, pedidoDaBibliaNoMenu, versiculosDoCapitulo, voltaParaONoAr } from "./aliancaBibliaRoteiroLogica"

// o caminho de verdade (aliancaBibliaNoCulto) com as pontas trocadas: o culto, a Biblia (carregar e montar), a porta do roteiro e a saida
const m = vi.hoisted(() => ({
    motivoSemCulto: vi.fn<() => string | null>(),
    getActiveScripturesContent: vi.fn(),
    getScriptureShow: vi.fn(),
    loadJsonBible: vi.fn(),
    porNoBloco: vi.fn(),
    escolherBloco: vi.fn(),
    noAr: vi.fn(() => true),
    newToast: vi.fn(),
    history: vi.fn(),
    falhaAlta: vi.fn(),
    gravarNoDisco: vi.fn()
}))
vi.mock("../stores", async () => {
    const { writable: w } = await import("svelte/store")
    return {
        activeProject: w<string | null>("culto"),
        activeScripture: w<any>({}),
        drawerTabsData: w<any>({ scripture: { activeSubTab: "bib" } }),
        openScripture: w<any>(null),
        scriptureHistory: w<any[]>([]),
        scriptures: w<any>({ bib: { name: "Biblia" } })
    }
})
vi.mock("../components/drawer/bible/scripture", () => ({ getActiveScripturesContent: m.getActiveScripturesContent, getScriptureShow: m.getScriptureShow, loadJsonBible: m.loadJsonBible }))
vi.mock("../components/helpers/history", () => ({ history: m.history }))
vi.mock("./common", () => ({ newToast: m.newToast }))
vi.mock("./aliancaBibliaSetas", () => ({ bibliaNaSaidaDeLeitura: m.noAr }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: m.falhaAlta }))
vi.mock("./aliancaGaveta", () => ({ motivoSemCulto: m.motivoSemCulto }))
vi.mock("./aliancaGravarShow", () => ({ gravarNoDisco: m.gravarNoDisco }))
vi.mock("./aliancaPortaRoteiro", () => ({ porNoBloco: m.porNoBloco }))
// leva J: o seletor "Adicionar em qual bloco?" responde na hora com o bloco b1
vi.mock("./aliancaEscolherBloco", () => ({ escolherBloco: m.escolherBloco }))
vi.mock("uid", () => ({ uid: () => "show-novo" }))
const BLOCO = { cabecalhoId: "b1" }

import { activeProject, activeScripture, drawerTabsData, openScripture, scriptureHistory, scriptures } from "../stores"
import { AVISO_ANDAR, AVISO_OCUPADO, AVISO_SEM_MARCA, AVISO_TOCAR, INTERVALO_DO_AVISO_MS, PRAZO_DA_MONTAGEM_MS, andarEmEspera, bibliaEmEspera, bibliaNoBloco, bibliaNoMenu, bibliaNoRoteiro, capituloNoRoteiro, marcarCapituloDoMenu, referenciaAoMontarAGaveta, selecaoEmprestada, tocarEmEspera, toqueNoEmprestimo } from "./aliancaBibliaNoCulto"

const ler = (rel: string) => readFileSync(join(__dirname, rel), "utf8")
const joao3 = Array.from({ length: 36 }, (_, i) => String(i + 1))

describe("capitulo inteiro no roteiro: o que a Biblia montou e o capitulo pedido? (revisao 30/nov, 3a)", () => {
    const um = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
    it("versiculosDoCapitulo: os numeros do capitulo (sem numero, a posicao)", () => {
        expect(versiculosDoCapitulo([{ number: 1 }, { number: 2 }, { number: "3" }])).toEqual([1, 2, 3])
        expect(versiculosDoCapitulo([{}, {}])).toEqual([1, 2])
        expect(versiculosDoCapitulo(null)).toEqual([])
    })
    it("capitulo inteiro passa; numero ou texto tanto faz", () => {
        expect(conferirCapitulo({ conteudo: { bookId: 43, chapters: [3], activeVerses: [um(36)] }, livro: "43", capitulo: "3", versiculos: 36 })).toBeNull()
        expect(conferirCapitulo({ conteudo: { bookId: "43", chapters: ["3"], activeVerses: [joao3] }, livro: 43, capitulo: 3, versiculos: 36 })).toBeNull()
    })
    it("versiculos partidos (1_1, 1_2) contam pelo numero base", () => {
        expect(conferirCapitulo({ conteudo: { bookId: 1, chapters: [1], activeVerses: [["1_1", "1_2", 2]] }, livro: 1, capitulo: 1, versiculos: 2 })).toBeNull()
    })
    it("outro livro, outro capitulo, capitulo pela metade, varios capitulos ou nada viram aviso", () => {
        const ok = { bookId: 43, chapters: [3], activeVerses: [um(36)] }
        const conf = (conteudo: any, versiculos = 36) => conferirCapitulo({ conteudo, livro: 43, capitulo: 3, versiculos })
        expect(conf({ ...ok, bookId: 44 })).toBe(AVISO_CAPITULO_INCOMPLETO)
        expect(conf({ ...ok, chapters: [4] })).toBe(AVISO_CAPITULO_INCOMPLETO)
        expect(conf({ ...ok, activeVerses: [um(12)] })).toBe(AVISO_CAPITULO_INCOMPLETO)
        expect(conf({ ...ok, chapters: [3, 4], activeVerses: [um(36), [1]] })).toBe(AVISO_CAPITULO_INCOMPLETO)
        expect(conf(null)).toBe(AVISO_CAPITULO_INCOMPLETO)
        expect(conf(ok, 0)).toBe(AVISO_CAPITULO_INCOMPLETO)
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
    it("passagem no ar que cruza capitulos: o historico so tem a 1a parte, e e ela que volta (limite do playScripture, documentado)", () => {
        // playScripture grava chapter = chapters[0] e verse = verses[0]: Jo 3:35-4:2 vira { chapter: 3, verse: [35, 36] }
        const cruzado = { tabId: "bib", book: 43, chapter: 3, verse: [35, 36] }
        expect(voltaParaONoAr({ noAr: true, aba: "bib", ultimoTocado: cruzado, selecao: { book: 43, chapters: ["5"], verses: [joao3] } })).toEqual({ book: 43, chapter: 3, verses: [35, 36], play: false })
    })
})

describe("＋ roteiro no botao direito da Biblia: os menus", () => {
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
    it("contrato do fecho: o envio ao vivo da gaveta segue com um slide so (onlyOne)", () => {
        const scripture = ler("../components/drawer/bible/scripture.ts")
        expect(scripture).toMatch(/export async function playScripture\(\)[\s\S]{0,700}getScriptureSlidesNew\(\{ biblesContent, selectedChapters, selectedVerses \}, true\)/)
    })
})

describe("aprovo 3 (Andre 30/nov): um versiculo por slide no roteiro, o ao vivo com os ajustes da Biblia", () => {
    const scripture = () => ler("../components/drawer/bible/scripture.ts")
    it("contrato do fecho: os parametros novos nascem false (quem nao pede segue como o FreeShow)", () => {
        const s = scripture()
        expect(s).toMatch(/export async function getScriptureSlidesNew\(data: any, onlyOne = false, disableReference = false, umVersoPorSlide = false\)/)
        expect(s).toMatch(/export function getScriptureSlides\(\{ biblesContent, selectedChapters, selectedVerses \}: [^\n]*\}, onlyOne = false, disableReference = false, umVersoPorSlide = false\) \{/)
        expect(s).toMatch(/export async function getScriptureShow\(biblesContent: BibleContent\[\] \| null, umVersoPorSlide = false\)/)
        expect(s).toMatch(/function splitContent\(content: BibleContent\[\], perSlide: number, smartSplit = get\(scriptureSettings\)\.smartSplit !== false\)/)
    })
    it("contrato do fecho: o ao vivo (playScripture e os slides de um versiculo) continua com onlyOne=true e sem o parametro novo", () => {
        const s = scripture()
        expect(s).toMatch(/export async function playScripture\(\)[\s\S]{0,700}getScriptureSlidesNew\(\{ biblesContent, selectedChapters, selectedVerses \}, true\)/)
        // nenhuma chamada com onlyOne=true passa o quarto parametro
        const chamadas = s.match(/getScriptureSlidesNew\(\{[^}]*\}[^)]*\)/g) || []
        expect(chamadas.length).toBeGreaterThanOrEqual(3)
        for (const c of chamadas) if (/\}, true/.test(c)) expect(c, c).not.toMatch(/\}, true, [^,)]+, /)
    })
    it("a escolha: com umVersoPorSlide, 1 por slide e sem smart split (o splitContent recebe a mesma escolha); sem ele, os ajustes", () => {
        const s = scripture()
        expect(s).toContain("const smartSplit = !umVersoPorSlide && get(scriptureSettings).smartSplit !== false")
        expect(s).toContain("let perSlide = umVersoPorSlide ? 1 : get(scriptureSettings).versesPerSlide || 3")
        expect(s).toContain("splitContent(biblesContent, perSlide, smartSplit)")
        // o sistema velho (modelo sem {scripture}) le o agrupamento uma vez so, da mesma escolha
        expect(s).toContain("const versesPerSlide = umVersoPorSlide ? 1 : get(scriptureSettings).versesPerSlide")
        const velho = s.slice(s.indexOf("export function getScriptureSlides("), s.indexOf("export function getScriptureSlides(") + 12000)
        expect(velho).not.toContain("% get(scriptureSettings).versesPerSlide")
        expect(velho).not.toContain("rangeIndex - get(scriptureSettings).versesPerSlide")
        // getScriptureShow repassa (sem onlyOne)
        expect(s).toContain("getScriptureSlidesNew({ biblesContent, selectedChapters, selectedVerses }, false, false, umVersoPorSlide)")
    })
    it("arrastar a Biblia para o roteiro (dropActions) tambem e um por slide", () => {
        expect(ler("../components/helpers/dropActions.ts")).toContain("getScriptureShow(biblesContent, true)")
    })
    it("'Por no culto' das marcacoes (aliancaGaveta) tambem e um por slide (aprovo 30/nov)", () => {
        const gaveta = ler("./aliancaGaveta.ts")
        expect(gaveta).toContain("getScriptureShow(m.dado, true)")
        expect(gaveta).not.toMatch(/getScriptureShow\(m\.dado\)/)
    })
    it("o tooltip do '＋ roteiro' diz que e um versiculo por slide", () => {
        expect(ler("../components/drawer/bible/Scripture.svelte")).toMatch(/title="[^"]*um versículo por slide[^"]*"[^>]*on:click=\{bibliaNoRoteiro\}/)
    })
    it("aliancaBibliaNoCulto: toda montagem para o roteiro pede um por slide", () => {
        const t = ler("./aliancaBibliaNoCulto.ts")
        // so o codigo (os comentarios citam a chamada)
        const codigo = t
            .split(/\r?\n/)
            .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
            .join("\n")
        const chamadas = codigo.match(/getScriptureShow\([^)]*\)/g) || []
        expect(chamadas).toEqual(["getScriptureShow(conteudo, true)", "getScriptureShow(conteudo, true)"])
    })
})

// ---------- o caminho de verdade (aliancaBibliaNoCulto) ----------

const NO_AR = { tabId: "bib", book: 43, chapter: 3, verse: [16] }
const VOLTA = { book: 43, chapter: 3, verses: [16], play: false }
const ref = (chapter: string, verses: (string | number)[]) => ({ book: 43, chapters: [chapter], verses: [verses] })
const versiculos36 = Array.from({ length: 36 }, (_, i) => ({ number: i + 1 }))
const MARCA = { aba: "bib", biblia: "bib", livro: 43, capitulo: "5" }
const elemCapitulo = { classList: ["chapters", "context", "#scripture_chapter"], closest: () => null }
const elemVersiculo = { classList: ["verses", "context", "#scripture_verse"], closest: () => null }
const menu = (contextElem: unknown, id = "alianca_roteiro") => bibliaNoMenu({ id, contextElem: contextElem as HTMLElement })
const toasts = () => m.newToast.mock.calls.map((c) => c[0])
/** o que a Biblia leu do store durante a montagem (o getActiveScripturesContent de verdade le livro e capitulos do activeScripture) */
let lidoPelaBiblia: any[] = []
// a selecao do operador antes do botao direito (Jo 3:16, o que esta no ar)
let anterior: any

beforeEach(() => {
    vi.useFakeTimers()
    for (const f of Object.values(m)) f.mockReset()
    lidoPelaBiblia = []
    m.motivoSemCulto.mockReturnValue(null)
    m.noAr.mockReturnValue(true)
    m.loadJsonBible.mockResolvedValue({ getBook: async () => ({ getChapter: async () => ({ data: { verses: versiculos36 } }) }) })
    m.getActiveScripturesContent.mockImplementation(async () => {
        const r = get(activeScripture).reference
        lidoPelaBiblia.push(r)
        return r ? [{ bookId: r.book, chapters: r.chapters, activeVerses: r.verses }] : null
    })
    m.getScriptureShow.mockResolvedValue({ name: "João 5" })
    m.porNoBloco.mockReturnValue({ entrou: true })
    m.escolherBloco.mockResolvedValue({ destino: BLOCO, projetoId: "culto", nome: "Palavra" })
    scriptureHistory.set([NO_AR])
    drawerTabsData.set({ scripture: { activeSubTab: "bib" } })
    scriptures.set({ bib: { name: "Biblia" } })
    activeProject.set("culto")
    anterior = { id: "bib", reference: ref("3", ["16"]) }
    activeScripture.set(anterior)
    openScripture.set(null)
})
afterEach(async () => {
    // nenhum pedido fica pela metade para o teste seguinte
    await vi.runAllTimersAsync()
    vi.useRealTimers()
})

describe("botao direito no numero do capitulo: so guarda a marca", () => {
    it("nao troca a selecao, nao abre nada e nao para o andar (Esc ou clique fora: nada a desfazer)", () => {
        marcarCapituloDoMenu(MARCA)
        expect(get(activeScripture)).toBe(anterior)
        expect(get(openScripture)).toBeNull()
        expect(bibliaEmEspera()).toBe(false)
        expect(andarEmEspera()).toBe(false)
        expect(tocarEmEspera()).toBe(false)
        expect(toasts()).toEqual([])
    })
    it("＋ sem a marca (clique fora de um numero, ou livro carregando): avisa, sem montar", () => {
        marcarCapituloDoMenu(null)
        expect(menu(elemCapitulo)).toBe(true)
        expect(toasts()).toContain(AVISO_SEM_MARCA)
        expect(m.loadJsonBible).not.toHaveBeenCalled()
    })
    it("a marca vale para um ＋ so", async () => {
        marcarCapituloDoMenu(MARCA)
        menu(elemCapitulo)
        await vi.runAllTimersAsync()
        menu(elemCapitulo)
        expect(toasts()).toContain(AVISO_SEM_MARCA)
        expect(m.porNoBloco).toHaveBeenCalledTimes(1)
    })
})

describe("＋ no capitulo: monta com o store emprestado e devolve a selecao (a gaveta nao se mexe)", () => {
    it("a Biblia le o capitulo inteiro; o andar e os envios esperam durante; no fim entra no roteiro e o store volta ao MESMO objeto", async () => {
        let durante: { espera: boolean; emprestada: boolean; inicial: unknown; andar: boolean; tocar: boolean } | null = null
        m.getScriptureShow.mockImplementation(async () => {
            durante = { espera: bibliaEmEspera(), emprestada: selecaoEmprestada(), inicial: referenciaAoMontarAGaveta(), andar: andarEmEspera(), tocar: tocarEmEspera() }
            return { name: "João 5" }
        })
        marcarCapituloDoMenu(MARCA)
        expect(menu(elemCapitulo)).toBe(true)
        await vi.runAllTimersAsync()
        expect(lidoPelaBiblia).toEqual([{ book: 43, chapters: ["5"], verses: [versiculos36.map((v) => v.number)] }])
        // a gaveta remontada no meio comeca na selecao de antes, nao no capitulo emprestado
        expect(durante).toEqual({ espera: true, emprestada: true, inicial: anterior.reference, andar: true, tocar: true })
        expect(toasts()).toContain(AVISO_TOCAR)
        expect(m.porNoBloco).toHaveBeenCalledWith([{ id: "show-novo", type: "show", name: "João 5" }], BLOCO)
        expect(get(activeScripture)).toBe(anterior)
        expect(bibliaEmEspera()).toBe(false)
        // a gaveta nunca saiu do versiculo do ar: nada a reabrir
        expect(get(openScripture)).toBeNull()
    })
    it("com a Biblia fora do ar e sem selecao antes: tambem devolve (o objeto vazio)", async () => {
        m.noAr.mockReturnValue(false)
        const vazio = {}
        activeScripture.set(vazio)
        expect(await capituloNoRoteiro(MARCA)).toBe("show-novo")
        expect(get(activeScripture)).toBe(vazio)
    })
    it("colecao: o tamanho do capitulo vem da 1a Biblia da colecao (a que o getActiveScripturesContent le primeiro)", async () => {
        scriptures.set({ col: { name: "Col", collection: { versions: ["a", "b"] } } })
        drawerTabsData.set({ scripture: { activeSubTab: "col" } })
        await capituloNoRoteiro({ ...MARCA, aba: "col", biblia: "b" })
        expect(m.loadJsonBible).toHaveBeenCalledWith("a")
        expect(m.porNoBloco).toHaveBeenCalledTimes(1)
    })
    it("capitulo que nao carrega: avisa, sem emprestar nada", async () => {
        m.loadJsonBible.mockResolvedValue(null)
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(toasts().some((t) => t.includes("não consegui ler esse capítulo"))).toBe(true)
        expect(m.getActiveScripturesContent).not.toHaveBeenCalled()
        expect(get(activeScripture)).toBe(anterior)
    })
    it("a Biblia devolveu o capitulo pela metade: recusa e devolve a selecao", async () => {
        m.getActiveScripturesContent.mockResolvedValue([{ bookId: 43, chapters: ["5"], activeVerses: [[1, 2, 3]] }])
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(toasts()).toContain(AVISO_CAPITULO_INCOMPLETO)
        expect(m.getScriptureShow).not.toHaveBeenCalled()
        expect(get(activeScripture)).toBe(anterior)
        expect(bibliaEmEspera()).toBe(false)
    })
    it("erro na montagem: avisa, registra e devolve a selecao", async () => {
        m.getScriptureShow.mockRejectedValue(new Error("quebrou"))
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(m.falhaAlta).toHaveBeenCalled()
        expect(get(activeScripture)).toBe(anterior)
        expect(bibliaEmEspera()).toBe(false)
    })
    it("sem culto: o motivo vem antes de tudo (nada carregado, nada emprestado)", async () => {
        m.motivoSemCulto.mockReturnValue("nenhum culto aberto")
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(m.loadJsonBible).not.toHaveBeenCalled()
        expect(toasts()).toContain("Não entrou no roteiro: nenhum culto aberto")
        expect(get(activeScripture)).toBe(anterior)
    })
    it("o operador escolheu outro versiculo no meio: recusa, NAO devolve (a escolha dele fica)", async () => {
        const escolha = { id: "bib", reference: ref("7", ["2"]) }
        m.getScriptureShow.mockImplementation(async () => {
            activeScripture.set(escolha)
            return { name: "João 5" }
        })
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(m.porNoBloco).not.toHaveBeenCalled()
        expect(toasts().some((t) => t.includes("mudou enquanto montava o capítulo"))).toBe(true)
        expect(get(activeScripture)).toBe(escolha)
        expect(bibliaEmEspera()).toBe(false)
    })
    it("a gaveta remontou no meio (grava um objeto igual ao anterior): recusa e o store fica com a selecao de antes", async () => {
        m.getScriptureShow.mockImplementation(async () => {
            activeScripture.set({ id: "bib", reference: referenciaAoMontarAGaveta() })
            return { name: "João 5" }
        })
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(mesmaReferencia(get(activeScripture).reference, anterior.reference)).toBe(true)
        expect(m.porNoBloco).not.toHaveBeenCalled()
    })
    it("outra aba da gaveta (outra Biblia) no meio: recusa e devolve a selecao", async () => {
        m.getScriptureShow.mockImplementation(async () => {
            drawerTabsData.set({ scripture: { activeSubTab: "outra" } })
            return { name: "João 5" }
        })
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(toasts().some((t) => t.includes("a Bíblia aberta na gaveta mudou"))).toBe(true)
        expect(m.porNoBloco).not.toHaveBeenCalled()
        expect(get(activeScripture)).toBe(anterior)
    })
    it("a aba ja era outra quando o ＋ foi escolhido: recusa antes de carregar", async () => {
        drawerTabsData.set({ scripture: { activeSubTab: "outra" } })
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(m.loadJsonBible).not.toHaveBeenCalled()
    })
    it("o culto aberto mudou no meio: nao entra, e a selecao volta", async () => {
        m.getScriptureShow.mockImplementation(async () => {
            activeProject.set("outro")
            return { name: "João 5" }
        })
        expect(await capituloNoRoteiro(MARCA)).toBeNull()
        expect(m.porNoBloco).not.toHaveBeenCalled()
        expect(get(activeScripture)).toBe(anterior)
    })
})

describe("durante a montagem do capitulo: o telao nao recebe o emprestimo", () => {
    it("'Mostrar agora' no menu dos versiculos: recusado com aviso (true = tratado, a biblioteca nao toca)", async () => {
        let recusado: boolean | null = null
        m.getScriptureShow.mockImplementation(async () => {
            recusado = menu(elemVersiculo, "alianca_agora")
            return { name: "João 5" }
        })
        await capituloNoRoteiro(MARCA)
        expect(recusado).toBe(true)
        expect(toasts()).toContain(AVISO_TOCAR)
    })
    it("'Mostrar agora' fora da espera segue para a biblioteca tocar (false)", () => {
        expect(menu(elemVersiculo, "alianca_agora")).toBe(false)
        expect(toasts()).toEqual([])
    })
    it("passos descartados: o aviso sai no maximo uma vez a cada 3 s (o remoto manda varios)", async () => {
        let soltar: (v: unknown) => void = () => {}
        m.getScriptureShow.mockImplementation(() => new Promise((r) => (soltar = r)))
        // o aviso de um teste anterior ainda conta para o limite
        vi.setSystemTime(Date.now() + INTERVALO_DO_AVISO_MS)
        void capituloNoRoteiro(MARCA)
        await vi.advanceTimersByTimeAsync(0)
        expect(andarEmEspera()).toBe(true)
        expect(andarEmEspera()).toBe(true)
        expect(toasts().filter((t) => t === AVISO_ANDAR)).toHaveLength(1)
        await vi.advanceTimersByTimeAsync(INTERVALO_DO_AVISO_MS)
        expect(andarEmEspera()).toBe(true)
        expect(toasts().filter((t) => t === AVISO_ANDAR)).toHaveLength(2)
        soltar({ name: "João 5" })
        await vi.advanceTimersByTimeAsync(0)
        expect(andarEmEspera()).toBe(false)
        expect(get(activeScripture)).toBe(anterior)
    })
    // revisao 30/nov, 4a: a seta gravou 3:17 na gaveta, o emprestimo entrou e o toque agendado achou o capitulo inteiro.
    // Recusado; na devolucao a gaveta volta ao 3:16 do ar, senao a proxima seta mandaria 3:18 e pularia o 3:17
    it("toque agendado que acha o store emprestado: recusa e, na devolucao, a gaveta volta ao versiculo do ar", async () => {
        anterior = { id: "bib", reference: ref("3", ["17"]) }
        activeScripture.set(anterior)
        let recusado: boolean | null = null
        m.getScriptureShow.mockImplementation(async () => {
            recusado = toqueNoEmprestimo()
            return { name: "João 5" }
        })
        await capituloNoRoteiro(MARCA)
        expect(recusado).toBe(true)
        expect(toasts()).toContain(AVISO_TOCAR)
        expect(get(activeScripture)).toBe(anterior)
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("sem toque recusado a gaveta nao se mexe; fora do emprestimo o toque segue", async () => {
        anterior = { id: "bib", reference: ref("3", ["17"]) }
        activeScripture.set(anterior)
        expect(toqueNoEmprestimo()).toBe(false)
        await capituloNoRoteiro(MARCA)
        expect(get(openScripture)).toBeNull()
        expect(toasts()).not.toContain(AVISO_TOCAR)
    })
    it("outro ＋ (capitulo ou versiculos) enquanto monta: recusado com aviso, um show so", async () => {
        const a = capituloNoRoteiro(MARCA)
        const b = bibliaNoRoteiro()
        await Promise.all([a, b])
        expect(toasts()).toContain(AVISO_OCUPADO)
        expect(m.porNoBloco).toHaveBeenCalledTimes(1)
    })
})

describe("vigia da montagem (Biblia por API que nunca responde)", () => {
    const nunca = () => new Promise<never>(() => {})
    it("capitulo preso no getScriptureShow: no prazo cancela, avisa, devolve a selecao e o andar volta", async () => {
        m.getScriptureShow.mockImplementationOnce(nunca)
        void capituloNoRoteiro(MARCA)
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS - 100)
        expect(bibliaEmEspera()).toBe(true)
        expect(get(activeScripture)).not.toBe(anterior)
        await vi.advanceTimersByTimeAsync(200)
        expect(bibliaEmEspera()).toBe(false)
        expect(get(activeScripture)).toBe(anterior)
        expect(toasts().some((t) => t.includes("a Bíblia não respondeu"))).toBe(true)
        expect(m.falhaAlta).toHaveBeenCalledWith("biblia-roteiro", expect.stringContaining("nao respondeu"))
        expect(m.porNoBloco).not.toHaveBeenCalled()
        expect(get(openScripture)).toBeNull()
    })
    it("capitulo preso ao carregar: o vigia cancela e a resposta atrasada NAO empresta o store depois", async () => {
        let soltar: (v: unknown) => void = () => {}
        m.loadJsonBible.mockImplementationOnce(() => new Promise((r) => (soltar = r)))
        void capituloNoRoteiro(MARCA)
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS)
        soltar({ getBook: async () => ({ getChapter: async () => ({ data: { verses: versiculos36 } }) }) })
        await vi.runAllTimersAsync()
        expect(get(activeScripture)).toBe(anterior)
        expect(bibliaEmEspera()).toBe(false)
        expect(m.getActiveScripturesContent).not.toHaveBeenCalled()
    })
    it("bibliaNoRoteiro preso: no prazo cancela; o proximo pedido monta", async () => {
        m.getActiveScripturesContent.mockImplementationOnce(nunca)
        let fim: string | null | undefined = undefined
        void bibliaNoRoteiro().then((id) => (fim = id))
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS - 1)
        expect(fim).toBeUndefined()
        await vi.advanceTimersByTimeAsync(1)
        expect(fim).toBeNull()
        expect(await bibliaNoRoteiro()).toBe("show-novo")
    })
    it("a resposta atrasada depois do vigia nao vira show nem entra no roteiro", async () => {
        let soltar: (v: unknown) => void = () => {}
        m.getScriptureShow.mockImplementationOnce(() => new Promise((r) => (soltar = r)))
        void bibliaNoRoteiro()
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS)
        soltar({ name: "João 3" })
        await vi.runAllTimersAsync()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.porNoBloco).not.toHaveBeenCalled()
    })
    it("montagem normal: o vigia nao dispara depois", async () => {
        expect(await bibliaNoRoteiro()).toBe("show-novo")
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS * 2)
        expect(m.falhaAlta).not.toHaveBeenCalled()
    })
})

describe("aprovo 3: o roteiro monta um versiculo por slide (getScriptureShow(..., true))", () => {
    it("botao '＋ roteiro' (a selecao): pede um por slide", async () => {
        activeScripture.set({ reference: ref("5", ["1", "2", "3"]) })
        expect(await bibliaNoRoteiro()).toBe("show-novo")
        expect(m.getScriptureShow).toHaveBeenCalledTimes(1)
        expect(m.getScriptureShow).toHaveBeenCalledWith([{ bookId: 43, chapters: ["5"], activeVerses: [["1", "2", "3"]] }], true)
    })
    it("＋ dos versiculos no botao direito: pede um por slide", async () => {
        expect(menu(elemVersiculo)).toBe(true)
        await vi.runAllTimersAsync()
        expect(m.getScriptureShow).toHaveBeenCalledTimes(1)
        expect(m.getScriptureShow.mock.calls[0][1]).toBe(true)
    })
    it("capitulo inteiro (botao direito no numero): pede um por slide", async () => {
        expect(await capituloNoRoteiro(MARCA)).toBe("show-novo")
        expect(m.getScriptureShow).toHaveBeenCalledTimes(1)
        expect(m.getScriptureShow.mock.calls[0][0][0].chapters).toEqual(["5"])
        expect(m.getScriptureShow.mock.calls[0][1]).toBe(true)
    })
})

describe("bibliaNoRoteiro (botao, Enter da busca, ＋ dos versiculos): a selecao do operador", () => {
    it("＋ no menu dos versiculos: a selecao entra no fim do roteiro pela porta unica", async () => {
        expect(menu(elemVersiculo)).toBe(true)
        await vi.runAllTimersAsync()
        expect(m.porNoBloco).toHaveBeenCalledWith([{ id: "show-novo", type: "show", name: "João 5" }], BLOCO)
    })
    it("outro item ou outro menu segue para quem trata (false), sem montar nada", () => {
        expect(menu({ classList: ["card", "context", "#media_card"], closest: () => null })).toBe(false)
        expect(menu({ classList: ["card", "context", "#media_card"], closest: () => null }, "alianca_agora")).toBe(false)
        expect(m.getScriptureShow).not.toHaveBeenCalled()
    })
    it("sem culto: avisa antes de montar e nao mexe na selecao", async () => {
        m.motivoSemCulto.mockReturnValue("nenhum culto aberto")
        activeScripture.set({ reference: ref("5", ["1", "2"]) })
        expect(await bibliaNoRoteiro()).toBeNull()
        expect(m.getActiveScripturesContent).not.toHaveBeenCalled()
        expect(get(openScripture)).toBeNull()
    })
    it("montou: entra no roteiro e, com a Biblia no ar, a gaveta volta ao versiculo do ar", async () => {
        activeScripture.set({ reference: ref("5", ["1", "2"]) })
        expect(await bibliaNoRoteiro()).toBe("show-novo")
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("Biblia fora do ar: a selecao fica", async () => {
        m.noAr.mockReturnValue(false)
        activeScripture.set({ reference: ref("5", ["1", "2"]) })
        await bibliaNoRoteiro()
        expect(get(openScripture)).toBeNull()
    })
    it("a selecao mudou enquanto montava: recusa e NAO descarta a selecao nova do operador", async () => {
        activeScripture.set({ reference: ref("5", ["1", "2"]) })
        m.getScriptureShow.mockImplementation(async () => {
            activeScripture.set({ reference: ref("6", ["9"]) })
            return { name: "João 5" }
        })
        expect(await bibliaNoRoteiro()).toBeNull()
        expect(m.porNoBloco).not.toHaveBeenCalled()
        expect(toasts().some((t) => t.includes("a seleção da Bíblia mudou enquanto montava"))).toBe(true)
        expect(get(openScripture)).toBeNull()
    })
    it("outra aba (outra Biblia) enquanto montava: recusa (a traducao seria a errada)", async () => {
        m.getScriptureShow.mockImplementation(async () => {
            drawerTabsData.set({ scripture: { activeSubTab: "outra" } })
            return { name: "João 3" }
        })
        expect(await bibliaNoRoteiro()).toBeNull()
        expect(m.porNoBloco).not.toHaveBeenCalled()
    })
})

describe("contrato com a gaveta (Scripture.svelte e vizinhos, fora do fecho)", () => {
    const gaveta = ler("../components/drawer/bible/Scripture.svelte")
    it("o numero do capitulo nao abre o capitulo nem seleciona no botao direito; a lista so marca", () => {
        const numero = gaveta.slice(gaveta.indexOf("{#each chapters as chapter}"), gaveta.indexOf("{/each}", gaveta.indexOf("{#each chapters as chapter}")))
        expect(numero).not.toMatch(/contextmenu/)
        expect(gaveta).toMatch(/class="chapters context #scripture_chapter" on:contextmenu\|capture=\{marcarCapitulo\}/)
    })
    it("todo playScripture direto da gaveta passa pela espera; o andar tambem", () => {
        const diretos = gaveta.match(/^\s*playScripture\(\)/gm) || []
        // so os dois de dentro de tocarDaGaveta/tocarOVersiculo
        expect(diretos).toHaveLength(2)
        expect(gaveta).toMatch(/on:click=\{tocarDaGaveta\}/)
        expect(gaveta).toMatch(/if \(andarEmEspera\(\) \|\| \$openScripture\) return/)
        expect(gaveta).toMatch(/referenciaAoMontarAGaveta\(\)/)
    })
    it("a aba (duplo clique) e a pagina da Biblia tambem esperam", () => {
        expect(ler("../components/drawer/navigation/ScriptureTabs.svelte")).toMatch(/if \(tocarEmEspera\(\)\) return\s+openScripture\.set/)
        expect(ler("../components/bible/BiblePage.svelte")).toMatch(/if \(tocarEmEspera\(\)\) return\s+playScripture\(\)/)
    })
    // revisao 30/nov, 4a: o toque agendado (setTimeout) e conferido na hora em que roda, nao na hora em que foi marcado:
    // um emprestimo que entra entre os dois mandaria o capitulo inteiro ao telao
    it("nenhum toque agendado chama playScripture direto", () => {
        expect(gaveta).not.toMatch(/setTimeout\([^)]*playScripture/)
        expect(gaveta).toMatch(/function tocarOVersiculo\(\) \{\s+if \(toqueNoEmprestimo\(\)\) return\s+playScripture\(\)/)
        expect(gaveta.match(/setTimeout\(tocarOVersiculo\)/g) || []).toHaveLength(3)
    })
    it("os botoes de criar show (ScriptureInfo, BiblePage) esperam o emprestimo", () => {
        expect(ler("../components/drawer/info/ScriptureInfo.svelte")).toMatch(/on:click=\{\(\) => \(tocarEmEspera\(\) \? null : createScriptureShow\(\)\)\}/)
        expect(ler("../components/bible/BiblePage.svelte")).toMatch(/on:click=\{\(\) => \(tocarEmEspera\(\) \? null : createScriptureShow\(\)\)\}/)
    })
})

describe("leva J: a passagem entra no bloco escolhido", () => {
    it("o botão pergunta o bloco ANTES de montar; cancelou = nada monta", async () => {
        m.escolherBloco.mockResolvedValue(null)
        expect(await bibliaNoRoteiro()).toBeNull()
        expect(m.getActiveScripturesContent).not.toHaveBeenCalled()
        expect(m.porNoBloco).not.toHaveBeenCalled()
    })
    it("o evento do clique não conta como bloco (pergunta)", async () => {
        expect(await bibliaNoRoteiro(new Event("click"))).toBe("show-novo")
        expect(m.escolherBloco).toHaveBeenCalledTimes(1)
        expect(m.porNoBloco).toHaveBeenCalledWith([{ id: "show-novo", type: "show", name: "João 5" }], BLOCO)
    })
    it("sem culto: avisa e não pergunta", async () => {
        m.motivoSemCulto.mockReturnValue("abra um culto primeiro")
        expect(await bibliaNoRoteiro()).toBeNull()
        expect(m.escolherBloco).not.toHaveBeenCalled()
        expect(toasts()).toContain("Não entrou no roteiro: abra um culto primeiro")
    })
    it("submenu do botão direito: o bloco já vem, sem seletor", async () => {
        const outro = { cabecalhoId: "b9" }
        expect(bibliaNoBloco(elemVersiculo as any, outro)).toBe(true)
        await vi.runAllTimersAsync()
        expect(m.escolherBloco).not.toHaveBeenCalled()
        expect(m.porNoBloco).toHaveBeenCalledWith([{ id: "show-novo", type: "show", name: "João 5" }], outro)
    })
    it("submenu fora da Bíblia: não é daqui", () => {
        expect(bibliaNoBloco({ classList: ["context", "#media_card"], closest: () => null } as any, BLOCO)).toBe(false)
    })
})
