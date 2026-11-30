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
// (`bibliaEmEspera`, Scripture.svelte) e, se o menu fecha sem o "＋" (Esc, clique fora), a gaveta volta ao versiculo do ar.
// Revisao 30/nov (2a): so volta se o operador nao escolheu outra coisa (versiculo, outro capitulo, "Selecionar tudo", "Mostrar agora"),
// e um vigia de 10 s cancela a montagem que a Biblia nunca responde (senao o andar da Biblia ficava parado o resto do culto).
import { get } from "svelte/store"
import { uid } from "uid"
import { getActiveScripturesContent, getScriptureShow } from "../components/drawer/bible/scripture"
import { history } from "../components/helpers/history"
import { activeProject, activeScripture, activeTriggerFunction, contextActive, drawerTabsData, openScripture, scriptureHistory } from "../stores"
import { newToast, triggerFunction } from "./common"
import { classeDoMenu, faltaNoCapitulo, mesmaReferencia, pedidoDaBibliaNoMenu, voltaParaONoAr, type RefDaGaveta } from "./aliancaBibliaRoteiroLogica"
import { bibliaNaSaidaDeLeitura } from "./aliancaBibliaSetas"
import { falhaAlta } from "./aliancaFalha"
import { motivoSemCulto } from "./aliancaGaveta"
import { gravarNoDisco } from "./aliancaGravarShow"
import { porNoFimDoRoteiro } from "./aliancaPortaRoteiro"

// o pedido que a Biblia esta montando (0 = nenhum). Numerado: o vigia cancela um pedido preso e a resposta atrasada dele nao age mais
let montagemViva = 0
let montagens = 0
/** quanto a montagem (getActiveScripturesContent + getScriptureShow) pode demorar antes de o vigia cancelar o pedido */
export const PRAZO_DA_MONTAGEM_MS = 10_000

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
    if (montagemViva) return { id: null, recusa: "ocupado" }
    const minha = ++montagens
    montagemViva = minha
    const selecao = get(activeScripture).reference
    let vigia: ReturnType<typeof setTimeout> | undefined
    // revisao 30/nov (vigia): a Biblia por API que nunca responde prendia o pedido (e o andar da Biblia, bibliaEmEspera) pelo resto do culto
    const prazo = new Promise<Resultado>((fim) => {
        vigia = setTimeout(() => {
            if (montagemViva !== minha) return
            montagemViva = 0
            falhaAlta("biblia-roteiro", `a Biblia nao respondeu em ${PRAZO_DA_MONTAGEM_MS / 1000} s (pedido cancelado)`)
            newToast("Não entrou no roteiro: a Bíblia não respondeu. As setas da Bíblia voltaram a andar; tente de novo.")
            // a selecao trocada pelo operador nesse meio tempo fica (como no "mudou" da montagem)
            fim({ id: null, recusa: mesmaReferencia(selecao, get(activeScripture).reference) ? null : "mudou" })
        }, PRAZO_DA_MONTAGEM_MS)
    })
    try {
        return await Promise.race([montarEPor(minha, selecao), prazo])
    } catch (erro) {
        falhaAlta("biblia-roteiro", erro)
        newToast("Não entrou no roteiro: a Bíblia falhou (veja a faixa de falha)")
        return { id: null, recusa: null }
    } finally {
        clearTimeout(vigia)
        if (montagemViva === minha) montagemViva = 0
    }
}

