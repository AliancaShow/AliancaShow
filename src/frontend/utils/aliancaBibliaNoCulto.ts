// AliancaShow (cabine 27/nov, "como eu ponho um capitulo ou uma serie de versiculos no culto?"): o botao "＋ roteiro" da Biblia.
// Monta um show com a selecao atual (com o modelo da Biblia) e o poe no FIM do roteiro, sem abrir nada e sem tocar no telao. O mesmo
// caminho do "Por no culto" das marcacoes (aliancaGaveta.porNoCulto): criar o show e por no culto sao 2 entradas do historico (o 1o
// Ctrl+Z tira do roteiro, o 2o apaga o show).
// Revisao 27/nov (02#3, 02#5): entra pela porta unica (aliancaPortaRoteiro: antes do rodape do Sirvo, sem abrir), um clique por vez
// (o segundo clique enquanto a Biblia monta e recusado) e nada volta calado: culto que mudou ou show que nao montou viram aviso.
// Cabine 30/nov: o mesmo caminho atende o "＋ Adicionar ao roteiro" do botao direito (versiculos e capitulo inteiro) e o Enter da busca
// da Biblia, que antes criavam o show logo depois do item aberto (no Louvor) e o abriam (aliancaBibliaRoteiroLogica explica). Com a
// Biblia no ar a gaveta volta ao versiculo do ar no fim (o proximo "avancar" anda a partir da selecao da gaveta).
import { get } from "svelte/store"
import { uid } from "uid"
import { getActiveScripturesContent, getScriptureShow } from "../components/drawer/bible/scripture"
import { history } from "../components/helpers/history"
import { activeProject, activeScripture, drawerTabsData, openScripture, scriptureHistory } from "../stores"
import { newToast, triggerFunction } from "./common"
import { classeDoMenu, faltaNoCapitulo, mesmaReferencia, pedidoDaBibliaNoMenu, voltaParaONoAr } from "./aliancaBibliaRoteiroLogica"
import { bibliaNaSaidaDeLeitura } from "./aliancaBibliaSetas"
import { falhaAlta } from "./aliancaFalha"
import { motivoSemCulto } from "./aliancaGaveta"
import { gravarNoDisco } from "./aliancaGravarShow"
import { porNoFimDoRoteiro } from "./aliancaPortaRoteiro"

let montando = false

/** com a Biblia no ar, a gaveta volta ao versiculo que esta no ar, sem tocar (o avancar le a selecao da gaveta) */
function voltarAoNoAr() {
    const reabrir = voltaParaONoAr({
        noAr: bibliaNaSaidaDeLeitura(),
        aba: get(drawerTabsData).scripture?.activeSubTab || "",
        ultimoTocado: get(scriptureHistory).at(-1),
        selecao: get(activeScripture).reference
    })
    if (reabrir) openScripture.set(reabrir)
}

/** a selecao da gaveta no fim do roteiro. Sem parametro: o botao chama com o evento do clique */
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
        return await montarEPor()
    } catch (erro) {
        falhaAlta("biblia-roteiro", erro)
        newToast("Não entrou no roteiro: a Bíblia falhou (veja a faixa de falha)")
        return null
    } finally {
        montando = false
        voltarAoNoAr()
    }
}

async function montarEPor(): Promise<string | null> {
    const selecao = get(activeScripture).reference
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
    // a Biblia le o livro e o capitulo da gaveta durante a montagem: outro clique nesse meio tempo misturaria duas passagens
    if (!mesmaReferencia(selecao, get(activeScripture).reference)) {
        newToast("Não entrou no roteiro: a seleção da Bíblia mudou enquanto montava. Clique de novo.")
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
    const nome = show.name || "Bíblia"
    history({ id: "SHOWS", newData: { data: [{ id, show }], semLimpar: true }, location: { page: "show" } })
    gravarNoDisco(id)
    const r = porNoFimDoRoteiro([{ id, type: "show", name: nome }])
    // a porta ja disse o motivo; o show criado fica na biblioteca e isso tambem nao pode ser calado
    if (!r.entrou) newToast(`O show "${nome}" ficou só na biblioteca (Ctrl+Z apaga)`)
    return r.entrou ? id : null
}

// o numero do capitulo em que o botao direito foi dado (Scripture.svelte marca no `contextmenu`, antes do menu abrir). Pela marca e nao pelo
// capitulo ativo: com a Biblia por API o capitulo clicado ainda carrega quando o menu abre, e o ativo seria o anterior.
let capituloDoMenu: string | null = null
export function marcarCapituloDoMenu(capitulo: string | null) {
    capituloDoMenu = capitulo
}

/**
 * O clique no "＋ Adicionar ao roteiro" do botao direito da Biblia (aliancaMenusItens.acaoDoMenuAlianca, antes da biblioteca, que nao tem
 * destino para versiculos). true = era da Biblia e foi tratado. Nos versiculos vai a selecao da tela (o botao direito num versiculo fora dela
 * ja a trocou por ele); no capitulo, o capitulo inteiro.
 */
export function bibliaNoMenu(chamada: { id: string; contextElem: HTMLElement | null }): boolean {
    const pedido = pedidoDaBibliaNoMenu(chamada.id, classeDoMenu(chamada.contextElem?.classList))
    if (!pedido) return false
    if (pedido === "selecao") {
        void bibliaNoRoteiro()
        return true
    }
    const capitulo = capituloDoMenu
    capituloDoMenu = null
    if (!capitulo) {
        newToast("Clique com o botão direito em cima do número do capítulo")
        return true
    }
    // lida na hora da conferencia (o querySelectorAll devolve a lista daquele momento)
    const gaveta = chamada.contextElem?.closest(".content")
    capituloNoRoteiro(capitulo, () => Array.from(gaveta?.querySelectorAll(".verses .verse") || []).map((v) => v.id))
    return true
}

/**
 * O capitulo inteiro. O botao direito ja abriu o capitulo e pediu o selectAll (FreeShow, Scripture.svelte); aqui o selectAll e refeito (cobre a
 * Biblia lenta) e, na volta do setTimeout (os reativos da gaveta ja rodaram), so segue se a selecao for o capitulo clicado inteiro.
 */
function capituloNoRoteiro(capitulo: string, naTela: () => string[]) {
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        // o botao direito no capitulo ja trocou a selecao
        return voltarAoNoAr()
    }
    triggerFunction("scripture_selectAll")
    setTimeout(() => {
        const falta = faltaNoCapitulo({ capitulo, selecao: get(activeScripture).reference, naTela: naTela() })
        if (!falta) return void bibliaNoRoteiro()
        newToast(falta)
        voltarAoNoAr()
    })
}
