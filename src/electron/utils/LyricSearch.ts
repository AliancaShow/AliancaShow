import axios from "axios"
import { net } from "electron"
import type { LyricSearchResult } from "../../types/Main"

const lyricsSearchCache: Map<string, LyricSearchResult[]> = new Map()

// AliancaShow (leva G, G1): o "organizar partes" precisa saber, por fonte, se ela RESPONDEU (e nao achou) ou FALHOU (rede, prazo, 5xx,
// resposta em outro formato). "Nao achou" com resposta de verdade fica guardado e nunca e consultado de novo sozinho; falha volta na proxima rodada.
// 4xx (fora 403/429) e resposta do site ("nao tem"); 403/429 = recusou por excesso (bloqueado).
export type EstadoDaFonte = "respondeu" | "falhou" | "bloqueado" | "indisponivel"
// Revisao da leva G: "falhou" conta SO rede, prazo, 5xx ou formato inesperado. "indisponivel" (o Genius recusou: 403/429/desafio, fora do ar
// nesta sessao) fica a parte e NAO impede o "nao achou" quando a outra fonte respondeu; "falhou" impede (a musica volta na proxima rodada).
export type BuscaComRotulos = { resultados: LyricSearchResult[]; respondeu: number; falhou: number; indisponivel: number; bloqueado: boolean; fontes: { [fonte: string]: EstadoDaFonte } }
export type LetraComRotulos = { texto: string; estado: EstadoDaFonte }

/** o que o status HTTP diz: "ok" (2xx), "vazio" (4xx: o site respondeu que nao tem), "bloqueado" (403/429) ou "falhou" (5xx e o resto) */
export function estadoDoStatus(status: number): "ok" | "vazio" | "bloqueado" | "falhou" {
    if (status >= 200 && status < 300) return "ok"
    if (status === 403 || status === 429) return "bloqueado"
    if (status >= 400 && status < 500) return "vazio"
    return "falhou"
}

