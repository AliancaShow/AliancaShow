// Leva K (segunda lingua): a CONTA, sem store nem componente. Estado de cada slide, cobertura da musica (indice), selo do roteiro, o vermelho
// da pilula (so com a lingua ligada, so das musicas do item no ar ate o fim) e a contagem do menu. Desenho: LETRA-INGLES-desenho.md §3, §5, §7.
import { CODIGOS_LINGUA, indiceDaLetra, linguaDoSlide, textoDaLinha, type CodigoLingua, type LinguaDoSlide } from "./aliancaLinguaSaida"

type SlideDaMusica = { items?: any[]; children?: string[]; group?: string | null; globalGroup?: string | null; color?: string | null; aliancaLinguas?: any; [k: string]: any }
export type ShowDaMusica = {
    name?: string
    slides?: { [id: string]: SlideDaMusica | undefined }
    layouts?: { [id: string]: { slides?: { id: string; disabled?: boolean; [k: string]: any }[] } | undefined }
    settings?: { activeLayout?: string } | null
    timestamps?: { modified?: number | null } | null
    meta?: any
}

const cheio = (t: unknown) => typeof t === "string" && t.trim().length > 0
/** comparacao do PT (acha a edicao, D8): sem caixa, sem espaco sobrando */
export const normalPT = (t: string) =>
    String(t || "")
        .replace(/\s+/g, " ")
        .trim()
        .toLocaleLowerCase("pt")

/** as linhas PT do slide (texto de cada linha do item da letra) */
export function linhasPTDoSlide(slide: SlideDaMusica | null | undefined): string[] {
    const itens = slide?.items || []
    const i = indiceDaLetra(itens)
    return i < 0 ? [] : (itens[i].lines || []).map(textoDaLinha)
}

/**
 * os slides da musica na ordem do arranjo, SEM repeticao (refrao 3x e o mesmo slide: traduz uma vez), pais e filhos, so os que tem letra.
 * `pai` = o slide pai (a parte), para o alinhamento por secoes.
 */
export function slidesDaMusica(show: ShowDaMusica | null | undefined): { id: string; pai: string; linhas: string[] }[] {
    const slides = show?.slides || {}
    const layouts = show?.layouts || {}
    const ativo = show?.settings?.activeLayout && layouts[show.settings.activeLayout] ? show.settings.activeLayout : Object.keys(layouts)[0]
    const arranjo = (layouts[ativo || ""]?.slides || []).map((e) => e?.id).filter((id) => !!id && slides[id])
    const vistos = new Set<string>()
    const r: { id: string; pai: string; linhas: string[] }[] = []
    for (const pai of arranjo) {
        if (vistos.has(pai)) continue
        vistos.add(pai)
        const ids = [pai, ...((slides[pai]?.children || []) as string[]).filter((c) => slides[c])]
        for (const id of ids) {
            const linhas = linhasPTDoSlide(slides[id])
            if (linhas.some(cheio)) r.push({ id, pai, linhas })
        }
    }
    return r
}

export type EstadoDaLinguaNoSlide = {
    /** ok = todas as linhas com texto tem traducao; falta = algumas vazias; sem = nada; bloco = modo bloco (inclusive D8 contagem mudou) */
    estado: "ok" | "falta" | "sem" | "bloco"
    /** linhas PT com texto e sem traducao (so no modo linhas) */
    faltam: number
    /** o PT mudou depois de gravar (D8): revisar, nao acende vermelho */
    mudou: boolean
    /** rascunho de maquina em alguma linha */
    maquina: boolean
}

export function estadoDoSlide(slide: SlideDaMusica | null | undefined, codigo: string): EstadoDaLinguaNoSlide {
    const pt = linhasPTDoSlide(slide)
    const l: LinguaDoSlide | null = linguaDoSlide(slide as any, codigo)
    const comTexto = pt.filter(cheio).length
    const maquina = !!l && (l.origem === "maquina" || (Array.isArray(l.maquina) && l.maquina.some(Boolean)))
    const mudou = !!l && Array.isArray(l.base) && (l.base.length !== pt.length || l.base.some((b, j) => normalPT(b) !== normalPT(pt[j])))
    if (!l) return { estado: "sem", faltam: comTexto, mudou: false, maquina: false }
    if (Array.isArray(l.bloco)) return l.bloco.some(cheio) ? { estado: "bloco", faltam: 0, mudou, maquina } : { estado: "sem", faltam: comTexto, mudou, maquina }
    const linhas = Array.isArray(l.linhas) ? l.linhas : []
    if (!linhas.some(cheio)) return { estado: "sem", faltam: comTexto, mudou, maquina }
    // D8: o numero de linhas mudou depois de gravar -> a saida mostra a traducao antiga em bloco
    if (linhas.length !== pt.length) return { estado: "bloco", faltam: 0, mudou: true, maquina }
    const faltam = pt.filter((t, j) => cheio(t) && !cheio(linhas[j])).length
    return { estado: faltam ? "falta" : "ok", faltam, mudou, maquina }
}

