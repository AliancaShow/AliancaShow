<script lang="ts">
    // AliancaShow (26/nov, biblioteca): as 4 raizes da arvore viram abas fixas na barra da biblioteca (nivel 1). Antes as categorias de Shows
    // empurravam Midia e Biblia para fora da tela. Mesma regra da raiz da arvore (AliancaArvore.abrirRaiz): Shows e Midia abrem em "tudo",
    // Biblia mantem a versao, Ferramentas abre o 1o filho.
    import { activeDrawerTab, drawerTabsData } from "../../stores"
    import { FILHOS_FERRAMENTAS, RAIZES, raizDaAba, type Raiz } from "../../utils/aliancaArvoreLogica"
    import { getAccess } from "../../utils/profile"
    import type { DrawerTabIds } from "../../../types/Tabs"

    $: aberta = raizDaAba($activeDrawerTab)
    $: filhosFerramentas = FILHOS_FERRAMENTAS.filter((f) => getAccess(f.id).global !== "none")
    $: raizes = RAIZES.filter((r) => (r.id === "ferramentas" ? filhosFerramentas.length > 0 : getAccess(r.abre).global !== "none"))

    function abrir(r: Raiz) {
        if (r.id === aberta) return
        if (r.id === "ferramentas") return activeDrawerTab.set((filhosFerramentas[0]?.id || "templates") as DrawerTabIds)
        activeDrawerTab.set(r.abre)
        if (r.id === "shows" || r.id === "media")
            drawerTabsData.update((a) => {
                a[r.abre] = { ...a[r.abre], activeSubTab: "all", enabled: a[r.abre]?.enabled !== false }
                return a
            })
    }
</script>

<div class="abas" role="tablist" aria-label="Biblioteca" data-acao="biblioteca-abas">
    {#each raizes as r (r.id)}
        <button type="button" role="tab" class="aba" class:on={aberta === r.id} aria-selected={aberta === r.id} data-aba={r.id} tabindex="-1" on:mousedown|preventDefault on:click={() => abrir(r)}>
            <span>{r.nome}</span>
        </button>
    {/each}
</div>

<style>
    /* leva 44: abas sao so texto; a aberta e clara. Quem salta na barra sao os botoes */
    .abas {
        display: flex;
        gap: 4px;
        margin-left: -8px;
        flex-shrink: 0;
    }
    .aba {
        height: 32px;
        display: inline-flex;
        align-items: center;
        padding: 0 8px;
        border: none;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    .aba:hover {
        background: var(--luz-campo);
        color: var(--luz-texto);
    }
    .aba.on {
        color: var(--luz-texto);
    }
</style>
