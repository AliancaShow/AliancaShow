// Leva G (G1): a busca com rotulos do "organizar partes" separa "a fonte respondeu e nao achou" de "a fonte falhou"; o filtro de artista do
// Ultimate Guitar nao usa RegExp com o texto do usuario. net.fetch simulado (nada vai a internet).
import { beforeEach, describe, expect, it, vi } from "vitest"

const respostas: { [url: string]: () => Promise<{ status: number; texto: string }> } = {}
vi.mock("electron", () => ({
    net: {
        fetch: vi.fn(async (url: string) => {
            const chave = Object.keys(respostas).find((k) => url.startsWith(k))
            if (!chave) throw new Error("rede: " + url)
            const r = await respostas[chave]()
            return { status: r.status, ok: r.status >= 200 && r.status < 300, text: async () => r.texto }
        })
    }
}))

const { LyricSearch, estadoDoStatus, filtrarPorArtista, enderecoPermitido } = await import("./LyricSearch")

const GENIUS = "https://genius.com/api/search/song"
const UG = "https://www.ultimate-guitar.com/search.php"
const lojaUG = (results: any[]) => `<div class="js-store" data-content="${JSON.stringify({ store: { page: { data: { results } } } }).replace(/"/g, "&quot;")}"></div>`
const tab = (n: number, artista: string) => ({ song_name: "Musica " + n, artist_name: artista, type: "Chords", tab_url: `https://tabs.ultimate-guitar.com/tab/x/musica-${n}` })
const jsonGenius = (hits: any[]) => JSON.stringify({ response: { sections: [{ hits }] } })

beforeEach(() => {
    for (const k of Object.keys(respostas)) delete respostas[k]
    LyricSearch.geniusIndisponivel = false
})

describe("estado pelo status HTTP", () => {
    it("2xx ok; 403/429 bloqueado; outros 4xx = o site respondeu que nao tem; 5xx falhou", () => {
        expect(estadoDoStatus(200)).toBe("ok")
        expect(estadoDoStatus(403)).toBe("bloqueado")
        expect(estadoDoStatus(429)).toBe("bloqueado")
        expect(estadoDoStatus(404)).toBe("vazio")
        expect(estadoDoStatus(410)).toBe("vazio")
        expect(estadoDoStatus(500)).toBe("falhou")
        expect(estadoDoStatus(503)).toBe("falhou")
    })
})

describe("filtro de artista do Ultimate Guitar", () => {
    const lista = [tab(1, "Chris Tomlin"), tab(2, "Chris Tomlin"), tab(3, "Chris Tomlin"), tab(4, "Hillsong")]
    it("nao pula resultados alternados (antes: RegExp com a bandeira g)", async () => {
        respostas[UG] = async () => ({ status: 200, texto: lojaUG(lista) })
        const r = await (LyricSearch as any).searchUltimateGuitar("Chris Tomlin", "Musica")
        expect(r.map((x: any) => x.title)).toEqual(["Musica 1", "Musica 2", "Musica 3"])
    })
    it("artista com ( nao lanca e nao zera", async () => {
        respostas[UG] = async () => ({ status: 200, texto: lojaUG(lista) })
        const r = await (LyricSearch as any).searchUltimateGuitar("Chris Tomlin (ao vivo", "Musica")
        expect(r.length).toBe(3)
    })
    it("sem acento e nos dois sentidos; se zerar, volta sem filtro", () => {
        expect(filtrarPorArtista([{ artist_name: "Aline Barros" }], "ALINE BARRÓS").length).toBe(1)
        expect(filtrarPorArtista([{ artist_name: "Aline Barros" }], "Aline Barros e Cia").length).toBe(1)
        expect(filtrarPorArtista([{ artist_name: "Hillsong" }, { artist_name: "Outro" }], "Ministério X feat. Y").length).toBe(2)
    })
})

