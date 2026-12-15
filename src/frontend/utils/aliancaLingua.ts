// Leva K (segunda lingua): os EFEITOS na janela principal. Ligar/desligar (a pilula), o indice de cobertura (special.aliancaLinguasIndice,
// refeito quando o show entra no showsCache), o vermelho da pilula, o modelo irmao e o gravar do editor (history: Ctrl+Z desfaz).
// A conta mora em aliancaLinguaLogica.ts / aliancaLinguaAlinhar.ts; a saida em aliancaLinguaSaida.ts (fecho). Nada daqui entra na janela de saida.
import { derived, get } from "svelte/store"
import { uid } from "uid"
import { activeProject, activeShow, categories, outputs, projects, shows, showsCache, special, styles, templates } from "../stores"
import { history } from "../components/helpers/history"
import { clone } from "../components/helpers/array"
import { falhaAlta } from "./aliancaFalha"
import { avisar } from "./aliancaAvisos"
import { cultoAtualDe } from "./aliancaCultoAtual"
import { noAr } from "./aliancaModo"
import { categoriasDeMusica } from "./aliancaSemLetraLogica"
import { editorDaLingua, linguaDaCobertura, segundaLingua, ultimaLingua, verCobertura } from "./aliancaLinguaEstado"
import { CODIGOS_LINGUA, type CodigoLingua } from "./aliancaLinguaSaida"
import { entradaDoIndice, irmaoDoModelo, lerIndice, musicasComLingua, precisaRefazer, problemaDoModelo, TEXTO_DO_PROBLEMA, vermelhoDaPilula, type Cobertura, type IndiceDasLinguas, type ItemParaPilula } from "./aliancaLinguaLogica"
import { paraGravar, type Cartao } from "./aliancaLinguaAlinhar"
import { internetDoLote } from "./aliancaPartesLote"
import { translate } from "../components/main/popups/localization/translation"
import { separarModeloDaLingua } from "./aliancaLinguaSaida"
import { linguaNaSaida, saidasNormais, visualAtivo } from "./aliancaVisualLogica"

// ---------------------------------------------------------------- ligar / desligar

/** liga a lingua no projetor (ou desliga com null). Com slide no ar, entra no proximo slide (D15, pelo aplicador do Visual) */
export function ligarLingua(codigo: CodigoLingua | null) {
    if (codigo) ultimaLingua.set(codigo)
    segundaLingua.set(codigo)
    if (codigo) verCobertura.set(false)
}
export const alternarCobertura = () => verCobertura.update((v) => !v)

// ---------------------------------------------------------------- indice de cobertura

let tIndice: ReturnType<typeof setTimeout> | null = null
/** refaz as entradas dos shows carregados que mudaram (modified diferente). Grava em `special` so se algo mudou */
export function refazerIndice(forcar: string[] = []) {
    try {
        const cache: any = get(showsCache) || {}
        const atual = lerIndice(get(special))
        let novo: IndiceDasLinguas | null = null
        for (const [id, show] of Object.entries(cache) as [string, any][]) {
            if (!show?.slides) continue
            const antiga = atual[id]
            if (!forcar.includes(id) && !precisaRefazer(antiga, show.timestamps?.modified)) continue
            const e = entradaDoIndice(show, antiga)
            if (antiga && JSON.stringify(antiga) === JSON.stringify(e)) continue
            if (!novo) novo = { ...atual }
            // musica sem nenhuma lingua e que nao estava no indice: nao precisa entrar (o indice so cresce com quem tem)
            if (!CODIGOS_LINGUA.some((c) => e[c]) && !antiga) continue
            novo[id] = e
        }
        if (novo) special.update((s: any) => ({ ...s, aliancaLinguasIndice: novo }))
    } catch (e) {
        falhaAlta("segunda-lingua", e)
    }
}
/** liga o vigia do indice (uma vez, com a janela principal). Devolve o desligar */
export function iniciarLingua(): () => void {
    const parar = showsCache.subscribe(() => {
        if (tIndice) clearTimeout(tIndice)
        tIndice = setTimeout(() => refazerIndice(), 800)
    })
    return () => {
        parar()
        if (tIndice) clearTimeout(tIndice)
    }
}

