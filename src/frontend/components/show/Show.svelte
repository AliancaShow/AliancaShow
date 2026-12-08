<script lang="ts">
    import { activeProject, activeShow, outLocked, projects, resized, showsCache, special, templateApplied } from "../../stores"
    import { DEFAULT_WIDTH } from "../../utils/common"
    import Capture from "../drawer/live/Capture.svelte"
    import NdiStream from "../drawer/live/NDIStream.svelte"
    import { createGlobalTimerFromLocalTimer } from "../drawer/timers/timers"
    import { setOutput } from "../helpers/output"
    import HoverButton from "../inputs/HoverButton.svelte"
    import Splash from "../main/Splash.svelte"
    import Camera from "../output/Camera.svelte"
    import Layouts from "../slide/Layouts.svelte"
    import Resizeable from "../system/Resizeable.svelte"
    import Timeline from "../timeline/Timeline.svelte"
    import AudioPreview from "./AudioPreview.svelte"
    import FolderShow from "./folder/FolderShow.svelte"
    import MediaPreview from "./media/MediaPreview.svelte"
    import OverlayPreview from "./overlay/OverlayPreview.svelte"
    import EffectPreview from "./effect/EffectPreview.svelte"
    import PdfPreview from "./pdf/PdfPreview.svelte"
    import ProjectShowPlaceholder from "./placeholder/ProjectShowPlaceholder.svelte"
    import PowerPointPreview from "./ppt/PowerPointPreview.svelte"
    import Section from "./Section.svelte"
    import ShowNotes from "./ShowNotes.svelte"
    import Slides from "./Slides.svelte"
    import AliancaSlidesPartes from "./AliancaSlidesPartes.svelte"
    import AliancaSlidesTexto from "./AliancaSlidesTexto.svelte"

    // leiaute v2: com `colunas` (a grade automatica do centro) o rodape de leiautes nao e montado (P4) e o zoom e automatico
    export let colunas: number | null = null
    // leva F (F2): o modo de ver do Mostrar (Grade = a grade de sempre; Por partes e So texto = componentes proprios, leves)
    export let modo: "grade" | "partes" | "texto" = "grade"

    $: show = $activeShow

    // check for timer & create global
    $: if (show?.id) createGlobalTimerFromLocalTimer(show?.id)

    $: position = $projects[$activeProject || ""]?.shows?.findIndex((a) => a.id === show?.id)

    $: layoutId = show && (show.type || "show") === "show" ? $showsCache[show.id]?.settings?.activeLayout : null
</script>

<div class="double">
    <div id="showArea" class="main" class:highlight={$templateApplied}>
        {#if show}
            {#if show.type === "video" || show.type === "image" || show.type === "player"}
                <MediaPreview />
            {:else if show.type === "audio"}
                <AudioPreview active={$activeShow} />
            {:else if show.type === "section"}
                {#key position !== undefined}
                    <!-- update content when moving position in project -->
                    <Section section={show} />
                {/key}
            {:else if show.type === "overlay"}
                <OverlayPreview {show} />
            {:else if show.type === "effect"}
                <EffectPreview {show} />
            {:else if show.type === "pdf"}
                {#key show}
                    <PdfPreview {show} index={show.index || 0} />
                {/key}
            {:else if show.type === "ppt"}
                <!-- DEPRECATED -->
                <PowerPointPreview {show} />
            {:else if show.type === "camera"}
                <HoverButton
                    icon="play"
                    size={10}
                    on:click={() => {
                        if (!$outLocked) setOutput("background", { id: show.id, type: show.type })
                    }}
                >
                    <Camera id={show.id} groupId={show.data?.groupId} class="media" preview />
                </HoverButton>
            {:else if show.type === "screen"}
                <HoverButton
                    icon="play"
                    size={10}
                    on:click={() => {
                        if (!$outLocked) setOutput("background", { id: show.id, type: show.type })
                    }}
                >
                    <Capture screen={{ id: show.id, name: show.name || "" }} streams={[]} background />
                </HoverButton>
            {:else if show.type === "ndi"}
                <HoverButton
                    icon="play"
                    size={10}
                    on:click={() => {
                        if (!$outLocked) setOutput("background", { id: show.id, type: show.type })
                    }}
                >
                    <NdiStream screen={{ id: show.id, name: show.name || "" }} background />
                </HoverButton>
            {:else if show.type === "folder"}
                {#key show.id}
                    <FolderShow path={show.id} index={show.index || 0} />
                {/key}
            {:else if (show.type || "show") === "show"}
                {#if colunas !== null && modo === "partes"}
                    <AliancaSlidesPartes showId={$activeShow?.id || ""} />
                {:else if colunas !== null && modo === "texto"}
                    <AliancaSlidesTexto showId={$activeShow?.id || ""} />
                {:else}
                    <Slides showId={$activeShow?.id || ""} {colunas} />
                {/if}
                {#if colunas === null}<Layouts />{/if}
            {:else if show.type === "show_placeholder"}
                <ProjectShowPlaceholder />
            {:else}
                <p style="text-align: center;text-transform: capitalize;opacity: 0.8;">{show.type}</p>
            {/if}
        {:else}
            <Splash />
        {/if}
    </div>

    {#if show && (show.type || "show") === "show"}
        <!-- leva F (F1): no Mostrar a nota recolhida de baixo nao aparece mais; as notas abrem pelo ⋮ ("Notas do show") -->
        {#if colunas === null}<ShowNotes />{/if}

        <!-- || $showsCache[show.id || ""]?.layouts[$showsCache[show.id || ""]?.settings?.activeLayout || ""]?.timeline?.actions?.length -->
        {#if $special.timelineActive}
            <Resizeable id="timeline" side="bottom" maxWidth={DEFAULT_WIDTH} minWidth={40}>
                {#key $activeShow || layoutId}
                    <!-- || !$special.timelineActive -->
                    <Timeline type="show" isClosed={$resized.timeline <= 40} />
                {/key}
            </Resizeable>
        {/if}
    {/if}
</div>

<style>
    .double {
        height: 100%;

        display: flex;
        flex-direction: column;

        /* overflow: hidden; */
    }

    .main {
        height: 100%;
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: center;

        overflow: auto;
    }

    .main.highlight {
        transition: border 0.1s ease;
        border: 2px solid var(--secondary);
    }
</style>
