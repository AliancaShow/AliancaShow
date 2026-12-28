// ----- AliançaShow · leva 33: o botão direito da categoria de mídia -----
// O painel ⚙ (AliancaPastaCfg) saiu: nome, ao terminar, camada, ajuste na tela, áudio, tirar os ajustes próprios e apagar ficam no menu.
// Sem efeito de topo: quem registra os itens é `aliancaMenusBiblioteca.ts` (criarItensDaCategoria) e quem chama as ações é a cadeia
// `acaoDoMenuAlianca` (aliancaMenusItens.ts). Os ajustes daqui não mexem no sha do arquivo travado.
import { get } from "svelte/store"
import type { AjusteMidia, AliancaPasta } from "../../../types/Show"
import { activeRename, mediaTags, outputs } from "../../stores"
import { newToast } from "../../utils/common"
import { confirmCustom } from "../../utils/popup"
import { getAccess } from "../../utils/profile"
import { falhaAlta } from "../../utils/aliancaFalha"
import { apagarCategoria } from "../../utils/aliancaBibliotecaMidia"
import { membros, mudarComportamento, quantasComAjuste, voltarTodasPraPasta } from "../../utils/aliancaPastasMidia"
import { idDaAba } from "../../utils/aliancaPastasMidiaLogica"
import { resumoDaPasta, rotuloDosAjustes, textoDaCamadaComMidias, textoDeApagarCategoria, textoDeCategoriaApagada, textoDeMudarCategoria, textoDeTirarAjustes, textoDoToastDeComportamento, textoDosAjustesTirados, type CampoDaCategoria } from "../../utils/aliancaMenuCategoriaLogica"
import { findMatchingOut } from "../helpers/output"
import type { ContextMenuItem } from "./contextMenus"

const PREFIXO = "alianca_cat_"
const SO_VER = "Este perfil só pode ver a biblioteca"

// o popup de confirmar desenha o texto como HTML: o nome digitado pelo operador vai escapado
const semHtml = (nome: string) => nome.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** leva 46 (André, 27/dez: "um botao de confirmacao [...] ao inves de simplesmente impedir"): o que muda muitas midias de uma vez pergunta antes */
function perguntar(texto: string, fazer: () => void) {
    confirmCustom(texto)
        .then((sim) => sim && fazer())
        .catch((erro) => falhaAlta("menu-categoria", erro))
}

/** a categoria (id da etiqueta) do elemento: o cabeçalho da pasta aberta (`data-categoria`) ou a linha da árvore (`data-aba`); só se ela existe */
export function categoriaDoElemento(el: Element | null): string | null {
    const alvo: any = el
    const id = (alvo?.closest?.("[data-categoria]") as HTMLElement | null)?.dataset?.categoria || idDaAba((alvo?.closest?.("[data-aba]") as HTMLElement | null)?.dataset?.aba)
    if (!id) return null
    return get(mediaTags)[id]?.aliancaPasta ? id : null
}

const pastaDe = (alvo: () => Element | null): AliancaPasta | null => {
    const id = categoriaDoElemento(alvo())
    return id ? (get(mediaTags)[id]?.aliancaPasta as AliancaPasta) : null
}

/** no perfil só-leitura a categoria não muda (leva 46, André 27/dez: no Mostrar muda, com pergunta antes) */
const soVer = () => getAccess("media").global === "read"

/** os itens do menu (os de submenu usam `items` com ids fixos). Os getters leem a categoria do último botão direito (`alvo`) */
export function criarItensDaCategoria(alvo: () => Element | null): { [id: string]: ContextMenuItem } {
    const sub = (label: string, teste: (p: AliancaPasta) => boolean): ContextMenuItem => ({
        label,
        translate: false,
        get enabled() {
            const p = pastaDe(alvo)
            return !!p && teste(p)
        }
    })
    const quantas = () => {
        const id = categoriaDoElemento(alvo())
        return id ? quantasComAjuste(id) : 0
    }
    const voltar: ContextMenuItem = {
        icon: "reset",
        translate: false,
        get label() {
            return rotuloDosAjustes(quantas())
        },
        get style() {
            return quantas() ? "" : "opacity: 0.5;"
        }
    }
    const info: ContextMenuItem = {
        icon: "info",
        translate: false,
        get label() {
            return (resumoDaPasta(pastaDe(alvo)) || "categoria") + " · só para ver"
        }
    }

    return {
        alianca_cat_renomear: { label: "Renomear", icon: "rename", translate: false },
        alianca_cat_fim: { label: "Ao terminar", icon: "loop", translate: false, items: ["alianca_cat_fim_repetir", "alianca_cat_fim_parar"] },
        alianca_cat_fim_repetir: sub("Repetir", (p) => p.fim === "repetir"),
        alianca_cat_fim_parar: sub("Parar no último quadro", (p) => p.fim === "parar"),
        alianca_cat_camada: { label: "Camada", icon: "media", translate: false, items: ["alianca_cat_camada_fundo", "alianca_cat_camada_frente"] },
        alianca_cat_camada_fundo: sub("Fundo (sem som)", (p) => p.camada === "fundo"),
        alianca_cat_camada_frente: sub("Frente (com som, limpa os slides)", (p) => p.camada === "frente"),
        alianca_cat_ajuste: { label: "Ajuste na tela", icon: "fullscreen", translate: false, items: ["alianca_cat_ajuste_seguir", "alianca_cat_ajuste_contain", "alianca_cat_ajuste_cover", "alianca_cat_ajuste_fill", "alianca_cat_ajuste_blur"] },
        alianca_cat_ajuste_seguir: sub("Segue a tela da saída", (p) => !p.ajuste),
        alianca_cat_ajuste_contain: sub("Encaixar (imagem inteira)", (p) => p.ajuste === "contain"),
        alianca_cat_ajuste_cover: sub("Preencher (corta o que passar)", (p) => p.ajuste === "cover"),
        alianca_cat_ajuste_fill: sub("Esticar", (p) => p.ajuste === "fill"),
        alianca_cat_ajuste_blur: sub("Encaixar com fundo desfocado", (p) => p.ajuste === "blur"),
        alianca_cat_audio: sub("Repetir também os áudios", (p) => !!p.repetirAudio),
        alianca_cat_voltar: voltar,
        alianca_cat_apagar: { label: "Apagar categoria…", icon: "delete", color: "var(--luz-vermelho-claro)", iconColor: "var(--luz-vermelho-claro)", translate: false },
        alianca_cat_info: info
    }
}

