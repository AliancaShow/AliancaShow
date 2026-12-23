<script lang="ts">
    // Leiaute v2: a biblioteca, faixa de ponta a ponta por baixo do roteiro e do centro, nos dois modos. Sem estado fechado.
    // Cabecalho (rotulo, chips, busca, "＋ Novo") + arvore (largura = a da esquerda) + conteudo da pasta aberta. Shows usa a lista nova
    // (AliancaShowsLista); as demais pastas mostram o conteudo de hoje (components/drawer/Content.svelte) dentro do tema: declarado.
    //
    // Classes-gancho de upstream: a raiz mantem `drawer` e a busca mantem `search edit drawer_search` (Shows, Scripture, Editbox, BoxStyle).
    // Teclado que morava em Drawer.svelte: Ctrl+F foca a busca; Enter na busca (pasta Shows) abre o primeiro e o poe no projeto;
    // Ctrl+Enter manda o primeiro ao ar (atras de teclaIgnorada); Esc com a busca vazia a recolhe; `drawer_search` foca a busca.
    // Morrem, por nao existir mais gaveta fechada: Ctrl+D e a troca para Shows do Ctrl+F.
    import { activePage, activePopup, activeProject, activeShow, activeTriggerFunction, activeDrawerTab, categories, shows, showsCache } from "../../stores"
    import { filtroSemCategoria } from "../../utils/aliancaArvoreLogica"
    import { getAccess } from "../../utils/profile"
    import { executarComandoNovo } from "../../utils/aliancaBiblioteca"
    import { itensDoMenuNovo, type ComandoNovo } from "../../utils/aliancaBibliotecaLogica"
    import { buscaDaBiblioteca, soSemLetraNaBiblioteca } from "../../utils/aliancaBibliotecaEstado"
    import { linguaDaCobertura, linguaNaBiblioteca } from "../../utils/aliancaLinguaEstado"
    import { lerIndice, temLingua } from "../../utils/aliancaLinguaLogica"
    import { categoriasDeMusica } from "../../utils/aliancaSemLetraLogica"
    import { special } from "../../stores"
    import { teclaIgnorada } from "../../utils/aliancaModo"
    import { escFechou } from "../../utils/aliancaToque"
    import { getLayoutRef } from "../helpers/show"
    import { porNoRoteiroEscolhendo } from "../../utils/aliancaEscolherBloco"
    import { loadShows } from "../helpers/setShow"
    import { setOutput } from "../helpers/output"
    import { updateOut } from "../helpers/showActions"
    import { shouldOpenReplace } from "../../utils/shortcuts"
    import Content from "../drawer/Content.svelte"
    import { drawerTabsData } from "../../stores"
    import AliancaArvore from "./AliancaArvore.svelte"
    import AliancaBibliotecaAbas from "./AliancaBibliotecaAbas.svelte"
    import Icon from "../helpers/Icon.svelte"
    import AliancaMidiaBarra from "./AliancaMidiaBarra.svelte"
    import AliancaMidiaControles from "./AliancaMidiaControles.svelte"
    import AliancaOrganizarPartes from "./AliancaOrganizarPartes.svelte"
    import { abrirOrganizarPartes } from "../../utils/aliancaPartesLote"
    import AliancaShowsLista from "./AliancaShowsLista.svelte"
    import AliancaShowsControles from "./AliancaShowsControles.svelte"
    import AliancaModeloBiblia from "./AliancaModeloBiblia.svelte"
    import AliancaBotaoModelos from "./AliancaBotaoModelos.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"

    export let esq = 280

    // revisao 27/nov (02#4): a busca tem UMA fonte, o store `buscaDaBiblioteca` (o mesmo que iniciarEstadoDaBiblioteca zera ao sair do Preparar).
    // O campo le e escreve nele e o Content recebe o valor dele: nunca mais campo com texto e lista sem filtro
    let firstMatch: null | any = null
    let campo: HTMLInputElement
    let novoAberto = false
    let maisAberto = false
    let btNovo: HTMLElement
    let btMais: HTMLElement

    $: emShows = $activeDrawerTab === "shows"
    // C6: "Sem categoria · N" no cabecalho da lista (era a linha "Sem etiqueta" da arvore); some quando N chega a zero
    $: acessoShows = getAccess("shows")
    $: semCategoria = Object.values($shows).filter((s: any) => s && !s.private && acessoShows[s.category || ""] !== "none" && (s.category === null || s.category === undefined || !$categories[s.category])).length
    $: subShows = $drawerTabsData.shows?.activeSubTab || "all"
    $: filtro = filtroSemCategoria(semCategoria, subShows)
    function alternarSemCategoria() {
        drawerTabsData.update((a) => {
            a.shows = { ...a.shows, activeSubTab: filtro.ativo ? "all" : "unlabeled", enabled: a.shows?.enabled !== false }
            return a
        })
    }
    // funil/＋ (AliancaMidiaBarra) e exibicao (AliancaMidiaControles) da pasta Midia (nao valem nas abas online e de entradas)
    $: emMidia = $activeDrawerTab === "media" && !["online", "inputs"].includes($drawerTabsData.media?.activeSubTab || "")
    // trocar de pasta zera a busca (a do Content nao carrega de uma pasta para outra)
    let pastaVista = $activeDrawerTab
    $: if ($activeDrawerTab !== pastaVista) {
        pastaVista = $activeDrawerTab
        buscaDaBiblioteca.set("")
        soSemLetraNaBiblioteca.set(false)
    }

    async function teclar(e: KeyboardEvent) {
        if ((e.ctrlKey || e.metaKey) && e.key === "f") {
            if ($activePopup === "show" || shouldOpenReplace()) return
            e.preventDefault()
            campo?.focus()
        } else if (e.key === "Enter") {
            if (document.activeElement !== campo || !$buscaDaBiblioteca.length || !firstMatch || !emShows) return
            const match = firstMatch
            if (e.ctrlKey || e.metaKey) {
                if (teclaIgnorada()) return
                const showId = match.id
                await loadShows([showId])
                if (!$showsCache[showId]) return
                const layoutRef = getLayoutRef(showId)
                const primeiro = layoutRef.findIndex((a) => !a.data.disabled)
                if (primeiro === -1) return
                updateOut("active", primeiro, layoutRef)
                setOutput("slide", { id: showId, layout: $showsCache[showId].settings.activeLayout, index: primeiro })
                return
            }
            if (!$activeProject) return
            campo.select()
            // leva J (revisão M1): no Mostrar o Enter pergunta o bloco (antes entrava depois do item aberto, ou depois de "Fora do roteiro");
            // cancelou: nada muda e a busca fica. Fora do Mostrar só abre, como antes
            if ($activePage === "show") {
                const r = await porNoRoteiroEscolhendo([{ id: match.id, type: "show", name: $shows[match.id]?.name || "" }])
                if (!r?.entrou) return
            }
            activeShow.set({ id: match.id, type: "show" })
            buscaDaBiblioteca.set("")
        } else if (e.key === "Escape") {
            if (document.activeElement === campo && !$buscaDaBiblioteca.length) {
                escFechou()
                campo.blur()
            }
        }
    }
    $: if ($activeTriggerFunction === "drawer_search") campo?.focus()

    // O campo de busca NAO trata teclado por conta propria (como o do Drawer antigo): Ctrl+Enter, F1-F5, Esc e os atalhos com Ctrl seguem para o
    // ouvinte de janela (`teclar`) e para os atalhos globais UMA vez. Chamar `teclar` daqui mandava o primeiro slide ao ar duas vezes (Ctrl+Enter).

    // o menu "+" vem de UMA lista (aliancaBibliotecaLogica.itensDoMenuNovo, com teste)
    const NOVOS = itensDoMenuNovo()
    $: nFiltros = ($soSemLetraNaBiblioteca ? 1 : 0) + (filtro.ativo ? 1 : 0) + ($linguaDaCobertura && $linguaNaBiblioteca ? 1 : 0)
    // leva K: os numeros do "Sem EN" / "Com EN" vao no title (como o do "Sem letra")
    $: musicasCat = categoriasDeMusica($categories as any)
    $: idsMusica = Object.entries($shows || {})
        .filter(([, s]: [string, any]) => s && !s.private && musicasCat.has(s.category || ""))
        .map(([id]) => id)
    $: comLingua = $linguaDaCobertura ? contarComLingua(idsMusica, $linguaDaCobertura, $special) : 0
    function contarComLingua(ids: string[], c: "en" | "es", sp: any) {
        const i = lerIndice(sp)
        return ids.filter((id) => temLingua(i[id]?.[c])).length
    }
    $: if (!$linguaDaCobertura && $linguaNaBiblioteca) linguaNaBiblioteca.set("")
    $: C = ($linguaDaCobertura || "").toUpperCase()
    const alternarLingua = (v: "sem" | "com") => linguaNaBiblioteca.update((a) => (a === v ? "" : v))
    function novo(id: ComandoNovo) {
        novoAberto = false
        executarComandoNovo(id)
    }
    $: filtrosLigados = [...($soSemLetraNaBiblioteca ? [{ id: "sem-letra", nome: "Sem letra", tirar: () => soSemLetraNaBiblioteca.set(false) }] : []), ...($linguaDaCobertura && $linguaNaBiblioteca ? [{ id: "lingua", nome: `${$linguaNaBiblioteca === "sem" ? "Sem" : "Com"} ${C}`, tirar: () => linguaNaBiblioteca.set("") }] : []), ...(filtro.ativo ? [{ id: "sem-categoria", nome: "Sem categoria", tirar: alternarSemCategoria }] : [])]
