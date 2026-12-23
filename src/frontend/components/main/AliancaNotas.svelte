<script lang="ts">
    // Leiaute v2, fatia 3: as NOTAS do slide e do show, nas propriedades de Editar (decisao 7: notas moram so aqui). Gravam em `slide.notes` e na nota do
    // layout ativo, as mesmas que o Culto mostra. Nada aqui escreve em `outputs`.
    import { onDestroy } from "svelte"
    import { activeEdit, activeShow, showsCache } from "../../stores"
    import { fecharNota, gravarNotaDoShow, gravarNotaDoSlide } from "../../utils/aliancaNotas"
    import { getAccess } from "../../utils/profile"
    import { getLayoutRef } from "../helpers/show"
    import Notes from "../show/tools/Notes.svelte"

    /** leva 44: a do slide mora na aba Slide, a da musica na aba Ficha */
    export let qual: "slide" | "show"

    $: showId = (($activeShow?.type === undefined || $activeShow?.type === "show" ? $activeShow?.id : "") || ($activeEdit as any).showId || "") as string
    $: show = showId ? $showsCache[showId] : undefined
    $: ref = showId && show ? getLayoutRef(showId, show) : []
    $: indice = typeof $activeEdit.slide === "number" ? $activeEdit.slide : null
    $: slideId = indice !== null ? ref[indice]?.id || "" : ""
    $: notaSlide = slideId ? show?.slides?.[slideId]?.notes || "" : ""
    $: notaShow = (show?.layouts?.[show?.settings?.activeLayout || ""] as any)?.notes || ""

    // Leva 44: a nota e do slide (ou da musica) onde o cursor ENTROU. Grava a cada 100 ms enquanto se digita e, ao sair, vira um passo do desfazer.
    // Antes, digitar e trocar logo de slide gravava com o slide ja trocado
    let dono: { showId: string; slideId: string | null; antes: string; texto: string } | null = null
    let espera: ReturnType<typeof setTimeout> | null = null
    const campoDe = (e: Event) => (e.target as HTMLTextAreaElement).value
    function gravar() {
        if (espera) clearTimeout(espera)
        espera = null
        if (!dono) return
        if (dono.slideId) gravarNotaDoSlide(dono.showId, dono.slideId, null, dono.texto)
        else gravarNotaDoShow(dono.showId, null, dono.texto)
    }
    function comecar(slideDaNota: string | null, texto: string) {
        fechar()
        dono = { showId, slideId: slideDaNota, antes: texto, texto }
    }
    function escrever(e: Event) {
        if (!dono) return
        dono.texto = campoDe(e)
        if (!espera) espera = setTimeout(gravar, 100)
    }
    function fechar() {
        if (!dono) return
        if (dono.texto !== dono.antes) {
            gravar()
            fecharNota(dono.showId, dono.slideId, dono.antes, dono.texto)
        }
        dono = null
    }
    onDestroy(fechar)

    const profile = getAccess("shows")
    $: travado = !!(show?.locked || profile.global === "read" || profile[show?.category || ""] === "read")
</script>

{#if show}
    <div class="notas" data-acao="editar-notas">
        {#if qual === "slide"}
            {#if slideId}
                <div class="rot">Nota deste slide</div>
                {#key slideId}
                    <div class="caixa" data-acao="editar-nota-slide" on:focusin={() => comecar(slideId, notaSlide)} on:input={escrever} on:focusout={fechar}><Notes value={notaSlide} lines={3} placeholder="Recado para quem toca" disabled={travado} /></div>
                {/key}
            {/if}
        {:else}
            <div class="rot">Nota <small>vale para todos os slides</small></div>
            {#key showId}
                <div class="caixa" data-acao="editar-nota-show" on:focusin={() => comecar(null, notaShow)} on:input={escrever} on:focusout={fechar}><Notes value={notaShow} lines={3} placeholder="Recado para quem toca" disabled={travado} /></div>
            {/key}
        {/if}
    </div>
{/if}

<style>
    .notas {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .rot {
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-medio);
    }
    .rot small {
        margin-left: 4px;
        font-size: 12px;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .caixa {
        height: 76px;
        border-radius: var(--luz-raio-campo);
        background: var(--luz-entrada);
        box-shadow: var(--luz-entrada-sombra);
        color: var(--luz-texto);
        font-size: 13px;
        overflow: hidden;
        display: flex;
    }
    .caixa :global(.paper) {
        background: transparent;
    }
</style>
