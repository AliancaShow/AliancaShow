// ----- AliançaShow · leva J (roteiro, André 14/dez): o botão direito dos BLOCOS do roteiro -----
// "Novo bloco" em qualquer ponto do roteiro (cabeçalho, item, rodapé, espaço vazio) e a linha "＋ Novo bloco" da lista.
// Sem efeito de topo e sem tocar no `aliancaMenusBiblioteca.ts` (TOPO travado): os itens novos entram pela fábrica `criarItensDoCulto`
// (aliancaMenuCulto.ts, que o TOPO já espalha no Object.assign) e o clique é tratado na cadeia `acaoDoMenuAlianca` (aliancaMenusItens.ts),
// ANTES de `acaoDaBiblioteca`. A conta mora em utils/aliancaRoteiroBlocosLogica.ts.
import { get } from "svelte/store"
import { activeProject, editingProjectTemplate, effects, overlays, playerVideos, projects } from "../../stores"
import { newToast } from "../../utils/common"
import { falhaAlta } from "../../utils/aliancaFalha"
import { itemContinuaLa, motivoDaTrava } from "../../utils/aliancaMenusBibliotecaLogica"
import { posicaoDoNovoBloco } from "../../utils/aliancaRoteiroBlocosLogica"
import { history } from "../helpers/history"
import { moverBlocoNoSirvo } from "../../utils/aliancaSirvoConduzir"
import { colarPeloMenu, copiarBloco, copiarItens, temBlocoCopiado, temItensCopiados } from "../../utils/aliancaColarRoteiro"
import { destinoDaOpcao, opcoesDoCulto } from "../../utils/aliancaEscolherBloco"
import { motivoSemCulto } from "../../utils/aliancaGaveta"
import { bibliaNoBloco } from "../../utils/aliancaBibliaNoCulto"
import { porNoBloco, type RefDoRoteiro } from "../../utils/aliancaPortaRoteiro"
import type { OpcaoBloco } from "../../utils/aliancaRoteiroBlocosLogica"
import { getExtension, getMediaType } from "../helpers/media"
import { papelDoItem, PREFIXO_SIRVO } from "../../utils/aliancaSirvoProjeto"
import type { ContextMenuItem } from "./contextMenus"

export const ITEM_NOVO_BLOCO = "alianca_novo_bloco"
/** leva J, fatia 3: mover o bloco do Sirvo (pede ao Sirvo; a ordem nova chega pelo roteiro) */
export const ITEM_SIRVO_SUBIR = "alianca_sirvo_subir"
export const ITEM_SIRVO_DESCER = "alianca_sirvo_descer"
/** leva J, fatia 4: copiar e colar blocos e itens (aliancaColarRoteiro.ts) */
export const ITEM_COPIAR_BLOCO = "alianca_copiar_bloco"
export const ITEM_COPIAR = "alianca_copiar"
export const ITEM_COLAR_BLOCO = "alianca_colar_bloco"
export const ITEM_COLAR_AQUI = "alianca_colar_aqui"
export const ITEM_COLAR_FIM = "alianca_colar_fim"
const ESCONDE = "display: none;"
/** leva J, fatia 2: "Adicionar ao roteiro" vira submenu com os blocos do culto aberto (as vagas alianca_bloco_0..59) */
export const ITEM_ROTEIRO = "alianca_roteiro"
export const VAGAS_DE_BLOCO = 60
const PREFIXO_VAGA = "alianca_bloco_"
/** as linhas do submenu como estavam quando ele abriu (o clique numa vaga lê daqui; a porta confere se o bloco ainda existe) */
let opcoesDoSubmenu: OpcaoBloco[] = []

const marca = (el: Element | null, nome: string) => (el as any)?.closest?.(`[${nome}]`)?.getAttribute?.(nome) ?? null

