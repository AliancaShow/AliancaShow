<script lang="ts">
    // Configuracoes (leva 44): o painel da direita de cada secao: cabecalho (titulo, acoes da secao, Voltar como estava, fechar) e o miolo.
    import { getContext } from "svelte"
    import { alteracoesNaoSalvas } from "../../utils/aliancaConfigRascunho"

    export let titulo: string
    /** o miolo ocupa tudo, sem coluna estreita (Telas e o mapa de som) */
    export let largo = false
    const { voltar, fechar, aviso } = getContext<any>("aliancaConfig")
</script>

<header class="cab" data-acao="pagina-cabecalho">
    <h1>{titulo}</h1>
    <span class="aviso" data-acao="pagina-aviso" role="status" aria-live="polite">{$aviso}</span>
    <slot name="acoes" />
    {#if $alteracoesNaoSalvas}
        <button type="button" class="luz-bt" data-acao="pagina-voltar" data-title="Desfaz o que você mudou aqui desde que abriu. Não volta: criar, ligar ou mover tela, ligar ou deixar a NDI transparente, transmitir, listas, contas, pasta e logo" on:click={voltar}>Voltar como estava</button>
    {/if}
    <button type="button" class="luz-ic" data-acao="pagina-fechar" aria-label="Fechar" data-title="Fechar (Esc)" on:click={fechar}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
    </button>
</header>
<div class="rolagem" data-acao="config-pagina">
    <div class="miolo" class:largo><slot /></div>
</div>

<style>
    .cab {
        flex-shrink: 0;
        min-height: 64px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 16px 0 24px;
        box-sizing: border-box;
    }
    h1 {
        margin: 0;
        font-size: 20px;
        font-weight: 650;
        color: var(--luz-texto);
        white-space: nowrap;
    }
    .aviso {
        flex: 1;
        min-width: 0;
        padding: 0 12px;
        text-align: right;
        font-size: 13px;
        color: var(--luz-mudo);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .rolagem {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 0 24px 32px;
    }
    .miolo {
        max-width: 820px;
    }
    .miolo.largo {
        max-width: none;
        min-height: 100%;
    }
</style>
