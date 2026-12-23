// Leva 44, Editar: a CONTA da aba Ficha (nome, categoria, informacoes). So os campos preenchidos aparecem; os outros entram por "Adicionar informação".
// Serve para musica e para apresentacao: quem decide o que cabe e o operador. Pura, sem store.

export const NOMES_DA_INFO: { [chave: string]: string } = {
    artist: "Artista",
    author: "Autor",
    key: "Tom",
    year: "Ano",
    composer: "Compositor",
    tradutor: "Tradutor",
    original: "Versão original",
    title: "Título",
    publisher: "Editora",
    copyright: "Direitos autorais",
    CCLI: "CCLI",
    number: "Número"
}
const ORDEM = Object.keys(NOMES_DA_INFO)
/** cabem dois por linha */
const CURTAS = new Set(["key", "year", "number", "CCLI"])

export type CampoDaFicha = { chave: string; rotulo: string; valor: string; curta: boolean }

const maiuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t)
/** meta tambem guarda coisa que nao e texto (aliancaLinguas): fica de fora */
const ehTexto = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number"

/** `extras` = os campos que a igreja criou (customMetadata.custom); `desligados` = os que ela tirou: so aparecem se tiverem valor */
export function camposDaFicha(e: { meta: { [k: string]: unknown } | null | undefined; extras?: string[]; desligados?: string[]; abertos?: string[] }): { preenchidos: CampoDaFicha[]; livres: CampoDaFicha[] } {
    const meta = e.meta || {}
    const abertos = new Set(e.abertos || [])
    const chaves = [...new Set([...ORDEM, ...(e.extras || []).filter(Boolean), ...Object.keys(meta).filter((k) => ehTexto(meta[k]))])]
    const preenchidos: CampoDaFicha[] = []
    const livres: CampoDaFicha[] = []
    for (const chave of chaves) {
        const bruto = meta[chave]
        const valor = ehTexto(bruto) ? String(bruto) : ""
        const campo = { chave, rotulo: NOMES_DA_INFO[chave] || maiuscula(chave), valor, curta: CURTAS.has(chave) }
        if (valor.trim() || abertos.has(chave)) preenchidos.push(campo)
        else if (!(e.desligados || []).includes(chave)) livres.push(campo)
    }
    return { preenchidos, livres }
}

/** o que da para tirar do nome da musica (o mesmo que o FreeShow sugeria): numero no comeco ou no fim, titulo sem numero */
export function sugestaoDaInfo(chave: string, nome: string): string {
    if (chave === "number") return nome.match(/^\d+/)?.[0] || nome.match(/\d+$/)?.[0] || ""
    if (chave === "title")
        return nome
            .replace(/[0-9\-.,!:;]/g, "")
            .replace(/\s+/g, " ")
            .trim()
    return ""
}

/** "14 de dezembro de 2026" */
export function dataPorExtenso(v: unknown): string {
    const d = v ? new Date(v as any) : null
    return d && !isNaN(d.getTime()) ? d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) : ""
}