export type Cobertura = {
    /** slides com letra (sem repeticao) */
    slides: number
    /** slides que mostram algo da lingua (ok + falta + bloco) */
    com: number
    /** slides que saem com PT sozinho em alguma linha (sem + falta) */
    faltam: number
    bloco: number
    mudou: number
    maquina: number
    /** slides medidos que passam da caixa do irmao (o editor mede; 0 = nao medido ou cabe) */
    naoCabe: number
}

export function coberturaDoShow(show: ShowDaMusica | null | undefined, codigo: string, naoCabe = 0): Cobertura {
    const c: Cobertura = { slides: 0, com: 0, faltam: 0, bloco: 0, mudou: 0, maquina: 0, naoCabe }
    for (const s of slidesDaMusica(show)) {
        const e = estadoDoSlide(show!.slides![s.id], codigo)
        c.slides++
        if (e.estado !== "sem") c.com++
        if (e.estado === "sem" || e.estado === "falta") c.faltam++
        if (e.estado === "bloco") c.bloco++
        if (e.mudou) c.mudou++
        if (e.maquina) c.maquina++
    }
    return c
}

/** a musica tem algo da lingua (conta no menu: "Inglês · EN (41 músicas)") */
export const temLingua = (c: Cobertura | null | undefined): boolean => !!c && c.com > 0
/** a musica sai inteira na lingua (nenhum slide com PT sozinho e nada passando da caixa) */
export const completa = (c: Cobertura | null | undefined): boolean => !!c && c.slides > 0 && c.faltam === 0 && c.naoCabe === 0

// ---------------------------------------------------------------- indice (special.aliancaLinguasIndice)

/**
 * revisao B2: a entrada guarda a ASSINATURA do que conta (PT de cada slide da musica na ordem do arranjo + aliancaLinguas), nunca
 * `timestamps`: ir ao ar sobe `modified`/`used` a cada slide e nao pode regravar `special` (o settings) nem zerar o "nao cabe".
 */
export type EntradaDoIndice = { assinatura: string } & { [codigo in CodigoLingua]?: Cobertura }
export type IndiceDasLinguas = { [showId: string]: EntradaDoIndice }

/** hash curto e estavel (djb2, base 36): so para comparar */
export function hashCurto(texto: string): string {
    let h = 5381
    for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0
    return (h >>> 0).toString(36) + ":" + texto.length.toString(36)
}

/** a assinatura da letra de uma musica para o indice (muda com o PT, o arranjo ou a traducao; nao com timestamps) */
export function assinaturaDaLetra(show: ShowDaMusica | null | undefined): string {
    const slides: any = show?.slides || {}
    return hashCurto(JSON.stringify(slidesDaMusica(show).map((s) => [s.id, s.linhas, slides[s.id]?.aliancaLinguas || null])))
}

/** a entrada do indice de um show. `naoCabe` (medido) fica enquanto a assinatura for a mesma */
export function entradaDoIndice(show: ShowDaMusica, antiga?: EntradaDoIndice | null, assinatura: string = assinaturaDaLetra(show)): EntradaDoIndice {
    const e: EntradaDoIndice = { assinatura }
    for (const c of CODIGOS_LINGUA) {
        const naoCabe = antiga && antiga.assinatura === assinatura ? antiga[c]?.naoCabe || 0 : 0
        const cob = coberturaDoShow(show, c, naoCabe)
        if (cob.com > 0) e[c] = cob
    }
    return e
}

/** refazer a entrada? (show nunca visto ou assinatura diferente) */
export const precisaRefazer = (e: EntradaDoIndice | null | undefined, assinatura: string): boolean => !e || e.assinatura !== assinatura

/** o indice com o "nao cabe" medido de um show numa lingua (o mesmo objeto se nada muda; null se a entrada nao tem a lingua) */
export function comNaoCabe(indice: IndiceDasLinguas, id: string, codigo: CodigoLingua, n: number): IndiceDasLinguas | null {
    const e = indice[id]
    if (!e?.[codigo]) return null
    if ((e[codigo]!.naoCabe || 0) === n) return indice
    return { ...indice, [id]: { ...e, [codigo]: { ...e[codigo]!, naoCabe: n } } }
}

