<script lang="ts">
    // Leiaute v2: o centro. Em Mostrar: cabecalho + a grade de slides de `Show.svelte` em colunas automaticas
    // (`colunasDaGrade`: repeat(auto-fill, minmax(180px, 1fr)) do prototipo). Em Editar (commit 9): o editor de hoje, sem acabamento (D1).
    // Leva F: a linha de pilulas de origem (Visual e modelo de cada saida) saiu da tela e mora no menu ⋮ ("Saídas e modelos"); o tamanho dos
    // slides (colunas) e o modo de ver (Grade, So texto) vem da escolha do operador, guardada por maquina (aliancaMostrarVista).
    import { onMount } from "svelte"
    import { colunasDaGrade } from "../../utils/aliancaTelaLogica"
    import { colunasEfetivas, letraEfetiva } from "../../utils/aliancaMostrarLogica"
    import { vistaMostrar } from "../../utils/aliancaMostrarVista"
    import { numeroDigitado } from "../../utils/aliancaNumeroPendente"
    import Show from "../show/Show.svelte"
    import AliancaCentroCabecalho from "./AliancaCentroCabecalho.svelte"

    let largura = 1274
    $: automatico = colunasDaGrade(largura)
    $: colunas = colunasEfetivas($vistaMostrar, automatico)
    // leva G (G3): a letra do So texto (a escolha do − / + ou o automatico pela largura), para o AliancaSlidesTexto pela variavel --letra-texto
    $: letra = letraEfetiva($vistaMostrar, largura)
    let corpo: HTMLElement
    onMount(() => {
        const ro = new ResizeObserver(() => (largura = corpo?.clientWidth || largura))
        ro.observe(corpo)
        return () => ro.disconnect()
    })
</script>

<AliancaCentroCabecalho {automatico} {largura} />
<div class="moldura">
    <div class="corpo" bind:this={corpo} data-acao="grade-slides" data-modo={$vistaMostrar.modo} style="--letra-texto: {letra}px">
        <Show {colunas} modo={$vistaMostrar.modo} />
    </div>
    {#if $numeroDigitado}
        <!-- leva F (F3): o numero digitado esperando o Enter (some sozinho em 2 s) -->
        <div class="numero" data-acao="numero-digitado" aria-live="polite">→ {$numeroDigitado} <small>Enter</small></div>
    {/if}
</div>

<style>
    .moldura {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .corpo {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow: auto;
        scroll-behavior: smooth;
        margin: 0 8px 8px;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-poco);
        box-shadow: var(--luz-poco-sombra);
    }
    .numero {
        position: absolute;
        z-index: 20;
        right: 16px;
        bottom: 16px;
        padding: 8px 14px;
        border-radius: var(--luz-raio-menu);
        background: var(--luz-pop-opaco);
        box-shadow:
            var(--luz-sombra-pop),
            inset 0 0 0 1px var(--luz-borda-forte);
        color: var(--luz-texto);
        font-size: 22px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        pointer-events: none;
    }
    .numero small {
        margin-left: 6px;
        font-size: 11px;
        font-weight: 600;
        color: var(--luz-mudo);
    }
</style>
