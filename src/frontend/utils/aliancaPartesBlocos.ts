// Leva H: organizar as partes em BLOCOS. A conta inteira, pura (sem Svelte, stores nem IPC), para o teste.
//
// H1 (blocos): pais SEGUIDOS do arranjo que caem na mesma secao do texto achado na internet viram UM bloco: o 1o pai fica com o rotulo e os
//    seguintes viram FILHOS dele (`slides[cabeca].children`), na forma nativa do FreeShow (changeSlideGroups, import de texto, Tesoura). Os
//    dados de cada ocorrencia dos membros (fundo, acoes, nextTimer, end...) vao para `entrada.children[membro]` da entrada da cabeca. A ordem
//    achatada (setas, numero, Z, saida) nao muda. O casamento e SEQUENCIAL (critica 4.1): andando no arranjo com um cursor (secao, posicao),
//    o pai seguinte continua o bloco se as linhas dele casam com as linhas SEGUINTES da mesma secao. Assim linha repetida dentro do refrao,
//    linha comum a verso e refrao e "A B C A B C" nao quebram o bloco. So junta quando a cadeia e uma UNIDADE em todos os leiautes; pai
//    travado ou cadeia em conflito: nao junta (vai para revisar). Bloco gigante (o site nao separou as estrofes): vai para revisar.
// H2 (repetidos): bloco com TODAS as linhas iguais (normalizarLinha) a um bloco anterior, com 3 linhas ou mais. Dois tipos: "copia" (slides
//    diferentes: saem do show) e "referencia" (o MESMO bloco chamado de novo no arranjo: a entrada sai do leiaute ativo). Nunca sai sozinho:
//    fica em "Para revisar" com caixinha. Copia com midia/estilo/notas/ajustes/acoes proprias, ou usada num leiaute sem o original: nem e oferecida.
// H3 (rodar de novo): `rotuloPorLinha` reconhece as musicas ja aplicadas com um rotulo por linha (pais vizinhos com o mesmo grupo global).
// Desfazer: fotos antes/depois dos slides afetados (4 campos; o slide inteiro quando ele some) e do `slides` de cada leiaute mudado.

import type { Slide, SlideData } from "../../types/Show"
import { casarComInternet, decidir, GRUPOS, linhasDe, NOMES_PT, normalizarLinha, rotuloAtual, semelhanca, SEMELHANCA_LINHA, temRotulos, type Decisao, type GrupoGlobal, type MusicaParaPartes, type Rotulos, type Secao } from "./aliancaPartesLogica"
import { linhasDoSlide, textoDaEstrofe } from "./aliancaTextoDoSlide"

export type Rascunho = {
    locked?: boolean
    /** o leiaute ativo (o arranjo que a decisao le) */
    ativo: string
    slides: { [id: string]: Slide }
    layouts: { [id: string]: { name?: string; notes?: string; slides: SlideData[] } }
}

const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)))

/** o rascunho de um show (copia: mexer nele nao mexe no show) */
export function rascunhoDe(show: { locked?: boolean; settings?: { activeLayout?: string } | null; slides?: any; layouts?: any }): Rascunho {
    const layouts = clone(show.layouts || {})
    const ativo = show.settings?.activeLayout && layouts[show.settings.activeLayout] ? show.settings.activeLayout : Object.keys(layouts)[0] || ""
    Object.values(layouts).forEach((l: any) => (l.slides = Array.isArray(l?.slides) ? l.slides : []))
    return { locked: !!show.locked, ativo, slides: clone(show.slides || {}), layouts }
}

/** a musica para a decisao: os pais (sem repeticao, na ordem da 1a aparicao) com o texto deles e dos filhos; o arranjo do leiaute ativo */
export function musicaDoShow(show: { name?: string; meta?: any; settings?: { activeLayout?: string } | null; slides?: any; layouts?: any }): MusicaParaPartes {
    const layoutId = show.settings?.activeLayout || Object.keys(show.layouts || {})[0] || ""
    const arranjo = ((show.layouts?.[layoutId]?.slides || []) as { id: string }[]).map((s) => s?.id).filter((id) => !!id && show.slides?.[id])
    const vistos: string[] = []
    arranjo.forEach((id) => !vistos.includes(id) && vistos.push(id))
    const pais = vistos
        .filter((id) => show.slides[id]?.group !== null)
        .map((id) => {
            const s = show.slides[id] as any
            return { id, texto: textoDaEstrofe(id, show.slides as any), group: s.group, globalGroup: s.globalGroup, color: s.color }
        })
    return { nome: show.name || "", artista: show.meta?.artist || "", pais, arranjo }
}

// ---------------------------------------------------------------- H1: os blocos pela internet (casamento sequencial)

