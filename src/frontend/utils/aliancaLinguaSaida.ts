// Leva K (segunda lingua, desenho LETRA-INGLES-desenho.md v2): a parte da SAIDA. Pura e sem import (entra no fecho da janela de saida pelo
// output.ts). Cada linha PT do item da letra leva a sua traducao logo abaixo, no estilo da caixa 2 do modelo irmao ("Aliança Letras + 2ª
// lingua"). A traducao vai como um pedaco a mais NA MESMA linha (span em bloco): o numero de linhas do item nao muda, entao "linhas por vez"
// continua contando linhas PT e cada uma leva o seu par. Sem a lingua (ou sem nada para mostrar) devolve os MESMOS itens (byte a byte o de hoje).
//
// Dado (no slide, nao no item: o editor de texto do FreeShow refaz itens e linhas, o slide sobrevive):
//   slide.aliancaLinguas = { en: { linhas: ["...", "", ...], bloco?: [...], base?: [...], origem?, revisado?, maquina?: [bool...] }, es: {...} }
//   linhas[j] = traducao da linha j do item da letra ("" = falta); bloco presente = modo bloco (linhas ignoradas).
//   D8: o PT mudou e o numero de linhas tambem -> a traducao antiga vai inteira em bloco sob o PT (ainda mostra).

export type CodigoLingua = "en" | "es"
export const CODIGOS_LINGUA: CodigoLingua[] = ["en", "es"]
export const NOMES_LINGUA: { [c in CodigoLingua]: string } = { en: "Inglês", es: "Español" }

export type OrigemDaLingua = "original" | "pessoa" | "maquina"
export type LinguaDoSlide = {
    linhas?: string[]
    bloco?: string[]
    /** o PT (linhas do item da letra) no momento em que gravou: acha a edicao do PT (D8) */
    base?: string[]
    origem?: OrigemDaLingua
    revisado?: boolean
    /** por linha: veio do rascunho de maquina */
    maquina?: boolean[]
}
export type LinguasDoSlide = { [codigo: string]: LinguaDoSlide | undefined }

type Texto = { value?: string; style?: string; [k: string]: any }
type Linha = { align?: string; text?: Texto[]; [k: string]: any }
type ItemDaSaida = { type?: string; lines?: Linha[]; fromTemplate?: boolean; aliancaLingua?: boolean; style?: string; [k: string]: any }
type SlideComLingua = { items?: ItemDaSaida[]; aliancaLinguas?: LinguasDoSlide | null; [k: string]: any } | null | undefined

/** o estilo do pedaco da traducao, lido da caixa 2 do modelo irmao */
export type EstiloDaLingua = { texto: string; alinhamento: string }

const ehTexto = (i: ItemDaSaida | null | undefined) => !!i && (i.type || "text") === "text"
const cheio = (t: unknown) => typeof t === "string" && t.trim().length > 0
export const textoDaLinha = (l: Linha | null | undefined): string => (l?.text || []).map((t) => t?.value || "").join("")
const textoDoItem = (i: ItemDaSaida) => (i.lines || []).map(textoDaLinha).join("")

/** a caixa da letra: a primeira caixa de texto que nao veio do modelo e tem texto. -1 = nenhuma */
export function indiceDaLetra(itens: ItemDaSaida[] | null | undefined): number {
    if (!Array.isArray(itens)) return -1
    return itens.findIndex((i) => ehTexto(i) && !i.fromTemplate && textoDoItem(i).trim().length > 0)
}

/** as linhas PT do item da letra (texto de cada linha, "" para linha vazia) */
export function linhasDaLetra(slide: SlideComLingua): string[] {
    const itens = slide?.items || []
    const i = indiceDaLetra(itens)
    return i < 0 ? [] : (itens[i].lines || []).map(textoDaLinha)
}

export function linguaDoSlide(slide: SlideComLingua, codigo: string | null | undefined): LinguaDoSlide | null {
    if (!codigo || !slide) return null
    const l = slide.aliancaLinguas?.[codigo]
    return l && typeof l === "object" && !Array.isArray(l) ? l : null
}

/** ha algo da lingua para o telao neste slide (decide o modelo irmao em output.ts) */
export function temConteudoNaLingua(slide: SlideComLingua, codigo: string | null | undefined): boolean {
    const l = linguaDoSlide(slide, codigo)
    if (!l) return false
    return (Array.isArray(l.bloco) && l.bloco.some(cheio)) || (Array.isArray(l.linhas) && l.linhas.some(cheio))
}

/**
 * o que vai ao telao para um item com `linhasPT` linhas: pares (linha a linha) ou bloco. null = nada.
 * D8: linhas gravadas com outro numero de linhas (o PT mudou depois) -> bloco com as que tem texto.
 */
export function oQueMostrar(l: LinguaDoSlide | null, linhasPT: number): { pares: string[] | null; bloco: string[] | null } | null {
    if (!l) return null
    if (Array.isArray(l.bloco)) {
        const b = l.bloco.filter(cheio).map((t) => t.trim())
        return b.length ? { pares: null, bloco: b } : null
    }
    if (!Array.isArray(l.linhas) || !l.linhas.some(cheio)) return null
    if (l.linhas.length !== linhasPT) return { pares: null, bloco: l.linhas.filter(cheio).map((t) => t.trim()) }
    return { pares: l.linhas.map((t) => (cheio(t) ? t.trim() : "")), bloco: null }
}

