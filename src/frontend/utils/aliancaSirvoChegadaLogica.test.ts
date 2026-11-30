import { describe, expect, it } from "vitest"
import { itensQueChegaram, nomeDaChegada, nomeNoAviso, textoDaChegada } from "./aliancaSirvoChegadaLogica"
import { desejadoDe, idDoRascunho, itemDe } from "./aliancaSirvoMusicas"
import { itemDoMaterial } from "./aliancaSirvoMaterialConta"

const show = (id: string) => ({ id, type: "show" as const })
const midia = (id: string, name?: string) => ({ id, type: "video" as const, ...(name ? { name } : {}) })
const secao = (id: string, name?: string) => ({ id, type: "section" as const, ...(name ? { name } : {}) })

// itens como a reconciliacao do Sirvo os cria (marca = id da linha no Sirvo)
const marcado = (showId: string, linha: string) => itemDe({ rmId: linha, tipo: "show", showId })
const aviso = (linha: string, nome: string) => itemDe({ rmId: linha, tipo: "aviso", nome })
const ctx = (existe: string[], rascunho: string[] = [], ligacoes: { [k: string]: string } = {}) => ({ existe: (id: string) => existe.includes(id), rascunho: (id: string) => rascunho.includes(id), ligacoes })
const material = (arquivo: string, versao: string, caminho: string, nome = "Video") => itemDoMaterial({ id: versao, arquivo_id: arquivo, caminho, nome, tipo: "video" })

describe("o que chegou numa passada do Sirvo: sem marca", () => {
    it("item novo chega; mover nao e chegada", () => {
        expect(itensQueChegaram([show("a"), show("b")], [show("b"), show("a"), midia("C:/m/v.mp4")])).toEqual([midia("C:/m/v.mp4")])
    })
    it("a mesma musica num segundo bloco conta como chegada (por exemplar)", () => {
        expect(itensQueChegaram([show("a")], [show("a"), show("a")])).toEqual([show("a")])
    })
    it("cabecalho, lapide e rodape do Sirvo e secoes do operador nunca contam; nada mudou = nada chegou", () => {
        expect(itensQueChegaram([show("a")], [secao("sirvo_b1"), secao("sirvo_x_b2"), show("a"), secao("sirvo_fim"), secao("op1", "Oferta")])).toEqual([])
        expect(itensQueChegaram([show("a")], [show("a")])).toEqual([])
    })
    it("so remocao = nada chegou", () => {
        expect(itensQueChegaram([show("a"), show("b"), midia("C:/m/v.mp4")], [show("a")])).toEqual([])
        expect(itensQueChegaram([show("a")], [])).toEqual([])
    })
    it("entradas e listas nulas nao quebram", () => {
        expect(itensQueChegaram(null, undefined)).toEqual([])
        expect(itensQueChegaram(undefined, [null, show("a"), undefined])).toEqual([show("a")])
        expect(itensQueChegaram([null, show("a"), undefined], null)).toEqual([])
        expect(itensQueChegaram([show("a")], [null, show("a"), { id: "", type: "show" } as any])).toEqual([])
    })
    it("varias chegadas na ordem de depois", () => {
        const depois = [midia("C:/m/z.mp4"), show("a"), show("c"), secao("sirvo_b1"), show("b"), midia("C:/m/y.jpg")]
        expect(itensQueChegaram([show("a")], depois)).toEqual([midia("C:/m/z.mp4"), show("c"), show("b"), midia("C:/m/y.jpg")])
    })
    it("a copia que perdeu a marca repetida nao e chegada", () => {
        const antes = [marcado("a", "L1"), marcado("a", "L1")]
        expect(itensQueChegaram(antes, [marcado("a", "L1"), show("a")])).toEqual([])
    })
})

