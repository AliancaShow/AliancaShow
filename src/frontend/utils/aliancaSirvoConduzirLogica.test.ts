import { describe, expect, it } from "vitest"
import { carencia, cultoZeraDesfazer, DESFAZER_MS, desfazerVisivel, donoDosControles, estourou, INERTE_MS, novaDuracao, planoDesfazer, planoEncerrar, restanteDoBloco, resultadoDesfazer, resultadoEncerrar, segundosDoDesfazer, type RoteiroConduzir } from "./aliancaSirvoConduzirLogica"

const louvor = { id: "b1", titulo: "Louvor", fim_previsto: "2026-11-29T10:10:00Z", concluido_em: null as string | null }
const palavra = { id: "b2", titulo: "Palavra", fim_previsto: "2026-11-29T10:50:00Z", concluido_em: null as string | null }
const rot = (extra: Partial<RoteiroConduzir> = {}): RoteiroConduzir => ({ event_id: "ev", blocos: [louvor, palavra], bloco_no_ar: "b1", iniciado_em: "x", encerrado_em: null, ...extra })

describe("restanteDoBloco", () => {
    const fim = new Date("2026-11-29T10:10:00Z").getTime()
    it("conta m:ss e marca o estouro com +", () => {
        expect(restanteDoBloco(louvor.fim_previsto, fim - 125_000)).toBe("2:05")
        expect(restanteDoBloco(louvor.fim_previsto, fim + 61_500)).toBe("+1:01")
        expect(estourou("+1:01")).toBe(true)
        expect(estourou("2:05")).toBe(false)
    })
    it("sem horario valido nao inventa tempo", () => {
        expect(restanteDoBloco("lixo", 0)).toBe("")
        expect(restanteDoBloco(null, 0)).toBe("")
    })
})

describe("desfazerVisivel", () => {
    const d = { blocoId: "b1", titulo: "Louvor", ate: 1000 }
    const feito = rot({ blocos: [{ ...louvor, concluido_em: "t" }, palavra], bloco_no_ar: "b2" })
    it("vale nos 30 s e com o bloco ainda encerrado no roteiro", () => {
        expect(desfazerVisivel(d, 999, feito)).toBe(d)
        expect(desfazerVisivel(d, 1000, feito)).toBe(null)
        expect(desfazerVisivel(d, 999, rot())).toBe(null)
        expect(desfazerVisivel(null, 0, feito)).toBe(null)
        expect(desfazerVisivel(d, 0, null)).toBe(null)
    })
    it("segundos que faltam, sem negativo", () => {
        expect(segundosDoDesfazer(d, 0)).toBe(1)
        expect(segundosDoDesfazer(d, 5000)).toBe(0)
    })
})

describe("carencia", () => {
    it("rotulo novo nasce inerte 3 s; o mesmo bloco nao reinicia a carencia", () => {
        const e = carencia({ visto: "b1", inerteAte: 10 }, "b2", 100)
        expect(e).toEqual({ visto: "b2", inerteAte: 100 + INERTE_MS })
        expect(carencia(e, "b2", 5000)).toBe(e)
    })
})

describe("planoEncerrar", () => {
    it("pede o encerrar do bloco CAPTURADO", () => {
        expect(planoEncerrar(rot(), louvor, "")).toEqual({ pedir: true, args: { p_event: "ev", p_ao_vivo_esperado: "b1" } })
    })
    it("nao pede com motivo, sem bloco ou se o bloco no ar ja e outro", () => {
        expect(planoEncerrar(rot(), louvor, "Sem chave do Sirvo.")).toEqual({ pedir: false, motivo: "Sem chave do Sirvo." })
        expect(planoEncerrar(rot(), null, "").pedir).toBe(false)
        expect(planoEncerrar(rot({ bloco_no_ar: "b2" }), louvor, "").pedir).toBe(false)
    })
})

