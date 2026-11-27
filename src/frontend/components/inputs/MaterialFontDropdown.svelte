<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import type { DropdownOptions } from "../../../types/Input"
    import { getFontName, getFontStyleList, getSystemFontsList } from "../helpers/fonts"
    import MaterialDropdown from "./MaterialDropdown.svelte"
    import InputRow from "../input/InputRow.svelte"

    export let label: string
    export let value: string
    export let fontStyleValue = ""
    export let enableFontStyles = false
    export let allowEmpty = false

    let systemFontsList: DropdownOptions = []
    let fontsStylesList: DropdownOptions = []

    onMount(async () => {
        systemFontsList = await getSystemFontsList()
    })

    // AliancaShow (cabine 27/nov): os estilos (Thin, Bold, Black...) vem da lista de fontes do sistema, que chega DEPOIS da montagem
    // (getSystemFontsList no onMount). Antes a lista so era montada quando o valor mudava: ficava vazia e o seletor, desligado para sempre.
    // Agora refaz tambem quando as fontes do sistema chegam.
    $: if (value && enableFontStyles) updateStyles(systemFontsList)
    function updateStyles(_fontesCarregadas: DropdownOptions) {
        fontsStylesList = getFontStyleList(value).fontStyles
    }

    const dispatch = createEventDispatcher()
    function change(e) {
        let value = e.detail
        fontStyleValue = ""
        dispatch("change", value)
    }
    function styleChange(e) {
        // "Padrao da fonte" e so o rotulo de quando nada foi escolhido: escolhe-lo nao grava nada
        if (!e.detail) return
        fontStyleValue = e.detail
        dispatch("fontStyle", fontStyleValue)
    }

    $: fontStylesVisible = enableFontStyles && value !== "CMGSans"
    $: opcoesDeEstilo = [{ value: "", label: "Padrão da fonte" }, ...fontsStylesList] as DropdownOptions

    $: quotedValue = getFontName(value)
</script>

<InputRow style={$$props.style || ""}>
    <MaterialDropdown {label} options={systemFontsList} value={quotedValue} style={fontStylesVisible ? "flex: 3;" : ""} on:change={change} {allowEmpty} />
    {#if fontStylesVisible}
        <!-- cabine 27/nov: campo com rotulo e o estilo atual escrito (era so uma setinha sem rotulo) -->
        <!-- sem estilo escolhido, mostra "Padrao da fonte": o padrao do FreeShow (fonts.ts) adivinha pelo nome "Regular"/"Normal" e, em fontes
             cujo normal nao tem esse nome (Archivo Condensed), apontava o primeiro da lista (Black) como se fosse o estilo em uso -->
        <MaterialDropdown label="settings.font_style" disabled={fontsStylesList.length < 2} options={opcoesDeEstilo} value={fontStyleValue || ""} style="flex: 2;" on:change={styleChange} />
    {/if}
</InputRow>
