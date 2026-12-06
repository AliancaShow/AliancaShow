// Leva E (E3): o lado DOM do "não empilhar textos" da troca cruzada (a regra está em aliancaCruzadoLogica.quemSomeDeVez). Cada caixa que começa
// a sair (outrostart do OutputTransition) se registra pela camada (o elemento pai); as que já saíam de uma troca anterior ficam invisíveis na
// hora (o Svelte as tira do DOM quando a saída termina, como sempre).
import { quemSomeDeVez } from "./aliancaCruzadoLogica"

const saindoPorCamada = new WeakMap<Element, { el: HTMLElement; inicio: number }[]>()

export function caixaComecouASair(evento: Event): void {
    const el = (evento?.currentTarget || evento?.target) as HTMLElement | null
    const camada = el?.parentElement
    if (!el || !camada) return
    const agora = typeof performance !== "undefined" ? performance.now() : Date.now()
    const lista = (saindoPorCamada.get(camada) || []).filter((s) => s.el.isConnected && s.el !== el)
    for (const i of quemSomeDeVez(
        lista.map((s) => s.inicio),
        agora
    ))
        lista[i].el.style.visibility = "hidden"
    lista.push({ el, inicio: agora })
    saindoPorCamada.set(camada, lista)
}
