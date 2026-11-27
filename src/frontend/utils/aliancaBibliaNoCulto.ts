// AliancaShow (cabine 27/nov, "como eu ponho um capitulo ou uma serie de versiculos no culto?"): o botao "＋ roteiro" da Biblia.
// Monta um show com a selecao atual (um slide por versiculo/grupo, com o modelo da Biblia) e o poe no FIM do roteiro, sem abrir nada
// e sem tocar no telao. O mesmo caminho do "Por no culto" das marcacoes (aliancaGaveta.porNoCulto): criar o show e por no culto
// sao 2 entradas do historico (o 1o Ctrl+Z tira do roteiro, o 2o apaga o show).
// Revisao 27/nov (02#3, 02#5): entra pela porta unica (aliancaPortaRoteiro: antes do rodape do Sirvo, sem abrir), um clique por vez
// (o segundo clique enquanto a Biblia monta e recusado) e nada volta calado: culto que mudou ou show que nao montou viram aviso.
import { get } from "svelte/store"
import { uid } from "uid"
import { getActiveScripturesContent, getScriptureShow } from "../components/drawer/bible/scripture"
import { history } from "../components/helpers/history"
import { activeProject } from "../stores"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
import { motivoSemCulto } from "./aliancaGaveta"
import { gravarNoDisco } from "./aliancaGravarShow"
import { porNoFimDoRoteiro } from "./aliancaPortaRoteiro"

let montando = false

export async function bibliaNoRoteiro(): Promise<string | null> {
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        return null
    }
    // clique repetido enquanto a Biblia monta: o primeiro pedido segue, este nao vira um segundo show
    if (montando) return null
    montando = true
    try {
        const conteudo = await getActiveScripturesContent()
        if (!conteudo?.[0]?.activeVerses?.[0]?.length) {
            newToast("selecione os versículos primeiro")
            return null
        }
        const projetoId = get(activeProject)!
        const show = await getScriptureShow(conteudo)
        if (!show) {
            falhaAlta("biblia-roteiro", "a Biblia nao montou o show dos versiculos selecionados")
            newToast("Não entrou no roteiro: não consegui montar os versículos")
            return null
        }
        // o culto pode ter mudado enquanto a Biblia montava
        const depois = motivoSemCulto()
        if (depois) {
            newToast(`Não entrou no roteiro: ${depois}`)
            return null
        }
        if (get(activeProject) !== projetoId) {
            newToast("Não entrou no roteiro: o culto aberto mudou enquanto a Bíblia montava. Clique de novo.")
            return null
        }

        const id = uid()
        history({ id: "SHOWS", newData: { data: [{ id, show }], semLimpar: true }, location: { page: "show" } })
        gravarNoDisco(id)
        const r = porNoFimDoRoteiro([{ id, type: "show", name: show.name || "Bíblia" }])
        return r.entrou ? id : null
    } catch (erro) {
        falhaAlta("biblia-roteiro", erro)
        newToast("Não entrou no roteiro: a Bíblia falhou (veja a faixa de falha)")
        return null
    } finally {
        montando = false
    }
}
