// AliancaShow (cabine 27/nov, "como eu ponho um capitulo ou uma serie de versiculos no culto?"): o botao "＋ roteiro" da Biblia.
// Monta um show com a selecao atual (com o modelo da Biblia) e o poe no FIM do roteiro, sem abrir nada e sem tocar no telao. O mesmo
// caminho do "Por no culto" das marcacoes (aliancaGaveta.porNoCulto): criar o show e por no culto sao 2 entradas do historico (o 1o
// Ctrl+Z tira do roteiro, o 2o apaga o show).
// Revisao 27/nov (02#3, 02#5): entra pela porta unica (aliancaPortaRoteiro: antes do rodape do Sirvo, sem abrir), um clique por vez
// (o segundo clique enquanto a Biblia monta e recusado) e nada volta calado: culto que mudou ou show que nao montou viram aviso.
// Cabine 30/nov: o mesmo caminho atende o "＋ Adicionar ao roteiro" do botao direito (versiculos e capitulo inteiro) e o Enter da busca
// da Biblia, que antes criavam o show logo depois do item aberto (no Louvor) e o abriam (aliancaBibliaRoteiroLogica explica). Com a
// Biblia no ar a gaveta volta ao versiculo do ar no fim (o proximo "avancar" anda a partir da selecao da gaveta).
// Revisao 30/nov (telao): o botao direito no numero do capitulo ja abre o capitulo e seleciona TODOS os versiculos (FreeShow) antes de o
// operador escolher qualquer coisa. Enquanto esse pedido esta em curso (menu aberto, conferencia, montagem) o andar da Biblia fica parado
// (`bibliaEmEspera`, Scripture.svelte) e, se o menu fecha sem o "＋" (Esc, clique fora, outro item), a gaveta volta ao versiculo do ar.
import { get } from "svelte/store"
import { uid } from "uid"
import { getActiveScripturesContent, getScriptureShow } from "../components/drawer/bible/scripture"
import { history } from "../components/helpers/history"
import { activeProject, activeScripture, contextActive, drawerTabsData, openScripture, scriptureHistory } from "../stores"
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

/**
 * Por que o pedido nao entrou, quando importa para quem chamou: "semCulto" e "ocupado" voltam antes de montar (a selecao nao foi tocada);
 * "mudou" = o operador fez uma selecao nova enquanto a Biblia montava (ela fica: nao e descartada pela volta ao versiculo do ar).
 * null = montou (entrando ou nao no roteiro) ou falhou no meio.
 */
type Recusa = "semCulto" | "ocupado" | "mudou" | null
type Resultado = { id: string | null; recusa: Recusa }

/** a selecao da gaveta no fim do roteiro (o botao "＋ roteiro", o Enter da busca e o "＋" dos versiculos). Sem parametro: o botao chama com o evento do clique */
export async function bibliaNoRoteiro(): Promise<string | null> {
    const r = await porNoRoteiro()
    // a selecao e a do operador: so volta ao versiculo do ar depois de montar com ela (recusado antes, ou trocada por ele no meio, fica)
    if (r.recusa === null) voltarAoNoAr()
    return r.id
}

async function porNoRoteiro(): Promise<Resultado> {
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        return { id: null, recusa: "semCulto" }
    }
    // clique repetido enquanto a Biblia monta: o primeiro pedido segue, este nao vira um segundo show
    if (montando) return { id: null, recusa: "ocupado" }
    montando = true
    try {
        return await montarEPor()
    } catch (erro) {
        falhaAlta("biblia-roteiro", erro)
        newToast("Não entrou no roteiro: a Bíblia falhou (veja a faixa de falha)")
        return { id: null, recusa: null }
    } finally {
        montando = false
    }
}

async function montarEPor(): Promise<Resultado> {
    const selecao = get(activeScripture).reference
    const conteudo = await getActiveScripturesContent()
    if (!conteudo?.[0]?.activeVerses?.[0]?.length) {
        newToast("selecione os versículos primeiro")
        return { id: null, recusa: null }
    }
    const projetoId = get(activeProject)!
    const show = await getScriptureShow(conteudo)
    if (!show) {
        falhaAlta("biblia-roteiro", "a Biblia nao montou o show dos versiculos selecionados")
        newToast("Não entrou no roteiro: não consegui montar os versículos")
        return { id: null, recusa: null }
    }
    // a Biblia le o livro e o capitulo da gaveta durante a montagem: outro clique nesse meio tempo misturaria duas passagens
    if (!mesmaReferencia(selecao, get(activeScripture).reference)) {
        newToast("Não entrou no roteiro: a seleção da Bíblia mudou enquanto montava. Clique de novo.")
        return { id: null, recusa: "mudou" }
    }
    // o culto pode ter mudado enquanto a Biblia montava
    const depois = motivoSemCulto()
    if (depois) {
        newToast(`Não entrou no roteiro: ${depois}`)
        return { id: null, recusa: null }
    }
    if (get(activeProject) !== projetoId) {
        newToast("Não entrou no roteiro: o culto aberto mudou enquanto a Bíblia montava. Clique de novo.")
        return { id: null, recusa: null }
    }

    const id = uid()
    const nome = show.name || "Bíblia"
    history({ id: "SHOWS", newData: { data: [{ id, show }], semLimpar: true }, location: { page: "show" } })
    gravarNoDisco(id)
    const r = porNoFimDoRoteiro([{ id, type: "show", name: nome }])
    // a porta ja disse o motivo; o show criado fica na biblioteca e isso tambem nao pode ser calado
    if (!r.entrou) newToast(`O show "${nome}" ficou só na biblioteca (Ctrl+Z apaga)`)
    return { id: r.entrou ? id : null, recusa: null }
}

