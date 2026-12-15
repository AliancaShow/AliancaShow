// Leva E (E3): o lado DOM do "não empilhar textos" da troca cruzada (a regra está em aliancaCruzadoLogica.quemSomeDeVez). Só as caixas de texto
// do slide de UM SlideContent (o `grupo` que ele passa ao SlideItemTransition; o Overlay de metadados não entra): cada caixa que começa a sair
// (outrostart) se registra no grupo; as que já saíam de uma troca anterior ficam invisíveis na hora (o Svelte as tira do DOM quando a saída
// termina). Revisão: se o Svelte REAPROVEITAR uma caixa escondida (um {#if} que volta antes de a saída terminar), o introstart dela tira o
// `visibility` na hora: nunca fica texto escondido no ar.
import { ajusteDoFade, FOLGA_DO_ALINHAMENTO, quemSomeDeVez } from "./aliancaCruzadoLogica"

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

// ---------------------------------------------------------------- leva K (fade da Bíblia)
// Recuo nunca calado (revisão M4): cada motivo vai uma vez para o console do app (o registro da sessão o guarda)
// 2ª revisão (M-A): e também ao processo principal (SlideContent liga com Main.LOG: o main faz console.info, e o main.log do registro de
// queda espelha os console.info que começam com "["), no máximo TETO_DE_AVISOS por sessão
const avisados = new Set<string>()
export const TETO_DE_AVISOS = 30
let paraORegistro: ((linha: string) => void) | null = null
let enviados = 0
export function avisosParaORegistro(enviar: ((linha: string) => void) | null): void {
    paraORegistro = enviar
}
export function avisarUmaVez(chave: string, mensagem: string): void {
    if (avisados.has(chave)) return
    avisados.add(chave)
    console.warn("[cruzado] " + mensagem)
    if (!paraORegistro || enviados > TETO_DE_AVISOS) return
    enviados++
    try {
        paraORegistro(enviados > TETO_DE_AVISOS ? `[cruzado] teto de ${TETO_DE_AVISOS} avisos na sessão: os próximos só no console da saída` : "[cruzado] " + mensagem)
    } catch {
        // o aviso nunca derruba a troca
    }
}

const animacaoDoSvelte = (el: HTMLElement, qual: "primeira" | "ultima" = "ultima"): Animation | null => {
    const lista = (el.getAnimations?.() || []).filter((a) => String((a as any).animationName || "").startsWith("__svelte_"))
    return (qual === "primeira" ? lista[0] : lista[lista.length - 1]) || null
}
const atrasoDe = (a: Animation) => Number(a.effect?.getTiming().delay) || 0

/**
 * O fade do novo começa no MESMO instante do fade do velho da vaga, mais a espera gravada (fadeInOffset, `espera`, revisão M3: ela é
 * respeitada, só se corrige o atraso da montagem). Só se ADIANTA a animação que começaria depois (aliancaCruzadoLogica.ajusteDoFade).
 * Devolve true se os dois ficaram alinhados (diferença <= FOLGA_DO_ALINHAMENTO); false = não dá para somar (quem chama volta ao normal).
 */
export function alinharComOVelho(novo: HTMLElement, velho: HTMLElement | null | undefined, espera = 0): boolean {
    if (!velho?.isConnected || velho.style.visibility === "hidden") return false
    const an = animacaoDoSvelte(novo)
    const av = animacaoDoSvelte(velho)
    if (!an || !av) {
        avisarUmaVez("sem-animacao-alinhar", "alinhar: camada sem a animação do Svelte (nova " + !!an + ", velha " + !!av + "); a vaga fica no normal")
        return false
    }
    // ainda sem início (as duas podem nascer antes do mesmo quadro): começam no quadro de agora
    const agora = Number(document.timeline.currentTime) || 0
    if (av.startTime === null) av.startTime = agora
    if (an.startTime === null) an.startTime = agora
    const inicioNovo = Number(an.startTime) + atrasoDe(an)
    const inicioVelho = Number(av.startTime) + atrasoDe(av) + (Number(espera) || 0)
    if (Math.abs(inicioNovo - inicioVelho) > FOLGA_DO_ALINHAMENTO) {
        avisarUmaVez("desalinhado", `alinhar: os fades começam ${Math.round(inicioNovo - inicioVelho)} ms fora (folga ${FOLGA_DO_ALINHAMENTO}); a vaga fica no normal`)
        return false
    }
    const ajuste = ajusteDoFade(inicioNovo, inicioVelho)
    if (ajuste.novo) an.startTime = Number(an.startTime) - ajuste.novo
    if (ajuste.velho) av.startTime = Number(av.startTime) - ajuste.velho
    return true
}

