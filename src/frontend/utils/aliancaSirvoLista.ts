// ----- AliançaShow · leva K: a Lista do Sirvo vira Apresentação (stores e escrita) -----
//
// A conta é aliancaListaLogica.ts (pura). Aqui ela encontra os stores:
//   - `sincronizarListas(roteiro)`: chamada pela passada da montagem (aliancaSirvoMontar.ts), SÓ no PC que monta o culto.
//     Uma Apresentação `sl_<lista.id>` por Lista, categoria "presentation", gravada no disco na hora (o vigia da pasta
//     apaga o show que só existe na memória);
//   - `prepararListasNoRoteiro`: o item da Lista dentro do bloco, sob a trava do material;
//   - os gestos do operador (modelo, ordem do Sirvo, avanço, refazer slide), que recompõem a partir dos metadados
//     guardados nos slides (funcionam sem internet) e entram no Ctrl+Z.
// D2 (André, 15/dez): fora do ar entra na hora; no ar espera o [Aplicar] da faixa do Sirvo ou a saída do ar. O slide
// no ar nunca pula: o telão mostra a FOTO do slide (aliancaFoto) e a reencontra pelo id.
// A janela de saída NÃO importa este arquivo (guarda em aliancaListaGuarda.test.ts).

import { get, writable } from "svelte/store"
import type { ProjectShowRef } from "../../types/Projects"
import { Main } from "../../types/IPC/Main"
import { clone } from "../components/helpers/array"
import { loadShows, setShow } from "../components/helpers/setShow"
import { checkName } from "../components/helpers/show"
import { sendMain } from "../IPC/main"
import { activeEdit, historyCacheCount, outputs, redoHistory, saved, shows, showsCache, special, templateCategories, templates, undoHistory } from "../stores"
import { falhaAlta } from "./aliancaFalha"
import { gravarNoDisco } from "./aliancaGravarShow"
import { CATEGORIA_MODELOS, MODELO_PADRAO, NOME_CATEGORIA_MODELOS, anterioresDoShow, conciliarListasNoRoteiro, idDoShow, itemDoSlide, listaValida, listasDoRoteiro, marcaDaLista, memoriaNova, metadadosDaLista, metadadosGuardados, modelosDaLista, modelosDeFabrica, montarApresentacao, tituloDaLista, type AvancoDaLista, type Disco, type ItemDoRoteiro, type ListaBruta, type MemoriaDaLista, type Metadados, type NoAr, type OpcoesMontar } from "./aliancaListaLogica"
import { marcaDe as marcaDeMusica } from "./aliancaSirvoMusicas"
import { sirvoMaterialEstado } from "./aliancaSirvoMaterial"
import { marcaDoMaterial } from "./aliancaSirvoMaterialConta"
import { ehBlocoDoOperador, ordemMudaAteOPonteiro, papelDoItem, PREFIXO_SIRVO } from "./aliancaSirvoProjeto"
import { getAccess } from "./profile"

// ---------------------------------------------------------------- estado para a interface

export type PendenteDaLista = { showId: string; titulo: string; resumo: string }
/** as Apresentações com mudança esperando o Aplicar (a linha "<titulo> atualizou" da faixa do Sirvo) */
export const listasPendentes = writable<PendenteDaLista[]>([])
/** a última Lista recebida (as fichas do editor de modelo, quando nenhuma Lista está aberta) */
export const ultimaListaRecebida = writable<{ showId: string; titulo: string; metas: Metadados[] } | null>(null)

const CHAVE_ULTIMO_MODELO = "aliancaListaUltimoModelo"
const CHAVE_MODELOS_CRIADOS = "aliancaListaModelosCriados"
const CHAVE_POSTAS = "aliancaSirvoListasPostas"

// ---------------------------------------------------------------- leituras

function disco(): Disco {
    const e = get(sirvoMaterialEstado)
    return {
        baixados: new Map((e.baixados || []).map((b) => [String(b.id).toLowerCase(), b.caminho])),
        falhas: new Map((e.falhas || []).map((f) => [String(f.id).toLowerCase(), f.detalhe || ""])),
        habilitado: e.habilitado
    }
}

