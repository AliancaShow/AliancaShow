<script lang="ts">
    // A linha do item que o operador acabou de tirar do roteiro (André 30/nov): o item JA saiu do projeto; a linha so oferece o
    // Desfazer por uns segundos, com a contagem e uma barra que esvazia. Quem conta o prazo e AliancaRoteiro (aliancaTiradoPrazoLogica).
    // Sem aria-live na contagem (o leitor de tela falaria a cada segundo); o Desfazer fica fora do Tab como o resto da lista: o Ctrl+Z desfaz.
    import { createEventDispatcher } from "svelte"
    import { PRAZO_TIRADO_MS, segundosRestantes, type LinhaTirada } from "../../utils/aliancaTiradoPrazoLogica"

    export let linha: LinhaTirada
    /** o item tirado ainda esta no telao (os ponteiros seguram ate o operador avancar) */
    export let aindaNoAr = false

    const dispatch = createEventDispatcher<{ desfazer: string }>()
    $: seg = segundosRestantes(linha.resta)
    $: cheio = Math.round((linha.resta / PRAZO_TIRADO_MS) * 1000) / 10
</script>

<div class="tirado" role="listitem" data-acao="roteiro-tirado" data-chave={linha.chave}>
    <span class="tn">{linha.nome}</span>
    <span class="tr">removido{aindaNoAr ? " · ainda no ar" : ""} · {seg} s</span>
    {#if !linha.semBotao}
        <button class="td" tabindex="-1" data-acao="roteiro-tirado-desfazer" data-title="Põe o item de volta no mesmo lugar. Ctrl+Z também desfaz" on:mousedown|stopPropagation on:click|stopPropagation={() => dispatch("desfazer", linha.chave)}>Desfazer</button>
    {/if}
    <span class="barra" aria-hidden="true"><span class="cheio" style="width: {cheio}%" /></span>
</div>

<style>
    .tirado {
        position: relative;
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 30px;
        padding: 0 8px 0 12px;
        font-size: 12px;
        color: var(--luz-mudo);
        background: var(--luz-campo);
        border-radius: var(--luz-raio-botao);
        overflow: hidden;
    }
    .tn {
        flex: 0 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .tr {
        flex: none;
        font-variant-numeric: tabular-nums;
    }
    .td {
        flex: none;
        margin-left: auto;
        height: 22px;
        padding: 0 8px;
        border: 1px solid var(--luz-borda-forte);
        border-radius: var(--luz-raio-botao);
        /* a linha ja e luz-campo: o botao sobe um degrau (luz-hover) para nao sumir no fundo; no hover, mais um (luz-borda) */
        background: var(--luz-hover);
        font: inherit;
        font-size: 11px;
        font-weight: 600;
        color: var(--luz-texto);
        cursor: pointer;
    }
    .td:hover {
        background: var(--luz-borda);
    }
    .barra {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 2px;
        background: var(--luz-barra-fundo);
    }
    .cheio {
        display: block;
        height: 100%;
        background: var(--luz-barra-cheio);
        transition: width 250ms linear;
    }
</style>
