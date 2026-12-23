<script lang="ts">
    // Leva 44: o ⋯ do cabecalho do centro. Tem tudo o que nao se usa a cada slide: tamanho e modo de ver, atalhos, notas... Leva o que o ⋮ da linha de titulo antiga (ShowHeader, apagada) fazia e nao existe em
    // outro lugar de Mostrar: notas do show, linha do tempo do show, bloquear alteracoes e o modelo aplicado. Nada aqui escreve em `outputs`.
    // Leva F (F1): leva tambem a secao "Saídas e modelos" (a linha de pilulas que saiu da tela, AliancaOrigemModelo) e "Organizar partes desta
    // música" (F4). "Notas do show" abre a janelinha das notas (o ShowNotes de baixo nao aparece mais no Mostrar).
    import { createEventDispatcher } from "svelte"
    import { activePopup, activeShow, shows, showsCache, special, templates } from "../../stores"
    import { removeTemplatesFromShow } from "../helpers/show"
    import AliancaCentroVista from "./AliancaCentroVista.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import AliancaOrigemModelo from "./AliancaOrigemModelo.svelte"

    const dispatch = createEventDispatcher<{ notas: void; organizar: void; atalhos: void }>()
    export let automatico = 6
    export let largura = 1274
    let botao: HTMLElement
    /** o cabecalho abre o menu direto (o ponto laranja de aviso das saidas) */
    export let aberto = false
    $: temNota = !!(atual?.layouts?.[atual?.settings?.activeLayout || ""]?.notes || "").trim()

    $: id = $activeShow?.id || ""
    $: ehShow = !!id && ($activeShow?.type || "show") === "show"
    $: atual = ehShow ? $showsCache[id] : undefined
    $: modeloId = atual?.settings?.template || ""
    $: temModelo = !!(modeloId && $templates[modeloId])

    // a linha de metadados que a linha de titulo antiga mostrava (artista, autor, direitos...): so leitura, no alto do menu
    const ROTULOS: { [k: string]: string } = { artist: "Artista", author: "Autor", composer: "Compositor", copyright: "Direitos", number: "Número", key: "Tom", CCLI: "CCLI", ccli: "CCLI", title: "Título", publisher: "Editora", year: "Ano" }
    $: metadados = Object.entries((atual?.meta || {}) as { [k: string]: unknown })
        .filter(([, v]) => typeof v === "string" && v.trim() && v.trim() !== atual?.name)
        .map(([k, v]) => ({ k, rotulo: ROTULOS[k] || k.charAt(0).toUpperCase() + k.slice(1), valor: (v as string).trim() }))

    function travar() {
        const travado = !atual?.locked
        showsCache.update((a) => {
            if (!a[id]) return a
            a[id].locked = travado
            removeTemplatesFromShow(id)
            return a
        })
        shows.update((a) => {
            if (!a[id]) return a
            if (travado) a[id].locked = true
            else delete a[id].locked
            return a
        })
    }
</script>

<div class="maisRaiz" data-acao="centro-mais" bind:this={botao}>
    <button type="button" class="luz-ic mais" class:on={aberto} aria-haspopup="menu" aria-expanded={aberto} aria-label="Mais opções" data-title={aberto ? "" : "Mais opções"} tabindex="-1" on:mousedown|preventDefault on:click={() => (aberto = !aberto)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h.01M8 8h.01M13 8h.01" stroke-width="2.4" /></svg></button>
</div>
<AliancaJanelinha cortina ancora={botao} bind:aberto larguraMin={320} papel="menu" acao="centro-mais-pop">
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
    <div class="menu" role="presentation" on:click={() => (aberto = false)}>
        {#if ehShow}
            <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
            <div on:click|stopPropagation><AliancaCentroVista {automatico} {largura} /></div>
            <div class="sep"></div>
        {/if}
        <button type="button" role="menuitem" tabindex="-1" data-acao="centro-atalhos" on:mousedown|preventDefault on:click={() => dispatch("atalhos")}><span class="ck"></span>Atalhos do teclado</button>
        {#if atual}
            <button type="button" role="menuitem" tabindex="-1" data-acao="centro-notas" on:click={() => dispatch("notas")}><span class="ck">{temNota ? "•" : ""}</span>Notas do show…</button>
            <button type="button" role="menuitem" tabindex="-1" on:click={() => special.update((a) => ({ ...a, timelineActive: !a.timelineActive }))}><span class="ck">{$special.timelineActive ? "✓" : ""}</span>Linha do tempo do show</button>
            <button type="button" role="menuitem" tabindex="-1" on:click={travar}><span class="ck">{atual.locked ? "✓" : ""}</span>Bloquear alterações</button>
            <button type="button" role="menuitem" tabindex="-1" data-acao="organizar-partes-musica" on:click={() => dispatch("organizar")}><span class="ck"></span>Organizar partes desta música…</button>
            <div class="sep"></div>
            <div class="secao" role="presentation">Saídas e modelos</div>
            <AliancaOrigemModelo emMenu />
            {#if temModelo}
                <div class="sep"></div>
                <button type="button" role="menuitem" tabindex="-1" on:click={() => activePopup.set("template_info")}><span class="ck"></span>Modelo: {$templates[modeloId]?.name || "aplicado"}</button>
            {/if}
            {#if metadados.length}
                <div class="sep"></div>
                <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
                <div class="metas" data-acao="centro-metadados" on:click|stopPropagation>
                    {#each metadados as m (m.k)}<div class="meta"><span class="mk">{m.rotulo}</span><span class="mv">{m.valor}</span></div>{/each}
                </div>
            {/if}
        {/if}
    </div>
</AliancaJanelinha>

<style>
    .maisRaiz {
        position: relative;
        flex-shrink: 0;
    }
    .menu {
        width: 320px;
        box-sizing: border-box;
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .menu > button {
        height: 32px;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 12px 0 4px;
        border: none;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .menu > button:hover {
        background: var(--luz-hover);
    }
    .ck {
        width: 18px;
        text-align: center;
        font-weight: 700;
    }
    .metas {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 4px 10px 2px;
        max-height: 40vh;
        overflow-y: auto;
        user-select: text;
    }
    .meta {
        display: flex;
        gap: 8px;
        font-size: 12px;
        line-height: 1.35;
    }
    .mk {
        flex: none;
        width: 64px;
        color: var(--luz-mudo);
    }
    .mv {
        min-width: 0;
        overflow-wrap: anywhere;
        color: var(--luz-texto);
    }
    .menu > button:focus-visible {
        outline: 2px solid var(--luz-texto);
        outline-offset: -2px;
    }
    .secao {
        padding: 4px 12px;
        font-size: 12px;
        font-weight: 500;
        color: var(--luz-mudo);
    }
    .sep {
        height: 1px;
        margin: 4px 0;
        background: var(--luz-linha);
    }
</style>