/** a cobertura de um show: do show carregado (fresca) ou do indice. null = sem a lingua */
export function coberturaDe(showId: string, codigo: CodigoLingua, cache: any = get(showsCache), indice: IndiceDasLinguas = lerIndice(get(special))): Cobertura | null {
    const show = cache?.[showId]
    const e = indice[showId]
    if (show?.slides) {
        const fresca = entradaDoIndice(show, e)
        return fresca[codigo] || null
    }
    return e?.[codigo] || null
}

// ---------------------------------------------------------------- o culto e a pilula

/** os itens do culto (atual, senao o aberto) para a pilula e o roteiro */
export function itensDoCulto(projetoId: string | null = cultoAtualDe() || get(activeProject)): { projeto: string | null; itens: ItemParaPilula[] } {
    const p: any = projetoId ? (get(projects) as any)[projetoId] : null
    const musicas = categoriasDeMusica(get(categories) as any)
    const lista: any[] = p?.shows || []
    const todos: any = get(shows) || {}
    return {
        projeto: projetoId,
        itens: lista.map((it) => ({ id: it?.id, nome: todos[it?.id]?.name || it?.name || "", ehMusica: (it?.type || "show") === "show" && musicas.has(todos[it?.id]?.category || "") }))
    }
}

/** o item no ar no culto: o aberto (activeShow.index) se for ele, senao o primeiro com o mesmo show. null = nada do culto no ar */
export function indiceNoAr(projetoId: string | null, itens: ItemParaPilula[]): number | null {
    const ids = noAr().ids
    if (!ids.size) return null
    const at: any = get(activeShow)
    if (projetoId === get(activeProject) && typeof at?.index === "number" && ids.has(itens[at.index]?.id)) return at.index
    const i = itens.findIndex((it) => ids.has(it.id))
    return i >= 0 ? i : null
}

/** o problema do modelo nas saidas que mostram a lingua (o primeiro achado) */
export function problemaDoModeloNasSaidas(): string | null {
    const o: any = get(outputs)
    const est: any = get(styles)
    const v = visualAtivo(get(special))
    for (const s of saidasNormais(o)) {
        if (o[s.id]?.enabled === false || !linguaNaSaida(v, s.id, o[s.id])) continue
        const p = problemaDoModelo(est[o[s.id]?.style]?.template, get(templates) as any)
        if (p) return `${s.nome}: ${TEXTO_DO_PROBLEMA[p]}`
    }
    return null
}

/** o estado da pilula (reativo a tudo que conta) */
export const estadoDaPilula = derived([segundaLingua, showsCache, special, projects, activeProject, activeShow, outputs, styles, templates, shows, categories], ([codigo]) => {
    if (!codigo) return { vermelho: false, linhas: [], problema: null }
    try {
        const { projeto, itens } = itensDoCulto()
        const r = vermelhoDaPilula({ codigo, itens, indiceNoAr: indiceNoAr(projeto, itens), cobertura: (id) => (codigo ? coberturaDe(id, codigo) : null), problemaDoModelo: codigo ? problemaDoModeloNasSaidas() : null })
        return r
    } catch (e) {
        falhaAlta("segunda-lingua", e)
        return { vermelho: false, linhas: [], problema: null }
    }
})

/** "Inglês · EN (41 músicas)" */
export const contagemPorLingua = derived([special, shows], ([sp, todos]) => {
    const i = lerIndice(sp)
    const r: { [c in CodigoLingua]: number } = { en: 0, es: 0 }
    for (const c of CODIGOS_LINGUA) r[c] = musicasComLingua(i, c, (id) => !!(todos as any)?.[id])
    return r
})

/** o selo do roteiro/biblioteca le esta (null = nao mostrar) */
export { linguaDaCobertura }

// ---------------------------------------------------------------- modelo irmao

/** cria o "<modelo> + 2ª língua" e liga ao modelo de musica. Devolve o id do irmao */
export function criarModeloIrmao(modeloId: string): string | null {
    const m: any = (get(templates) as any)[modeloId]
    if (!m) {
        falhaAlta("segunda-lingua", `criarModeloIrmao: modelo "${modeloId}" não existe`)
        return null
    }
    const id = uid()
    const irmao = irmaoDoModelo(m, `${m.name || "Modelo"} + 2ª língua`)
    templates.update((a: any) => {
        a[id] = irmao
        a[modeloId] = { ...a[modeloId], settings: { ...(a[modeloId].settings || {}), aliancaLingua: id } }
        return a
    })
    return id
}

