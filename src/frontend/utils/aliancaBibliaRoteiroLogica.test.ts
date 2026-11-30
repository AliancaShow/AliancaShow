import { get } from "svelte/store"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NOVOS, REMOVIDOS } from "../components/context/aliancaMenusBibliotecaLayouts"
import { AVISO_CARREGANDO, classeDoMenu, faltaNoCapitulo, mesmaReferencia, pedidoDaBibliaNoMenu, voltaParaONoAr } from "./aliancaBibliaRoteiroLogica"

// o caminho de verdade (aliancaBibliaNoCulto) com as pontas trocadas: o culto, a montagem da Biblia, a porta do roteiro e a saida
const m = vi.hoisted(() => ({
    motivoSemCulto: vi.fn<() => string | null>(),
    getActiveScripturesContent: vi.fn(),
    getScriptureShow: vi.fn(),
    porNoFimDoRoteiro: vi.fn(),
    noAr: vi.fn(() => true),
    newToast: vi.fn(),
    triggerFunction: vi.fn(),
    history: vi.fn(),
    falhaAlta: vi.fn(),
    gravarNoDisco: vi.fn()
}))
vi.mock("../stores", async () => {
    const { writable: w } = await import("svelte/store")
    return {
        activeProject: w<string | null>("culto"),
        activeScripture: w<any>({}),
        activeTriggerFunction: w(""),
        contextActive: w(false),
        drawerTabsData: w<any>({ scripture: { activeSubTab: "bib" } }),
        openScripture: w<any>(null),
        scriptureHistory: w<any[]>([])
    }
})
vi.mock("../components/drawer/bible/scripture", () => ({ getActiveScripturesContent: m.getActiveScripturesContent, getScriptureShow: m.getScriptureShow }))
vi.mock("../components/helpers/history", () => ({ history: m.history }))
vi.mock("./common", () => ({ newToast: m.newToast, triggerFunction: m.triggerFunction }))
vi.mock("./aliancaBibliaSetas", () => ({ bibliaNaSaidaDeLeitura: m.noAr }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: m.falhaAlta }))
vi.mock("./aliancaGaveta", () => ({ motivoSemCulto: m.motivoSemCulto }))
vi.mock("./aliancaGravarShow", () => ({ gravarNoDisco: m.gravarNoDisco }))
vi.mock("./aliancaPortaRoteiro", () => ({ porNoFimDoRoteiro: m.porNoFimDoRoteiro }))
vi.mock("uid", () => ({ uid: () => "show-novo" }))

import { activeScripture, activeTriggerFunction, contextActive, openScripture, scriptureHistory } from "../stores"
import { PRAZO_DA_MONTAGEM_MS, bibliaEmEspera, bibliaNoMenu, bibliaNoRoteiro, marcarCapituloDoMenu } from "./aliancaBibliaNoCulto"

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

// ---------- o caminho de verdade (aliancaBibliaNoCulto) ----------

const NO_AR = { tabId: "bib", book: 43, chapter: 3, verse: [16] }
const VOLTA = { book: 43, chapter: 3, verses: [16], play: false }
const ref = (chapter: string, verses: string[]) => ({ book: 43, chapters: [chapter], verses: [verses] })
const elemCapitulo = (naTela: string[]) => ({
    classList: ["chapters", "context", "#scripture_chapter"],
    closest: () => ({ querySelectorAll: () => naTela.map((id) => ({ id })) })
})
/** a lista de capitulos do botao direito: a gaveta dela mostra os versiculos do capitulo */
const listaDeCapitulos = (naTela: string[]) => ({ closest: () => ({ querySelectorAll: () => naTela.map((id) => ({ id })) }) as unknown as ParentNode })
const elemVersiculo = { classList: ["verses", "context", "#scripture_verse"], closest: () => null }
const menu = (contextElem: unknown) => bibliaNoMenu({ id: "alianca_roteiro", contextElem: contextElem as HTMLElement })
const toasts = () => m.newToast.mock.calls.map((c) => c[0])