export function lerIndice(special: any): IndiceDasLinguas {
    const i = special?.aliancaLinguasIndice
    return i && typeof i === "object" && !Array.isArray(i) ? i : {}
}

/** quantas musicas tem a lingua (so as que existem na lista de shows) */
export function musicasComLingua(indice: IndiceDasLinguas, codigo: CodigoLingua, existe: (id: string) => boolean = () => true): number {
    return Object.entries(indice).filter(([id, e]) => existe(id) && temLingua(e?.[codigo])).length
}

// ---------------------------------------------------------------- selo do roteiro e da biblioteca

export type Selo = { texto: string; tipo: "tem" | "parcial" | "sem"; dica: string; extras: { texto: string; tipo: "cinza" | "rev"; dica: string }[] }

export function seloDaCobertura(c: Cobertura | null | undefined, codigo: CodigoLingua): Selo {
    const C = codigo.toUpperCase()
    const extras: Selo["extras"] = []
    if (c?.maquina) extras.push({ texto: "máq", tipo: "cinza", dica: "tem rascunho de máquina (não revisado)" })
    if (c?.mudou) extras.push({ texto: "rev", tipo: "rev", dica: "o português mudou depois da tradução: revisar" })
    if (!temLingua(c)) return { texto: C, tipo: "sem", dica: `sem ${C}: sai só em português`, extras: [] }
    if (c!.faltam > 0) return { texto: `${C} ${c!.slides - c!.faltam}/${c!.slides}`, tipo: "parcial", dica: `${c!.faltam} ${c!.faltam === 1 ? "slide" : "slides"} sem ${C}`, extras }
    if (c!.naoCabe > 0) return { texto: C, tipo: "parcial", dica: `${c!.naoCabe} ${c!.naoCabe === 1 ? "slide não cabe" : "slides não cabem"} na caixa`, extras }
    return { texto: C, tipo: "tem", dica: `${C} completo`, extras }
}

// ---------------------------------------------------------------- o vermelho da pilula (§5)

export type ItemParaPilula = { id: string; nome: string; ehMusica: boolean }
export type LinhaDaDica = { id: string; nome: string; motivo: string; noAr: boolean }

/** o motivo curto de uma musica na dica (null = nao acende) */
export function motivoDaMusica(c: Cobertura | null | undefined, codigo: CodigoLingua): string | null {
    const C = codigo.toUpperCase()
    if (!temLingua(c)) return `sem ${C}`
    if (c!.faltam > 0) return `${c!.faltam} ${c!.faltam === 1 ? "slide" : "slides"}`
    if (c!.naoCabe > 0) return `${c!.naoCabe} não cabe`
    return null
}

/**
 * o vermelho: so com a lingua ligada; so musicas; do item no ar ate o fim (as que ja passaram nao contam; nada no ar = o culto inteiro).
 * Modelo irmao faltando acende sozinho (todas as musicas saem so PT). "rev" e "máq" nunca acendem.
 */
export function vermelhoDaPilula(e: { codigo: CodigoLingua | null; itens: ItemParaPilula[]; indiceNoAr: number | null; cobertura: (id: string) => Cobertura | null | undefined; problemaDoModelo?: string | null }): { vermelho: boolean; linhas: LinhaDaDica[]; problema: string | null } {
    if (!e.codigo) return { vermelho: false, linhas: [], problema: null }
    const inicio = e.indiceNoAr !== null && e.indiceNoAr >= 0 ? e.indiceNoAr : 0
    const linhas: LinhaDaDica[] = []
    const vistos = new Set<string>()
    e.itens.forEach((it, i) => {
        if (i < inicio || !it.ehMusica || vistos.has(it.id)) return
        vistos.add(it.id)
        const motivo = motivoDaMusica(e.cobertura(it.id), e.codigo!)
        if (motivo) linhas.push({ id: it.id, nome: it.nome, motivo, noAr: i === e.indiceNoAr })
    })
    const problema = e.problemaDoModelo || null
    return { vermelho: !!problema || linhas.length > 0, linhas, problema }
}

/** o cabecalho do roteiro: "EN 4 de 6" (musicas completas de todas as musicas do culto) */
export function resumoDoRoteiro(itens: ItemParaPilula[], cobertura: (id: string) => Cobertura | null | undefined, codigo: CodigoLingua): string {
    const ids = [...new Set(itens.filter((i) => i.ehMusica).map((i) => i.id))]
    return `${codigo.toUpperCase()} ${ids.filter((id) => completa(cobertura(id))).length} de ${ids.length}`
}

