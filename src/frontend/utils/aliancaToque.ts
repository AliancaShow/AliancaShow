// Fatia 2: as duas travas de gesto ligadas na janela principal (a conta e de aliancaToqueLogica.ts). Chamada uma vez por `AliancaTela`.
// Nada aqui escreve em `outputs`. Fora da janela principal nao e chamada (a janela de saida nao monta `AliancaTela`).
import { get } from "svelte/store"
import { activeEdit, activePopup, contextActive, quickSearchActive, selected, topContextActive } from "../stores"
import { dividirAberto } from "./aliancaDividir"
import { falhaAlta } from "./aliancaFalha"
import { listaAberta } from "./aliancaGavetaEstado"
import { arAutorizado } from "./aliancaGavetaToque"
import { emEditar, tela, telaAtual } from "./aliancaTela"
import { avisar } from "./aliancaAvisos"
import { CHAVE_DICA_ESC, DICA_ESC, DICA_ESC_JANELA_MS } from "./aliancaCampoTeclasLogica"
import { chaveDoClique, criarEscSeguro, travaDoClique, criarRepeticao, escEngolidoPorRepeticao } from "./aliancaToqueLogica"

const esc = criarEscSeguro()
const repeticao = criarRepeticao<Element>()

/** Os popovers do leiaute chamam isto quando um Esc os FECHA (menu do app, pilulas, bloco, seletor). */
export function escFechou(pagina = false): void {
    esc.fechou(performance.now(), pagina)
    dicaDoEsc()
}

let ultimaDica = -Infinity
/**
 * Cabine 6 (Andre, 23/nov): o 1o Esc so soltou o cursor ou fechou uma camada; a linha de avisos (no pe do leiaute, nada flutua) diz que o
 * proximo Esc limpa o telao. Info: some sozinha. So em Mostrar (em Editar/Preparar o Esc nao limpa o telao da mesma forma).
 */
export function dicaDoEsc(): void {
    const agora = performance.now()
    if (agora - ultimaDica < DICA_ESC_JANELA_MS || telaAtual() !== "mostrar") return
    ultimaDica = agora
    avisar(DICA_ESC, "info", CHAVE_DICA_ESC)
}

/** o campo de texto com foco (um Esc o tira do foco) */
function campoComFoco(): boolean {
    const a = document.activeElement as HTMLElement | null
    if (!a || a === document.body) return false
    return a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)
}

/**
 * O menu "+ Caixa" (ItemAddMenu) fecha no proprio Esc, mas nao pode importar esta trava (a janela de saida importa o ItemAddMenu): a trava o ve no DOM.
 * Ele sai do DOM so depois do fade de fechar, entao no instante deste Esc ele ainda esta la.
 */
const menuDeItensAberto = (): boolean => !!document.querySelector?.('[data-acao="editar-adicionar-item"] .addMenu')

/** algo que ESTE Esc vai fechar ou desselecionar (olhado ANTES dos outros ouvintes) */
function algoParaFechar(): boolean {
    // em Editar o Esc tambem desseleciona a caixa do slide (imagem, forma, caixa arrastada): `clearAll` o sabe, a trava tambem tem de saber
    return !!(get(activePopup) || get(quickSearchActive) || get(contextActive) || get(topContextActive) || get(selected)?.id || campoComFoco() || (emEditar() && (get(activeEdit)?.items?.length || menuDeItensAberto())))
}

/**
 * Em Editar, a vista Dividir e a lista das marcacoes fecham com Esc. O Esc dessas vistas nao pode ser o mesmo que limpa o telao (`clearAll` nao as conhece):
 * um toque = uma coisa. So quando nada mais esta aberto que o Esc fecharia antes (popup, menu, busca, selecao, campo com foco).
 */
function vistaDeEditarParaFechar(): "dividir" | "lista" | null {
    if (!emEditar() || get(activePopup) || get(quickSearchActive) || get(contextActive) || get(topContextActive) || get(selected)?.id || campoComFoco()) return null
    if (get(dividirAberto)) return "dividir"
    if (get(listaAberta)) return "lista"
    return null
}

/** dentro da janela, uma lista aberta, o seletor de cor ou um <select> aberto: o Esc fecha so isso, a janela fica */
const CAMADA_NA_JANELA = '.popup [aria-expanded="true"], .popup .picker:not(.alwaysVisible) > .pickerContent, .popup select:open'

/**
 * Leva 48 (Andre, 28/dez): janela aberta com o cursor num campo pedia 3 Esc (um soltava o cursor, o seguinte caia na espera de 700 ms, o terceiro
 * fechava). Agora o cursor sai aqui, antes do atalho (shortcuts.ts), e o mesmo Esc fecha a janela. Soltar o cursor grava o campo, como antes.
 * A espera existe para proteger o telao, e com janela aberta o Esc nao chega a ele: por isso so vale DEPOIS que a janela fechou, e sempre inteira.
 */
function escNaJanela(agora: number): void {
    esc.fechou(agora, true)
    dicaDoEsc()
    const foco = document.activeElement as HTMLElement | null
    if (get(quickSearchActive) || get(contextActive) || get(topContextActive)) return
    if (document.querySelector(CAMADA_NA_JANELA)) {
        // o seletor de cor some da tela ao fechar e levava o foco junto: o atalho achava que nao havia campo e fechava a janela no mesmo Esc
        foco?.closest?.<HTMLElement>('[id^="picker_"]')?.focus()
        return
    }
    if (foco && foco !== document.body) foco.blur?.()
}

