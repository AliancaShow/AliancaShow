// Leva 44, Editar: a CONTA da folha da letra (uma pagina so: escrever, quebrar linha, cortar e juntar slide). Cada acao mexe num rascunho (clone) do show;
// quem grava e aliancaEditarLetra.ts, uma entrada de historico por gesto. O estilo de cada pedaco, os acordes e a 2a lingua andam junto com o texto.
import type { Line, Slide } from "../../types/Show"
import { indiceDaLetra } from "./aliancaLinguaSaida"
import { cortarEntreLinhas, indicesDeTexto, juntarComAnterior, paiDe, textoDaLinha, travado, type RascunhoDoShow } from "./aliancaTesouraLogica"

type Lingua = { linhas?: string[]; bloco?: string[]; base?: string[]; origem?: string; revisado?: boolean; maquina?: boolean[] }
const cheio = (t: unknown) => String(t || "").trim().length > 0
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x))

// ---------------------------------------------------------------- a linha

/** troca o texto da linha mexendo so no pedaco que mudou: o resto guarda estilo e acorde no lugar */
export function trocarTextoDaLinha(linha: Line, novo: string): Line {
    const velho = textoDaLinha(linha)
    if (velho === novo) return linha
    const l: any = copia(linha)
    if (!l.text?.length) l.text = [{ style: "", value: "" }]
    let ini = 0
    while (ini < velho.length && ini < novo.length && velho[ini] === novo[ini]) ini++
    let fim = 0
    while (fim < velho.length - ini && fim < novo.length - ini && velho[velho.length - 1 - fim] === novo[novo.length - 1 - fim]) fim++
    const ate = velho.length - fim
    const meio = novo.slice(ini, novo.length - fim)

    let pos = 0
    let posto = false
    l.text.forEach((t: any, k: number) => {
        const v = String(t.value || "")
        const a = pos
        const b = pos + v.length
        pos = b
        const antes = v.slice(0, Math.max(0, Math.min(v.length, ini - a)))
        const depois = v.slice(Math.max(0, Math.min(v.length, ate - a)))
        const aqui = !posto && (ini < b || k === l.text.length - 1 || (ini === b && ini > a))
        t.value = antes + (aqui ? meio : "") + depois
        if (aqui) posto = true
    })
    const cheios = l.text.filter((t: any) => t.value !== "")
    l.text = cheios.length ? cheios : [l.text[0]]

    const delta = novo.length - velho.length
    if (l.chords?.length) l.chords = l.chords.map((c: any) => ({ ...c, pos: c.pos < ini ? c.pos : fim && c.pos >= ate ? c.pos + delta : ini + Math.min(c.pos - ini, meio.length) }))
    return l
}

/** parte a linha em duas no caractere `pos` */
export function partirLinha(linha: Line, pos: number): [Line, Line] {
    const a: any = copia(linha)
    const b: any = copia(linha)
    const textoA: any[] = []
    const textoB: any[] = []
    let i = 0
    for (const t of (linha.text || []) as any[]) {
        const v = String(t.value || "")
        const k = Math.max(0, Math.min(v.length, pos - i))
        if (k > 0) textoA.push({ ...copia(t), value: v.slice(0, k) })
        if (k < v.length) textoB.push({ ...copia(t), value: v.slice(k) })
        i += v.length
    }
    const vazio = (linha.text || []).length ? { ...copia((linha.text as any[])[linha.text.length - 1]), value: "" } : { style: "", value: "" }
    a.text = textoA.length ? textoA : [copia(vazio)]
    b.text = textoB.length ? textoB : [copia(vazio)]
    if (linha.chords?.length) {
        a.chords = linha.chords.filter((c) => c.pos < pos || (pos > 0 && c.pos === pos && !textoB.length))
        b.chords = linha.chords.filter((c) => !a.chords.includes(c)).map((c) => ({ ...c, id: c.id, pos: c.pos - pos }))
        a.chords = copia(a.chords)
    }
    return [a, b]
}

/** cola `b` no fim de `a` (com um espaco se faltar) */
export function unirLinhas(a: Line, b: Line): Line {
    const ta = textoDaLinha(a)
    const tb = textoDaLinha(b)
    const l: any = copia(a)
    const espaco = ta && tb && !/\s$/.test(ta) && !/^\s/.test(tb) ? " " : ""
    const base = ta.length + espaco.length
    l.text = [...(l.text || [])]
    if (espaco && l.text.length) l.text[l.text.length - 1].value += espaco
    l.text = [...l.text, ...copia((b.text || []) as any[])].filter((t: any) => t.value !== "")
    if (!l.text.length) l.text = [copia((a.text || [])[0] || { style: "", value: "" })]
    const chords = [...(a.chords || []), ...(b.chords || []).map((c) => ({ ...c, pos: c.pos + base }))]
    if (chords.length) l.chords = copia(chords)
    return l
}

// ---------------------------------------------------------------- a 2a lingua que anda junto

