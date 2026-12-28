// ----- AliançaShow · leva 47 (André 27/dez: "um botao de confirmacao [...] ao inves de simplesmente impedir"; "faz o mesmo para o resto dos itens
// da bilbioteca"): apagar categoria (músicas, efeitos, modelos), playlist, efeito e vídeo online pelo botão direito ou pela tecla Delete pergunta antes, nas duas telas.
// O item `alianca_apagar_item` toma o lugar do `delete` nesses menus (aliancaMenusBibliotecaLayouts) e, no Sim, chama a MESMA porta de antes
// (deleteAction, com o Ctrl+Z dela). Mídia, música e modelo já tinham a própria pergunta.
import { get } from "svelte/store"
import { audioFolders, audioPlaylists, categories, effects, overlayCategories, overlays, playerVideos, shows, templateCategories, templates } from "../../stores"
import { newToast } from "../../utils/common"
import { textoDeApagarItem, type TipoDeApagar } from "../../utils/aliancaApagarItemLogica"
import { falhaAlta } from "../../utils/aliancaFalha"
import { confirmCustom } from "../../utils/popup"
import { deleteAction } from "../helpers/clipboard"
import type { ContextMenuItem } from "./contextMenus"

export const ITEM_APAGAR_ITEM = "alianca_apagar_item"

export const itemDeApagar = (): { [id: string]: ContextMenuItem } => ({ [ITEM_APAGAR_ITEM]: { label: "Apagar…", icon: "delete", iconColor: "#ff6b54", translate: false } })

type Lista = { [id: string]: any }
const TIPOS: { [selecao: string]: { tipo: TipoDeApagar; lista: () => Lista; dentro?: () => Lista } } = {
    category_shows: { tipo: "categoria-musicas", lista: () => get(categories), dentro: () => get(shows) },
    category_overlays: { tipo: "categoria-efeitos", lista: () => get(overlayCategories), dentro: () => get(overlays) },
    category_templates: { tipo: "categoria-modelos", lista: () => get(templateCategories), dentro: () => get(templates) },
    category_audio: { tipo: "playlist", lista: () => get(audioPlaylists) },
    pasta_audio: { tipo: "pasta-audio", lista: () => get(audioFolders) },
    overlay: { tipo: "efeito", lista: () => get(overlays) },
    effect: { tipo: "efeito", lista: () => get(effects) },
    player: { tipo: "video-online", lista: () => get(playerVideos) }
}

type Chamada = { id: string; sel?: { id?: string | null; data: any[] } | null }

/** true = o clique era de um item daqui e foi tratado */
export function acaoDeApagar(chamada: Chamada): boolean {
    if (chamada.id !== ITEM_APAGAR_ITEM) return false
    const sel = chamada.sel
    const primeiro = typeof sel?.data?.[0] === "string" ? sel.data[0] : sel?.data?.[0]?.id
    // a pasta de audio e a playlist dividem a mesma selecao (category_audio)
    const regra = sel?.id === "category_audio" && !get(audioPlaylists)[primeiro] ? TIPOS.pasta_audio : TIPOS[sel?.id || ""]
    const ids = (sel?.data || []).map((d) => (typeof d === "string" ? d : d?.id)).filter((id) => id && regra?.lista()[id])
    if (!regra || !ids.length) {
        newToast("A seleção mudou. Abra o menu de novo.")
        return true
    }
    const lista = regra.lista()
    const dentro = regra.dentro ? Object.values(regra.dentro()).filter((s) => ids.includes(s?.category)).length : regra.tipo === "playlist" ? ids.reduce((n, id) => n + (lista[id].songs?.length || 0), 0) : 0
    const texto = textoDeApagarItem(
        regra.tipo,
        ids.map((id) => lista[id].name || "(sem nome)"),
        dentro
    )
    confirmCustom(texto)
        .then((sim) => {
            if (!sim) return
            // o que sumiu com a pergunta aberta (outro gesto, a nuvem) sai do lote
            const vivos = (sel!.data || []).filter((d) => regra.lista()[typeof d === "string" ? d : d?.id])
            if (!vivos.length) return void newToast("Isso já tinha sido apagado")
            deleteAction({ id: sel!.id as any, data: vivos })
        })
        .catch((erro) => falhaAlta("menu-apagar", erro))
    return true
}