/** as entradas que alguma saída (não palco) mostra desta Apresentação; null = não está no ar */
export function noArDe(showId: string): NoAr {
    const itens = new Set<string>()
    let noAr = false
    for (const o of Object.values(get(outputs) || {}) as any[]) {
        if (!o?.enabled || o.stageOutput || o.out?.slide?.id !== showId) continue
        noAr = true
        const s = o.out.slide
        const doSlide = s.foto?.slideId || get(showsCache)[showId]?.layouts?.[s.layout]?.slides?.[s.index]?.id || ""
        const it = itemDoSlide(String(doSlide))
        if (it) itens.add(it)
    }
    return noAr ? { itens } : null
}

const modelosAgora = () => modelosDaLista(get(templates) as any)

/** D4: o último modelo usado; na 1ª vez, "Foto e textos" */
function modeloParaListaNova(): string {
    const m = modelosAgora()
    const ultimo = get(special)?.[CHAVE_ULTIMO_MODELO]
    if (typeof ultimo === "string" && m[ultimo]) return ultimo
    if (m[MODELO_PADRAO]) return MODELO_PADRAO
    return Object.keys(m)[0] || MODELO_PADRAO
}

// ---------------------------------------------------------------- os modelos de fábrica

/**
 * Os quatro modelos nascem uma vez (a memória fica no `special`): o que o operador apagou não volta. Sem NENHUM
 * modelo da Lista, eles voltam (a Apresentação não tem como ser composta sem modelo).
 */
export function garantirModelosDaLista() {
    if (getAccess("templates")?.global === "read") return
    const existentes = modelosAgora()
    const criados = get(special)?.[CHAVE_MODELOS_CRIADOS] === true
    if (criados && Object.keys(existentes).length) return
    const fabrica = modelosDeFabrica()
    const faltam = Object.keys(fabrica).filter((id) => !(get(templates) as any)[id])
    if (faltam.length) {
        if (!(get(templateCategories) as any)[CATEGORIA_MODELOS]) templateCategories.update((a: any) => ({ ...a, [CATEGORIA_MODELOS]: { name: NOME_CATEGORIA_MODELOS, icon: "list" } }))
        templates.update((a: any) => {
            for (const id of faltam) a[id] = clone(fabrica[id])
            return a
        })
        console.info(`Lista: modelos de fábrica criados (${faltam.length})`)
    }
    if (!criados)
        special.update((a) => {
            a[CHAVE_MODELOS_CRIADOS] = true
            return a
        })
}

// ---------------------------------------------------------------- escrita

/** grava o show no store e no disco; renomeia o arquivo se o nome mudou */
function gravar(showId: string, show: any, nomeAntes: string | null) {
    setShow(showId, show)
    if (nomeAntes && nomeAntes !== show.name) {
        shows.update((a: any) => {
            if (a[showId]) a[showId] = { ...a[showId], name: show.name }
            return a
        })
        // o arquivo do nome velho sai (só se ainda guarda ESTE show: o main confere o id)
        sendMain(Main.SAVE_SHOW_FILE, { id: showId, apagarNome: nomeAntes })
    }
    gravarNoDisco(showId)
}

/** o gesto do operador entra no Ctrl+Z: uma entrada só, com o show inteiro antes e depois */
function gravarComDesfazer(showId: string, antes: any, depois: any) {
    gravar(showId, depois, antes?.name || null)
    redoHistory.set([])
    undoHistory.update((uh: any[]) => {
        uh.push({ id: "UPDATE", location: { page: "show", id: "show_key" }, oldData: { id: showId }, newData: { data: clone(depois), previousData: clone(antes) }, time: Date.now() })
        return uh.slice(-get(historyCacheCount))
    })
}

// ---------------------------------------------------------------- a passada (só no PC que monta)