// ---------------------------------------------------------------- o modelo irmao (§2)

export type ProblemaDoModelo = null | "semIrmao" | "irmaoSumiu" | "semCaixa" | "irmaoVelho" | "primeiroSemIrmao" | "semModelo" | "nenhumaSaida"
export const TEXTO_DO_PROBLEMA: { [k in Exclude<ProblemaDoModelo, null>]: string } = {
    semIrmao: "o modelo de música não tem o modelo da 2ª língua",
    irmaoSumiu: "o modelo da 2ª língua não existe mais",
    semCaixa: "o modelo da 2ª língua não tem a caixa da tradução",
    irmaoVelho: "o modelo de música mudou e o da 2ª língua ainda não foi refeito",
    primeiroSemIrmao: "o modelo do 1º slide não tem o modelo da 2ª língua",
    semModelo: "a música não tem modelo: a 2ª língua não tem onde entrar",
    nenhumaSaida: "nenhuma saída mostra a 2ª língua (NDI, saída desligada ou coluna “não” no Visual)"
}

/** leva 42: os modelos que uma musica usa (o da musica e os dos slides com modelo proprio), para a saida "Sem modelo" */
export function modelosDaMusica(show: any, templates: { [id: string]: any }): string[] {
    const r = new Set<string>()
    const doShow = show?.settings?.template
    if (doShow && templates?.[doShow]) r.add(doShow)
    for (const s of slidesDaMusica(show)) {
        const t = show?.slides?.[s.id]?.settings?.template
        if (t && templates?.[t]) r.add(t)
    }
    return [...r]
}

/** o que do modelo de musica o irmao copia (sem o ponteiro para o irmao): mudou = o irmao esta velho */
export function assinaturaDoModelo(m: any): string {
    const settings = { ...(m?.settings || {}) }
    // o ponteiro para o irmao e o modelo do 1o slide nao contam: o irmao nao copia nenhum dos dois
    delete settings.aliancaLingua
    delete settings.firstSlideTemplate
    return hashCurto(JSON.stringify({ items: m?.items || [], settings }))
}

/** o modelo da musica de uma saida aponta um irmao que existe, tem a caixa 2 e esta em dia? (e o do 1o slide, se houver) */
export function problemaDoModelo(modeloId: string | null | undefined, templates: { [id: string]: any }, primeiro = true): ProblemaDoModelo {
    const m = modeloId ? templates?.[modeloId] : null
    if (m?.settings?.aliancaLinguaIrmao) return null // a musica ja usa um "+ 2ª língua": ele mesmo serve
    if (!m) return null // quem chama decide (saida "Sem modelo" = semModelo em problemaDoModeloNasSaidas)
    const irmaoId = m.settings?.aliancaLingua
    if (!irmaoId) return primeiro ? "semIrmao" : "primeiroSemIrmao"
    const irmao = templates?.[irmaoId]
    if (!irmao) return "irmaoSumiu"
    const textos = (irmao.items || []).filter((i: any) => i && (i.type || "text") === "text")
    if (!textos.some((i: any) => i.aliancaLingua === true) && textos.length < 2) return "semCaixa"
    const base = irmao.settings?.aliancaLinguaBase
    if (base && base !== assinaturaDoModelo(m)) return "irmaoVelho"
    // revisao 9: o 1o slide da musica usa o firstSlideTemplate (output.ts le o irmao DELE): sem irmao, o slide 1 sairia so PT calado
    const p = m.settings?.firstSlideTemplate
    if (primeiro && p && p !== modeloId && templates?.[p]) {
        const q = problemaDoModelo(p, templates, false)
        if (q) return q === "semIrmao" ? "primeiroSemIrmao" : q
    }
    return null
}

/** os modelos (o de musica e o do 1o slide) que precisam de irmao novo ou refeito */
export function modelosParaIrmao(modeloId: string | null | undefined, templates: { [id: string]: any }): string[] {
    const r: string[] = []
    const m = modeloId ? templates?.[modeloId] : null
    if (!m || m.settings?.aliancaLinguaIrmao) return r
    const precisa = (id: string) => {
        const t = templates[id]
        const irmao = templates[t?.settings?.aliancaLingua]
        return !irmao || irmao.settings?.aliancaLinguaBase !== assinaturaDoModelo(t)
    }
    if (precisa(modeloId!)) r.push(modeloId!)
    const p = m.settings?.firstSlideTemplate
    if (p && p !== modeloId && templates[p] && precisa(p)) r.push(p)
    return r
}