// o numero do capitulo em que o botao direito foi dado (Scripture.svelte marca no `contextmenu`, antes do menu abrir). Pela marca e nao pelo
// capitulo ativo: com a Biblia por API o capitulo clicado ainda carrega quando o menu abre, e o ativo seria o anterior.
let capituloDoMenu: string | null = null

// o pedido do capitulo em curso: "menu" = o botao direito ja trocou a selecao pelo capitulo inteiro e o menu esta aberto; "acao" = o
// operador escolheu o "＋" (conferencia e montagem). `pedidoAtual` separa um botao direito novo de um pedido antigo que ainda termina.
let fase: "menu" | "acao" | null = null
let pedidoAtual = 0

/**
 * O andar da Biblia (setas, botoes, remoto) deve esperar? Sim enquanto o pedido do capitulo esta em curso: a selecao da gaveta e o capitulo
 * inteiro, e o avancar andaria a partir dela, mandando o capitulo SEGUINTE inteiro ao telao.
 */
export function bibliaEmEspera(): boolean {
    return fase !== null
}

/** o menu fechou: sem o "＋" escolhido (Esc, clique fora, outro item, ou o menu nem abriu), a gaveta volta ao versiculo do ar */
function menuFechou() {
    if (fase !== "menu") return
    fase = null
    capituloDoMenu = null
    voltarAoNoAr()
}

// o item do menu age ANTES de fechar (ContextItem: acao, depois closeContextMenu), entao o "＋" ja passou a fase para "acao" quando isto roda.
// O writable so avisa quando o valor muda; o menu que nem abriu e coberto em marcarCapituloDoMenu.
contextActive.subscribe((aberto) => {
    if (!aberto) menuFechou()
})

/** Scripture.svelte, no `contextmenu` da lista de capitulos (fase de captura, antes do FreeShow abrir o capitulo e do menu abrir) */
export function marcarCapituloDoMenu(capitulo: string | null) {
    capituloDoMenu = capitulo
    // fora de um numero o FreeShow nao troca a selecao
    if (!capitulo) return
    pedidoAtual++
    fase = "menu"
    // depois do evento inteiro: se o menu nao abriu (popup aberto, menu fechando), nada vai fecha-lo
    setTimeout(() => {
        if (!get(contextActive)) menuFechou()
    })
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
        // o menu dos versiculos aberto por cima do pedido do capitulo (o botao direito no capitulo ja selecionou todos): o mesmo fim do capitulo
        if (fase === "menu") {
            fase = "acao"
            selecaoDoCapitulo(pedidoAtual)
        } else void bibliaNoRoteiro()
        return true
    }
    const capitulo = capituloDoMenu
    capituloDoMenu = null
    if (!capitulo) {
        newToast("Clique com o botão direito em cima do número do capítulo")
        return true
    }
    fase = "acao"
    // lida na hora da conferencia (o querySelectorAll devolve a lista daquele momento)
    const gaveta = chamada.contextElem?.closest(".content")
    capituloNoRoteiro(capitulo, () => Array.from(gaveta?.querySelectorAll(".verses .verse") || []).map((v) => v.id), pedidoAtual)
    return true
}

/**
 * O capitulo inteiro. O botao direito ja abriu o capitulo e pediu o selectAll (FreeShow, Scripture.svelte); aqui o selectAll e refeito (cobre a
 * Biblia lenta) e, na volta do setTimeout (os reativos da gaveta ja rodaram), so segue se a selecao for o capitulo clicado inteiro.
 */
function capituloNoRoteiro(capitulo: string, naTela: () => string[], meu: number) {
    const acabar = (voltar: boolean) => fimDoPedido(meu, voltar)
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        // o botao direito no capitulo ja trocou a selecao
        return acabar(true)
    }
    triggerFunction("scripture_selectAll")
    setTimeout(() => {
        if (pedidoAtual !== meu) return
        const falta = faltaNoCapitulo({ capitulo, selecao: get(activeScripture).reference, naTela: naTela() })
        if (falta) {
            newToast(falta)
            return acabar(true)
        }
        selecaoDoCapitulo(meu)
    })
}

/** fim do pedido do capitulo: libera o andar e volta ao versiculo do ar. Um botao direito novo no meio e dono da gaveta: este nao mexe mais nela */
function fimDoPedido(meu: number, voltar: boolean) {
    if (pedidoAtual !== meu) return
    fase = null
    if (voltar) voltarAoNoAr()
}

/** monta a selecao do pedido do capitulo. So a selecao nova do operador fica; recusa antes de montar (culto que mudou, outro pedido montando) tambem volta ao ar */
function selecaoDoCapitulo(meu: number) {
    porNoRoteiro().then(
        (r) => fimDoPedido(meu, r.recusa !== "mudou"),
        () => fimDoPedido(meu, true)
    )
}
