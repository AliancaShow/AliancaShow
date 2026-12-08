// Leva E (E3): o lado DOM do "não empilhar textos" da troca cruzada (a regra está em aliancaCruzadoLogica.quemSomeDeVez). Só as caixas de texto
// do slide de UM SlideContent (o `grupo` que ele passa ao SlideItemTransition; o Overlay de metadados não entra): cada caixa que começa a sair
// (outrostart) se registra no grupo; as que já saíam de uma troca anterior ficam invisíveis na hora (o Svelte as tira do DOM quando a saída
// termina). Revisão: se o Svelte REAPROVEITAR uma caixa escondida (um {#if} que volta antes de a saída terminar), o introstart dela tira o
// `visibility` na hora: nunca fica texto escondido no ar.
import { quemSomeDeVez } from "./aliancaCruzadoLogica"

const saindoPorGrupo = new WeakMap<object, { el: HTMLElement; inicio: number }[]>()

export function caixaComecouASair(evento: Event, grupo: object | null | undefined): void {
    const el = (evento?.currentTarget || evento?.target) as HTMLElement | null
    if (!el || !grupo) return
    const agora = typeof performance !== "undefined" ? performance.now() : Date.now()
    const lista = (saindoPorGrupo.get(grupo) || []).filter((s) => s.el.isConnected && s.el !== el)
    for (const i of quemSomeDeVez(
        lista.map((s) => s.inicio),
        agora
    )) {
        const alvo = lista[i].el
        alvo.style.visibility = "hidden"
        alvo.addEventListener("introstart", () => reaproveitada(grupo, alvo), { once: true })
    }
    lista.push({ el, inicio: agora })
    saindoPorGrupo.set(grupo, lista)
    // a própria caixa que sai pode voltar (reaproveitada) antes de terminar: sai do registro
    el.addEventListener("introstart", () => reaproveitada(grupo, el), { once: true })
}

function reaproveitada(grupo: object, el: HTMLElement) {
    el.style.visibility = ""
    const lista = saindoPorGrupo.get(grupo)
    if (lista) saindoPorGrupo.set(
        grupo,
        lista.filter((s) => s.el !== el)
    )
}
