<script lang="ts">
    // Leva F (F2): o modo "Por partes" do Mostrar. Uma faixa por parte, na ordem do arranjo (parte repetida aparece de novo), com o nome e a
    // cor da parte, a letra da tecla (Q...P, Z) e os slides dela como cartoes de texto. Clique = no ar, pelo MESMO caminho da grade
    // (aliancaTocarSlide); o slide no ar fica marcado; ← → seguem o arranjo como sempre. Componente proprio e leve (sem miniatura renderizada).
    import { tick } from "svelte"
    import { actions, outLocked, outputs, outputSlideCache, showsCache } from "../../stores"
    import { faixasDoArranjo, type ItemDoArranjo, type SlideDaVista } from "../../utils/aliancaMostrarLogica"
    import { selosDoShow } from "../../utils/aliancaTeclasMostrar"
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
        caixa?.querySelector(".cartao.noar")?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    }
    function clicar(e: MouseEvent, indice: number) {
        if ($outLocked || e.ctrlKey || e.metaKey || e.shiftKey) return
        tocarSlide(showId, indice, { altKey: e.altKey, jaNoAr: noAr.has(indice), layout: layoutId })
    }
</script>

<div class="partes" bind:this={caixa} data-acao="modo-partes">
    {#each faixas as f (f.indice)}
        <section class="faixa" style="--cor-parte: {f.cor || 'var(--luz-borda-forte)'}">
            <div class="nome">
                <span class="tarja" aria-hidden="true"></span>
                <span class="txt">{f.nome}</span>
                {#each selos[f.indice] || [] as s}<span class="seloTecla">{s}</span>{/each}
            </div>
            <div class="cartoes">
                {#each f.linhas as l (l.indice)}
                    {@const linhas = linhasDoSlide(show?.slides?.[l.slideId])}
                    <button type="button" class="cartao" class:noar={noAr.has(l.indice)} class:desativado={l.desativado} data-indice={l.indice} tabindex="-1" on:mousedown|preventDefault on:click={(e) => clicar(e, l.indice)}>
                        <span class="num">{l.numero}</span>
                        <span class="letra">{linhas.join("\n") || "—"}</span>
                    </button>
                {/each}
            </div>
        </section>
    {/each}
</div>

<style>
    .partes {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px 16px 60px;
    }
    .faixa {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .nome {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-texto);
    }
    .tarja {
        width: 4px;
        height: 16px;
        border-radius: var(--luz-raio-selo);
        background: var(--cor-parte);
    }
    .seloTecla {
        min-width: 20px;
        height: 20px;
        padding: 0 5px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-borda-forte);
        font-size: var(--luz-fs-selo);
        font-weight: 700;
    }
    .cartoes {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 8px;
        padding-left: 12px;
        border-left: 2px solid var(--cor-parte);
    }
    .cartao {
        position: relative;
        display: flex;
        gap: 8px;
        align-items: flex-start;
        padding: 8px 10px;
        border: 0;
        border-radius: var(--luz-raio-cartao);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
        color: var(--luz-texto);
        font: inherit;
        font-size: 14px;
        line-height: 1.35;
        text-align: left;
        cursor: pointer;
    }
    .cartao:hover {
        background: var(--luz-hover);
    }
    .cartao.noar {
        box-shadow: inset 0 0 0 2px var(--luz-vermelho);
        background: var(--luz-vermelho-lavagem);
    }
    .cartao.desativado {
        opacity: 0.45;
    }
    .num {
        flex: none;
        min-width: 18px;
        color: var(--luz-mudo);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
    }
    .letra {
        white-space: pre-line;
        overflow-wrap: anywhere;
    }
</style>