const linguasDe = (s: any): { [codigo: string]: Lingua } => (s?.aliancaLinguas && typeof s.aliancaLinguas === "object" ? s.aliancaLinguas : {})
/** as linhas da lingua valem linha a linha com o PT (senao e bloco) */
const alinhada = (l: Lingua, n: number) => !cheio((l.bloco || []).join("")) && Array.isArray(l.linhas) && l.linhas.length === n
const maquinaDe = (l: Lingua, n: number): boolean[] => (l.maquina?.length === n ? [...l.maquina] : Array(n).fill(l.origem === "maquina"))

function gravarLingua(s: any, codigo: string, l: Lingua | null) {
    const todas = { ...linguasDe(s) }
    if (l && (cheio((l.linhas || []).join("")) || cheio((l.bloco || []).join("")))) todas[codigo] = l
    else delete todas[codigo]
    if (Object.keys(todas).length) s.aliancaLinguas = todas
    else delete s.aliancaLinguas
}

/** `mexer` recebe as listas alinhadas e as muda no lugar (quebrar e unir linhas) */
function comLinhasAlinhadas(slide: any, caixa: number, nAntes: number, mexer: (e: { linhas: string[]; base: string[] | null; maquina: boolean[] }) => void) {
    if (indiceDaLetra(slide?.items) !== caixa) return
    for (const [codigo, l] of Object.entries(linguasDe(slide))) {
        if (!alinhada(l, nAntes)) continue
        const e = { linhas: [...l.linhas!], base: l.base?.length === nAntes ? [...l.base] : null, maquina: maquinaDe(l, nAntes) }
        mexer(e)
        const novo: Lingua = { ...l, linhas: e.linhas }
        if (e.base) novo.base = e.base
        if (l.maquina) novo.maquina = e.maquina
        gravarLingua(slide, codigo, novo)
    }
}

// ---------------------------------------------------------------- as acoes da folha (mexem no rascunho)

export function motivoDeNaoEscrever(r: RascunhoDoShow, slideId: string): string | null {
    const s = r.slides[slideId]
    if (!s) return "Slide não encontrado"
    if (travado(r, slideId) || (s as any).locked) return "Está bloqueado"
    if ((s as any).customDynamicValues) return "Slide de Bíblia: o texto vem da passagem"
    return null
}

const linhasDe = (s: Slide | undefined, caixa: number): Line[] | null => {
    const it: any = s?.items?.[caixa]
    if (!it) return null
    if (!Array.isArray(it.lines) || !it.lines.length) it.lines = [{ align: "", text: [{ style: "", value: "" }] }]
    return it.lines
}

export function escrever(r: RascunhoDoShow, slideId: string, caixa: number, linha: number, texto: string): boolean {
    const ls = linhasDe(r.slides[slideId], caixa)
    if (!ls?.[linha] || textoDaLinha(ls[linha]) === texto) return false
    ls[linha] = trocarTextoDaLinha(ls[linha], texto)
    return true
}

/** Enter no meio da linha (e colar varias linhas: `resto` entra depois do corte) */
export function quebrarLinha(r: RascunhoDoShow, slideId: string, caixa: number, linha: number, pos: number, novas: string[] = []): boolean {
    const s = r.slides[slideId]
    const ls = linhasDe(s, caixa)
    if (!ls?.[linha]) return false
    const n = ls.length
    const letra = indiceDaLetra(s.items as any)
    const [a, b] = partirLinha(ls[linha], pos)
    const molde = copia(a)
    delete (molde as any).chords
    const entre = novas.map((t) => trocarTextoDaLinha(copia(molde), t))
    ls.splice(linha, 1, a, ...entre, b)
    if (letra === caixa) {
        const textos = [a, ...entre, b].map(textoDaLinha)
        comLinhasAlinhadas(s, caixa, n, (e) => {
            const en = e.linhas[linha]
            // a traducao fica com a metade que tem texto
            const noFim = !textos[0].trim()
            e.linhas.splice(linha, 1, ...textos.map((_t, i) => (i === (noFim ? textos.length - 1 : 0) ? en : "")))
            e.maquina.splice(linha, 1, ...textos.map(() => e.maquina[linha]))
            e.base?.splice(linha, 1, ...textos)
        })
    }
    return true
}

/** Backspace no comeco da linha: cola na de cima */
export function unirComACima(r: RascunhoDoShow, slideId: string, caixa: number, linha: number): number | null {
    const s = r.slides[slideId]
    const ls = linhasDe(s, caixa)
    if (!ls || linha < 1 || !ls[linha]) return null
    const n = ls.length
    const cima = textoDaLinha(ls[linha - 1])
    const embaixo = textoDaLinha(ls[linha])
    const letraAntes = indiceDaLetra(s.items as any)
    const unida = unirLinhas(ls[linha - 1], ls[linha])
    ls.splice(linha - 1, 2, unida)
    if (letraAntes === caixa)
        comLinhasAlinhadas(s, caixa, n, (e) => {
            e.linhas.splice(linha - 1, 2, [e.linhas[linha - 1], e.linhas[linha]].filter(cheio).join(" "))
            e.maquina.splice(linha - 1, 2, e.maquina[linha - 1] || e.maquina[linha])
            e.base?.splice(linha - 1, 2, textoDaLinha(unida))
        })
    return embaixo ? textoDaLinha(unida).length - embaixo.length : cima.length
}