// a camada que ainda entrava e foi trocada (setas rápidas) some no quadro em que a próxima aparece, já na mesma opacidade
export function assumiu(el: HTMLElement): void {
    el.style.visibility = "hidden"
}

/**
 * A próxima (setas rápidas) segue o relógio REAL da anterior. O atraso negativo herdado é calculado na montagem, mas a animação só ganha
 * início no primeiro quadro, dezenas de ms depois (o tempo da montagem se perdia e a nova aparecia mais apagada). false = não achou as animações.
 */
export function herdarRelogio(novo: HTMLElement, anterior: HTMLElement): boolean {
    const an = animacaoDoSvelte(novo)
    const ap = animacaoDoSvelte(anterior, "primeira")
    if (!an || !ap) {
        avisarUmaVez("sem-animacao-herdar", "herdar: camada sem a animação do Svelte (nova " + !!an + ", anterior " + !!ap + "); a vaga fica no normal")
        return false
    }
    const agora = Number(document.timeline.currentTime) || 0
    if (ap.startTime === null) ap.startTime = agora
    an.startTime = Number(ap.startTime) + atrasoDe(ap) - atrasoDe(an)
    return true
}

/**
 * O Svelte tira a camada do DOM pelo relógio DELE (performance.now() na criação da transição + atraso + duração), mas a animação CSS só ganha
 * início no quadro seguinte: a que sai ainda estava a 13-17 % quando sumia, e a nova, que segue o relógio da que sai, ficava sozinha nesse
 * quadro (o "piscar" das setas rápidas). Chamado no introstart/outrostart (mesmo instante em que o Svelte marca o início dele): a animação CSS
 * passa a começar nesse mesmo instante.
 */
export function noRelogioDoSvelte(el: HTMLElement): void {
    const a = animacaoDoSvelte(el)
    if (a && a.startTime === null) a.startTime = performance.now()
}

/**
 * Revisão M5: a camada que ainda entrava começa a sair (vem outra). Com atraso na saída (o do autosize), o "fill: both" da saída do Svelte a
 * CONGELA na opacidade daquele instante enquanto o velho continua caindo: a soma afunda até a próxima assumir. Com "forwards" a entrada dela
 * segue andando durante o atraso.
 */
export function seguirEntrandoNaEspera(el: HTMLElement): void {
    animacaoDoSvelte(el)?.effect?.updateTiming({ fill: "forwards" })
}

// ---------------------------------------------------------------- a caixa da vaga
// O velho e o novo de uma caixa do slide somam dentro de uma caixa isolada (o plus-lighter não soma com o que está por baixo). Ela é criada
// aqui, fora do Svelte, logo depois da âncora do item (SlideContent): um elemento do Svelte em volta do {#key} seria removido com o item
// (limpar, slide com menos caixas) e levaria na hora as camadas que ainda saem. A caixa sai sozinha quando fica vazia. Revisão B1: o
// plus-lighter e o isolamento só valem DURANTE a troca: com uma camada só na caixa os dois saem (com eles o backdrop-filter do modelo, "Blur
// box" e "Faded", não enxergaria o que está atrás)
export type VagaComCaixa = { ancora?: HTMLElement | null; caixa?: HTMLElement | null; isolar?: boolean }

export function ancoraDaVaga(node: HTMLElement, parametros: { vaga: VagaComCaixa; isolar: boolean }) {
    let atual = parametros
    // D1: o `isolar` vale para as PRÓXIMAS somas; uma caixa com troca em curso não muda no meio
    const ligar = (p: typeof parametros) => {
        atual = p
        p.vaga.ancora = node
        p.vaga.isolar = p.isolar
    }
    ligar(parametros)
    return {
        update: ligar,
        destroy() {
            if (atual.vaga.ancora === node) atual.vaga.ancora = null
        }
    }
}

