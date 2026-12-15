// Leva K: a conta pura do registro de queda (anel, saida anormal, giro do arquivo, handler blindado)
import { describe, expect, it } from "vitest"
import { analisarSessaoAnterior, Anel, blindado, Contador, curto, dumpsNovos, dumpsParaApagar, linhaJson, novaSessao, precisaGirar, textoDoErro, TETO_ARQUIVO } from "./aliancaRegistroQuedaLogica"

describe("Anel", () => {
    it("guarda na ordem ate encher", () => {
        const a = new Anel<number>(3)
        expect(a.lista()).toEqual([])
        a.empurrar(1)
        a.empurrar(2)
        expect(a.lista()).toEqual([1, 2])
        expect(a.tamanho).toBe(2)
    })
    it("cheio: o mais antigo sai, a ordem continua do mais antigo ao mais novo", () => {
        const a = new Anel<number>(3)
        for (let i = 1; i <= 7; i++) a.empurrar(i)
        expect(a.lista()).toEqual([5, 6, 7])
        expect(a.tamanho).toBe(3)
        a.empurrar(8)
        expect(a.lista()).toEqual([6, 7, 8])
    })
    it("exatamente cheio e limpar", () => {
        const a = new Anel<string>(2)
        a.empurrar("a")
        a.empurrar("b")
        expect(a.lista()).toEqual(["a", "b"])
        a.limpar()
        expect(a.lista()).toEqual([])
        expect(a.tamanho).toBe(0)
    })
    it("capacidade 0 vira 1 (nunca quebra)", () => {
        const a = new Anel<number>(0)
        a.empurrar(1)
        a.empurrar(2)
        expect(a.lista()).toEqual([2])
    })
})

describe("analisarSessaoAnterior", () => {
    const agora = new Date(2026, 11, 15, 12, 53, 0).getTime()
    const batida = new Date(2026, 11, 15, 12, 52, 16).getTime()
    const sessao = (mudar: Record<string, unknown>) => JSON.stringify({ ...novaSessao(123, "1.9.20", batida - 3600_000), ultimaBatida: batida, ...mudar })

    it("sem arquivo: primeira execucao, nada a registrar", () => {
        expect(analisarSessaoAnterior(null, agora)).toEqual({ anormal: false, motivo: "primeira" })
    })
    it("fechou com codigo 0: normal", () => {
        expect(analisarSessaoAnterior(sessao({ estado: "fechou", codigo: 0 }), agora)).toEqual({ anormal: false, motivo: "normal" })
    })
    it("fechou sem codigo (null): normal", () => {
        expect(analisarSessaoAnterior(sessao({ estado: "fechou", codigo: null }), agora).anormal).toBe(false)
    })
    it("ainda 'rodando': saida anormal, aviso com a hora da ultima batida e a janela de tempo", () => {
        const migalhas = [{ em: batida - 1000, t: "editor", d: 'show abc "TESTE NDI"' }]
        const a = analisarSessaoAnterior(sessao({ estado: "rodando", migalhas }), agora)
        expect(a.anormal).toBe(true)
        if (!a.anormal) return
        expect(a.tipo).toBe("rodando")
        expect(a.aviso).toBe("O AliançaShow fechou sozinho por volta de 12:52. Registro salvo.")
        expect(a.registro.migalhas).toEqual(migalhas)
        expect((a.registro.janela as any).segundos).toBe(44)
        expect(a.registro.pid).toBe(123)
    })
    it("migalha mais nova que a batida: a janela comeca na migalha", () => {
        const migalhas = [{ em: batida + 10_000, t: "gc-forcado" }]
        const a = analisarSessaoAnterior(sessao({ estado: "rodando", migalhas }), agora)
        expect(a.anormal && (a.registro.janela as any).segundos).toBe(34)
    })
    it("'fechando': travou no fechar (os zumbis)", () => {
        const a = analisarSessaoAnterior(sessao({ estado: "fechando", origem: "x", caminho: ["x", "closeMain", "exitApp", "before-quit"] }), agora)
        expect(a.anormal && a.tipo).toBe("fechando")
        expect(a.anormal && a.aviso).toContain("não terminou de fechar")
        expect(a.anormal && a.registro.origem).toBe("x")
    })
    it("fechou com codigo 7: anormal", () => {
        const a = analisarSessaoAnterior(sessao({ estado: "fechou", codigo: 7 }), agora)
        expect(a.anormal && a.tipo).toBe("codigo")
        expect(a.anormal && a.aviso).toContain("código 7")
    })
    it("arquivo cortado ou lixo: anormal 'ilegivel' (nunca lanca)", () => {
        for (const txt of ['{"estado":"rod', "", "null", "[]", "42"]) {
            const a = analisarSessaoAnterior(txt, agora)
            expect(a.anormal && a.tipo).toBe("ilegivel")
        }
    })
})

