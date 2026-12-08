<script lang="ts">
    // Leva F (F2): no cabecalho do Mostrar, o tamanho dos slides (− / colunas / +) e o modo de ver (Grade, So texto).
    // Guardados por maquina (aliancaMostrarVista). O numero do meio volta ao automatico quando clicado.
    // Leva G (G3): no So texto o mesmo − / + muda o tamanho da letra ("Aa 30"); na Grade continua mudando as colunas. Cada modo guarda o seu.
    import { MODOS, colunasEfetivas, letraEfetiva, mudarLetra, mudarTamanho, podeMudar, podeMudarLetra, VISTA_PADRAO, type ModoMostrar } from "../../utils/aliancaMostrarLogica"
    import { vistaMostrar } from "../../utils/aliancaMostrarVista"

    export let automatico = 6
    export let largura = 1274

    $: colunas = colunasEfetivas($vistaMostrar, automatico)
    $: letra = letraEfetiva($vistaMostrar, largura)
    $: emGrade = $vistaMostrar.modo === "grade"
    $: emTexto = $vistaMostrar.modo === "texto"
    const tamanho = (d: "maior" | "menor") => vistaMostrar.update((v) => mudarTamanho(v, automatico, d))
    const tamanhoDaLetra = (d: "maior" | "menor") => vistaMostrar.update((v) => mudarLetra(v, largura, d))
    const modo = (m: ModoMostrar) => vistaMostrar.update((v) => ({ ...v, modo: m }))
</script>

<div class="vista" data-acao="centro-vista">
    {#if emGrade}
        <div class="tam" role="group" aria-label="Tamanho dos slides">
            <button type="button" class="b" data-acao="slides-maiores" data-title="Slides maiores" aria-label="Slides maiores" disabled={!podeMudar($vistaMostrar, automatico, "maior")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanho("maior")}>+</button>
            <button type="button" class="n" data-acao="colunas" data-title={$vistaMostrar.colunas === null ? "Automático pela largura" : "Voltar ao automático"} tabindex="-1" on:mousedown|preventDefault on:click={() => vistaMostrar.update((v) => ({ ...v, colunas: VISTA_PADRAO.colunas }))}>
                {colunas}{#if $vistaMostrar.colunas === null}<small>auto</small>{/if}
            </button>
            <button type="button" class="b" data-acao="slides-menores" data-title="Slides menores" aria-label="Slides menores" disabled={!podeMudar($vistaMostrar, automatico, "menor")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanho("menor")}>−</button>
        </div>
    {:else if emTexto}
        <div class="tam" role="group" aria-label="Tamanho da letra">
            <button type="button" class="b" data-acao="letra-maior" data-title="Letra maior" aria-label="Letra maior" disabled={!podeMudarLetra($vistaMostrar, largura, "maior")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanhoDaLetra("maior")}>+</button>
            <button type="button" class="n" data-acao="letra" data-title={$vistaMostrar.letra === null ? "Letra automática pela largura" : "Voltar ao automático"} tabindex="-1" on:mousedown|preventDefault on:click={() => vistaMostrar.update((v) => ({ ...v, letra: VISTA_PADRAO.letra }))}>
                Aa {letra}{#if $vistaMostrar.letra === null}<small>auto</small>{/if}
            </button>
            <button type="button" class="b" data-acao="letra-menor" data-title="Letra menor" aria-label="Letra menor" disabled={!podeMudarLetra($vistaMostrar, largura, "menor")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanhoDaLetra("menor")}>−</button>
        </div>
    {/if}
    <div class="modos" role="radiogroup" aria-label="Modo de ver">
        {#each MODOS as m (m.id)}
            <button type="button" class="m" class:ligado={$vistaMostrar.modo === m.id} role="radio" aria-checked={$vistaMostrar.modo === m.id} aria-label={m.nome} data-acao="modo-{m.id}" data-title={m.dica} tabindex="-1" on:mousedown|preventDefault on:click={() => modo(m.id)}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                    {#if m.id === "grade"}
                        <rect x="1.5" y="2" width="5.5" height="5" rx="1" /><rect x="9" y="2" width="5.5" height="5" rx="1" /><rect x="1.5" y="9" width="5.5" height="5" rx="1" /><rect x="9" y="9" width="5.5" height="5" rx="1" />
                    {:else}
                        <rect x="1.5" y="2.5" width="13" height="1.6" rx="0.8" /><rect x="1.5" y="6" width="10" height="1.6" rx="0.8" /><rect x="1.5" y="9.5" width="13" height="1.6" rx="0.8" /><rect x="1.5" y="13" width="8" height="1.6" rx="0.8" />
                    {/if}
                </svg>
            </button>
        {/each}
    </div>
</div>

<style>
    .vista {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
    }
    .tam,
    .modos {
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: var(--luz-raio-seg);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
    }
    button {
        height: 26px;
        min-width: 26px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 2px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto-80);
        font: inherit;
        font-size: 15px;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    button:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .n {
        min-width: 34px;
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    .n small {
        font-size: 9px;
        font-weight: 600;
        color: var(--luz-mudo);
    }
    .m svg {
        width: 15px;
        height: 15px;
        fill: currentColor;
    }
    .m.ligado {
        background: var(--luz-hover);
        color: var(--luz-texto);
        box-shadow: inset 0 0 0 1px var(--luz-borda-forte);
    }
</style>