export const LIMITE_SLIDES_DO_BLOCO = 8
export const LIMITE_LINHAS_DO_BLOCO = 12
/** quantas linhas do texto achado podem ficar de fora entre um slide e o seguinte do mesmo bloco ("Santo (2x)" escrito uma vez so etc.) */
const SALTO_MAXIMO = 1

export type BlocoDoArranjo = { ids: string[]; secao: number | null; rotulo: GrupoGlobal | null }

function casaEm(linhas: string[], s: Secao, ini: number): boolean {
    if (ini < 0 || ini + linhas.length > s.linhas.length) return false
    return linhas.every((l, j) => semelhanca(l, s.linhas[ini + j]) >= SEMELHANCA_LINHA)
}

/** o arranjo do leiaute ativo em blocos: cada bloco = pais seguidos casados com linhas seguidas de UMA secao */
export function blocosPelaInternet(m: MusicaParaPartes, secoes: Secao[]): BlocoDoArranjo[] {
    const linhasDoPai = new Map(m.pais.map((p) => [p.id, linhasDe(p.texto)]))
    const continuaEm = (l: string[], s: Secao, k: number): number => {
        for (let salto = 1; salto <= 1 + SALTO_MAXIMO; salto++) if (casaEm(l, s, k + salto)) return k + salto
        return -1
    }
    /** revisao MEDIO 6: o slide casa com o FIM da secao atual, mas tambem com o INICIO de outra secao (de outra parte) e o slide seguinte
     *  continua essa outra: e a 1a linha do refrao repetida no fim do verso no texto achado. Ele comeca o bloco novo */
    const puxaOutraSecao = (j: number, rotuloAtual: GrupoGlobal | null): boolean => {
        const l = linhasDoPai.get(m.arranjo[j])!
        const prox = linhasDoPai.get(m.arranjo[j + 1])
        if (!prox?.length) return false
        return secoes.some((s2) => s2.rotulo !== rotuloAtual && casaEm(l, s2, 0) && continuaEm(prox, s2, l.length - 1) >= 0)
    }
    const correr = (i: number, si: number, ini: number): { ids: string[]; linhas: number } => {
        const s = secoes[si]
        const ids = [m.arranjo[i]]
        let total = linhasDoPai.get(m.arranjo[i])!.length
        let k = ini + total - 1
        for (let j = i + 1; j < m.arranjo.length; j++) {
            const id = m.arranjo[j]
            const l = linhasDoPai.get(id)
            if (!l?.length || ids.includes(id)) break
            const achou = continuaEm(l, s, k)
            if (achou < 0 || puxaOutraSecao(j, s.rotulo)) break
            ids.push(id)
            total += l.length
            k = achou + l.length - 1
        }
        return { ids, linhas: total }
    }
    const blocos: BlocoDoArranjo[] = []
    let i = 0
    while (i < m.arranjo.length) {
        const id = m.arranjo[i]
        const l = linhasDoPai.get(id)
        let melhor: { ids: string[]; linhas: number; si: number; ini: number } | null = null
        if (l?.length) {
            for (let si = 0; si < secoes.length; si++) {
                for (let ini = 0; ini + l.length <= secoes[si].linhas.length; ini++) {
                    if (!casaEm(l, secoes[si], ini)) continue
                    const r = correr(i, si, ini)
                    // o que cobre mais linhas; empate: o que comeca no inicio da secao; depois o primeiro no texto
                    if (!melhor || r.linhas > melhor.linhas || (r.linhas === melhor.linhas && ini === 0 && melhor.ini !== 0)) melhor = { ...r, si, ini }
                }
            }
        }
        if (!melhor) {
            blocos.push({ ids: [id], secao: null, rotulo: null })
            i++
            continue
        }
        const b = melhor
        blocos.push({ ids: b.ids, secao: b.si, rotulo: secoes[b.si].rotulo })
        i += b.ids.length
    }
    return blocos
}

/** todos os slides do pai: ele e os filhos que existem */
export const slidesDoPai = (r: Rascunho, paiId: string): string[] => [paiId, ...((r.slides[paiId]?.children || []) as string[]).filter((c) => r.slides[c])]

/** a cadeia e uma UNIDADE em todos os leiautes: toda ocorrencia da cabeca e seguida pelos membros, e nenhum membro aparece fora disso */
export function ehUnidade(r: Rascunho, cadeia: string[]): boolean {
    for (const layout of Object.values(r.layouts)) {
        const ids = (layout.slides || []).map((e) => e?.id)
        const coberto = new Set<number>()
        for (let i = 0; i < ids.length; i++) {
            if (ids[i] !== cadeia[0]) continue
            for (let j = 1; j < cadeia.length; j++) {
                if (ids[i + j] !== cadeia[j]) return false
                coberto.add(i + j)
            }
        }
        for (let i = 0; i < ids.length; i++) if (cadeia.slice(1).includes(ids[i]) && !coberto.has(i)) return false
    }
    return true
}

