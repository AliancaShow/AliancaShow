<script lang="ts">
    // Leva 44: a coluna da direita do Editar em abas. Musica/apresentacao: Ficha | Slide | Texto (Texto so com caixa no slide); modelo: Modelo | Texto;
    // na Letra e nos Acordes, "Como fica no telão". Midia, audio, efeito e camera continuam com o painel proprio de cada um (MediaTools...).
    // O EditTools fica SEMPRE montado na vista Visual: e ele quem move a caixa com as setas.
    import { tick } from "svelte"
    import { activeEdit, activeShow, editMode, overlays, showsCache, templates } from "../../stores"
    import { abaDoEditar } from "../../utils/aliancaEditarEstado"
    import { abaDepoisDaSelecao, abaQueSeVe, abasDoPainel, type AbaDoEditar } from "../../utils/aliancaEditarPainelLogica"
    import { getAccess } from "../../utils/profile"
    import LazyLoad from "../helpers/LazyLoad.svelte"
    import { getLayoutRef } from "../helpers/show"
    import AliancaEditarPrevia from "./AliancaEditarPrevia.svelte"
    import AliancaFichaMusica from "./AliancaFichaMusica.svelte"

    $: tipo = $activeEdit.type || "show"
    $: showId = tipo === "show" && ($activeShow?.type || "show") === "show" ? $activeShow?.id || $activeEdit.showId || "" : ""
    $: show = showId ? $showsCache[showId] : undefined
    $: proprio = tipo === "media" || tipo === "camera" || tipo === "audio" || tipo === "effect"
    $: comAbas = !proprio && (tipo === "template" || tipo === "overlay" || !!show)

    $: ref = show ? getLayoutRef(showId, show) : []
    $: itens = (tipo === "template" ? $templates[$activeEdit.id || ""]?.items : tipo === "overlay" ? $overlays[$activeEdit.id || ""]?.items : show?.slides?.[ref[$activeEdit.slide ?? -1]?.id]?.items) || []
    $: escolhidos = $activeEdit.items || []
    // o Ctrl+Z tira a caixa recem-criada e a escolha ficava apontando para o vazio
    $: if (itens.length && escolhidos.some((i) => i >= itens.length)) void tick().then(() => activeEdit.update((a) => ({ ...a, items: (a.items || []).filter((i) => i < itens.length) })))
    $: ultima = itens[escolhidos.length ? [...escolhidos].sort((a, b) => a - b)[escolhidos.length - 1] : itens.length - 1]
    $: vista = (tipo !== "show" || $editMode === "default" ? "visual" : $editMode === "chords" ? "acordes" : "letra") as "visual" | "letra" | "acordes"
    $: abas = comAbas ? abasDoPainel({ tipo: tipo as any, vista, caixas: itens.length, tipoDaCaixa: ultima?.type || "text" }) : []
    $: aba = abaQueSeVe(abas, vista === "visual" ? $abaDoEditar : naLetra)

    // na Letra a coluna abre na previa; a escolha feita la nao mexe na aba do Visual
    let naLetra: AbaDoEditar = "previa"
    let selecao = { lugar: "", escolhidas: 0 }
    $: aoSelecionar({ lugar: `${tipo}:${$activeEdit.id || showId}:${$activeEdit.slide ?? ""}`, escolhidas: escolhidos.length })
    function aoSelecionar(agora: { lugar: string; escolhidas: number }) {
        // so a mao de quem edita troca a aba: o Ctrl+Z e o proprio editor tambem soltam e escolhem caixas
        const nova = Date.now() - mexeuNoSlide < 800 ? abaDepoisDaSelecao(selecao, agora, $abaDoEditar) : null
        selecao = agora
        // depois do update: um store gravado DURANTE o update do Svelte 3 nao recalcula a aba (ficava presa na antiga)
        if (nova) void tick().then(() => abaDoEditar.set(nova))
    }
    let mexeuNoSlide = 0
    function aoApertar(e: MouseEvent) {
        if ((e.target as Element | null)?.closest?.('[data-acao="editar-slide"], [data-acao="editar-adicionar-item"]')) mexeuNoSlide = Date.now()
        // clicar numa caixa que JA estava escolhida (o editor abre com a primeira escolhida) tambem abre Texto
        if ((e.target as Element | null)?.closest?.('[data-acao="editar-slide"] .editArea .item')) setTimeout(() => vista === "visual" && $activeEdit.items?.length && abaDoEditar.set("texto"), 60)
    }
    function escolher(id: AbaDoEditar) {
        if (vista === "visual") abaDoEditar.set(id)
        else naLetra = id
    }

    // carregado sob demanda, como os outros paineis (o LazyLoad nao passa propriedades)
    let EditTools: any = null
    $: if (comAbas && !EditTools) import("../edit/EditTools.svelte").then((m) => (EditTools = m.default))

    const profile = getAccess("shows")
    $: travado = !!(show?.locked || profile.global === "read" || profile[show?.category || ""] === "read")
    $: parte = (aba === "texto" || aba === "slide" ? aba : "") as "texto" | "slide" | ""
</script>

<svelte:window on:mousedown|capture={aoApertar} />

<!-- editTools: clicar aqui nao solta a caixa escolhida (Editbox) -->
<div class="ferr editTools" data-acao="editar-ferramentas" data-aba={aba || null}>
    {#if tipo === "media" || tipo === "camera"}
        <div class="rolar luz-pele"><LazyLoad component={() => import("../edit/MediaTools.svelte")} show={true} /></div>
    {:else if tipo === "audio"}
        <div class="rolar luz-pele"><LazyLoad component={() => import("../edit/AudioTools.svelte")} show={true} /></div>
    {:else if tipo === "effect"}
        <div class="rolar luz-pele"><LazyLoad component={() => import("../edit/EffectTools.svelte")} show={true} /></div>
    {:else if comAbas}
        {#if abas.length > 1}
            <div class="topo">
                <div class="luz-seg" role="tablist" aria-label="Propriedades" data-acao="editar-abas">
                    {#each abas as a (a.id)}
                        <button type="button" role="tab" tabindex="-1" class:on={aba === a.id} aria-selected={aba === a.id} data-aba={a.id} on:click={() => escolher(a.id)}>{a.nome}</button>
                    {/each}
                </div>
            </div>
        {:else}<div class="respiro"></div>{/if}
        {#if aba === "ficha"}
            <div class="rolar luz-pele"><AliancaFichaMusica {showId} {travado} /></div>
        {:else if aba === "previa"}
            <div class="rolar"><AliancaEditarPrevia {showId} /></div>
        {/if}
        {#if vista === "visual"}
            <div class="pele luz-pele"><svelte:component this={EditTools} {parte} /></div>
        {/if}
    {/if}
</div>

<style>
    .ferr {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        margin: 0 -12px -12px;
    }
    .topo {
        height: 48px;
        flex-shrink: 0;
        padding: 0 12px;
        display: flex;
        align-items: center;
    }
    .luz-seg {
        width: 100%;
        box-sizing: border-box;
    }
    .luz-seg > button {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    /* a pele dos campos do editor nao alcanca as abas de cima */
    .pele {
        display: contents;
    }
    .respiro {
        height: 12px;
        flex-shrink: 0;
    }
    .rolar {
        flex: 1;
        min-height: 0;
        overflow: auto;
    }
</style>
