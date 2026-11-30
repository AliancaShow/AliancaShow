import type { ProjectShowRef } from "../../types/Projects"
import { ordenarMarcadores, posicaoDoRastro, PRAZO_TIRADO_MS, tipoDe, type Tirado } from "./aliancaTiradosLogica"

// ----- AliançaShow · tirar do roteiro de verdade (André 30/nov) -----
//
// O item tirado ja sai de `projects` na hora (deleteActions.show escreve a lista sem ele). O rastro (aliancaTirados) guarda o que
// saiu, para o Desfazer e para o par Ctrl+Z/Ctrl+Shift+Z. Aqui mora o que a lista do roteiro mostra dele: a linha "removido · N s"
// com Desfazer, so por PRAZO_TIRADO_MS a partir de `em` (a hora em que saiu). Acabou o prazo, a linha some e o item esta fora de vez.
//
// So a conta, sem store e sem relogio: quem chama passa `agora`. Nao ha linha que venha do Sirvo: a musica que o operador tirou
// numa sessao anterior nao volta para a lista ao reabrir o app (a dispensa continua impedindo a passada do Sirvo de repo-la).

// o prazo mora em aliancaTiradosLogica (o limite dos rastros tambem o usa); reexportado aqui para a lista
export { PRAZO_TIRADO_MS }

/** ms que faltam para sumir a linha de um rastro que saiu em `em` (entre 0 e PRAZO_TIRADO_MS: relogio que volta nao passa do prazo) */
export function restante(em: number, agora: number): number {
    return Math.max(0, Math.min(PRAZO_TIRADO_MS, em + PRAZO_TIRADO_MS - agora))
}

/** o numero que a linha mostra: segundos inteiros, arredondados para cima (5, 4, 3, 2, 1) */
export const segundosRestantes = (ms: number) => Math.ceil(ms / 1000)

export type LinhaTirada = {
    chave: string
    /** posicao (0..length) na lista viva: a linha entra logo depois do item de indice pos-1 */
    pos: number
    itemId: string
    nome: string
    /** o item estava no ar quando saiu (a lista ainda confere se continua no telao) */
    noAr: boolean
    /** sem Desfazer. Defesa: num projeto so leitura nao se tira nada; so vale se a permissao mudar durante o prazo */
    semBotao: boolean
    /** ms que faltam (1..PRAZO_TIRADO_MS) */
    resta: number
}

type ShowsMin = { [id: string]: { name?: string } | undefined } | null | undefined

/** o nome que a linha mostra: show pelo nome da biblioteca; midia pelo nome do arquivo sem extensao */
export function nomeDoItem(item: ProjectShowRef, todosShows: ShowsMin): string {
    if (tipoDe(item) === "show") return todosShows?.[item.id]?.name || item.name || item.id
    if (item.name) return item.name
    const arq =
        String(item.id || "")
            .split(/[\\/]/)
            .pop() || ""
    return arq.replace(/\.[^.]+$/, "") || "item"
}

type ProjetoMin = { shows?: ProjectShowRef[] } | null | undefined

/**
 * As linhas "removido" do projeto, na ordem em que entram na lista viva. Fica fora o rastro dormindo (o item voltou)
 * e o que ja passou do prazo (esse continua na memoria so para o Ctrl+Z/Ctrl+Shift+Z).
 */
export function linhasTiradas(projetoId: string | null, projeto: ProjetoMin, todos: { [projetoId: string]: Tirado[] }, todosShows: ShowsMin, somenteLeitura: boolean, agora: number): LinhaTirada[] {
    if (!projetoId || !projeto) return []
    const vivos = projeto.shows || []
    const lista: (LinhaTirada & { indice: number; em: number })[] = []
    for (const r of todos[projetoId] || []) {
        if (r.dormindo) continue
        const resta = restante(r.em, agora)
        if (resta <= 0) continue
        lista.push({ chave: r.chave, pos: posicaoDoRastro(vivos, r), itemId: r.item.id, nome: nomeDoItem(r.item, todosShows), noAr: r.noAr, semBotao: somenteLeitura, resta, indice: r.indice, em: r.em })
    }
    const ordem = new Map(ordenarMarcadores(lista).map((m, i) => [m.chave, i]))
    return lista.sort((a, b) => ordem.get(a.chave)! - ordem.get(b.chave)!).map(({ indice: _i, em: _e, ...l }) => l)
}

/** as linhas agrupadas pela posicao (a lista desenha as de `pos` p logo depois do item de indice p-1) */
export function linhasPorPosicao(linhas: LinhaTirada[]): Map<number, LinhaTirada[]> {
    const m = new Map<number, LinhaTirada[]>()
    for (const l of linhas) m.set(l.pos, [...(m.get(l.pos) || []), l])
    return m
}