/** cria o irmao para cada modelo de musica das saidas que mostram a lingua e ainda nao tem (o botao do menu da pilula) */
export function criarIrmaosQueFaltam(): number {
    const o: any = get(outputs)
    const est: any = get(styles)
    const v = visualAtivo(get(special))
    const feitos = new Set<string>()
    for (const s of saidasNormais(o)) {
        if (!linguaNaSaida(v, s.id, o[s.id])) continue
        const modeloId = est[o[s.id]?.style]?.template
        const p = problemaDoModelo(modeloId, get(templates) as any)
        if (!modeloId || feitos.has(modeloId) || !p) continue
        if (p === "semIrmao" || p === "irmaoSumiu") {
            criarModeloIrmao(modeloId)
            feitos.add(modeloId)
        }
    }
    return feitos.size
}

// ---------------------------------------------------------------- editor: abrir e gravar

export function abrirEditorDaLingua(showId: string, codigo: CodigoLingua = get(segundaLingua) || get(ultimaLingua)) {
    if (!showId) return
    editorDaLingua.set({ showId, codigo })
}
export const fecharEditorDaLingua = () => editorDaLingua.set(null)

/**
 * grava os cartoes do editor na lingua `codigo` do show (uma entrada de historico: Ctrl+Z devolve a musica inteira) e a origem do original em
 * show.meta.aliancaLinguas[codigo]. Cartao vazio tira a lingua daquele slide. Devolve false se nao gravou.
 */
export function gravarLingua(showId: string, codigo: CodigoLingua, cartoes: Cartao[], origem: { titulo?: string; artista?: string; fonte?: string; url?: string } | null, naoCabe: number): boolean {
    try {
        const show: any = (get(showsCache) as any)[showId]
        if (!show) {
            falhaAlta("segunda-lingua", `gravar: a música ${showId} não está carregada`)
            return false
        }
        const novo = clone(show)
        for (const c of cartoes) {
            const sl = novo.slides?.[c.id]
            if (!sl) continue
            const dado = paraGravar(c)
            const linguas = { ...(sl.aliancaLinguas || {}) }
            if (dado) linguas[codigo] = dado
            else delete linguas[codigo]
            if (Object.keys(linguas).length) sl.aliancaLinguas = linguas
            else delete sl.aliancaLinguas
        }
        if (origem && (origem.titulo || origem.artista || origem.fonte)) novo.meta = { ...(novo.meta || {}), aliancaLinguas: { ...(novo.meta?.aliancaLinguas || {}), [codigo]: { ...origem } } }
        history({ id: "UPDATE", newData: { data: novo }, oldData: { id: showId }, location: { page: "none", id: "show_key" } })
        // o "nao cabe" medido pelo editor vai para o indice junto com o modified novo
        setTimeout(() => {
            refazerIndice([showId])
            special.update((s: any) => {
                const i = lerIndice(s)
                const e = i[showId]
                if (!e?.[codigo]) return s
                return { ...s, aliancaLinguasIndice: { ...i, [showId]: { ...e, [codigo]: { ...e[codigo], naoCabe } } } }
            })
        }, 50)
        return true
    } catch (e) {
        falhaAlta("segunda-lingua", e)
        return false
    }
}

/** "Tirar o EN desta música": apaga so aliancaLinguas[codigo] de todos os slides */
export function tirarLingua(showId: string, codigo: CodigoLingua): boolean {
    const show: any = (get(showsCache) as any)[showId]
    if (!show) return false
    const novo = clone(show)
    let mudou = false
    for (const sl of Object.values(novo.slides || {}) as any[]) {
        if (!sl?.aliancaLinguas?.[codigo]) continue
        delete sl.aliancaLinguas[codigo]
        if (!Object.keys(sl.aliancaLinguas).length) delete sl.aliancaLinguas
        mudou = true
    }
    if (!mudou) return false
    history({ id: "UPDATE", newData: { data: novo }, oldData: { id: showId }, location: { page: "none", id: "show_key" } })
    setTimeout(() => refazerIndice([showId]), 50)
    avisar(`${codigo.toUpperCase()} tirado de “${show.name || ""}” · Ctrl+Z desfaz`, "info", `lingua-tirada-${showId}`)
    return true
}

