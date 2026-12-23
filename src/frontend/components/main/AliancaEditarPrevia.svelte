<script lang="ts">
    // Leva 44: "Como fica no telão", ao lado da Letra e dos Acordes: o slide do cursor desenhado como a miniatura da lista (mesmo componente). So olhar.
    import { activeEdit, cachedShowsData, showsCache } from "../../stores"
    import { getShowCacheId } from "../helpers/show"
    import Slide from "../slide/Slide.svelte"

    export let showId: string

    $: show = $showsCache[showId]
    $: layout = $cachedShowsData[getShowCacheId(showId, show)]?.layout || []
    $: indice = typeof $activeEdit.slide === "number" ? $activeEdit.slide : 0
    $: doLayout = layout[indice]
    $: slide = doLayout ? show?.slides?.[doLayout.id] : null
    $: proximo = layout[indice + 1]
    $: slideSeguinte = proximo ? show?.slides?.[proximo.id] : null
</script>

<div class="previa" data-acao="editar-previa">
    {#if slide}
        {#key doLayout.id}
            <div class="um"><Slide {showId} {slide} {show} layoutSlide={doLayout} layoutSlides={layout} index={indice} color={doLayout.color} columns={1} noQuickEdit /></div>
        {/key}
    {/if}
    {#if slideSeguinte}
        <p>Depois deste</p>
        {#key proximo.id}
            <div class="um depois"><Slide {showId} slide={slideSeguinte} {show} layoutSlide={proximo} layoutSlides={layout} index={indice + 1} color={proximo.color} columns={1} noQuickEdit /></div>
        {/key}
    {/if}
</div>

<style>
    .previa {
        padding: 0 12px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .um {
        display: flex;
        pointer-events: none;
    }
    .depois {
        width: 60%;
        opacity: 0.8;
    }
    p {
        margin: 8px 0 0;
        font-size: 12px;
        color: var(--luz-mudo);
    }
</style>
