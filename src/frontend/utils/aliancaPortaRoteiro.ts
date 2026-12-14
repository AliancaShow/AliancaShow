// AliancaShow (revisao geral 27/nov, 02#3): a PORTA UNICA do "+ roteiro". Leva J (André 14/dez, culto de 13/dez): nada entra mais "no fim do
// roteiro" (caía no último bloco ou fora de todos). Show, mídia, áudio, sobreposição, efeito, Bíblia e as marcações entram pelo mesmo caminho:
//   - no FIM do bloco que o operador escolheu (o seletor "Adicionar em qual bloco?" ou o submenu "Adicionar ao roteiro → bloco");
//   - UMA entrada de historico (`UPDATE`) para todos os itens do pedido: um Ctrl+Z tira tudo;
//   - nao abre o item nem mexe no `activeShow` (o operador continua onde estava);
//   - o mesmo pedido para o mesmo bloco repetido em menos de 500 ms e duplo clique, nao pedido novo (toqueRepetido);
//   - sem culto aberto (ou culto so de leitura, ou modelo aberto) o operador ve o motivo; o bloco que sumiu tambem.
// `porNoFimDoRoteiro` ficou só para quem ainda o importa sem chamar (o TOPO travado): chamado, falha ALTO, nunca põe no fim calado.
// Nao usa converters/project.ts (addProjectItem abre o item e grava depois do rodape). Sem `.subscribe` no nivel do modulo.
import { get } from "svelte/store"
import { history } from "../components/helpers/history"
import { activeProject, projects } from "../stores"
import { falhaAlta } from "./aliancaFalha"
import { motivoSemCulto } from "./aliancaGaveta"
import { toqueRepetido } from "./aliancaBibliotecaLogica"
import { avisoDeEntrada, chaveDoPedido, inserirNoBloco, refsValidas, type DestinoDoRoteiro, type RefDoRoteiro } from "./aliancaPortaRoteiroLogica"
import { newToast } from "./common"

export type { DestinoDoRoteiro, RefDoRoteiro }

export type ResultadoDaPorta = { entrou: number; motivo?: string; repetido?: boolean; bloco?: string | null }

let ultimoPedido: { chave: string; em: number } | null = null

export type OpcoesDaPorta = {
    /** "chamador" = o motivo de recusa volta no resultado e NAO vira aviso aqui (para quem já avisa do seu jeito) */
    quemAvisa?: "porta" | "chamador"
    /** o chamador dá o seu aviso de "entrou" */
    semAvisoDeEntrada?: boolean
    /** E4: grava num culto que não é o aberto (o chamador já conferiu que pode) */
    projetoId?: string
    /** só confere (o culto e o bloco), sem gravar: o Várias confere ANTES de criar os shows */
    soConfere?: boolean
}

/** Põe `refs` no fim do bloco `destino` do culto aberto (ou de `opcoes.projetoId`). */
export function porNoBloco(refs: (RefDoRoteiro | null | undefined)[], destino: DestinoDoRoteiro, opcoes: OpcoesDaPorta = {}): ResultadoDaPorta {
    const avisar = (motivo: string): ResultadoDaPorta => {
        if (opcoes.quemAvisa !== "chamador") newToast(`Não entrou no roteiro: ${motivo}`)
        return { entrou: 0, motivo }
    }
    const { validas, tortos } = refsValidas(refs)
    // item sem id/tipo e defeito de quem chamou, nao do operador
    if (tortos) falhaAlta("porta-roteiro", `${tortos} item(ns) sem id ou tipo no pedido de "+ roteiro"`)
    if (!validas.length && !opcoes.soConfere) return avisar("nada para pôr")

    if (!opcoes.projetoId) {
        const motivo = motivoSemCulto()
        if (motivo) return avisar(motivo)
    }
    const projetoId = opcoes.projetoId || get(activeProject)!
    const vivos = get(projects)[projetoId]?.shows
    if (!vivos) return avisar("o culto não existe mais")
    const r = inserirNoBloco(vivos, validas, destino)
    if ("recusa" in r) return avisar(r.recusa)
    if (opcoes.soConfere) return { entrou: 0 }

    const agora = Date.now()
    const chave = projetoId + "#" + chaveDoPedido(validas, destino)
    if (toqueRepetido(ultimoPedido, chave, agora)) return { entrou: 0, repetido: true }
    ultimoPedido = { chave, em: agora }

    history({ id: "UPDATE", newData: { key: "shows", data: r.lista }, oldData: { id: projetoId }, location: { page: "show", id: "project_key" } })
    if (!opcoes.semAvisoDeEntrada) newToast(avisoDeEntrada(validas, r.jaEstavam, r.bloco))
    return { entrou: validas.length, bloco: r.bloco }
}

/**
 * O caminho antigo ("no fim do roteiro"). Leva J: não existe mais; quem ainda o chama é defeito (a guarda aliancaPortaRoteiroGuarda reprova
 * chamada nova). Falha ALTO e diz ao operador o caminho certo. Nunca põe nada.
 */
export function porNoFimDoRoteiro(refs: (RefDoRoteiro | null | undefined)[], opcoes: { quemAvisa?: "porta" | "chamador"; semAvisoDeEntrada?: boolean } = {}): ResultadoDaPorta {
    const motivo = "escolha o bloco (botão direito → Adicionar ao roteiro)"
    falhaAlta("porta-roteiro", `porNoFimDoRoteiro chamado (${(refs || []).length} item(ns)): o caminho "no fim do roteiro" acabou na leva J`)
    if (opcoes.quemAvisa !== "chamador") newToast(`Não entrou no roteiro: ${motivo}`)
    return { entrou: 0, motivo }
}
