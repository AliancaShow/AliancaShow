import { get } from "svelte/store"
import { currentWindow } from "../stores"
import { falhaAlta } from "./aliancaFalha"

// ----- AliançaShow · leiaute v2: a pele Luz de Projeção, só na janela principal -----
//
// O CSS do tema Luz de Projeção mora em public/luz.css e só casa sob `body[data-tema="luz"]`. Só a janela PRINCIPAL carrega o arquivo e
// escreve o atributo: saída, miniatura e exportação nunca rodam startupMain, então carregam só public/global.css (a base, idêntica à da
// âncora) e ficam exatamente como eram. Uma aparência só (escuro): não há tema claro, interruptor de desfoque nem flag.
//
// Revisão 27/nov ("aprovo css-base"): antes a pele morava dentro do global.css, que toda janela carrega; mexer nela pedia aprovo do fecho.
// O <link> entra logo DEPOIS do global.css (mesma posição na cascata de antes, antes do CSS dos componentes). Não pisca: a janela principal
// nasce escondida e só aparece depois da partida.

const ID_LINK = "alianca-pele-luz"
let iniciado = false

/** põe o <link> de public/luz.css logo depois do global.css (uma vez); se o arquivo não carregar, falha alta */
export function carregarPeleLuz() {
    if (typeof document === "undefined" || !document.head) return
    if (document.getElementById(ID_LINK)) return
    const link = document.createElement("link")
    link.id = ID_LINK
    link.rel = "stylesheet"
    link.href = "./luz.css"
    link.onerror = () => falhaAlta("pele-luz", "public/luz.css não carregou: a janela principal ficou sem a pele Luz")
    const base = document.querySelector('link[rel="stylesheet"][href$="global.css"]')
    if (base?.parentNode) base.parentNode.insertBefore(link, base.nextSibling)
    else document.head.appendChild(link)
}

export function aplicarTemaAlianca() {
    const body = typeof document !== "undefined" ? document.body : null
    if (!body) return
    carregarPeleLuz()
    if (body.dataset.tema !== "luz") body.dataset.tema = "luz"
}

/** Chamada no COMEÇO de `startupMain` (só a janela principal passa por lá). Nada assina store no nível do módulo. */
export function iniciarTemaAlianca() {
    if (get(currentWindow)) return // saída, pdf e afins: nada
    if (iniciado) return
    iniciado = true
    try {
        aplicarTemaAlianca()
    } catch (erro) {
        falhaAlta("visual-tema", erro)
    }
}

/** Só para testes. */
export function _reiniciarTemaAlianca() {
    iniciado = false
}
