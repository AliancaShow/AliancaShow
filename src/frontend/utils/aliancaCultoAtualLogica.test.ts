import { describe, expect, it } from "vitest"
import { avisoDeAdicionado, blocoDoItem, copiaDoItem, escolherCultoAtual, horaEmMinutos, nomeComparavel, ponteiroDepoisDeInserir, posicaoNoCulto, sufixoDoMenu, tipoNaBiblioteca } from "./aliancaCultoAtualLogica"

// leva E (E4): culto anterior -> "Mostrar na biblioteca" e "Adicionar no culto atual"
describe("culto atual", () => {
    const hoje = "2026-12-06"
    it("horas do nome do projeto", () => {
        expect(horaEmMinutos("10h")).toBe(600)
        expect(horaEmMinutos("19h30")).toBe(1170)
        expect(horaEmMinutos("")).toBe(null)
        expect(horaEmMinutos("25h")).toBe(null)
    })
    it("(1) o culto seguido do Sirvo, se for de hoje", () => {
        const candidatos = [
            { id: "manha", cultoId: hoje, hora: "10h", eventId: null },
            { id: "noite", cultoId: hoje, hora: "19h", eventId: "ev1" }
        ]
        expect(escolherCultoAtual({ candidatos, hoje, agoraMin: 9 * 60, eventIdSeguido: "ev1" })).toBe("noite")
        // o seguido nao e de hoje: vale a hora
        expect(escolherCultoAtual({ candidatos: [{ id: "x", cultoId: "2026-11-29", hora: "", eventId: "ev9" }, ...candidatos], hoje, agoraMin: 9 * 60, eventIdSeguido: "ev9" })).toBe("manha")
    })
    it("(2) o primeiro de hoje com hora >= agora; todos passaram = o ultimo de hoje", () => {
        const candidatos = [
            { id: "noite", cultoId: hoje, hora: "19h" },
            { id: "manha", cultoId: hoje, hora: "10h" },
            { id: "ontem", cultoId: "2026-12-05", hora: "19h" }
        ]
        expect(escolherCultoAtual({ candidatos, hoje, agoraMin: 8 * 60, eventIdSeguido: null })).toBe("manha")
        expect(escolherCultoAtual({ candidatos, hoje, agoraMin: 12 * 60, eventIdSeguido: null })).toBe("noite")
        expect(escolherCultoAtual({ candidatos, hoje, agoraMin: 22 * 60, eventIdSeguido: null })).toBe("noite")
        expect(escolherCultoAtual({ candidatos: [{ id: "so", cultoId: hoje, hora: "" }], hoje, agoraMin: 23 * 60, eventIdSeguido: null })).toBe("so")
    })
    it("(3) sem culto hoje, nao ha culto atual", () => {
        expect(escolherCultoAtual({ candidatos: [{ id: "ontem", cultoId: "2026-12-05", hora: "" }], hoje, agoraMin: 0, eventIdSeguido: null })).toBe(null)
    })
})