/** o botao direito no numero do capitulo: a marca (captura), o FreeShow seleciona o capitulo inteiro e o menu abre */
function botaoDireitoNoCapitulo(capitulo: string, versiculos = joao3) {
    marcarCapituloDoMenu(capitulo, listaDeCapitulos(versiculos))
    activeScripture.set({ reference: ref(capitulo, versiculos) })
    contextActive.set(true)
}

beforeEach(() => {
    vi.useFakeTimers()
    for (const f of Object.values(m)) f.mockReset()
    m.motivoSemCulto.mockReturnValue(null)
    m.noAr.mockReturnValue(true)
    m.getActiveScripturesContent.mockResolvedValue([{ activeVerses: [["16"]] }])
    m.getScriptureShow.mockResolvedValue({ name: "João 3" })
    m.porNoFimDoRoteiro.mockReturnValue({ entrou: true })
    scriptureHistory.set([NO_AR])
    activeScripture.set({ reference: ref("3", ["16"]) })
    openScripture.set(null)
})
afterEach(async () => {
    // nenhum pedido fica pela metade para o teste seguinte
    contextActive.set(false)
    await vi.runAllTimersAsync()
    vi.useRealTimers()
})

describe("bibliaNoMenu: o que e da Biblia", () => {
    it("outro item ou outro menu segue para quem trata (false), sem montar nada", () => {
        expect(bibliaNoMenu({ id: "alianca_agora", contextElem: elemVersiculo as any })).toBe(false)
        expect(menu({ classList: ["card", "context", "#media_card"], closest: () => null })).toBe(false)
        expect(m.getScriptureShow).not.toHaveBeenCalled()
    })
    it("＋ nos versiculos: a selecao entra no fim do roteiro pela porta unica", async () => {
        expect(menu(elemVersiculo)).toBe(true)
        await vi.runAllTimersAsync()
        expect(m.porNoFimDoRoteiro).toHaveBeenCalledWith([{ id: "show-novo", type: "show", name: "João 3" }])
    })
})

describe("vigia da montagem (Biblia por API que nunca responde)", () => {
    const nunca = () => new Promise<never>(() => {})
    it("bibliaNoRoteiro preso: no prazo (10 s) cancela, avisa e registra; o proximo pedido monta", async () => {
        m.getActiveScripturesContent.mockImplementationOnce(nunca)
        let fim: string | null | undefined = undefined
        void bibliaNoRoteiro().then((id) => (fim = id))
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS - 1)
        expect(fim).toBeUndefined()
        await vi.advanceTimersByTimeAsync(1)
        expect(fim).toBeNull()
        expect(toasts().some((t) => t.includes("a Bíblia não respondeu"))).toBe(true)
        expect(m.falhaAlta).toHaveBeenCalledWith("biblia-roteiro", expect.stringContaining("nao respondeu"))
        // nao ficou "ocupado" para sempre
        expect(await bibliaNoRoteiro()).toBe("show-novo")
    })
    it("pedido do capitulo preso no getScriptureShow: o andar volta a andar no prazo e a gaveta volta ao ar", async () => {
        m.getScriptureShow.mockImplementationOnce(nunca)
        botaoDireitoNoCapitulo("5")
        menu(elemCapitulo(joao3))
        contextActive.set(false)
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS - 100)
        expect(bibliaEmEspera()).toBe(true)
        await vi.advanceTimersByTimeAsync(200)
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
        expect(m.porNoFimDoRoteiro).not.toHaveBeenCalled()
    })
    it("a resposta atrasada da Biblia depois do vigia nao vira show nem entra no roteiro", async () => {
        let soltar: (v: unknown) => void = () => {}
        m.getScriptureShow.mockImplementationOnce(() => new Promise((r) => (soltar = r)))
        void bibliaNoRoteiro()
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS)
        soltar({ name: "João 3" })
        await vi.runAllTimersAsync()
        expect(m.history).not.toHaveBeenCalled()
        expect(m.porNoFimDoRoteiro).not.toHaveBeenCalled()
    })
    it("montagem normal: o vigia nao dispara depois", async () => {
        expect(await bibliaNoRoteiro()).toBe("show-novo")
        await vi.advanceTimersByTimeAsync(PRAZO_DA_MONTAGEM_MS * 2)
        expect(m.falhaAlta).not.toHaveBeenCalled()
    })
})

