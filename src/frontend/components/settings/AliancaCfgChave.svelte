<script lang="ts">
    // Configuracoes (leva 44): a chave liga/desliga. Mostra SEMPRE o valor que vale: se o pedido nao passar (ex.: confirmar antes), ela nao anda.
    import { createEventDispatcher } from "svelte"

    export let ligada = false
    export let rotulo: string
    export let travada = false
    export let acao = ""
    export let dica = ""
    const dispatch = createEventDispatcher<{ muda: boolean }>()
</script>

<button type="button" class="chave" class:on={ligada} role="switch" aria-checked={ligada} aria-label={rotulo} data-title={dica || null} data-acao={acao || null} disabled={travada} on:click={() => dispatch("muda", !ligada)}></button>

<style>
    .chave {
        position: relative;
        width: 44px;
        height: 24px;
        flex-shrink: 0;
        padding: 0;
        border: 0;
        border-radius: var(--luz-raio-chave);
        background: var(--luz-entrada);
        box-shadow: var(--luz-entrada-sombra);
        cursor: pointer;
    }
    .chave::after {
        content: "";
        position: absolute;
        left: 3px;
        top: 3px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--luz-medio);
        box-shadow: var(--luz-imagem-sombra);
        transition: transform 0.14s;
    }
    .chave.on {
        background: var(--luz-verde);
    }
    .chave.on::after {
        transform: translateX(20px);
        background: var(--luz-branco);
    }
    .chave:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .chave:focus-visible {
        outline: 2px solid var(--luz-anel);
        outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
        .chave::after {
            transition: none;
        }
    }
</style>
