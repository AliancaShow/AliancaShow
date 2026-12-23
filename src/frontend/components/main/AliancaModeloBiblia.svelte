<script lang="ts">
    // Leva 44: o "＋" que adiciona uma Biblia e o botao "Modelos" (a galeria unica abre na aba Biblia). O menu proprio que havia aqui
    // (Trocar modelo / Editar) saiu: escolher, editar e marcar o modelo dos versiculos novos e tudo na galeria (AliancaGaleriaModelos).
    import { activePopup } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import AliancaBotaoModelos from "./AliancaBotaoModelos.svelte"

    /** so o ＋, para quem ja tem o botao "Modelos" ao lado */
    export let soAdicionar = false
    const somenteLeitura = getAccess("scripture").global === "read"
</script>

<button type="button" class="luz-ic" data-acao="biblia-adicionar" data-title="Adicionar uma Bíblia" aria-label="Adicionar uma Bíblia" disabled={somenteLeitura} tabindex="-1" on:mousedown|preventDefault on:click={() => activePopup.set("import_scripture")}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
</button>
{#if !soAdicionar}<AliancaBotaoModelos />{/if}

<style>
    svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
    }
</style>
