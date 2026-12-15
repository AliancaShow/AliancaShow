<script lang="ts">
    import { selected } from "../../stores"
    import { gatilhoDoBloco, gatilhoDoFim } from "../../utils/aliancaSolteNoBlocoLogica"
    import { validateDrop } from "../helpers/drop"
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
    /**
     * Leva J (decisão 5): o cabeçalho COMUM (não trancado, fora do ar). `noFim` = onde o bloco acaba (a posição de entrada): solto no cabeçalho,
     * o item entra no FIM do bloco. Só cobre quando o arrasto vem de fora do roteiro (biblioteca, mídia, arquivo): reordenar itens do roteiro
     * ("show") e soltar uma ação no cabeçalho seguem pelo SelectElem de sempre.
     */
    export let noFim: number | null = null
    /** revisão B2: lápide e rodapé (no ramo do cabeçalho comum) não acendem alvo nenhum */
    export let semAlvo = false

    let arrastando = false
    let sobre = false
    $: deFora = fileOver || (arrastando && validateDrop("project", ($selected as any)?.id))
    $: ativo = !semAlvo && (noFim === null ? arrastando || fileOver : deFora)
    $: if (!ativo) sobre = false
    $: alvo = noFim === null ? gatilhoDoBloco(cabecalho, ($selected as any)?.id) : gatilhoDoFim(noFim, ($selected as any)?.id)
    $: dados = JSON.stringify({ ...item, index: alvo.indice })
    function fim() {
        arrastando = false
        sobre = false
    }
</script>

<svelte:window on:dragstart={() => (arrastando = true)} on:dragend={fim} on:drop={fim} on:click={fim} />

<div class="selectElem solte" class:faixaRaiz={faixa} class:sobre data-item={dados} data-acao={faixa ? "solte-no-bloco" : noFim === null ? "solte-no-cabecalho" : "solte-no-fim-do-bloco"} data-indice-solte={noFim === null ? cabecalho + 1 : noFim} data-indice={faixa ? cabecalho : undefined} data-id={faixa ? item?.id : undefined}>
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