/** uma camada só (ou nenhuma) na caixa: sem soma, sem isolamento; vazia: a caixa sai */
function arrumarCaixa(caixa: HTMLElement, vaga: VagaComCaixa): void {
    if (!caixa.firstChild) {
        caixa.remove()
        if (vaga.caixa === caixa) vaga.caixa = null
        return
    }
    if (caixa.children.length > 1) return
    const unica = caixa.children[0] as HTMLElement | undefined
    if (unica) unica.style.mixBlendMode = ""
    caixa.style.isolation = ""
}

export function caixaDaVaga(vaga: VagaComCaixa): HTMLElement | null {
    const ancora = vaga.ancora
    if (!ancora?.isConnected) return null
    const caixa = vaga.caixa
    if (caixa?.isConnected && caixa.previousSibling === ancora) return caixa
    // a primeira, ou a anterior ficou para trás (o item saiu e voltou): uma nova logo depois da âncora; a velha sai sozinha quando esvaziar
    const nova = ancora.ownerDocument.createElement("div")
    nova.className = "cruzado"
    nova.style.cssText = "position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none;"
    ancora.after(nova)
    const observador = new MutationObserver(() => {
        arrumarCaixa(nova, vaga)
        if (!nova.isConnected && !nova.firstChild) observador.disconnect()
    })
    observador.observe(nova, { childList: true })
    vaga.caixa = nova
    return nova
}

const temQuadroEmbutido = (el: HTMLElement) => !!el.querySelector?.("iframe, webview")

/**
 * A camada vai para a caixa da vaga no mesmo instante em que nasce (introstart) ou começa a sair (outrostart), antes de o navegador começar a
 * animação dela (mover depois reiniciaria o fade). A que sai vai para baixo (é a mais velha); a que entra, para cima. D4: camada com iframe ou
 * webview (item Site) nunca é movida (mover recarrega a página) e fica fora da soma. Devolve se a camada está na caixa.
 */
export function levarParaAVaga(el: HTMLElement, vaga: VagaComCaixa | null | undefined, saindo = false): boolean {
    if (!vaga) return false
    if (vaga.caixa && el.parentElement === vaga.caixa) return true
    if (el.parentElement?.classList.contains("cruzado")) return false
    // 2ª revisão D4: item com mix-blend-mode próprio não entra numa caixa (ela pode estar isolada por uma soma em curso)
    if (vaga.isolar === false) return false
    if (temQuadroEmbutido(el)) {
        avisarUmaVez("iframe", "camada com iframe/webview fica fora da caixa da vaga (não soma)")
        return false
    }
    const caixa = caixaDaVaga(vaga)
    if (!caixa) {
        avisarUmaVez("sem-ancora", "vaga sem âncora ligada: a camada fica fora da caixa (não soma)")
        return false
    }
    if (saindo) caixa.insertBefore(el, caixa.firstChild)
    else caixa.appendChild(el)
    return true
}

/**
 * A camada que entra SOMA com o que já está na caixa (plus-lighter numa caixa isolada). Nunca fora da caixa (revisão M4). Revisão M1: na
 * caixa ficam visíveis no máximo DUAS camadas (a que entra e a que sai); qualquer outra visível some (o "não empilhar" da E3). Devolve se somou.
 */
export function somarNaCaixa(el: HTMLElement, vaga: VagaComCaixa, saindo: HTMLElement | null | undefined): boolean {
    const caixa = vaga.caixa
    if (!caixa || el.parentElement !== caixa || vaga.isolar === false) {
        el.style.mixBlendMode = ""
        avisarUmaVez("somar-fora", "somar pedido para camada fora da caixa isolada: fica no normal")
        return false
    }
    // 2ª revisão D3: a que sai tem de estar na MESMA caixa (âncora recriada ou camada que ficou fora: não soma)
    if (!saindo || saindo.parentElement !== caixa) {
        el.style.mixBlendMode = ""
        avisarUmaVez("saindo-fora", "a camada que sai não está na mesma caixa: fica no normal")
        return false
    }
    for (const outra of Array.from(caixa.children) as HTMLElement[]) {
        if (outra !== el && outra !== saindo && outra.style.visibility !== "hidden") outra.style.visibility = "hidden"
    }
    caixa.style.isolation = "isolate"
    el.style.mixBlendMode = "plus-lighter"
    return true
}
