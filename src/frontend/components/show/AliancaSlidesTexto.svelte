<script lang="ts">
    // Leva F (F2): o modo "So texto" do Mostrar. A letra corrida: cada slide um paragrafo clicavel, com o numero e a cor da parte a esquerda
    // (o nome da parte no 1o slide dela). Clique = no ar, pelo MESMO caminho da grade (aliancaTocarSlide); o slide no ar fica marcado.
    // Leva G (G4): a lista e o proprio rolador (preenche o .main do Show.svelte, que centraliza na vertical e cortava o topo: "comecava no
    // Verso 3"). O slide no ar e trazido a vista rolando SO a lista (sem scrollIntoView, que rolava tambem o centro da tela).
    // Leva G (G3): a letra usa a largura do centro (sem o limite de 980 px) e o tamanho vem do − / + do cabecalho, pela variavel
    // --letra-texto que o AliancaCentro poe no .corpo (o automatico e pela largura). Numero e nome da parte acompanham.
    import { tick } from "svelte"
    import { actions, outLocked, outputs, outputSlideCache, showsCache } from "../../stores"
    import { faixasDoArranjo, rolagemPara, type ItemDoArranjo, type SlideDaVista } from "../../utils/aliancaMostrarLogica"
    import { selosDoShow } from "../../utils/aliancaTeclasMostrar"
    import { segundaLingua } from "../../utils/aliancaLinguaEstado"
    import { linhasComLingua } from "../../utils/aliancaLinguaTexto"
    import { linhasDoSlide } from "../../utils/aliancaTextoDoSlide"
    import { indicesNoAr, tocarSlide } from "../../utils/aliancaTocarSlide"
    import { _show } from "../helpers/shows"

    export let showId: string

    $: show = $showsCache[showId]
    $: layoutId = show?.settings?.activeLayout || ""
    const arranjoDe = (_s: unknown, _l: string): ItemDoArranjo[] => ((showId ? _show(showId).layouts("active").ref()[0] || [] : []) as unknown) as ItemDoArranjo[]
    $: arranjo = arranjoDe(show, layoutId)
    $: faixas = faixasDoArranjo(arranjo, (show?.slides || {}) as { [id: string]: SlideDaVista })
    $: selos = selosDoShow(showId, show, arranjo, $actions)
    $: noAr = indicesNoAr(showId, layoutId, $outputs, $outputSlideCache)

    let caixa: HTMLElement
    $: rolarAte(noAr)
    async function rolarAte(_n: Set<number>) {
        await tick()
        const p = caixa?.querySelector(".par.noar") as HTMLElement | null
        if (!caixa || !p) return
        const topo = p.getBoundingClientRect().top - caixa.getBoundingClientRect().top + caixa.scrollTop
        const alvo = rolagemPara(topo, p.offsetHeight, caixa.scrollTop, caixa.clientHeight)
        if (alvo !== null) caixa.scrollTo({ top: alvo, behavior: "smooth" })
    }
    function clicar(e: MouseEvent, indice: number) {
        if ($outLocked || e.ctrlKey || e.metaKey || e.shiftKey) return
        tocarSlide(showId, indice, { altKey: e.altKey, jaNoAr: noAr.has(indice), layout: layoutId })
    }
</script>

<div class="texto" bind:this={caixa} data-acao="modo-texto">
    {#each faixas as f (f.indice)}
        {#each f.linhas as l, k (l.indice)}
            {@const linhas = linhasComLingua(linhasDoSlide(show?.slides?.[l.slideId]), show?.slides?.[l.slideId], $segundaLingua)}
            <button type="button" class="par" class:noar={noAr.has(l.indice)} class:desativado={l.desativado} style="--cor-parte: {f.cor || 'var(--luz-borda-forte)'}" data-indice={l.indice} tabindex="-1" on:mousedown|preventDefault on:click={(e) => clicar(e, l.indice)}>
                <span class="lado">
                    <span class="num">{l.numero}</span>
                    {#if k === 0}
                        <span class="parte">{f.nome}</span>
                        {#each selos[f.indice] || [] as s}<span class="seloTecla">{s}</span>{/each}
                    {/if}
                </span>
                <span class="letra"
                    >{#each linhas as x}<span class="lin">{x.pt}</span>{#each x.trad as t}<span class="lin trad">{t}</span>{/each}{:else}—{/each}</span
                >
            </button>
        {/each}
    {/each}
</div>

<style>
    .texto {
        flex: 1;
        min-height: 0;
        align-self: stretch;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 12px 24px 60px;
    }
    .par {
        display: flex;
        gap: 14px;
        align-items: flex-start;
        padding: 10px 12px;
        border: 0;
        border-left: 4px solid var(--cor-parte);
        border-radius: var(--luz-raio-item);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .par:hover {
        background: var(--luz-hover);
    }
    .par.noar {
        background: var(--luz-vermelho-lavagem);
        box-shadow: inset 0 0 0 2px var(--luz-vermelho);
    }
    .par.desativado {
        opacity: 0.45;
    }
    .lado {
        flex: none;
        /* o em daqui e o tamanho do numero: a coluna cresce com a letra */
        font-size: max(11px, calc(var(--letra-texto) * 0.55));
        min-width: 4.5em;
        max-width: 6em;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        padding-top: 4px;
    }
    .num {
        min-width: 1.4em;
        color: var(--luz-mudo);
        font-variant-numeric: tabular-nums;
    }
    .parte {
        font-size: max(11px, calc(var(--letra-texto) * 0.45));
        font-weight: 600;
        color: var(--luz-texto-80);
    }
    .seloTecla {
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-borda-forte);
        font-size: var(--luz-fs-selo);
        font-weight: 700;
    }
    .letra {
        flex: 1;
        min-width: 0;
        font-size: var(--letra-texto);
        line-height: 1.4;
        white-space: pre-line;
        overflow-wrap: anywhere;
    }
    .lin {
        display: block;
    }
    .trad {
        font-size: 0.62em;
        font-style: italic;
        color: var(--luz-ambar);
    }
</style>
