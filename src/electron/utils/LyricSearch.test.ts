// Leva G (G1): a busca com rotulos do "organizar partes" separa "a fonte respondeu e nao achou" de "a fonte falhou"; o filtro de artista do
// Ultimate Guitar nao usa RegExp com o texto do usuario. net.fetch simulado (nada vai a internet).
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("axios", () => ({
    default: { get: vi.fn(async () => ({ data: "a,b\n" })) }
}))

const respostas: {
    [url: string]: () => Promise<{ status: number; texto: string }>
} = {}
vi.mock("electron", () => ({
    net: {
        fetch: vi.fn(async (url: string) => {
            const chave = Object.keys(respostas).find((k) => url.startsWith(k))
            if (!chave) throw new Error("rede: " + url)
            const r = await respostas[chave]()
            return {
                status: r.status,
                ok: r.status >= 200 && r.status < 300,
                text: async () => r.texto
            }
        })
    }
}))

const { LyricSearch, formasDoNome, estadoDoStatus, filtrarPorArtista, enderecoPermitido } = await import("./LyricSearch")

const GENIUS = "https://genius.com/api/search/song"
const UG = "https://www.ultimate-guitar.com/search.php"
const lojaUG = (results: any[]) => `<div class="js-store" data-content="${JSON.stringify({ store: { page: { data: { results } } } }).replace(/"/g, "&quot;")}"></div>`
const tab = (n: number, artista: string) => ({
    song_name: "Musica " + n,
    artist_name: artista,
    type: "Chords",
    tab_url: `https://tabs.ultimate-guitar.com/tab/x/musica-${n}`
})
const jsonGenius = (hits: any[]) => JSON.stringify({ response: { sections: [{ hits }] } })

beforeEach(() => {
    for (const k of Object.keys(respostas)) delete respostas[k]
    LyricSearch.geniusIndisponivel = false
    LyricSearch.geniusRecusas = 0
    LyricSearch.ugRecusouEm = 0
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
        const r = (await (LyricSearch as any).buscarUG("Chris Tomlin", "Musica")).resultados
        expect(r.map((x: any) => x.title)).toEqual(["Musica 1", "Musica 2", "Musica 3"])
    })
    it("artista com ( nao lanca e nao zera", async () => {
        respostas[UG] = async () => ({ status: 200, texto: lojaUG(lista) })
        const r = (await (LyricSearch as any).buscarUG("Chris Tomlin (ao vivo", "Musica")).resultados
        expect(r.length).toBe(3)
    })
    it("sem acento e nos dois sentidos; se zerar, volta sem filtro", () => {
        expect(filtrarPorArtista([{ artist_name: "Aline Barros" }], "ALINE BARRÓS").length).toBe(1)
        expect(filtrarPorArtista([{ artist_name: "Aline Barros" }], "Aline Barros e Cia").length).toBe(1)
        expect(filtrarPorArtista([{ artist_name: "Hillsong" }, { artist_name: "Outro" }], "Ministério X feat. Y").length).toBe(2)
    })
})

