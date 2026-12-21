// Leva 42 (segunda lingua): a CONTA do original da musica. Pura: le meta.original ("Título (Artista)"), escolhe o resultado da busca e
// estranha letra que nao parece ingles.

/**
 * "Raise a Hallelujah (Bethel Music (Jonathan David))" -> titulo + artista. O artista e o ULTIMO par de parenteses, contando os de dentro:
 * "Open Heaven (River Wild) (Hillsong Worship)" -> "Open Heaven (River Wild)" / "Hillsong Worship".
 */
export function lerOriginal(original: unknown): { titulo: string; artista: string } | null {
    const t = typeof original === "string" ? original.trim() : ""
    if (!t) return null
    if (!t.endsWith(")")) return { titulo: t, artista: "" }
    let fundo = 0
    for (let i = t.length - 1; i > 0; i--) {
        if (t[i] === ")") fundo++
        else if (t[i] === "(" && --fundo === 0) return { titulo: t.slice(0, i).trim(), artista: t.slice(i + 1, -1).trim() }
    }
    return { titulo: t, artista: "" }
}

/** so o primeiro artista, para a busca ("Jesus Culture / Will Reagan" -> "Jesus Culture") */
export const primeiroArtista = (artista: string): string => artista.split(/\s*(?:\/|\(|\bfeat\b\.?|\bft\.)\s*/i)[0].trim()

const semParenteses = (t: string) => t.replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
const normal = (t: unknown) =>
    String(t || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
/** palavras que muitos artistas tem em comum: sozinhas nao provam nada */
const COMUNS = new Set(["music", "worship", "the", "and", "de", "church", "band", "live", "city"])
/** outra gravacao ou outra lingua da mesma musica */
const OUTRA_VERSAO = /\b(traduco|traduc|translation|spanish|espanol|portugues|portuguese|remix|karaoke|instrumental)/

/** o resultado que bate com o titulo E o artista; sem certeza = null (a pessoa escolhe). Paginas de traducao nunca */
export function escolherResultado<T extends { title?: string; artist?: string }>(resultados: T[], titulo: string, artista: string): T | null {
    const alvos = new Set([normal(titulo), normal(semParenteses(titulo))].filter(Boolean))
    const nomes = normal(artista)
        .split(" ")
        .filter((p) => p.length > 1 && !COMUNS.has(p))
    if (!alvos.size || !nomes.length) return null
    const servem = resultados.filter((r) => {
        const quem = normal(r.artist).split(" ")
        return nomes.some((n) => quem.includes(n)) && !OUTRA_VERSAO.test(`${normal(r.artist)} ${normal(r.title)}`)
    })
    // o titulo inteiro antes do titulo sem os parenteses
    return servem.find((r) => normal(r.title) === normal(titulo)) || servem.find((r) => alvos.has(normal(r.title)) || alvos.has(normal(semParenteses(r.title || "")))) || null
}

const PALAVRAS = {
    ingles: ["the", "and", "you", "your", "my", "is", "of", "to", "in", "i", "we", "are", "will", "all", "for"],
    português: ["que", "não", "em", "meu", "teu", "eu", "o", "do", "da", "um", "é", "com", "sou", "minha"],
    espanhol: ["que", "en", "mi", "tu", "yo", "el", "la", "los", "del", "un", "es", "con", "soy", "y"]
}
/** a letra parece estar em outra lingua? null = parece ingles, ou texto curto demais para dizer */
export function pareceOutraLingua(texto: string): "português" | "espanhol" | null {
    const palavras =
        semParenteses(texto)
            .toLowerCase()
            .match(/\p{L}+/gu) || []
    if (palavras.length < 12) return null
    const conta = (l: string[]) => palavras.filter((p) => l.includes(p)).length
    const en = conta(PALAVRAS.ingles)
    const pt = conta(PALAVRAS.português)
    const es = conta(PALAVRAS.espanhol)
    if (Math.max(pt, es) <= en) return null
    return pt >= es ? "português" : "espanhol"
}
