<script lang="ts">
    // Configuracoes (leva 44): um grupo de linhas dentro do poco
    export let titulo: string
    export let acao = ""
</script>

<section class="grupo" data-acao={acao || null}>
    <h2>{titulo}</h2>
    <slot name="antes" />
    <div class="luz-poco miolo"><slot /></div>
</section>

<style>
    .grupo + :global(.grupo) {
        margin-top: 28px;
    }
    h2 {
        margin: 0 0 10px;
        font-size: 15px;
        font-weight: 650;
        color: var(--luz-texto);
        overflow: visible;
    }
    .miolo {
        padding: 4px 0;
    }
</style>
