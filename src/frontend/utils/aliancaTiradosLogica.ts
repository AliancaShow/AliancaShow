import type { ProjectShowRef } from "../../types/Projects"
import { papelDoItem, ID_RODAPE, idDoCabecalho } from "./aliancaSirvoProjeto"

// ----- AliancaShow · o item que o operador tirou (tirar de verdade, André 30/nov) -----
//
// So a conta, sem store (quem liga aos stores e aliancaTirados.ts).
//
// O item tirado sai do projeto na hora (deleteActions.show escreve a lista sem ele). O "rastro" guarda o que saiu e mora SO na
// memoria da janela principal: nunca entra em `projects`, entao salvar, nuvem, celular, Remote, "proximo item" e a reconciliacao
// do Sirvo nunca o veem. Nasce em `deleteActions.show` (a unica porta do "operador tirou").
//
//   visivel    o item esta fora do projeto. Por PRAZO_TIRADO_MS a partir de `em` a lista mostra a linha "removido · N s" com
//              Desfazer (aliancaTiradoPrazoLogica.ts); depois a linha some e o rastro so serve ao Ctrl+Z/Ctrl+Shift+Z
//   dormindo   o item voltou (Ctrl+Z, colar, Desfazer): nao ha linha, mas o rastro fica guardado; so acorda se o item sair de
//              novo por um Ctrl+Z/Ctrl+Shift+Z (que nao passa pelo `deleteActions.show`, entao nao nasceria rastro novo), e ao
//              acordar o prazo recomeca (em = agora). Qualquer outra saida com o rastro dormindo descarta: o operador que tirou
//              de novo ganha um rastro novo.

/** quanto tempo a linha "removido" fica na lista depois de tirar (aliancaTiradoPrazoLogica reexporta) */
export const PRAZO_TIRADO_MS = 5000

export type ApoioDoRastro = { id: string; type: string; /** a enésima ocorrência (1-based) de id+type entre os itens que ficaram */ ocorrencia: number }

export type Tirado = {
    chave: string
    projetoId: string
    /** cópia do item, sem `index`/`played` */
    item: ProjectShowRef
    /** o item vivo imediatamente antes (que não saiu na mesma ação); null = era o primeiro */
    depoisDe: ApoioDoRastro | null
    /** a posição que tinha na lista de antes */
    indice: number
    /** quantas vezes id+type estava no projeto antes da ação (menos os iguais, de índice menor, que saíram junto) */
    contagemAntes: number
    /** a marca do Sirvo (`data.sirvoMusica`) */
    rmId: string | null
    /** quando saiu (ou acordou): o prazo da linha "removido" conta daqui */
    em: number
    /** estava no ar (nesta posição) quando saiu */
    noAr: boolean
    dormindo: boolean
    /** já vimos o projeto SEM o item (antes disso um "voltou" não vale: o rastro nasce antes da escrita) */
    armado: boolean
}

export const MAX_RASTROS = 20
/** so passa daqui se todos ainda tiverem a linha "removido" na tela (dentro do prazo) e o operador nao parou de tirar */
export const MAX_RASTROS_DURO = 60

export const tipoDe = (item: ProjectShowRef | null | undefined) => (item?.type || "show") as string

const marcaDoItem = (item: ProjectShowRef | null | undefined): string | null => {
    const m = item?.data?.sirvoMusica
    return typeof m === "string" && m ? m : null
}

/** um item sem as marcas de posição que o FreeShow escreve no objeto da lista */
export function semPosicao(item: ProjectShowRef): ProjectShowRef {
    const copia: any = JSON.parse(JSON.stringify(item))
    delete copia.index
    delete copia.played
    return copia
}

// ---------------------------------------------------------------- nascer

/**
 * Um rastro por item tirado. `itens` é a lista de ANTES; `indexes` o que saiu na ação.
 * O vizinho (`depoisDe`) é o item vivo mais perto antes, pulando os que saíram junto.
 */
export function novosRastros(projetoId: string, itens: ProjectShowRef[], indexes: number[], extra: { agora: number; chaves: () => string; noAr?: (item: ProjectShowRef, indice: number) => boolean }): Tirado[] {
    const saem = new Set(indexes)
    const ordem = [...new Set(indexes)].filter((i) => itens[i]).sort((a, b) => a - b)
    const contaAntes = new Map<string, number>()
    for (const item of itens) {
        const k = `${tipoDe(item)}|${item?.id}`
        contaAntes.set(k, (contaAntes.get(k) || 0) + 1)
    }
    const jaSairam = new Map<string, number>()
    return ordem.map((i) => {
        const item = itens[i]
        const k = `${tipoDe(item)}|${item.id}`
        const antes = (contaAntes.get(k) || 1) - (jaSairam.get(k) || 0)
        jaSairam.set(k, (jaSairam.get(k) || 0) + 1)

        let depoisDe: ApoioDoRastro | null = null
        for (let j = i - 1; j >= 0; j--) {
            if (saem.has(j) || !itens[j]) continue
            const viz = itens[j]
            let ocorrencia = 0
            for (let m = 0; m <= j; m++) if (!saem.has(m) && itens[m] && itens[m].id === viz.id && tipoDe(itens[m]) === tipoDe(viz)) ocorrencia++
            depoisDe = { id: viz.id, type: tipoDe(viz), ocorrencia }
            break
        }

        return { chave: extra.chaves(), projetoId, item: semPosicao(item), depoisDe, indice: i, contagemAntes: antes, rmId: marcaDoItem(item), em: extra.agora, noAr: extra.noAr ? extra.noAr(item, i) : false, dormindo: false, armado: false }
    })
}

