// ----- AliançaShow · leva 45 (André 27/dez, depois do culto): o botão direito das mídias da biblioteca -----
// "Tirar da biblioteca" e "Apagar do computador" valem também em Mostrar (a leva 33 os escondia lá e parecia que tinham sumido), e o
// "Abrir com aplicativo externo" passa a dizer o que sempre fez: mostrar o arquivo na pasta.
// Sem efeito de topo e sem tocar no `aliancaMenusBiblioteca.ts` (TOPO travado): os itens entram por `criarItensDoCulto` (o último do
// Object.assign ganha) e o clique é tratado na cadeia `acaoDoMenuAlianca`, antes de `acaoDaBiblioteca`.
import { apagarDoComputador, tirarDaBiblioteca } from "../../utils/aliancaBibliotecaMidia"
import { newToast } from "../../utils/common"
import { caminhosDaSelecao, textoDaConfirmacao } from "../../utils/aliancaDestrutivoLogica"
import { falhaAlta } from "../../utils/aliancaFalha"
import { confirmCustom } from "../../utils/popup"
import type { ContextMenuItem } from "./contextMenus"

export const ITEM_TIRAR = "alianca_tirar_bib"
export const ITEM_APAGAR = "alianca_apagar_pc"

export function criarItensDaMidia(): { [id: string]: ContextMenuItem } {
    return {
        [ITEM_TIRAR]: { label: "Tirar da biblioteca", icon: "remove", iconColor: "#ff6b54", translate: false },
        // vermelho-claro só no que o Ctrl+Z não desfaz (vai para a Lixeira do Windows)
        [ITEM_APAGAR]: { label: "Apagar do computador", icon: "delete", iconColor: "#ff6b54", translate: false, color: "var(--luz-vermelho-claro)" },
        system_open: { label: "Mostrar local do arquivo", icon: "folder", translate: false }
    }
}

type Chamada = { id: string; sel?: { id?: string | null; data: any[] } | null }

/**
 * Só a SELEÇÃO que o operador vê. "Tirar" confirma aqui, com os nomes (Ctrl+Z desfaz); "Apagar" confirma numa caixa só do Windows, e o que está
 * no ar fica de fora (apagarDoComputador). true = o clique era de um item daqui e foi tratado.
 */
export function acaoDaMidia(chamada: Chamada): boolean {
    if (chamada.id !== ITEM_TIRAR && chamada.id !== ITEM_APAGAR) return false
    const caminhos = caminhosDaSelecao(chamada.sel?.data)
    if (!caminhos.length) {
        newToast("A seleção mudou. Abra o menu de novo.")
        return true
    }
    const agir = async () => {
        if (chamada.id === ITEM_APAGAR) return void (await apagarDoComputador(caminhos))
        if (!(await confirmCustom(textoDaConfirmacao("tirar", caminhos)))) return
        if (!tirarDaBiblioteca(caminhos)) newToast("Nada foi tirado: esses arquivos já não estavam na biblioteca")
    }
    agir().catch((erro) => falhaAlta("menu-biblioteca", erro))
    return true
}
