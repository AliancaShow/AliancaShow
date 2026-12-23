<script lang="ts">
    import type { Item } from "../../../../types/Show"
    import { activeDrawerTab, activeEdit, activeShow, showsCache, templates } from "../../../stores"
    import { trocarTela } from "../../../utils/aliancaTela"
    import { gaveta } from "../../../utils/aliancaGaleria"
    import { clone } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { encodeFilePath, getFileName, getMediaType, getExtension, getThumbnailPath, mediaSize, removeExtension } from "../../helpers/media"
    import { getLayoutRef } from "../../helpers/show"
    import { _show } from "../../helpers/shows"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import AliancaCampoCor from "../../main/AliancaCampoCor.svelte"
    import MaterialPopupButton from "../../inputs/MaterialPopupButton.svelte"
    import ItemsList from "./ItemsList.svelte"

    $: indice = $activeEdit.slide || 0
    $: ref = $showsCache ? getLayoutRef() : []
    $: slideId = ref[indice]?.id

    // ----- fundo do slide: a midia da camada de fundo do arranjo (a mesma que se solta em cima do slide) -----
    $: fundoId = (ref[indice]?.data as any)?.background || ""
    $: fundo = fundoId ? ($showsCache[$activeShow?.id || ""]?.media?.[fundoId] as any) : null
    $: caminhoDoFundo = String(fundo?.path || fundo?.id || "")
    $: nomeDoFundo = fundo?.name || removeExtension(getFileName(caminhoDoFundo)) || "Fundo"
    $: miniatura = caminhoDoFundo && ["image", "video"].includes(fundo?.type || getMediaType(getExtension(caminhoDoFundo))) ? encodeFilePath(getThumbnailPath(caminhoDoFundo, mediaSize.drawerSize)) : ""
    function tirarFundo() {
        history({ id: "SHOW_LAYOUT", newData: { key: "background", data: null, indexes: [indice] }, location: { page: "edit" } })
    }
    $: editSlide = $showsCache && $activeEdit.slide !== null && slideId ? _show().slides([slideId]).get()[0] : null

    // $: globalGroup = _show().get("slides")[slideId]?.globalGroup || ""
    // $: groupData = $groups[globalGroup] || {}
    // $: groupTemplate = groupData.template

    let settings: { template?: string; color?: string; backgroundImage?: string } = {}

    $: if ($showsCache || editSlide) setValues()
    function setValues() {
        settings = {
            template: editSlide?.settings?.template,
            color: editSlide?.settings?.color || "",
            backgroundImage: editSlide?.settings?.backgroundImage || ""
        }
    }

    function update() {
        if (!editSlide) return

        let newData = { style: clone(settings) }

        history({
            id: "slideStyle",
            oldData: { style: editSlide?.settings },
            newData,
            location: { page: "edit", show: $activeShow!, slide: slideId }
        })
    }

    function editTemplate(id: string) {
        activeDrawerTab.set("templates")
        activeEdit.set({ type: "template", id, items: [] })
        trocarTela("edit", "botao-de-pagina")
    }

    $: bgImage = settings.backgroundImage
    function editBackgroundImage() {
        activeEdit.set({ type: "media", id: bgImage, items: [] })
        trocarTela("edit", "botao-de-pagina")
    }

    export let allSlideItems: Item[]
    // Preparar (8b): as Camadas ja estao no topo do painel
    export let semCamadas = false
</script>

<div class="tools">
    <div class="titulo">Fundo</div>
    <div class="fundo" data-acao="slide-fundo">
        <div class="mini" class:vazio={!fundo && !bgImage} style={settings.color ? `background: ${settings.color};` : ""}>
            {#if fundo && miniatura}<img src={miniatura} alt="" draggable="false" />{:else if bgImage}<img src={encodeFilePath(bgImage)} alt="" draggable="false" />{/if}
        </div>
        <div class="lado">
            <span class="nome" title={caminhoDoFundo || bgImage || ""}>{fundo ? nomeDoFundo : bgImage ? removeExtension(getFileName(bgImage)) : "Sem foto de fundo"}</span>
            <div class="bts">
                <button type="button" class="luz-bt" tabindex="-1" data-acao="slide-fundo-trocar" on:click={() => gaveta.set({ modo: "fundo" })}>{fundo || bgImage ? "Trocar" : "Escolher foto"}</button>
                {#if fundo}
                    <button type="button" class="luz-bt" tabindex="-1" data-acao="slide-fundo-tirar" on:click={tirarFundo}>Tirar</button>
                {:else if bgImage}
                    <button type="button" class="luz-bt" tabindex="-1" title="Encaixe, corte e filtros da foto" on:click={editBackgroundImage}>Ajustar</button>
                    <button
                        type="button"
                        class="luz-bt"
                        tabindex="-1"
                        data-acao="slide-fundo-tirar"
                        on:click={() => {
                            settings.backgroundImage = ""
                            update()
                        }}>Tirar</button
                    >
                {/if}
            </div>
        </div>
    </div>
    <AliancaCampoCor
        label="edit.background_color"
        value={settings.color || ""}
        on:change={(e) => {
            settings.color = e.detail
            update()
        }}
        allowGradients
        allowEmpty
    />

    <div class="titulo">Modelo só deste slide</div>
    <div class="modelo" data-acao="slide-modelo">
        <MaterialPopupButton
            label="show.slide_template"
            value={settings.template}
            name={$templates[settings.template || ""]?.name}
            popupId="select_template"
            icon="templates"
            on:change={(e) => {
                settings.template = e.detail
                update()
            }}
            allowEmpty
        />
        {#if settings.template && $templates[settings.template]}
            <MaterialButton title="titlebar.edit" icon="edit" on:click={() => editTemplate(settings.template || "")} />
        {/if}
    </div>

    {#if !semCamadas}
        <ItemsList bind:allSlideItems />
    {/if}
</div>

<style>
    .tools {
        padding: 0 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .titulo {
        margin-top: 12px;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-medio);
    }
    .fundo {
        display: flex;
        gap: 12px;
        align-items: center;
    }
    .mini {
        width: 112px;
        height: 63px;
        flex-shrink: 0;
        overflow: hidden;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-thumb);
        box-shadow: var(--luz-imagem-sombra);
    }
    .mini.vazio {
        box-shadow: inset 0 0 0 1px var(--luz-borda);
    }
    .mini img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    .lado {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .nome {
        font-size: 13px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .bts {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    .modelo {
        display: flex;
        gap: 4px;
    }
    .modelo :global(.textfield) {
        flex: 1;
        min-width: 0;
    }
</style>
