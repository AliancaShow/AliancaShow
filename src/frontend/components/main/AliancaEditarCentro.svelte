<script lang="ts">
    // Leva 44: o centro de Editar. Em cima, Visual | Letra | Acordes; no meio, o slide (o motor, `edit/Editor.svelte`) ou a folha da letra; embaixo, a
    // proporcao de qual tela se ve ("Ver em": so o desenho, nada muda nas saidas), o zoom e, se o slide esta no ar, o aviso com "Mandar pro ar".
    // Editar um slide que esta no ar e LIVRE: o telao mostra a foto do slide e so troca quando ele for mandado de novo. Fundo, sobreposicao e efeito sao lidos ao
    // vivo: la o aviso diz "muda no telao na hora". Nada aqui escreve em `outputs` a nao ser o botao "Mandar pro ar" (clique do mouse).
    import { activeEdit, activePopup, activeShow, editMode, effects, focusMode, outLocked, outputs, overlays, showsCache, special, styles, templates } from "../../stores"
    import { abrirDividir, dividirAberto, fecharDividir } from "../../utils/aliancaDividir"
    import { atualizarSlideNoAr } from "../../utils/aliancaEditarAcoes"
    import { SAIDA_TRAVADA, avisoAoVivo, faixaDefasada, saidasQueMostram, selosDoShow, situacaoDoSlide, slideParaAbrir } from "../../utils/aliancaEditarLogica"
    import { enNaLetra, letraComo, verEmTela, zoomDoEditor } from "../../utils/aliancaEditarEstado"
    import { saidaDoEditor } from "../../utils/aliancaSaidaDoEditorLogica"
    import { abrirEditorDaLingua } from "../../utils/aliancaLingua"
    import { segundaLingua, ultimaLingua } from "../../utils/aliancaLinguaEstado"
    import { transposeText } from "../../utils/chordTranspose"
    import { formatText } from "../show/formatTextEditor"
    import { getPlainEditorText } from "../show/getTextEditor"
    import { notasAtivas, timelineAtiva } from "../../utils/aliancaModo"
    import { getAccess } from "../../utils/profile"
    import { getSlideChords } from "../edit/scripts/chords"
    import { getSlideText } from "../edit/scripts/textStyle"
    import { getOutputResolution, getStyleTemplate } from "../helpers/output"
    import { saidasDoEnvio } from "../../utils/aliancaEditarSaidas"
    import { getLayoutRef } from "../helpers/show"
    import LazyLoad from "../helpers/LazyLoad.svelte"
    import AliancaDividir from "../show/AliancaDividir.svelte"
    import AliancaAdicionarItem from "./AliancaAdicionarItem.svelte"
    import AliancaEditarLetra from "./AliancaEditarLetra.svelte"
    import AliancaGavetaFotos from "./AliancaGavetaFotos.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import AliancaModeloCabecalho from "./AliancaModeloCabecalho.svelte"
    import { onDestroy, onMount } from "svelte"
    import { bibliotecaNoEditar, gaveta } from "../../utils/aliancaGaleria"
    // saiu do Editar: a gaveta de fotos nao reabre sozinha na volta
    onDestroy(() => gaveta.set(null))
    import { get } from "svelte/store"
    import { falhaAlta } from "../../utils/aliancaFalha"
    import { anotarRastroEditar, noVisivelNoCentro, vistaAoEntrar } from "../../utils/aliancaEditarRastro"

    // ----- leva G (G6): o Editar sempre abre na vista Slide -----
    // a vista de texto (Ctrl+Shift+T) ficava grudada de uma ida ao Editar para a outra e mostrava o show inteiro como lista no lugar da edicao.
    // Dentro da visita, Texto/Acordes continuam; so nao passam para a proxima. Quando grudaria, deixa rastro (localStorage), sem acender nada.
    // Sincrono (na criacao, nao no onMount): o cabecalho e as ferramentas ja nascem na vista Slide.
    const entrada = vistaAoEntrar(get(editMode))
    if (entrada.grudou) {
        anotarRastroEditar({ em: Date.now(), tipo: "abriu-em-texto", show: get(activeShow)?.id || get(activeEdit)?.showId || "", modo: String(get(editMode)) })
        editMode.set(entrada.modo)
    }
    if (get(dividirAberto)) fecharDividir()
    letraComo.set("folha")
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
    // sempre ha um slide aberto: ao chegar de outra musica (ou com o app recem-aberto) abre o que esta no ar, senao o primeiro; se o aberto sumiu, o ultimo
    $: if (showId && ref.length) {
        const certo = slideParaAbrir({
            indice,
            donoDoIndice: $activeEdit.showId,
            showId,
            layout,
            total: ref.length,
            noAr: Object.values($outputs)
                .filter((o: any) => o?.enabled !== false && !o?.stageOutput)
                .map((o: any) => o?.out?.slide)
        })
        if (certo !== null) activeEdit.set({ slide: certo, items: [], showId })
    }

    // ----- o nome do que nao e musica (o da musica mora na coluna da esquerda e na Ficha) -----
    $: idAberto = $activeEdit.id || ""
    $: nomeFora = ($activeEdit.type === "media" || $activeEdit.type === "audio" ? idAberto.split(/[\\/]/).pop() : $activeEdit.type === "overlay" ? $overlays[idAberto]?.name : $activeEdit.type === "effect" ? $effects[idAberto]?.name : "") || ($activeEdit.type === "overlay" ? "Sobreposição" : $activeEdit.type === "effect" ? "Efeito" : $activeEdit.type === "camera" ? "Câmera" : "")

    // ----- vistas -----
    const profile = getAccess("shows")
    $: travado = !!(show?.locked || slide?.locked || profile.global === "read" || profile[show?.category || ""] === "read")
    $: semAcordes = !!show?.reference?.type
    $: acordesOff = !slide || travado || !getSlideText(slide)
    $: nAcordes = slide ? getSlideChords(slide).length : 0
    function vista(v: "default" | "chords" | "text_edit") {
        letraComo.set("folha")
        if (dividindo) fecharDividir()
        editMode.set(v)
    }
    $: naLetra = $editMode === "text_edit" && ehShow && !!show
    // "Dividir de novo" continua no store de sempre: o Esc dele fecha a vista antes de chegar ao telao (aliancaToque)
    $: dividindo = naLetra && $dividirAberto === showId

    // ----- Letra: o ⋯ -----
    let botaoMais: HTMLElement
    let maisAberto = false
    $: temAcordes = !!show && Object.values(show.slides || {}).some((s) => s?.items?.some((i) => i.lines?.some((l) => l.chords?.length)))
    function doMais(acao: () => void) {
        maisAberto = false
        acao()
    }
    function subirTom(n: number) {
        formatText(transposeText(getPlainEditorText(), n))
    }

    // o "+ Caixa": o que o Editor mostrava por cima do slide (slide na vista Slide, e modelo/sobreposicao), agora no cabecalho
    $: podeAdicionar = $activeEdit.type === "overlay" || $activeEdit.type === "template" || (ehShow && !!show && $editMode === "default" && !$notasAtivas && !$timelineAtiva && !$focusMode)

    // ----- zoom -----
    const passo = 0.1
    const limitar = (v: number) => Math.round(Math.max(0.2, Math.min(4, v)) * 100) / 100
    $: porCento = Math.round($zoomDoEditor * 100)

    // ----- ver em: a proporcao de uma tela, so no desenho do editor -----
    let botaoVer: HTMLElement
    let verAberto = false
    $: telas = Object.entries($outputs || {})
        .filter(([, o]: any) => o?.enabled && !o.stageOutput && !o.isKeyOutput)
        .map(([id, o]: any) => ({ id, nome: o.name || "Tela", medida: getOutputResolution(id, $outputs) }))
        .map((t) => ({ ...t, tamanho: `${t.medida.width} × ${t.medida.height}` }))
    $: principal = saidaDoEditor($outputs as any, ($special as any)?.aliancaSaidaPrincipal)
    $: vendo = telas.find((t) => t.id === $verEmTela) || telas.find((t) => t.id === principal) || telas[0]
    // a tela escolhida saiu: volta para a principal
    $: if ($verEmTela && !telas.some((t) => t.id === $verEmTela)) verEmTela.set("")
    $: comZoom = ehShow && !!show && $editMode === "default"
    $: comVer = telas.length > 0 && ((ehShow && !!show && $editMode !== "text_edit") || $activeEdit.type === "overlay" || $activeEdit.type === "media")
    function verEm(id: string) {
        verAberto = false
        verEmTela.set(id === principal ? "" : id)
    }
    // sair do Editar devolve a principal: a proporcao de outra tela nao fica grudada para a proxima
    onDestroy(() => verEmTela.set(""))

    // ----- no ar -----
    // a mesma lista que o envio alcanca (ligada E ativa): senao o EDITADO de uma tela que nunca recebe foto nova nao sai mais
    $: idsDasSaidas = saidasDoEnvio(Object.entries($outputs || {}).map(([id, o]) => ({ ...(o as any), id })))
    $: saidas = idsDasSaidas.map((id) => $outputs[id])
    $: selos = ehShow && showId && layout ? selosDoShow({ showId, layout, ref, slides: show?.slides, noAr: saidas.map((o: any) => o?.out?.slide) as any }) : {}
    $: situacao = situacaoDoSlide(selos, indice)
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