describe("bibliaNoRoteiro (botao, Enter da busca)", () => {
    it("sem culto: avisa antes de montar e nao mexe na selecao", async () => {
        m.motivoSemCulto.mockReturnValue("nenhum culto aberto")
        activeScripture.set({ reference: ref("5", ["1", "2"]) })
        expect(await bibliaNoRoteiro()).toBeNull()
        expect(m.getActiveScripturesContent).not.toHaveBeenCalled()
        expect(m.porNoFimDoRoteiro).not.toHaveBeenCalled()
        expect(toasts()).toContain("Não entrou no roteiro: nenhum culto aberto")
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
        expect(m.porNoFimDoRoteiro).not.toHaveBeenCalled()
        expect(toasts().some((t) => t.includes("a seleção da Bíblia mudou enquanto montava"))).toBe(true)
        expect(get(openScripture)).toBeNull()
    })
    it("clique repetido enquanto monta: um show so", async () => {
        const a = bibliaNoRoteiro()
        const b = bibliaNoRoteiro()
        await Promise.all([a, b])
        expect(m.getScriptureShow).toHaveBeenCalledTimes(1)
        expect(m.porNoFimDoRoteiro).toHaveBeenCalledTimes(1)
    })
})

describe("botao direito no capitulo com a Biblia no ar (o telao nao pode receber o capitulo seguinte)", () => {
    it("menu fechado sem o ＋ (Esc, clique fora): o andar fica parado com o menu aberto e a gaveta volta ao versiculo do ar ao fechar", async () => {
        botaoDireitoNoCapitulo("5")
        expect(bibliaEmEspera()).toBe(true)
        contextActive.set(false)
        // um tique para decidir (o clique que fechou pode ser a escolha do operador): o andar segue parado ate la
        expect(bibliaEmEspera()).toBe(true)
        expect(get(openScripture)).toBeNull()
        await vi.advanceTimersByTimeAsync(0)
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
        expect(m.getScriptureShow).not.toHaveBeenCalled()
    })
    it("o menu fecha com o clique num versiculo (5:3): a escolha do operador fica, nada volta ao ar", async () => {
        botaoDireitoNoCapitulo("5")
        // o mousedown/click do versiculo troca a selecao ANTES de o window fechar o menu
        activeScripture.set({ reference: ref("5", ["3"]) })
        contextActive.set(false)
        await vi.runAllTimersAsync()
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toBeNull()
    })
    it("o menu fecha com o clique noutro capitulo: a selecao nova fica", async () => {
        botaoDireitoNoCapitulo("5")
        activeScripture.set({ reference: ref("6", ["1"]) })
        contextActive.set(false)
        await vi.runAllTimersAsync()
        expect(get(openScripture)).toBeNull()
    })
    it("duplo clique no versiculo com o menu aberto: o versiculo vai ao ar e a gaveta NAO reabre o versiculo antigo depois", async () => {
        botaoDireitoNoCapitulo("5")
        activeScripture.set({ reference: ref("5", ["3"]) })
        contextActive.set(false)
        // o duplo clique toca 5:3 (o historico do envio passa a ser 5:3)
        scriptureHistory.set([NO_AR, { tabId: "bib", book: 43, chapter: 5, verse: ["3"] }])
        await vi.runAllTimersAsync()
        expect(get(openScripture)).toBeNull()
    })
    it("'Selecionar tudo' escolhido no menu: e o capitulo inteiro, mas e escolha do operador; nada volta ao ar", async () => {
        botaoDireitoNoCapitulo("5")
        activeTriggerFunction.set("scripture_selectAll") // o que o triggerFunction do "Selecionar tudo" faz
        activeTriggerFunction.set("")
        contextActive.set(false)
        await vi.runAllTimersAsync()
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toBeNull()
    })
    it("'Mostrar agora' escolhido no menu dos versiculos: escolha do operador, nada volta ao ar", async () => {
        botaoDireitoNoCapitulo("5")
        expect(bibliaNoMenu({ id: "alianca_agora", contextElem: elemVersiculo as any })).toBe(false) // segue para a biblioteca tocar
        contextActive.set(false)
        await vi.runAllTimersAsync()
        expect(get(openScripture)).toBeNull()
    })
    it("um botao direito novo antes da decisao: a decisao antiga nao mexe na gaveta", async () => {
        botaoDireitoNoCapitulo("5")
        contextActive.set(false)
        botaoDireitoNoCapitulo("6")
        await vi.advanceTimersByTimeAsync(0)
        expect(get(openScripture)).toBeNull()
        expect(bibliaEmEspera()).toBe(true)
    })
    it("o menu nem abriu: tambem volta (nada vai fecha-lo)", async () => {
        marcarCapituloDoMenu("5", listaDeCapitulos(joao3))
        activeScripture.set({ reference: ref("5", joao3) })
        expect(bibliaEmEspera()).toBe(true)
        await vi.runAllTimersAsync()
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("botao direito fora de um numero: o FreeShow nao troca a selecao, nada a esperar", () => {
        marcarCapituloDoMenu(null)
        expect(bibliaEmEspera()).toBe(false)
    })
    it("＋ no capitulo: o andar segue parado durante a conferencia e a montagem; o capitulo entra e a gaveta volta ao ar", async () => {
        botaoDireitoNoCapitulo("5")
        expect(menu(elemCapitulo(joao3))).toBe(true)
        contextActive.set(false) // o ContextItem fecha depois da acao: nao e "fechou sem o ＋"
        expect(get(openScripture)).toBeNull()
        expect(bibliaEmEspera()).toBe(true)
        expect(m.triggerFunction).toHaveBeenCalledWith("scripture_selectAll")
        await vi.runAllTimersAsync()
        expect(m.porNoFimDoRoteiro).toHaveBeenCalledTimes(1)
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("o capitulo vem do numero clicado, nao do ativo: o clicado ainda carregando vira aviso e volta ao ar", async () => {
        marcarCapituloDoMenu("6")
        activeScripture.set({ reference: ref("5", joao3) })
        contextActive.set(true)
        menu(elemCapitulo(joao3))
        await vi.runAllTimersAsync()
        expect(m.getScriptureShow).not.toHaveBeenCalled()
        expect(toasts()).toContain(AVISO_CARREGANDO)
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("sem culto: o motivo vem antes do selectAll e da montagem, e a gaveta volta ao ar", () => {
        m.motivoSemCulto.mockReturnValue("nenhum culto aberto")
        botaoDireitoNoCapitulo("5")
        menu(elemCapitulo(joao3))
        expect(m.triggerFunction).not.toHaveBeenCalled()
        expect(m.getActiveScripturesContent).not.toHaveBeenCalled()
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("＋ sem a marca do numero: avisa, sem montar", () => {
        contextActive.set(true)
        menu(elemCapitulo(joao3))
        expect(toasts()).toContain("Clique com o botão direito em cima do número do capítulo")
        expect(m.triggerFunction).not.toHaveBeenCalled()
    })
    it("＋ dos versiculos com o capitulo inteiro selecionado pelo botao direito: monta e volta ao ar", async () => {
        botaoDireitoNoCapitulo("5")
        menu(elemVersiculo)
        expect(bibliaEmEspera()).toBe(true)
        await vi.runAllTimersAsync()
        expect(m.porNoFimDoRoteiro).toHaveBeenCalledTimes(1)
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toEqual(VOLTA)
    })
    it("a selecao mudou enquanto o capitulo montava: a nova fica", async () => {
        botaoDireitoNoCapitulo("5")
        m.getScriptureShow.mockImplementation(async () => {
            activeScripture.set({ reference: ref("7", ["2"]) })
            return { name: "João 5" }
        })
        menu(elemCapitulo(joao3))
        await vi.runAllTimersAsync()
        expect(m.porNoFimDoRoteiro).not.toHaveBeenCalled()
        expect(bibliaEmEspera()).toBe(false)
        expect(get(openScripture)).toBeNull()
    })
})
