<script lang="ts">
    // Leiaute v2, fatia 3: o centro de Editar. Cabecalho de 48 px (nome do item, vista Slide / Acordes / Texto / Dividir, zoom, modelo), o slide em edicao
    // (`edit/Editor.svelte`, o motor), a faixa de pendencia "O telao ainda mostra a versao anterior" com "Mandar pro ar" e a nota de uma linha.
    // Editar um slide que esta no ar e LIVRE: o telao mostra a foto do slide e so troca quando ele for mandado de novo. Fundo, sobreposicao e efeito sao lidos ao
    // vivo: la o aviso diz "muda no telao na hora". Nada aqui escreve em `outputs` a nao ser o botao "Mandar pro ar" (clique do mouse).
    import { activeEdit, activePopup, activeShow, editMode, focusMode, groups, outLocked, outputs, showsCache, styles, templates } from "../../stores"
    import { dividirAberto, abrirDividir, fecharDividir } from "../../utils/aliancaDividir"
    import { atualizarSlideNoAr } from "../../utils/aliancaEditarAcoes"
    import { SAIDA_TRAVADA, avisoAoVivo, faixaDefasada, notaDoCentro, saidasQueMostram, selosDoShow, situacaoDoSlide } from "../../utils/aliancaEditarLogica"
    import { zoomDoEditor } from "../../utils/aliancaEditarEstado"
    import { notasAtivas, timelineAtiva } from "../../utils/aliancaModo"
    import { getAccess } from "../../utils/profile"
    import { getSlideChords } from "../edit/scripts/chords"
    import { getSlideText } from "../edit/scripts/textStyle"
    import { getStyleTemplate } from "../helpers/output"
    import { saidasDoEnvio } from "../../utils/aliancaEditarSaidas"
    import { getLayoutRef } from "../helpers/show"
    import { _show } from "../helpers/shows"
    import { historyAwait } from "../helpers/history"
    import { checkName } from "../helpers/show"
    import LazyLoad from "../helpers/LazyLoad.svelte"
    import AliancaDividir from "../show/AliancaDividir.svelte"
    import AliancaAdicionarItem from "./AliancaAdicionarItem.svelte"
    import AliancaModeloCabecalho from "./AliancaModeloCabecalho.svelte"
    import { onDestroy, onMount } from "svelte"
    import { get } from "svelte/store"
    import { falhaAlta } from "../../utils/aliancaFalha"
    import { anotarRastroEditar, noVisivelNoCentro, vistaAoEntrar } from "../../utils/aliancaEditarRastro"

    // ----- leva G (G6): o Editar sempre abre na vista Slide -----
    // a vista Texto (Ctrl+Shift+T) ficava grudada de uma ida ao Editar para a outra e mostrava o show inteiro como lista no lugar da edicao.
    // Dentro da visita, Texto/Acordes continuam; so nao passam para a proxima. Quando grudaria, deixa rastro (localStorage), sem acender nada.
    // Sincrono (na criacao, nao no onMount): o cabecalho e as ferramentas ja nascem na vista Slide.
    const entrada = vistaAoEntrar(get(editMode))
    if (entrada.grudou) {
        anotarRastroEditar({ em: Date.now(), tipo: "abriu-em-texto", show: get(activeShow)?.id || get(activeEdit)?.showId || "", modo: String(get(editMode)) })
        editMode.set(entrada.modo)
    }
    if (get(dividirAberto)) fecharDividir()
    // detector do sintoma: 1,5 s depois de entrar, o centro do Mostrar nao pode estar no documento. Achou: rastro; e a faixa de falha so se ele estiver a vista.
    let detector: ReturnType<typeof setTimeout> | null = null
    onMount(() => {
        detector = setTimeout(conferirMostrarDentro, 1500)
    })
    onDestroy(() => {
        if (detector) clearTimeout(detector)
    })
    function conferirMostrarDentro() {
        detector = null
        const nos = Array.from(document.querySelectorAll('[data-acao="grade-slides"], [data-acao="modo-texto"]'))
        if (!nos.length) return
        const centro = document.querySelector('section[data-regiao="centro"]')?.getBoundingClientRect()
        const visivel = nos.some((n) => noVisivelNoCentro(n.getBoundingClientRect(), centro))
        const animacoes = (document.getAnimations?.() || []).filter((a) => {
            const alvo = (a.effect as KeyframeEffect | null)?.target
            return !!alvo && nos.some((n) => n.contains(alvo))
        }).length
        const extra = `modo=${get(editMode)} dividir=${get(dividirAberto) || "-"} nos=${nos.length} visivel=${visivel} animacoes=${animacoes}`
        anotarRastroEditar({ em: Date.now(), tipo: "mostrar-dentro", show: get(activeShow)?.id || "", modo: String(get(editMode)), extra })
        if (visivel) falhaAlta("mostrar-dentro-do-editar", new Error("O centro do Mostrar apareceu dentro do Editar (" + extra + ")"))
    }

    $: ehShow = ($activeEdit.type || "show") === "show"
    $: showId = ehShow ? ($activeShow?.type === undefined || $activeShow?.type === "show" ? $activeShow?.id : "") || $activeEdit.showId || "" : ""
    $: show = showId ? $showsCache[showId] : undefined
    $: layout = show?.settings?.activeLayout || ""
    $: ref = showId && show ? getLayoutRef(showId, show) : []
    $: indice = typeof $activeEdit.slide === "number" ? $activeEdit.slide : null
    $: slide = show?.slides && indice !== null ? show.slides[ref[indice]?.id] : null

    // ----- nome e modelo -----
    $: nome = ehShow ? show?.name || "" : $activeEdit.type === "media" || $activeEdit.type === "audio" ? ($activeEdit.id || "").split(/[\\/]/).pop() || "" : ""
    $: nomeFora = nome || ($activeEdit.type === "overlay" ? "Sobreposição" : $activeEdit.type === "template" ? "Modelo" : $activeEdit.type === "effect" ? "Efeito" : $activeEdit.type === "camera" ? "Câmera" : "Nenhum item aberto")
    $: paiId = indice !== null && ref[indice] ? ref[indice].parent?.id || ref[indice].id : ""
    $: grupoGlobal = showId && paiId ? _show(showId).slides([paiId]).get()?.[0]?.globalGroup || "" : ""
    $: modeloId = slide?.settings?.template || $groups[grupoGlobal]?.template || show?.settings?.template || ""

    // ----- titulo editavel (cabine 26/nov: "renomear a musica dentro do Editar") -----
    // o mesmo SHOWS do ShowButton da biblioteca: Ctrl+Z desfaz. Enter confirma, Esc volta ao nome de antes.
    let campoNome: HTMLInputElement
    $: podeRenomear = ehShow && !!show && !show.locked && profile.global !== "read" && profile[show?.category || ""] !== "read"
    function renomear() {
        if (!podeRenomear || !showId) return
        const novo = (campoNome?.value || "").trim()
        if (!novo || novo === show?.name) {
            if (campoNome) campoNome.value = show?.name || ""
            return
        }
        historyAwait([showId], { id: "SHOWS", newData: { data: [{ id: showId, show: { name: checkName(novo, showId) } }], replace: true }, location: { page: "drawer" } })
    }
    function teclaNome(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Enter") campoNome.blur()
        else if (e.key === "Escape") {
            campoNome.value = show?.name || ""
            campoNome.blur()
        }
    }

    // ----- vistas -----
    const profile = getAccess("shows")
    $: travado = !!(show?.locked || slide?.locked || profile.global === "read" || profile[show?.category || ""] === "read")
    $: semAcordes = !!show?.reference?.type
    $: acordesOff = !slide || travado || !getSlideText(slide)
    $: nAcordes = slide ? getSlideChords(slide).length : 0
    $: dividindo = ehShow && !!showId && $dividirAberto === showId
    function vista(v: "default" | "chords" | "text_edit") {
        if (dividindo) fecharDividir()
        editMode.set(v)
    }
    function dividir() {
        if (dividindo) fecharDividir()
        else {
            editMode.set("default")
            abrirDividir(showId)
        }
    }
    $: vistaAtiva = dividindo ? "dividir" : $editMode

    // o "+ Caixa": o que o Editor mostrava por cima do slide (slide na vista Slide, e modelo/sobreposicao), agora no cabecalho
    $: podeAdicionar = $activeEdit.type === "overlay" || $activeEdit.type === "template" || (ehShow && !!show && !dividindo && $editMode === "default" && !$notasAtivas && !$timelineAtiva && !$focusMode)

    // ----- zoom -----
    const passo = 0.1
    const limitar = (v: number) => Math.round(Math.max(0.2, Math.min(4, v)) * 100) / 100
    $: porCento = Math.round($zoomDoEditor * 100)

    // ----- no ar -----
    // a mesma lista que o envio alcanca (ligada E ativa): senao o EDITADO de uma tela que nunca recebe foto nova nao sai mais
    $: idsDasSaidas = saidasDoEnvio(Object.entries($outputs || {}).map(([id, o]) => ({ ...(o as any), id })))
    $: saidas = idsDasSaidas.map((id) => $outputs[id])
    $: selos = ehShow && showId && layout ? selosDoShow({ showId, layout, ref, slides: show?.slides, noAr: saidas.map((o: any) => o?.out?.slide) as any }) : {}
    $: situacao = situacaoDoSlide(selos, indice)
    $: nota = ehShow ? notaDoCentro(situacao) : ""
    // o modelo que cada saida usa no slide que esta no ar (o mesmo calculo que a saida faz: modelo do estilo, de versiculo, ou o do primeiro slide)
    function modelosDoAr(o: any, estilos: typeof $styles, modelos: typeof $templates): string[] {
        const slide = o?.out?.slide
        const estilo = o?.style ? estilos[o.style] : undefined
        if (!slide || !estilo) return []
        const usado = getStyleTemplate(slide, estilo, slide.foto?.slide?.customDynamicValues)
        const achado = Object.keys(modelos).find((id) => modelos[id] === usado)
        return achado ? [achado] : []
    }
    $: modelosNoAr = $activeEdit.type === "template" ? saidas.map((o: any) => modelosDoAr(o, $styles, $templates)) : []
    $: aoVivo = !ehShow ? avisoAoVivo({ tipo: $activeEdit.type, id: $activeEdit.id, noAr: saidas.map((o: any, i) => ({ background: o?.out?.background, overlays: o?.out?.overlays, effects: o?.out?.effects, templates: modelosNoAr[i] || [] })) }) : ""
    // a faixa nomeia as telas defasadas (so quando ha mais de uma tela) e reenvia SO para as que mostram este slide
    $: defasadas = ehShow && showId && layout && indice !== null ? saidasQueMostram({ showId, layout, ref, slides: show?.slides, posicao: indice, saidas: idsDasSaidas.map((s) => ({ saida: s, slide: ($outputs[s] as any)?.out?.slide })) }).filter((s) => s.editado) : []
    $: nomesDefasadas = idsDasSaidas.length < 2 ? [] : defasadas.map((d) => (($outputs[d.saida] as any)?.name || "").trim() || `Saída ${idsDasSaidas.indexOf(d.saida) + 1}`)
    function mandar() {
        if (indice === null || !showId) return
        atualizarSlideNoAr(showId, indice)
    }