/** alguma mídia da categoria está numa saída? (o que muda vale na próxima vez que tocar) */
function temNoAr(id: string): boolean {
    const outs = get(outputs)
    return (get(membros)[id] || []).some((c) => findMatchingOut(c, outs) !== null)
}

function mudar(id: string, campo: CampoDaCategoria, parcial: Partial<AliancaPasta>, valor: string | boolean | undefined) {
    const quantas = (get(membros)[id] || []).length
    if (!quantas) return aplicar(id, campo, parcial, valor)
    perguntar(textoDeMudarCategoria(semHtml(get(mediaTags)[id]?.name || ""), campo, valor, quantas, temNoAr(id)), () => aplicar(id, campo, parcial, valor))
}

function aplicar(id: string, campo: CampoDaCategoria, parcial: Partial<AliancaPasta>, valor: string | boolean | undefined) {
    const tag = get(mediaTags)[id]
    if (!tag?.aliancaPasta) return void newToast("A categoria não existe mais. Abra o menu de novo.")
    mudarComportamento(id, parcial)
    const noAr = temNoAr(id)
    const total = (get(membros)[id] || []).length
    if (campo === "camada" && total > 0) return void newToast(textoDaCamadaComMidias(total, noAr))
    newToast(textoDoToastDeComportamento(tag?.name || "", campo, valor, noAr))
}

const AJUSTES: { [k: string]: AjusteMidia | undefined } = { seguir: undefined, contain: "contain", cover: "cover", fill: "fill", blur: "blur" }

type Chamada = { id: string; menu: any; contextElem: HTMLElement | null; sel: any }

/** true = o clique era de um item da categoria (e foi tratado); false = segue a cadeia */
export function acaoDaCategoria(chamada: Chamada): boolean {
    const item = chamada.id
    if (!item?.startsWith(PREFIXO)) return false
    try {
        const id = categoriaDoElemento(chamada.contextElem)
        if (!id) return (newToast("A categoria não existe mais. Abra o menu de novo."), true)
        if (soVer()) return (newToast(SO_VER), true)
        const tag: any = get(mediaTags)[id]
        const pasta: AliancaPasta = tag.aliancaPasta
        const resto = item.slice(PREFIXO.length)
        if (resto === "renomear") activeRename.set((chamada.contextElem?.closest?.(".pastaTopo") ? "alianca_pasta_topo_" : "alianca_pasta_") + id)
        else if (resto === "fim_repetir" || resto === "fim_parar") {
            const fim = resto === "fim_repetir" ? "repetir" : "parar"
            // revisao M5: a opcao que ja tem ✓ nao grava passo de historico nem da toast
            if (pasta.fim !== fim) mudar(id, "fim", { fim }, fim)
        } else if (resto === "camada_fundo" || resto === "camada_frente") {
            const camada = resto === "camada_fundo" ? "fundo" : "frente"
            if (pasta.camada !== camada) mudar(id, "camada", { camada }, camada)
        } else if (resto.startsWith("ajuste_") && resto.slice(7) in AJUSTES) {
            const ajuste = AJUSTES[resto.slice(7)]
            if ((pasta.ajuste || undefined) === ajuste) return true
            mudar(id, "ajuste", { ajuste }, ajuste || "")
        } else if (resto === "audio") mudar(id, "repetirAudio", { repetirAudio: !pasta.repetirAudio }, !pasta.repetirAudio)
        else if (resto === "voltar") {
            const n = quantasComAjuste(id)
            if (!n) return (newToast("Nenhuma mídia desta categoria tem ajuste próprio"), true)
            perguntar(textoDeTirarAjustes(semHtml(tag.name || ""), n), () => {
                voltarTodasPraPasta(id)
                newToast(textoDosAjustesTirados(n))
            })
        } else if (resto === "apagar") {
            const nome = tag.name || ""
            const n = (get(membros)[id] || []).length
            perguntar(textoDeApagarCategoria(semHtml(nome), n), () => {
                if (apagarCategoria(id)) newToast(textoDeCategoriaApagada(nome, n))
            })
        } else if (resto === "info") newToast(SO_VER)
        else falhaAlta("menu-categoria", `item sem acao: ${item}`)
    } catch (erro) {
        falhaAlta("menu-categoria", erro)
    }
    return true
}
