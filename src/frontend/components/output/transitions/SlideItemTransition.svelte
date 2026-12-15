<script lang="ts">
    import { uid } from "uid"
    import type { Item, Transition } from "../../../../types/Show"
    import { currentWindow, scriptureSettings, templates } from "../../../stores"
    import { clone } from "../../helpers/array"
    import { getStyleTemplate, slideHasAutoSizeItem } from "../../helpers/output"
    import OutputTransition from "./OutputTransition.svelte"
    import { alinharComOVelho, assumiu, avisarUmaVez, caixaComecouASair, herdarRelogio, levarParaAVaga, noRelogioDoSvelte, seguirEntrandoNaEspera, somarNaCaixa } from "../../../utils/aliancaCruzado"
    import { atrasoHerdado, atrasoSemAutoSize, descreverSaida, ehItemDeFundo, entradaNaVaga, porQueNaoSoma, seguradasCobertas, temMistura } from "../../../utils/aliancaCruzadoLogica"
    import type { EntradaNaVaga, SaidaNaVaga, SegurarNoIndice } from "../../../utils/aliancaCruzadoLogica"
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
    // AliançaShow leva K (fade da Bíblia): a vaga desta caixa (um índice do slide, no SlideContent). O velho e o novo da caixa SOMAM dentro
    // dela (plus-lighter) e o novo que chega com o anterior ainda entrando herda o horário dele (aliancaCruzadoLogica.atrasoHerdado)
    export let vaga: {
        entrando?: (EntradaNaVaga & { el: HTMLElement; somando?: boolean }) | null
        saindo?: HTMLElement | null
        saida?: SaidaNaVaga | null
        pendente?: { el: HTMLElement; saida: SaidaNaVaga | null } | null
        espera?: number
        ancora?: HTMLElement | null
        caixa?: HTMLElement | null
        isolar?: boolean
    } | null = null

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

    // leva K: a entrada desta camada, calculada UMA vez (no render que a monta; o Svelte cria o in: com ela no mesmo flush). Com o anterior ainda
    // entrando, herda o horário dele (atraso negativo = começa no meio do fade). A imagem segurada do G2 fica de fora (ela já não cruza)
    function comHeranca(transitioning: any, t: Transition | null): Transition | null {
        if (!t || !vaga) return t
        if (transitioning.entradaDaVaga) return transitioning.entradaDaVaga
        const fundo = transitioningBetween && !!segurarFundo?.aqui
        const anterior = vaga.entrando?.el?.isConnected && vaga.entrando.el.style.visibility !== "hidden" ? vaga.entrando : null
        const atraso = atrasoHerdado(t, anterior, performance.now(), fundo)
        transitioning.entradaDaVaga = atraso === null ? t : { ...t, delay: atraso }
        transitioning.herdouEntrada = atraso !== null
        transitioning.fundoNaVaga = fundo
        return transitioning.entradaDaVaga
    }
    // leva K: a camada entrou. Se herdou, segue o relógio REAL da anterior (que ainda entrava), que some agora, no quadro em que esta aparece na
    // opacidade dela. Se não herdou e havia uma que entrava e saiu pelo atalho (`pendente`), ela vira a que sai (revisão M1: nunca três somando).
    // A soma (plus-lighter) segue a regra de aliancaCruzadoLogica.porQueNaoSoma; fora dela a vaga fica no normal de antes, e o motivo vai ao registro
    function entrou(e: Event, transitioning: any) {
        const el = (e?.currentTarget || e?.target) as HTMLElement | null
        const t = transitioning?.entradaDaVaga as Transition | undefined
        if (!el || !vaga || !t) return
        const naCaixa = levarParaAVaga(el, vaga)
        noRelogioDoSvelte(el)
        const anterior = vaga.entrando
        const pendente = vaga.pendente
        vaga.pendente = null
        let alinhado = false
        const herdou = !!transitioning.herdouEntrada && !!anterior?.el && anterior.el !== el
        if (herdou && anterior) {
            alinhado = herdarRelogio(el, anterior.el)
            assumiu(anterior.el)
            vaga.entrando = { ...anterior, el }
        } else {
            if (pendente && pendente.el !== el && pendente.el.isConnected && pendente.el.style.visibility !== "hidden") {
                vaga.saindo = pendente.el
                vaga.saida = pendente.saida
                caixaComecouASair({ target: pendente.el } as unknown as Event, vaga)
            }
            vaga.entrando = { ...entradaNaVaga(t, performance.now(), !!transitioning.fundoNaVaga), el }
        }
        const saindo = vaga.saindo?.isConnected && vaga.saindo.style.visibility !== "hidden" ? vaga.saindo : null
        let porque = porQueNaoSoma(t, saindo ? vaga.saida : null, { herdou, anteriorSomava: !!anterior?.somando, fundo: !!transitioning.fundoNaVaga, mistura: temMistura(item), naCaixa })
        // e o fade dele começa junto com o do velho que está saindo na vaga (a montagem atrasa o novo em dezenas de ms; a espera gravada fica)
        if (!porque && !herdou) alinhado = alinharComOVelho(el, saindo, vaga.espera)
        if (!porque && !alinhado) porque = { motivo: "começos dos fades não alinhados", avisar: true }
        let somando = false
        if (porque) {
            el.style.mixBlendMode = ""
            if (porque.avisar) avisarUmaVez("normal:" + porque.motivo, "a vaga volta ao normal (sem soma): " + porque.motivo)
        } else somando = somarNaCaixa(el, vaga, saindo)
        // 2ª revisão D1: a próxima que herdar desta só soma se esta somou
        if (vaga.entrando?.el === el) vaga.entrando.somando = somando
    }

    // G2: o fundo segurado fica fora do "não empilhar" (a imagem nova ainda pode estar pintando: Image.svelte faz 0,5 s de fade ao carregar) e
    // entra em `grupoCruzado.seguradas`. As anteriores à mais nova segurada já inteira somem (ela cobre tudo). Todas somem quando o slide é limpo ou
    // quando uma imagem sai numa troca que não segura nada, como o quemSomeDeVez faria
    const inteira = (s: HTMLElement) => s.style.visibility !== "hidden" && getComputedStyle(s).opacity === "1" && [...s.querySelectorAll<HTMLElement>("img, video")].every((m) => getComputedStyle(m).opacity === "1" && (m instanceof HTMLVideoElement ? m.readyState >= 2 : (m as HTMLImageElement).complete))
    function comecouASair(e: Event, saida: Transition | null, transitioning: any) {
        const el = (e?.currentTarget || e?.target) as HTMLElement | null
        const seguradas = (grupoCruzado as { seguradas?: Set<HTMLElement> } | null)?.seguradas
        if (el) levarParaAVaga(el, vaga, true)
        if (el && vaga) noRelogioDoSvelte(el)
        const ocultar = $currentWindow === "output" || preview ? Number(transitioning?.item?.actions?.hideTimer) || 0 : 0
        if (el && seguradas && transitioningBetween && segurarFundo?.aqui) {
            // leva K: a imagem segurada fica inteira POR BAIXO da nova (normal, não soma)
            if (vaga) {
                el.style.mixBlendMode = ""
                vaga.saindo = null
            }
            const lista = [...seguradas.add(el)].filter((s) => s.isConnected && s.style.visibility !== "hidden")
            seguradasCobertas(lista.map(inteira)).forEach((i) => (lista[i].style.visibility = "hidden"))
            seguradas.forEach((s) => (!s.isConnected || s.style.visibility === "hidden") && seguradas.delete(s))
            return
        }
        if (isClearing || (ehItemDeFundo(item) && !(transitioningBetween && segurarFundo))) {
            seguradas?.forEach((s) => (s.style.visibility = "hidden"))
            seguradas?.clear()
        }
        // leva K: a camada que ainda ENTRAVA e vai ser trocada (setas rápidas) não esconde ninguém: a próxima herda o horário dela e a esconde
        // quando entrar, ou (sem herança) a recebe como a que sai. O velho inteiro continua saindo no ritmo dele. No limpar ela sai sozinha
        const entrando = vaga?.entrando
        if (vaga && el && entrando && entrando.el === el && !entrando.fundo && performance.now() < entrando.fim) {
            if (!isClearing) {
                vaga.pendente = { el, saida: descreverSaida(saida, ocultar) }
                seguirEntrandoNaEspera(el)
            }
            return
        }
        if (vaga) {
            vaga.saindo = el
            vaga.saida = descreverSaida(saida, ocultar)
        }
        // o "não empilhar" (quemSomeDeVez) olha só esta vaga: uma caixa que terminou de entrar não pode apagar o velho de OUTRA caixa que ainda
        // está no meio da troca dela (o painel sumia inteiro quando a referência, sem autosize, terminava antes)
        caixaComecouASair(e, vaga || grupoCruzado)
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
    {@const inTransition = transitionEnabled ? comHeranca(transitioning, getInTransition(transitioning, incomingNeedsAutoSize, transitioningBetween, segurarFundo)) : null}
    <OutputTransition {inTransition} {outTransition} on:introstart={(e) => entrou(e, transitioning)} on:outrostart={(e) => comecouASair(e, outTransition, transitioning)}>
        <slot customItem={transitioning.item} customLines={transitioning.lines} customOut={transitioning.outSlide} customSlide={transitioning.currentSlide} transition={inTransition} />
    </OutputTransition>
{/each}
