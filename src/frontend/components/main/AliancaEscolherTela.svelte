<script lang="ts">
    // Leva 44 (Mostrar): a coluna da direita mostra UMA tela por vez. Aqui: o nome da tela que se esta vendo e a janelinha com todas (miniatura ao
    // vivo so com a janelinha aberta: cada captura custa). Olhar outra tela nao muda nada no telao. Ponto ambar = outra tela com problema
    // (queda ou monitor desconectado, os mesmos avisos fixos da linha do pe).
    import { createEventDispatcher } from "svelte"
    import { outputDisplay, outputs, styles } from "../../stores"
    import { avisos } from "../../utils/aliancaAvisos"
    import { proporcaoDaSaida } from "../../utils/aliancaCamadasLogica"
    import { telasComProblema } from "../../utils/aliancaVerTela"
    import { getResolution } from "../helpers/output"
    import AliancaCaptura from "../output/AliancaCaptura.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import AliancaPreviaDesenhada from "./AliancaPreviaDesenhada.svelte"

    export let ids: string[] = []
    export let principal = ""
    export let vendo = ""

    const dispatch = createEventDispatcher<{ ver: string }>()
    let aberto = false
    let botao: HTMLElement
    const nomeDe = (id: string, _o?: unknown) => $outputs[id]?.name || "Saída"
    const resDe = (id: string, ..._deps: unknown[]) => getResolution(null, [$outputs, $styles], false, id) || { width: 1920, height: 1080 }
    $: problema = telasComProblema($avisos, ids)
    $: outraComProblema = [...problema].some((id) => id !== vendo)

    function ver(id: string) {
        dispatch("ver", id === principal ? "" : id)
        aberto = false
    }
</script>

<button type="button" class="nome" class:aberto data-acao="escolher-tela" aria-haspopup="listbox" aria-expanded={aberto} tabindex="-1" data-title={aberto ? "" : "Ver outra tela"} disabled={ids.length < 2} bind:this={botao} on:mousedown|preventDefault on:click={() => (aberto = !aberto)}>
    <span class="t">{vendo ? nomeDe(vendo, $outputs) : "Nenhuma tela"}</span>
    {#if outraComProblema}<i class="al" data-acao="tela-com-problema" title="Outra tela com problema" />{/if}
    {#if ids.length > 1}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>{/if}
</button>

<AliancaJanelinha cortina ancora={botao} bind:aberto alinhar="esquerda" larguraMin={320} papel="listbox" acao="telas-lista">
    <div class="lista" data-acao="outras-telas">
        {#each ids as id (id)}
            {@const r = resDe(id, $outputs, $styles)}
            <button type="button" role="option" aria-selected={id === vendo} class="tl" class:on={id === vendo} data-saida={id} tabindex="-1" on:mousedown|preventDefault on:click={() => ver(id)}>
                <span class="mini"><AliancaCaptura outputId={id} proporcao="{r.width}/{r.height}"><AliancaPreviaDesenhada outputId={id} /></AliancaCaptura></span>
                <span class="tx">
                    <b>{nomeDe(id, $outputs)}</b>
                    <small class:ruim={problema.has(id)}>{problema.has(id) ? "Com problema" : !$outputDisplay ? "Desligada" : id === principal ? "Principal" : proporcaoDaSaida(r.width, r.height)}</small>
                </span>
            </button>
        {/each}
    </div>
</AliancaJanelinha>

<style>
    .nome {
        height: 32px;
        min-width: 0;
        max-width: 100%;
        display: flex;
        align-items: center;
        gap: 8px;
        margin-left: -8px;
        padding: 0 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 15px;
        font-weight: 650;
        cursor: pointer;
    }
    .nome:disabled {
        cursor: default;
    }
    .nome:hover:not(:disabled),
    .nome.aberto {
        background: var(--luz-hover);
    }
    .t {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .nome svg {
        width: 12px;
        height: 12px;
        flex-shrink: 0;
        fill: none;
        stroke: var(--luz-mudo);
        stroke-width: 1.8;
        stroke-linecap: round;
    }
    .al {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--luz-ambar);
        box-shadow: 0 0 0 3px var(--luz-ambar-lavagem);
    }
    .lista {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .tl {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .tl:hover,
    .tl.on {
        background: var(--luz-hover);
    }
    .mini {
        width: 96px;
        height: 54px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-thumb);
        overflow: hidden;
    }
    .tx {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .tx b {
        font-size: 13px;
        font-weight: 600;
    }
    .tx small {
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .tx small.ruim {
        color: var(--luz-ambar);
        font-weight: 600;
    }
</style>
