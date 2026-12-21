// Leva K (segunda lingua): os EFEITOS na janela principal. Ligar/desligar (a pilula), o indice de cobertura (special.aliancaLinguasIndice,
// refeito quando o show entra no showsCache), o vermelho da pilula, o modelo irmao e o gravar do editor (history: Ctrl+Z desfaz).
// A conta mora em aliancaLinguaLogica.ts / aliancaLinguaAlinhar.ts; a saida em aliancaLinguaSaida.ts (fecho). Nada daqui entra na janela de saida.
import { derived, get } from "svelte/store"
import { uid } from "uid"
import { activeProject, activeShow, categories, outputs, projects, shows, showsCache, special, styles, templates } from "../stores"
import { history } from "../components/helpers/history"
import { falhaAlta } from "./aliancaFalha"
import { avisar } from "./aliancaAvisos"
import { cultoAtualDe } from "./aliancaCultoAtual"
import { noAr } from "./aliancaModo"
import { categoriasDeMusica } from "./aliancaSemLetraLogica"
import { editorDaLingua, linguaDaCobertura, segundaLingua, ultimaLingua, verCobertura } from "./aliancaLinguaEstado"
import { CODIGOS_LINGUA, type CodigoLingua } from "./aliancaLinguaSaida"
import { juntarTraducao, assinaturaDaLetra, assinaturaDoModelo, comNaoCabe, entradaDoIndice, irmaoDoModelo, lerIndice, modelosDaMusica, modelosParaIrmao, musicasComLingua, precisaRefazer, problemaDoModelo, TEXTO_DO_PROBLEMA, vermelhoDaPilula, type Cobertura, type IndiceDasLinguas, type ItemParaPilula } from "./aliancaLinguaLogica"
import { cartoesDoShow, paraGravar, showComLingua, showSemLingua, type Cartao } from "./aliancaLinguaAlinhar"
import { internetDoLote } from "./aliancaPartesLote"
import { loadShows } from "../components/helpers/setShow"
import { separarModeloDaLingua, temConteudoNaLingua } from "./aliancaLinguaSaida"
import { linguaNaSaida, saidasNormais, visualAtivo } from "./aliancaVisualLogica"

// ---------------------------------------------------------------- ligar / desligar

/** liga a lingua no projetor (ou desliga com null). Com slide no ar, entra no proximo slide (D15, pelo aplicador do Visual) */
export function ligarLingua(codigo: CodigoLingua | null) {
    const antes = get(segundaLingua)
    // leva 42: o modelo da 2ª lingua nasce sozinho, antes de a lingua chegar as saidas
    if (codigo) criarIrmaosQueFaltam(true, codigo)
    if (codigo) ultimaLingua.set(codigo)
    segundaLingua.set(codigo)
    if (codigo) verCobertura.set(false)
    // revisao 8 (desenho §5): ao ligar, as musicas do culto daqui em diante sao medidas de novo (pega mudanca no modelo)
    if (codigo && codigo !== antes) remedirNaoCabe(codigo).catch((e) => falhaAlta("segunda-lingua", e))
}
export const alternarCobertura = () => verCobertura.update((v) => !v)

// ---------------------------------------------------------------- indice de cobertura

let tIndice: ReturnType<typeof setTimeout> | null = null
/**
 * refaz as entradas dos shows carregados cuja LETRA mudou (assinatura do PT + traducao; nunca timestamps: ir ao ar sobe `modified` a cada
 * slide e nao pode regravar o settings). Grava em `special` so se alguma cobertura mudou. Ctrl+Z devolve a letra antiga = assinatura antiga.
 */
