<script lang="ts">
    // Configuracoes > Backup e sistema (leva 44): backup, quem usa, este computador e comecar do zero. Cada parte respeita o perfil ativo.
    import type { SettingsTabs } from "../../../types/Tabs"
    import { chaveLiberada } from "../../utils/aliancaConfigSecao"
    import AliancaCfgPagina from "./AliancaCfgPagina.svelte"
    import Files from "./tabs/Files.svelte"
    import Other from "./tabs/Other.svelte"
    import AliancaCfgPerfis from "./AliancaCfgPerfis.svelte"

    export let acesso: { [k: string]: string } | undefined
    /** perfil que esconde tudo: "Quem usa" aparece assim mesmo, para dar para trocar de perfil */
    export let soPerfis = false
    const ve = (a: typeof acesso, c: SettingsTabs) => chaveLiberada(a, c)
</script>

<AliancaCfgPagina titulo="Backup e sistema">
    {#if ve(acesso, "files")}<Files />{/if}
    {#if ve(acesso, "profiles") || soPerfis}<AliancaCfgPerfis />{/if}
    {#if ve(acesso, "other")}<Other />{/if}
</AliancaCfgPagina>