describe("busca com rotulos: respondeu x falhou", () => {
    it("UG responde, Genius com desafio no lugar do JSON: 1a vez bloqueado (volta), 2a seguida indisponivel ate fechar o app", async () => {
        respostas[GENIUS] = async () => ({
            status: 200,
            texto: "<!DOCTYPE html><html><head><title>Just a moment...</title></head></html>"
        })
        respostas[UG] = async () => ({ status: 200, texto: lojaUG([tab(1, "A")]) })
        const r1 = await LyricSearch.buscarComRotulos("A", "Musica 1")
        expect(r1.fontes).toEqual({
            Genius: "bloqueado",
            "Ultimate Guitar": "respondeu"
        })
        expect(LyricSearch.geniusIndisponivel).toBe(false)
        const r = await LyricSearch.buscarComRotulos("A", "Musica 1")
        expect(r.respondeu).toBe(1)
        expect(r.falhou).toBe(0)
        expect(r.indisponivel).toBe(1)
        expect(r.fontes).toEqual({
            Genius: "indisponivel",
            "Ultimate Guitar": "respondeu"
        })
        expect(r.resultados.map((x) => x.source)).toEqual(["Ultimate Guitar"])
        expect(LyricSearch.geniusIndisponivel).toBe(true)
    })
    it("segunda revisao 2: HTML qualquer no lugar do JSON (sem sinal forte de desafio) = falhou, nao derruba o Genius", async () => {
        respostas[GENIUS] = async () => ({
            status: 200,
            texto: '<!DOCTYPE html><html><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script><div class="g-recaptcha"></div></html>'
        })
        respostas[UG] = async () => ({ status: 404, texto: "" })
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r.fontes.Genius).toBe("falhou")
        expect(LyricSearch.geniusRecusas).toBe(0)
        expect(LyricSearch.geniusIndisponivel).toBe(false)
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
        expect(r).toMatchObject({
            respondeu: 2,
            falhou: 0,
            bloqueado: false,
            resultados: []
        })
    })
    it("sem rede nas duas: 0 respostas, 2 falhas", async () => {
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r).toMatchObject({ respondeu: 0, falhou: 2, bloqueado: false })
    })
    it("UG 500 e HTML sem a loja: falhou, nunca 'respondeu'", async () => {
        respostas[GENIUS] = async () => ({ status: 503, texto: "" })
        respostas[UG] = async () => ({
            status: 200,
            texto: "<html>outro formato</html>"
        })
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r).toMatchObject({ respondeu: 0, falhou: 2 })
    })
    it("UG 429: bloqueado", async () => {
        respostas[UG] = async () => ({ status: 429, texto: "" })
        const r = await LyricSearch.buscarComRotulos("", "x")
        expect(r.bloqueado).toBe(true)
    })
    it("Genius com JSON: resultados com a pagina da musica", async () => {
        respostas[GENIUS] = async () => ({
            status: 200,
            texto: jsonGenius([
                {
                    type: "song",
                    result: {
                        url: "https://genius.com/a-lyrics",
                        title: "Santo",
                        primary_artist: { name: "A" }
                    }
                }
            ])
        })
        respostas[UG] = async () => ({ status: 404, texto: "" })
        const r = await LyricSearch.buscarComRotulos("A", "Santo")
        expect(r.resultados).toEqual([
            {
                source: "Genius",
                key: "https://genius.com/a-lyrics",
                artist: "A",
                title: "Santo",
                originalQuery: "Santo A"
            }
        ])
    })
})