export const MOTIVO_PEDACOS = "uma parte aparece em pedaços diferentes no arranjo: não deu para juntar os slides dela num bloco"
export const MOTIVO_BLOQUEADO = "um slide do bloco está bloqueado: não deu para juntar"
export const motivoGrande = (slides: number) => `um bloco ficou grande (${slides} slides): o texto achado pode não separar as estrofes — confira`

/** o que nao pode ser juntado (null = pode) */
export function motivoDeNaoJuntar(r: Rascunho, cadeia: string[]): string | null {
    if (new Set(cadeia).size !== cadeia.length) return MOTIVO_PEDACOS
    if (cadeia.some((id) => !r.slides[id] || r.slides[id].group === null)) return MOTIVO_PEDACOS
    if (cadeia.some((id) => r.slides[id].locked)) return MOTIVO_BLOQUEADO
    if (!ehUnidade(r, cadeia)) return MOTIVO_PEDACOS
    return null
}

export type PlanoDeBlocos = { cadeias: { ids: string[]; rotulo: GrupoGlobal }[]; recusadas: { ids: string[]; motivo: string }[]; grandes: string[][] }

/** as cadeias a juntar (distintas, 2+ pais com rotulo), as recusadas (com o motivo) e as grandes (juntam, mas so revisando) */
export function planoDeBlocos(r: Rascunho, blocos: BlocoDoArranjo[]): PlanoDeBlocos {
    const distintas = new Map<string, { ids: string[]; rotulo: GrupoGlobal }>()
    blocos.forEach((b) => b.ids.length > 1 && b.rotulo && distintas.set(b.ids.join("|"), { ids: b.ids, rotulo: b.rotulo }))
    const plano: PlanoDeBlocos = { cadeias: [], recusadas: [], grandes: [] }
    const todas = [...distintas.values()]
    for (const c of todas) {
        // um pai em duas cadeias diferentes: conflito, nenhuma das duas
        const conflito = todas.some((o) => o !== c && o.ids.some((id) => c.ids.includes(id)))
        // um pai da cadeia que tambem aparece sozinho em outro ponto do arranjo: ehUnidade recusa
        const motivo = conflito ? MOTIVO_PEDACOS : motivoDeNaoJuntar(r, c.ids)
        if (motivo) {
            plano.recusadas.push({ ids: c.ids, motivo })
            continue
        }
        plano.cadeias.push(c)
        const slides = c.ids.flatMap((id) => slidesDoPai(r, id))
        const linhas = c.ids.reduce((t, id) => t + linhasDe(textoDaEstrofe(id, r.slides as any)).length, 0)
        if (slides.length > LIMITE_SLIDES_DO_BLOCO || linhas > LIMITE_LINHAS_DO_BLOCO) plano.grandes.push(c.ids)
    }
    return plano
}

const temValor = (v: unknown): boolean => {
    if (v === undefined || v === null || v === false || v === "") return false
    if (Array.isArray(v)) return v.length > 0
    if (typeof v === "object") return Object.values(v as object).some(temValor)
    return true
}
/** os dados de uma ocorrencia sem `id` e sem `children` (o que vai para `children[filho]` da cabeca); null = nada */
function dadosDaOcorrencia(e: SlideData): { [k: string]: any } | null {
    const d: { [k: string]: any } = {}
    Object.entries(e).forEach(([k, v]) => {
        if (k === "id" || k === "children" || !temValor(v)) return
        d[k] = v
    })
    return Object.keys(d).length ? d : null
}
/** a entrada do leiaute nao tem dado nenhum alem do id (nem nos filhos) */
export const entradaSemDados = (e: SlideData): boolean => !dadosDaOcorrencia(e) && !temValor(e.children)

/** junta a cadeia (ja conferida com motivoDeNaoJuntar) no rascunho, na forma nativa do FreeShow */
export function juntarCadeia(r: Rascunho, cadeia: string[]) {
    const [cabeca, ...membros] = cadeia
    const cab = r.slides[cabeca]
    const filhos = [...(cab.children || [])]
    membros.forEach((id) => filhos.push(id, ...((r.slides[id].children || []) as string[])))
    cab.children = filhos
    for (const layout of Object.values(r.layouts)) {
        const nova: SlideData[] = []
        const entradas = layout.slides || []
        for (let i = 0; i < entradas.length; i++) {
            const e = entradas[i]
            if (e?.id !== cabeca) {
                nova.push(e)
                continue
            }
            const filhosDaEntrada: { [id: string]: any } = { ...(e.children || {}) }
            membros.forEach((id, j) => {
                const em = entradas[i + 1 + j]
                const dados = dadosDaOcorrencia(em)
                if (dados) filhosDaEntrada[id] = dados
                Object.entries(em.children || {}).forEach(([f, d]) => temValor(d) && (filhosDaEntrada[f] = d))
            })
            const cabNova: SlideData = { ...e }
            if (Object.keys(filhosDaEntrada).length) cabNova.children = filhosDaEntrada
            else delete cabNova.children
            nova.push(cabNova)
            i += membros.length
        }
        layout.slides = nova
    }
    membros.forEach((id) => {
        const s = r.slides[id] as any
        s.group = null
        s.color = null
        delete s.globalGroup
        delete s.children
    })
}

