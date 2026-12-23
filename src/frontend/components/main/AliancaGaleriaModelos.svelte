<script lang="ts">
    // Leva 44: a galeria unica de modelos. Quem manda e o store `galeria` (aliancaGaleria.ts); AliancaTela monta esta janela enquanto ele existe.
    //  - Letra: cola o modelo na musica aberta (Ctrl+Z desfaz; o telao so muda quando o slide for mandado) ou, pedida com `saidaId`
    //    (Configuracoes), escolhe o que aquela tela usa no lugar do modelo da musica;
    //  - Biblia: o modelo de cada tela, com 1, 2, 3 ou 4 versoes. Com versiculo no ar naquela tela, pergunta antes;
    //  - Listas: o modelo da Apresentacao da Lista aberta.
    // Nada aqui escreve em `outputs` nem em `styles`: quem escreve e aliancaVisualAplicador. Conta: aliancaGaleriaLogica; acoes: aliancaGaleriaAcoes.
    import { onDestroy, tick } from "svelte"
    import { get } from "svelte/store"
    import { activePopup, outputs, refreshEditSlide, scriptureSettings, shows, showsCache, special, styles, templateCategories, templates } from "../../stores"
    import { colarModeloNoShow } from "../../utils/aliancaAplicarModelo"
    import { avisar } from "../../utils/aliancaAvisos"
    import { categoriaDosModelos } from "../../utils/aliancaEditarEstado"
    import { fecharGaleria, galeria, type TipoDeModelo } from "../../utils/aliancaGaleria"
    import { apagarCategoriaDeModelo, apagarModelo, criarCategoriaDeModelo, duplicarModelo, editarModelo, moverModelo, novoModelo, renomearCategoriaDeModelo, usosAgora } from "../../utils/aliancaGaleriaAcoes"
    import { categoriasDaLetra, comAmostra, lugarDaGaleria, modelosDaAba, outrasComOMesmo, TODAS_AS_VERSOES, valendoNaTela, versiculoNoAr, type Versoes } from "../../utils/aliancaGaleriaLogica"
    import { SEM_CATEGORIA, TODOS } from "../../utils/aliancaModelosLogica"
    import { abrirModelosDeRetorno } from "../../utils/aliancaModelosRetorno"
    import { trocarModeloDaLista } from "../../utils/aliancaSirvoLista"
    import { saidaDoEditor } from "../../utils/aliancaSaidaDoEditorLogica"
    import { escFechou } from "../../utils/aliancaToque"
    import { mudarCasa, mudarLinha, mudarVersoesDaBiblia, visualPendente } from "../../utils/aliancaVisualAplicador"
    import { saidasNormais, SLIDE, visualAtivo } from "../../utils/aliancaVisualLogica"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { encodeFilePath, loadThumbnail, mediaSize } from "../helpers/media"
    import { getResolution } from "../helpers/output"
    import Textbox from "../slide/Textbox.svelte"
    import Zoomed from "../slide/Zoomed.svelte"

    const ABAS: { id: TipoDeModelo; nome: string }[] = [
        { id: "letra", nome: "Letra" },
        { id: "biblia", nome: "Bíblia" },
        { id: "listas", nome: "Listas" }
    ]

    let aba: TipoDeModelo = "letra"
    let tela = ""
    let versoes: Versoes = "1"
    let busca = ""
    let categoria = TODOS
    let pedido: any = null
    // um pedido novo (outro botao, com a galeria aberta) recomeca na aba e na tela dele
    $: if ($galeria && $galeria !== pedido) comecar()
    function comecar() {
        pedido = $galeria
        // com uma Lista aberta, o modelo dela e um modelo de Lista
        const lista = !pedido.saidaId && !!(get(showsCache) as any)[pedido.showId]?.settings?.aliancaLista
        aba = pedido.tipo === "letra" && lista ? "listas" : pedido.tipo
        versoes = "1"
        busca = ""
        categoria = TODOS
        pergunta = null
        const todas = saidasNormais(get(outputs))
        const preferida = pedido.saidaId || saidaDoEditor(get(outputs), get(special)?.aliancaSaidaPrincipal)
        tela = todas.some((t) => t.id === preferida) ? preferida : todas[0]?.id || ""
    }

    const perfil = getAccess("templates")
    const soLeitura = perfil.global === "read"

    // ----- a quem o clique se aplica
    $: visual = visualAtivo($special)
    $: telas = saidasNormais($outputs)
    /** veio de Configuracoes: a Letra tambem e por tela */
    $: porTela = aba === "biblia" || (aba === "letra" && !!$galeria?.saidaId)
    $: showId = $galeria?.showId || ""
    $: show = showId ? ($showsCache as any)[showId] : null
    $: ehLista = !!show?.settings?.aliancaLista
    $: naMusica = aba === "letra" && !porTela && !!showId && !ehLista
    $: naLista = aba === "listas" && ehLista
    $: aplica = porTela ? !!visual && !!tela : naMusica || naLista
    $: valendo = porTela ? valendoNaTela(visual, $templates as any, tela, aba, versoes) : naMusica ? show?.settings?.template || "" : naLista ? show?.settings?.aliancaLista?.modelo || "" : ""
    $: neutro = porTela ? (aba === "biblia" && versoes !== "1" ? "O mesmo de 1 versão" : aba === "biblia" ? "O modelo do versículo" : "O modelo de cada música") : naMusica ? "Sem modelo" : ""
    $: mudamJunto = aba === "biblia" && versoes !== "1" ? outrasComOMesmo(visual, telas, tela) : []
    $: espera = porTela && $visualPendente.saidas.has(tela)
    $: nomeDaTela = telas.find((t) => t.id === tela)?.nome || "tela"

    $: cats = aba === "letra" ? categoriasDaLetra($templates as any, $templateCategories as any, (k) => translateText(k)) : []
    $: if (aba === "letra" && !cats.some((c) => c.id === categoria)) categoria = TODOS
    $: lista = modelosDaAba($templates as any, $templateCategories as any, { tipo: aba, categoria: aba === "letra" ? categoria : TODOS, busca, valendo })

    // ----- aplicar
    let pergunta: { id: string; telas: string } | null = null
    async function escolher(id: string) {
        pergunta = null
        if (!aplica) return id && !soLeitura ? editarModelo(id) : undefined
        if (id === valendo) return
        if (naLista) {
            const erro = trocarModeloDaLista(showId, id)
            if (erro) avisar(erro, "aviso", "galeria")
            return
        }
        if (naMusica) {
            if (await colarModeloNoShow(showId, id || null, "galeria")) refreshEditSlide.set(true)
            return
        }
        // com 2, 3 ou 4 versoes a troca vale em toda tela que usa o mesmo modelo: o versiculo no ar em qualquer uma delas conta
        const noAr = aba === "biblia" ? [{ id: tela, nome: nomeDaTela }, ...mudamJunto].filter((t) => versiculoNoAr(($outputs as any)[t.id], $shows as any)) : []
        if (noAr.length) {
            pergunta = { id, telas: noAr.map((t) => t.nome).join(" e ") }
            return
        }
        porNaTela(id)
    }
    function porNaTela(id: string) {
        pergunta = null
        if (!visual || !tela) return
        if (aba === "letra") return mudarCasa(visual.id, tela, "musica", id || SLIDE)
        if (versoes === "1") return mudarCasa(visual.id, tela, "biblia", id || SLIDE)
        // 2, 3 e 4 versoes moram no modelo da Biblia desta tela; sem modelo na tela, na propria tela
        const base = valendoNaTela(visual, $templates as any, tela, "biblia")
        const n = versoes
        if (base) mudarVersoesDaBiblia(base, n, id)
        else mudarLinha(visual.id, tela, (l) => (l[`biblia${n}`] = id || SLIDE))
    }

    // ----- criar, menu do cartao, categorias
    function novo() {
        if (soLeitura) return
        const cat = categoria !== TODOS && categoria !== SEM_CATEGORIA ? categoria : null
        editarModelo(novoModelo(aba, { categoria: cat, base: valendo }))
    }
    let menu: { id: string; x: number; y: number } | null = null
    let menuNo: HTMLElement | undefined
    let apagando = ""
    let emUso: { id: string; usos: string[] } | null = null
    async function abrirMenu(e: MouseEvent, id: string) {
        if (soLeitura) return
        apagando = ""
        emUso = null
        menu = { id, x: e.clientX, y: e.clientY }
        await tick()
        if (!menu || !menuNo) return
        const r = menuNo.getBoundingClientRect()
        menu = { ...menu, x: Math.max(8, Math.min(menu.x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(menu.y, window.innerHeight - r.height - 8)) }
    }
    $: if (menu && !$templates[menu.id]) menu = null
    $: menuId = menu?.id || ""
    function doMenu(acao: (id: string) => void) {
        const id = menu?.id || ""
        menu = null
        if (id) acao(id)
    }
    function pedirApagar(id: string) {
        const usos = usosAgora(id)
        if (usos.length) emUso = { id, usos }
        else apagando = id
    }
    const padraoDaBiblia = (id: string) => scriptureSettings.update((a) => ({ ...a, template: id }))

    let criando = false
    let renomeando = ""
    let apagandoCat = ""
    let campoCat: HTMLInputElement | undefined
    async function editarCat(id: string) {
        apagandoCat = ""
        criando = !id
        renomeando = id
        await tick()
        campoCat?.focus()
        campoCat?.select()
    }
    function confirmarCat(e: Event) {
        const nome = (e.currentTarget as HTMLInputElement).value.trim()
        if (criando && nome) categoria = criarCategoriaDeModelo(nome)
        else if (renomeando && nome && nome !== ($templateCategories as any)[renomeando]?.name) renomearCategoriaDeModelo(renomeando, nome)
        criando = false
        renomeando = ""
    }
    function teclaCat(e: KeyboardEvent) {
        if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur()
    }
    function apagarCat(id: string) {
        apagandoCat = ""
        apagarCategoriaDeModelo(id)
        categoria = TODOS
        if (get(categoriaDosModelos) === id) categoriaDosModelos.set(TODOS)
    }

    // ----- miniatura na proporcao de verdade da tela
    $: telaDaMiniatura = porTela && tela ? tela : saidaDoEditor($outputs, $special?.aliancaSaidaPrincipal)
    $: res = getResolution(null, { $outputs, $styles }, false, telaDaMiniatura)
    $: larga = res.width / res.height > 2.2
    let fundos: { [caminho: string]: string } = {}
    $: for (const m of lista) pedirFundo(($templates as any)[m.id]?.settings?.backgroundPath || "")
    async function pedirFundo(caminho: string) {
        if (!caminho || caminho in fundos) return
        fundos[caminho] = ""
        const t = await loadThumbnail(caminho, mediaSize.slideSize)
        if (t) fundos = { ...fundos, [caminho]: encodeFilePath(t) }
    }

    // ----- a janela: lugar, fechar
    let caixa: HTMLElement
    let lugar = { left: 0, top: 0, width: 0, height: 0 }
    function posicionar() {
        const a = $galeria?.ancora
        lugar = lugarDaGaleria(a?.isConnected ? a.getBoundingClientRect() : null, { w: window.innerWidth, h: window.innerHeight }, { w: 760, h: 640 })
    }
    $: if ($galeria) posicionar()
    function fora(e: MouseEvent) {
        const alvo = e.target as Element | null
        if (menu && !menuNo?.contains(alvo)) menu = null
        if (!alvo || caixa?.contains(alvo) || $galeria?.ancora?.contains(alvo)) return
        if (get(activePopup) || alvo.closest?.(".popup")) return
        fecharGaleria()
    }
    // o Esc desfaz a ultima camada (menu, campo, pergunta) e so entao fecha; nunca chega ao telao
    function tecla(e: KeyboardEvent) {
        if (e.key !== "Escape" || get(activePopup)) return
        e.preventDefault()
        e.stopImmediatePropagation()
        if (menu) menu = null
        else if (criando || renomeando) {
            if (campoCat) campoCat.value = ""
            criando = false
            renomeando = ""
        } else if (pergunta || apagando || emUso || apagandoCat) {
            pergunta = null
            apagando = ""
            emUso = null
            apagandoCat = ""
        } else {
            // so ao fechar: um segundo Esc colado neste nao limpa o telao (e entre as camadas daqui ele tem de valer)
            escFechou()
            fecharGaleria()
        }
    }
    // o cursor sai do texto do slide: digitar com a galeria aberta nao pode escrever na letra por baixo
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    window.addEventListener("keydown", tecla, true)
    window.addEventListener("mousedown", fora, true)
    onDestroy(() => {
        window.removeEventListener("keydown", tecla, true)
        window.removeEventListener("mousedown", fora, true)
        // o cursor nao fica preso num campo que sumiu
        const foco = document.activeElement as HTMLElement | null
        if (foco && caixa?.contains(foco)) foco.blur()
    })
    function trocarAba(id: TipoDeModelo) {
        aba = id
        busca = ""
        versoes = "1"
        pergunta = null
        apagando = ""
        emUso = null
    }
    const cartao = (no: HTMLElement, on: boolean) => {
        if (on) no.scrollIntoView({ block: "nearest" })
    }
</script>

<svelte:window on:resize={posicionar} />

<div class="galeria luz-janela" role="dialog" aria-label="Modelos" bind:this={caixa} data-acao="galeria" data-aba={aba} style="left: {lugar.left}px; top: {lugar.top}px; width: {lugar.width}px; height: {lugar.height}px">
    <header>
        <h3>Modelos</h3>
        <div class="luz-seg" role="tablist" data-acao="galeria-abas">
            {#each ABAS as a (a.id)}
                <button type="button" role="tab" aria-selected={aba === a.id} class:on={aba === a.id} tabindex="-1" data-aba={a.id} on:mousedown|preventDefault on:click={() => trocarAba(a.id)}>{a.nome}</button>
            {/each}
        </div>
        <span class="folga"></span>
        <button type="button" class="texto" tabindex="-1" data-acao="galeria-retorno" on:mousedown|preventDefault on:click={() => (fecharGaleria(), abrirModelosDeRetorno())}>Modelos do retorno</button>
        {#if !soLeitura}<button type="button" class="luz-bt" tabindex="-1" data-acao="galeria-novo" on:mousedown|preventDefault on:click={novo}>Novo modelo</button>{/if}
        <button type="button" class="luz-ic" tabindex="-1" aria-label="Fechar" data-title="Fechar" data-acao="galeria-fechar" on:mousedown|preventDefault on:click={fecharGaleria}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
        </button>
    </header>

    {#if porTela}
        <div class="linha" data-acao="galeria-telas">
            <span>Tela</span>
            <div class="luz-seg telas">
                {#each telas as t (t.id)}
                    <button type="button" class:on={tela === t.id} tabindex="-1" data-tela={t.id} on:mousedown|preventDefault on:click={() => ((tela = t.id), (pergunta = null))}>{t.nome}</button>
                {/each}
            </div>
            {#if aba === "biblia"}
                <span class="folga"></span>
                <span>Versões</span>
                <div class="luz-seg" data-acao="galeria-versoes">
                    {#each TODAS_AS_VERSOES as n (n)}
                        <button type="button" class="num" class:on={versoes === n} tabindex="-1" data-versoes={n} on:mousedown|preventDefault on:click={() => ((versoes = n), (pergunta = null))}>{n}</button>
                    {/each}
                </div>
            {/if}
        </div>
    {:else if naMusica || naLista}
        <div class="linha" data-acao="galeria-musica"><span>{naLista ? "Modelo desta lista:" : "Modelo desta música:"} <b>{show?.name || $shows[showId]?.name || ""}</b></span></div>
    {:else if !soLeitura}
        <div class="linha">Clicar abre o modelo no Editar.</div>
    {/if}

    <div class="filtros">
        <input class="luz-entrada busca edit" type="text" placeholder="Buscar modelo" aria-label="Buscar modelo" bind:value={busca} data-acao="galeria-busca" />
        {#if aba === "letra"}
            <div class="cats" data-acao="galeria-categorias">
                {#each cats as c (c.id)}
                    {#if renomeando === c.id}
                        <input class="chip luz-entrada edit" bind:this={campoCat} value={c.nome} aria-label="Nome da categoria" on:blur={confirmarCat} on:keydown={teclaCat} />
                    {:else if apagandoCat === c.id}
                        <span class="chip pergunta" title={c.total ? "Os modelos dela ficam em Sem categoria" : ""}>
                            Apagar “{c.nome}”?
                            <button type="button" class="sim" tabindex="-1" data-acao="galeria-categoria-apagar-sim" on:click={() => apagarCat(c.id)}>Apagar</button>
                            <button type="button" tabindex="-1" on:click={() => (apagandoCat = "")}>Não</button>
                        </span>
                    {:else}
                        <button type="button" class="chip" class:on={categoria === c.id} tabindex="-1" data-categoria={c.id} title={c.fixa ? "" : "Duplo clique: mudar o nome"} on:mousedown|preventDefault on:click={() => (categoria = c.id)} on:dblclick={() => !c.fixa && !soLeitura && editarCat(c.id)}>
                            {c.nome}<small>{c.total}</small>
                            {#if !c.fixa && !soLeitura && categoria === c.id}
                                <span class="x" role="button" tabindex="-1" title="Apagar esta categoria" data-acao="galeria-categoria-apagar" on:click|stopPropagation={() => (apagandoCat = c.id)} on:keydown={() => {}}>×</span>
                            {/if}
                        </button>
                    {/if}
                {/each}
                {#if criando}
                    <input class="chip luz-entrada edit" bind:this={campoCat} placeholder="Nome da categoria" aria-label="Nome da categoria" on:blur={confirmarCat} on:keydown={teclaCat} />
                {:else if !soLeitura}
                    <button type="button" class="chip mais" tabindex="-1" data-acao="galeria-categoria-nova" aria-label="Nova categoria" title="Nova categoria" on:mousedown|preventDefault on:click={() => editarCat("")}>+</button>
                {/if}
            </div>
        {/if}
    </div>

    <div class="grade luz-poco" class:larga data-acao="galeria-grade">
        {#if aplica && neutro && !busca.trim() && (aba !== "letra" || categoria === TODOS)}
            <div class="celula">
                <button type="button" class="cartao" class:on={!valendo} tabindex="-1" data-modelo="" on:mousedown|preventDefault on:click={() => escolher("")}>
                    <span class="mini semTroca" style="aspect-ratio: {res.width} / {res.height}">{porTela ? "Sem troca" : ""}</span>
                    <span class="nome">{neutro}</span>
                </button>
            </div>
        {/if}
        {#each lista as m (m.id)}
            {@const t = $templates[m.id]}
            <div class="celula">
                <button type="button" class="cartao" class:on={aplica && valendo === m.id} title={m.nome} tabindex="-1" data-modelo={m.id} use:cartao={aplica && valendo === m.id} on:mousedown|preventDefault on:click={() => escolher(m.id)} on:contextmenu|preventDefault|stopPropagation={(e) => abrirMenu(e, m.id)}>
                    <span class="mini" style="aspect-ratio: {res.width} / {res.height}">
                        {#if fundos[t.settings?.backgroundPath || ""]}<img class="foto" src={fundos[t.settings?.backgroundPath || ""]} alt="" draggable="false" />{/if}
                        {#key telaDaMiniatura}
                            <Zoomed id={telaDaMiniatura} background={t.settings?.backgroundColor || "transparent"}>
                                {#each comAmostra(t.items || []) as item}
                                    <Textbox {item} ref={{ type: "template", id: m.id }} dynamicValues={false} isTemplatePreview backdropFilter={t["backdrop-filter"] || ""} />
                                {/each}
                            </Zoomed>
                        {/key}
                    </span>
                    <span class="nome"
                        >{m.nome}{#if aba === "biblia" && versoes === "1" && $scriptureSettings.template === m.id}<small> · padrão</small>{/if}</span
                    >
                </button>
                {#if apagando === m.id}
                    <div class="aviso perigo" data-acao="modelo-apagar-confirma">
                        <span>Apagar “{m.nome}”?</span>
                        <div>
                            <button type="button" class="luz-bt" tabindex="-1" data-acao="modelo-apagar-sim" on:click={() => ((apagando = ""), apagarModelo(m.id))}>Apagar</button>
                            <button type="button" class="texto" tabindex="-1" on:click={() => (apagando = "")}>Não</button>
                        </div>
                    </div>
                {:else if emUso?.id === m.id}
                    <div class="aviso" data-acao="modelo-em-uso">
                        <span>Em uso: {emUso.usos.join(", ")}. Troque lá antes de apagar.</span>
                        <div><button type="button" class="texto" tabindex="-1" on:click={() => (emUso = null)}>Ok</button></div>
                    </div>
                {:else if !soLeitura}
                    <div class="botoes">
                        <button type="button" class="luz-bt" tabindex="-1" data-acao="modelo-editar" on:mousedown|preventDefault on:click={() => editarModelo(m.id)}>Editar</button>
                        <button type="button" class="luz-bt pontos" tabindex="-1" aria-label="Mais" data-acao="modelo-mais" on:mousedown|preventDefault on:click={(e) => abrirMenu(e, m.id)}>
                            <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="12.5" cy="8" r="1.3" /></svg>
                        </button>
                    </div>
                {/if}
            </div>
        {:else}
            <p class="nada">{busca.trim() ? "Nenhum modelo com esse nome" : "Nenhum modelo aqui"}</p>
        {/each}
    </div>

    {#if pergunta}
        <footer class="perguntaDoAr" role="alertdialog" data-acao="galeria-confirmar">
            <span>Há um versículo no ar em <b>{pergunta.telas}</b>. O modelo novo entra no próximo versículo.</span>
            <button type="button" class="luz-bt" tabindex="-1" data-acao="galeria-confirmar-nao" on:mousedown|preventDefault on:click={() => (pergunta = null)}>Deixar como está</button>
            <button type="button" class="luz-bt forte" tabindex="-1" data-acao="galeria-confirmar-sim" on:mousedown|preventDefault on:click={() => pergunta && porNaTela(pergunta.id)}>Trocar</button>
        </footer>
    {:else if porTela && !visual}
        <footer>Nenhum conjunto de modelos valendo. Escolha um em Configurações.</footer>
    {:else if espera}
        <footer data-acao="galeria-espera">Entra em {nomeDaTela} quando o slide mudar.</footer>
    {:else if mudamJunto.length}
        <footer data-acao="galeria-junto">Vale também em {mudamJunto.map((t) => t.nome).join(" e ")}, que {mudamJunto.length > 1 ? "usam" : "usa"} o mesmo modelo.</footer>
    {/if}

    {#if menu}
        <div class="menu luz-janela" role="menu" bind:this={menuNo} data-acao="modelo-menu" style="left: {menu.x}px; top: {menu.y}px">
            <button type="button" role="menuitem" tabindex="-1" on:click={() => doMenu(editarModelo)}>Editar</button>
            <button type="button" role="menuitem" tabindex="-1" data-acao="modelo-menu-duplicar" on:click={() => doMenu((id) => duplicarModelo(id))}>Duplicar</button>
            {#if aba === "biblia"}
                <button type="button" role="menuitem" tabindex="-1" data-acao="modelo-menu-padrao" on:click={() => doMenu(padraoDaBiblia)}>Usar em versículos novos</button>
            {/if}
            {#if aba === "letra" && cats.length > 1}
                <span class="sec">Categoria</span>
                {#each cats.filter((c) => c.id !== TODOS && c.id !== SEM_CATEGORIA) as c (c.id)}
                    {@const nela = $templates[menuId]?.category === c.id}
                    <button type="button" role="menuitemradio" aria-checked={nela} class:nela tabindex="-1" data-para={c.id} on:click={() => doMenu((id) => moverModelo(id, nela ? null : c.id))}>{c.nome}</button>
                {/each}
            {/if}
            <hr />
            <button type="button" role="menuitem" class="apagar" tabindex="-1" data-acao="modelo-menu-apagar" on:click={() => doMenu(pedirApagar)}>Apagar…</button>
        </div>
    {/if}
</div>

<style>
    .galeria {
        position: fixed;
        /* abaixo das janelas do app (5000): o aviso de musica travada abre por cima */
        z-index: 4000;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        font-size: 13px;
    }
    header,
    .linha,
    .filtros,
    footer {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 12px;
    }
    h3 {
        margin: 0;
        color: var(--luz-texto);
        font-size: 15px;
        font-weight: 650;
    }
    .folga {
        flex: 1;
    }
    .texto {
        padding: 0 4px;
        border: 0;
        background: none;
        color: var(--luz-medio);
        font: inherit;
        white-space: nowrap;
        cursor: pointer;
    }
    .texto:hover {
        color: var(--luz-texto);
    }
    .linha {
        color: var(--luz-medio);
    }
    .linha b {
        color: var(--luz-texto);
    }
    .telas {
        min-width: 0;
        overflow-x: auto;
    }
    .filtros {
        align-items: flex-start;
    }
    .busca {
        width: 200px;
        flex-shrink: 0;
    }
    .cats {
        flex: 1;
        min-width: 0;
        max-height: 68px;
        overflow-y: auto;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }
    .chip {
        height: 32px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 0 10px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-medio);
        font: inherit;
        white-space: nowrap;
        cursor: pointer;
    }
    input.chip {
        width: 150px;
        cursor: text;
    }
    .chip small {
        color: var(--luz-mudo);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
    }
    .chip:hover,
    .chip.on {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    .chip.on {
        font-weight: 600;
    }
    .chip.mais {
        font-size: 16px;
    }
    .chip .x {
        padding: 0 3px;
        color: var(--luz-mudo);
    }
    .chip .x:hover {
        color: var(--luz-texto);
    }
    .chip.pergunta {
        cursor: default;
        background: var(--luz-vermelho-lavagem);
        color: var(--luz-texto);
    }
    .chip.pergunta button {
        padding: 0 4px;
        border: 0;
        background: none;
        color: var(--luz-texto);
        font: inherit;
        cursor: pointer;
    }
    .chip.pergunta .sim {
        font-weight: 700;
    }
    .grade {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        align-content: start;
        gap: 16px 12px;
    }
    /* painel de LED (2.8:1): a miniatura e baixa, cabe maior */
    .grade.larga {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .celula {
        position: relative;
        min-width: 0;
    }
    .cartao {
        width: 100%;
        display: block;
        padding: 0;
        border: 0;
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .mini {
        position: relative;
        display: block;
        overflow: hidden;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-fundo);
        box-shadow: var(--luz-imagem-sombra);
        pointer-events: none;
    }
    .foto {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .semTroca {
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--luz-mudo);
    }
    .cartao:hover .mini {
        box-shadow: 0 0 0 2px var(--luz-mudo);
    }
    .cartao.on .mini {
        box-shadow: 0 0 0 3px var(--luz-texto);
    }
    .nome {
        display: block;
        padding-top: 6px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
    }
    .nome small {
        color: var(--luz-mudo);
        font-weight: 400;
    }
    .botoes {
        position: absolute;
        right: 6px;
        top: 6px;
        display: flex;
        gap: 4px;
        opacity: 0;
        transition: opacity 120ms;
    }
    .celula:hover .botoes {
        opacity: 1;
    }
    .botoes .luz-bt {
        height: 26px;
        padding: 0 10px;
        font-size: 11px;
    }
    .botoes .pontos {
        padding: 0 6px;
    }
    .aviso {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 8px;
        padding: 8px 12px;
        overflow: auto;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-pop-opaco);
        font-size: 12px;
    }
    .aviso div {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .nada {
        grid-column: 1 / -1;
        margin: 24px 0;
        color: var(--luz-mudo);
        text-align: center;
    }
    footer {
        color: var(--luz-medio);
    }
    .perguntaDoAr {
        padding: 8px 8px 8px 12px;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-ambar-lavagem);
        color: var(--luz-texto);
    }
    .perguntaDoAr span {
        flex: 1;
    }
    .menu {
        position: fixed;
        z-index: 1;
        min-width: 190px;
        max-height: 60vh;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
    }
    .menu button {
        flex-shrink: 0;
        height: 32px;
        padding: 0 12px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .menu button:hover {
        background: var(--luz-hover);
    }
    .menu .nela {
        font-weight: 700;
    }
    .menu .nela::after {
        content: " ✓";
    }
    .menu .apagar {
        color: var(--luz-vermelho);
    }
    .sec {
        padding: 8px 12px 4px;
        color: var(--luz-mudo);
        font-size: 11px;
    }
    hr {
        width: 100%;
        margin: 4px 0;
        border: 0;
        border-top: 1px solid var(--luz-linha);
    }
    header svg,
    .pontos svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
    }
    .pontos svg {
        width: 14px;
        fill: currentColor;
        stroke: none;
    }
</style>