// ---------------------------------------------------------------- internet e maquina (as fumacas trocam estas funcoes; o app usa o canal)

/**
 * a letra original pela busca que o app ja tem (LyricSearch pelo canal ALIANCA_PARTES_LETRA: Genius e Ultimate Guitar, os que trazem
 * [Verse]/[Chorus]). Nenhum raspador novo. `traduzir` e o rascunho de maquina (translation.ts, so importado).
 */
export const internetDaLingua = {
    perguntar: (pedido: { acao: "buscar"; titulo: string; artista: string } | { acao: "pegar"; resultado: any }): Promise<any> => internetDoLote.perguntar(pedido),
    traduzir: (texto: string, codigo: CodigoLingua): Promise<string> => translate(texto, codigo, "pt")
}

// ---------------------------------------------------------------- "nao cabe" (medido de verdade, com a fonte instalada)

/** o modelo irmao que o projetor usa (o da 1a saida que mostra a lingua); null = nao ha */
export function irmaoDoProjetor(): any | null {
    const o: any = get(outputs)
    const est: any = get(styles)
    const t: any = get(templates)
    const v = visualAtivo(get(special))
    for (const s of saidasNormais(o)) {
        if (o[s.id]?.enabled === false || !linguaNaSaida(v, s.id, o[s.id])) continue
        const irmao = t[t[est[o[s.id]?.style]?.template]?.settings?.aliancaLingua]
        if (irmao) return irmao
    }
    return null
}

const px = (style: string, prop: string) => Number(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?[\\d.]+)px`, "i").exec(String(style || ""))?.[1])

/**
 * quantos cartoes passam da caixa do irmao: monta cada slide fora da tela com os estilos do irmao (PT e caixa 2) e compara a altura.
 * Sem irmao ou sem DOM: 0 (nao medido; o vermelho do "nao cabe" so vem de medida de verdade).
 */
export function medirNaoCabe(cartoes: Cartao[], irmao: any = irmaoDoProjetor()): Set<string> {
    const r = new Set<string>()
    if (!irmao || typeof document === "undefined") return r
    const sep = separarModeloDaLingua(irmao.items || [])
    const caixa: any = sep.itens.find((i: any) => i && (i.type || "text") === "text")
    if (!caixa || !sep.estilo) return r
    const largura = px(caixa.style, "width") || 1720
    const altura = px(caixa.style, "height") || 580
    const estiloPT = caixa.lines?.[0]?.text?.[0]?.style || ""
    const raiz = document.createElement("div")
    raiz.style.cssText = `position:fixed;left:-30000px;top:0;visibility:hidden;width:${largura}px;height:${altura}px;overflow:hidden;display:flex;flex-direction:column;text-align:center;${caixa.style.replace(/(left|top|position)\s*:[^;]*;?/g, "")}`
    raiz.style.width = largura + "px"
    raiz.style.height = altura + "px"
    raiz.style.overflow = "hidden"
    document.body.appendChild(raiz)
    try {
        for (const c of cartoes) {
            const dado = paraGravar(c)
            if (!dado) continue
            raiz.innerHTML = ""
            const pares = dado.linhas || null
            c.pt.forEach((t, j) => {
                const l = document.createElement("div")
                l.style.cssText = estiloPT + ";display:block;"
                l.textContent = t || "\u00a0"
                raiz.appendChild(l)
                if (pares?.[j]) {
                    const e = document.createElement("div")
                    e.style.cssText = sep.estilo!.texto + ";display:block;margin-bottom:10px;"
                    e.textContent = pares[j]
                    raiz.appendChild(e)
                }
            })
            for (const [k, t] of (dado.bloco || []).entries()) {
                const e = document.createElement("div")
                e.style.cssText = sep.estilo!.texto + `;display:block;${k === 0 ? "margin-top:14px;" : ""}`
                e.textContent = t
                raiz.appendChild(e)
            }
            if (raiz.scrollHeight > altura + 1) r.add(c.id)
        }
    } finally {
        raiz.remove()
    }
    return r
}
