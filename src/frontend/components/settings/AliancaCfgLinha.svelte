<script lang="ts">
    // Configuracoes (leva 44): UMA linha de ajuste. Nome (e uma frase curta) a esquerda, controle a direita; o que aparece so quando pedido vai
    // no slot `mais`, dentro da mesma linha. `ajuste` e o nome que a busca procura (aliancaConfigBusca.ts).
    import { ajusteAchado } from "../../utils/aliancaConfigSecao"

    export let nome: string
    export let dica = ""
    export let ajuste = ""
    export let acao = ""
    export let alerta = false

    let raiz: HTMLElement
    $: achado = !!ajuste && $ajusteAchado === ajuste
    $: if (achado && raiz) raiz.scrollIntoView({ block: "center" })
</script>

<div class="cfgLinha" class:achado data-ajuste={ajuste || null} data-acao={acao || null} bind:this={raiz}>
    <div class="linha">
        <div class="texto">
            {nome}
            {#if dica}<small class:alerta>{dica}</small>{/if}
        </div>
        <slot />
    </div>
    {#if $$slots.mais}<slot name="mais" />{/if}
</div>

<style>
    :global(.cfgLinha) + .cfgLinha {
        border-top: 1px solid var(--luz-linha);
    }
    .linha {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 48px;
        padding: 6px 12px 6px 16px;
        box-sizing: border-box;
    }
    .texto {
        flex: 1;
        min-width: 0;
        font-size: 14px;
        font-weight: 500;
        color: var(--luz-texto);
        overflow-wrap: anywhere;
    }
    small {
        display: block;
        font-size: 13px;
        font-weight: 400;
        line-height: 1.4;
        color: var(--luz-mudo);
    }
    small.alerta {
        color: var(--luz-ambar);
    }
    .achado {
        background: var(--luz-gelo-lavagem);
    }
</style>
