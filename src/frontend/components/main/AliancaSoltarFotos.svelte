<script lang="ts">
    // Leva 44: soltar fotos (do computador ou da biblioteca) na lista de slides, em volta da lista do Editar (edit/Slides) e do Mostrar (show/Slides).
    // Uma em cima de um slide = fundo dele, como sempre foi. Varias, ou o vao entre os slides = um slide por foto naquele ponto.
    // Em captura, antes dos DropArea: o caminho do FreeShow (showMedia) punha o fundo sem deixar desfazer. Com Alt/Ctrl/Shift, ou outra coisa
    // na mao (musica, camera, efeito), segue o DropArea.
    import { onDestroy } from "svelte"
    import { selected } from "../../stores"
    import { midiasDoArrasto, soltarArquivos, soltarMidias, soMusica } from "../../utils/aliancaFotos"
    import { alvoDoSoltar, quantosArquivos, type Alvo, type Caixa } from "../../utils/aliancaFotosLogica"
    import { deselect } from "../helpers/select"

    export let showId = ""
    /** Mostrar: so varias de uma vez. Uma so (fundo do slide) segue o caminho de sempre do FreeShow */
    export let soVarias = false

    let area: HTMLElement
    let alvo: Alvo | null = null
    let moldura: Caixa | null = null

    function doArrasto(e: DragEvent): { arquivos: number; midias: any[] } {
        const arquivos = quantosArquivos(e.dataTransfer?.items)
        return { arquivos, midias: arquivos || $selected.id !== "media" ? [] : midiasDoArrasto($selected.data) }
    }
    function mirar(e: DragEvent): Alvo | null {
        const { arquivos, midias } = doArrasto(e)
        const quantas = arquivos || midias.length
        if (!quantas || !showId || (soVarias && quantas < 2)) return null
        const caixas = Array.from(area.querySelectorAll("[data-indice]")).map((no) => {
            const r = no.getBoundingClientRect()
            return { index: Number(no.getAttribute("data-indice")), left: r.left, top: r.top, right: r.right, bottom: r.bottom }
        })
        const a = alvoDoSoltar(caixas, e.clientX, e.clientY, quantas, { bordaTambem: !arquivos })
        moldura = a.tipo === "fundo" && arquivos ? caixas.find((c) => c.index === a.index) || null : null
        return a
    }
    // sem dragover ha pouco (saiu da janela, Esc, soltou fora): a marca some
    let sumir: ReturnType<typeof setTimeout> | null = null
    function limparAlvo() {
        if (sumir) clearTimeout(sumir)
        sumir = null
        alvo = null
        moldura = null
    }
    onDestroy(limparAlvo)
    function porCima(e: DragEvent) {
        alvo = mirar(e)
        if (sumir) clearTimeout(sumir)
        sumir = setTimeout(limparAlvo, 400)
    }
    function soltar(e: DragEvent) {
        const a = mirar(e)
        const { midias } = doArrasto(e)
        const arquivos = Array.from(e.dataTransfer?.files || [])
        limparAlvo()
        if (!a || (arquivos.length && soMusica(arquivos))) return
        const noSlide = a.tipo === "fundo"
        if (noSlide && (e.altKey || e.ctrlKey || e.shiftKey)) return
        e.preventDefault()
        e.stopPropagation()
        if (arquivos.length) soltarArquivos(showId, a.index, arquivos, noSlide)
        else soltarMidias(showId, a.index, midias, noSlide)
        deselect()
    }
</script>

<div class="soltar" class:entre={alvo?.tipo === "entre"} role="presentation" data-acao="soltar-fotos" bind:this={area} on:dragover|capture={porCima} on:drop|capture={soltar}>
    <slot />
</div>
{#if alvo?.linha}
    <div class="marca" data-acao="linha-de-soltar" data-posicao={alvo.index} style="left: {alvo.linha.left}px; top: {alvo.linha.top}px; width: {alvo.linha.width}px; height: {alvo.linha.height}px"></div>
{:else if moldura}
    <div class="marca fundo" data-acao="moldura-de-soltar" data-posicao={moldura.index} style="left: {moldura.left}px; top: {moldura.top}px; width: {moldura.right - moldura.left}px; height: {moldura.bottom - moldura.top}px"></div>
{/if}

<style>
    .soltar {
        display: contents;
    }
    /* as bordas do FreeShow (SelectElem) saem enquanto a linha daqui diz onde cai */
    .soltar.entre :global(.trigger.trigger) {
        border-width: 0;
    }
    .marca {
        position: fixed;
        z-index: 20;
        border-radius: 2px;
        background: var(--luz-gelo);
        pointer-events: none;
    }
    .marca.fundo {
        border-radius: var(--luz-raio-selo);
        background: transparent;
        box-shadow: inset 0 0 0 3px var(--luz-gelo);
    }
</style>