</script>

<div class="cab" data-acao="editar-cabecalho">
    {#if $activeEdit.type === "template"}
        <AliancaModeloCabecalho />
    {:else if ehShow && show}
        {#key showId + (show.name || "")}
            <input bind:this={campoNome} class="item nomeEditavel edit" value={show.name || ""} size={Math.max(8, (show.name || "").length + 1)} disabled={!podeRenomear} spellcheck="false" aria-label="Nome da música" data-acao="editar-titulo" data-title="Clique para renomear" on:change={renomear} on:keydown={teclaNome} />
        {/key}
    {:else}
        <span class="item">{nomeFora}</span>
    {/if}
    {#if modeloId && $templates[modeloId]}
        <button type="button" class="modelo" title="Modelo aplicado: {$templates[modeloId]?.name || ''}" on:click={() => activePopup.set("template_info")}>▤ {$templates[modeloId]?.name || "Modelo"}</button>
    {/if}
    {#if ehShow && show}
        <div class="vistas" role="tablist" aria-label="Vista do editor" data-acao="editar-vistas">
            <button type="button" role="tab" aria-selected={vistaAtiva === "default"} class:on={vistaAtiva === "default"} on:click={() => vista("default")}>Slide</button>
            {#if !semAcordes}
                <button type="button" role="tab" aria-selected={vistaAtiva === "chords"} class:on={vistaAtiva === "chords"} disabled={acordesOff} on:click={() => vista("chords")}
                    >Acordes{#if nAcordes > 0}&nbsp;{nAcordes}{/if}</button
                >
            {/if}
            <button type="button" role="tab" aria-selected={vistaAtiva === "text_edit"} class:on={vistaAtiva === "text_edit"} title="Editar tudo como texto [Ctrl+Shift+T]" on:click={() => vista("text_edit")}>Texto</button>
            <button type="button" role="tab" aria-selected={vistaAtiva === "dividir"} class:on={vistaAtiva === "dividir"} title="Cortar os slides com a tesoura" on:click={dividir}>Dividir</button>
        </div>
    {/if}
    <span class="folga"></span>
    {#if podeAdicionar}<div class="addCab" data-acao="editar-adicionar-item"><AliancaAdicionarItem isLocked={travado} /></div>{/if}
    {#if ehShow && show && !dividindo && $editMode === "default"}
        <div class="zoom" data-acao="editar-zoom">
            <button type="button" aria-label="Menos zoom" disabled={$zoomDoEditor <= 0.2} on:click={() => zoomDoEditor.update((v) => limitar(v - passo))}>−</button>
            <button type="button" class="pct" title="Voltar a 100%" on:click={() => zoomDoEditor.set(1)}>{porCento}%</button>
            <button type="button" aria-label="Mais zoom" disabled={$zoomDoEditor >= 4} on:click={() => zoomDoEditor.update((v) => limitar(v + passo))}>＋</button>
        </div>
    {/if}
    <span class="dica">{dividindo ? "clique na tesoura entre as linhas" : "clique no texto para editar"}</span>
</div>

<div class="corpo" class:noAr={situacao !== "livre"} data-acao="editar-slide">
    {#if dividindo && showId}
        <div class="dividir"><AliancaDividir {showId} /></div>
    {:else}
        <div class="editor"><LazyLoad component={() => import("../edit/Editor.svelte")} show={true} /></div>
    {/if}
    {#if situacao !== "livre"}<span class="seloNoAr">NO AR</span>{/if}
</div>

{#if situacao === "defasado"}
    <div class="faixa" role="status" data-acao="editar-pendencia">
        <span class="txt">{faixaDefasada(nomesDefasadas)}</span>
        <button type="button" class="mandar" data-acao="editar-mandar-pro-ar" disabled={$outLocked} title={$outLocked ? SAIDA_TRAVADA : ""} on:click={mandar}>{$outLocked ? "Telão congelado" : "Mandar pro ar"}</button>
    </div>
{:else if aoVivo}
    <div class="faixa aviso" role="status" data-acao="editar-aviso-ao-vivo"><span class="txt">{aoVivo}</span></div>
{/if}
{#if nota}<div class="nota">{nota}</div>{:else if $activeEdit.type === "template"}<div class="nota" data-acao="modelo-nota">Mudar este modelo não muda as músicas onde ele já foi colado. As saídas que usam ele no Visual mudam na hora.</div>{/if}

<style>
    .cab {
        height: 48px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 0 16px;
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
    .nomeEditavel {
        flex: 0 1 auto;
        width: auto;
        field-sizing: content;
        min-width: 80px;
        max-width: 40%;
        height: 32px;
        margin-inline-start: -8px;
        padding: 0 8px;
        border: 1px solid transparent;
        border-radius: 6px;
        background: transparent;
        color: var(--luz-texto);
        font-family: inherit;
        outline: none;
    }
    .nomeEditavel:hover:not(:disabled) {
        border-color: var(--luz-borda);
    }
    .nomeEditavel:focus {
        border-color: var(--luz-borda-forte);
        background: var(--luz-campo);
    }
    .modelo {
        flex-shrink: 0;
        height: 26px;
        padding: 0 8px;
        border: 1px solid var(--luz-borda);
        border-radius: 6px;
        background: var(--luz-campo);
        color: var(--luz-mudo);
        font: inherit;
        font-size: 11px;
        cursor: pointer;
        max-width: 160px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .vistas {
        display: flex;
        gap: 2px;
        padding: 3px;
        background: var(--luz-trilho);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
        border-radius: 8px;
        flex-shrink: 0;
    }
    .vistas button {
        height: 28px;
        padding: 0 10px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }
    .vistas button.on {
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font-weight: 600;
    }
    .vistas button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .folga {
        flex: 1;
    }
    /* C5: o wrapper e a ancora do menu "＋ Adicionar item ▾" (AliancaAdicionarItem): o botao com nome fica na barra, ao lado do zoom, e o menu abre dele para baixo */
    .addCab {
        position: relative;
        flex-shrink: 0;
    }
    .zoom {
        display: flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
    }
    .zoom button {
        height: 28px;
        min-width: 28px;
        padding: 0 6px;
        border: 1px solid var(--luz-borda);
        border-radius: 6px;
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        cursor: pointer;
    }
    .zoom button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .zoom .pct {
        min-width: 52px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
    }
    .dica {
        font-size: 12px;
        color: var(--luz-mudo);
        white-space: nowrap;
    }
    .corpo {
        position: relative;
        flex: 1;
        min-height: 0;
        margin: 16px 16px 0;
        border-radius: 6px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }
    .corpo.noAr {
        box-shadow: inset 0 0 0 3px var(--luz-vermelho);
    }
    .editor,
    .dividir {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow: auto;
    }
    .seloNoAr {
        position: absolute;
        top: 12px;
        left: 12px;
        z-index: 30;
        font-size: 11px;
        font-weight: 700;
        color: #fff;
        background: var(--luz-vermelho);
        border-radius: 4px;
        padding: 3px 8px;
        pointer-events: none;
    }
    .faixa {
        flex-shrink: 0;
        margin: 10px 16px 0;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 8px 8px 8px 12px;
        border: 1px solid rgba(242, 26, 39, 0.45);
        border-radius: 8px;
        background: var(--luz-vermelho-lavagem);
    }
    .faixa.aviso {
        padding: 8px 12px;
        border-color: rgba(241, 210, 120, 0.5);
        background: rgba(241, 210, 120, 0.1);
    }
    .faixa .txt {
        flex-grow: 1;
        font-size: 13px;
        color: var(--luz-texto);
    }
    .mandar {
        height: 36px;
        padding: 0 14px;
        border: 1px solid var(--luz-vermelho);
        border-radius: 8px;
        background: var(--luz-vermelho);
        color: #fff;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    .mandar:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .nota {
        flex-shrink: 0;
        padding: 10px 16px;
        font-size: 12px;
        color: var(--luz-mudo);
        text-align: center;
    }
    .corpo + :global(.faixa),
    .corpo + .nota {
        margin-top: 10px;
    }
</style>
