// Leva K, parte B (B2/B6): a conta pura do show novo que pergunta o bloco (aliancaShowNovoNoBlocoLogica)
import { describe, expect, it } from "vitest"
import { conferirAntesDeAbrir, depoisDoSeletor, FilaDePedidos, textoFechou, textoJanelaAlheia, textoOutraJanela, textoReabrir } from "./aliancaShowNovoNoBlocoLogica"

const p = { id: "s1", nome: "Grande é o Senhor", projetoId: "culto1" }
const ok = { popup: null, projetoAberto: "culto1", showExiste: true }

describe("a conferência única antes de abrir", () => {
    it("tudo certo: abre", () => {
        expect(conferirAntesDeAbrir(p, ok)).toEqual({ abrir: true })
    })
    it("popup alheio aberto: falha ALTA na hora, com o caminho certo", () => {
        const c = conferirAntesDeAbrir(p, { ...ok, popup: "settings" })
        expect(c).toEqual({ abrir: false, alto: true, texto: textoJanelaAlheia(p) })
        expect(textoJanelaAlheia(p)).toBe('"Grande é o Senhor" foi criado na biblioteca e NÃO entrou no roteiro: feche a janela e use botão direito → Adicionar ao roteiro')
    })
    it("um seletor de outra porta aberto (confirm) também é janela alheia", () => {
        expect(conferirAntesDeAbrir(p, { ...ok, popup: "confirm" })).toMatchObject({ abrir: false, alto: true })
    })
    it("culto trocado (ou nenhum aberto): recusa com aviso, sem falha alta", () => {
        expect(conferirAntesDeAbrir(p, { ...ok, projetoAberto: "culto2" })).toMatchObject({ abrir: false, alto: false })
        expect(conferirAntesDeAbrir(p, { ...ok, projetoAberto: null })).toMatchObject({ abrir: false, alto: false })
        expect((conferirAntesDeAbrir(p, { ...ok, projetoAberto: "culto2" }) as any).texto).toMatch(/culto aberto mudou/)
    })
    it("show sumido (apagado ou desfeito): aviso, mesmo com janela aberta (não diz que foi criado)", () => {
        const c = conferirAntesDeAbrir(p, { popup: "settings", projetoAberto: "culto2", showExiste: false }) as any
        expect(c.abrir).toBe(false)
        expect(c.alto).toBe(false)
        expect(c.texto).toMatch(/não está mais na biblioteca/)
    })
    it("show sem nome: o texto não fica vazio", () => {
        expect(textoFechou({ ...p, nome: "  " })).toBe('"Show sem nome" ficou só na biblioteca (não entrou no roteiro)')
    })
})

describe("depois do seletor", () => {
    it("escolheu: põe no bloco", () => {
        expect(depoisDoSeletor(p, "escolheu", false)).toEqual({ acao: "porNoBloco" })
        expect(depoisDoSeletor(p, "escolheu", true)).toEqual({ acao: "porNoBloco" })
    })
    it("fechou com pedido na mesma tarefa (o activePopup.set(null) de um criador): reabre", () => {
        expect(depoisDoSeletor(p, "fechou", true)).toEqual({ acao: "reabrir", texto: textoReabrir })
    })
    it("fechou sozinho (Esc, clique fora): cancelou, só biblioteca, sem falha alta", () => {
        expect(depoisDoSeletor(p, "fechou", false)).toEqual({ acao: "biblioteca", alto: false, texto: textoFechou(p) })
    })
    it("outraJanela: falha alta, show na biblioteca (com ou sem pedido)", () => {
        expect(depoisDoSeletor(p, "outraJanela", false)).toEqual({ acao: "biblioteca", alto: true, texto: textoOutraJanela(p) })
        expect(depoisDoSeletor(p, "outraJanela", true)).toMatchObject({ acao: "biblioteca", alto: true })
    })
    it("naoAbriu: nada (quem abriu já disse o motivo)", () => {
        expect(depoisDoSeletor(p, "naoAbriu", true)).toEqual({ acao: "nada" })
    })
})

describe("fila FIFO", () => {
    it("um por vez, na ordem; o fechado por outra janela volta na frente", () => {
        const f = new FilaDePedidos()
        const a = { ...p, id: "a" }
        const b = { ...p, id: "b" }
        const c = { ...p, id: "c" }
        f.entrar(a)
        f.entrar(b)
        expect(f.proximo()).toBe(a)
        f.entrar(c)
        f.voltarAFrente(a)
        expect([f.proximo(), f.proximo(), f.proximo(), f.proximo()]).toEqual([a, b, c, null])
        expect(f.tamanho).toBe(0)
    })
})