describe("o que chegou: musica do Sirvo (pela marca da linha)", () => {
    it("musica nova que falta no PC chega como aviso, com o nome da musica", () => {
        const a = itemDe(desejadoDe({ id: "L9", show_id: null, nome: "Grande é o Senhor", ordem: 1 }, ctx([])))
        const r = itensQueChegaram([marcado("a", "L1")], [marcado("a", "L1"), a])
        expect(r).toEqual([a])
        expect(nomeDaChegada(r[0], () => undefined)).toBe("Grande é o Senhor")
    })
    it("marca nova de um show = chegou", () => {
        expect(itensQueChegaram([marcado("a", "L1")], [marcado("a", "L1"), marcado("b", "L2")])).toEqual([marcado("b", "L2")])
    })
    it("aviso -> show (criou, importou ou 'É esta') = nada", () => {
        const antes = [aviso("L1", "⚠ Falta criar: Saudade")]
        expect(itensQueChegaram(antes, [marcado("x", "L1")])).toEqual([])
        // "É esta": a ligacao faz a mesma linha virar o show escolhido
        const ligado = itemDe(desejadoDe({ id: "L1", show_id: null, nome: "Saudade", ordem: 1 }, ctx(["x"], [], { L1: "x" })))
        expect(itensQueChegaram(antes, [ligado])).toEqual([])
    })
    it("aviso -> rascunho (o nome do aviso muda) = nada", () => {
        const falta = itemDe(desejadoDe({ id: "L1", show_id: null, nome: "Saudade", ordem: 1 }, ctx([])))
        const rasc = itemDe(desejadoDe({ id: "L1", show_id: null, nome: "Saudade", ordem: 1 }, ctx([idDoRascunho("L1")], [idDoRascunho("L1")])))
        expect(rasc.name).toContain("Rascunho")
        expect(itensQueChegaram([falta], [rasc])).toEqual([])
    })
    it("rascunho revisado -> show = nada; e o show sn_ da linha virando o show real tambem nao", () => {
        const rasc = itemDe(desejadoDe({ id: "L1", show_id: null, nome: "Saudade", ordem: 1 }, ctx([idDoRascunho("L1")], [idDoRascunho("L1")])))
        expect(itensQueChegaram([rasc], [marcado(idDoRascunho("L1"), "L1")])).toEqual([])
        expect(itensQueChegaram([marcado(idDoRascunho("L1"), "L1")], [marcado("real", "L1")])).toEqual([])
    })
    it("troca no Sirvo com a mesma linha: show A -> show B chega; show -> aviso chega; aviso com outra musica chega", () => {
        expect(itensQueChegaram([marcado("a", "L1")], [marcado("b", "L1")])).toEqual([marcado("b", "L1")])
        expect(itensQueChegaram([marcado("a", "L1")], [aviso("L1", "⚠ Falta no PC: Nova")])).toEqual([aviso("L1", "⚠ Falta no PC: Nova")])
        expect(itensQueChegaram([aviso("L1", "⚠ Falta criar: Velha")], [aviso("L1", "⚠ Falta criar: Nova")])).toEqual([aviso("L1", "⚠ Falta criar: Nova")])
    })
    it("troca no Sirvo com linha nova (apagou e criou): chega a nova", () => {
        expect(itensQueChegaram([marcado("a", "L1")], [marcado("b", "L2")])).toEqual([marcado("b", "L2")])
    })
    it("mover a linha de bloco nao e chegada", () => {
        expect(itensQueChegaram([secao("sirvo_b1"), marcado("a", "L1"), secao("sirvo_b2")], [secao("sirvo_b1"), secao("sirvo_b2"), marcado("a", "L1")])).toEqual([])
    })
})

describe("o que chegou: material do Sirvo", () => {
    it("material novo chega; versao nova do mesmo arquivo (outro caminho) nao", () => {
        const v1 = material("F1", "v1", "C:/m/a1.mp4")
        const v2 = material("F1", "v2", "C:/m/a2.mp4")
        const outro = material("F2", "v1", "C:/m/b.mp4", "Abertura")
        expect(itensQueChegaram([v1], [v2])).toEqual([])
        expect(itensQueChegaram([v1], [v1, outro])).toEqual([outro])
    })
})

describe("nome e texto do aviso", () => {
    it("musica pelo nome da biblioteca; sem nome = Música nova", () => {
        expect(nomeDaChegada(show("a"), () => "Saudade")).toBe("Saudade")
        expect(nomeDaChegada(show("a"), () => undefined)).toBe("Música nova")
        expect(nomeDaChegada(show("a"), () => "  ")).toBe("Música nova")
    })
    it("aviso: o nome da musica sem o prefixo; sem nome do Sirvo = Música nova", () => {
        expect(nomeDaChegada(aviso("L1", "⚠ Falta criar: Saudade"), () => undefined)).toBe("Saudade")
        expect(nomeDaChegada(aviso("L1", "⚠ Falta no PC: Saudade"), () => undefined)).toBe("Saudade")
        expect(nomeDaChegada(aviso("L1", "✎ Rascunho: Saudade — revise em Novas do Sirvo"), () => undefined)).toBe("Saudade")
        expect(nomeDaChegada(itemDe(desejadoDe({ id: "L1", show_id: null, nome: "", ordem: 1 }, ctx([]))), () => undefined)).toBe("Música nova")
        expect(nomeNoAviso(undefined)).toBe("")
    })
    it("midia pelo nome do item ou do arquivo sem pasta e sem extensao", () => {
        expect(nomeDaChegada(midia("C:/m/Foto da ceia.jpg"), () => undefined)).toBe("Foto da ceia")
        expect(nomeDaChegada(midia("C:/m/x.mp4", "Abertura"), () => undefined)).toBe("Abertura")
        expect(nomeDaChegada(midia("C:\\m\\x.mp4"), () => undefined)).toBe("x")
        expect(nomeDaChegada(midia("C:/m/sem_extensao"), () => undefined)).toBe("sem_extensao")
        expect(nomeDaChegada(midia("C:/m/"), () => undefined)).toBe("Arquivo novo")
    })
    it("um item, varios itens, nomes repetidos, nenhum", () => {
        expect(textoDaChegada(["Saudade"])).toBe("Novo item: Saudade chegou")
        expect(textoDaChegada(["A", "B"])).toBe("2 itens novos chegaram: A, B")
        expect(textoDaChegada(["A", "A"])).toBe("2 itens novos chegaram: A, A")
        expect(textoDaChegada(["A", "B", "C", "D", "E"])).toBe("5 itens novos chegaram: A, B, C e mais 2")
        expect(textoDaChegada(["", "A"])).toBe("Novo item: A chegou")
        expect(textoDaChegada([])).toBe("")
    })
})