export function refazerIndice(forcar: string[] = []) {
    try {
        const cache: any = get(showsCache) || {}
        const atual = lerIndice(get(special))
        let novo: IndiceDasLinguas | null = null
        for (const [id, show] of Object.entries(cache) as [string, any][]) {
            if (!show?.slides) continue
            const antiga = atual[id]
            const assinatura = assinaturaDaLetra(show)
            if (!forcar.includes(id) && !precisaRefazer(antiga, assinatura)) continue
            const e = entradaDoIndice(show, antiga, assinatura)
            if (antiga && JSON.stringify(antiga) === JSON.stringify(e)) continue
            // musica sem nenhuma lingua e que nao estava no indice: nao precisa entrar (o indice so cresce com quem tem)
            if (!CODIGOS_LINGUA.some((c) => e[c]) && !antiga) continue
            // so depois do continue: criar `novo` para uma musica que nao entra regravava o settings a cada slide no ar
            if (!novo) novo = { ...atual }
            novo[id] = e
        }
        if (novo) special.update((s: any) => ({ ...s, aliancaLinguasIndice: novo }))
    } catch (e) {
        falhaAlta("segunda-lingua", e)
    }
}
/** liga o vigia do indice (uma vez, com a janela principal). Devolve o desligar */
export function iniciarLingua(): () => void {
    let carregadas = 0
    const parar = showsCache.subscribe((cache) => {
        // leva 42: musica recem-carregada com a lingua ligada ganha o irmao na hora (pode ir ao ar antes dos 800 ms)
        const n = Object.keys(cache || {}).length
        const ligada = get(segundaLingua)
        if (n !== carregadas && ligada) criarIrmaosQueFaltam(true, ligada)
        carregadas = n
        if (tIndice) clearTimeout(tIndice)
        tIndice = setTimeout(() => {
            refazerIndice()
            const c = get(segundaLingua)
            if (c) criarIrmaosQueFaltam(true, c)
        }, 800)
    })
    // revisao 8: o irmao acompanha o modelo de musica (fundo, fonte, posicao): mudou o modelo -> o irmao e refeito, com aviso
    let tModelo: ReturnType<typeof setTimeout> | null = null
    const pararModelos = templates.subscribe(() => {
        if (tModelo) clearTimeout(tModelo)
        tModelo = setTimeout(refazerIrmaosVelhos, 800)
    })
    return () => {
        parar()
        pararModelos()
        if (tIndice) clearTimeout(tIndice)
        if (tModelo) clearTimeout(tModelo)
    }
}

/** os irmaos cujo modelo de musica mudou depois de criados: refeitos no mesmo id (as saidas nao mudam de modelo), com aviso */
export function refazerIrmaosVelhos(): number {
    try {
        const t: any = get(templates) || {}
        const velhos = Object.entries(t).filter(([, m]: [string, any]) => {
            const irmao = m?.settings?.aliancaLingua ? t[m.settings.aliancaLingua] : null
            return irmao?.settings?.aliancaLinguaBase && irmao.settings.aliancaLinguaBase !== assinaturaDoModelo(m)
        })
        for (const [id] of velhos) criarModeloIrmao(id)
        for (const [, m] of velhos as [string, any][]) avisar(`O modelo “${m?.name || ""}” mudou: o modelo da 2ª língua foi refeito a partir dele.`, "aviso", `lingua-irmao-refeito-${m?.settings?.aliancaLingua}`)
        return velhos.length
    } catch (e) {
        falhaAlta("segunda-lingua", e)
        return 0
    }
}

