<script lang="ts">
    // Leva 44: o botao "Modelos" da biblioteca, sempre no mesmo lugar. Abre a galeria unica ja na aba certa: Biblia na aba Biblia; no resto, os modelos
    // da letra da musica aberta.
    import { activeDrawerTab, activeShow } from "../../stores"
    import { abrirGaleria, fecharGaleria, galeria } from "../../utils/aliancaGaleria"

    let botao: HTMLElement
    $: showId = $activeShow?.id && ($activeShow.type || "show") === "show" ? $activeShow.id : undefined
    function alternar() {
        if ($galeria) return fecharGaleria()
        abrirGaleria($activeDrawerTab === "scripture" ? { tipo: "biblia", ancora: botao } : { tipo: "letra", showId, ancora: botao })
    }
</script>

<button type="button" class="luz-bt" class:on={!!$galeria} bind:this={botao} data-acao="modelos" tabindex="-1" on:mousedown|preventDefault|stopPropagation on:click={alternar}>Modelos</button>