const carregando = new Set<string>()
const forcadas = new Set<string>()
/** shows da Lista que estão no índice mas o loadShows não trouxe (revisão M2: sem laço de passadas) */
const naoAbriu = new Set<string>()
let pedirPassada: (() => void) | null = null
/** a montagem registra como pedir outra passada (show que precisou carregar do disco) */
export function aoPedirPassadaDaLista(fn: () => void) {
    pedirPassada = fn
    // o operador editou um modelo da Lista: os slides não editados à mão acompanham (a chave do slide inclui o modelo)
    let antes = ""
    let espera: ReturnType<typeof setTimeout> | null = null
    templates.subscribe((t) => {
        try {
            const agora = JSON.stringify(modelosDaLista(t as any))
            if (agora === antes) return
            const primeira = !antes
            antes = agora
            if (primeira || !Object.keys(get(showsCache)).some((id) => (get(showsCache) as any)[id]?.settings?.aliancaLista)) return
            if (espera) clearTimeout(espera)
            espera = setTimeout(() => {
                espera = null
                pedirPassada?.()
            }, 1_500)
        } catch (erro) {
            falhaAlta("lista-modelos", erro)
        }
    })
}

type RoteiroComListas = { event_id: string; blocos: { id: string; lista?: unknown }[] }

/**
 * Cada Lista do roteiro vira (ou atualiza) a sua Apresentação. Síncrona: lê, conta e escreve sem `await`.
 * Show que existe no disco mas não está carregado: carrega e pede outra passada (nada é escrito por cima sem ler).
 */
export function sincronizarListas(r: RoteiroComListas | null) {
    if (!r || !Array.isArray(r.blocos) || getAccess("shows")?.global === "read") {
        publicarPendentes([])
        return
    }
    const listas = listasDoRoteiro(r.blocos)
    if (!listas.length) {
        publicarPendentes([])
        return
    }
    garantirModelosDaLista()
    const modelos = modelosAgora()
    const d = disco()
    const pendentes: PendenteDaLista[] = []
    let ultima: { showId: string; titulo: string; metas: Metadados[] } | null = null
    for (const l of listas) {
        const lista = r.blocos.find((b) => b.id === l.blocoId)!.lista as ListaBruta
        const showId = idDoShow(l.listaId)
        try {
            if ((get(shows) as any)[showId] && !get(showsCache)[showId]) {
                // revisão M2: só pede outra passada se o show entrou no cache; se não abriu, avisa UMA vez e não insiste
                if (!carregando.has(showId) && !naoAbriu.has(showId)) {
                    carregando.add(showId)
                    loadShows([showId])
                        .catch((erro) => falhaAlta("lista-carregar", erro))
                        .finally(() => {
                            carregando.delete(showId)
                            if (get(showsCache)[showId]) {
                                pedirPassada?.()
                                return
                            }
                            naoAbriu.add(showId)
                            falhaAlta("lista-carregar", `a Apresentação da Lista "${tituloDaLista(lista)}" está em Apresentações mas não abriu; a Lista não é atualizada até reabrir o programa`)
                        })
                }
                continue
            }
            naoAbriu.delete(showId)
            const atual: any = get(showsCache)[showId] || null
            const titulo = tituloDaLista(lista)
            const memAntes: MemoriaDaLista | null = atual?.settings?.aliancaLista || null
            const nomeAntes: string | null = atual?.name || null
            // o operador não renomeou: o nome acompanha o título da Lista
            const nome = !atual ? checkName(titulo) : memAntes && atual.name === memAntes.nomeGerado && titulo !== memAntes.titulo ? checkName(titulo, showId) : atual.name
            const memoria: MemoriaDaLista = memAntes ? { ...memAntes, eventId: r.event_id, blocoId: l.blocoId, titulo, rev: Number(lista.rev) || 0, nomeGerado: nome !== atual.name ? nome : memAntes.nomeGerado } : { ...memoriaNova({ eventId: r.event_id, listaId: l.listaId, blocoId: l.blocoId, titulo, modelo: modeloParaListaNova(), nome }), rev: Number(lista.rev) || 0 }
            if (memoria.modelo && !modelos[memoria.modelo]) {
                falhaAlta("lista-modelo", `o modelo da Lista "${titulo}" não existe mais; usando "${modelos[modeloParaListaNova()]?.name || modeloParaListaNova()}"`)
                memoria.modelo = modeloParaListaNova()
            }
            const metas = metadadosDaLista(lista, d, atual ? anterioresDoShow(atual) : {})
            const base = atual && nome !== atual.name ? { ...atual, name: nome } : atual
            const res = montarApresentacao(base, metas, memoria, modelos, nome, { noAr: noArDe(showId), forcar: forcadas.has(showId) })
            forcadas.delete(showId)
            if (res.mudou || base !== atual) {
                gravar(showId, res.show, nomeAntes)
                if (!atual) {
                    saved.set(false)
                    console.info(`Lista: Apresentação criada em "Apresentações": ${nome} (${metas.length} entradas)`)
                }
            }
            if (res.pendente) pendentes.push({ showId, titulo, resumo: res.resumo.join(" · ") })
            ultima = { showId, titulo, metas }
        } catch (erro) {
            falhaAlta("lista-sincronizar", erro)
        }
    }
    publicarPendentes(pendentes)
    if (ultima) {
        const atual = get(ultimaListaRecebida)
        if (!atual || atual.showId !== ultima.showId || JSON.stringify(atual.metas) !== JSON.stringify(ultima.metas) || atual.titulo !== ultima.titulo) ultimaListaRecebida.set(ultima)
    }
}

