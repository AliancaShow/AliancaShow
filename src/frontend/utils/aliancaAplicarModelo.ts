// Aplicar modelo numa musica (revisao 27/nov, 05#8): UMA implementacao para a Ficha da musica (AliancaFichaMusica) e o "Aplicar numa musica…"
// do cabecalho do Modelo (AliancaModeloCabecalho). Regra: musica trancada ou perfil so leitura nao aplica (aviso do FreeShow, visivel);
// tudo pelo historico (Ctrl+Z desfaz): modelo = TEMPLATE do FreeShow (o mesmo da gaveta); "Sem modelo" = UMA entrada que tira o modelo da
// musica, o dos slides e as caixas que o modelo colou. Logica pura em aliancaAplicarModeloLogica.ts. Arquivo livre (fora do fecho).
import { get } from "svelte/store"
import { activePopup, activeShow, alertMessage, showsCache } from "../stores"
import { history } from "../components/helpers/history"
import { loadShows } from "../components/helpers/setShow"
import { _show } from "../components/helpers/shows"
import { falhaAlta } from "./aliancaFalha"
import { motivoParaNaoColar, semModeloMudaAlgo, showSemModelo } from "./aliancaAplicarModeloLogica"
import { getAccess } from "./profile"

function avisar(chave: string) {
    alertMessage.set(chave)
    activePopup.set("alert")
}

/**
 * Cola o modelo `modeloId` em todos os slides da musica (ou, com null/"", tira o modelo). Devolve true se gravou.
 * Abre a musica no activeShow (o TEMPLATE do FreeShow le a musica de la); quem chama decide o que mostrar depois (activeEdit).
 */
export async function colarModeloNoShow(showId: string, modeloId: string | null, origem = "modelo-aplicar"): Promise<boolean> {
    try {
        if (!showId) {
            falhaAlta(origem, "colarModeloNoShow sem musica")
            return false
        }
        await loadShows([showId])
        const show = (get(showsCache) as any)[showId]
        if (!show) {
            falhaAlta(origem, `a musica ${showId} nao carregou`)
            return false
        }
        const motivo = motivoParaNaoColar(show, getAccess("shows"))
        if (motivo) {
            avisar(motivo)
            return false
        }

        if (!modeloId) {
            if (!semModeloMudaAlgo(show)) return false
            // UMA entrada: a musica inteira antes/depois (show_key sem key); Ctrl+Z devolve modelo, caixas e "ja colado"
            history({ id: "UPDATE", newData: { data: showSemModelo(show) }, oldData: { id: showId }, location: { page: "none", id: "show_key" } })
            return true
        }

        const atual = get(activeShow)
        // outra musica: abre LIMPA (sem herdar o index/projeto do item que estava aberto, senao o roteiro acenderia o item errado)
        if (atual?.id !== showId) activeShow.set({ id: showId, type: "show" })
        else if (atual?.type && atual.type !== "show") activeShow.set({ ...atual, type: "show" } as any)
        history({ id: "TEMPLATE", newData: { id: modeloId, data: { createItems: true } }, location: { page: "none", override: "show#" + showId } })
        // ja colado: a abertura da musica (show/Slides.svelte, deveColarModelo) nao recola
        _show(showId).set({ key: "settings.aliancaModeloColado", value: modeloId })
        return true
    } catch (erro) {
        falhaAlta(origem, erro)
        return false
    }
}