// ---------------------------------------------------------------- H2: os repetidos

export type Repetido = {
    /** "copia": slides diferentes com o mesmo texto (saem do show); "referencia": o mesmo bloco chamado de novo (a entrada sai do leiaute ativo) */
    tipo: "copia" | "referencia"
    cabeca: string
    /** a ocorrencia da cabeca no leiaute ativo (0 = a primeira) */
    ocorrencia: number
    /** o nome da parte (como fica depois de organizar) e o bloco antes dele (null = e o primeiro) */
    nome: string
    depoisDe: string | null
    noFim: boolean
    slides: number
    /** as primeiras linhas, como estao no slide (para o dono reconhecer o bloco) */
    linhas: string[]
}
export const chaveDoRepetido = (r: Pick<Repetido, "tipo" | "cabeca" | "ocorrencia">) => `${r.tipo}:${r.cabeca}:${r.ocorrencia}`
export const MINIMO_LINHAS_REPETIDO = 3

const ehTexto = (it: any) => !!it && (it.type || "text") === "text"
/** o que o slide tem alem das linhas: itens que nao sao texto, o estilo das caixas e os ajustes */
function extrasDoSlide(s: Slide): string {
    const items = (s.items || []) as any[]
    const semId = (it: any) => {
        const { id: _i, lines: _l, autoFontSize: _a, previewAutoFontSize: _p, ...resto } = it || {}
        return resto
    }
    return JSON.stringify({ outros: items.filter((it) => !ehTexto(it)).map(semId), caixas: items.filter(ehTexto).map(semId), ajustes: s.settings || {}, tl: s.timeline || null, din: s.customDynamicValues || null, ling: (s as any).aliancaLinguas || null })
}

/** as linhas do bloco como estao (texto e formatacao de cada trecho, alinhamento), para a copia ser IGUAL de verdade (revisao DETALHE 7) */
function linhasCruas(r: Rascunho, ids: string[]): string[] {
    const out: string[] = []
    ids.forEach((id) =>
        ((r.slides[id]?.items || []) as any[]).filter(ehTexto).forEach((it) =>
            (it.lines || []).forEach((ln: any) => {
                const trechos = (ln?.text || []).map((t: any) => ({ v: String(t?.value || ""), s: t?.style || "" })).filter((t: any) => t.v.trim())
                if (trechos.length) out.push(JSON.stringify({ a: ln?.align || "", t: trechos }))
            })
        )
    )
    return out
}
const MARCA_DE_REPETICAO = /(\b\d+\s*x\b|\bx\s*\d+\b|\bbis\b|\brepete\b|\brepetir\b)/i

/** a copia pode sair? Mesmas linhas (texto e formatacao, sem marca "2x"/"bis"), mesmos extras do original, sem notas, sem dados nas
 *  entradas, sem trava, e o original antes dela em todo leiaute */
function copiaOferecivel(r: Rascunho, copia: string, original: string): boolean {
    const sc = slidesDoPai(r, copia)
    const so = slidesDoPai(r, original)
    if (sc.some((id) => r.slides[id]?.locked) || r.slides[copia]?.locked) return false
    const cruasC = linhasCruas(r, sc)
    if (!mesmo(cruasC, linhasCruas(r, so))) return false
    if (cruasC.some((l) => MARCA_DE_REPETICAO.test((JSON.parse(l).t as { v: string }[]).map((t) => t.v).join("")))) return false
    for (let i = 0; i < sc.length; i++) {
        const s = r.slides[sc[i]]
        if ((s.notes || "").trim()) return false
        const o = r.slides[sc.length === so.length ? so[i] : so[0]]
        if (extrasDoSlide(s) !== extrasDoSlide(o)) return false
    }
    for (const layout of Object.values(r.layouts)) {
        const ids = (layout.slides || []).map((e) => e?.id)
        const primeira = ids.indexOf(copia)
        if (primeira < 0) continue
        const orig = ids.indexOf(original)
        if (orig < 0 || orig > primeira) return false
        if ((layout.slides || []).some((e) => e?.id === copia && !entradaSemDados(e))) return false
    }
    // a copia nao pode ser filho de outro pai (so pais saem)
    if (Object.entries(r.slides).some(([id, s]) => id !== copia && (s?.children || []).some((c) => sc.includes(c)))) return false
    return true
}