describe("busca com rotulos: respondeu x falhou", () => {
    it("UG responde, Genius com pagina no lugar do JSON: Genius indisponivel (falha daquela fonte), UG respondeu", async () => {
        respostas[GENIUS] = async () => ({ status: 200, texto: "<!DOCTYPE html><html>desafio</html>" })
        respostas[UG] = async () => ({ status: 200, texto: lojaUG([tab(1, "A")]) })
        const r = await LyricSearch.buscarComRotulos("A", "Musica 1")
        expect(r.respondeu).toBe(1)
        expect(r.falhou).toBe(1)
        expect(r.fontes).toEqual({ Genius: "indisponivel", "Ultimate Guitar": "respondeu" })
        expect(r.resultados.map((x) => x.source)).toEqual(["Ultimate Guitar"])
        expect(LyricSearch.geniusIndisponivel).toBe(true)
    })
    it("Genius indisponivel nao e consultado de novo ate fechar o app", async () => {
        LyricSearch.geniusIndisponivel = true
        let chamou = false
        respostas[GENIUS] = async () => ((chamou = true), { status: 200, texto: jsonGenius([]) })
        respostas[UG] = async () => ({ status: 404, texto: lojaUG([]) })
        const r = await LyricSearch.buscarComRotulos("", "Nada")
        expect(chamou).toBe(false)
        expect(r.fontes.Genius).toBe("indisponivel")
    })
    it("UG 404 (o site diz que nao tem) conta como resposta", async () => {
        respostas[GENIUS] = async () => ({ status: 200, texto: jsonGenius([]) })
        respostas[UG] = async () => ({ status: 404, texto: lojaUG([]) })
        const r = await LyricSearch.buscarComRotulos("", "qzx")
        expect(r).toMatchObject({ respondeu: 2, falhou: 0, bloqueado: false, resultados: [] })
    })
    it("sem rede nas duas: 0 respostas, 2 falhas", async () => {
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r).toMatchObject({ respondeu: 0, falhou: 2, bloqueado: false })
    })
    it("UG 500 e HTML sem a loja: falhou, nunca 'respondeu'", async () => {
        respostas[GENIUS] = async () => ({ status: 503, texto: "" })
        respostas[UG] = async () => ({ status: 200, texto: "<html>outro formato</html>" })
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r).toMatchObject({ respondeu: 0, falhou: 2 })
    })
    it("UG 429: bloqueado", async () => {
        respostas[UG] = async () => ({ status: 429, texto: "" })
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r.bloqueado).toBe(true)
    })
    it("Genius com JSON: resultados com a pagina da musica", async () => {
        respostas[GENIUS] = async () => ({ status: 200, texto: jsonGenius([{ type: "song", result: { url: "https://genius.com/a-lyrics", title: "Santo", primary_artist: { name: "A" } } }]) })
        respostas[UG] = async () => ({ status: 404, texto: "" })
        const r = await LyricSearch.buscarComRotulos("A", "Santo")
        expect(r.resultados).toEqual([{ source: "Genius", key: "https://genius.com/a-lyrics", artist: "A", title: "Santo", originalQuery: "Santo A" }])
    })
})

describe("pegar a letra: respondeu x falhou", () => {
    const ug = { source: "Ultimate Guitar", key: "https://tabs.ultimate-guitar.com/tab/x/y", artist: "", title: "" } as const
    it("busca ok + rede caiu no pegar: falhou (nunca 'nao achou')", async () => {
        const r = await LyricSearch.pegarComRotulos(ug as any)
        expect(r).toEqual({ texto: "", estado: "falhou" })
    })
    it("pagina do UG com a letra: respondeu com o texto", async () => {
        respostas["https://tabs.ultimate-guitar.com"] = async () => ({ status: 200, texto: `<div class="js-store" data-content="${JSON.stringify({ store: { page: { data: { tab_view: { wiki_tab: { content: "[Chorus]\n[ch]G[/ch]Santo" } } } } } }).replace(/"/g, "&quot;")}"></div>` })
        const r = await LyricSearch.pegarComRotulos(ug as any)
        expect(r.estado).toBe("respondeu")
        expect(r.texto).toContain("[Chorus]")
        expect(r.texto).toContain("GSanto")
    })
    it("pagina do UG sem letra (veio no formato certo): respondeu vazio", async () => {
        respostas["https://tabs.ultimate-guitar.com"] = async () => ({ status: 200, texto: lojaUG([]) })
        expect(await LyricSearch.pegarComRotulos(ug as any)).toEqual({ texto: "", estado: "respondeu" })
    })
    it("pagina do Genius: le os blocos da letra com os rotulos", async () => {
        respostas["https://genius.com/a"] = async () => ({ status: 200, texto: `<div id="lyrics-root"><div data-lyrics-container="true">[Verse 1]<br>Linha um<br/>Linha &amp; dois</div><div data-lyrics-container="true">[Chorus]<br>Santo</div></div>` })
        const r = await LyricSearch.pegarComRotulos({ source: "Genius", key: "https://genius.com/a-lyrics", artist: "", title: "" })
        expect(r).toEqual({ texto: "[Verse 1]\nLinha um\nLinha & dois\n[Chorus]\nSanto", estado: "respondeu" })
    })
    it("pagina do Genius sem o bloco da letra: falhou", async () => {
        respostas["https://genius.com/a"] = async () => ({ status: 200, texto: "<html>outra coisa</html>" })
        expect((await LyricSearch.pegarComRotulos({ source: "Genius", key: "https://genius.com/a-lyrics", artist: "", title: "" })).estado).toBe("falhou")
    })
    it("endereco fora dos sites conhecidos nao e buscado", async () => {
        expect(enderecoPermitido("https://genius.com/x", "Genius")).toBe(true)
        expect(enderecoPermitido("http://genius.com/x", "Genius")).toBe(false)
        expect(enderecoPermitido("https://evil.com/genius.com", "Genius")).toBe(false)
        expect(enderecoPermitido("https://tabs.ultimate-guitar.com/tab/x", "Ultimate Guitar")).toBe(true)
        expect(enderecoPermitido("https://ultimate-guitar.com.evil.io/x", "Ultimate Guitar")).toBe(false)
        expect(await LyricSearch.pegarComRotulos({ source: "Ultimate Guitar", key: "file:///c:/x", artist: "", title: "" })).toEqual({ texto: "", estado: "falhou" })
    })
})