describe("resultadoEncerrar", () => {
    it("so o ok de verdade guarda o Desfazer, com o bloco capturado", () => {
        expect(resultadoEncerrar(louvor, { ok: true, dados: {} }, 50)).toEqual({ aviso: "", encerrado: { blocoId: "b1", titulo: "Louvor", ate: 50 + DESFAZER_MS } })
    })
    it("ja_estava avisa e nao oferece Desfazer", () => {
        expect(resultadoEncerrar(louvor, { ok: true, dados: { ja_estava: true } }, 0)).toEqual({ aviso: "Louvor já estava encerrado.", encerrado: null })
    })
    it("falha nunca calada", () => {
        expect(resultadoEncerrar(louvor, { ok: false, mensagem: "Sem conexão com o Sirvo.", codigo: "rede" }, 0)).toEqual({ aviso: "Sem conexão com o Sirvo.", encerrado: null })
        expect(resultadoEncerrar(louvor, { ok: false, mensagem: "" }, 0).aviso).toBe("O Sirvo não aceitou.")
    })
})

describe("planoDesfazer", () => {
    const d = { blocoId: "b1", titulo: "Louvor", ate: 1 }
    it("pede com a hora em que o bloco foi encerrado", () => {
        expect(planoDesfazer(d, rot({ blocos: [{ ...louvor, concluido_em: "t9" }, palavra] }), "")).toEqual({ acao: "pedir", args: { p_bloco: "b1", p_done_at: "t9" } })
    })
    it("bloco que ja nao esta encerrado: so limpa", () => {
        expect(planoDesfazer(d, rot(), "")).toEqual({ acao: "limpar" })
    })
    it("com motivo nao pede e nao some", () => {
        expect(planoDesfazer(d, rot(), "Esperando o Sirvo responder…")).toEqual({ acao: "nada", motivo: "Esperando o Sirvo responder…" })
        expect(planoDesfazer(null, rot(), "")).toEqual({ acao: "nada", motivo: "" })
    })
})

describe("resultadoDesfazer (03#11)", () => {
    const d = { blocoId: "b1", titulo: "Louvor", ate: 1 }
    it("rede ou ocupado: o Desfazer FICA e o erro aparece", () => {
        expect(resultadoDesfazer(d, { ok: false, mensagem: "Sem conexão com o Sirvo.", codigo: "rede" }, d)).toEqual({ aviso: "Não deu para desfazer Louvor: Sem conexão com o Sirvo.", zerar: false })
        expect(resultadoDesfazer(d, { ok: false, mensagem: "Tente daqui a pouco.", codigo: "ocupado" }, d).zerar).toBe(false)
    })
    it("ok zera, mas so se o Desfazer ainda for o mesmo", () => {
        expect(resultadoDesfazer(d, { ok: true, dados: {} }, d)).toEqual({ aviso: "", zerar: true })
        expect(resultadoDesfazer(d, { ok: true, dados: {} }, { blocoId: "b2", titulo: "Palavra", ate: 9 }).zerar).toBe(false)
        expect(resultadoDesfazer(d, { ok: true, dados: {} }, null).zerar).toBe(false)
    })
})

describe("novaDuracao", () => {
    it("fica entre 0 e 600 e devolve null se nao muda", () => {
        expect(novaDuracao(10, 5)).toBe(15)
        expect(novaDuracao(3, -5)).toBe(0)
        expect(novaDuracao(0, -1)).toBe(null)
        expect(novaDuracao(598, 5)).toBe(600)
        expect(novaDuracao(600, 1)).toBe(null)
    })
})

describe("cultoZeraDesfazer", () => {
    it("iniciar e encerrar o culto apagam o Desfazer; reabrir nao", () => {
        expect(cultoZeraDesfazer("show_iniciar")).toBe(true)
        expect(cultoZeraDesfazer("show_encerrar")).toBe(true)
        expect(cultoZeraDesfazer("show_reabrir")).toBe(false)
    })
})

describe("donoDosControles (um so Encerrar, um so Desfazer)", () => {
    it("com a linha viva do bloco no roteiro, a faixa nao encerra nem desfaz", () => {
        expect(donoDosControles(["b1"], "b1")).toEqual({ faixaEncerra: false, faixaDesfaz: false })
    })
    it("sem linha viva, a faixa faz os dois", () => {
        expect(donoDosControles([], "b1")).toEqual({ faixaEncerra: true, faixaDesfaz: true })
        expect(donoDosControles([], null)).toEqual({ faixaEncerra: false, faixaDesfaz: true })
    })
    it("linha viva de outro bloco: a faixa encerra o do ar, o Desfazer fica na linha viva", () => {
        expect(donoDosControles(["b9"], "b1")).toEqual({ faixaEncerra: true, faixaDesfaz: false })
    })
})