describe("precisaGirar", () => {
    it("so gira quando a linha nova passa do teto", () => {
        expect(precisaGirar(0, 10)).toBe(false)
        expect(precisaGirar(TETO_ARQUIVO - 10, 10)).toBe(false)
        expect(precisaGirar(TETO_ARQUIVO - 10, 11)).toBe(true)
        expect(precisaGirar(TETO_ARQUIVO + 5, 1)).toBe(true)
    })
    it("arquivo vazio nunca gira (uma linha enorme entra sozinha)", () => {
        expect(precisaGirar(0, TETO_ARQUIVO * 3)).toBe(false)
    })
    it("teto proprio", () => {
        expect(precisaGirar(90, 20, 100)).toBe(true)
        expect(precisaGirar(80, 20, 100)).toBe(false)
    })
})

describe("handler blindado e textoDoErro", () => {
    it("o que o handler lanca nao sai dele; aoFalhar recebe o erro", () => {
        let visto: unknown = null
        const h = blindado(
            () => {
                throw new Error("x")
            },
            (e) => (visto = e)
        )
        expect(() => h()).not.toThrow()
        expect((visto as Error).message).toBe("x")
    })
    it("nem o aoFalhar que lanca escapa", () => {
        const h = blindado(
            () => {
                throw "a"
            },
            () => {
                throw "b"
            }
        )
        expect(() => h()).not.toThrow()
    })
    it("passa os argumentos", () => {
        let soma = 0
        blindado((a: number, b: number) => (soma = a + b))(2, 3)
        expect(soma).toBe(5)
    })
    it("textoDoErro aceita qualquer coisa lancada (o caso do codigo 7: throw de nao-Error)", () => {
        expect(textoDoErro(new TypeError("boom")).mensagem).toBe("boom")
        expect(textoDoErro(new TypeError("boom")).tipo).toBe("TypeError")
        expect(textoDoErro("texto").mensagem).toBe("texto")
        expect(textoDoErro(null).mensagem).toBe("null")
        expect(textoDoErro(undefined).mensagem).toBe("undefined")
        expect(textoDoErro(42).mensagem).toBe("42")
        expect(textoDoErro({ code: "EPERM" }).mensagem).toBe('{"code":"EPERM"}')
        const ruim = {
            get message(): string {
                throw new Error("getter")
            },
            get stack(): string {
                throw new Error("getter")
            }
        }
        expect(() => textoDoErro(ruim)).not.toThrow()
        expect(textoDoErro(ruim).mensagem).toBe("(mensagem ilegivel)")
        const ciclo: any = {}
        ciclo.eu = ciclo
        expect(() => textoDoErro(ciclo)).not.toThrow()
    })
})

describe("linhaJson", () => {
    it("uma linha, com em e evento, terminada em \\n", () => {
        const l = linhaJson("exit", { codigo: 7 }, Date.UTC(2026, 11, 15, 15, 52, 30))
        expect(l.endsWith("\n")).toBe(true)
        expect(l.split("\n").length).toBe(2)
        expect(JSON.parse(l)).toEqual({ em: "2026-12-15T15:52:30.000Z", evento: "exit", codigo: 7 })
    })
    it("ciclo e BigInt nao lancam", () => {
        const c: any = { a: 1 }
        c.c = c
        expect(() => linhaJson("x", { c, n: BigInt(5) })).not.toThrow()
        expect(JSON.parse(linhaJson("x", { n: BigInt(5) })).n).toBe("5")
    })
    it("getter que lanca: linha de reserva, ainda JSON", () => {
        const ruim = {
            get x() {
                throw new Error("nao")
            }
        }
        const l = linhaJson("y", { ruim })
        expect(JSON.parse(l).evento).toBe("y")
    })
})

describe("Contador e curto", () => {
    it("a primeira de cada chave e marcada; as outras so contam", () => {
        const c = new Contador()
        expect(c.contar("a")).toEqual({ vezes: 1, primeira: true })
        expect(c.contar("a")).toEqual({ vezes: 2, primeira: false })
        expect(c.contar("b").primeira).toBe(true)
        expect(c.paraObjeto()).toEqual({ a: 2, b: 1 })
    })
    it("chaves demais caem em (outros) e nao crescem sem fim", () => {
        const c = new Contador(2)
        c.contar("a")
        c.contar("b")
        expect(c.contar("c")).toEqual({ vezes: 1, primeira: false })
        c.contar("d")
        expect(c.paraObjeto()).toEqual({ a: 1, b: 1, "(outros)": 2 })
    })
    it("curto tira quebras e corta", () => {
        expect(curto("a\nb\tc")).toBe("a b c")
        expect(curto("x".repeat(10), 5)).toBe("xxxx…")
        expect(curto(undefined)).toBe("")
    })
})

