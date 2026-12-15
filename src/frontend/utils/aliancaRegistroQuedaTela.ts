// Leva K (registro de queda), lado da janela principal:
//   1) pede ao processo principal o aviso pendente ("O AliançaShow fechou sozinho às HH:MM. Registro salvo.") e o poe na LINHA DE AVISOS,
//      como aviso (laranja, com x e com "Abrir registro"): discreto, nao bloqueia o operador.
//   2) manda as migalhas da tela: a pagina (show/edit/...) e o item aberto. So ids, nomes de shows e o nome do arquivo de midia; nunca letra.
//      Cada uma e um send pequeno; o processo principal guarda na memoria e so grava na batida (15 s).
// Ligado uma vez por AliancaAvisos.svelte (so a janela principal monta a linha de avisos).
import { get } from "svelte/store"
import { activePage, activeShow, shows } from "../stores"
import { avisar } from "./aliancaAvisos"
import { ligarRecargaDaTela } from "./aliancaRecargaTela"

export const CANAL_AVISO = "ALIANCA_REGISTRO_QUEDA"
export const CANAL_PEDIR_AVISO = "ALIANCA_REGISTRO_QUEDA_PEDIR"
export const CANAL_ABRIR = "ALIANCA_REGISTRO_ABRIR"
export const CANAL_MIGALHA = "ALIANCA_MIGALHA"
export const CANAL_FECHAR_CANCELADO = "ALIANCA_FECHAR_CANCELADO"
const ESCUTA = "alianca-registro-queda"

/** a migalha do item aberto: show = id + nome; midia e outros = tipo + nome do arquivo (sem a pasta) */
export function migalhaDoItem(ref: { id?: string; type?: string; name?: string } | null | undefined, nomeDoShow: string | undefined): string | null {
    if (!ref?.id) return null
    const tipo = ref.type || "show"
    if (tipo === "show") return `show ${ref.id}${nomeDoShow ? ' "' + nomeDoShow + '"' : ""}`
    const arquivo =
        String(ref.name || ref.id)
            .split(/[\\/]/)
            .pop() || ""
    return `${tipo} ${arquivo}`
}

/** a janela "Sair" fechou sem sair (Cancelar, N, Esc): o X deixa de ser a origem de um fechar */
export function avisarFecharCancelado() {
    try {
        ;(window as any).api?.send?.(CANAL_FECHAR_CANCELADO, {})
    } catch (e) {
        console.error("[AliancaShow] registro de queda: cancelar o fechar nao foi", e)
    }
}

/** abre a pasta do registro (Configuracoes > Outros e o botao do aviso) */
export function abrirPastaDoRegistro() {
    ;(window as any).api?.send?.(CANAL_ABRIR, {})
}

export function ligarRegistroDeQuedaNaTela(): () => void {
    const api = (window as any).api
    if (!api?.send || !api?.receive) {
        console.error("[AliancaShow] registro de queda: window.api ausente (sem aviso da queda anterior nem migalhas da tela)")
        return () => {}
    }
    api.receive(
        CANAL_AVISO,
        (d: { aviso?: string } | undefined) => {
            if (!d?.aviso) return
            avisar(String(d.aviso), "aviso", "registro-queda", { acao: { rotulo: "Abrir registro", fazer: abrirPastaDoRegistro } })
        },
        ESCUTA
    )
    api.send(CANAL_PEDIR_AVISO, {})
    // a tela recarregada pela caixa "A tela do AliançaShow parou" se reconecta ao que esta no ar (so age com a marca #alianca-recarga)
    ligarRecargaDaTela()

    const mandar = (t: string, d: string) => {
        try {
            api.send(CANAL_MIGALHA, { t, d })
        } catch (e) {
            console.error("[AliancaShow] migalha nao foi", e)
        }
    }
    let pagina = ""
    const soltarPagina = activePage.subscribe((p) => {
        pagina = String(p || "")
        mandar("pagina", pagina)
        if (pagina === "edit") mandar("editor", migalhaDoItem(get(activeShow), nomeDe(get(activeShow)?.id)) || "sem item")
    })
    const soltarShow = activeShow.subscribe((s) => {
        const m = migalhaDoItem(s, nomeDe(s?.id))
        if (!m) return
        mandar(pagina === "edit" ? "editor" : "show", m)
    })
    return () => {
        soltarPagina()
        soltarShow()
        api.removeListener?.(CANAL_AVISO, ESCUTA)
    }
}

function nomeDe(id: string | undefined): string | undefined {
    if (!id) return undefined
    try {
        return get(shows)[id]?.name
    } catch {
        return undefined
    }
}