/** os repetidos oferecidos, no leiaute ativo do rascunho (JA com as cadeias juntadas). `nomeDe` = o nome da parte de um pai */
export function repetidosDe(r: Rascunho, nomeDe: (paiId: string) => string = (id) => r.slides[id]?.group || "—"): Repetido[] {
    const entradas = r.layouts[r.ativo]?.slides || []
    const primeiro = new Map<string, string>()
    const vezes = new Map<string, number>()
    const copias = new Set<string>()
    const res: Repetido[] = []
    const ultimoBloco = (() => {
        for (let i = entradas.length - 1; i >= 0; i--) if (r.slides[entradas[i]?.id]) return i
        return -1
    })()
    entradas.forEach((e, idx) => {
        const id = e?.id
        if (!id || !r.slides[id] || r.slides[id].group === null) return
        const ocorrencia = vezes.get(id) || 0
        vezes.set(id, ocorrencia + 1)
        const norm = linhasDe(textoDaEstrofe(id, r.slides as any))
        if (norm.length < MINIMO_LINHAS_REPETIDO) return
        const anterior = entradas
            .slice(0, idx)
            .reverse()
            .find((x) => r.slides[x?.id])
        const desc = () => ({
            cabeca: id,
            ocorrencia,
            nome: nomeDe(id),
            depoisDe: anterior ? nomeDe(anterior.id) : null,
            noFim: idx === ultimoBloco,
            slides: slidesDoPai(r, id).length,
            linhas: slidesDoPai(r, id)
                .flatMap((s) => linhasDoSlide(r.slides[s] as any))
                .slice(0, 2)
        })
        if (ocorrencia > 0) {
            // o mesmo bloco de novo (resposta 2 do dono): oferecido se a entrada nao tem dados proprios e o bloco nao e uma copia (essa sai inteira)
            if (!copias.has(id) && entradaSemDados(e) && !r.slides[id].locked) res.push({ tipo: "referencia", ...desc() })
            return
        }
        const chave = norm.join("\n")
        const orig = primeiro.get(chave)
        if (!orig) {
            primeiro.set(chave, id)
            return
        }
        const emComum = slidesDoPai(r, orig).some((s) => slidesDoPai(r, id).includes(s))
        if (!emComum && copiaOferecivel(r, id, orig)) {
            copias.add(id)
            res.push({ tipo: "copia", ...desc() })
        }
    })
    return res
}

/** tira os repetidos escolhidos (ja conferidos: estao em `repetidosDe(r)`) */
function tirarRepetidos(r: Rascunho, tirar: Repetido[]) {
    const ativo = r.layouts[r.ativo]
    const posicoes = new Set<number>()
    tirar
        .filter((t) => t.tipo === "referencia")
        .forEach((t) => {
            let n = -1
            ativo.slides.forEach((e, i) => {
                if (e?.id === t.cabeca && ++n === t.ocorrencia) posicoes.add(i)
            })
        })
    if (posicoes.size) ativo.slides = ativo.slides.filter((_, i) => !posicoes.has(i))
    tirar
        .filter((t) => t.tipo === "copia")
        .forEach((t) => {
            const ids = slidesDoPai(r, t.cabeca)
            Object.values(r.layouts).forEach((l) => (l.slides = (l.slides || []).filter((e) => e?.id !== t.cabeca)))
            ids.forEach((id) => delete r.slides[id])
        })
}

// ---------------------------------------------------------------- aplicar (rotulos + blocos + repetidos) num rascunho

export type EstadoDoRotulo = { group: string | null | undefined; globalGroup: string | null | undefined; color: string | null | undefined }
/** `arranjo` = os ids do leiaute ativo como a sugestao viu a musica JA em blocos: se o arranjo mudou depois, o "Tirar" recusa (revisao 2 e 9) */
export type PlanoParaAplicar = { mudancas: { slideId: string; estado: EstadoDoRotulo }[]; cadeias: string[][]; tirar: Pick<Repetido, "tipo" | "cabeca" | "ocorrencia">[]; arranjo?: string[] }
export const arranjoDe = (r: Rascunho): string[] => (r.layouts[r.ativo]?.slides || []).map((e) => e?.id)
export const MUDOU_NO_MEIO = "a música mudou desde a sugestão"

/** aplica tudo no rascunho. null = aplicou; texto = o motivo de NAO aplicar (o rascunho pode ter ficado pela metade: descarte) */
export function aplicarEstrutura(r: Rascunho, p: PlanoParaAplicar): string | null {
    if (r.locked) return "a música está bloqueada"
    for (const c of p.cadeias) if (motivoDeNaoJuntar(r, c)) return MUDOU_NO_MEIO
    const usados = p.cadeias.flat()
    if (new Set(usados).size !== usados.length) return MUDOU_NO_MEIO
    p.mudancas.forEach(({ slideId, estado }) => {
        const s = r.slides[slideId] as any
        if (!s || s.group === null) return
        s.group = estado.group ?? ""
        if (estado.globalGroup) s.globalGroup = estado.globalGroup
        else delete s.globalGroup
        // sem cor: null (estavel; apagar e recriar a chave fazia a foto mudar de ordem)
        s.color = estado.color || null
    })
    p.cadeias.forEach((c) => juntarCadeia(r, c))
    if (p.arranjo && !mesmo(arranjoDe(r), p.arranjo)) return MUDOU_NO_MEIO
    if (p.tirar.length) {
        const agora = new Set(repetidosDe(r).map(chaveDoRepetido))
        if (p.tirar.some((t) => !agora.has(chaveDoRepetido(t)))) return MUDOU_NO_MEIO
        const lista = repetidosDe(r).filter((x) => p.tirar.some((t) => chaveDoRepetido(t) === chaveDoRepetido(x)))
        tirarRepetidos(r, lista)
    }
    return null
}