function publicarPendentes(p: PendenteDaLista[]) {
    if (JSON.stringify(p) !== JSON.stringify(get(listasPendentes))) listasPendentes.set(p)
}

/** revisão M3: sem culto/roteiro (ou outra decisão que não reconcilia) não há o que aplicar: a linha "atualizou" some e as passadas de 1 s param */
export function limparPendentesDaLista() {
    publicarPendentes([])
}

/** há Lista esperando: a saída do ar precisa de uma passada (a montagem pergunta no `outputs.subscribe`) */
export const temListaPendente = () => get(listasPendentes).length > 0

/** [Aplicar] da linha "<titulo> atualizou": entra mesmo no ar (o slide no ar não pula) */
export function aplicarListaSirvo(showId: string, roteiro: RoteiroComListas | null) {
    forcadas.add(showId)
    try {
        sincronizarListas(roteiro)
    } catch (erro) {
        falhaAlta("lista-aplicar", erro)
    } finally {
        forcadas.delete(showId)
    }
}

// ---------------------------------------------------------------- o item da Lista no roteiro

function lerPostas(): { [chave: string]: string } {
    const m = get(special)?.[CHAVE_POSTAS]
    return m && typeof m === "object" ? m : {}
}

/** onde entra o item da Lista: depois da última música/material/Lista do bloco; sem nenhum, logo depois do cabeçalho */
function ondeNoBloco(itens: ItemDoRoteiro[], blocoId: string): number {
    const cab = itens.findIndex((i) => i.id === PREFIXO_SIRVO + blocoId && papelDoItem(i as ProjectShowRef) === "cabecalho")
    if (cab < 0) return -1
    let ultimo = cab
    for (let j = cab + 1; j < itens.length && !papelDoItem(itens[j] as ProjectShowRef) && !ehBlocoDoOperador(itens[j] as ProjectShowRef); j++) {
        const it = itens[j] as ProjectShowRef
        if (marcaDeMusica(it) || marcaDoMaterial(it) || marcaDaLista(it)) ultimo = j
    }
    return ultimo + 1
}

export type ListasPreparadas = { itens: ProjectShowRef[]; mudouCampos: boolean; pendente: boolean; texto: string; commit: () => void }

/** o item da Lista dentro do bloco (a mesma trava do material). null = o roteiro não tem Lista nem o projeto item de Lista */
export function prepararListasNoRoteiro(projetoId: string, r: RoteiroComListas, itens: ProjectShowRef[], c: { ativos: number[]; protegido: boolean; forcar: boolean }): ListasPreparadas | null {
    const listas = listasDoRoteiro(r.blocos)
    if (!listas.length && !itens.some((i) => marcaDaLista(i as ItemDoRoteiro))) return null
    const postas = lerPostas()
    const prefixo = `${r.event_id}:`
    const jaPostas = new Set(
        Object.keys(postas)
            .filter((k) => k.startsWith(prefixo) && postas[k] === projetoId)
            .map((k) => k.slice(prefixo.length))
    )
    // só a Apresentação que existe E já está carregada (a passada cria antes)
    const res = conciliarListasNoRoteiro(itens as ItemDoRoteiro[], listas, {
        ondeNoBloco,
        alcancaPonteiro: (a, d) => ordemMudaAteOPonteiro(a as ProjectShowRef[], d as ProjectShowRef[], c.ativos),
        ativos: c.ativos,
        protegido: c.protegido,
        forcar: c.forcar,
        existeShow: (id) => !!(get(shows) as any)[id],
        jaPostas
    })
    return {
        itens: res.itens as ProjectShowRef[],
        mudouCampos: res.mudouCampos,
        pendente: res.pendente,
        texto: res.texto,
        commit: () => {
            if (!res.postas.length && !res.tiradas.length) return
            special.update((a) => {
                const m = { ...(a[CHAVE_POSTAS] || {}) }
                for (const l of res.tiradas) delete m[prefixo + l]
                for (const l of res.postas) m[prefixo + l] = projetoId
                a[CHAVE_POSTAS] = m
                return a
            })
        }
    }
}