describe("pegar a letra: respondeu x falhou", () => {
    const ug = {
        source: "Ultimate Guitar",
        key: "https://tabs.ultimate-guitar.com/tab/x/y",
        artist: "",
        title: ""
    } as const
    it("busca ok + rede caiu no pegar: falhou (nunca 'nao achou')", async () => {
        const r = await LyricSearch.pegarComRotulos(ug as any)
        expect(r).toEqual({ texto: "", estado: "falhou" })
    })
    it("pagina do UG com a letra: respondeu com o texto", async () => {
        respostas["https://tabs.ultimate-guitar.com"] = async () => ({
            status: 200,
            texto: `<div class="js-store" data-content="${JSON.stringify({ store: { page: { data: { tab_view: { wiki_tab: { content: "[Chorus]\n[ch]G[/ch]Santo" } } } } } }).replace(/"/g, "&quot;")}"></div>`
        })
        const r = await LyricSearch.pegarComRotulos(ug as any)
        expect(r.estado).toBe("respondeu")
        expect(r.texto).toContain("[Chorus]")
        expect(r.texto).toContain("GSanto")
    })
    it("pagina do UG sem letra (veio no formato certo): respondeu vazio", async () => {
        respostas["https://tabs.ultimate-guitar.com"] = async () => ({
            status: 200,
            texto: lojaUG([])
        })
        expect(await LyricSearch.pegarComRotulos(ug as any)).toEqual({
            texto: "",
            estado: "respondeu"
        })
    })
    it("pagina do Genius: le os blocos da letra com os rotulos", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<div id="lyrics-root"><div data-lyrics-container="true">[Verse 1]<br>Linha um<br/>Linha &amp; dois</div><div data-lyrics-container="true">[Chorus]<br>Santo</div></div>`
        })
        const r = await LyricSearch.pegarComRotulos({
            source: "Genius",
            key: "https://genius.com/a-lyrics",
            artist: "",
            title: ""
        })
        expect(r).toEqual({
            texto: "[Verse 1]\nLinha um\nLinha & dois\n[Chorus]\nSanto",
            estado: "respondeu"
        })
    })
    it("pagina do Genius que nao e de musica (formato desconhecido): falhou", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: "<html>outra coisa</html>"
        })
        expect(
            (
                await LyricSearch.pegarComRotulos({
                    source: "Genius",
                    key: "https://genius.com/a-lyrics",
                    artist: "",
                    title: ""
                })
            ).estado
        ).toBe("falhou")
    })
    it("segunda revisao 2: pagina normal com scripts do Cloudflare (challenge-platform) e recaptcha: le a letra, nao e desafio", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<html><head><title>Santo Lyrics | Genius</title><script src="/cdn-cgi/challenge-platform/h/b/scripts/jsd/x/main.js"></script><script src="https://www.google.com/recaptcha/api.js"></script></head><body><div data-lyrics-container="true">[Chorus]<br>Santo</div></body></html>`
        })
        expect(
            await LyricSearch.pegarComRotulos({
                source: "Genius",
                key: "https://genius.com/a-lyrics",
                artist: "",
                title: ""
            })
        ).toEqual({ texto: "[Chorus]\nSanto", estado: "respondeu" })
        expect(LyricSearch.geniusIndisponivel).toBe(false)
    })
    it("segunda revisao 2: pagina normal com challenge-platform/recaptcha e sem o bloco da letra = falhou (nao derruba o Genius)", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<html><script src="/cdn-cgi/challenge-platform/h/b/main.js"></script><div class="captcha-box"></div><div id="lyrics-root"></div></html>`
        })
        expect(
            (
                await LyricSearch.pegarComRotulos({
                    source: "Genius",
                    key: "https://genius.com/a-lyrics",
                    artist: "",
                    title: ""
                })
            ).estado
        ).toBe("falhou")
        expect(LyricSearch.geniusRecusas).toBe(0)
    })
    it("segunda revisao 3: atributo sem aspas (data-lyrics-container=true) tambem e lido", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<div data-lyrics-container=true>[Verse]<br>Linha</div>`
        })
        expect(
            await LyricSearch.pegarComRotulos({
                source: "Genius",
                key: "https://genius.com/a-lyrics",
                artist: "",
                title: ""
            })
        ).toEqual({ texto: "[Verse]\nLinha", estado: "respondeu" })
    })
    it("segunda revisao 3: pagina da musica sem letra e sem aviso explicito (estrutura desconhecida) = falhou (volta)", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<div id="lyrics-root"><div class="LyricsPlaceholder"></div></div><meta property="og:url" content="https://genius.com/a-lyrics">`
        })
        expect(
            (
                await LyricSearch.pegarComRotulos({
                    source: "Genius",
                    key: "https://genius.com/a-lyrics",
                    artist: "",
                    title: ""
                })
            ).estado
        ).toBe("falhou")
    })
    it("revisao 3: pagina da musica no Genius sem letra (instrumental, ainda nao lancada) = respondeu sem letra", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<div id="lyrics-root"><div class="LyricsPlaceholder">This song is an instrumental</div></div>`
        })
        expect(
            await LyricSearch.pegarComRotulos({
                source: "Genius",
                key: "https://genius.com/a-lyrics",
                artist: "",
                title: ""
            })
        ).toEqual({ texto: "", estado: "respondeu" })
    })
    it("desafio na pagina do Genius: 1a vez bloqueado, 2 seguidos = Genius indisponivel; 503 com desafio tambem conta", async () => {
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<html><title>Just a moment...</title><div id="cf-chl-widget"></div></html>`
        })
        const g = {
            source: "Genius",
            key: "https://genius.com/a-lyrics",
            artist: "",
            title: ""
        } as const
        expect((await LyricSearch.pegarComRotulos(g as any)).estado).toBe("bloqueado")
        expect(LyricSearch.geniusIndisponivel).toBe(false)
        respostas["https://genius.com/a"] = async () => ({
            status: 503,
            texto: `<html><title>Just a moment...</title><script>window._cf_chl_opt={}</script></html>`
        })
        expect((await LyricSearch.pegarComRotulos(g as any)).estado).toBe("indisponivel")
        expect(LyricSearch.geniusIndisponivel).toBe(true)
    })
    it("um desafio, depois uma resposta normal: a contagem zera (nao sao seguidos)", async () => {
        const g = {
            source: "Genius",
            key: "https://genius.com/a-lyrics",
            artist: "",
            title: ""
        } as const
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<title>Just a moment...</title>`
        })
        await LyricSearch.pegarComRotulos(g as any)
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<div data-lyrics-container="true">[Chorus]<br>Santo</div>`
        })
        await LyricSearch.pegarComRotulos(g as any)
        respostas["https://genius.com/a"] = async () => ({
            status: 200,
            texto: `<title>Just a moment...</title>`
        })
        expect((await LyricSearch.pegarComRotulos(g as any)).estado).toBe("bloqueado")
        expect(LyricSearch.geniusIndisponivel).toBe(false)
    })
    it("endereco fora dos sites conhecidos nao e buscado", async () => {
        expect(enderecoPermitido("https://genius.com/x", "Genius")).toBe(true)
        expect(enderecoPermitido("http://genius.com/x", "Genius")).toBe(false)
        expect(enderecoPermitido("https://evil.com/genius.com", "Genius")).toBe(false)
        expect(enderecoPermitido("https://tabs.ultimate-guitar.com/tab/x", "Ultimate Guitar")).toBe(true)
        expect(enderecoPermitido("https://ultimate-guitar.com.evil.io/x", "Ultimate Guitar")).toBe(false)
        expect(
            await LyricSearch.pegarComRotulos({
                source: "Ultimate Guitar",
                key: "file:///c:/x",
                artist: "",
                title: ""
            })
        ).toEqual({ texto: "", estado: "falhou" })
    })
})

describe("revisao da leva G", () => {
    it("2: Genius com prazo/5xx conta como falhou; Genius recusado 2 vezes seguidas conta como indisponivel (a parte)", async () => {
        respostas[GENIUS] = async () => ({ status: 502, texto: "" })
        respostas[UG] = async () => ({ status: 404, texto: lojaUG([]) })
        expect(await LyricSearch.buscarComRotulos("", "x")).toMatchObject({
            respondeu: 1,
            falhou: 1,
            indisponivel: 0
        })
        respostas[GENIUS] = async () => ({ status: 429, texto: "" })
        expect(await LyricSearch.buscarComRotulos("", "x")).toMatchObject({
            respondeu: 1,
            falhou: 0,
            indisponivel: 0,
            bloqueado: true
        })
        expect(await LyricSearch.buscarComRotulos("", "x")).toMatchObject({
            respondeu: 1,
            falhou: 0,
            indisponivel: 1,
            bloqueado: false
        })
    })
    it("6: UG 429 nao descarta o que o Genius achou; depois o UG fica em pausa (sem pedido, 'indisponivel', nao 'bloqueado')", async () => {
        let pedidosUG = 0
        respostas[GENIUS] = async () => ({
            status: 200,
            texto: jsonGenius([
                {
                    type: "song",
                    result: {
                        url: "https://genius.com/a-lyrics",
                        title: "Santo",
                        primary_artist: { name: "A" }
                    }
                }
            ])
        })
        respostas[UG] = async () => ((pedidosUG += 1), { status: 429, texto: "" })
        const r = await LyricSearch.buscarComRotulos("A", "Santo")
        expect(r.bloqueado).toBe(true)
        expect(r.resultados.length).toBe(1)
        const r2 = await LyricSearch.buscarComRotulos("A", "Santo")
        expect(r2.fontes["Ultimate Guitar"]).toBe("indisponivel")
        expect(r2.bloqueado).toBe(false)
        expect(r2.resultados.length).toBe(1)
        expect(pedidosUG).toBe(1)
    })
})

describe("leva 45: a busca da janela Novo show", () => {
    const LETRAS = "https://solr.sscdn.co/letras/m1/"
    const letras = (docs: any[]) => async () => ({
        status: 200,
        texto: `LetrasSug(${JSON.stringify({ response: { docs } })})\n`
    })
    const doc = {
        id: "mus1",
        dns: "nivea-soares",
        url: "yeshua",
        art: "Nívea Soares",
        txt: "Yeshua"
    }
    const url = "https://genius.com/Nivea-soares-yeshua-lyrics"
    const hit = {
        type: "song",
        result: { url, title: "Yeshua", primary_artist: { name: "Nívea Soares" } }
    }

    it("as formas de perguntar: como digitado, sem o sinal, so o nome", () => {
        expect(formasDoNome("Yeshua")).toEqual(["Yeshua"])
        expect(formasDoNome("Yeshua (Ao Vivo) - Nívea Soares")).toEqual(["Yeshua (Ao Vivo) - Nívea Soares", "Yeshua (Ao Vivo) Nívea Soares", "Yeshua"])
        expect(formasDoNome("Yeshua | Nívea")).toEqual(["Yeshua | Nívea", "Yeshua Nívea", "Yeshua"])
        expect(formasDoNome("Bem-aventurado")).toEqual(["Bem-aventurado"])
        expect(formasDoNome("")).toEqual([])
    })

    it("Genius pelo pedido que o site aceita, e a letra pelo endereco da musica", async () => {
        respostas[GENIUS] = async () => ({ status: 200, texto: jsonGenius([hit]) })
        respostas[UG] = async () => ({ status: 200, texto: lojaUG([]) })
        respostas[LETRAS] = letras([doc])
        const r = await LyricSearch.search("", "Musica do Genius")
        expect(r.map((x) => [x.source, x.key])).toEqual([
            ["Genius", url],
            ["Letras", "nivea-soares/yeshua"]
        ])
        respostas[url] = async () => ({
            status: 200,
            texto: '<div data-lyrics-container="true"><div data-exclude-from-selection="true">3 ContributorsYeshua Lyrics</div>[Verso]<br>linha</div>'
        })
        expect(await LyricSearch.get(r[0])).toBe("[Verso]\nlinha")
        expect(await LyricSearch.get({ ...r[0], key: "https://outro.com/x" })).toBe("")
    })

    it("fonte que falhou nao vira 'nao achou' guardado: a proxima busca consulta de novo", async () => {
        expect(await LyricSearch.search("", "Falhou antes")).toEqual([])
        respostas[GENIUS] = async () => ({ status: 200, texto: jsonGenius([]) })
        respostas[UG] = async () => ({ status: 404, texto: "" })
        respostas[LETRAS] = letras([doc])
        expect((await LyricSearch.search("", "Falhou antes")).length).toBe(1)
        // agora todas responderam: fica guardado
        delete respostas[LETRAS]
        expect((await LyricSearch.search("", "Falhou antes")).length).toBe(1)
    })

    it("Letras: 'Musica - Artista' vazio tenta so o nome", async () => {
        const pedidos: string[] = []
        // a primeira chave que casa responde: "Yeshua " (com mais texto) vem vazio, so "Yeshua" acha
        respostas[LETRAS + "?q=Yeshua%20"] = letras([])
        respostas[LETRAS + "?q=Yeshua"] = letras([doc])
        const fetch = (await import("electron")).net.fetch as any
        fetch.mockClear()
        const r = await LyricSearch.search("", "Yeshua - Ninguem")
        for (const c of fetch.mock.calls) if (c[0].startsWith(LETRAS)) pedidos.push(decodeURIComponent(c[0].split("q=")[1]))
        expect(pedidos).toEqual(["Yeshua - Ninguem", "Yeshua Ninguem", "Yeshua"])
        expect(r.length).toBe(1)
    })

    it("Genius e UG sem nada para 'Nome (Ao Vivo)': tentam so o nome; os codigos do titulo viram letras", async () => {
        respostas[UG + "?title=Ousado%20Amor%20"] = async () => ({ status: 404, texto: "" })
        respostas[UG] = async () => ({ status: 200, texto: lojaUG([{ ...tab(1, "Isaias"), song_name: "Grande É" }]).replace("Grande É", "Grande &amp;Eacute;") })
        const r = await LyricSearch.search("", "Ousado Amor (Ao Vivo)")
        expect(r.map((x) => x.title)).toEqual(["Grande É"])
    })
})