// ---------------------------------------------------------------- as partes (o resumo "Verso (4 slides) · Refrão (5)")

export type ParteDoResumo = { nome: string; slides: number }
export function partesDoRascunho(r: Rascunho, nomeDe: (paiId: string) => string = (id) => r.slides[id]?.group || "—"): ParteDoResumo[] {
    return (r.layouts[r.ativo]?.slides || []).filter((e) => r.slides[e?.id] && r.slides[e.id].group !== null).map((e) => ({ nome: nomeDe(e.id), slides: slidesDoPai(r, e.id).length }))
}

// ---------------------------------------------------------------- a decisao com blocos

export type Estrutura = { cadeias: string[][]; repetidos: Repetido[]; partes: ParteDoResumo[]; arranjo?: string[] }
export type DecisaoComBlocos = Decisao & { estrutura: Estrutura | null }
export const MOTIVO_MUDADA_A_MAO = "as partes foram mudadas à mão depois de organizar: confira"
export const MOTIVO_NOME_A_MAO = "há parte com nome posto à mão: confira (nada foi mudado sozinho)"
const NOMES_GENERICOS = new Set(["", "verso", "verse", "slide", "estrofe"])
const nomeSemNumero = (t: string | null | undefined) => normalizarLinha(t || "").replace(/\s*\d+$/, "")
/** revisao MEDIO 1: o pai tem um nome que o dono deu a mao (nome livre sem grupo global, ou diferente do nome do grupo global) */
export function nomeDadoAMao(p: { group?: string | null; globalGroup?: string | null }, nomeDoGrupo: (g: GrupoGlobal) => string = (g) => NOMES_PT[g]): boolean {
    const nome = nomeSemNumero(p.group)
    const g = GRUPOS.includes(p.globalGroup as GrupoGlobal) ? (p.globalGroup as GrupoGlobal) : null
    if (!g) return !NOMES_GENERICOS.has(nome)
    if (!nome) return false
    return ![nomeDoGrupo(g), NOMES_PT[g], g.replace("_", " ")].some((n) => nomeSemNumero(n) === nome)
}

/** o rotulo de cada pai na musica JA organizada (o do bloco para os membros), para comparar com o que o dono pos */
function rotuloDoPaiNoPlano(rotulos: Rotulos, cadeias: string[][]): Rotulos {
    const r: Rotulos = { ...rotulos }
    cadeias.forEach((c) => c.slice(1).forEach((id) => rotulos[c[0]] && (r[id] = rotulos[c[0]])))
    return r
}

/**
 * A decisao da leva H: a de sempre (`decidir`) mais os blocos e os repetidos, so quando a sugestao vem da internet (§2.5, blocos pela letra,
 * ficou para depois). `reagrupar` (H3): a musica ja tem partes (aplicadas com um rotulo por linha); os rotulos da internet tem de bater com os
 * atuais, senao vai para revisar. `nomeDe(g)` = o nome do grupo global no app.
 */
