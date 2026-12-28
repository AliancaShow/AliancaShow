import { describe, expect, it } from "vitest"
import type { ProjectShowRef } from "../../types/Projects"
import { destinoDoBloco, porBlocoEm, andarNaLista, blocosDoMenu, ehBloco, ehSecao, foraDoRoteiro, ordemDoSirvoNoProjeto, posicaoDoNovoBloco, preSelecao, SEM_BLOCOS } from "./aliancaRoteiroBlocosLogica"

const sec = (id: string): ProjectShowRef => ({ id, type: "section", name: id }) as any
const cab = (b: string) => sec("sirvo_" + b)
const lap = (b: string) => sec("sirvo_x_" + b)
const fim = () => sec("sirvo_fim")
const aviso = (id: string): ProjectShowRef => ({ id, type: "section", name: "⚠ Falta criar: X", data: { sirvoFalta: "criar", sirvoMusica: "r" + id } }) as any
const it_ = (id: string): ProjectShowRef => ({ id, type: "show" }) as any
const mapa = (m: Map<number, string>) => Object.fromEntries(m)

describe("o que é bloco", () => {
    it("aviso de música não é seção; rodapé e lápide são seção mas não bloco", () => {
        expect(ehSecao(aviso("a"))).toBe(false)
        expect(ehSecao(fim())).toBe(true)
        expect(ehBloco(fim())).toBe(false)
        expect(ehBloco(lap("a"))).toBe(false)
        expect(ehBloco(cab("a"))).toBe(true)
        expect(ehBloco(sec("op"))).toBe(true)
        expect(ehBloco(it_("x"))).toBe(false)
    })
})

describe("foraDoRoteiro (o ⚠)", () => {
    it("solto antes do 1º bloco e abaixo do rodapé; dentro de bloco não", () => {
        const l = [it_("a"), cab("louvor"), it_("b"), fim(), it_("c")]
        expect(mapa(foraDoRoteiro(l))).toEqual({ 0: "solto", 4: "depois" })
    })
    it("culto ligado só com o rodapé: nada acima acusa (não há bloco); abaixo dele acusa", () => {
        expect(mapa(foraDoRoteiro([it_("a"), it_("b"), fim(), it_("c")]))).toEqual({ 3: "depois" })
    })
    it("lápide no meio: os itens dela ganham o texto da lápide; o bloco seguinte corta", () => {
        const l = [cab("a"), it_("1"), lap("b"), it_("2"), cab("c"), it_("3"), fim()]
        expect(mapa(foraDoRoteiro(l))).toEqual({ 3: "lapide" })
    })
    it("lápide que desceu para depois do rodapé: vale a lápide", () => {
        const l = [cab("a"), fim(), it_("1"), lap("b"), it_("2")]
        expect(mapa(foraDoRoteiro(l))).toEqual({ 2: "depois", 4: "lapide" })
    })
    it("aviso como primeira linha não conta nem leva ⚠", () => {
        const l = [aviso("1"), it_("a"), cab("louvor"), it_("b")]
        expect(mapa(foraDoRoteiro(l))).toEqual({ 1: "solto" })
    })
    it("sem Sirvo: seção no fim faz os de cima ficarem soltos", () => {
        expect(mapa(foraDoRoteiro([it_("a"), it_("b"), sec("ofertas")]))).toEqual({ 0: "solto", 1: "solto" })
    })
    it("culto sem nenhuma seção: nada", () => {
        expect(foraDoRoteiro([it_("a"), it_("b")]).size).toBe(0)
    })
    it("seção do operador depois do rodapé continua fora", () => {
        expect(mapa(foraDoRoteiro([cab("a"), fim(), sec("op"), it_("x")]))).toEqual({ 3: "depois" })
    })
})

describe("posicaoDoNovoBloco", () => {
    const l = [it_("solto"), cab("a"), it_("1"), sec("op"), it_("2"), cab("b"), aviso("3"), it_("4"), fim(), it_("cauda")]
    it("sem posição: antes do rodapé", () => expect(posicaoDoNovoBloco(l)).toBe(8))
    it("sem rodapé: no fim", () => expect(posicaoDoNovoBloco([cab("a"), it_("1")])).toBe(2))
    it("no rodapé ou abaixo dele: antes do rodapé", () => {
        expect(posicaoDoNovoBloco(l, 8)).toBe(8)
        expect(posicaoDoNovoBloco(l, 9)).toBe(8)
    })
    it("item solto do começo: antes da primeira seção", () => expect(posicaoDoNovoBloco(l, 0)).toBe(1))
    it("cabeçalho ou item: depois da seção dele (o aviso não abre seção)", () => {
        expect(posicaoDoNovoBloco(l, 1)).toBe(3)
        expect(posicaoDoNovoBloco(l, 2)).toBe(3)
        expect(posicaoDoNovoBloco(l, 4)).toBe(5)
        expect(posicaoDoNovoBloco(l, 6)).toBe(8)
        expect(posicaoDoNovoBloco(l, 7)).toBe(8)
    })
    it("posição inválida: como sem posição", () => expect(posicaoDoNovoBloco(l, 99)).toBe(8))
    it("lista vazia: 0", () => expect(posicaoDoNovoBloco([])).toBe(0))
})

