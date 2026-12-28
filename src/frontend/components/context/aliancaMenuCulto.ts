// ----- AliançaShow · leva E (E4, culto de 6/dez): o botão direito num item do roteiro de um culto ANTERIOR -----
// "Mostrar na biblioteca" (música ou mídia) e "Adicionar no culto atual". Sem efeito de topo: quem registra os itens é `aliancaMenusBiblioteca.ts`
// (criarItensDoCulto, o mesmo Object.assign dos outros) e quem chama as ações é a cadeia `acaoDoMenuAlianca` (aliancaMenusItens.ts). Os layouts
// (`project_*_outro`, `project_*_biblioteca`, `project_leitura_*`) moram em aliancaMenusBibliotecaLayouts.ts; o roteiro (AliancaRoteiro) escolhe
// o layout pela classe do botão (sufixoDoMenu). Os getters abaixo só guardam o caso de o mundo mudar entre desenhar a linha e abrir o menu.
import { get } from "svelte/store"
import { activeProject, projects } from "../../stores"
import { falhaAlta } from "../../utils/aliancaFalha"
import { adicionarNoCultoAtual, cultoAtualDe, mostrarNaBiblioteca } from "../../utils/aliancaCultoAtual"
import { tipoNaBiblioteca } from "../../utils/aliancaCultoAtualLogica"
import type { ContextMenuItem } from "./contextMenus"
import { itemDeApagar } from "./aliancaMenuApagar"
import { criarItensDaMidia } from "./aliancaMenuMidia"
import { criarItensDoRoteiro } from "./aliancaMenuRoteiro"

export const ITEM_BIBLIOTECA = "alianca_culto_biblioteca"
export const ITEM_ADICIONAR = "alianca_culto_adicionar"

const marca = (el: Element | null, nome: string) => (el as any)?.closest?.(`[${nome}]`)?.getAttribute?.(nome) ?? null

/** o item do roteiro sob o último botão direito: { indice, id, tipo } */
function itemDoAlvo(alvo: Element | null): { indice: number; id: string; tipo: string } | null {
    const bruto = marca(alvo, "data-indice")
    const id = marca(alvo, "data-id")
    const indice = bruto === null || bruto === "" ? NaN : Number(bruto)
    if (!id || !Number.isInteger(indice)) return null
    const aberto = get(activeProject)
    const item: any = aberto ? (get(projects) as any)[aberto]?.shows?.[indice] : null
    return { indice, id, tipo: item?.id === id ? item.type || "show" : "" }
}

/**
 * Os itens do culto anterior. Leva J: espalha também os itens dos blocos do roteiro (aliancaMenuRoteiro.criarItensDoRoteiro), para eles entrarem
 * pelo MESMO Object.assign do `aliancaMenusBiblioteca.ts` sem mexer nele (TOPO travado). O efeito de topo não muda de natureza.
 */
export function criarItensDoCulto(alvo: () => Element | null): { [id: string]: ContextMenuItem } {
    return {
        ...criarItensDoRoteiro(alvo),
        ...criarItensDaMidia(),
        ...itemDeApagar(),
        [ITEM_BIBLIOTECA]: {
            label: "Mostrar na biblioteca",
            icon: "search",
            translate: false,
            get style() {
                return tipoNaBiblioteca(itemDoAlvo(alvo())?.tipo) ? "" : "display: none;"
            }
        },
        [ITEM_ADICIONAR]: {
            label: "Adicionar no culto atual",
            icon: "add",
            iconColor: "#93f190",
            translate: false,
            get style() {
                const atual = cultoAtualDe()
                return atual && atual !== get(activeProject) ? "" : "display: none;"
            }
        }
    }
}

type Chamada = { id: string; contextElem: HTMLElement | null }

/** true = o clique era de um item daqui e foi tratado */
export function acaoDoCulto(chamada: Chamada): boolean {
    if (chamada.id !== ITEM_BIBLIOTECA && chamada.id !== ITEM_ADICIONAR) return false
    try {
        const r = itemDoAlvo(chamada.contextElem)
        if (!r) {
            falhaAlta("menu-culto", "o botao do item do roteiro nao traz data-indice/data-id")
            return true
        }
        if (chamada.id === ITEM_BIBLIOTECA) mostrarNaBiblioteca(r.indice, r.id)
        else void adicionarNoCultoAtual(r.indice, r.id).catch((erro) => falhaAlta("menu-culto", erro))
    } catch (erro) {
        falhaAlta("menu-culto", erro)
    }
    return true
}
