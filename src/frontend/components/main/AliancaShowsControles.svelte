<script lang="ts">
    // Cabine 27/nov: exibicao da pasta Shows, no mesmo icone da Midia. "Colunas" = os nomes em colunas de 300 px (com o cantor discreto ao
    // lado); "Lista" = uma linha por musica com Cantor, Categoria, Ultima vez no ar e Criada, ordenavel pelo cabecalho. Fica em drawerTabsData.
    import { createEventDispatcher } from "svelte"
    import { drawerTabsData } from "../../stores"

    const dispatch = createEventDispatcher<{ escolheu: void }>()

    $: lista = ($drawerTabsData.shows as any)?.aliancaExibicao === "lista"
    function modo(m: "colunas" | "lista") {
        drawerTabsData.update((a) => {
            a.shows = { ...(a.shows || { enabled: true, activeSubTab: "all" }), aliancaExibicao: m } as any
            return a
        })
        dispatch("escolheu")
    }
</script>

<!-- leva 44: linhas do ⋯ da biblioteca (AliancaBibliotecaPainel) -->
<div data-acao="shows-controles">
    <div class="sec">Ver como</div>
    <button class="item" role="menuitemradio" aria-checked={!lista} data-acao="shows-colunas" tabindex="-1" on:mousedown|preventDefault on:click={() => modo("colunas")}><span class="ck">{!lista ? "✓" : ""}</span>Colunas</button>
    <button class="item" role="menuitemradio" aria-checked={lista} data-acao="shows-lista" tabindex="-1" on:mousedown|preventDefault on:click={() => modo("lista")}><span class="ck">{lista ? "✓" : ""}</span>Lista com detalhes</button>
</div>
