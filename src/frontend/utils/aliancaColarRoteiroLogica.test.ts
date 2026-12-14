import { describe, expect, it } from "vitest"
import type { ProjectShowRef } from "../../types/Projects"
import { destinoDoColar, ESCOLHA_O_BLOCO, itensDoBloco, oQueConferir, prepararColagem, soSecoes, textoDoColado, textoDoCopiado, textoDosAusentes } from "./aliancaColarRoteiroLogica"

const sec = (id: string, extra: object = {}): ProjectShowRef => ({ id, type: "section", name: id, ...extra }) as any
const it_ = (id: string, extra: object = {}): ProjectShowRef => ({ id, type: "show", ...extra }) as any
const aviso = (id: string): ProjectShowRef => ({ id, type: "section", name: "⚠ Falta criar: X", data: { sirvoFalta: "criar", sirvoMusica: "r" } }) as any
let n = 0
const novoId = () => `n${++n}`

describe("prepararColagem", () => {
    it("o bloco do Sirvo vira bloco do operador: sem marcas, sem hora, id novo; música sem a marca do Sirvo; aviso e rodapé ficam", () => {
        n = 0
        const cab = sec("sirvo_abc", { name: "Louvor", color: "#33f", notes: "nota", data: { sirvo: { blocoId: "abc", nota: "x" }, time: "19:30", settings: { a: 1 } }, index: 3 })
        const refs = [cab, it_("oceanos", { data: { sirvoMusica: "r1" }, index: 4, played: true }), aviso("av"), sec("sirvo_fim")]
        const r = prepararColagem(refs, novoId)
        expect(r).toEqual([
            { id: "n1", type: "section", name: "Louvor", color: "#33f", notes: "nota", data: { settings: { a: 1 } } },
            { id: "oceanos", type: "show" }
        ])
        // o original não muda
        expect((cab as any).data.sirvo).toBeTruthy()
    })
    it("lápide: sai o prefixo e a cor cinza", () => {
        n = 0
        const r = prepararColagem([sec("sirvo_x_1", { name: "(removido no Sirvo) Avisos", color: "#777" })], novoId)
        expect(r).toEqual([{ id: "n1", type: "section", name: "Avisos" }])
    })
    it("só seções", () => {
        expect(soSecoes([sec("a")])).toBe(true)
        expect(soSecoes([sec("a"), it_("x")])).toBe(false)
        expect(soSecoes([])).toBe(false)
    })
})

describe("itensDoBloco", () => {
    it("o cabeçalho e o que vem até a próxima seção (o aviso fica dentro)", () => {
        const l = [sec("a"), it_("1"), aviso("2"), it_("3"), sec("b")]
        expect(itensDoBloco(l, 0).map((i) => i.id)).toEqual(["a", "1", "2", "3"])
        expect(itensDoBloco(l, 1)).toEqual([])
    })
})

describe("destinoDoColar", () => {
    const l = [it_("solto"), sec("sirvo_a"), it_("1"), sec("b"), it_("2"), sec("sirvo_fim"), it_("cauda")]
    it("bloco: depois do bloco do lugar; sem lugar ou no rodapé, antes do rodapé", () => {
        expect(destinoDoColar(l, true, 2)).toEqual({ indice: 3 })
        expect(destinoDoColar(l, true, 1)).toEqual({ indice: 3 })
        expect(destinoDoColar(l, true, null)).toEqual({ indice: 5 })
        expect(destinoDoColar(l, true, 5)).toEqual({ indice: 5 })
        expect(destinoDoColar(l, true, 0)).toEqual({ indice: 1 })
    })
    it("itens: no fim do bloco do lugar; sem lugar ou no rodapé, recusa", () => {
        expect(destinoDoColar(l, false, 1)).toEqual({ indice: 3 })
        expect(destinoDoColar(l, false, 4)).toEqual({ indice: 5 })
        expect(destinoDoColar(l, false, 0)).toEqual({ indice: 1 })
        expect(destinoDoColar(l, false, 6)).toEqual({ indice: 7 })
        expect(destinoDoColar(l, false, null)).toEqual({ recusa: ESCOLHA_O_BLOCO })
        expect(destinoDoColar(l, false, 5)).toEqual({ recusa: ESCOLHA_O_BLOCO })
    })
    it("roteiro vazio: bloco entra em 0; itens recusam", () => {
        expect(destinoDoColar([], true, null)).toEqual({ indice: 0 })
        expect(destinoDoColar([], false, null)).toEqual({ recusa: ESCOLHA_O_BLOCO })
    })
})

describe("textos e conferência", () => {
    it("copiado e colado", () => {
        expect(textoDoCopiado("Abertura", 3, "")).toBe("Bloco “Abertura” copiado (3 itens)")
        expect(textoDoCopiado("Abertura", 1, "")).toBe("Bloco “Abertura” copiado (1 item)")
        expect(textoDoCopiado(null, 1, "Lírios")).toBe("“Lírios” copiado")
        expect(textoDoCopiado(null, 2, "Lírios")).toBe("2 itens copiados")
        expect(textoDoColado("Abertura", 4, "Palavra")).toBe("Bloco “Abertura” colado depois de “Palavra”")
        expect(textoDoColado("Abertura", 4, null)).toBe("Bloco “Abertura” colado no fim do roteiro")
        expect(textoDoColado(null, 2, "Louvor")).toBe("2 itens colados em “Louvor”")
    })
    it("o que conferir: shows, arquivos (online não), overlays e efeitos; seção não", () => {
        const refs = [sec("s"), it_("x", { name: "X" }), { id: "C:\\v\\video.mp4", type: "video", name: "video.mp4" }, { id: "https://y", type: "video" }, { id: "o1", type: "overlay", name: "Logo" }, { id: "e1", type: "effect", name: "Neve" }] as any
        expect(oQueConferir(refs)).toEqual([
            { tipo: "show", chave: "x", nome: "X" },
            { tipo: "arquivo", chave: "C:\\v\\video.mp4", nome: "video.mp4" },
            { tipo: "overlay", chave: "o1", nome: "Logo" },
            { tipo: "effect", chave: "e1", nome: "Neve" }
        ])
        expect(textoDosAusentes(["video.mp4"])).toBe("1 item não existe mais neste computador: video.mp4")
        expect(textoDosAusentes([])).toBe("")
    })
})
