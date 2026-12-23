<script lang="ts">
    // Leva F (F2): o tamanho dos slides (− / colunas / +) e o modo de ver (Grade, So texto). Leva 44: duas linhas no ⋯ do centro.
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
    <div class="lin">
        <span>Ver como</span>
        <div class="luz-seg modos" role="radiogroup" aria-label="Modo de ver">
            {#each MODOS as m (m.id)}
                <button type="button" class="m" class:on={$vistaMostrar.modo === m.id} role="radio" aria-checked={$vistaMostrar.modo === m.id} aria-label={m.nome} data-acao="modo-{m.id}" data-title={m.dica} tabindex="-1" on:mousedown|preventDefault on:click={() => modo(m.id)}>
                    {m.id === "grade" ? "Slides" : "Só texto"}
                </button>
            {/each}
        </div>
    </div>
    <div class="lin">
        <span>{emTexto ? "Tamanho da letra" : "Slides por linha"}</span>
        {#if emGrade}
            <div class="tam" role="group" aria-label="Tamanho dos slides">
                <button type="button" class="b" data-acao="slides-maiores" data-title="Menos por linha: slides maiores" aria-label="Slides maiores" disabled={!podeMudar($vistaMostrar, automatico, "maior")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanho("maior")}>−</button>
                <button type="button" class="n" data-acao="colunas" data-title={$vistaMostrar.colunas === null ? "Automático pela largura" : "Voltar ao automático"} tabindex="-1" on:mousedown|preventDefault on:click={() => vistaMostrar.update((v) => ({ ...v, colunas: VISTA_PADRAO.colunas }))}>
                    {colunas}{#if $vistaMostrar.colunas === null}<small>auto</small>{/if}
                </button>
                <button type="button" class="b" data-acao="slides-menores" data-title="Mais por linha: slides menores" aria-label="Slides menores" disabled={!podeMudar($vistaMostrar, automatico, "menor")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanho("menor")}>+</button>
            </div>
        {:else if emTexto}
            <div class="tam" role="group" aria-label="Tamanho da letra">
                <button type="button" class="b" data-acao="letra-menor" data-title="Letra menor" aria-label="Letra menor" disabled={!podeMudarLetra($vistaMostrar, largura, "menor")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanhoDaLetra("menor")}>−</button>
                <button type="button" class="n" data-acao="letra" data-title={$vistaMostrar.letra === null ? "Letra automática pela largura" : "Voltar ao automático"} tabindex="-1" on:mousedown|preventDefault on:click={() => vistaMostrar.update((v) => ({ ...v, letra: VISTA_PADRAO.letra }))}>
                    Aa {letra}{#if $vistaMostrar.letra === null}<small>auto</small>{/if}
                </button>
                <button type="button" class="b" data-acao="letra-maior" data-title="Letra maior" aria-label="Letra maior" disabled={!podeMudarLetra($vistaMostrar, largura, "maior")} tabindex="-1" on:mousedown|preventDefault on:click={() => tamanhoDaLetra("maior")}>+</button>
            </div>
        {/if}
    </div>
</div>

<style>
    .vista {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 4px 4px 4px 12px;
    }
    .lin {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 32px;
        font-size: 13px;
    }
    .tam {
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: var(--luz-raio-cartao);
        background: var(--luz-trilho);
        box-shadow: var(--luz-entrada-sombra);
    }
    .tam button {
        height: 28px;
        min-width: 32px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 0 4px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 15px;
        cursor: pointer;
    }
    .tam button:hover:not(:disabled) {
        background: var(--luz-hover);
    }
    .tam button:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .tam .n {
        min-width: 48px;
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    .n small {
        font-size: 11px;
        font-weight: 500;
        color: var(--luz-mudo);
    }
</style>
