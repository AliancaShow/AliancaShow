<script lang="ts">
    import { selected } from "../../stores"
    import { gatilhoDoBloco } from "../../utils/aliancaSolteNoBlocoLogica"
    // Leva E (E2): alvo de soltar de um bloco do roteiro (a conta em utils/aliancaSolteNoBlocoLogica.ts). Nao e SelectElem: nao entra na
    // selecao, nao arrasta, e o Delete/Ctrl+X nunca agem sobre o cabecalho por causa dele. Imita so o contrato do `ondrop` (drop.ts): o
    // `.selectElem` com `data-item.index` e o `.TriggerBlock` (#end ou #start, gatilhoDoBloco) por cima de tudo enquanto ha arrasto.
    //   com slot: embrulha o cabecalho (trancado ou no ar) e, no arrasto, cobre o cabecalho inteiro: solto ali, o item entra no topo do bloco;
    //   `faixa`: a faixa fina debaixo do cabecalho de bloco vazio (tracejado discreto em repouso; "Solte aqui" acesa durante o arrasto).
    export let item: any
    /** a posicao do cabecalho do bloco no roteiro (o item entra logo abaixo dele; a acao vai para ele) */
    export let cabecalho: number
    /** arquivo vindo de fora (Explorer): o DropArea avisa, o dragstart da janela nao */
    export let fileOver = false
    export let faixa = false

    let arrastando = false
    let sobre = false
    $: ativo = arrastando || fileOver
    $: if (!ativo) sobre = false
    $: alvo = gatilhoDoBloco(cabecalho, ($selected as any)?.id)
    $: dados = JSON.stringify({ ...item, index: alvo.indice })
    function fim() {
        arrastando = false
        sobre = false
    }
</script>

<svelte:window on:dragstart={() => (arrastando = true)} on:dragend={fim} on:drop={fim} on:click={fim} />

<div class="selectElem solte" class:faixaRaiz={faixa} class:sobre data-item={dados} data-acao={faixa ? "solte-no-bloco" : "solte-no-cabecalho"} data-indice-solte={cabecalho + 1}>
    <slot />
    {#if faixa}
        <div class="faixa" class:ativa={ativo}>{ativo ? "Solte aqui" : "bloco vazio"}</div>
    {/if}
    {#if ativo}
        <span id={alvo.gatilho} class="TriggerBlock cobre" on:dragover={() => (sobre = true)} on:dragleave={() => (sobre = false)} />
    {/if}
</div>

<style>
    .solte {
        position: relative;
    }
    .faixa {
        height: 22px;
        margin: 2px 0 0 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px dashed var(--luz-linha);
        border-radius: var(--luz-raio-botao);
        color: var(--luz-mudo);
        font-size: 11px;
        opacity: 0.6;
        pointer-events: none;
    }
    .faixa.ativa {
        opacity: 1;
        border-color: var(--luz-borda-forte);
        color: var(--luz-texto);
    }
    .sobre .faixa {
        border-style: solid;
        background: var(--luz-hover);
    }
    .cobre {
        position: absolute;
        z-index: 5;
        inset: 0;
    }
    /* o cabecalho coberto acende como o realce de soltar do SelectElem */
    .solte.sobre:not(.faixaRaiz) {
        box-shadow: inset 0 0 0 2px var(--luz-borda-forte);
        border-radius: var(--luz-raio-botao);
    }
</style>