export function decidirComBlocos(m: MusicaParaPartes, r: Rascunho, opcoes: Parameters<typeof decidir>[1] & { reagrupar?: boolean; nomeDoGrupo?: (g: GrupoGlobal) => string } = {}): DecisaoComBlocos {
    const base = decidir(m, opcoes.reagrupar ? { ...opcoes, refazer: true } : opcoes)
    const secoes = opcoes.internet?.secoes
    if (base.acao === "pular" || base.origem !== "internet" || !secoes || !temRotulos(secoes)) {
        if (opcoes.reagrupar) return { ...base, acao: "sem-mudanca", estrutura: null }
        return { ...base, estrutura: null }
    }
    const net = casarComInternet(m, secoes, opcoes.internet || {})
    const blocos = blocosPelaInternet(m, secoes)
    const plano = planoDeBlocos(r, blocos)
    const rotulos: Rotulos = { ...base.rotulos }
    plano.cadeias.forEach((c) => {
        rotulos[c.ids[0]] = c.rotulo
        c.ids.slice(1).forEach((id) => delete rotulos[id])
    })
    const cadeias = plano.cadeias.map((c) => c.ids)

    // como a musica fica: rotulos nas cabecas + cadeias juntadas, num rascunho, para achar os repetidos e o resumo das partes
    const nomeDoGrupo = opcoes.nomeDoGrupo || ((g: GrupoGlobal) => NOMES_PT[g])
    const rj = clone(r)
    aplicarEstrutura(rj, { mudancas: [], cadeias, tirar: [] })
    const nomeDe = (id: string) => {
        const g = rotulos[id] || rotuloAtual({ id, texto: "", globalGroup: rj.slides[id]?.globalGroup })
        return g ? nomeDoGrupo(g) : rj.slides[id]?.group || "—"
    }
    const repetidos = repetidosDe(rj, nomeDe)
    const partes = partesDoRascunho(rj, nomeDe)

    const motivos = [...base.motivos]
    plano.recusadas.forEach((x) => !motivos.includes(x.motivo) && motivos.push(x.motivo))
    plano.grandes.forEach((g) => motivos.push(motivoGrande(g.flatMap((id) => slidesDoPai(r, id)).length)))
    let difere = false
    if (opcoes.reagrupar) {
        const finais = rotuloDoPaiNoPlano(rotulos, cadeias)
        difere = m.pais.some((p) => finais[p.id] && rotuloAtual(p) && finais[p.id] !== rotuloAtual(p))
        if (difere) motivos.push(MOTIVO_MUDADA_A_MAO)
    }
    // nome de parte posto a mao: a musica vai inteira para revisar, nada e tocado sozinho
    if (m.pais.some((p) => nomeDadoAMao(p, nomeDoGrupo))) {
        difere = true
        if (!motivos.includes(MOTIVO_MUDADA_A_MAO)) motivos.push(MOTIVO_NOME_A_MAO)
    }
    const rotuloMuda = m.pais.some((p) => rotulos[p.id] && rotulos[p.id] !== rotuloAtual(p))
    const muda = rotuloMuda || cadeias.length > 0
    const certa = net.alta && !plano.recusadas.length && !plano.grandes.length && !difere
    const acao: Decisao["acao"] = certa ? (muda ? "aplicar" : repetidos.length ? "revisar" : "sem-mudanca") : muda || repetidos.length ? "revisar" : "sem-mudanca"
    const estrutura = cadeias.length || repetidos.length ? { cadeias, repetidos, partes, arranjo: arranjoDe(rj) } : null
    return { ...base, acao, rotulos, motivos: certa ? [] : motivos, estrutura }
}

// ---------------------------------------------------------------- H3: rotulo por linha

/** no arranjo ativo, dois pais vizinhos DIFERENTES, sem filhos e com o mesmo grupo global ("Refrão 1, Refrão 2" seguidos) */
export function rotuloPorLinha(m: MusicaParaPartes, r: Rascunho): boolean {
    for (let i = 0; i + 1 < m.arranjo.length; i++) {
        const a = r.slides[m.arranjo[i]]
        const b = r.slides[m.arranjo[i + 1]]
        if (!a || !b || m.arranjo[i] === m.arranjo[i + 1]) continue
        if ((a.children || []).length || (b.children || []).length) continue
        if (a.globalGroup && GRUPOS.includes(a.globalGroup as GrupoGlobal) && a.globalGroup === b.globalGroup) return true
    }
    return false
}

// ---------------------------------------------------------------- o Desfazer (fotos)

type Campos = { group?: string | null; globalGroup?: string | null; color?: string | null; children?: string[] }
export type FotoDoSlide = { campos: Campos } | { inteiro: Slide } | null
export type Foto = { slides: { [id: string]: FotoDoSlide }; layouts: { [id: string]: SlideData[] } }
export type EntradaEstrutura = { tipo: "estrutura"; showId: string; nome?: string; antes: Foto; depois: Foto; backup?: string }

const CAMPOS: (keyof Campos)[] = ["group", "globalGroup", "color", "children"]
function camposDe(s: Slide): Campos {
    const c: any = {}
    CAMPOS.forEach((k) => (s as any)[k] !== undefined && (c[k] = clone((s as any)[k])))
    return c
}
/** JSON com as chaves em ordem: a comparacao nao depende da ordem em que as chaves foram escritas (revisao, intermitente) */
function estavel(x: unknown): string {
    return JSON.stringify(x, (_k, v) =>
        v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(
                  Object.keys(v)
                      .sort()
                      .map((k) => [k, v[k]])
              )
            : v
    )
}
function mesmo(a: unknown, b: unknown): boolean {
    return estavel(a) === estavel(b)
}
/** para comparar: cor vazia (null, "" ou sem a chave) vale o mesmo */
const camposParaComparar = (c: Campos) => ({ ...c, color: c.color || null })

