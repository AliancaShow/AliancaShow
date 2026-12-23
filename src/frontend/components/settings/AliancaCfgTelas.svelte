<script lang="ts">
    // Configuracoes > Telas (leva 44): os cartoes das telas em cima; embaixo, a tela escolhida.
    import { OUTPUT } from "../../../types/Channels"
    import { chaveLiberada } from "../../utils/aliancaConfigSecao"
    import { lerTelasDoSistema } from "../../utils/aliancaConfigTelas"
    import { send } from "../../utils/request"
    import AliancaCfgPagina from "./AliancaCfgPagina.svelte"
    import AliancaCfgVisuais from "./AliancaCfgVisuais.svelte"
    import Outputs from "./tabs/Outputs.svelte"
    import OutputsTabs from "./tabs/OutputsTabs.svelte"

    export let acesso: { [k: string]: string } | undefined

    $: verSaida = chaveLiberada(acesso, "display_settings")
    $: verConteudo = chaveLiberada(acesso, "styles")
    let cartoes: OutputsTabs

    async function identificar() {
        send(OUTPUT, ["IDENTIFY_SCREENS"], (await lerTelasDoSistema()).telas)
    }
</script>

<AliancaCfgPagina titulo="Telas" largo>
    <svelte:fragment slot="acoes">
        {#if verConteudo}<AliancaCfgVisuais />{/if}
        {#if verSaida}
            <button type="button" class="luz-bt" data-acao="saidas-identificar" data-ajuste="identificar" on:click={identificar}>Mostrar números nas telas</button>
            <button type="button" class="luz-bt" data-acao="saidas-nova" data-ajuste="nova-tela" on:click={(e) => cartoes.criar(e)}>Nova tela</button>
        {/if}
    </svelte:fragment>
    <OutputsTabs bind:this={cartoes} />
    <Outputs {verConteudo} {verSaida} />
</AliancaCfgPagina>
