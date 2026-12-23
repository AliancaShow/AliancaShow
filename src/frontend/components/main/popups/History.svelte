<script lang="ts">
    import { redoHistory, undoHistory } from "../../../stores"
    import { redo, undo } from "../../helpers/history"
    import T from "../../helpers/T.svelte"
    import { getDateAndTimeString } from "../../helpers/time"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Center from "../../system/Center.svelte"

    const INITIAL: any = { id: "initial", time: 0 }

    $: rHistory = [...$redoHistory]
    $: uHistory = [INITIAL, ...$undoHistory].reverse()

    const historyIdToString = {
        // SAVE: "Saved",
        initial: "Estado inicial",
        // NEW
        // STAGE
        STAGE_SHOW: "Mudou o retorno",
        SHOWS: "Mudou shows",
        SLIDES: "Mudou slides",
        TEMPLATE: "Trocou o modelo",
        SHOW_LAYOUT: "Mudou a ordem do show",
        SHOW_ITEMS: "Mudou caixas do show",
        // UPDATE
        UPDATE_stage: "Mudou o retorno",
        UPDATE_project: "Mudou o projeto",
        UPDATE_project_folder: "Mudou a pasta do projeto",
        UPDATE_project_key: "Mudou o projeto",
        UPDATE_project_folder_key: "Mudou a pasta do projeto",
        UPDATE_project_ref: "Mudou itens do roteiro",
        UPDATE_section: "Mudou um bloco do roteiro",
        UPDATE_category_shows: "Mudou uma categoria de shows",
        UPDATE_category_overlays: "Mudou uma categoria de sobreposições",
        UPDATE_category_templates: "Mudou uma categoria de modelos",
        UPDATE_category_media: "Mudou uma pasta de mídia",
        UPDATE_category_audio: "Mudou uma pasta de áudio",
        UPDATE_overlay: "Mudou uma sobreposição",
        UPDATE_overlay_items: "Mudou caixas da sobreposição",
        UPDATE_overlay_name: "Renomeou uma sobreposição",
        UPDATE_overlay_color: "Mudou a cor da sobreposição",
        UPDATE_overlay_category: "Mudou a categoria da sobreposição",
        UPDATE_template: "Mudou um modelo",
        UPDATE_template_items: "Mudou caixas do modelo",
        UPDATE_template_name: "Renomeou um modelo",
        UPDATE_template_color: "Mudou a cor do modelo",
        UPDATE_template_category: "Mudou a categoria do modelo",
        UPDATE_template_settings: "Mudou ajustes do modelo",
        UPDATE_player_video: "Mudou um vídeo da web",
        UPDATE_event: "Mudou um evento",
        UPDATE_stage_item_style: "Mudou o estilo no retorno",
        UPDATE_stage_item_position: "Moveu uma caixa do retorno",
        UPDATE_stage_item_content: "Mudou o conteúdo do retorno",
        UPDATE_show: "Mudou um show",
        UPDATE_show_layout: "Mudou a ordem do show",
        UPDATE_show_key: "Mudou um show",
        UPDATE_global_group: "Mudou um grupo",
        UPDATE_tag: "Mudou uma etiqueta",
        UPDATE_settings_theme: "Mudou o tema",
        UPDATE_settings_style: "Mudou um estilo",
        UPDATE_settings_output: "Mudou uma saída",
        // UPDATE_ ... (historyHelpers)

        // edit
        textStyle: "Mudou o estilo do texto",
        textAlign: "Mudou o alinhamento",
        deleteItem: "Apagou uma caixa",
        setItems: "Mudou uma caixa",
        setStyle: "Mudou o estilo da caixa",
        slideStyle: "Mudou o estilo do slide",

        slide: "Adicionou slide",
        showMedia: "Pôs mídia no show",
        showAudio: "Pôs áudio no show",
        MEDIA_PASTA: "Mudou mídia de pasta"
    }

    function haQuanto(quando: number): string {
        if (!quando) return ""
        const min = Math.floor((Date.now() - quando) / 60000)
        if (min < 1) return "agora"
        if (min < 60) return `há ${min} min`
        if (min < 1440) return `há ${Math.floor(min / 60)} h`
        const dias = Math.floor(min / 1440)
        return `há ${dias} ${dias === 1 ? "dia" : "dias"}`
    }

    function callUndo(index) {
        for (let i = 0; i <= index; i++) {
            setTimeout(() => {
                undo()
            }, i * 300)
        }
    }

    function callRedo(index) {
        for (let i = rHistory.length - 1; i >= index; i--) {
            setTimeout(() => {
                redo()
            }, i * 300)
        }
    }

    function clearHistory() {
        undoHistory.set([])
        redoHistory.set([])
    }

    function getItemId(item) {
        if (item.version === 1) return getName[item.type]?.(item.value) || item.type
        if (item.id === "UPDATE") return item.id + "_" + item.location?.id

        return item.id
    }

    const getName = {
        store_create: (value: any) => `Criou ${value.id}`,
        store_update: (value: any) => `Mudou ${value.key} em ${value.id}`,
        store_delete: (value: any) => `Apagou ${value.key} em ${value.id}`
    }
</script>

<MaterialButton class="popup-options" icon="delete" title="actions.clear_history" disabled={!rHistory.length && uHistory.length < 2} on:click={clearHistory} white />

<main class="history">
    {#if rHistory.length || uHistory.length}
        <div class="list">
            {#each rHistory as item, i}
                {@const itemId = getItemId(item)}
                <MaterialButton style="opacity: 0.5;padding: 10px 20px;" on:click={() => callRedo(i)}>
                    <p>
                        <span style={historyIdToString[itemId] ? "" : "opacity: 0.3;font-style: italic;"}>
                            {historyIdToString[itemId] || itemId}
                        </span>
                        <span class="time" data-title={getDateAndTimeString(item.time || 0)}>{haQuanto(item.time || 0)}</span>
                    </p>
                </MaterialButton>
            {/each}
            {#each uHistory as item, i}
                {@const itemId = getItemId(item)}
                <MaterialButton style="padding: 10px 20px;" on:click={() => callUndo(i - 1)} showOutline={i === 0}>
                    <p>
                        <span style={item.version || historyIdToString[itemId] ? "" : "opacity: 0.3;font-style: italic;"}>
                            {historyIdToString[itemId] || itemId}
                        </span>
                        <span class="time" data-title={getDateAndTimeString(item.time || 0)}>{haQuanto(item.time || 0)}</span>
                    </p>
                </MaterialButton>
            {/each}
        </div>
    {:else}
        <Center faded>
            <T id="empty.general" />
        </Center>
    {/if}
</main>

<style>
    main {
        display: flex;
        flex-direction: column;
        /* gap: 5px; */
    }

    .list {
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);

        border-radius: 8px;
        padding: 10px 0;

        display: flex;
        flex-direction: column;
    }
    .list :global(button:nth-child(odd)) {
        background-color: rgb(0 0 20 / 0.08) !important;
    }

    p {
        width: 100%;
        display: flex;
        justify-content: space-between;
    }

    span {
        display: flex;
        align-items: center;
        gap: 10px;
    }

    p .time {
        opacity: 0.5;
        font-size: 0.8em;
        font-style: italic;
    }
</style>