/**
 * separa a caixa da traducao do modelo irmao: a que tem `aliancaLingua: true` ou, sem marca, a 2a caixa de texto. Devolve os itens SEM ela
 * (para o merge nao por uma caixa vazia a mais na saida) e o estilo da 1a linha/1o pedaco dela. Sem caixa = estilo null (nada intercala).
 */
export function separarModeloDaLingua(itensDoModelo: ItemDaSaida[] | null | undefined): { itens: ItemDaSaida[]; estilo: EstiloDaLingua | null } {
    const itens = Array.isArray(itensDoModelo) ? itensDoModelo : []
    let i = itens.findIndex((x) => ehTexto(x) && x.aliancaLingua === true)
    if (i < 0) {
        const textos = itens.map((x, k) => (ehTexto(x) ? k : -1)).filter((k) => k >= 0)
        i = textos.length >= 2 ? textos[1] : -1
    }
    if (i < 0) return { itens, estilo: null }
    const caixa = itens[i]
    const linha = caixa.lines?.[0]
    const estilo: EstiloDaLingua = { texto: String(linha?.text?.[0]?.style || ""), alinhamento: String(linha?.align || "") }
    return { itens: itens.filter((_x, k) => k !== i), estilo }
}

const fecharDeclaracao = (s: string) => (s.trim() && !s.trim().endsWith(";") ? s.trim() + ";" : s.trim())

/** o style do pedaco: o da caixa 2 + em bloco (linha propria) + sem caixa alta se o modelo nao disser outra coisa */
export function estiloDoPedaco(estilo: EstiloDaLingua, tipo: "par" | "bloco" | "blocoPrimeiro", zoom: number | null = null): string {
    let s = fecharDeclaracao(estilo.texto)
    if (!/text-transform\s*:/.test(s)) s += "text-transform: none;"
    s += "display: block;"
    // revisao 10: caixa com tamanho automatico poe o MESMO font-size em todo pedaco; o zoom guarda a proporcao (44/76) da traducao
    if (zoom) s += `zoom: ${Math.round(zoom * 1000) / 1000};`
    if (tipo === "par") s += "margin-bottom: 10px;"
    if (tipo === "blocoPrimeiro") s += "margin-top: 14px;"
    return s
}

const copiar = <T>(x: T): T => JSON.parse(JSON.stringify(x))

const lerPx = (style: string | undefined, prop: string): number | null => {
    const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?[\\d.]+)px`, "i").exec(String(style || ""))
    return m ? Number(m[1]) : null
}
/** caixa com tamanho automatico (textFit ou auto): o FreeShow da o mesmo font-size a todos os pedacos */
export const ehAutomatico = (item: ItemDaSaida | null | undefined): boolean => !!item && (!!item.auto || (!!item.textFit && item.textFit !== "none"))
/** a proporcao traducao/PT para a caixa automatica (null = caixa de tamanho fixo: vale o font-size do estilo) */
export function proporcaoNoAutomatico(item: ItemDaSaida, estilo: EstiloDaLingua): number | null {
    if (!ehAutomatico(item)) return null
    let pt: number | null = null
    for (const l of item.lines || []) for (const t of l.text || []) if (pt === null) pt = lerPx(t.style, "font-size")
    const l2 = lerPx(estilo.texto, "font-size") ?? 44
    const r = l2 / (pt || 76)
    return r > 0 && r < 1.5 ? r : null
}

/**
 * 15/dez (André): a musica TEM a lingua se pelo menos um slide do arranjo tem. Com a lingua ligada, toda a musica usa o modelo irmao
 * (PT 76 em todos os slides, inclusive os sem traducao): o tamanho da letra nao pula dentro da musica. `ids` = os slides do arranjo.
 */
export function musicaTemLingua(slides: { [id: string]: SlideComLingua } | null | undefined, ids: (string | null | undefined)[], codigo: string | null | undefined): boolean {
    if (!slides || !codigo) return false
    return ids.some((id) => !!id && temConteudoNaLingua(slides[id], codigo))
}

/**
 * intercala a lingua `codigo` do `slide` nos itens ja mesclados com o modelo. Sem estilo, sem caixa da letra ou sem nada para mostrar devolve
 * o MESMO array (nada muda). Nunca muda o que recebeu.
 */
export function intercalarLingua<T extends ItemDaSaida>(itens: T[], slide: SlideComLingua, codigo: string | null | undefined, estilo: EstiloDaLingua | null): T[] {
    if (!estilo || !Array.isArray(itens)) return itens
    const i = indiceDaLetra(itens)
    if (i < 0) return itens
    const mostrar = oQueMostrar(linguaDoSlide(slide, codigo), (itens[i].lines || []).length)
    if (!mostrar) return itens
    const saida = copiar(itens)
    const item = saida[i]
    const linhas = item.lines || []
    const zoom = proporcaoNoAutomatico(item, estilo)
    if (mostrar.pares) {
        mostrar.pares.forEach((t, j) => {
            if (!t || !linhas[j]) return
            linhas[j].text = [...(linhas[j].text || []), { value: t, style: estiloDoPedaco(estilo, "par", zoom) }]
        })
    } else if (mostrar.bloco) {
        // o bloco vai sob a ultima linha com texto (mesma conta de linhas; com "linhas por vez" aparece junto do ultimo pedaco)
        let alvo = linhas.length - 1
        while (alvo > 0 && !textoDaLinha(linhas[alvo]).trim()) alvo--
        if (alvo < 0) return itens
        linhas[alvo].text = [...(linhas[alvo].text || []), ...mostrar.bloco.map((t, k) => ({ value: t, style: estiloDoPedaco(estilo, k === 0 ? "blocoPrimeiro" : "bloco", zoom) }))]
    }
    return saida
}