describe("ordemDoSirvoNoProjeto", () => {
    it("só os cabeçalhos do Sirvo, na ordem do projeto", () => {
        expect(ordemDoSirvoNoProjeto([it_("a"), cab("b"), sec("op"), lap("c"), cab("a"), fim()])).toEqual(["b", "a"])
    })
})

describe("blocosDoMenu e preSelecao (leva J, fatia 2)", () => {
    it("tira rodapé, lápide e aviso; marca no ar e só no Show; nome repetido ganha a hora", () => {
        const l = [cab("a"), it_("1"), aviso("2"), lap("b"), sec("op"), { id: "x1", type: "section", name: "Louvor", data: { time: "19:30" } } as any, { id: "x2", type: "section", name: "louvor" } as any, fim()]
        l[0].name = "Abertura"
        const r = blocosDoMenu(l, { blocoNoAr: "a", ligado: true })
        expect(r.map((o) => o.rotulo)).toEqual(["Abertura · no ar", "op · só no Show", "Louvor · só no Show · 19:30", "louvor · só no Show · 2º"])
        expect(r.map((o) => o.cabecalhoId)).toEqual(["sirvo_a", "op", "x1", "x2"])
        expect(preSelecao(r)).toBe(0)
        expect(preSelecao(r, "op")).toBe(1)
        // nome que se repete: não adivinha; cai no bloco no ar
        expect(preSelecao(r, "LOUVOR")).toBe(0)
    })
    it("culto sem blocos: uma linha só, marcada", () => {
        const r = blocosDoMenu([it_("a"), fim()])
        expect(r).toEqual([{ cabecalhoId: null, indice: -1, nome: SEM_BLOCOS, rotulo: SEM_BLOCOS, noAr: false, soNoShow: false }])
        expect(preSelecao(r)).toBe(0)
    })
    it("leva K (B2.3): semPreSelecao = nada marcado, nem com uma linha só, nem com bloco no ar ou nome igual", () => {
        expect(preSelecao(blocosDoMenu([it_("a"), fim()]), null, true)).toBeNull()
        expect(preSelecao(blocosDoMenu([sec("a")]), null, true)).toBeNull()
        expect(preSelecao(blocosDoMenu([cab("a"), sec("op")], { blocoNoAr: "a" }), "op", true)).toBeNull()
    })
    it("sem bloco no ar e sem nome: nenhuma marcada", () => {
        expect(preSelecao(blocosDoMenu([sec("a"), sec("b")]))).toBeNull()
    })
    it("andar na lista", () => {
        expect(andarNaLista(null, "ArrowDown", 3)).toBe(0)
        expect(andarNaLista(null, "ArrowUp", 3)).toBe(2)
        expect(andarNaLista(2, "ArrowDown", 3)).toBe(2)
        expect(andarNaLista(1, "Home", 3)).toBe(0)
        expect(andarNaLista(1, "End", 3)).toBe(2)
        expect(andarNaLista(1, "Enter", 3)).toBeNull()
        expect(andarNaLista(null, "ArrowDown", 0)).toBeNull()
    })
})

describe("leva 45: arrastar o bloco criado a mao", () => {
    const S = (id: string, data?: any): any => ({ id, type: "section", name: id, data })
    const I = (id: string): any => ({ id, type: "show" })
    const RODAPE = S("sirvo_fim")
    // 0 louvor · 1 m1 · 2 aviso de musica · 3 palavra · 4 minha · 5 x1 · 6 rodape · 7 solto
    const l = [S("sirvo_louvor"), I("m1"), S("aviso", { sirvoFalta: true }), S("sirvo_palavra"), S("minha"), I("x1"), RODAPE, I("solto")]
    const ids = (r: any[]) => r.map((i) => i.id).join(" ")
    it("solto em cima do Louvor (o primeiro): vai para antes, inteiro, e o conteudo do Louvor continua no Louvor", () => {
        for (const metade of [false, true]) {
            const pos = destinoDoBloco(l, 4, 0, metade)
            expect(pos).toBe(0)
            expect(ids(porBlocoEm(l, 4, pos!))).toBe("minha x1 sirvo_louvor m1 aviso sirvo_palavra sirvo_fim solto")
        }
    })
    it("solto num item do Louvor: vai para depois do Louvor, nunca para dentro", () => {
        for (const sobre of [1, 2]) expect(destinoDoBloco(l, 4, sobre)).toBe(3)
    })
    it("descendo: em cima da metade de baixo passa o bloco; nunca passa do rodape", () => {
        const topo = porBlocoEm(l, 4, 0) // minha x1 louvor m1 aviso palavra fim solto
        expect(destinoDoBloco(topo, 0, 2, false)).toBeNull()
        expect(ids(porBlocoEm(topo, 0, destinoDoBloco(topo, 0, 2, true)!))).toBe("sirvo_louvor m1 aviso minha x1 sirvo_palavra sirvo_fim solto")
        for (const sobre of [6, 7, null]) expect(ids(porBlocoEm(topo, 0, destinoDoBloco(topo, 0, sobre)!))).toBe("sirvo_louvor m1 aviso sirvo_palavra minha x1 sirvo_fim solto")
    })
    it("em cima dele mesmo nao muda; bloco do Sirvo e rodape nao andam aqui", () => {
        for (const sobre of [4, 5]) expect(destinoDoBloco(l, 4, sobre)).toBeNull()
        expect(destinoDoBloco(l, 0, 5)).toBeNull()
        expect(destinoDoBloco(l, 6, 0)).toBeNull()
    })
})
