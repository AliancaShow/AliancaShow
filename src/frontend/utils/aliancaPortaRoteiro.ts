// AliancaShow (revisao geral 27/nov, 02#3): a PORTA UNICA do "+ roteiro". Show (+ da linha, menu, busca), midia (+ do cartao, duplo clique,
// Enter da busca, menu), audio (+ e duplo clique), sobreposicao (menu) e Biblia (botao "+ roteiro") entram pelo mesmo caminho:
//   - no fim do roteiro, ANTES do rodape do Sirvo (aliancaPortaRoteiroLogica.inserirNoFimDoRoteiro);
//   - UMA entrada de historico (`UPDATE`) para todos os itens do pedido: um Ctrl+Z tira tudo;
//   - nao abre o item nem mexe no `activeShow` (o operador continua onde estava);
//   - o mesmo pedido repetido em menos de 500 ms e duplo clique, nao pedido novo (toqueRepetido);
//   - sem culto aberto (ou culto so de leitura, ou modelo aberto) o operador ve o motivo.
// Nao usa converters/project.ts (addProjectItem abre o item e grava depois do rodape). Sem `.subscribe` no nivel do modulo.
import { get } from "svelte/store"
import { history } from "../components/helpers/history"
import { activeProject, projects } from "../stores"
import { falhaAlta } from "./aliancaFalha"
import { motivoSemCulto } from "./aliancaGaveta"
import { toqueRepetido } from "./aliancaBibliotecaLogica"
import { avisoDeEntrada, chaveDoPedido, inserirNoFimDoRoteiro, refsValidas, type RefDoRoteiro } from "./aliancaPortaRoteiroLogica"
import { newToast } from "./common"

export type { RefDoRoteiro }

export type ResultadoDaPorta = { entrou: number; motivo?: string; repetido?: boolean }

let ultimoPedido: { chave: string; em: number } | null = null

/**
 * Poe `refs` no fim do roteiro aberto. `quemAvisa: "chamador"` = o motivo de recusa volta no resultado e NAO vira aviso aqui (para quem ja avisa do
 * seu jeito); o aviso de "entrou" sai sempre (menos com `semAvisoDeEntrada`, quando o chamador da o seu).
 */
export function porNoFimDoRoteiro(refs: (RefDoRoteiro | null | undefined)[], opcoes: { quemAvisa?: "porta" | "chamador"; semAvisoDeEntrada?: boolean } = {}): ResultadoDaPorta {
    const avisar = (motivo: string): ResultadoDaPorta => {
        if (opcoes.quemAvisa !== "chamador") newToast(`Não entrou no roteiro: ${motivo}`)
        return { entrou: 0, motivo }
    }
    const { validas, tortos } = refsValidas(refs)
    // item sem id/tipo e defeito de quem chamou, nao do operador
    if (tortos) falhaAlta("porta-roteiro", `${tortos} item(ns) sem id ou tipo no pedido de "+ roteiro"`)
    if (!validas.length) return avisar("nada para pôr")

    const motivo = motivoSemCulto()
    if (motivo) return avisar(motivo)

    const agora = Date.now()
    const chave = chaveDoPedido(validas)
    if (toqueRepetido(ultimoPedido, chave, agora)) return { entrou: 0, repetido: true }
    ultimoPedido = { chave, em: agora }

    const projetoId = get(activeProject)!
    const vivos = get(projects)[projetoId]?.shows || []
    const { lista, jaEstavam } = inserirNoFimDoRoteiro(vivos, validas)
    history({ id: "UPDATE", newData: { key: "shows", data: lista }, oldData: { id: projetoId }, location: { page: "show", id: "project_key" } })
    if (!opcoes.semAvisoDeEntrada) newToast(avisoDeEntrada(validas, jaEstavam))
    return { entrou: validas.length }
}