// medidas do D3 (mockup2.html, medidas com a Archivo Condensed instalada)
export const IRMAO = { altura: 580, ptPx: 76, l2Px: 44 }
export const ESTILO_L2 = "font-family: 'Archivo Condensed';font-weight: 500;font-style: italic;font-size: 44px;line-height: 1.1em;letter-spacing: 0.01em;color: rgb(255 236 179 / 0.88);text-transform: none;text-shadow: 0 0 18px rgba(0,0,0,.55), 0 3px 10px rgba(0,0,0,.6);"

/** troca/insere uma declaracao css num style ("font-size", "76px") */
export function trocarCss(style: string, prop: string, valor: string): string {
    const re = new RegExp(`(^|;)\\s*${prop}\\s*:[^;]*`, "i")
    const s = String(style || "")
    if (re.test(s)) return s.replace(re, `$1${prop}: ${valor}`)
    return (s.trim() && !s.trim().endsWith(";") ? s.trim() + ";" : s) + `${prop}: ${valor};`
}
const lerPx = (style: string, prop: string): number | null => {
    const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?[\\d.]+)px`, "i").exec(String(style || ""))
    return m ? Number(m[1]) : null
}

/**
 * o irmao a partir do modelo de musica: mesma cara, caixa da letra com 580 px de altura e PT a 76 px (-10%), e a caixa 2 (marcada
 * `aliancaLingua: true`) com o estilo da traducao. A caixa 2 nunca aparece sozinha: output.ts a tira do merge e usa so o estilo dela.
 */
export function irmaoDoModelo(modelo: any, nome: string): any {
    const irmao = JSON.parse(JSON.stringify(modelo || {}))
    irmao.name = nome
    irmao.settings = { ...(irmao.settings || {}), aliancaLinguaIrmao: true, aliancaLinguaBase: assinaturaDoModelo(modelo) }
    delete irmao.settings.aliancaLingua
    delete irmao.settings.firstSlideTemplate
    const itens: any[] = Array.isArray(irmao.items) ? irmao.items : []
    const textos = itens.map((x, k) => (x && (x.type || "text") === "text" ? k : -1)).filter((k) => k >= 0)
    const k = textos[0] ?? -1
    if (k >= 0) {
        const caixa = itens[k]
        const top = lerPx(caixa.style, "top") ?? 132
        const alt = lerPx(caixa.style, "height") ?? 0
        caixa.style = trocarCss(caixa.style || "", "height", `${Math.max(alt, IRMAO.altura)}px`)
        if (top + IRMAO.altura > 1080) caixa.style = trocarCss(caixa.style, "top", `${Math.max(0, 1080 - IRMAO.altura - 40)}px`)
        // revisao 11: o PT nunca CRESCE no irmao (modelo com PT menor que 76 fica como esta)
        for (const l of caixa.lines || [])
            for (const t of l.text || []) {
                const atual = lerPx(t.style, "font-size")
                if (atual !== null && atual > IRMAO.ptPx) t.style = trocarCss(t.style, "font-size", `${IRMAO.ptPx}px`)
            }
        const sombra = /text-shadow\s*:([^;]*)/i.exec(caixa.lines?.[0]?.text?.[0]?.style || "")?.[1]?.trim()
        const estilo = sombra ? trocarCss(ESTILO_L2, "text-shadow", sombra) : ESTILO_L2
        itens.push({ type: "text", aliancaLingua: true, style: "left:100px;top:760px;width:1720px;height:120px;opacity:0;", align: "", lines: [{ align: caixa.lines?.[0]?.align || "", text: [{ value: "Second language", style: estilo }] }] })
    }
    irmao.items = itens
    return irmao
}

/**
 * o filtro "Sem EN" / "Com EN" da biblioteca sobre as linhas ja listadas: com o filtro ligado so entram musicas
 * (apresentacao nao tem segunda lingua), as que tem ("com") ou nao tem ("sem") a lingua no indice
 */
export function filtrarPorLingua<T extends { id: string }>(linhas: T[], filtro: "" | "sem" | "com", ehMusica: (id: string) => boolean, temLinguaDe: (id: string) => boolean): T[] {
    if (!filtro) return linhas
    return linhas.filter((l) => ehMusica(l.id) && (filtro === "com") === temLinguaDe(l.id))
}

/** a resposta do servico (json[0] = [[traducao, original, ...], ...] por frase) em um texto so */

export function juntarTraducao(json: any): string {
    const partes = Array.isArray(json?.[0]) ? json[0] : []
    return partes
        .map((p: any) => (Array.isArray(p) && typeof p[0] === "string" ? p[0] : ""))
        .join("")
        .trim()
}