</script>

<svelte:window on:keydown={teclar} />

<div class="drawer painelBib" data-acao="biblioteca">
    <div class="cab">
        <!-- 26/nov: abas fixas (nivel 1) no lugar do rotulo e das raizes da arvore; os 4 chips de texto viraram dois icones: funil e ＋ -->
        <AliancaBibliotecaAbas />
        {#if emShows}
            <!-- filtro ligado NUNCA fica escondido no ⋯: senao parece que sumiram musicas. Clicar tira -->
            {#each filtrosLigados as f (f.id)}
                <button class="ligado" data-acao="filtro-ligado-{f.id}" data-title="Tirar o filtro" tabindex="-1" on:mousedown|preventDefault on:click={f.tirar}>{f.nome}<span aria-hidden="true">✕</span></button>
            {/each}
        {/if}
        <span class="espaco"></span>
        {#if emMidia}
            <AliancaMidiaBarra />
            <AliancaMidiaControles />
        {/if}
        <AliancaBotaoModelos />
        <!-- cabine 26/nov: um X para limpar a busca e voltar a mostrar tudo (aparece so com texto) -->
        <div class="buscaCaixa">
            <input bind:this={campo} class="busca search edit drawer_search" type="text" placeholder={$activeDrawerTab === "scripture" ? "jo 3 16 · Sl 23 · 1 Co 13" : "Buscar música, trecho da letra ou versículo"} spellcheck="false" autocomplete="off" bind:value={$buscaDaBiblioteca} />
            {#if $buscaDaBiblioteca}
                <button class="limpar" data-acao="limpar-busca" data-title="Limpar a busca" aria-label="Limpar a busca" tabindex="-1" on:mousedown|preventDefault on:click={() => (buscaDaBiblioteca.set(""), campo?.focus())}>✕</button>
            {/if}
        </div>
        {#if $activeDrawerTab === "scripture"}<AliancaModeloBiblia soAdicionar />{/if}
        {#if emShows}
            <div class="menuRaiz novoRaiz" bind:this={btNovo}>
                <button class="luz-ic" class:on={novoAberto} data-acao="biblioteca-novo" data-title={novoAberto ? "" : "Novo"} aria-label="Novo" aria-haspopup="menu" aria-expanded={novoAberto} tabindex="-1" on:mousedown|preventDefault on:click={() => (novoAberto = !novoAberto)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg></button>
            </div>
            <div class="menuRaiz" bind:this={btMais}>
                <button class="luz-ic" class:on={maisAberto} data-acao="biblioteca-mais" data-title={maisAberto ? "" : "Filtrar, exibição, organizar partes"} aria-label="Mais" aria-haspopup="menu" aria-expanded={maisAberto} tabindex="-1" on:mousedown|preventDefault on:click={() => (maisAberto = !maisAberto)}
                    ><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h.01M8 8h.01M13 8h.01" stroke-width="2.4" /></svg>{#if semCategoria && !nFiltros}<span class="pingo" />{/if}</button
                >
            </div>
        {/if}
    </div>
    <div class="corpo">
        <div class="arv" style="width: {esq}px"><AliancaArvore /></div>
        <div class="conteudo">
            {#if emShows}
                <AliancaShowsLista bind:firstMatch />
            {:else}
                <!-- o Content (e a Biblia dentro dele) tambem limpa a busca: o bind vai direto ao store, a fonte unica -->
                <Content id={$activeDrawerTab} bind:searchValue={$buscaDaBiblioteca} bind:firstMatch />
            {/if}
        </div>
    </div>
</div>

<AliancaOrganizarPartes />

<AliancaJanelinha cortina ancora={btNovo} bind:aberto={novoAberto} larguraMin={232} papel="menu" acao="biblioteca-novo-pop">
    <div class="popBib">
        {#each NOVOS as n (n.id)}
            <button class="item" role="menuitem" tabindex="-1" on:mousedown|preventDefault on:click={() => novo(n.id)}><span class="ck"><Icon id={n.icone} size={0.8} white /></span>{n.rotulo}</button>
        {/each}
    </div>
</AliancaJanelinha>
<AliancaJanelinha cortina ancora={btMais} bind:aberto={maisAberto} larguraMin={264} papel="menu" acao="biblioteca-mais-pop">
    <div class="popBib">
        <!-- 26/nov: musicas/apresentacoes saiu daqui (as categorias da arvore ja fazem isso); o funil so filtra pendencias -->
        <div class="sec">Mostrar só</div>
        <button class="item" role="menuitemcheckbox" aria-checked={$soSemLetraNaBiblioteca} data-acao="filtro-sem-letra" tabindex="-1" on:mousedown|preventDefault on:click={() => soSemLetraNaBiblioteca.update((v) => !v)}><span class="ck">{$soSemLetraNaBiblioteca ? "✓" : ""}</span>Sem letra</button>
        {#if $linguaDaCobertura}
            <button class="item" role="menuitemcheckbox" aria-checked={$linguaNaBiblioteca === "sem"} data-acao="filtro-sem-lingua" title="{idsMusica.length - comLingua} músicas sem {C}" tabindex="-1" on:mousedown|preventDefault on:click={() => alternarLingua("sem")}><span class="ck">{$linguaNaBiblioteca === "sem" ? "✓" : ""}</span>Sem {C}<span class="n">{idsMusica.length - comLingua}</span></button>
            <button class="item" role="menuitemcheckbox" aria-checked={$linguaNaBiblioteca === "com"} data-acao="filtro-com-lingua" title="{comLingua} músicas com {C}" tabindex="-1" on:mousedown|preventDefault on:click={() => alternarLingua("com")}><span class="ck">{$linguaNaBiblioteca === "com" ? "✓" : ""}</span>Com {C}</button>
        {/if}
        {#if filtro.visivel}
            <button class="item" role="menuitemcheckbox" aria-checked={filtro.ativo} data-acao="filtro-sem-categoria" tabindex="-1" on:mousedown|preventDefault on:click={alternarSemCategoria}><span class="ck">{filtro.ativo ? "✓" : ""}</span>Sem categoria<span class="n">{semCategoria}</span></button>
        {/if}
        <hr />
        <AliancaShowsControles on:escolheu={() => (maisAberto = false)} />
        <hr />
        <!-- leva F (F4): organizar as partes (Verso, Refrão, Ponte...) das músicas da biblioteca -->
        <button class="item" role="menuitem" data-acao="organizar-partes" tabindex="-1" on:mousedown|preventDefault on:click={() => ((maisAberto = false), abrirOrganizarPartes())}><span class="ck"></span>Organizar partes das músicas…</button>
    </div>
</AliancaJanelinha>

<style>
    .painelBib {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .cab {
        height: 48px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 8px 0 16px;
    }
    /* funil e ＋ (tambem na Midia e na Biblia: por isso :global sob .cab): botoes de icone de 28 px; o funil ligado fica claro, com a bolinha do numero de filtros */
    .cab :global(.ico) {
        position: relative;
        width: 28px;
        height: 28px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        cursor: pointer;
    }
    .cab :global(.ico:hover),
    .cab :global(.ico[aria-expanded="true"]) {
        background: var(--luz-hover);
    }
    .cab :global(.ico.ligado) {
        background: var(--luz-hover);
    }
    .cab :global(.bolinha) {
        position: absolute;
        top: -5px;
        right: -5px;
        min-width: 15px;
        height: 15px;
        padding: 0 3px;
        box-sizing: border-box;
        border-radius: 8px;
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font-size: 10px;
        font-weight: 700;
        line-height: 15px;
        text-align: center;
    }
    /* ha musica sem categoria (pendencia de arrumacao): pingo laranja no funil */
    .cab :global(.pingo) {
        position: absolute;
        top: -3px;
        right: -3px;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--luz-laranja);
    }
    .cab :global(.funil),
    .cab :global(.mais) {
        width: 16px;
        height: 16px;
        fill: var(--luz-texto);
    }
    .cab :global(.menuRaiz) {
        position: relative;
    }
    .cab :global(.sec),
    .popBib :global(.sec) {
        padding: 4px 12px;
        font-size: 12px;
        font-weight: 500;
        color: var(--luz-mudo);
    }
    .cab :global(.ck),
    .popBib :global(.ck) {
        display: inline-flex;
        justify-content: center;
        width: 16px;
        margin-inline-end: 8px;
    }
    .cab :global(.n),
    .popBib :global(.n) {
        margin-inline-start: auto;
        padding-inline-start: 10px;
        font-size: 11px;
        color: var(--luz-laranja);
    }
    .espaco {
        flex: 1;
    }
    .busca {
        height: 32px;
        width: 100%;
        margin: 0;
        box-sizing: border-box;
        border: 0;
        border-radius: var(--luz-raio-campo);
        background: var(--luz-entrada);
        box-shadow: var(--luz-entrada-sombra);
        padding: 0 12px;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
    }
    .popBib {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 8px;
    }
    .popBib hr {
        width: calc(100% - 24px);
        margin: 4px 12px;
        border: 0;
        border-top: 1px solid var(--luz-linha);
    }
    .ligado {
        height: 24px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        margin-left: 4px;
        padding: 0 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
    }
    .buscaCaixa {
        flex: 0 1 320px; /* cede quando os filtros ligados tomam o cabecalho: ＋ e ⋯ nunca saem da tela */
        min-width: 140px;
        margin: 0 4px;
        position: relative;
        display: flex;
        align-items: center;
    }
    .buscaCaixa .busca {
        padding-inline-end: 30px;
    }
    .limpar {
        position: absolute;
        right: 8px;
        width: 24px;
        height: 24px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--luz-mudo);
        font-size: 12px;
        cursor: pointer;
    }
    .limpar:hover {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    .busca::placeholder {
        color: var(--luz-mudo);
    }
    .cab :global(.pop) {
        position: absolute;
        z-index: 40;
        /* cabine-5: abre PARA BAIXO, sobre a lista. Para cima saia do painel (overflow: hidden) e sumia atras dos slides */
        top: calc(100% + 6px);
        left: 0;
        width: 220px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 6px;
        background: var(--luz-pop);
        border-radius: var(--luz-raio-menu);
        box-shadow: var(--luz-janela-sombra);
        animation: luz-surgir 120ms ease-out;
    }
    .cab :global(.item),
    .popBib :global(.item) {
        display: flex;
        align-items: center;
        width: 100%;
        min-height: 32px;
        padding: 0 12px 0 8px;
        border: none;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        font: inherit;
        font-size: 13px;
        text-align: left;
        color: var(--luz-texto);
        cursor: pointer;
    }
    .cab :global(.item:hover),
    .popBib :global(.item:hover) {
        background: var(--luz-hover);
    }
    .cab :global(.pop.direita) {
        left: auto;
        right: 0;
    }
    .cab :global(.ico:disabled) {
        opacity: 0.4;
        cursor: default;
    }
    .corpo {
        flex: 1;
        min-height: 0;
        display: flex;
    }
    .arv {
        flex-shrink: 0;
        min-height: 0;
    }
    .conteudo {
        flex: 1;
        min-width: 0;
        overflow: auto;
        padding: 0 8px 8px;
        display: flex;
        flex-direction: column;
        position: relative;
    }
    .conteudo :global(.main) {
        background: transparent;
    }
</style>
