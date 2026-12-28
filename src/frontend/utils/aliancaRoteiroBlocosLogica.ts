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

// ----- leva 45 (André 27/dez): o bloco criado à mão anda INTEIRO (o cabeçalho e o que está nele) -----

/** pode ser arrastado aqui no Show: bloco do operador ou lápide. O do Sirvo pede ao Sirvo; o rodapé não anda */
export function andaNoShow(item: Item): boolean {
    if (!ehSecao(item)) return false
    const papel = papelDoItem(item as ProjectShowRef)
    return !papel || papel === "lapide"
}

/**
 * Onde o bloco `de` entra, com o ponteiro sobre a posição `sobre` da lista (`null` = no fim). Devolve a posição de entrada na lista de AGORA, ou
 * null quando ele já está ali. Sobre um cabeçalho: subindo, antes dele; descendo, pela metade. Sobre um item: depois do bloco do item, nunca
 * dentro. Nunca passa do rodapé "Fora do roteiro".
 */
export function destinoDoBloco(lista: Item[], de: number, sobre: number | null, metadeDeBaixo = false): number | null {
    if (!andaNoShow(lista[de])) return null
    const rodape = indiceDoRodape(lista)
    const limite = rodape >= 0 ? rodape : lista.length
    let pos = limite
    if (sobre !== null && sobre < limite) {
        const s = secaoDe(lista, sobre)
        if (s < 0) pos = lista.findIndex(ehSecao)
        else if (s === sobre && (s < de || !metadeDeBaixo)) pos = s
        else pos = fimDaSecao(lista, s)
    }
    return pos >= de && pos <= fimDaSecao(lista, de) ? null : pos
}

/** a lista com o bloco `de` inteiro posto na posição `pos` (de `destinoDoBloco`) */
export function porBlocoEm<T extends Item>(lista: T[], de: number, pos: number): T[] {
    const fim = fimDaSecao(lista, de)
    const bloco = lista.slice(de, fim)
    if (pos >= fim) return [...lista.slice(0, de), ...lista.slice(fim, pos), ...bloco, ...lista.slice(pos)]
    return [...lista.slice(0, pos), ...bloco, ...lista.slice(pos, de), ...lista.slice(fim)]
}

/** a ordem dos blocos do Sirvo como está NO PROJETO (os cabeçalhos; lápide e rodapé não contam): o id do bloco no Sirvo */
export const ordemDoSirvoNoProjeto = (lista: Item[]): string[] => lista.filter((i) => papelDoItem(i as ProjectShowRef) === "cabecalho").map((i) => i!.id.slice(PREFIXO_SIRVO.length))

// ----- leva J, fatia 2: o seletor "Adicionar em qual bloco?" e o submenu "Adicionar ao roteiro → bloco" -----

/** uma linha do seletor/submenu. `cabecalhoId` null = "No roteiro (este culto não tem blocos)" */
export type OpcaoBloco = {
    cabecalhoId: string | null
    indice: number
    nome: string
    rotulo: string
    noAr: boolean
    soNoShow: boolean
}

export const SEM_BLOCOS = "No roteiro (este culto não tem blocos)"

/**
 * Os destinos possíveis: os blocos de verdade (sem rodapé, sem lápide, sem aviso), na ordem do roteiro. O rótulo diz "· no ar" e "· só no Show";
 * nome repetido ganha a hora do bloco (ou a posição). Culto sem nenhum bloco: uma linha só, que põe antes do rodapé (ou no fim).
 */
export function blocosDoMenu(lista: Item[], opcoes: { blocoNoAr?: string | null; ligado?: boolean } = {}): OpcaoBloco[] {
    const base: OpcaoBloco[] = []
    lista.forEach((item, i) => {
        if (!ehBloco(item)) return
        const papel = papelDoItem(item as ProjectShowRef)
        const nome = String(item!.name || "").trim() || "(sem nome)"
        const noAr = papel === "cabecalho" && !!opcoes.blocoNoAr && item!.id.slice(PREFIXO_SIRVO.length) === opcoes.blocoNoAr
        base.push({
            cabecalhoId: item!.id,
            indice: i,
            nome,
            rotulo: nome,
            noAr,
            soNoShow: !!opcoes.ligado && !papel
        })
    })
    if (!base.length)
        return [
            {
                cabecalhoId: null,
                indice: -1,
                nome: SEM_BLOCOS,
                rotulo: SEM_BLOCOS,
                noAr: false,
                soNoShow: false
            }
        ]
    const chave = (n: string) => n.toLocaleLowerCase("pt-BR")
    const vezes = new Map<string, number>()
    for (const o of base) vezes.set(chave(o.nome), (vezes.get(chave(o.nome)) || 0) + 1)
    const visto = new Map<string, number>()
    return base.map((o) => {
        let rotulo = o.nome
        if (o.noAr) rotulo += " · no ar"
        if (o.soNoShow) rotulo += " · só no Show"
        if ((vezes.get(chave(o.nome)) || 0) > 1) {
            const n = (visto.get(chave(o.nome)) || 0) + 1
            visto.set(chave(o.nome), n)
            const hora = (lista[o.indice] as any)?.data?.time
            rotulo += ` · ${hora ? String(hora) : `${n}º`}`
        }
        return { ...o, rotulo }
    })
}

/**
 * A linha que já vem marcada: com UMA opção, ela; com `nome` (E4), o bloco de mesmo nome quando há EXATAMENTE um; senão o bloco no ar; senão
 * nenhuma (Enter sem escolha não põe nada: nunca adivinhar o Louvor).
 * Leva K (B2.3): `semPreSelecao` = nada marcado, nem com um bloco só (o show novo: o seletor sempre pede uma seta antes do Enter).
 */
export function preSelecao(opcoes: OpcaoBloco[], nome?: string | null, semPreSelecao = false): number | null {
    if (semPreSelecao) return null
    if (opcoes.length === 1) return 0
    if (nome) {
        const alvo = nome.trim().toLocaleLowerCase("pt-BR")
        const iguais = opcoes.map((o, i) => (o.nome.toLocaleLowerCase("pt-BR") === alvo ? i : -1)).filter((i) => i >= 0)
        if (iguais.length === 1) return iguais[0]
    }
    const noAr = opcoes.findIndex((o) => o.noAr)
    return noAr >= 0 ? noAr : null
}

/** a tecla na lista do seletor (estado, não foco): o índice novo, ou null quando a tecla não anda */
export function andarNaLista(atual: number | null, tecla: string, total: number): number | null {
    if (!total) return null
    if (tecla === "Home") return 0
    if (tecla === "End") return total - 1
    if (tecla === "ArrowDown") return atual === null ? 0 : Math.min(total - 1, atual + 1)
    if (tecla === "ArrowUp") return atual === null ? total - 1 : Math.max(0, atual - 1)
    return null
}

/**
 * Revisão M2: com o seletor aberto, TODA tecla é engolida (Espaço e setas não andam o telão; Delete/Backspace não tiram itens; Ctrl+Z não
 * desfaz por baixo), menos a emergência da cabine: F1–F6 e "." passam. A lista é das que passam, não das engolidas.
 */
export const TECLAS_QUE_PASSAM = ["F1", "F2", "F3", "F4", "F5", "F6", "."]
export const passaPeloSeletor = (tecla: string): boolean => TECLAS_QUE_PASSAM.includes(tecla)