/** os itens novos do botão direito do roteiro (registrados pelo TOPO através de `criarItensDoCulto`) */
export function criarItensDoRoteiro(_alvo: () => Element | null): {
    [id: string]: ContextMenuItem
} {
    const vagas: { [id: string]: ContextMenuItem } = {}
    for (let i = 0; i < VAGAS_DE_BLOCO; i++)
        vagas[PREFIXO_VAGA + i] = {
            translate: false,
            get label() {
                return opcoesDoSubmenu[i]?.rotulo || ""
            }
        }
    return {
        ...vagas,
        // substitui o "＋ Adicionar ao roteiro" do TOPO (o último Object.assign ganha): sem culto, item simples que diz o motivo
        [ITEM_ROTEIRO]: {
            label: "Adicionar ao roteiro",
            icon: "add",
            iconColor: "#93f190",
            translate: false,
            get items() {
                if (motivoSemCulto()) return undefined as any
                opcoesDoSubmenu = opcoesDoCulto(get(activeProject)).slice(0, VAGAS_DE_BLOCO)
                return opcoesDoSubmenu.map((_o, i) => PREFIXO_VAGA + i)
            }
        },
        [ITEM_SIRVO_SUBIR]: {
            label: "Subir no roteiro",
            icon: "up",
            iconColor: "#93f190",
            translate: false
        },
        [ITEM_SIRVO_DESCER]: {
            label: "Descer no roteiro",
            icon: "down",
            iconColor: "#93f190",
            translate: false
        },
        [ITEM_COPIAR_BLOCO]: {
            label: "Copiar bloco",
            icon: "copy",
            iconColor: "#97c7ff",
            translate: false
        },
        [ITEM_COPIAR]: {
            label: "Copiar",
            icon: "copy",
            iconColor: "#97c7ff",
            translate: false
        },
        // os de colar só aparecem quando o que está copiado serve: bloco → "depois deste bloco" / "no fim"; itens → "aqui"
        [ITEM_COLAR_BLOCO]: {
            label: "Colar depois deste bloco",
            icon: "paste",
            iconColor: "#97c7ff",
            translate: false,
            get style() {
                return temBlocoCopiado() ? "" : ESCONDE
            }
        },
        [ITEM_COLAR_FIM]: {
            label: "Colar bloco no fim do roteiro",
            icon: "paste",
            iconColor: "#97c7ff",
            translate: false,
            get style() {
                return temBlocoCopiado() ? "" : ESCONDE
            }
        },
        [ITEM_COLAR_AQUI]: {
            label: "Colar aqui",
            icon: "paste",
            iconColor: "#97c7ff",
            translate: false,
            get style() {
                return temItensCopiados() ? "" : ESCONDE
            }
        }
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
    history({
        id: "UPDATE",
        newData: { key: "shows", index: pos },
        oldData: { id: projetoId },
        location: { page: "show", id: "section" }
    })
}

/** "Subir/Descer no roteiro" no cabeçalho do Sirvo: confere que o menu ainda aponta para o mesmo cabeçalho e pede ao Sirvo */
function moverNoSirvo(contextElem: Element | null, sentido: "subir" | "descer") {
    const projetoId = get(activeProject)
    const lista: any[] = (projetoId && get(projects)[projetoId]?.shows) || []
    const { indice, mudou } = lugarDoMenu(contextElem, lista)
    if (mudou) return void newToast("O roteiro mudou. Abra o menu de novo.")
    const item = indice === null ? null : lista[indice]
    if (!item || papelDoItem(item) !== "cabecalho") return void falhaAlta("menu-roteiro", "Subir/Descer no roteiro fora de um cabecalho do Sirvo")
    moverBlocoNoSirvo(item.id.slice(PREFIXO_SIRVO.length), sentido).catch((erro) => falhaAlta("sirvo-mover", erro))
}

type Sel = { id?: string | null; data: any[] } | null
type Chamada = { id: string; contextElem: HTMLElement | null; sel?: Sel }

const classeDoMenu = (el: Element | null): string => [...(el?.classList || [])].find((c) => c.startsWith("#")) || ""

/** o item da biblioteca do botão direito, como refs do roteiro (a mesma leitura do antigo "＋ Adicionar ao roteiro" do TOPO) */
function refsDaBiblioteca(classe: string, contextElem: Element | null, sel: Sel): RefDoRoteiro[] | null {
    if (classe === "#show_drawer") {
        const id = marca(contextElem, "data-show")
        if (!id) {
            falhaAlta("menu-roteiro", "a linha de show nao tem data-show")
            return null
        }
        return [
            {
                id,
                type: "show",
                name: (contextElem as any)?.closest?.("[data-menu-titulo]")?.getAttribute?.("data-menu-titulo") || ""
            }
        ]
    }
    const dados = (sel?.data || []).filter((d) => d !== null && d !== undefined)
    if (!dados.length) {
        newToast("A seleção mudou. Abra o menu de novo.")
        return null
    }
    const refs: RefDoRoteiro[] = []
    for (const d of dados) {
        if (classe === "#media_card")
            refs.push({
                id: d.path || "",
                name: d.name,
                type: getMediaType(getExtension(d.path || ""))
            })
        else if (classe.startsWith("#audio_button")) refs.push({ id: d.path || "", name: d.name, type: "audio" })
        else if (classe.startsWith("#overlay_card"))
            refs.push({
                id: d,
                name: (get(overlays) as any)[d]?.name || "",
                type: "overlay"
            })
        // revisão B6: os mesmos dados do soltar (dropActions.project)
        else if (classe.startsWith("#effect_card"))
            refs.push({
                id: d,
                name: (get(effects) as any)[d]?.name || "",
                type: "effect"
            })
        else if (classe === "#camera_card")
            refs.push({
                id: d.id,
                name: d.name,
                type: "camera",
                data: { groupId: d.cameraGroup }
            })
        else if (classe === "#player_button") {
            const v: any = (get(playerVideos) as any)[d] || {}
            refs.push({
                id: d,
                name: v.name || "",
                type: "player",
                data: { type: v.type, id: v.id, name: v.name }
            })
        } else {
            falhaAlta("menu-roteiro", `${classe}: sem destino para Adicionar ao roteiro`)
            return null
        }
    }
    return refs
}

/** uma vaga do submenu "Adicionar ao roteiro → bloco" */
function adicionarNoBloco(i: number, chamada: Chamada) {
    const o = opcoesDoSubmenu[i]
    if (!o) return void newToast("O roteiro mudou. Abra o menu de novo.")
    const destino = destinoDaOpcao(o)
    if (bibliaNoBloco(chamada.contextElem, destino)) return
    const refs = refsDaBiblioteca(classeDoMenu(chamada.contextElem), chamada.contextElem, chamada.sel || null)
    if (refs) porNoBloco(refs, destino)
}
const DESTE_MENU = [ITEM_NOVO_BLOCO, ITEM_SIRVO_SUBIR, ITEM_SIRVO_DESCER, ITEM_COPIAR_BLOCO, ITEM_COPIAR, ITEM_COLAR_BLOCO, ITEM_COLAR_AQUI, ITEM_COLAR_FIM]

/** true = o clique era de um item daqui e foi tratado */
export function acaoDoRoteiro(chamada: Chamada): boolean {
    const vaga = chamada.id.startsWith(PREFIXO_VAGA) ? Number(chamada.id.slice(PREFIXO_VAGA.length)) : NaN
    if (chamada.id === ITEM_ROTEIRO && !chamada.contextElem?.closest?.('[class*="#scripture"]')) {
        // só chega aqui sem submenu (sem culto): diz o motivo
        newToast(`Não entrou no roteiro: ${motivoSemCulto() || "abra o menu de novo"}`)
        return true
    }
    if (!DESTE_MENU.includes(chamada.id) && !Number.isInteger(vaga)) return false
    try {
        if (Number.isInteger(vaga)) adicionarNoBloco(vaga, chamada)
        else if (chamada.id === ITEM_COPIAR_BLOCO) copiarBloco(chamada.contextElem)
        else if (chamada.id === ITEM_COPIAR) copiarItens(chamada.contextElem)
        else if (chamada.id === ITEM_COLAR_BLOCO) colarPeloMenu(chamada.contextElem, "bloco")
        else if (chamada.id === ITEM_COLAR_AQUI) colarPeloMenu(chamada.contextElem, "aqui")
        else if (chamada.id === ITEM_COLAR_FIM) colarPeloMenu(chamada.contextElem, "fim")
        else if (chamada.id === ITEM_SIRVO_SUBIR) moverNoSirvo(chamada.contextElem, "subir")
        else if (chamada.id === ITEM_SIRVO_DESCER) moverNoSirvo(chamada.contextElem, "descer")
        else novoBloco(chamada.contextElem)
    } catch (erro) {
        falhaAlta("menu-roteiro", erro)
    }
    return true
}