async function montarEPor(minha: number, selecao: RefDaGaveta | undefined): Promise<Resultado> {
    // o vigia ja cancelou este pedido: a resposta atrasada da Biblia nao vira show nem entra no roteiro
    const cancelado = () => montagemViva !== minha
    const conteudo = await getActiveScripturesContent()
    if (cancelado()) return { id: null, recusa: null }
    if (!conteudo?.[0]?.activeVerses?.[0]?.length) {
        newToast("selecione os versículos primeiro")
        return { id: null, recusa: null }
    }
    const projetoId = get(activeProject)!
    const show = await getScriptureShow(conteudo)
    if (cancelado()) return { id: null, recusa: null }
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
// "decidindo" = o menu fechou sem o "＋" e falta um tique para saber se o operador escolheu outra coisa (o andar segue parado ate la).
let fase: "menu" | "decidindo" | "acao" | null = null
let pedidoAtual = 0
// a gaveta do botao direito (para ler os versiculos na tela na hora de decidir) e se o operador escolheu outro item no menu aberto
let gavetaDoMenu: ParentNode | null = null
let escolheuNoMenu = false

/**
 * O andar da Biblia (setas, botoes, remoto) deve esperar? Sim enquanto o pedido do capitulo esta em curso: a selecao da gaveta e o capitulo
 * inteiro, e o avancar andaria a partir dela, mandando o capitulo SEGUINTE inteiro ao telao.
 */
export function bibliaEmEspera(): boolean {
    return fase !== null
}

/**
 * O menu fechou sem o "＋" (Esc, clique fora, outro item, ou o menu nem abriu). Revisao 30/nov (2a): o clique que fecha o menu pode ser a
 * escolha do operador (o versiculo 5:3 na gaveta, outro capitulo, "Selecionar tudo", "Mostrar agora"); o clique do versiculo troca a selecao
 * ANTES de o window fechar o menu. Voltar ao ar por cima disso perdia a escolha (e, no duplo clique, reabria 3:16 depois de 5:3 ir ao ar).
 * Entao: um tique depois (o activeReference chega ao activeScripture, o playScripture comeca) so volta ao ar se o operador nao escolheu
 * nada no menu E a selecao ainda e o capitulo inteiro do botao direito. Ate decidir, o andar segue parado.
 */
function menuFechou() {
    if (fase !== "menu") return
    fase = "decidindo"
    const meu = pedidoAtual
    const capitulo = capituloDoMenu
    capituloDoMenu = null
    setTimeout(() => {
        if (pedidoAtual !== meu || fase !== "decidindo") return
        fase = null
        if (escolheuNoMenu || !capitulo) return
        const naTela = Array.from(gavetaDoMenu?.querySelectorAll(".verses .verse") || []).map((v) => v.id)
        // so o capitulo inteiro do botao direito volta; qualquer outra selecao (versiculo, outro capitulo, capitulo ainda carregando) fica
        if (faltaNoCapitulo({ capitulo, selecao: get(activeScripture).reference, naTela })) return
        voltarAoNoAr()
    })
}

// o item do menu age ANTES de fechar (ContextItem: acao, depois closeContextMenu), entao o "＋" ja passou a fase para "acao" quando isto roda.
// O writable so avisa quando o valor muda; o menu que nem abriu e coberto em marcarCapituloDoMenu.
contextActive.subscribe((aberto) => {
    if (!aberto) menuFechou()
})

// "Selecionar tudo" (menu dos versiculos, Ctrl+A) chega como scripture_selectAll: e escolha do operador, mesmo sendo o capitulo inteiro
activeTriggerFunction.subscribe((id) => {
    if (id === "scripture_selectAll" && fase === "menu") escolheuNoMenu = true
})

/**
 * Scripture.svelte, no `contextmenu` da lista de capitulos (fase de captura, antes do FreeShow abrir o capitulo e do menu abrir). `lista` e o
 * elemento da lista de capitulos: a decisao do fecho le os versiculos da gaveta dele.
 */
export function marcarCapituloDoMenu(capitulo: string | null, lista?: { closest(seletor: string): ParentNode | null } | null) {
    capituloDoMenu = capitulo
    // fora de um numero o FreeShow nao troca a selecao
    if (!capitulo) return
    pedidoAtual++
    fase = "menu"
    escolheuNoMenu = false
    gavetaDoMenu = lista?.closest(".content") || null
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
    const classe = classeDoMenu(chamada.contextElem?.classList)
    const pedido = pedidoDaBibliaNoMenu(chamada.id, classe)
    if (!pedido) {
        // outro item da Biblia ("Mostrar agora") com o pedido do capitulo aberto: e escolha do operador, o fecho do menu nao volta ao ar
        if (fase === "menu" && classe.startsWith("#scripture")) escolheuNoMenu = true
        return false
    }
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
