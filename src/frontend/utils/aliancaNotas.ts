// Leiaute v2, fatia 3: gravar as notas pelas propriedades de Editar (a nota do SLIDE e a nota do SHOW, a do layout ativo). A mesma escrita que o painel de
// notas do Culto (`SlideEditor.svelte` / `ShowNotes.svelte`) faz; so muda onde se escreve. Nada aqui toca `outputs`.
import { get } from "svelte/store"
import { clone } from "../components/helpers/array"
import { history } from "../components/helpers/history"
import { _show } from "../components/helpers/shows"
import { showsCache } from "../stores"
import { falhaAlta } from "./aliancaFalha"

/** devolve true se gravou; slide inexistente e falha alta (nunca "grava em lugar nenhum" calado) */
export function gravarNotaDoSlide(showId: string, slideId: string, atual: string | null, texto: string): boolean {
    try {
        if (!showId || !slideId) {
            falhaAlta("nota-slide", `sem show (${showId}) ou slide (${slideId}) para gravar a nota`)
            return false
        }
        if (atual === texto) return true
        _show(showId).slides([slideId]).set({ key: "notes", value: texto })
        return true
    } catch (erro) {
        falhaAlta("nota-slide", erro)
        return false
    }
}

export function gravarNotaDoShow(showId: string, atual: string | null, texto: string): boolean {
    try {
        if (!showId) {
            falhaAlta("nota-show", "sem show para gravar a nota")
            return false
        }
        if (atual === texto) return true
        _show(showId).layouts("active").set({ key: "notes", value: texto })
        return true
    } catch (erro) {
        falhaAlta("nota-show", erro)
        return false
    }
}

/**
 * Leva 44: o cursor saiu da nota. O texto ja esta gravado (grava enquanto se digita); aqui ele entra no DESFAZER como um passo so. Sem isto, o Ctrl+Z
 * de uma mudanca anterior na letra repunha os slides de antes e levava a nota junto. `antes` = o texto de quando se comecou a escrever.
 */
export function fecharNota(showId: string, slideId: string | null, antes: string, depois: string): void {
    const show = get(showsCache)[showId]
    if (!show || antes === depois) return
    const onde = slideId ? "slides" : "layouts"
    const id = slideId || show.settings?.activeLayout || ""
    if (!(show as any)[onde]?.[id]) return
    const data = clone((show as any)[onde])
    data[id].notes = depois
    if (slideId ? !gravarNotaDoSlide(showId, slideId, depois, antes) : !gravarNotaDoShow(showId, depois, antes)) return
    history({ id: "UPDATE", newData: { key: onde, data }, oldData: { id: showId }, location: { page: "none", id: "show_key" } as any })
}