/** mede de novo o "nao cabe" das musicas do culto do item no ar em diante (todas, sem nada no ar), com o irmao de hoje */
export async function remedirNaoCabe(codigo: CodigoLingua): Promise<number> {
    const { projeto, itens } = itensDoCulto()
    const desde = indiceNoAr(projeto, itens) ?? 0
    const ids = [
        ...new Set(
            itens
                .slice(desde)
                .filter((it) => it.ehMusica && it.id)
                .map((it) => it.id)
        )
    ]
    if (!ids.length) return 0
    await loadShows(ids)
    refazerIndice(ids)
    criarIrmaosQueFaltam(true, codigo)
    let indice = lerIndice(get(special))
    const comeco = indice
    for (const id of ids) {
        const show: any = (get(showsCache) as any)[id]
        const irmao = irmaoDoProjetor(id)
        if (!irmao || !show?.slides || !indice[id]?.[codigo]) continue
        const n = medirNaoCabe(cartoesDoShow(show, codigo), irmao).size
        indice = comNaoCabe(indice, id, codigo, n) || indice
    }
    if (indice !== comeco) special.update((sp: any) => ({ ...sp, aliancaLinguasIndice: indice }))
    return ids.length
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

/**
 * o problema do modelo nas saidas que mostram a lingua (o primeiro achado). Revisao 4: nenhuma saida mostrando (NDI, desligada, coluna
 * "não") ou a musica sem modelo tambem e problema: a pilula nunca fica ambar com a lingua sem aparecer em lugar nenhum
 */
export function problemaDoModeloNasSaidas(codigo: CodigoLingua = get(segundaLingua) || get(ultimaLingua)): string | null {
    const o: any = get(outputs)
    const est: any = get(styles)
    const v = visualAtivo(get(special))
    let mostram = 0
    for (const s of saidasNormais(o)) {
        if (o[s.id]?.enabled === false || !linguaNaSaida(v, s.id, o[s.id])) continue
        mostram++
        const modelo = est[o[s.id]?.style]?.template
        if (!modelo || !(get(templates) as any)[modelo]) {
            // leva 42: "Sem modelo" na saida = vale o modelo de cada musica
            const p = problemaNasMusicas(codigo)
            if (p) return p
            continue
        }
        const p = problemaDoModelo(modelo, get(templates) as any)
        if (p) return `${s.nome}: ${TEXTO_DO_PROBLEMA[p]}`
    }
    if (!mostram) return TEXTO_DO_PROBLEMA.nenhumaSaida
    return null
}

/** o show carregado tem a lingua em algum slide (barato: sem assinatura nem cobertura) */
const temAlgoNaLingua = (show: any, codigo: CodigoLingua): boolean => Object.values(show?.slides || {}).some((s: any) => temConteudoNaLingua(s, codigo))

/** saida "Sem modelo": as musicas do culto (da no ar em diante) com a lingua tem o modelo da 2ª lingua? (so as ja carregadas) */
function problemaNasMusicas(codigo: CodigoLingua): string | null {
    const { projeto, itens } = itensDoCulto()
    const t: any = get(templates)
    for (const it of itens.slice(indiceNoAr(projeto, itens) ?? 0)) {
        const show: any = it.ehMusica ? (get(showsCache) as any)[it.id] : null
        if (!temAlgoNaLingua(show, codigo)) continue
        const modelos = modelosDaMusica(show, t)
        if (!modelos.length) return `${it.nome}: ${TEXTO_DO_PROBLEMA.semModelo}`
        for (const m of modelos) {
            const p = problemaDoModelo(m, t, false)
            if (p) return `${it.nome}: ${TEXTO_DO_PROBLEMA[p === "primeiroSemIrmao" ? "semIrmao" : p]}`
        }
    }
    return null
}

/** o estado da pilula (reativo a tudo que conta) */
export const estadoDaPilula = derived([segundaLingua, showsCache, special, projects, activeProject, activeShow, outputs, styles, templates, shows, categories], ([codigo]) => {
    if (!codigo) return { vermelho: false, linhas: [], problema: null }
    try {
        const { projeto, itens } = itensDoCulto()
        const r = vermelhoDaPilula({ codigo, itens, indiceNoAr: indiceNoAr(projeto, itens), cobertura: (id) => (codigo ? coberturaDe(id, codigo) : null), problemaDoModelo: codigo ? problemaDoModeloNasSaidas(codigo) : null })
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

/** cria (ou refaz, no mesmo id) o "<modelo> + 2ª língua" e liga ao modelo de musica. Devolve o id do irmao */
export function criarModeloIrmao(modeloId: string): string | null {
    const m: any = (get(templates) as any)[modeloId]
    if (!m) {
        falhaAlta("segunda-lingua", `criarModeloIrmao: modelo "${modeloId}" não existe`)
        return null
    }
    const existente = m.settings?.aliancaLingua
    // o irmao tem UM dono: modelo duplicado leva o ponteiro do original e, dividindo o irmao, um refaria o do outro sem parar
    const atual = existente && (get(templates) as any)[existente]
    const id = atual && (atual.settings?.aliancaLinguaDono || modeloId) === modeloId ? existente : uid()
    const irmao = irmaoDoModelo(m, `${m.name || "Modelo"} + 2ª língua`)
    irmao.settings.aliancaLinguaDono = modeloId
    templates.update((a: any) => {
        a[id] = irmao
        a[modeloId] = { ...a[modeloId], settings: { ...(a[modeloId].settings || {}), aliancaLingua: id } }
        return a
    })
    return id
}

/**
 * cria o irmao para cada modelo de musica das saidas que mostram a lingua e ainda nao tem. Leva 42: na saida "Sem modelo", os modelos das
 * musicas carregadas que tem a lingua. `soNovos` = nao refaz os velhos (disso cuida refazerIrmaosVelhos, com aviso)
 */
export function criarIrmaosQueFaltam(soNovos = false, codigo: CodigoLingua = get(segundaLingua) || get(ultimaLingua)): number {
    try {
        const o: any = get(outputs)
        const est: any = get(styles)
        const t: any = get(templates)
        const v = visualAtivo(get(special))
        const candidatos = new Set<string>()
        let semModelo = false
        for (const s of saidasNormais(o)) {
            if (o[s.id]?.enabled === false || !linguaNaSaida(v, s.id, o[s.id])) continue
            const modeloId = est[o[s.id]?.style]?.template
            // o de musica e o do 1o slide (revisao 9), sem irmao ou com irmao velho
            if (modeloId && t[modeloId]) modelosParaIrmao(modeloId, t).forEach((id) => candidatos.add(id))
            else semModelo = true
        }
        if (semModelo) {
            for (const show of Object.values(get(showsCache) || {}) as any[]) {
                if (!temAlgoNaLingua(show, codigo)) continue
                // o modelo do 1o slide ja esta gravado no slide 1 (settings.template): modelosDaMusica o pega
                for (const m of modelosDaMusica(show, t)) if (modelosParaIrmao(m, t).includes(m)) candidatos.add(m)
            }
        }
        const fazer = [...candidatos].filter((id) => !soNovos || !t[t[id]?.settings?.aliancaLingua])
        for (const id of fazer) criarModeloIrmao(id)
        return fazer.length
    } catch (e) {
        falhaAlta("segunda-lingua", e)
        return 0
    }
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
        if (show.locked) {
            avisar(`“${show.name || ""}” está bloqueada: desbloqueie para gravar a 2ª língua`, "aviso", `lingua-bloqueada-${showId}`)
            return false
        }
        // `cartoes` = so os mexidos (revisao 7); `modified` sobe (revisao B1)
        const novo = showComLingua(show, codigo, cartoes, origem, Date.now())
        history({ id: "UPDATE", newData: { data: novo }, oldData: { id: showId }, location: { page: "none", id: "show_key" } })
        // o "nao cabe" medido pelo editor vai para o indice junto com a assinatura nova
        setTimeout(() => {
            refazerIndice([showId])
            const i = comNaoCabe(lerIndice(get(special)), showId, codigo, naoCabe)
            if (i && i !== lerIndice(get(special))) special.update((s: any) => ({ ...s, aliancaLinguasIndice: i }))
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
    const novo = showSemLingua(show, codigo, Date.now())
    if (!novo) return false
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
    traduzir: (texto: string, codigo: CodigoLingua): Promise<string> => traduzirMaquina(texto, codigo)
}

/** erro do rascunho de maquina; `limite` = o servico recusou por excesso (429): o editor para na hora */
export class FalhaDaMaquina extends Error {
    constructor(
        msg: string,
        public limite = false
    ) {
        super(msg)
    }
}

/**
 * revisao 6: o rascunho de maquina com embrulho proprio (translation.ts do FreeShow segue intocado): o texto vai INTEIRO e codificado
 * (encodeURIComponent: "&", "#", "+" nao cortam a linha) e a resposta junta TODAS as frases (o servico parte "Santo! Santo é..." em duas)
 */
export async function traduzirMaquina(texto: string, codigo: CodigoLingua): Promise<string> {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=pt&tl=${codigo}&dt=t&q=${encodeURIComponent(texto)}`
    const r = await fetch(url)
    if (r.status === 429) throw new FalhaDaMaquina("o serviço de tradução recusou por excesso de pedidos", true)
    if (!r.ok) throw new FalhaDaMaquina(`o serviço de tradução respondeu ${r.status}`)
    const t = juntarTraducao(await r.json())
    if (!t) throw new FalhaDaMaquina("o serviço de tradução respondeu vazio")
    return t
}

// ---------------------------------------------------------------- "nao cabe" (medido de verdade, com a fonte instalada)

/** o modelo irmao que o projetor usa (o da 1a saida que mostra a lingua; saida "Sem modelo" = o do modelo da musica `showId`); null = nao ha */
export function irmaoDoProjetor(showId = ""): any | null {
    const o: any = get(outputs)
    const est: any = get(styles)
    const t: any = get(templates)
    const v = visualAtivo(get(special))
    for (const s of saidasNormais(o)) {
        if (o[s.id]?.enabled === false || !linguaNaSaida(v, s.id, o[s.id])) continue
        const daSaida = t[est[o[s.id]?.style]?.template]
        const base = daSaida || t[(get(showsCache) as any)[showId]?.settings?.template]
        const irmao = base?.settings?.aliancaLinguaIrmao ? base : t[base?.settings?.aliancaLingua]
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
