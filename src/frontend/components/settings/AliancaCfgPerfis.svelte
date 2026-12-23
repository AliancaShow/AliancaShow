<script lang="ts">
    // Configuracoes > Backup e sistema > Quem usa (leva 44): os perfis abrem dentro da linha.
    import { activeProfile, profiles } from "../../stores"
    import { triggerFunction } from "../../utils/common"
    import AliancaCfgGrupo from "./AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "./AliancaCfgLinha.svelte"
    import Profiles from "./tabs/Profiles.svelte"
    import ProfilesButtons from "./tabs/ProfilesButtons.svelte"
    import ProfilesTabs from "./tabs/ProfilesTabs.svelte"

    let aberto = false
    $: nomes = Object.keys($profiles).filter((id) => id !== "admin")
    $: ativo = $activeProfile ? $profiles[$activeProfile]?.name : ""
    function criar() {
        aberto = true
        setTimeout(() => triggerFunction("create_profile"), 50)
    }
</script>

<AliancaCfgGrupo titulo="Quem usa">
    <AliancaCfgLinha nome="Perfis" ajuste="perfis" dica={ativo ? `Usando agora: ${ativo}` : "Um voluntário pode ver só o que precisa"}>
        {#if nomes.length || aberto}
            <button type="button" class="luz-bt" class:on={aberto} data-acao="perfis-abrir" aria-expanded={aberto} on:click={() => (aberto = !aberto)}>{aberto ? "Fechar" : "Abrir"}</button>
        {:else}
            <button type="button" class="luz-bt" data-acao="perfis-criar" on:click={criar}>Criar perfil</button>
        {/if}
        <div slot="mais">
            {#if aberto}
                <div class="perfis" data-acao="perfis">
                    <ProfilesTabs />
                    <div class="usar"><ProfilesButtons /></div>
                    <Profiles />
                </div>
            {/if}
        </div>
    </AliancaCfgLinha>
</AliancaCfgGrupo>

<style>
    .perfis {
        border-top: 1px solid var(--luz-linha);
        padding: 12px 12px 12px 16px;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .usar {
        display: flex;
        justify-content: flex-end;
    }
</style>