describe("adicionar no culto atual: onde entra", () => {
    const sec = (id: string, name: string) => ({ id, type: "section", name })
    const it_ = (id: string) => ({ id, type: "video" })
    const atual = [sec("s1", "Louvor"), it_("a"), it_("b"), sec("s2", "Ofertas"), sec("s3", "Palavra"), it_("c"), sec("sirvo_fim", "Fora do roteiro"), it_("z")]
    it("nome comparavel: sem acento e maiusculas", () => {
        expect(nomeComparavel("  OFERTAS  e  Dízimos ")).toBe("ofertas e dizimos")
    })
    it("no FIM do bloco de mesmo nome (o vazio tambem)", () => {
        expect(posicaoNoCulto(atual, "louvor")).toEqual({ indice: 3, bloco: "Louvor" })
        expect(posicaoNoCulto(atual, "Ofertas")).toEqual({ indice: 4, bloco: "Ofertas" })
        expect(posicaoNoCulto(atual, "palavra")).toEqual({ indice: 6, bloco: "Palavra" })
    })
    it("sem bloco igual: fim do roteiro, antes de 'Fora do roteiro'", () => {
        expect(posicaoNoCulto(atual, "Santa Ceia")).toEqual({ indice: 6, bloco: null })
        expect(posicaoNoCulto(atual, null)).toEqual({ indice: 6, bloco: null })
        expect(posicaoNoCulto([it_("a")], "x")).toEqual({ indice: 1, bloco: null })
    })
    it("lapide e rodape nunca sao destino; o aviso de musica nao fecha o bloco", () => {
        const l = [sec("sirvo_x_1", "Ofertas"), it_("a"), sec("s2", "Ofertas"), { id: "aviso", type: "section", name: "⚠ Falta", data: { sirvoFalta: true } }, it_("b"), sec("sirvo_fim", "Fora do roteiro")]
        const ehLinha = (x: any) => !!x.data?.sirvoFalta
        expect(posicaoNoCulto(l, "Ofertas", ehLinha)).toEqual({ indice: 5, bloco: "Ofertas" })
        expect(posicaoNoCulto(l, "Fora do roteiro", ehLinha)).toEqual({ indice: 5, bloco: null })
    })
    it("o bloco do item no culto olhado", () => {
        const velho = [it_("solto"), sec("s1", "Ofertas"), it_("v")]
        expect(blocoDoItem(velho, 2)).toBe("Ofertas")
        expect(blocoDoItem(velho, 0)).toBe(null)
    })
    it("a copia sai sem as marcas do Sirvo e nao compartilha nada", () => {
        const orig = { id: "show1", type: "show", layout: "L", data: { sirvoMusica: "rm1", sirvo: { blocoId: "b" }, notas: "x" } }
        const c = copiaDoItem(orig)
        expect(c).toEqual({ id: "show1", type: "show", layout: "L", data: { notas: "x" } })
        expect(orig.data.sirvoMusica).toBe("rm1")
        expect(copiaDoItem({ id: "v", type: "video", data: { sirvoMusica: "r" } })).toEqual({ id: "v", type: "video" })
    })
    it("o aviso", () => {
        expect(avisoDeAdicionado("Ofertas")).toBe("Adicionado em Ofertas do culto atual · Ctrl+Z desfaz")
        expect(avisoDeAdicionado(null)).toBe("Adicionado no fim do roteiro do culto atual · Ctrl+Z desfaz")
    })
})

describe("o ponteiro do que esta no ar no culto atual (fechado)", () => {
    const atual = ["s1", "a", "b", "s2", "c"]
    const aberto = ["x", "y", "z"]
    it("inserir antes da posicao no ar leva o ponteiro uma casa", () => {
        expect(ponteiroDepoisDeInserir({ index: 4, id: "c" }, 3, atual, aberto)).toBe(5)
        expect(ponteiroDepoisDeInserir({ index: 2, id: "b" }, 2, atual, aberto)).toBe(3)
    })
    it("depois da posicao no ar, nada muda", () => {
        expect(ponteiroDepoisDeInserir({ index: 1, id: "a" }, 3, atual, aberto)).toBe(null)
    })
    it("slide que nao e do culto atual (ou que bate nos dois) nao e mexido", () => {
        expect(ponteiroDepoisDeInserir({ index: 1, id: "y" }, 0, atual, aberto)).toBe(null)
        expect(ponteiroDepoisDeInserir({ index: 1, id: "a" }, 0, atual, ["x", "a"])).toBe(null)
        expect(ponteiroDepoisDeInserir({ index: null, id: "a" }, 0, atual, aberto)).toBe(null)
        expect(ponteiroDepoisDeInserir(null, 0, atual, aberto)).toBe(null)
    })
})

describe("o menu do item", () => {
    const contextos = ["show", "media", "audio"]
    it("sufixo do layout", () => {
        expect(sufixoDoMenu({ contexto: "show", aberto: "a", atual: "a", contextos })).toBe("")
        expect(sufixoDoMenu({ contexto: "show", aberto: "velho", atual: "a", contextos })).toBe("_outro")
        expect(sufixoDoMenu({ contexto: "audio", aberto: "velho", atual: "a", contextos })).toBe("_outro")
        expect(sufixoDoMenu({ contexto: "media", aberto: "velho", atual: null, contextos })).toBe("_biblioteca")
        expect(sufixoDoMenu({ contexto: "audio", aberto: "velho", atual: null, contextos })).toBe("")
        expect(sufixoDoMenu({ contexto: "scripture", aberto: "velho", atual: "a", contextos })).toBe("")
        expect(sufixoDoMenu({ contexto: undefined, aberto: "velho", atual: "a", contextos })).toBe("_outro")
    })
    it("o que mora na biblioteca", () => {
        expect(tipoNaBiblioteca(undefined)).toBe("show")
        expect(tipoNaBiblioteca("video")).toBe("midia")
        expect(tipoNaBiblioteca("image")).toBe("midia")
        expect(tipoNaBiblioteca("audio")).toBe(null)
    })
})
