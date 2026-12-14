import { describe, expect, it } from "vitest"
import type { ProjectShowRef } from "../../types/Projects"
import { ehBloco, ehSecao, foraDoRoteiro, ordemDoSirvoNoProjeto, posicaoDoNovoBloco } from "./aliancaRoteiroBlocosLogica"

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