const semAcento = (t: string) =>
    String(t || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()

/** a pagina e um desafio do Cloudflare no lugar da resposta. So sinais fortes (titulo "Just a moment"/"Attention Required", cf-chl /
 *  cf_chl_opt): uma pagina normal tambem carrega /cdn-cgi/challenge-platform/... e recaptcha, e isso nao e desafio (segunda revisao, 2) */
export function paginaDeDesafio(html: string): boolean {
    return /<title>\s*(just a moment|attention required)|cf_chl_opt|cf-chl/i.test(html || "")
}

/** a pagina do Genius diz, com todas as letras, que nao tem letra (instrumental, ainda nao lancada/transcrita). Sem esse sinal positivo,
 *  pagina sem o bloco da letra = formato que nao conhecemos = falhou (volta), nunca "nao achou" (segunda revisao, 3) */
export function paginaSemLetraDoGenius(html: string): boolean {
    return /this song is an instrumental|lyrics for this song have yet to be (released|transcribed)/i.test(html || "")
}

/** filtro de artista do Ultimate Guitar: texto normalizado (sem acento, minusculas), "contem" nos dois sentidos. Nada de RegExp com o texto
 *  do usuario. Se o filtro zerar a lista, ficam os resultados sem filtro (quem escolhe confere o titulo). */
export function filtrarPorArtista<T extends { artist_name?: string }>(resultados: T[], artista: string): T[] {
    const a = semAcento(artista)
    if (!a) return resultados
    const filtrados = resultados.filter((r) => {
        const n = semAcento(r.artist_name || "")
        return !!n && (n.includes(a) || a.includes(n))
    })
    return filtrados.length ? filtrados : resultados
}

/** so paginas https dos sites conhecidos (o resultado vem do renderizador: nao se busca qualquer endereco) */
export function enderecoPermitido(url: string, fonte: "Genius" | "Ultimate Guitar"): boolean {
    try {
        const u = new URL(url)
        if (u.protocol !== "https:") return false
        if (fonte === "Genius") return u.hostname === "genius.com"
        return u.hostname === "ultimate-guitar.com" || u.hostname.endsWith(".ultimate-guitar.com")
    } catch (e) {
        // endereco invalido
        return false
    }
}
const LIMITE_MS = 8000
const BUSCA_MS = 5000
export class LyricSearch {
    static search = async (artist: string, title: string): Promise<LyricSearchResult[]> => {
        const cacheKey = artist + title
        if (lyricsSearchCache.has(cacheKey)) return lyricsSearchCache.get(cacheKey)!

        // AliancaShow (26/nov): cada fonte tem ate BUSCA_MS para responder; a que passar disso fica de fora (antes uma fonte lenta
        // segurava a busca inteira por ~28 s). Sem cache quando alguma estourou, para a proxima tentativa poder trazer tudo.
        let estourou = false
        const limitar = (p: Promise<LyricSearchResult[]>) =>
            Promise.race([
                p.catch(() => [] as LyricSearchResult[]),
                new Promise<LyricSearchResult[]>((resolve) =>
                    setTimeout(() => {
                        estourou = true
                        resolve([])
                    }, BUSCA_MS)
                )
            ])
        const fontes = [LyricSearch.searchGenius(artist, title), LyricSearch.searchUltimateGuitar(artist, title), LyricSearch.searchLetras(title), LyricSearch.searchHymnary(title)]
        const results = await Promise.all(fontes.map(limitar))
        const joinedResults: LyricSearchResult[] = results.flat()

        if (!estourou) lyricsSearchCache.set(cacheKey, joinedResults)
        return joinedResults
    }

    // AliancaShow (leva F, revisao): o site recusou por excesso (HTTP 403/429). O lote de organizar partes le e zera isto a cada pedido
    // e para de consultar a internet quando vem true (insistir so piora o bloqueio).
    static recusou = false
    private static anotarRecusa = (err: unknown) => {
        const msg = String((err as any)?.status || "") + " " + String((err as any)?.message || err || "")
        if (/\b(403|429)\b/.test(msg)) LyricSearch.recusou = true
    }
    // AliancaShow (leva F, organizar partes; leva G, G1): so as fontes que trazem os rotulos das partes ([Verse 1], [Chorus], [Refrão]...): Genius e
    // Ultimate Guitar. Cada uma com ate BUSCA_MS. Sem cache (o lote consulta uma musica por vez, com pausa, e nao repete).
    // Devolve, alem dos resultados, quantas fontes responderam de verdade e quantas falharam (por pedido, nunca estatico).
    // Genius: so pelo net.fetch do Electron, de forma honesta. Se ele recusar (403/429 ou desafio do Cloudflare) 2 vezes SEGUIDAS, fica
    // "indisponivel" ate fechar o app; a 1a recusa so vale como "bloqueado" naquele pedido (a musica volta). O lote segue com o UG.
    static geniusIndisponivel = false
    static geniusRecusas = 0
    static RECUSAS_PARA_DESISTIR = 2
    private static recusaDoGenius = (): EstadoDaFonte => {
        LyricSearch.geniusRecusas++
        if (LyricSearch.geniusRecusas < LyricSearch.RECUSAS_PARA_DESISTIR) return "bloqueado"
        LyricSearch.geniusIndisponivel = true
        return "indisponivel"
    }
    // UG recusou (403/429): nao se insiste por UG_PAUSA_MS (insistir so piora o bloqueio); nesse tempo ele conta como "indisponivel" (fora do
    // ar, como o Genius indisponivel), sem pedido: a consulta segue so com o Genius e nao vira "bloqueado" (segunda revisao, 1)
    static ugRecusouEm = 0
    static UG_PAUSA_MS = 10 * 60 * 1000
    static buscarComRotulos = async (artist: string, title: string): Promise<BuscaComRotulos> => {
        const prazo = <T>(p: Promise<T>, falha: T) => Promise.race([p.catch(() => falha), new Promise<T>((resolve) => setTimeout(() => resolve(falha), BUSCA_MS + 500))])
        const falhou = { estado: "falhou" as EstadoDaFonte, resultados: [] as LyricSearchResult[] }
        const ugEmPausa = LyricSearch.ugRecusouEm > 0 && Date.now() - LyricSearch.ugRecusouEm < LyricSearch.UG_PAUSA_MS
        const [genius, ug] = await Promise.all([
            LyricSearch.geniusIndisponivel ? Promise.resolve({ estado: "indisponivel" as EstadoDaFonte, resultados: [] }) : prazo(LyricSearch.buscarGenius(artist, title), falhou),
            ugEmPausa ? Promise.resolve({ estado: "indisponivel" as EstadoDaFonte, resultados: [] }) : prazo(LyricSearch.buscarUG(artist, title), falhou)
        ])
        if (ug.estado === "bloqueado" && !ugEmPausa) LyricSearch.ugRecusouEm = Date.now()
        const fontes = { Genius: genius.estado, "Ultimate Guitar": ug.estado }
        const estados = Object.values(fontes)
        // o que uma fonte achou nunca e descartado porque a outra recusou (403/429 do UG nao apaga o resultado do Genius)
        return {
            resultados: [...genius.resultados, ...ug.resultados],
            respondeu: estados.filter((e) => e === "respondeu").length,
            falhou: estados.filter((e) => e === "falhou").length,
            indisponivel: estados.filter((e) => e === "indisponivel").length,
            bloqueado: estados.includes("bloqueado"),
            fontes
        }
    }

    /** pega o texto do resultado escolhido, dizendo se a fonte respondeu (texto vazio = a pagina veio, sem letra) ou falhou */
    static pegarComRotulos = async (song: LyricSearchResult): Promise<LetraComRotulos> => {
        const falhou: LetraComRotulos = { texto: "", estado: "falhou" }
        if (song?.source !== "Genius" && song?.source !== "Ultimate Guitar") return falhou
        if (!enderecoPermitido(song.key, song.source)) return falhou
        const pedido = song.source === "Genius" ? LyricSearch.pegarGenius(song.key) : LyricSearch.pegarUG(song.key)
        return Promise.race([pedido.catch(() => falhou), new Promise<LetraComRotulos>((resolve) => setTimeout(() => resolve(falhou), LIMITE_MS + 500))])
    }

    /** um pedido com prazo. Lanca em erro de rede/prazo (= falhou) */
    private static pedir = async (url: string, headers: Record<string, string>, ms: number) => {
        const r = await net.fetch(url, { headers, signal: AbortSignal.timeout(ms) })
        return { status: r.status, texto: await r.text() }
    }

    private static geniusHeaders = { Accept: "application/json" }
    private static buscarGenius = async (artist: string, title: string): Promise<{ estado: EstadoDaFonte; resultados: LyricSearchResult[] }> => {
        const q = [title, artist].filter(Boolean).join(" ")
        let r: { status: number; texto: string }
        try {
            r = await LyricSearch.pedir(`https://genius.com/api/search/song?per_page=5&q=${encodeURIComponent(q)}`, LyricSearch.geniusHeaders, BUSCA_MS)
        } catch (err) {
            // rede ou prazo
            return { estado: "falhou", resultados: [] }
        }
        const st = estadoDoStatus(r.status)
        if (st === "bloqueado" || (r.status === 503 && paginaDeDesafio(r.texto))) return { estado: LyricSearch.recusaDoGenius(), resultados: [] }
        if (st === "vazio") return { estado: "respondeu", resultados: [] }
        if (st === "falhou") return { estado: "falhou", resultados: [] }
        let json: any
        try {
            json = JSON.parse(r.texto)
        } catch (err) {
            // desafio no lugar do JSON = recusa; outra pagina qualquer = formato inesperado (falhou, volta)
            if (paginaDeDesafio(r.texto)) return { estado: LyricSearch.recusaDoGenius(), resultados: [] }
            return { estado: "falhou", resultados: [] }
        }
        const secoes = json?.response?.sections
        if (!Array.isArray(secoes)) return { estado: "falhou", resultados: [] }
        LyricSearch.geniusRecusas = 0
        const hits = secoes.flatMap((x: any) => (Array.isArray(x?.hits) ? x.hits : [])).filter((h: any) => h?.type === "song" && h?.result?.url)
        const resultados = hits.slice(0, 3).map((h: any) => ({ source: "Genius", key: String(h.result.url), artist: String(h.result.primary_artist?.name || h.result.artist_names || ""), title: String(h.result.title || ""), originalQuery: q }) as LyricSearchResult)
        return { estado: "respondeu", resultados }
    }

    private static pegarGenius = async (url: string): Promise<LetraComRotulos> => {
        const r = await LyricSearch.pedir(url, { Accept: "text/html" }, LIMITE_MS)
        const st = estadoDoStatus(r.status)
        if (st === "bloqueado" || (r.status === 503 && paginaDeDesafio(r.texto))) return { texto: "", estado: LyricSearch.recusaDoGenius() }
        if (st === "vazio") return { texto: "", estado: "respondeu" }
        if (st === "falhou") return { texto: "", estado: "falhou" }
        // primeiro a letra (uma pagina normal pode ter scripts do Cloudflare/recaptcha); so sem letra se olha se e desafio
        const texto = LyricSearch.letraDaPaginaDoGenius(r.texto)
        if (texto) {
            LyricSearch.geniusRecusas = 0
            return { texto, estado: "respondeu" }
        }
        if (paginaDeDesafio(r.texto)) return { texto: "", estado: LyricSearch.recusaDoGenius() }
        if (paginaSemLetraDoGenius(r.texto)) {
            LyricSearch.geniusRecusas = 0
            return { texto: "", estado: "respondeu" }
        }
        return { texto: "", estado: "falhou" }
    }

    /** a letra de uma pagina do Genius (os blocos [data-lyrics-container], com os rotulos [Verse]/[Chorus]). null = a pagina nao tem o bloco */
    static letraDaPaginaDoGenius(html: string): string | null {
        // o atributo pode vir com ou sem aspas (data-lyrics-container=true)
        if (!/data-lyrics-container\s*=\s*["']?true\b/i.test(html)) return null
        const parse = require("node-html-parser").default
        const doc = parse(html)
        const blocos = doc.querySelectorAll("[data-lyrics-container]").filter((x: any) => String(x.getAttribute("data-lyrics-container") || "").toLowerCase() === "true")
        if (!blocos.length) return null
        return blocos
            .map((x: any) => {
                x.querySelectorAll("br").forEach((y: any) => y.replaceWith("\n"))
                return String(x.text || "")
            })
            .join("\n")
            .trim()
    }

    private static buscarUG = async (artist: string, title: string): Promise<{ estado: EstadoDaFonte; resultados: LyricSearchResult[] }> => {
        let r: { status: number; texto: string }
        try {
            r = await LyricSearch.pedir(`https://www.ultimate-guitar.com/search.php?title=${encodeURIComponent(title)}&type=300`, LyricSearch.ugHeaders, BUSCA_MS)
        } catch (err) {
            // rede ou prazo
            return { estado: "falhou", resultados: [] }
        }
        const st = estadoDoStatus(r.status)
        if (st === "bloqueado") return { estado: "bloqueado", resultados: [] }
        if (st === "falhou") return { estado: "falhou", resultados: [] }
        const results = LyricSearch.parseUGStore(r.texto)?.store?.page?.data?.results
        if (!Array.isArray(results)) return st === "vazio" ? { estado: "respondeu", resultados: [] } : { estado: "falhou", resultados: [] }
        const query = artist ? `${title} ${artist}` : title
        return { estado: "respondeu", resultados: LyricSearch.resultadosUG(results, artist).map((song: any) => LyricSearch.convertUltimateGuitarToResult(song, query)) }
    }

    /** os resultados que servem: sem "pro"/propaganda, so paginas de cifra do UG; o filtro de artista; no maximo 3 */
    static resultadosUG(results: any[], artist: string): any[] {
        const bons = results.filter((r: any) => r && r.type?.toLowerCase() !== "pro" && r.marketing_type === undefined && typeof r.tab_url === "string" && enderecoPermitido(r.tab_url, "Ultimate Guitar"))
        return filtrarPorArtista(bons, artist).slice(0, 3)
    }

    private static pegarUG = async (url: string): Promise<LetraComRotulos> => {
        const r = await LyricSearch.pedir(url, LyricSearch.ugHeaders, LIMITE_MS)
        const st = estadoDoStatus(r.status)
        if (st === "bloqueado") {
            LyricSearch.ugRecusouEm = Date.now()
            return { texto: "", estado: "bloqueado" }
        }
        if (st === "vazio") return { texto: "", estado: "respondeu" }
        if (st === "falhou") return { texto: "", estado: "falhou" }
        const store = LyricSearch.parseUGStore(r.texto)
        if (!store?.store?.page?.data) return { texto: "", estado: "falhou" }
        const content: string = store.store.page.data.tab_view?.wiki_tab?.content || ""
        return { texto: content ? LyricSearch.decodeHtmlEntities(content.replace(/(\[\/ch\]|\[\/tab\]|\[tab\]|\[ch\])/gi, "").replace(/^[ \t]+/gm, "")) : "", estado: "respondeu" }
    }

    // AliancaShow (26/nov): a resposta sempre volta, em ate 8 s. Antes, uma fonte que recusava (Letras.mus.br
    // respondendo 403) virava erro sem tratamento e a janela ficava carregando para sempre.
    static get(song: LyricSearchResult): Promise<string> {
        let pedido: Promise<string>
        if (song.source === "Genius") pedido = LyricSearch.getGenius(song)
        else if (song.source === "Hymnary") pedido = LyricSearch.getHymnary(song)
        else if (song.source === "Letras") pedido = LyricSearch.getLetras(song)
        else if (song.source === "Ultimate Guitar") pedido = LyricSearch.getUltimateGuitar(song)
        else return Promise.resolve("")

        const seguro = pedido.catch((err) => {
            console.error("Lyric fetch error:", err)
            return ""
        })
        const limite = new Promise<string>((resolve) => setTimeout(() => resolve(""), LIMITE_MS))
        return Promise.race([seguro, limite])
    }

    // GENIUS
    private static getGeniusClient = () => {
        const Genius = require("genius-lyrics")
        return new Genius.Client()
    }

    private static searchGenius = async (artist: string, title: string) => {
        try {
            const client = this.getGeniusClient()
            const songs = await client.songs.search(title + artist)
            if (songs.length > 3) songs.splice(3, songs.length - 3)
            return songs.map((song: any) => LyricSearch.convertGenuisToResult(song, title + artist))
        } catch (err) {
            LyricSearch.anotarRecusa(err)
            console.error(err)
            return []
        }
    }

    // Would greatly prefer to just load via url or id, but the api fails often with these methods (malformed json)
    private static getGenius = async (song: LyricSearchResult) => {
        try {
            const client = this.getGeniusClient()
            const searchedSongs = await client.songs.search(song.originalQuery || "")
            let result = ""
            for (const searchedSong of searchedSongs) {
                if (searchedSong.id.toString() === song.key) {
                    result = await searchedSong.lyrics()
                    // remove extra song info
                    const songInfo = result.indexOf("Read More")
                    if (songInfo > -1) result = result.slice(songInfo + 9).trim()
                    break
                }
            }
            return result
        } catch (err) {
            LyricSearch.anotarRecusa(err)
            console.error(err)
            return ""
        }
    }

    private static convertGenuisToResult = (geniusResult: any, originalQuery: string) => {
        return {
            source: "Genius",
            key: geniusResult.id.toString(),
            artist: geniusResult.artist.name,
            title: geniusResult.title,
            originalQuery
        } as LyricSearchResult
    }

    // HYMNARY
    private static searchHymnary = async (title: string) => {
        try {
            const url = `https://hymnary.org/search?qu=%20tuneTitle%3A${encodeURIComponent(title)}%20media%3Atext%20in%3Atexts&export=csv`
            const response = await axios.get(url)
            const csv = await response.data
            if (typeof csv !== "string") return []
            const songs = LyricSearch.csvToArray(csv, ",")
            if (songs.length > 0) songs.splice(0, 1)
            for (let i = songs.length - 1; i >= 0; i--) if (songs[i].length < 7) songs.splice(i, 1)
            if (songs.length > 3) songs.splice(3, songs.length - 3)
            return songs.map((song: any) => LyricSearch.convertHymnaryToResult(song, title))
        } catch (err) {
            console.error(err)
            return []
        }
    }

    private static getHymnary = async (song: LyricSearchResult) => {
        const url = `https://hymnary.org/text/${song.key}`
        const response = await axios.get(url)
        const html = await response.data
        if (typeof html !== "string") return ""
        return this.getLyricFromHtml(html, /<div property=['"]text['"]>([\s\S]*?)<\/div>/g)
    }

    private static convertHymnaryToResult = (hymnaryResult: any, originalQuery: string) => {
        return {
            source: "Hymnary",
            key: hymnaryResult[4],
            artist: hymnaryResult[6],
            title: hymnaryResult[0],
            originalQuery
        } as LyricSearchResult
    }

    // Letras
    private static searchLetras = async (title: string) => {
        try {
            const url = `https://solr.sscdn.co/letras/m1/?q=${encodeURIComponent(title)}`
            const response = await axios.get(url)
            const data = response.data
            if (typeof data !== "string") return []
            const json = JSON.parse(data.replace("LetrasSug(", "").slice(0, -2))
            const songs = json.response.docs.filter((a: any) => a.id.startsWith("mus"))
            return songs.map((song: any) => LyricSearch.convertLetrasToResult(song, title))
        } catch (err) {
            console.error(err)
            return []
        }
    }

    private static convertLetrasToResult = (letrasResult: any, originalQuery: string) => {
        return {
            source: "Letras",
            key: `${letrasResult.dns}/${letrasResult.url}`,
            artist: letrasResult.art,
            title: letrasResult.txt,
            originalQuery
        } as LyricSearchResult
    }

    private static getLetras = async (song: LyricSearchResult) => {
        const url = `https://www.letras.mus.br/${song.key}`
        const html = await LyricSearch.ugFetch(url)
        if (typeof html !== "string") return ""
        return this.getLyricFromHtml(html, /<div class=\"lyric-original\">([\s\S]*?)<\/div>/g)
    }

    private static getLyricFromHtml = (songHtml: string, regex: RegExp) => {
        let result = ""
        const match = regex.exec(songHtml)
        if (match) {
            result = match[0]
            result = result.replace(/<br\s*\/?>/gi, "\n")
            result = result.replaceAll("\n\n", "\n").replaceAll("\n\r\n", "\n")
            result = result.replaceAll("</p>", "\n\n")
            result = result.replaceAll("\n\n\n", "\n\n").replaceAll("\n\r\n\n", "\n\n")
            result = result.replace(/<[^>]*>?/gm, "")
            result = result.replaceAll("&#39;", "'")

            const lines = result.split("\n")
            const newLines: string[] = []
            lines.pop() // remove source
            lines.forEach((line) => {
                const contents = line.replace(/^\d+\s+/gm, "").trim() // remove leading numbers
                newLines.push(contents)
            })
            result = newLines.join("\n").trim()
        }
        return result
    }

    // ULTIMATE GUITAR
    private static ugHeaders = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    private static parseUGStore = (html: string) => {
        const match = html.match(/class=['"]js-store['"][^>]*data-content=['"]([^'"]+)['"]/)
        if (!match) return null
        try {
            return JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&"))
        } catch {
            return null
        }
    }

    private static ugFetch = async (url: string) => {
        const response = await net.fetch(url, { headers: LyricSearch.ugHeaders, signal: AbortSignal.timeout(LIMITE_MS) })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.text()
    }

    private static searchUltimateGuitar = async (artist: string, title: string) => {
        try {
            const query = artist ? `${title} ${artist}` : title
            const url = `https://www.ultimate-guitar.com/search.php?title=${encodeURIComponent(title)}&type=300`
            const html = await LyricSearch.ugFetch(url)
            const store = LyricSearch.parseUGStore(html)
            let results: any[] = store?.store?.page?.data?.results
            if (!Array.isArray(results)) return []

            // AliancaShow (leva G, G1): filtro de artista sem RegExp montada com o texto do usuario (a bandeira "g" pulava resultados alternados
            // e um "(" no nome lancava erro); se o filtro zerar a lista, ficam os 3 primeiros
            results = results.filter((r: any) => r.type?.toLowerCase() !== "pro" && r.marketing_type === undefined)
            return filtrarPorArtista(results, artist)
                .slice(0, 3)
                .map((song: any) => LyricSearch.convertUltimateGuitarToResult(song, query))
        } catch (err) {
            LyricSearch.anotarRecusa(err)
            console.error("Ultimate Guitar search error:", err)
            return []
        }
    }

    private static getUltimateGuitar = async (song: LyricSearchResult) => {
        try {
            const html = await LyricSearch.ugFetch(song.key)
            const store = LyricSearch.parseUGStore(html)
            const content: string = store?.store?.page?.data?.tab_view?.wiki_tab?.content
            if (content) return LyricSearch.decodeHtmlEntities(content.replace(/(\[\/ch\]|\[\/tab\]|\[tab\]|\[ch\])/gi, "").replace(/^[ \t]+/gm, ""))
            return ""
        } catch (err) {
            LyricSearch.anotarRecusa(err)
            console.error(err)
            return ""
        }
    }

    private static convertUltimateGuitarToResult = (ultimateGuitarResult: any, originalQuery: string) => {
        return {
            source: "Ultimate Guitar",
            key: ultimateGuitarResult.tab_url || ultimateGuitarResult.url || "",
            artist: ultimateGuitarResult.artist_name || ultimateGuitarResult.artist || "",
            title: ultimateGuitarResult.song_name || ultimateGuitarResult.title || "",
            originalQuery
        } as LyricSearchResult
    }

    private static decodeHtmlEntities(text: string) {
        const namedEntities: Record<string, string> = {
            amp: "&",
            apos: "'",
            nbsp: " ",
            quot: '"',
            lt: "<",
            gt: ">",
            lsquo: "'",
            rsquo: "'",
            ldquo: '"',
            rdquo: '"',
            hellip: "...",
            ndash: "-",
            mdash: "-",
        }

        // AliancaShow (26/nov): acentos (&iacute; &atilde; &ccedil; ...) = letra + acento combinante, normalizado
        const acentos: Record<string, string> = { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", uml: "\u0308", cedil: "\u0327" }
        text = text.replace(/&([a-z])(acute|grave|circ|tilde|uml|cedil);/gi, (_, letra: string, acento: string) => (letra + acentos[acento.toLowerCase()]).normalize("NFC"))

        return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (_, entity: string) => {
            if (entity[0] === "#") {
                const codePoint = entity[1].toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10)
                return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : _
            }

            return namedEntities[entity.toLowerCase()] || _
        })
    }

    // ref: http://stackoverflow.com/a/1293163/2343
    // This will parse a delimited string into an array of
    // arrays. The default delimiter is the comma, but this
    // can be overriden in the second argument.
    static csvToArray(strData: string, strDelimiter: string) {
        strDelimiter = strDelimiter || ","

        const objPattern = new RegExp("(\\" + strDelimiter + "|\\r?\\n|\\r|^)" + '(?:"([^"]*(?:""[^"]*)*)"|' + '([^"\\' + strDelimiter + "\\r\\n]*))", "gi")

        const arrData: string[][] = [[]]
        let arrMatches: RegExpExecArray | null = null
        while ((arrMatches = objPattern.exec(strData))) {
            const strMatchedDelimiter = arrMatches[1]
            if (strMatchedDelimiter.length && strMatchedDelimiter !== strDelimiter) {
                arrData.push([])
            }

            let strMatchedValue: string
            if (arrMatches[2]) strMatchedValue = arrMatches[2].replace(new RegExp('""', "g"), '"')
            else strMatchedValue = arrMatches[3]

            arrData[arrData.length - 1].push(strMatchedValue)
        }
        return arrData
    }
}
