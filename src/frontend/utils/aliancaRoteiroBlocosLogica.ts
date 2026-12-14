// Leva J (André 14/dez, culto de 13/dez): a conta dos BLOCOS do roteiro, sem store nem DOM.
//   - o que é bloco (para o ⚠ "fora do roteiro", para o "Novo bloco", para o seletor e o submenu de "Adicionar ao roteiro");
//   - onde nasce o "Novo bloco" (botão direito em qualquer ponto do roteiro e a linha "＋ Novo bloco").
// Palavras:
//   seção  = item `section` que não é linha de aviso de música do Sirvo (o aviso é gravado como section, mas é uma linha do bloco);
//   bloco  = seção que não é o rodapé "Fora do roteiro" nem lápide "(removido no Sirvo)".
import type { ProjectShowRef } from "../../types/Projects"
import { ehAvisoDeMusica } from "./aliancaRoteiroAvisos"
import { papelDoItem, PREFIXO_SIRVO } from "./aliancaSirvoProjeto"

type Item = ProjectShowRef | null | undefined

/** abre um trecho da lista (bloco, lápide ou rodapé); a linha de aviso de música não abre */
export const ehSecao = (item: Item): boolean => !!item && item.type === "section" && !ehAvisoDeMusica(item)

/** um bloco de verdade: onde um item pode morar */
export function ehBloco(item: Item): boolean {
    if (!ehSecao(item)) return false
    const papel = papelDoItem(item as ProjectShowRef)
    return papel !== "rodape" && papel !== "lapide"
}

/** a posição do rodapé "Fora do roteiro" (-1 = não há) */
export const indiceDoRodape = (lista: Item[]): number => lista.findIndex((i) => ehSecao(i) && papelDoItem(i as ProjectShowRef) === "rodape")

/** onde acaba a seção que começa em `inicio`: a posição da próxima seção (ou o fim da lista) */
export function fimDaSecao(lista: Item[], inicio: number): number {
    for (let i = inicio + 1; i < lista.length; i++) if (ehSecao(lista[i])) return i
    return lista.length
}

/** a seção que contém a posição `indice` (a própria, se for seção); -1 = item solto antes da primeira */
export function secaoDe(lista: Item[], indice: number): number {
    for (let i = Math.min(indice, lista.length - 1); i >= 0; i--) if (ehSecao(lista[i])) return i
    return -1
}

export type Fora = "solto" | "lapide" | "depois"

/**
 * Os itens que estão no culto mas FORA do roteiro (o ⚠ discreto da lista):
 *   "solto"  antes do primeiro bloco (só se o culto tem algum bloco: culto sem blocos não acusa nada);
 *   "lapide" debaixo de uma lápide (o bloco saiu do Sirvo), até a próxima seção. Vale também depois do rodapé (o texto é o mais útil);
 *   "depois" abaixo do rodapé "Fora do roteiro".
 * Seções e linhas de aviso não levam ⚠. Uma seção do operador dentro da família de uma lápide corta o ⚠ dos itens dela (aceito).
 */
export function foraDoRoteiro(lista: Item[]): Map<number, Fora> {
    const fora = new Map<number, Fora>()
    const temBloco = lista.some(ehBloco)
    let estado: Fora | null = temBloco ? "solto" : null
    let depoisDoRodape = false
    lista.forEach((item, i) => {
        if (ehSecao(item)) {
            const papel = papelDoItem(item as ProjectShowRef)
            if (papel === "rodape") {
                depoisDoRodape = true
                estado = "depois"
            } else if (papel === "lapide") estado = "lapide"
            else estado = depoisDoRodape ? "depois" : null
            return
        }
        if (!item || ehAvisoDeMusica(item)) return
        if (estado) fora.set(i, estado)
    })
    return fora
}

/**
 * Onde nasce o "Novo bloco":
 *   - sem posição (espaço vazio do roteiro, a linha "＋ Novo bloco") ou no rodapé ou abaixo dele: logo antes de "Fora do roteiro" (ou no fim);
 *   - num item solto do começo (antes da primeira seção): antes da primeira seção;
 *   - num cabeçalho ou item de bloco (ou lápide): logo depois do fim daquela seção.
 */
export function posicaoDoNovoBloco(lista: Item[], indice?: number | null): number {
    const rodape = indiceDoRodape(lista)
    const noFim = rodape >= 0 ? rodape : lista.length
    if (indice === undefined || indice === null || !Number.isInteger(indice) || indice < 0 || indice >= lista.length) return noFim
    if (rodape >= 0 && indice >= rodape) return rodape
    const s = secaoDe(lista, indice)
    if (s < 0) {
        const primeira = lista.findIndex(ehSecao)
        return primeira >= 0 ? primeira : noFim
    }
    return fimDaSecao(lista, s)
}

/** a ordem dos blocos do Sirvo como está NO PROJETO (os cabeçalhos; lápide e rodapé não contam): o id do bloco no Sirvo */
export const ordemDoSirvoNoProjeto = (lista: Item[]): string[] => lista.filter((i) => papelDoItem(i as ProjectShowRef) === "cabecalho").map((i) => i!.id.slice(PREFIXO_SIRVO.length))