/** corta o slide depois de `linhaIdx` linhas; a 2a lingua vai cada metade com a sua */
export function cortarNaFolha(r: RascunhoDoShow, slideId: string, caixa: number, linhaIdx: number, novoId: string): { mexeuNoLayout: boolean } | null {
    const s: any = r.slides[slideId]
    const n = (s?.items?.[caixa]?.lines || []).length
    const ehLetra = indiceDaLetra(s?.items) === caixa
    const antes = copia(linguasDe(s))
    const res = cortarEntreLinhas(r, slideId, caixa, linhaIdx, novoId)
    if (!res) return null
    if (ehLetra) {
        const b: any = r.slides[novoId]
        for (const [codigo, l] of Object.entries(antes)) {
            if (alinhada(l, n)) {
                const maq = maquinaDe(l, n)
                const parte = (i: number, f: number): Lingua => ({ ...l, linhas: l.linhas!.slice(i, f), ...(l.base?.length === n ? { base: l.base.slice(i, f) } : {}), ...(l.maquina ? { maquina: maq.slice(i, f) } : {}) })
                gravarLingua(s, codigo, parte(0, linhaIdx))
                gravarLingua(b, codigo, parte(linhaIdx, n))
            } else gravarLingua(b, codigo, null) // bloco: nao da para saber onde cortar; fica inteiro no de cima e o de baixo aparece "sem EN"
        }
    }
    return res
}

/** junta o slide no de cima (mesma parte); a 2a lingua dos dois entra na ordem */
export function juntarNaFolha(r: RascunhoDoShow, slideId: string): { anteriorId: string; mexeuNoLayout: boolean } | null {
    const de = (s: any) => {
        const i = indiceDaLetra(s?.items)
        return { i, n: i < 0 ? 0 : (s.items[i].lines || []).length, linhas: i < 0 ? [] : (s.items[i].lines || []).map(textoDaLinha), linguas: copia(linguasDe(s)) }
    }
    const paiId = paiDe(r, slideId)
    const cadeia = paiId ? [paiId, ...(r.slides[paiId]?.children || [])] : []
    const antId = cadeia[cadeia.indexOf(slideId) - 1]
    const a = de(r.slides[antId])
    const b = de(r.slides[slideId])
    const res = juntarComAnterior(r, slideId)
    if (!res) return null
    const s: any = r.slides[res.anteriorId]
    const total = (s.items?.[indiceDaLetra(s.items)]?.lines || []).length
    for (const codigo of new Set([...Object.keys(a.linguas), ...Object.keys(b.linguas)])) {
        const la = a.linguas[codigo]
        const lb = b.linguas[codigo]
        const vazia = (l: Lingua | undefined) => !l || !cheio([...(l.linhas || []), ...(l.bloco || [])].join(""))
        const juntas = [la, lb].filter((l) => !vazia(l)) as Lingua[]
        if (!juntas.length) continue
        const resumo = { origem: juntas.some((l) => l.origem === "maquina") ? "maquina" : juntas[0].origem, revisado: juntas.every((l) => !!l.revisado) }
        if (total === a.n + b.n && (vazia(la) || alinhada(la, a.n)) && (vazia(lb) || alinhada(lb, b.n))) {
            const ma = vazia(la) ? Array(a.n).fill(false) : maquinaDe(la, a.n)
            const mb = vazia(lb) ? Array(b.n).fill(false) : maquinaDe(lb, b.n)
            const l: Lingua = { linhas: [...(vazia(la) ? Array(a.n).fill("") : la.linhas!), ...(vazia(lb) ? Array(b.n).fill("") : lb.linhas!)], base: [...(la?.base?.length === a.n ? la.base : a.linhas), ...(lb?.base?.length === b.n ? lb.base : b.linhas)], ...resumo }
            if (ma.some(Boolean) || mb.some(Boolean)) l.maquina = [...ma, ...mb]
            gravarLingua(s, codigo, l)
        } else {
            const texto = juntas.flatMap((l) => (cheio((l.bloco || []).join("")) ? l.bloco! : l.linhas || [])).filter(cheio)
            gravarLingua(s, codigo, { bloco: texto, base: [...a.linhas, ...b.linhas], ...resumo })
        }
    }
    return res
}

/** troca o nome da parte: vale em todas as vezes que ela aparece */
export function trocarParte(r: RascunhoDoShow, paiId: string, parte: { id: string; nome: string; cor: string | null }): boolean {
    const s: any = r.slides[paiId]
    if (!s || s.globalGroup === parte.id) return false
    s.globalGroup = parte.id
    s.group = parte.nome
    s.color = parte.cor
    return true
}

/** as caixas de texto que a folha mostra: as com linhas; sem nenhuma, a primeira caixa de texto (vazia) */
export function caixasDaFolha(slide: Slide | undefined): number[] {
    const textos = indicesDeTexto(slide)
    const comLinhas = textos.filter((i) => (slide!.items[i].lines || []).length > 0)
    return comLinhas.length ? comLinhas : textos.slice(0, 1)
}
