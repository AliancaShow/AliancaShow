<script lang="ts">
    // Configuracoes (leva 44): escolher um valor de uma lista. O valor mostrado e sempre o que vale (um pedido recusado volta sozinho).
    import { createEventDispatcher, tick } from "svelte"

    export let valor: string
    export let opcoes: { value: string; label: string; disabled?: boolean }[] = []
    export let rotulo: string
    export let travada = false
    export let acao = ""
    /** o que dizer quando o valor guardado nao esta mais na lista (sem isto, o proprio valor) */
    export let sumiu = ""
    const dispatch = createEventDispatcher<{ muda: string }>()

    let campo: HTMLSelectElement
    // valor guardado que saiu da lista (placa tirada, modelo apagado): aparece como esta, nunca como outro
    $: falta = !opcoes.some((o) => o.value === valor)
    async function mudou() {
        const v = campo.value
        // a lista solta o cursor: com ele aqui, a seta que passa a letra trocaria este valor (no telao, se for o Visual)
        campo.blur()
        dispatch("muda", v)
        await tick()
        if (campo) campo.value = valor
    }
    // lista fechada: a tecla nunca troca o valor. Solta o cursor, e a seguinte ja e a do programa. Enter, espaco e Alt+seta abrem a lista
    function tecla(e: KeyboardEvent) {
        if (campo.matches(":open") || e.altKey || ["Tab", "Enter", " ", "Escape", "Shift", "Control", "Alt", "F4"].includes(e.key)) return
        e.preventDefault()
        campo.blur()
    }
</script>

<select class="edit" bind:this={campo} value={valor} aria-label={rotulo} data-acao={acao || null} disabled={travada} on:change={mudou} on:keydown={tecla}>
    {#if falta}<option value={valor}>{valor ? sumiu || valor : "Escolher"}</option>{/if}
    {#each opcoes as o (o.value)}<option value={o.value} disabled={o.disabled}>{o.label}</option>{/each}
</select>

<style>
    select {
        height: 32px;
        max-width: min(240px, 58%);
        min-width: 0;
        padding: 0 8px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-bt);
        box-shadow: var(--luz-bt-sombra);
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        text-overflow: ellipsis;
        cursor: pointer;
    }
    option {
        background: var(--luz-pop-opaco);
        color: var(--luz-texto);
    }
    select:disabled {
        opacity: 0.4;
        cursor: default;
    }
    select:focus-visible {
        outline: 2px solid var(--luz-anel);
        outline-offset: 1px;
    }
</style>
