<script lang="ts">
    // Leiaute v2, fatia 1, commit 4: as paginas do menu (Configuracoes, Telas e monitor de retorno, Ferramentas da saida) ocupam o corpo
    // inteiro, com as pecas de hoje em tres colunas. Fatia 4: ganham a forma final, um cabecalho com o nome da pagina e o botao "Fechar"
    // (volta a Mostrar ou Editar, de onde veio, pela porta `trocarTela`) e "Salvar" e as colunas viram paineis no tema Luz. O topo fica; Mostrar e Editar tambem voltam.
    // Leva 44: Configuracoes e uma casca propria (AliancaConfiguracoes), sem Salvar nem Descartar: tudo vale na hora e vai ao disco sozinho.
    // Qualquer outra pagina nunca chega aqui: AliancaTela a recusa com falhaAlta.
    import DrawSettings from "../draw/DrawSettings.svelte"
    import DrawTabs from "../draw/DrawTabs.svelte"
    import DrawSlide from "../draw/Slide.svelte"
    import AliancaConfiguracoes from "../settings/AliancaConfiguracoes.svelte"
    import StageLayout from "../stage/StageLayout.svelte"
    import StageLayouts from "../stage/StageLayouts.svelte"
    import StageTools from "../stage/StageTools.svelte"
    import { onDestroy } from "svelte"
    import { activeStage, statusIndicator } from "../../stores"
    import { trocarTela } from "../../utils/aliancaTela"
    import { abrirModelosDeSlides } from "../../utils/aliancaModelosRetorno"
    import { save } from "../../utils/save"

    export let pagina: "settings" | "stage" | "draw"
    /** a tela de onde a pagina foi aberta (Mostrar ou Editar): o Fechar volta para la */
    export let origem: "show" | "edit" = "show"
    export let esq = 280
    export let dir = 330

    // 25/nov ("aprovo papeis-saida"): a pagina "stage" e o editor dos MODELOS DE RETORNO; abre pela aba Retorno de Editar > Modelos
    const TITULOS = { stage: "Modelos de retorno", draw: "Ferramentas da saída" }
    function fechar() {
        if (origem === "edit") trocarTela("edit", "voltar-de-pagina")
        else trocarTela("show", "voltar-de-pagina")
    }

    // Salvar: o mesmo `save()` do Ctrl+S. Confirma em texto discreto; se o aviso de "salvo" nao vier, diz isso (nunca fica mudo).
    let aviso = ""
    let esperando = false
    let tEspera: ReturnType<typeof setTimeout> | null = null
    let tAviso: ReturnType<typeof setTimeout> | null = null
    function dizer(texto: string, ms = 3000) {
        aviso = texto
        if (tAviso) clearTimeout(tAviso)
        tAviso = setTimeout(() => (aviso = ""), ms)
    }
    function salvar() {
        esperando = true
        aviso = "Salvando…"
        if (tEspera) clearTimeout(tEspera)
        tEspera = setTimeout(() => {
            if (esperando) {
                esperando = false
                dizer("Não consegui confirmar que salvou", 6000)
            }
        }, 5000)
        save()
    }
    $: if (esperando && $statusIndicator === "saved") {
        esperando = false
        if (tEspera) clearTimeout(tEspera)
        dizer("Salvo ✓")
    }
    onDestroy(() => {
        if (tEspera) clearTimeout(tEspera)
        if (tAviso) clearTimeout(tAviso)
    })
</script>

<div class="corpoPagina luz-pele" data-pagina={pagina}>
    {#if pagina === "settings"}
        <AliancaConfiguracoes {fechar} />
    {:else}
        <header class="cab" data-acao="pagina-cabecalho">
            <h1>{TITULOS[pagina]}</h1>
            {#if pagina === "stage"}
                <div class="tiposModelo" role="tablist" data-acao="modelos-tipo">
                    <button type="button" role="tab" aria-selected="false" tabindex="-1" data-tipo="slides" on:mousedown|preventDefault on:click={abrirModelosDeSlides}>Slides</button>
                    <button type="button" role="tab" aria-selected="true" class="on" tabindex="-1" data-tipo="retorno">Retorno</button>
                </div>
            {/if}
            <div class="acoes">
                <span class="aviso" data-acao="pagina-aviso" role="status" aria-live="polite">{aviso}</span>
                <button class="salvar" data-acao="pagina-salvar" data-title="Salvar (Ctrl+S)" tabindex="-1" on:mousedown|preventDefault on:click={salvar}>Salvar</button>
                <button class="fechar" data-acao="pagina-fechar" data-title={origem === "edit" ? "Voltar a Editar" : "Voltar a Mostrar"} tabindex="-1" on:mousedown|preventDefault on:click={fechar}>Fechar</button>
            </div>
        </header>
        <div class="cols">
            <div class="col" style="width: {esq}px">
                {#if pagina === "stage"}<StageLayouts />{:else}<DrawTabs />{/if}
            </div>
            <div class="meio">
                {#if pagina === "stage"}<StageLayout />{:else}<DrawSlide />{/if}
            </div>
            {#if pagina !== "stage" || $activeStage.id}
                <div class="col" style="width: {dir}px">
                    {#if pagina === "stage"}<StageTools />{:else}<DrawSettings />{/if}
                </div>
            {/if}
        </div>
    {/if}
</div>

<style>
    .corpoPagina {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-sizing: border-box;
    }
    .tiposModelo {
        display: flex;
        gap: 2px;
        margin: 0 auto 0 16px;
        padding: 2px;
        border-radius: 7px;
        background: var(--luz-trilho);
    }
    .tiposModelo button {
        height: 26px;
        padding: 0 14px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
    }
    .tiposModelo button.on {
        background: var(--luz-texto);
        color: var(--luz-tinta);
        cursor: default;
    }
    .cab {
        flex-shrink: 0;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 8px 0 16px;
        border-radius: var(--luz-raio-cartao);
        background: var(--luz-superficie);
        box-shadow: var(--luz-superficie-sombra);
        color: var(--luz-texto);
        font-family: var(--luz-fonte);
    }
    .cab h1 {
        margin: 0;
        font-size: 17px;
        font-weight: 700;
        font-variation-settings: "wdth" 118;
        letter-spacing: -0.01em;
        color: var(--luz-texto);
    }
    .acoes {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .aviso {
        font-size: 12px;
        color: var(--luz-mudo);
        margin-right: 4px;
    }
    .salvar,
    .fechar {
        height: var(--luz-botao-h);
        padding: 0 14px;
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-acao);
        background: var(--luz-campo);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-texto);
        cursor: pointer;
    }
    .fechar:hover {
        background: var(--luz-hover);
        border-color: var(--luz-borda-forte);
    }
    /* um so primario por tela: Salvar */
    .salvar {
        border-color: var(--luz-texto);
        background: var(--luz-texto);
        color: var(--luz-tinta);
    }
    .salvar:hover {
        background: var(--luz-branco-suave);
    }
    .cols {
        flex: 1;
        min-height: 0;
        display: flex;
        gap: 8px;
    }
    .col,
    .meio {
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow: auto;
        border-radius: var(--luz-raio-cartao);
        background: var(--luz-superficie);
        box-shadow: var(--luz-superficie-sombra);
    }
    .col {
        flex-shrink: 0;
    }
    .meio {
        flex: 1;
        min-width: 0;
        position: relative;
    }
</style>
