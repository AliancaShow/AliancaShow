// Leva E (E3): o lado DOM do "não empilhar textos" da troca cruzada (a regra está em aliancaCruzadoLogica.quemSomeDeVez). Só as caixas de texto
// do slide de UM SlideContent (o `grupo` que ele passa ao SlideItemTransition; o Overlay de metadados não entra): cada caixa que começa a sair
// (outrostart) se registra no grupo; as que já saíam de uma troca anterior ficam invisíveis na hora (o Svelte as tira do DOM quando a saída
// termina). Revisão: se o Svelte REAPROVEITAR uma caixa escondida (um {#if} que volta antes de a saída terminar), o introstart dela tira o
// `visibility` na hora: nunca fica texto escondido no ar.
import { ajusteDoFade, quemSomeDeVez } from "./aliancaCruzadoLogica"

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

// Leva K (fade da Bíblia): o fade do novo começa no MESMO instante do fade do velho da vaga (as animações CSS que o Svelte criou, ajustadas
// pela Web Animations API: só se ADIANTA a que começaria depois, aliancaCruzadoLogica.ajusteDoFade). Com o plus-lighter, a soma fica 1.
const animacaoDoSvelte = (el: HTMLElement): Animation | null => {
    const lista = (el.getAnimations?.() || []).filter((a) => String((a as any).animationName || "").startsWith("__svelte_"))
    return lista[lista.length - 1] || null
}
const atrasoDe = (a: Animation) => Number(a.effect?.getTiming().delay) || 0

export function alinharComOVelho(novo: HTMLElement, velho: HTMLElement | null | undefined): void {
    if (!velho?.isConnected || velho.style.visibility === "hidden") return
    const an = animacaoDoSvelte(novo)
    const av = animacaoDoSvelte(velho)
    if (!an || !av) return
    // ainda sem início (as duas podem nascer antes do mesmo quadro): começam no quadro de agora
    const agora = Number(document.timeline.currentTime) || 0
    if (av.startTime === null) av.startTime = agora
    if (an.startTime === null) an.startTime = agora
    const ajuste = ajusteDoFade(Number(an.startTime) + atrasoDe(an), Number(av.startTime) + atrasoDe(av))
    if (ajuste.novo) an.startTime = Number(an.startTime) - ajuste.novo
    if (ajuste.velho) av.startTime = Number(av.startTime) - ajuste.velho
}

// Leva K: a camada que ainda entrava e foi trocada (setas rápidas) some no quadro em que a próxima aparece, já na mesma opacidade
export function assumiu(el: HTMLElement): void {
    el.style.visibility = "hidden"
}

// Leva K: a próxima (setas rápidas) segue o relógio REAL da anterior. O atraso negativo herdado é calculado na montagem, mas a animação só
// ganha início no primeiro quadro, dezenas de ms depois (o tempo da montagem se perdia e a nova aparecia mais apagada: o rodapé piscava)
export function herdarRelogio(novo: HTMLElement, anterior: HTMLElement): void {
    const doSvelte = (el: HTMLElement) => (el.getAnimations?.() || []).filter((a) => String((a as any).animationName || "").startsWith("__svelte_"))
    const an = doSvelte(novo).pop()
    const ap = doSvelte(anterior)[0]
    if (!an || !ap) return
    const agora = Number(document.timeline.currentTime) || 0
    if (ap.startTime === null) ap.startTime = agora
    an.startTime = Number(ap.startTime) + atrasoDe(ap) - atrasoDe(an)
}

// Leva K: a CAIXA da vaga, onde o velho e o novo da mesma caixa do slide somam (isolada: o plus-lighter não soma com o que está por baixo). Ela é
// criada aqui, fora do Svelte, logo depois da âncora do item (SlideContent): se fosse um elemento do Svelte em volta do {#key}, ele seria
// removido junto com o item (limpar, slide com menos caixas) e levaria na hora as camadas que ainda estão saindo. Assim a caixa só sai quando
// fica vazia (o Svelte tira cada camada no fim da saída dela)
type VagaComCaixa = { ancora?: HTMLElement | null; caixa?: HTMLElement | null; isolar?: boolean }

export function ancoraDaVaga(node: HTMLElement, parametros: { vaga: VagaComCaixa; isolar: boolean }) {
    let atual = parametros
    const ligar = (p: typeof parametros) => {
        atual = p
        p.vaga.ancora = node
        p.vaga.isolar = p.isolar
        if (p.vaga.caixa?.isConnected && p.vaga.caixa.previousSibling === node) p.vaga.caixa.style.isolation = p.isolar ? "isolate" : ""
    }
    ligar(parametros)
    return {
        update: ligar,
        destroy() {
            if (atual.vaga.ancora === node) atual.vaga.ancora = null
        }
    }
}

function caixaDaVaga(vaga: VagaComCaixa): HTMLElement | null {
    const ancora = vaga.ancora
    if (!ancora?.isConnected) return null
    let caixa = vaga.caixa
    if (caixa?.isConnected && caixa.previousSibling === ancora) return caixa
    // a primeira, ou a anterior ficou para trás (o item saiu e voltou): uma nova logo depois da âncora; a velha sai sozinha quando esvaziar
    const nova = document.createElement("div")
    nova.className = "cruzado"
    nova.style.cssText = "position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none;"
    nova.style.isolation = vaga.isolar === false ? "" : "isolate"
    ancora.after(nova)
    new MutationObserver((_, observador) => {
        if (nova.firstChild) return
        observador.disconnect()
        nova.remove()
        if (vaga.caixa === nova) vaga.caixa = null
    }).observe(nova, { childList: true })
    vaga.caixa = caixa = nova
    return caixa
}

// a camada vai para a caixa da vaga no mesmo instante em que nasce (introstart) ou começa a sair (outrostart), antes de o navegador começar a
// animação dela (mover depois reiniciaria o fade). A que sai vai para baixo (é a mais velha); a que entra, para cima
export function levarParaAVaga(el: HTMLElement, vaga: VagaComCaixa | null | undefined, saindo = false): void {
    if (!vaga || el.parentElement?.classList.contains("cruzado")) return
    const caixa = caixaDaVaga(vaga)
    if (!caixa) return
    if (saindo) caixa.insertBefore(el, caixa.firstChild)
    else caixa.appendChild(el)
}