/** o que mudou de `antes` para `depois` (so os slides com campos de grupo/filhos diferentes, os que sumiram/apareceram, e os leiautes mudados) */
export function fotosDaMudanca(antes: Rascunho, depois: Rascunho): { antes: Foto; depois: Foto } {
    const fa: Foto = { slides: {}, layouts: {} }
    const fd: Foto = { slides: {}, layouts: {} }
    new Set([...Object.keys(antes.slides), ...Object.keys(depois.slides)]).forEach((id) => {
        const a = antes.slides[id]
        const d = depois.slides[id]
        if (a && !d) {
            fa.slides[id] = { inteiro: clone(a) }
            fd.slides[id] = null
        } else if (!a && d) {
            fa.slides[id] = null
            fd.slides[id] = { inteiro: clone(d) }
        } else if (a && d && !mesmo(camposParaComparar(camposDe(a)), camposParaComparar(camposDe(d)))) {
            fa.slides[id] = { campos: camposDe(a) }
            fd.slides[id] = { campos: camposDe(d) }
        }
    })
    new Set([...Object.keys(antes.layouts), ...Object.keys(depois.layouts)]).forEach((id) => {
        const a = antes.layouts[id]?.slides || []
        const d = depois.layouts[id]?.slides || []
        if (mesmo(a, d)) return
        fa.layouts[id] = clone(a)
        fd.layouts[id] = clone(d)
    })
    return { antes: fa, depois: fd }
}

export const fotoVazia = (f: Foto) => !Object.keys(f.slides).length && !Object.keys(f.layouts).length

/** o show ainda esta como a foto diz? (o texto dos slides nao entra: corrigir uma palavra nao impede o Desfazer) */
export function estaComoAFoto(atual: { slides?: { [id: string]: Slide }; layouts?: { [id: string]: { slides?: SlideData[] } } }, foto: Foto): boolean {
    for (const [id, f] of Object.entries(foto.slides)) {
        const s = atual.slides?.[id]
        if (f === null) {
            if (s) return false
        } else if (!s) return false
        else if (!mesmo(camposParaComparar(camposDe(s)), camposParaComparar("campos" in f ? f.campos : camposDe(f.inteiro)))) return false
    }
    for (const [id, l] of Object.entries(foto.layouts)) if (!mesmo(atual.layouts?.[id]?.slides || [], l)) return false
    return true
}

/** poe a foto no show (escrever = a foto `depois`; desfazer = a foto `antes`) */
export function aplicarFoto(alvo: { slides: { [id: string]: Slide }; layouts: { [id: string]: { slides: SlideData[] } } }, foto: Foto) {
    Object.entries(foto.slides).forEach(([id, f]) => {
        if (f === null) delete alvo.slides[id]
        else if ("inteiro" in f) alvo.slides[id] = clone(f.inteiro)
        else {
            const s = alvo.slides[id] as any
            if (!s) return
            CAMPOS.forEach((k) => {
                if (k in f.campos) s[k] = clone((f.campos as any)[k])
                else delete s[k]
            })
        }
    })
    Object.entries(foto.layouts).forEach(([id, l]) => alvo.layouts[id] && (alvo.layouts[id].slides = clone(l)))
}

/** duas gravacoes seguidas da mesma musica no mesmo lote (organizar, depois tirar repetidos) viram uma entrada so */
export function juntarFotos(velha: { antes: Foto; depois: Foto }, nova: { antes: Foto; depois: Foto }): { antes: Foto; depois: Foto } {
    const antes: Foto = { slides: { ...nova.antes.slides, ...velha.antes.slides }, layouts: { ...nova.antes.layouts, ...velha.antes.layouts } }
    // o slide que a 1a mexeu (campos) e a 2a apagou: volta inteiro (o da 2a), com os campos de antes da 1a
    Object.entries(velha.antes.slides).forEach(([id, f]) => {
        const n = nova.antes.slides[id]
        if (!f || !("campos" in f) || !n || !("inteiro" in n)) return
        const inteiro: any = clone(n.inteiro)
        CAMPOS.forEach((k) => {
            if (k in f.campos) inteiro[k] = clone((f.campos as any)[k])
            else delete inteiro[k]
        })
        antes.slides[id] = { inteiro }
    })
    const depois: Foto = { slides: { ...velha.depois.slides, ...nova.depois.slides }, layouts: { ...velha.depois.layouts, ...nova.depois.layouts } }
    return { antes, depois }
}

export const ehEstrutura = (e: { tipo?: string } | null | undefined): e is EntradaEstrutura => e?.tipo === "estrutura"

/** o diario inteiro passa do teto: os lotes mais antigos saem primeiro (o backup em zip cobre eles). Sempre fica o ultimo */
export const TETO_DIARIO = 1_000_000
export function podarDiario<T>(lotes: T[], teto = TETO_DIARIO): T[] {
    let l = [...lotes]
    while (l.length > 1 && JSON.stringify(l).length > teto) l = l.slice(1)
    return l
}
