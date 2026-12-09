<script lang="ts">
    import { uid } from "uid"
    import type { Item, Transition } from "../../../../types/Show"
    import { currentWindow, scriptureSettings, templates } from "../../../stores"
    import { clone } from "../../helpers/array"
    import { getStyleTemplate, slideHasAutoSizeItem } from "../../helpers/output"
    import OutputTransition from "./OutputTransition.svelte"
    import { caixaComecouASair } from "../../../utils/aliancaCruzado"
    import { atrasoSemAutoSize, ehItemDeFundo, seguradasCobertas } from "../../../utils/aliancaCruzadoLogica"
    import type { SegurarNoIndice } from "../../../utils/aliancaCruzadoLogica"
    // import { onMount } from "svelte"

    export let globalTransition: Transition
    export let transitionEnabled = false
    export let transitioningBetween = false
    export let isClearing = false
    // outgoing items hold for auto size delay while incoming content calculates font size
    export let incomingNeedsAutoSize = true
    export let preview = false
    export let item: Item
    export let currentSlide: any = {}
    export let outSlide: any = {}
    export let lines: any[] = []
    export let currentStyle: any = {}
    // AliançaShow leva E (E3): o grupo das caixas de texto do slide (só o SlideContent passa; o Overlay não) para o "não empilhar textos"
    export let grupoCruzado: object | null = null
    // AliançaShow leva G (G2): a troca segura a imagem de tela cheia do modelo (`aqui` = neste índice; só o SlideContent passa). Vai como ARGUMENTO no {@const}
    export let segurarFundo: SegurarNoIndice | null = null

    let currentlyTransitioning: { [key: string]: any } = {}

    $: if (item !== undefined || lines) startTransition()

    // update out transition if cleared without incoming content or transition changed
    $: clearingOutTransition = getClearingOutTransition(globalTransition, item)
    function getClearingOutTransition(global: Transition, currentItem: Item): Transition {
        const transition = currentItem?.actions?.transition || global || ({} as Transition)
        const out = clone(transition.out || transition) as Transition

        if (out.type === "none") out.duration = 0

        // keep custom "hide" delay, without auto size delay
        const hideDuration = $currentWindow === "output" || preview ? currentItem?.actions?.hideTimer || 0 : 0
        out.delay = hideDuration ? hideDuration * 1000 : 0

        // delay won't work if no transition
        if (out.delay && (out.type === "none" || !out.duration)) return { ...out, type: "fade", duration: 1 }

        return out
    }

    // WIP item wait out time will not clear other items without wait time if between transition
    // WIP slide direction from top to bottom is a bit buggy
    // WIP image is flashing a bit in scripture transition none

    function startTransition() {
        // prevent stacking of the same item on update
        const lastStateId = Object.keys(currentlyTransitioning).pop()
        if (lastStateId) {
            const lastState = currentlyTransitioning[lastStateId]
            if (JSON.stringify(lastState.item) === JSON.stringify(item) && JSON.stringify(lastState.lines) === JSON.stringify(lines) && JSON.stringify(lastState.outSlide) === JSON.stringify(outSlide) && JSON.stringify(lastState.currentSlide) === JSON.stringify(currentSlide)) {
                return
            }
        }

        let itemTransition = item.actions?.transition ? clone(item.actions.transition) : null
        if (itemTransition?.type === "none") itemTransition.duration = 0

        // SET TRANSITION
        // globalTransition also has style & slide transition
        // priority: item > slide > style > global
        let transition = itemTransition || globalTransition
        if (transition?.type === "none") transition.duration = 0

        let inTransition = clone(transition.in || transition)
        let outTransition = clone(transition.out || transition)
        let transitionBetween = clone(transition.between || transition)
        if (transitioningBetween) inTransition = clone(transitionBetween)

        let inDelay = 0
        let outDelay = 0
        let autoSizeDelay = 0
        // AliançaShow leva E (E3): a parte do atraso de entrada que veio só do autosize (descontada quando o pré-cálculo fica pronto)
        let inAutoSizeDelay = 0

        // ITEM IN/OUT DELAY
        let showDuration = $currentWindow === "output" || preview ? item?.actions?.showTimer || 0 : 0
        inDelay = showDuration ? showDuration * 1000 : 0
        let hideDuration = $currentWindow === "output" || preview ? item?.actions?.hideTimer || 0 : 0
        outDelay = hideDuration ? hideDuration * 1000 : 0

        // EXTRA DELAY

        // auto size delay
        if (!outDelay) {
            let customTemplate = getStyleTemplate(outSlide, currentStyle)
            if (!Object.keys(customTemplate).length && outSlide?.id === "temp") customTemplate = $templates[$scriptureSettings.template] || {}

            // only keep the legacy autosize delay when nothing has pre-populated a font size yet
            const templateNeedsAutoSize = slideHasAutoSizeItem(customTemplate)
            const itemNeedsAutoSize = item.auto && !item.autoFontSize

            if (templateNeedsAutoSize || itemNeedsAutoSize) {
                autoSizeDelay = 500
                outDelay = autoSizeDelay
                if (!inDelay) inDelay = inAutoSizeDelay = outDelay * 0.98
            }
        }

        // add some time in case an identical item is "fading" in
        if (!outDelay && itemTransition?.duration === 0 && item.type === "media") outDelay = 250
        // the previous fallback kept the old item visible a moment longer to avoid a black flash,
        // but the autosize precompute path already keeps the new content ready, so we let the
        // zero-duration case swap immediately to prevent overlapping text.
        // WIP having outDelay on just 1 item will cause all other items to not clear until that is finished!

        // SET DELAY

        inTransition.delay = inDelay
        outTransition.delay = outDelay
        transitionBetween.delay = outDelay

        // delay won't work if no transition
        if (inDelay && (inTransition.type === "none" || inTransition?.duration === 0)) inTransition = { ...inTransition, type: "fade", duration: 1 }
        if (outDelay && (outTransition.type === "none" || outTransition?.duration === 0)) outTransition = { ...outTransition, type: "fade", duration: 1 }

        // console.log(inTransition, outTransition)

        // SET

        let stateId = uid(5)
        let state = {
            item: clone(item),
            lines: clone(lines),
            outSlide: clone(outSlide),
            currentSlide: clone(currentSlide),
            inTransition,
            outTransition,
            transitionBetween,
            autoSizeDelay,
            inAutoSizeDelay
        }

        currentlyTransitioning[stateId] = state
        currentlyTransitioning = currentlyTransitioning
    }

    function getOutTransition(transitioning: any, incomingNeedsAutoSize: boolean, transitioningBetween: boolean, segurarFundo: SegurarNoIndice | null): Transition {
        const transition = transitioningBetween ? transitioning.transitionBetween : transitioning.outTransition
        // G2: a velha fica inteira por baixo até a nova entrar (ou até o hideTimer dela, o que vier primeiro); o Svelte a tira do DOM no fim
        const ocultar = $currentWindow === "output" || preview ? (Number(transitioning.item?.actions?.hideTimer) || 0) * 1000 : 0
        if (transitioningBetween && segurarFundo?.aqui) return { ...transition, type: "fade", duration: 1, delay: ocultar ? Math.min(ocultar, segurarFundo.atraso) : segurarFundo.atraso }
        if (!incomingNeedsAutoSize && transitioning.autoSizeDelay) {
            return { ...transition, delay: atrasoSemAutoSize(transition.delay, transitioning.autoSizeDelay, true) }
        }
        return transition
    }

    // AliançaShow leva E (E3): cruzado também com autosize. Com o pré-cálculo pronto a entrada não espera os 490 ms (a saída já não esperava)
    function getInTransition(transitioning: any, incomingNeedsAutoSize: boolean, transitioningBetween: boolean, segurarFundo: SegurarNoIndice | null): Transition {
        const t = transitioning.inTransition
        // G2: no clique rápido (a anterior ainda entrava) a nova entra inteira, sem fade nem o atraso do autosize
        if (transitioningBetween && segurarFundo?.aqui && segurarFundo.semFade && t) return { ...t, type: "fade", duration: 1, delay: atrasoSemAutoSize(t.delay, transitioning.inAutoSizeDelay, true) }
        if (incomingNeedsAutoSize || !transitioning.inAutoSizeDelay || !t) return t
        return { ...t, delay: atrasoSemAutoSize(t.delay, transitioning.inAutoSizeDelay, true) }
    }

    // G2: o fundo segurado fica fora do "não empilhar" (a imagem nova ainda pode estar pintando: Image.svelte faz 0,5 s de fade ao carregar) e
    // entra em `grupoCruzado.seguradas`. As anteriores à mais nova segurada já inteira somem (ela cobre tudo). Todas somem quando o slide é limpo ou
    // quando uma imagem sai numa troca que não segura nada, como o quemSomeDeVez faria
    const inteira = (s: HTMLElement) => s.style.visibility !== "hidden" && getComputedStyle(s).opacity === "1" && [...s.querySelectorAll<HTMLElement>("img, video")].every((m) => getComputedStyle(m).opacity === "1" && (m instanceof HTMLVideoElement ? m.readyState >= 2 : (m as HTMLImageElement).complete))
    function comecouASair(e: Event) {
        const el = (e?.currentTarget || e?.target) as HTMLElement | null
        const seguradas = (grupoCruzado as { seguradas?: Set<HTMLElement> } | null)?.seguradas
        if (el && seguradas && transitioningBetween && segurarFundo?.aqui) {
            const lista = [...seguradas.add(el)].filter((s) => s.isConnected && s.style.visibility !== "hidden")
            seguradasCobertas(lista.map(inteira)).forEach((i) => (lista[i].style.visibility = "hidden"))
            seguradas.forEach((s) => (!s.isConnected || s.style.visibility === "hidden") && seguradas.delete(s))
            return
        }
        if (isClearing || (ehItemDeFundo(item) && !(transitioningBetween && segurarFundo))) {
            seguradas?.forEach((s) => (s.style.visibility = "hidden"))
            seguradas?.clear()
        }
        caixaComecouASair(e, grupoCruzado)
    }

    // only update if new ID! Previous is removed, but output should not update until a new value is set
    let currentIds: string[] = []
    let currentOut: { [key: string]: any } = {}
    $: if (Object.keys(currentlyTransitioning).find((id) => !currentIds.includes(id))) updateOut()
    function updateOut() {
        currentOut = clone(currentlyTransitioning)
        currentIds = Object.keys(currentlyTransitioning)
    }
</script>

{#each Object.values(currentOut) as transitioning}
    {@const outTransition = !transitionEnabled ? null : isClearing ? clearingOutTransition : getOutTransition(transitioning, incomingNeedsAutoSize, transitioningBetween, segurarFundo)}
    {@const inTransition = transitionEnabled ? getInTransition(transitioning, incomingNeedsAutoSize, transitioningBetween, segurarFundo) : null}
    <OutputTransition {inTransition} {outTransition} on:outrostart={comecouASair}>
        <slot customItem={transitioning.item} customLines={transitioning.lines} customOut={transitioning.outSlide} customSlide={transitioning.currentSlide} transition={inTransition} />
    </OutputTransition>
{/each}
