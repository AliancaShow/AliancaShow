<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { chegou, janelaDaGrade, proximoPasso } from "../../../utils/aliancaGradeLogica"

    // leva 33 (miniaturas sem piscar): um passo por quadro DURANTE a rolagem (antes, um debounce de 32 ms sem maxWait so atualizava quando a
    // rolagem parava e a tela mostrava reservas vazias). A parte visivel entra inteira; a folga (fileiras a mais) cresce uma por quadro.
    export let items: any[] = []
    export let columns = 1
    /** fileiras a mais acima e abaixo da parte visivel */
    export let folga = 2

    let gradeElem: HTMLDivElement | undefined
    let customCard: HTMLDivElement | undefined
    let cardHeight = 0
    let ready = false
    $: if (customCard && columns) initialize()
    function initialize() {
        if (!customCard) return
        cardHeight = customCard.offsetHeight
        ready = true
    }

    let primeiro = 0
    let ultimo = -1
    let quadro: number | null = null

    function passo() {
        quadro = null
        if (!gradeElem) return
        // a altura do cartao muda com a largura (o cartao segue a proporcao da tela): relida a cada passo
        const altura = customCard?.offsetHeight || cardHeight
        if (altura !== cardHeight) cardHeight = altura
        const alvo = janelaDaGrade({ scrollTop: gradeElem.scrollTop, alturaVista: gradeElem.clientHeight, alturaCartao: cardHeight, colunas: columns, folga, total: items.length })
        const novo = proximoPasso({ primeiro, ultimo }, alvo, columns)
        if (novo.primeiro !== primeiro) primeiro = novo.primeiro
        if (novo.ultimo !== ultimo) ultimo = novo.ultimo
        if (!chegou(novo, alvo)) quadro = requestAnimationFrame(passo)
    }

    function scroll() {
        if (!quadro) quadro = requestAnimationFrame(passo)
    }

    // na abertura a primeira tela entra inteira (passo na hora, antes da pintura) e a folga entra uma fileira por quadro. Depois, mudar a lista,
    // as colunas ou a folga AGENDA o passo (o rAF le depois de o Svelte aplicar a largura nova; lido agora, o cartao teria a altura velha)
    let abriu = false
    $: if (ready && items && columns && folga >= 0) refazer()
    function refazer() {
        if (!abriu) {
            abriu = true
            if (quadro) cancelAnimationFrame(quadro)
            return passo()
        }
        if (quadro) cancelAnimationFrame(quadro)
        quadro = requestAnimationFrame(passo)
    }

    // revisao I2: a area da grade (divisoria da biblioteca, janela maximizada) e a altura do cartao (largura nova com as mesmas colunas) mudam
    // sem rolar: o ResizeObserver roda depois do layout e antes da pintura; o passo ali refaz a janela no mesmo quadro (sem reserva vazia na
    // parte nova); o resto da folga segue um passo por quadro
    let observador: ResizeObserver | null = null
    onMount(() => {
        observador = new ResizeObserver(() => {
            if (quadro) cancelAnimationFrame(quadro)
            passo()
        })
        if (gradeElem) observador.observe(gradeElem)
    })
    let observado: HTMLDivElement | undefined
    $: if (observador && customCard !== observado) {
        if (observado) observador.unobserve(observado)
        observado = customCard
        if (customCard) observador.observe(customCard)
    }

    onDestroy(() => {
        observador?.disconnect()
        observador = null
        if (quadro) cancelAnimationFrame(quadro)
        quadro = null
    })
</script>

<div class="grid" data-grade-virtual bind:this={gradeElem} on:scroll={scroll}>
    {#each items as item, i}
        {#if i === 0}
            <div bind:this={customCard} class="card" style="width: {100 / columns}%;">
                <slot {item} />
            </div>
        {:else if i < primeiro || i > ultimo}
            <div class="reserva" style="width: {100 / columns}%;height: {cardHeight}px;"></div>
        {:else}
            <div class="card" style="width: {100 / columns}%;">
                <slot {item} />
            </div>
        {/if}
    {/each}
</div>

<style>
    .grid {
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        padding: 5px;

        width: 100%;
        height: 100%;

        overflow-y: auto;
        overflow-x: hidden;

        padding-bottom: 60px;
    }

    /* C1 (cabine 18/nov): 10 px entre os cartoes (5 de cada lado do vizinho) */
    .card {
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        padding: 5px;
    }
    .reserva {
        flex-shrink: 0;
    }
</style>
