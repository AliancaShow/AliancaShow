import { describe, expect, it } from "vitest"
import { acaoDoClique, criarCacheDeDuracao, estadoDoCartao, formatarDuracao, resolucaoAcimaDoRecomendado, TRAVA_CARTAO_MS } from "./aliancaMidiaCartaoLogica"
import { CLIQUE_MIDIA_MS, CLIQUE_REPETIDO_MS } from "./aliancaToqueLogica"
import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("C1: duracao no cartao", () => {
    it("formata m:ss e h:mm:ss; sem duracao valida nao mostra selo", () => {
        expect(formatarDuracao(72)).toBe("1:12")
        expect(formatarDuracao(5)).toBe("0:05")
        expect(formatarDuracao(3725)).toBe("1:02:05")
        expect(formatarDuracao(0)).toBe("")
        expect(formatarDuracao(NaN)).toBe("")
        expect(formatarDuracao(undefined)).toBe("")
    })
    it("o cache le cada arquivo uma vez, mesmo com pedidos juntos, e nao guarda leitura que falhou", async () => {
        let leituras = 0
        const c = criarCacheDeDuracao(async (p) => (leituras++, p === "ruim.mp4" ? 0 : 42))
        const [a, b] = await Promise.all([c.pedir("a.mp4"), c.pedir("a.mp4")])
        expect([a, b, leituras]).toEqual([42, 42, 1])
        await c.pedir("a.mp4")
        expect(leituras).toBe(1)
        expect(c.sabida("a.mp4")).toBe(42)
        await c.pedir("ruim.mp4")
        await c.pedir("ruim.mp4")
        expect(leituras).toBe(3) // a que falhou tenta de novo
    })
    it("so `limite` leituras em curso ao mesmo tempo", async () => {
        let ativas = 0
        let pico = 0
        const c = criarCacheDeDuracao(async () => {
            pico = Math.max(pico, ++ativas)
            await new Promise((r) => setTimeout(r, 5))
            ativas--
            return 1
        }, 2)
        await Promise.all(["1", "2", "3", "4", "5"].map((p) => c.pedir(p)))
        expect(pico).toBe(2)
    })
})

describe("C1: o clique no thumb", () => {
    it("video no ar REINICIA; imagem no ar nao faz nada; nunca limpa", () => {
        expect(acaoDoClique({ noAr: true, falta: false, tipo: "video" })).toBe("reiniciar")
        expect(acaoDoClique({ noAr: true, falta: false, tipo: "image" })).toBe("nada")
        expect(acaoDoClique({ noAr: false, falta: false, tipo: "video" })).toBe("ao-ar")
    })
    it("arquivo sumido nao clica", () => {
        expect(acaoDoClique({ noAr: false, falta: true, tipo: "video" })).toBe("nada")
        expect(acaoDoClique({ noAr: true, falta: true, tipo: "video" })).toBe("nada")
    })
    it("estado: sumido vence no ar, no ar vence a trava", () => {
        expect(estadoDoCartao({ falta: true, noAr: true, trava: true })).toBe("falta")
        expect(estadoDoCartao({ falta: false, noAr: true, trava: true })).toBe("ar")
        expect(estadoDoCartao({ falta: false, noAr: false, trava: true })).toBe("trava")
        expect(estadoDoCartao({ falta: false, noAr: false, trava: false })).toBe("repouso")
    })
    it("a trava do cartao (700 ms, a que o operador ve) e a que o clique engole sao a MESMA, e a global do resto e menor", () => {
        expect(TRAVA_CARTAO_MS).toBe(CLIQUE_MIDIA_MS)
        expect(CLIQUE_REPETIDO_MS).toBeLessThan(TRAVA_CARTAO_MS)
    })
    it("a barra que enche na tela dura o mesmo que a trava (token --luz-trava no luz.css, lido pelo cartao)", () => {
        const css = readFileSync(join(__dirname, "../../../public/luz.css"), "utf8")
        const m = /--luz-trava: *([0-9]+)ms/.exec(css)
        expect(Number(m?.[1])).toBe(TRAVA_CARTAO_MS)
        expect(readFileSync(join(__dirname, "../components/drawer/media/MediaCard.svelte"), "utf8")).toContain("animation: encherTrava var(--luz-trava)")
    })
    it("o cartao nao tem tamanho de texto solto: tudo vem dos tokens --luz-fs-* (revisao do PR #40, achado 8)", () => {
        const fonte = readFileSync(join(__dirname, "../components/drawer/media/MediaCard.svelte"), "utf8")
        const css = fonte.slice(fonte.indexOf("<style>"))
        expect(css.match(/font-size: *[0-9]+px/g) || []).toEqual([])
        expect(css).not.toContain("var(--text)")
    })
})