function aoEsc(e: KeyboardEvent) {
    try {
        if (e.key !== "Escape") return
        const agora = performance.now()
        if (get(activePopup) && !escEngolidoPorRepeticao(e)) return escNaJanela(agora)
        if (escEngolidoPorRepeticao(e) || esc.segura(agora)) {
            // dentro da espera (ou tecla segurada): o Esc nao faz NADA (nem limpa o telao, nem fecha outra coisa)
            e.preventDefault()
            e.stopImmediatePropagation()
            e.stopPropagation()
            return
        }
        const vista = vistaDeEditarParaFechar()
        if (vista) {
            // fecha aqui mesmo e engole este Esc: o Preview nao chega a agendar o `clearAll`; o proximo espera os 700 ms
            if (vista === "dividir") dividirAberto.set(null)
            else listaAberta.set(false)
            esc.fechou(agora)
            e.preventDefault()
            e.stopImmediatePropagation()
            e.stopPropagation()
            return
        }
        // a dica so quando este Esc NAO limpa o telao: campo com foco ou camada aberta (a selecao de slide sai junto com o telao: sem dica)
        const soSolta = campoComFoco() || !!(get(activePopup) || get(quickSearchActive) || get(contextActive) || get(topContextActive))
        if (algoParaFechar()) esc.fechou(agora)
        if (soSolta) dicaDoEsc()
    } catch (erro) {
        falhaAlta("esc-seguro", erro)
    }
}

/**
 * onde um duplo clique nao faz nada em Mostrar: um .context do centro (a grade de slides), da biblioteca e do roteiro (fatia 6: o duplo clique do FreeShow
 * que mandava ao ar ou punha no roteiro some; o clique so seleciona e ir ao ar e ▶, Ctrl+Enter ou o botao direito).
 */
const ITEM_DO_CENTRO = '[data-regiao="centro"] .context, [data-regiao="biblioteca"] .context, [data-regiao="roteiro"] .context'
/** Andre, 25/nov ("soltar a Biblia mais rapido"): o duplo clique no versiculo da Biblia passa (vai ao ar em Mostrar) */
const VERSICULO_2_CLIQUES = '[data-regiao="biblioteca"] .verse'
/** campos de texto continuam recebendo o duplo clique (selecionar palavra, renomear) */
const CAMPO = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]'

const ponto = (e: MouseEvent) => ({ x: e.clientX, y: e.clientY })

/**
 * O mousedown de um item que seleciona sozinho (versiculo) pergunta antes: se o clique que vem em seguida vai ser engolido, a selecao nao anda,
 * senao a lista mostraria um item e o telao ficaria no outro (revisao da fatia 2, achado 4). Nao registra nada.
 */
export function cliqueVaiSerEngolido(e: MouseEvent): boolean {
    try {
        if (get(tela) !== "mostrar") return false
        const alvo = e.target instanceof Element ? e.target : null
        const chave = alvo ? chaveDoClique(alvo) : null
        return !!chave && repeticao.vaiEngolir(chave, performance.now(), ponto(e), travaDoClique(alvo!))
    } catch (erro) {
        falhaAlta("clique-repetido", erro)
        return false
    }
}

function aoClique(e: MouseEvent) {
    try {
        // so em Mostrar: em Editar o duplo clique e gesto de editar (marcar, renomear)
        if (get(tela) !== "mostrar") return
        // o clique sintetico do "Mostrar agora" e um gesto deliberado (a repeticao dele e engolida em aliancaGavetaToque, nao aqui)
        if (arAutorizado()) return
        const alvo = e.target instanceof Element ? e.target : null
        if (!alvo) return
        // duplo clique no slide de Mostrar: NAO faz nada (decisao do Andre: "gente clica 2x e o video dispara 2x"). Na biblioteca e no roteiro (fatia 6) vale
        // a mesma regra; fora o duplo clique, o clique repetido (< 700 ms no mesmo item) tambem e engolido.
        if (e.type === "dblclick") {
            if (!alvo.closest(ITEM_DO_CENTRO) || alvo.closest(CAMPO)) return
            // Andre, 25/nov: o duplo clique no VERSICULO da Biblia vai ao ar (Scripture.svelte, duploNoVersiculo); o resto segue engolido
            if (alvo.closest(VERSICULO_2_CLIQUES)) return
            e.preventDefault()
            e.stopImmediatePropagation()
            e.stopPropagation()
            return
        }
        // a chave e o clicavel mais interno (botao, slide, versiculo...), nao o conteiner; controles de transporte ficam de fora
        const chave = chaveDoClique(alvo)
        if (!chave) return
        if (repeticao.engole(chave, performance.now(), ponto(e), travaDoClique(alvo))) {
            e.preventDefault()
            e.stopImmediatePropagation()
            e.stopPropagation()
        }
    } catch (erro) {
        falhaAlta("clique-repetido", erro)
    }
}

let ligado = false
export function ligarTravasDeToque(): () => void {
    if (ligado || typeof window === "undefined") return () => {}
    ligado = true
    window.addEventListener("keydown", aoEsc, true)
    window.addEventListener("click", aoClique, true)
    window.addEventListener("dblclick", aoClique, true)
    return () => {
        ligado = false
        window.removeEventListener("keydown", aoEsc, true)
        window.removeEventListener("click", aoClique, true)
        window.removeEventListener("dblclick", aoClique, true)
    }
}
