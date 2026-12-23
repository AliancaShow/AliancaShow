<script lang="ts">
    // Leva 44: o cabecalho do centro tem o nome do que esta aberto, a segunda lingua (EN) e o ⋯. Tamanho dos slides, modo de ver, atalhos, notas,
    // linha do tempo, organizar partes, saidas e modelos moram no ⋯ (AliancaCentroMais). Os selos "rascunho" e "nota" e o ponto laranja (problema
    // no modelo de alguma saida) so aparecem quando ha o que dizer.
    import { activeShow, outputs, shows, showsCache, special, stageShows, styles, templates } from "../../stores"
    import { folhaDeAtalhos } from "../../utils/aliancaMostrarLogica"
    import { abrirOrganizarPartes } from "../../utils/aliancaPartesLote"
    import { CATEGORIA_NOVAS } from "../../utils/aliancaSirvoMusicas"
    import { teclasOcupadasAgora } from "../../utils/aliancaTeclasMostrar"
    import { visualPendente } from "../../utils/aliancaVisualAplicador"
    import { linhaDeOrigem, visualAtivo } from "../../utils/aliancaVisualLogica"
    import { getFileName, removeExtension } from "../helpers/media"
    import AliancaCentroMais from "./AliancaCentroMais.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import AliancaLinguaPilula from "./AliancaLinguaPilula.svelte"
    import AliancaNotasShow from "./AliancaNotasShow.svelte"

    export let automatico = 6
    // leva G (G3): a largura do centro, para o automatico da letra do So texto
    export let largura = 1274

    const nomeDe = (item: { id?: string; type?: string; name?: string } | null | undefined, _shows?: unknown): string => {
        if (!item?.id) return ""
        if ((item.type || "show") === "show") return $shows[item.id]?.name || item.name || ""
        return item.name || removeExtension(getFileName(item.id)) || ""
    }

    $: atual = nomeDe($activeShow as any, $shows)
    $: showId = $activeShow?.id && ($activeShow.type || "show") === "show" ? $activeShow.id : ""
    $: rascunho = !!showId && ($shows as any)[showId]?.category === CATEGORIA_NOVAS
    $: aberto = showId ? $showsCache[showId] : undefined
    $: temNota = !!(((aberto?.layouts?.[aberto?.settings?.activeLayout || ""] as any)?.notes as string) || "").trim()

    // o aviso laranja que a linha de pilulas dava (modelo apagado, divergencia, nenhum Visual valendo)
    $: visual = visualAtivo($special)
    $: coluna = ((aberto as any)?.reference?.type === "scripture" ? "biblia" : "musica") as "biblia" | "musica"
    $: problemaNaOrigem = !!showId && ((!visual && Array.isArray(($special as any)?.aliancaVisuais)) || (!!visual && linhaDeOrigem(visual, coluna, { outputs: $outputs, estilos: $styles, templates: $templates, leiautes: $stageShows, pendentes: $visualPendente.chaves }).some((e) => !!e.problema)))

    let maisAberto = false
    let notasAbertas = false
    let atalhosAbertos = false
    let cab: HTMLElement
    let folha = folhaDeAtalhos(new Set())
    function abrirAtalhos() {
        folha = folhaDeAtalhos(teclasOcupadasAgora())
        atalhosAbertos = true
    }
</script>

<div class="cab" data-acao="centro-cabecalho" bind:this={cab}>
    <span class="item">{atual || "Nenhum item aberto"}</span>
    {#if rascunho}<span class="selo" data-acao="selo-rascunho" data-title="Rascunho vindo do Sirvo (categoria Novas do Sirvo)">rascunho</span>{/if}
    {#if temNota}<button type="button" class="selo nota" data-acao="selo-nota" data-title="Esta música tem notas: abrir" tabindex="-1" on:mousedown|preventDefault on:click={() => (notasAbertas = true)}>nota</button>{/if}
    <span class="vao"></span>
    {#if problemaNaOrigem}<button type="button" class="ponto" data-acao="origem-aviso" data-title="Problema no modelo de alguma saída: ver em Saídas e modelos" aria-label="Problema no modelo de alguma saída" tabindex="-1" on:mousedown|preventDefault on:click={() => (maisAberto = true)}></button>{/if}
    <AliancaLinguaPilula />
    <AliancaCentroMais bind:aberto={maisAberto} {automatico} {largura} on:notas={() => (notasAbertas = true)} on:atalhos={abrirAtalhos} on:organizar={() => showId && abrirOrganizarPartes([showId])} />
</div>

<AliancaNotasShow ancora={cab} bind:aberto={notasAbertas} />
<AliancaJanelinha cortina ancora={cab} bind:aberto={atalhosAbertos} larguraMin={380} acao="folha-atalhos">
    <div class="folha">
        <div class="tit">Atalhos do Mostrar</div>
        {#each folha as l}
            <div class="lin"><span class="k">{l.teclas}</span><span class="f">{l.faz}</span></div>
        {/each}
        <div class="obs">Com o foco na janela do telão só valem Esc, setas, Espaço e F1–F5.</div>
    </div>
</AliancaJanelinha>

<style>
    .cab {
        height: 48px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 8px 0 16px;
    }
    .item {
        font-size: 15px;
        font-weight: 650;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .selo {
        flex-shrink: 0;
        height: 20px;
        display: inline-flex;
        align-items: center;
        padding: 0 7px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
        color: var(--luz-mudo);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
    }
    .selo.nota {
        cursor: pointer;
        color: var(--luz-texto-80);
    }
    .selo.nota:hover {
        background: var(--luz-hover);
    }
    .vao {
        margin-left: auto;
    }
    .ponto {
        width: 12px;
        height: 12px;
        flex-shrink: 0;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: var(--luz-laranja);
        box-shadow: 0 0 0 3px var(--luz-laranja-lavagem);
        cursor: pointer;
    }
    .folha {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 12px 14px;
        max-width: 460px;
    }
    .tit {
        font-size: 12px;
        font-weight: 700;
        color: var(--luz-mudo);
        margin-bottom: 2px;
    }
    .lin {
        display: grid;
        grid-template-columns: 150px 1fr;
        gap: 10px;
        font-size: 13px;
        line-height: 1.35;
    }
    .k {
        font-weight: 700;
        color: var(--luz-texto);
    }
    .f {
        color: var(--luz-texto-80);
    }
    .obs {
        margin-top: 4px;
        font-size: 12px;
        color: var(--luz-mudo);
    }
</style>