/** o que `registrarTirados` apaga antes de guardar o novo: dormindo do mesmo rmId ou id+type (o operador tirou DE NOVO) */
export function semDormindoRepetido(lista: Tirado[], novos: Tirado[]): Tirado[] {
    return lista.filter((r) => !(r.dormindo && novos.some((n) => (n.rmId && n.rmId === r.rmId) || (!n.rmId && !r.rmId && tipoDe(n.item) === tipoDe(r.item) && n.item.id === r.item.id))))
}

/**
 * o limite: sai primeiro o descartavel mais velho (dormindo, ou visivel cuja linha ja passou do prazo e so serve ao Ctrl+Z);
 * depois (so passando do limite duro) o mais velho de todos
 */
export function limitar(lista: Tirado[], agora: number, max = MAX_RASTROS): Tirado[] {
    const descartavel = (r: Tirado) => r.dormindo || r.em + PRAZO_TIRADO_MS <= agora
    let nova = lista
    while (nova.length > max) {
        const fora = nova.filter(descartavel).sort((a, b) => a.em - b.em)[0]
        if (fora) {
            nova = nova.filter((r) => r !== fora)
            continue
        }
        if (nova.length <= MAX_RASTROS_DURO) break
        const velho = [...nova].sort((a, b) => a.em - b.em)[0]
        nova = nova.filter((r) => r !== velho)
    }
    return nova
}

// ---------------------------------------------------------------- voltou?

const ocorrencias = (vivos: ProjectShowRef[], id: string, type: string) => vivos.filter((v) => v && v.id === id && tipoDe(v) === type).length

/** o item do rastro está de volta no projeto? Com marca: a marca; sem marca: id+type voltou a ter tantas ocorrências quanto antes */
export function voltou(r: Tirado, vivos: ProjectShowRef[], marcas: Set<string>): boolean {
    if (r.rmId) return marcas.has(r.rmId)
    return ocorrencias(vivos, r.item.id, tipoDe(r.item)) >= r.contagemAntes
}

export type ResultadoPoda = { lista: Tirado[]; mudou: boolean }

/**
 * A lista do projeto mudou: quem voltou dorme; quem dorme e saiu de novo acorda (só se foi Ctrl+Z/Ctrl+Shift+Z)
 * ou é descartado. Ao acordar, o prazo da linha recomeca (em = agora). Devolve a MESMA lista quando nada muda.
 */
export function podar(lista: Tirado[], vivos: ProjectShowRef[] | null, desfazendo: boolean, agora: number): ResultadoPoda {
    if (!vivos) return { lista: [], mudou: lista.length > 0 }
    const marcas = new Set<string>()
    for (const v of vivos) {
        const m = marcaDoItem(v)
        if (m) marcas.add(m)
    }
    let mudou = false
    const nova: Tirado[] = []
    for (const r of lista) {
        const v = voltou(r, vivos, marcas)
        if (!r.armado) {
            if (!v) {
                nova.push({ ...r, armado: true })
                mudou = true
            } else nova.push(r)
            continue
        }
        if (!r.dormindo && v) {
            nova.push({ ...r, dormindo: true })
            mudou = true
        } else if (r.dormindo && !v) {
            mudou = true
            if (desfazendo) nova.push({ ...r, dormindo: false, em: agora })
            // senão: descarta
        } else nova.push(r)
    }
    return { lista: mudou ? nova : lista, mudou }
}

// ---------------------------------------------------------------- onde fica

/** posição (0..length) onde o item entra na lista viva: logo depois do vizinho; sem o vizinho, pelo índice de antes */
export function posicaoDoRastro(vivos: ProjectShowRef[], r: Pick<Tirado, "depoisDe" | "indice">): number {
    if (!r.depoisDe) return 0
    let n = 0
    for (let i = 0; i < vivos.length; i++) {
        const v = vivos[i]
        if (v && v.id === r.depoisDe.id && tipoDe(v) === r.depoisDe.type && ++n === r.depoisDe.ocorrencia) return i + 1
    }
    return Math.max(0, Math.min(r.indice, vivos.length))
}

export type Marcador = { chave: string; pos: number; indice: number }

/** a ordem dos marcadores na lista: pela posição, depois pelo índice de antes, depois por quem saiu primeiro */
export function ordenarMarcadores(m: (Marcador & { em?: number })[]): Marcador[] {
    return [...m].sort((a, b) => a.pos - b.pos || a.indice - b.indice || (a.em || 0) - (b.em || 0))
}

// ---------------------------------------------------------------- onde entra um item novo no bloco

/** fim da família do bloco (antes do próximo cabeçalho/lápide/rodapé); bloco ausente → antes do rodapé, ou no fim */
export function posicaoNoBloco(vivos: ProjectShowRef[], blocoId: string | null): number {
    if (blocoId) {
        const h = vivos.findIndex((v) => v && v.type === "section" && v.id === idDoCabecalho(blocoId))
        if (h >= 0) {
            for (let i = h + 1; i < vivos.length; i++) if (papelDoItem(vivos[i])) return i
            return vivos.length
        }
    }
    const f = vivos.findIndex((v) => v && v.type === "section" && v.id === ID_RODAPE)
    return f >= 0 ? f : vivos.length
}

// Onda 3, C2: a marca do Ctrl+Z mora em aliancaDesfazendoLogica.ts (o history.ts do fecho importa de la)
export { desfazendoAgora, durante } from "./aliancaDesfazendoLogica"
