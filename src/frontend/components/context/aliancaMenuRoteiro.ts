// ----- AliançaShow · leva J (roteiro, André 14/dez): o botão direito dos BLOCOS do roteiro -----
// "Novo bloco" em qualquer ponto do roteiro (cabeçalho, item, rodapé, espaço vazio) e a linha "＋ Novo bloco" da lista.
// Sem efeito de topo e sem tocar no `aliancaMenusBiblioteca.ts` (TOPO travado): os itens novos entram pela fábrica `criarItensDoCulto`
// (aliancaMenuCulto.ts, que o TOPO já espalha no Object.assign) e o clique é tratado na cadeia `acaoDoMenuAlianca` (aliancaMenusItens.ts),
// ANTES de `acaoDaBiblioteca`. A conta mora em utils/aliancaRoteiroBlocosLogica.ts.
import { get } from "svelte/store"
import { activeProject, editingProjectTemplate, projects } from "../../stores"
import { newToast } from "../../utils/common"
import { falhaAlta } from "../../utils/aliancaFalha"
import { itemContinuaLa, motivoDaTrava } from "../../utils/aliancaMenusBibliotecaLogica"
import { posicaoDoNovoBloco } from "../../utils/aliancaRoteiroBlocosLogica"
import { history } from "../helpers/history"
import { moverBlocoNoSirvo } from "../../utils/aliancaSirvoConduzir"
import { papelDoItem, PREFIXO_SIRVO } from "../../utils/aliancaSirvoProjeto"
import type { ContextMenuItem } from "./contextMenus"

export const ITEM_NOVO_BLOCO = "alianca_novo_bloco"
/** leva J, fatia 3: mover o bloco do Sirvo (pede ao Sirvo; a ordem nova chega pelo roteiro) */
export const ITEM_SIRVO_SUBIR = "alianca_sirvo_subir"
export const ITEM_SIRVO_DESCER = "alianca_sirvo_descer"

const marca = (el: Element | null, nome: string) => (el as any)?.closest?.(`[${nome}]`)?.getAttribute?.(nome) ?? null

/** os itens novos do botão direito do roteiro (registrados pelo TOPO através de `criarItensDoCulto`) */
export function criarItensDoRoteiro(_alvo: () => Element | null): { [id: string]: ContextMenuItem } {
    return {
        [ITEM_SIRVO_SUBIR]: { label: "Subir no roteiro", icon: "up", iconColor: "#93f190", translate: false },
        [ITEM_SIRVO_DESCER]: { label: "Descer no roteiro", icon: "down", iconColor: "#93f190", translate: false }
    }
}

/**
 * O lugar do botão direito no roteiro: `indice` = a posição marcada no botão (cabeçalho, item, rodapé), conferida pelo `data-id`;
 * sem marca (espaço vazio) = null. `mudou` = a lista mudou com o menu aberto.
 */
function lugarDoMenu(contextElem: Element | null, lista: any[]): { indice: number | null; mudou: boolean } {
    const bruto = marca(contextElem, "data-indice")
    if (bruto === null || bruto === "") return { indice: null, mudou: false }
    const indice = Number(bruto)
    const id = marca(contextElem, "data-id")
    if (!itemContinuaLa(lista, indice, id)) return { indice: null, mudou: true }
    return { indice, mudou: false }
}

/** "Novo bloco": nasce onde `posicaoDoNovoBloco` diz e abre no centro com o cursor no título (a mesma entrada de histórico do FreeShow) */
export function novoBloco(contextElem: Element | null) {
    const projetoId = get(activeProject)
    const projeto = projetoId ? get(projects)[projetoId] : null
    if (!projetoId || !projeto) return void newToast("Não deu para criar o bloco: abra um culto primeiro")
    const lista: any[] = projeto.shows || []
    const { indice, mudou } = lugarDoMenu(contextElem, lista)
    if (mudou) return void newToast("O roteiro mudou. Abra o menu de novo.")
    const trava = motivoDaTrava(projeto, indice === null ? null : lista[indice], "novo", !!get(editingProjectTemplate))
    if (trava) return void newToast(`Não deu para criar o bloco: ${trava}`)
    const pos = posicaoDoNovoBloco(lista, indice)
    history({ id: "UPDATE", newData: { key: "shows", index: pos }, oldData: { id: projetoId }, location: { page: "show", id: "section" } })
}

/** "Subir/Descer no roteiro" no cabeçalho do Sirvo: confere que o menu ainda aponta para o mesmo cabeçalho e pede ao Sirvo */
function moverNoSirvo(contextElem: Element | null, sentido: "subir" | "descer") {
    const projetoId = get(activeProject)
    const lista: any[] = (projetoId && get(projects)[projetoId]?.shows) || []
    const { indice, mudou } = lugarDoMenu(contextElem, lista)
    if (mudou) return void newToast("O roteiro mudou. Abra o menu de novo.")
    const item = indice === null ? null : lista[indice]
    if (!item || papelDoItem(item) !== "cabecalho") return void falhaAlta("menu-roteiro", "Subir/Descer no roteiro fora de um cabecalho do Sirvo")
    moverBlocoNoSirvo(item.id.slice(PREFIXO_SIRVO.length), sentido)
}

type Chamada = { id: string; contextElem: HTMLElement | null }

/** true = o clique era de um item daqui e foi tratado */
export function acaoDoRoteiro(chamada: Chamada): boolean {
    if (chamada.id !== ITEM_NOVO_BLOCO && chamada.id !== ITEM_SIRVO_SUBIR && chamada.id !== ITEM_SIRVO_DESCER) return false
    try {
        if (chamada.id === ITEM_SIRVO_SUBIR) moverNoSirvo(chamada.contextElem, "subir")
        else if (chamada.id === ITEM_SIRVO_DESCER) moverNoSirvo(chamada.contextElem, "descer")
        else novoBloco(chamada.contextElem)
    } catch (erro) {
        falhaAlta("menu-roteiro", erro)
    }
    return true
}
