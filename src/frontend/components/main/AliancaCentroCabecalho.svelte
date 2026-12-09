<script lang="ts">
    // Leiaute v2, centro de Mostrar: o cabecalho de 48 px (item aberto, "depois: ...", "AO VIVO · a igreja ve este item").
    // Leva F (F1): a dica fixa saiu; no lugar, o "?" com a folha dos atalhos (montada da mesma tabela que o teclado usa). O selo "rascunho"
    // (categoria "Novas do Sirvo"), o sinal das notas e o ponto laranja quando a origem das saidas tem problema (abre o ⋮, que tem "Saídas e
    // modelos"). F2: tamanho dos slides e modo de ver. F4: "Organizar partes desta música" vem do ⋮.
    import { activeProject, activeShow, outputState, outputs, projects, shows, showsCache, special, stageShows, styles, templates } from "../../stores"
    import { noAr } from "../../utils/aliancaModo"
    import { telaoLigadoEm } from "../../utils/aliancaAoVivoLogica"
    import { folhaDeAtalhos } from "../../utils/aliancaMostrarLogica"
    import { abrirOrganizarPartes } from "../../utils/aliancaPartesLote"
    import { CATEGORIA_NOVAS } from "../../utils/aliancaSirvoMusicas"
    import { teclasOcupadasAgora } from "../../utils/aliancaTeclasMostrar"
    import { visualPendente } from "../../utils/aliancaVisualAplicador"
    import { linhaDeOrigem, visualAtivo } from "../../utils/aliancaVisualLogica"
    import { getFileName, removeExtension } from "../helpers/media"
    import AliancaCentroMais from "./AliancaCentroMais.svelte"
    import AliancaCentroVista from "./AliancaCentroVista.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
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
    $: lista = ($activeProject ? $projects[$activeProject]?.shows || [] : []).filter((a) => typeof a === "object")
    $: indice = typeof $activeShow?.index === "number" ? $activeShow.index : lista.findIndex((a) => a.id === $activeShow?.id)
    $: proximo = nomeDe(lista.slice(indice + 1).find((a) => a.type !== "section") as any, $shows)
    const lerNoAr = (_saidas: unknown) => noAr().ids
    $: noArIds = lerNoAr($outputs)
    $: showId = $activeShow?.id && ($activeShow.type || "show") === "show" ? $activeShow.id : ""
    $: aoVivo = telaoLigadoEm($outputs, $outputState) && !!showId && noArIds.has(showId)
    $: rascunho = !!showId && ($shows as any)[showId]?.category === CATEGORIA_NOVAS
    $: aberto = showId ? $showsCache[showId] : undefined
    $: temNota = !!(((aberto?.layouts?.[aberto?.settings?.activeLayout || ""] as any)?.notes as string) || "").trim()

    // o aviso laranja que a linha de pilulas dava (modelo apagado, divergencia, nenhum Visual valendo)
    $: visual = visualAtivo($special)
    $: coluna = ((aberto as any)?.reference?.type === "scripture" ? "biblia" : "musica") as "biblia" | "musica"
    $: problemaNaOrigem =
        !!showId && ((!visual && Array.isArray(($special as any)?.aliancaVisuais)) || (!!visual && linhaDeOrigem(visual, coluna, { outputs: $outputs, estilos: $styles, templates: $templates, leiautes: $stageShows, pendentes: $visualPendente.chaves }).some((e) => !!e.problema)))

    let maisAberto = false
    let notasAbertas = false
    let atalhosAbertos = false
    let cab: HTMLElement
    let botaoAtalhos: HTMLElement
    let folha = folhaDeAtalhos(new Set())
    function abrirAtalhos() {
        folha = folhaDeAtalhos(teclasOcupadasAgora())
        atalhosAbertos = !atalhosAbertos
    }
</script>

<div class="cab" data-acao="centro-cabecalho" bind:this={cab}>
    <span class="item">{atual || "Nenhum item aberto"}</span>
    {#if rascunho}<span class="selo" data-acao="selo-rascunho" data-title="Rascunho vindo do Sirvo (categoria Novas do Sirvo)">rascunho</span>{/if}
    {#if temNota}<button type="button" class="selo nota" data-acao="selo-nota" data-title="Esta música tem notas: abrir" tabindex="-1" on:mousedown|preventDefault on:click={() => (notasAbertas = true)}>nota</button>{/if}
    {#if atual}<span class="depois">depois: {proximo || "—"}</span>{/if}
    {#if aoVivo}<span class="vivo">AO VIVO · a igreja vê este item</span>{/if}
    <span class="vao"></span>
    {#if showId}<AliancaCentroVista {automatico} {largura} />{/if}
    <button type="button" class="ajuda" class:aberto={atalhosAbertos} data-acao="centro-atalhos" data-title="Atalhos desta tela" aria-label="Atalhos desta tela" tabindex="-1" bind:this={botaoAtalhos} on:mousedown|preventDefault on:click={abrirAtalhos}>?</button>
    {#if problemaNaOrigem}<button type="button" class="ponto" data-acao="origem-aviso" data-title="Problema no modelo de alguma saída: ver em ⋮ › Saídas e modelos" aria-label="Problema no modelo de alguma saída" tabindex="-1" on:mousedown|preventDefault on:click={() => (maisAberto = true)}></button>{/if}
    <AliancaCentroMais bind:aberto={maisAberto} on:notas={() => (notasAbertas = true)} on:organizar={() => showId && abrirOrganizarPartes([showId])} />
</div>

<AliancaNotasShow ancora={cab} bind:aberto={notasAbertas} />
<AliancaJanelinha ancora={botaoAtalhos} bind:aberto={atalhosAbertos} larguraMin={380} acao="folha-atalhos" soltarEsc>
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
        gap: 12px;
        padding: 0 12px 0 16px;
        border-bottom: 1px solid var(--luz-linha);
    }
    .item {
        font-size: 17px;
        font-weight: 600;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .depois {
        color: var(--luz-mudo);
        font-size: 13px;
        white-space: nowrap;
    }
    .vivo {
        font-size: 11px;
        font-weight: 700;
        color: var(--luz-vermelho);
        border: 1px solid var(--luz-vermelho);
        border-radius: var(--luz-raio-selo);
        padding: 2px 6px;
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
        font-size: 11px;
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
    .ajuda {
        width: 28px;
        height: 28px;
        flex-shrink: 0;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--luz-linha);
        color: var(--luz-mudo);
        font: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
    }
    .ajuda:hover,
    .ajuda.aberto {
        background: var(--luz-campo);
        color: var(--luz-texto);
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
        font-size: 12.5px;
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
        font-size: 11px;
        color: var(--luz-mudo);
    }
</style>