<!-- editTools: usar a barra de cima ou a de baixo nao solta a caixa escolhida (Editbox) -->
<div class="cab editTools" class:modelo={$activeEdit.type === "template"} data-acao="editar-cabecalho">
    {#if $activeEdit.type === "template"}
        <AliancaModeloCabecalho />
    {:else if ehShow && show}
        <div class="luz-seg" role="tablist" aria-label="Vista do editor" data-acao="editar-vistas">
            <button type="button" role="tab" tabindex="-1" aria-selected={$editMode === "default"} class:on={$editMode === "default"} on:click={() => vista("default")}>Visual</button>
            <button type="button" role="tab" tabindex="-1" aria-selected={naLetra} class:on={naLetra} title="Ctrl+Shift+T" on:click={() => vista("text_edit")}>Letra</button>
            {#if !semAcordes}
                <button type="button" role="tab" tabindex="-1" aria-selected={$editMode === "chords"} class:on={$editMode === "chords"} disabled={acordesOff} title={acordesOff ? "Este slide não tem letra" : nAcordes ? `${nAcordes} neste slide` : ""} on:click={() => vista("chords")}>Acordes</button>
            {/if}
        </div>
    {:else}
        <span class="item">{nomeFora}</span>
    {/if}
    <span class="folga"></span>
    {#if naLetra}
        {#if $letraComo === "folha" && !dividindo}
            <button type="button" class="luz-bt" class:on={$enNaLetra} tabindex="-1" aria-pressed={$enNaLetra} data-acao="letra-en" title="A letra em outra língua ao lado, linha a linha" on:click={() => enNaLetra.update((v) => !v)}>{($segundaLingua || $ultimaLingua).toUpperCase()} ao lado</button>
        {:else}
            <button type="button" class="luz-bt" tabindex="-1" data-acao="letra-voltar" on:click={() => vista("text_edit")}>Voltar para a folha</button>
        {/if}
        <button bind:this={botaoMais} type="button" class="luz-ic" class:on={maisAberto} tabindex="-1" aria-haspopup="menu" aria-expanded={maisAberto} aria-label="Mais ferramentas da letra" data-title="Mais" data-acao="letra-mais" on:click={() => (maisAberto = !maisAberto)}>⋯</button>
        <AliancaJanelinha ancora={botaoMais} bind:aberto={maisAberto} alinhar="direita" larguraMin={240} papel="menu" acao="letra-menu">
            <div class="lista editTools">
                <button type="button" class="op" disabled={travado} on:click={() => doMais(() => activePopup.set("find_replace"))}>Achar e trocar</button>
                <button type="button" class="op" on:click={() => doMais(() => (letraComo.set("folha"), abrirDividir(showId)))}>Dividir de novo</button>
                <button type="button" class="op" on:click={() => doMais(() => (vista("text_edit"), letraComo.set("corrido")))}>Texto corrido, com acordes</button>
                {#if temAcordes}
                    <button type="button" class="op" disabled={travado} on:click={() => doMais(() => subirTom(1))}>Subir meio tom</button>
                    <button type="button" class="op" disabled={travado} on:click={() => doMais(() => subirTom(-1))}>Descer meio tom</button>
                {/if}
                <button type="button" class="op" on:click={() => doMais(() => abrirEditorDaLingua(showId))}>Buscar a letra em {($segundaLingua || $ultimaLingua).toUpperCase()}</button>
            </div>
        </AliancaJanelinha>
    {/if}
    {#if podeAdicionar}<div class="addCab" data-acao="editar-adicionar-item"><AliancaAdicionarItem isLocked={travado} /></div>{/if}
</div>

<div class="corpo luz-poco" class:noAr={situacao !== "livre" && !naLetra} class:letra={naLetra} data-acao="editar-slide">
    {#if dividindo}
        <div class="dividir"><AliancaDividir {showId} /></div>
    {:else if naLetra && $letraComo === "folha"}
        {#key showId}<AliancaEditarLetra {showId} {travado} />{/key}
    {:else}
        <div class="editor"><LazyLoad component={() => import("../edit/Editor.svelte")} show={true} /></div>
    {/if}
    <AliancaGavetaFotos />
</div>

<div class="pe editTools" data-acao="editar-pe">
    {#if comVer && vendo}
        <button bind:this={botaoVer} type="button" class="ver" tabindex="-1" aria-haspopup="listbox" aria-expanded={verAberto} data-acao="editar-ver-em" title="Só muda a proporção que você vê aqui" on:click={() => (verAberto = !verAberto)}><b>{vendo.nome}</b><span>{vendo.tamanho}</span><i>▴</i></button>
        <AliancaJanelinha ancora={botaoVer} bind:aberto={verAberto} alinhar="esquerda" larguraMin={260} papel="listbox" acao="editar-ver-lista">
            <div class="lista editTools">
                {#each telas as t (t.id)}
                    <button type="button" class="op" role="option" aria-selected={t.id === vendo.id} class:on={t.id === vendo.id} data-tela={t.id} on:click={() => verEm(t.id)}><span>{t.nome}</span><small>{t.tamanho}</small></button>
                {/each}
            </div>
        </AliancaJanelinha>
    {/if}
    {#if comZoom}
        <div class="zoom" data-acao="editar-zoom">
            <button type="button" class="luz-ic" aria-label="Menos zoom" disabled={$zoomDoEditor <= 0.2} on:click={() => zoomDoEditor.update((v) => limitar(v - passo))}>−</button>
            <button type="button" class="luz-ic pct" title="Voltar a 100%" on:click={() => zoomDoEditor.set(1)}>{porCento}%</button>
            <button type="button" class="luz-ic" aria-label="Mais zoom" disabled={$zoomDoEditor >= 4} on:click={() => zoomDoEditor.update((v) => limitar(v + passo))}>＋</button>
        </div>
    {/if}
    <button type="button" class="ver" tabindex="-1" aria-pressed={$bibliotecaNoEditar} data-acao="editar-biblioteca" title={$bibliotecaNoEditar ? "Fechar a biblioteca" : "Abrir a biblioteca aqui embaixo"} on:click={() => bibliotecaNoEditar.update((v) => !v)}>Biblioteca<i>{$bibliotecaNoEditar ? "▾" : "▴"}</i></button>
    <span class="folga"></span>
    {#if situacao === "defasado"}
        <div class="aviso" role="status" data-acao="editar-pendencia">
            <i class="bola"></i>
            <span class="txt" title={faixaDefasada(nomesDefasadas)}>{faixaDefasada(nomesDefasadas).split(". ")[0]}</span>
            <button type="button" class="luz-bt forte" data-acao="editar-mandar-pro-ar" disabled={$outLocked} title={$outLocked ? SAIDA_TRAVADA : ""} on:click={mandar}>{$outLocked ? "Telão congelado" : "Mandar pro ar"}</button>
        </div>
    {:else if situacao !== "livre"}
        <div class="aviso" role="status" data-acao="editar-no-ar"><i class="bola"></i><span class="txt">Este slide está no ar</span></div>
    {:else if aoVivo}
        <div class="aviso" role="status" data-acao="editar-aviso-ao-vivo"><i class="bola ambar"></i><span class="txt">{aoVivo}</span></div>
    {:else if $activeEdit.type === "template"}
        <div class="aviso" data-acao="modelo-nota"><span class="txt">Muda na hora as saídas que usam este modelo.</span></div>
    {/if}
</div>

<style>
    .cab {
        height: 48px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 8px;
    }
    /* o cabecalho do modelo tem mais botoes: na tela pequena ele quebra em duas linhas em vez de cortar o "Adicionar" */
    .cab.modelo {
        height: auto;
        min-height: 48px;
        padding: 8px;
        flex-wrap: wrap;
    }
    .cab.modelo .folga {
        flex-basis: 0;
    }
    .item {
        padding: 0 8px;
        font-size: 15px;
        font-weight: 600;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .folga {
        flex: 1;
    }
    /* o wrapper e a ancora do menu "Adicionar" (AliancaAdicionarItem): o botao com nome fica na barra e o menu abre dele para baixo */
    .addCab {
        margin-left: auto;
        position: relative;
        flex-shrink: 0;
    }
    .corpo {
        position: relative;
        flex: 1;
        min-height: 0;
        margin: 0 8px;
        padding: 32px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }
    .corpo.letra {
        padding: 0;
    }
    /* no ar: o anel abraca o SLIDE, nao o poco */
    .corpo.noAr :global(.editArea .slide) {
        outline: 3px solid var(--luz-vermelho);
        outline-offset: -3px;
    }
    .editor,
    .dividir {
        position: relative;
        flex: 1;
        min-height: 0;
    }
    .dividir {
        overflow: auto;
    }
    .pe {
        height: 56px;
        flex-shrink: 0;
        padding: 0 8px;
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .ver {
        height: 32px;
        padding: 0 8px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 13px;
        white-space: nowrap;
        cursor: pointer;
    }
    .ver:hover {
        background: var(--luz-hover);
    }
    .ver b {
        font-weight: 600;
        color: var(--luz-texto);
    }
    .ver span {
        font-variant-numeric: tabular-nums;
    }
    .ver i {
        font-style: normal;
        font-size: 12px;
    }
    .zoom {
        display: flex;
        align-items: center;
        flex-shrink: 0;
    }
    .zoom .pct {
        width: 48px;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
    }
    .aviso {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: var(--luz-medio);
    }
    .aviso .txt {
        min-width: 0;
        line-height: 1.3;
        white-space: normal;
    }
    .bola {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--luz-vermelho);
    }
    .bola.ambar {
        background: var(--luz-ambar);
    }
    .lista {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .op {
        height: 32px;
        padding: 0 8px;
        display: flex;
        align-items: center;
        gap: 16px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        white-space: nowrap;
        cursor: pointer;
    }
    .op span {
        flex: 1;
    }
    .op small {
        font-size: 12px;
        color: var(--luz-mudo);
        font-variant-numeric: tabular-nums;
    }
    .op:hover:not(:disabled),
    .op.on {
        background: var(--luz-hover);
    }
    .op:disabled {
        opacity: 0.4;
        cursor: default;
    }
</style>
