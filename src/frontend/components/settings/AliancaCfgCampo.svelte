<script lang="ts">
    // Configuracoes (leva 44): campo de texto ou numero. Grava ao sair do campo ou no Enter; o numero fica preso entre min e max.
    import { createEventDispatcher, tick } from "svelte"

    export let valor: string | number
    export let rotulo: string
    export let tipo: "text" | "number" | "password" = "text"
    export let min: number | null = null
    export let max: number | null = null
    export let passo: number | null = null
    export let exemplo = ""
    export let largura = 200
    export let travado = false
    export let unidade = ""
    /** campo vazio grava vazio (senao volta ao que era) */
    export let vazio = false
    export let acao = ""
    const dispatch = createEventDispatcher<{ muda: any }>()

    let campo: HTMLInputElement
    async function mudou() {
        let v: string | number = campo.value.trim()
        if (tipo === "number") {
            const n = Number(v)
            if (v !== "" && Number.isFinite(n)) dispatch("muda", Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)))
        } else if (v || vazio) dispatch("muda", v)
        await tick()
        if (campo) campo.value = String(valor ?? "")
    }
</script>

<span class="campo">
    <input class="luz-entrada edit" style="width: {largura}px" bind:this={campo} value={valor} type={tipo} min={min ?? undefined} max={max ?? undefined} step={passo ?? undefined} placeholder={exemplo} aria-label={rotulo} data-acao={acao || null} disabled={travado} spellcheck="false" autocomplete="off" on:change={mudou} on:keydown={(e) => e.key === "Enter" && campo.blur()} />
    {#if unidade}<i>{unidade}</i>{/if}
</span>

<style>
    .campo {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        max-width: 62%;
    }
    input {
        max-width: 100%;
        min-width: 0;
    }
    input[type="number"] {
        text-align: right;
    }
    i {
        font-style: normal;
        font-size: 13px;
        color: var(--luz-mudo);
    }
</style>