// ---------------------------------------------------------------- gestos do operador (Ctrl+Z desfaz)

/** recompõe a partir do que está guardado nos slides; devolve o erro em texto, ou null */
function recompor(showId: string, mudar: (m: MemoriaDaLista) => MemoriaDaLista, opcoes: OpcoesMontar): string | null {
    const atual: any = get(showsCache)[showId]
    const mem: MemoriaDaLista | undefined = atual?.settings?.aliancaLista
    if (!atual || !mem) return "Esta Apresentação não é de uma Lista do Sirvo."
    if (getAccess("shows")?.global === "read") return "Este perfil não pode mudar apresentações."
    garantirModelosDaLista()
    const res = montarApresentacao(atual, metadadosGuardados(atual), mudar(clone(mem)), modelosAgora(), atual.name, { ...opcoes, forcar: true, guardados: true })
    if (res.mudou) gravarComDesfazer(showId, atual, res.show)
    return null
}

/** Modelo da Apresentação inteira: recompõe TODOS os slides; vira o "último usado" (D4) */
export function trocarModeloDaLista(showId: string, modeloId: string): string | null {
    if (!modelosAgora()[modeloId]) return "Este modelo não é um modelo da Lista."
    const erro = recompor(showId, (m) => ({ ...m, modelo: modeloId }), { recomporTudo: true })
    if (!erro)
        special.update((a) => {
            a[CHAVE_ULTIMO_MODELO] = modeloId
            return a
        })
    return erro
}

/** "Voltar à ordem do Sirvo": esquece a ordem do operador */
export function voltarOrdemDoSirvo(showId: string): string | null {
    const atual: any = get(showsCache)[showId]
    const layout = atual?.layouts?.[atual?.settings?.activeLayout]?.slides || []
    const noLayout = layout.map((r: any) => itemDoSlide(String(r?.id || ""))).filter(Boolean)
    return recompor(showId, (m) => ({ ...m, ordemManual: null, ordemGravada: noLayout }), {})
}

/** revisão M4: "Restaurar entradas tiradas": esquece as entradas que o operador apagou; a passada seguinte as traz do Sirvo */
export function restaurarEntradasTiradas(showId: string): string | null {
    const erro = recompor(
        showId,
        (m) => {
            const n = { ...m }
            delete n.tiradas
            return n
        },
        {}
    )
    if (!erro) pedirPassada?.()
    return erro
}

/** "Avançar sozinho [não | 5 s | 8 s | 12 s] ☐ Voltar ao início": grava em cada slide; as entradas novas herdam */
export function definirAvancoDaLista(showId: string, avanco: AvancoDaLista): string | null {
    return recompor(showId, (m) => ({ ...m, avanco: { segundos: Math.max(0, Number(avanco.segundos) || 0), voltar: !!avanco.voltar } }), {})
}

/** "Refazer slide" (✎): a entrada volta a ser composta pelo modelo */
export function refazerSlideDaLista(showId: string, itemId: string): string | null {
    return recompor(showId, (m) => m, { refazer: [itemId] })
}

/** a Apresentação aberta é de uma Lista? (a faixa no topo dos slides) */
export const ehApresentacaoDaLista = (show: any) => !!show?.settings?.aliancaLista && listaValida({ id: show.settings.aliancaLista.listaId })

/** abre o modelo no editor de modelos */
export function editarModeloDaLista(modeloId: string, irParaEditar: () => void) {
    activeEdit.set({ type: "template", id: modeloId, items: [] } as any)
    irParaEditar()
}