describe("minidumps", () => {
    const d = [
        { nome: "a.dmp", mtime: 1 },
        { nome: "b.dmp", mtime: 5 },
        { nome: "c.dmp", mtime: 3 },
        { nome: "d.dmp", mtime: 4 }
    ]
    it("apaga alem dos N mais novos", () => {
        expect(dumpsParaApagar(d, 2).sort()).toEqual(["a.dmp", "c.dmp"])
        expect(dumpsParaApagar(d, 10)).toEqual([])
        expect(dumpsParaApagar(d, 0).length).toBe(4)
    })
    it("os novos desde a partida da execucao que caiu", () => {
        expect(dumpsNovos(d, 4).sort()).toEqual(["b.dmp", "d.dmp"])
    })
})

describe("leva K, revisao: data no aviso, desligamento, pasta do dev, console", async () => {
    const L = await import("./aliancaRegistroQuedaLogica")
    it("quandoTexto: hoje so a hora; outro dia com a data; sempre 'por volta de'", () => {
        const agora = new Date(2026, 11, 20, 9, 0).getTime()
        expect(L.quandoTexto(new Date(2026, 11, 20, 8, 5).getTime(), agora)).toBe("por volta de 08:05")
        expect(L.quandoTexto(new Date(2026, 11, 15, 12, 52).getTime(), agora)).toBe("em 15/12 por volta de 12:52")
        expect(L.quandoTexto(0, agora)).toBe("em hora desconhecida")
    })
    it("'rodando'/'fechando' com fechar do sistema: registro neutro 'sistema', sem aviso", () => {
        const agora = Date.now()
        for (const mudar of [
            { estado: "rodando", origem: "sistema:desligando" },
            { estado: "fechando", origem: "x", caminho: ["x", "closeMain", "sistema:query-session-end"] }
        ]) {
            const a = L.analisarSessaoAnterior(JSON.stringify({ ...L.novaSessao(1, "v", agora - 1000), ...mudar }), agora)
            expect(a.anormal && a.tipo).toBe("sistema")
            expect(a.anormal && a.aviso).toBeNull()
        }
        expect(L.fecharDoSistema("", ["x"])).toBe(false)
    })
    it("pastaDoRegistroPara: empacotado = registro; dev = registro-dev, no --user-data-dir se houver", () => {
        expect(L.pastaDoRegistroPara({ empacotado: true, userDataDir: "C:/ud", pastaDeDados: "C:/ad" })).toEqual({ base: "C:/ad", nome: "registro" })
        expect(L.pastaDoRegistroPara({ empacotado: false, userDataDir: "C:/ud", pastaDeDados: "C:/ad" })).toEqual({ base: "C:/ud", nome: "registro-dev" })
        expect(L.pastaDoRegistroPara({ empacotado: false, userDataDir: null, pastaDeDados: "C:/ad" })).toEqual({ base: "C:/ad", nome: "registro-dev" })
    })
    it("limparLinhaDoConsole: redige Authorization/Bearer/tokens e corta em 500", () => {
        const l = L.limparLinhaDoConsole(`Failed { headers: { Authorization: 'Bearer eyJhb.c-d_e' }, access_token: "xyz", url: "https://x?token=abc&y=1" }`)
        expect(l).not.toMatch(/eyJhb|xyz|abc/)
        expect(l).toContain("[redigido]")
        expect(l).toContain("y=1")
        expect(L.limparLinhaDoConsole("Authorization: Bearer abc123")).not.toContain("abc123")
        expect(L.limparLinhaDoConsole("a\nb")).toBe("a ⏎ b")
        expect(L.limparLinhaDoConsole("x".repeat(3000)).length).toBe(500)
    })
    it("LoteDoConsole: guarda o comeco e o fim e conta o meio", () => {
        const lote = new L.LoteDoConsole(3, 2)
        for (let i = 0; i < 10; i++) lote.por(i + ";")
        expect(lote.tirar((n) => `[${n} omitidas];`)).toBe("0;1;2;[5 omitidas];8;9;")
        expect(lote.vazio).toBe(true)
        lote.por("a;")
        expect(lote.tirar(() => "!")).toBe("a;")
    })
    it("padraoFiltrado", () => {
        expect(L.padraoFiltrado("x ::internal:: y")).toBe("::internal::")
        expect(L.padraoFiltrado("boom")).toBeNull()
    })
})
