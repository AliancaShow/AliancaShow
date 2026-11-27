<script lang="ts">
    // AliancaShow (cabine 27/nov, "geral de codigo"): o campo de COR da pele Luz, no mesmo padrao do AliancaCampoNumero: rotulo em cima,
    // valor embaixo (pastilha + a cor escrita), "voltar ao padrao" no ponto do rotulo. Fora do fecho da saida. A paleta (cores, degrade,
    // opacidade, cor personalizada) e a do proprio FreeShow (MaterialColorInput em modo "sempre visivel"), dentro de uma AliancaJanelinha
    // presa ao campo: nada de CSS por cima do componente do fecho para mudar posicao ou pele.
    // O CSS do campo mora em public/global.css (.luz-moldura / .luz-cor, so tokens --luz-*), sob a casca .luz-pele.
    import { createEventDispatcher } from "svelte"
    import { descreverCor } from "../../utils/aliancaCampoCorLogica"
    import { translateText } from "../../utils/language"
    import MaterialColorInput from "../inputs/MaterialColorInput.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"

    export let value = ""
    export let label = ""
    /** null = sem "voltar ao padrao" */
    export let defaultValue: string | null = null
    export let allowGradients = false
    export let allowOpacity = false
    export let allowEmpty = false
    export let disabled = false
    export let style = ""
    // o FreeShow marca as cores do editor como "sem rotulo" (a pastilha ocupava o campo); na pele Luz todo campo tem rotulo
    export let noLabel = false
    $: void noLabel

    const dispatch = createEventDispatcher<{ change: string }>()

    let botao: HTMLButtonElement | null = null
    let aberto = false

    $: rotulo = translateText(label)
    $: texto = descreverCor(value)
    $: vazio = texto === "Sem cor"
    $: mudou = defaultValue !== null && (value || "").toLowerCase() !== (defaultValue || "").toLowerCase()

    function mudar(nova: string) {
        if (disabled || nova === value) return
        dispatch("change", nova)
    }
    // escolher uma cor da paleta fecha (como antes); mexer na opacidade ou no degrade, nao
    function cliqueNaPaleta(e: MouseEvent) {
        if ((e.target as Element | null)?.closest?.(".pickColor")) aberto = false
    }
</script>

<div class="luz-moldura luz-cor" class:disabled class:aberto data-campo="cor" style={style || null}>
    <label for={null}>
        {rotulo}
        {#if mudou}<button type="button" class="ponto" tabindex="-1" title="Voltar ao padrão" aria-label="Voltar ao padrão" on:mousedown|preventDefault on:click={() => defaultValue !== null && mudar(defaultValue)}></button>{/if}
    </label>
    <button type="button" class="v" bind:this={botao} {disabled} aria-haspopup="dialog" aria-expanded={aberto} aria-label="{rotulo}: {texto}" title={texto} on:click={() => (aberto = !aberto)}>
        <span class="pastilha" class:vazia={vazio} style="--luz-cor-valor: {vazio ? 'transparent' : value}"></span>
        <span class="txt">{texto}</span>
    </button>
</div>

<AliancaJanelinha ancora={botao} bind:aberto acao="cor-paleta">
    <!-- svelte-ignore a11y-click-events-have-key-events -->
    <div class="luz-cor-paleta" on:click={cliqueNaPaleta}>
        <MaterialColorInput alwaysVisible {label} {value} {allowGradients} {allowOpacity} {allowEmpty} on:input={(e) => mudar(e.detail)} />
    </div>
</AliancaJanelinha>