describe("resolucaoAcimaDoRecomendado", () => {
    it("1080p, LED e vertical 1080×1920 não avisam; 4K e 2.5K avisam", () => {
        expect(resolucaoAcimaDoRecomendado(1920, 1080)).toBeNull()
        expect(resolucaoAcimaDoRecomendado(896, 320)).toBeNull()
        expect(resolucaoAcimaDoRecomendado(1080, 1920)).toBeNull()
        expect(resolucaoAcimaDoRecomendado(0, 0)).toBeNull()
        expect(resolucaoAcimaDoRecomendado(3840, 2160)?.rotulo).toBe("4K")
        expect(resolucaoAcimaDoRecomendado(2560, 1440)?.rotulo).toBe("2.5K")
        expect(resolucaoAcimaDoRecomendado(1920, 1200)?.rotulo).toBe("HD+")
    })
})

describe("leva 33 (I3a): o cartao que sai da tela desiste da leitura da duracao", () => {
    it("desistir de um caminho na fila resolve 0 e nao chama ler", async () => {
        const lidos: string[] = []
        const soltar: (() => void)[] = []
        const c = criarCacheDeDuracao((p) => (lidos.push(p), new Promise<number>((r) => soltar.push(() => r(10)))), 1)
        const a = c.pedir("a.mp4")
        const b = c.pedir("b.mp4")
        c.desistir("b.mp4")
        expect(await b).toBe(0)
        soltar[0]()
        expect(await a).toBe(10)
        await new Promise((r) => setTimeout(r, 0))
        expect(lidos).toEqual(["a.mp4"])
    })
    it("desistir de um caminho em leitura nao interrompe", async () => {
        const soltar: (() => void)[] = []
        const c = criarCacheDeDuracao(() => new Promise<number>((r) => soltar.push(() => r(7))), 1)
        const a = c.pedir("a.mp4")
        c.desistir("a.mp4")
        soltar[0]()
        expect(await a).toBe(7)
        expect(c.sabida("a.mp4")).toBe(7)
    })
    it("o pedido seguinte do mesmo caminho le de novo", async () => {
        let n = 0
        const soltar: (() => void)[] = []
        const c = criarCacheDeDuracao((p) => (n++, p === "a.mp4" ? Promise.resolve(5) : new Promise<number>((r) => soltar.push(() => r(9)))), 1)
        const trava = c.pedir("trava.mp4")
        const b = c.pedir("b.mp4")
        c.desistir("b.mp4")
        expect(await b).toBe(0)
        soltar[0]()
        await trava
        const b2 = c.pedir("b.mp4")
        await new Promise((r) => setTimeout(r, 0))
        soltar[1]()
        expect(await b2).toBe(9)
        expect(n).toBe(2)
    })
})

describe("leva 33 (revisao I1): desistir conta os interessados", () => {
    it("dois pedem o mesmo caminho, um desiste: o outro ainda recebe a duracao lida", async () => {
        const soltar: (() => void)[] = []
        const c = criarCacheDeDuracao((p) => new Promise<number>((r) => soltar.push(() => r(p === "b.mp4" ? 33 : 1))), 1)
        const trava = c.pedir("trava.mp4")
        const cartao = c.pedir("b.mp4")
        const centro = c.pedir("b.mp4")
        c.desistir("b.mp4")
        soltar[0]()
        await trava
        await new Promise((r) => setTimeout(r, 0))
        soltar[1]()
        expect(await centro).toBe(33)
        expect(await cartao).toBe(33)
    })
    it("os dois desistem: sai da fila e resolve 0", async () => {
        const c = criarCacheDeDuracao(() => new Promise<number>(() => {}), 1)
        c.pedir("trava.mp4")
        const a = c.pedir("b.mp4")
        c.pedir("b.mp4")
        c.desistir("b.mp4")
        c.desistir("b.mp4")
        expect(await a).toBe(0)
    })
})
