<script lang="ts">
    // Leva 44: a aba FICHA do Editar (musica ou apresentacao): nome, categoria, informacoes (so as preenchidas), modelo, nota, sobre e o roteiro. Em
    // rascunho do Sirvo, a faixa com "Revisada": a musica sai de Novas do Sirvo para a categoria de musica (a montagem do Sirvo troca o aviso do roteiro
    // pela musica). Tudo pelo historico (Ctrl+Z desfaz): SHOWS para nome e categoria, UPDATE show_key/meta para as informacoes. O modelo da musica inteira
    // se escolhe na galeria (aliancaGaleria.ts). Numero, CCLI e duracao tambem vao para o quickAccess, como no FreeShow. Nada aqui escreve em `outputs`.
    import { activeProject, categories, customMetadata, outputs, projects, shows, showsCache, special, templates } from "../../stores"
    import { camposDaFicha, dataPorExtenso, sugestaoDaInfo, type CampoDaFicha } from "../../utils/aliancaEditarFichaLogica"
    import { porNoRoteiroEscolhendo } from "../../utils/aliancaEscolherBloco"
    import { abrirGaleria } from "../../utils/aliancaGaleria"
    import { telaPrincipal } from "../../utils/aliancaSaidaDoEditorLogica"
    import { destinoDaRevisao, ehRascunhoDoSirvo, opcoesDeCategoria, trocarAvisoPelaMusica } from "../../utils/aliancaFichaLogica"
    import { categoriaDeMusicaNova } from "../../utils/aliancaVarias"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { history, historyAwait } from "../helpers/history"
    import { getOutputResolution } from "../helpers/output"
    import { checkName, getLayoutRef } from "../helpers/show"
    import AliancaEscolha from "../settings/AliancaEscolha.svelte"
    import Media from "../show/tools/Media.svelte"
    import SlideGroups from "../show/tools/SlideGroups.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import AliancaNotas from "./AliancaNotas.svelte"

    export let showId: string
    export let travado = false

    $: info = $shows[showId]
    $: categoria = info?.category || ""
    $: rascunho = ehRascunhoDoSirvo(categoria)
    $: cats = opcoesDeCategoria($categories as any, categoria, (k) => translateText(k))
    $: nomeDaCat = (id: string | null) => cats.find((c) => c.id === id)?.nome || ""
    $: destino = destinoDaRevisao(categoriaDeMusicaNova(), $categories as any)
    $: show = $showsCache[showId]
    $: modeloAtual = ((show?.settings as any)?.template as string) || ""
    $: nomeDoModelo = modeloAtual ? $templates[modeloAtual]?.name || "Modelo apagado" : "Sem modelo"

    // ----- nome: o mesmo SHOWS do ShowButton da biblioteca. Enter confirma, Esc volta ao de antes -----
    let campoNome: HTMLInputElement
    function renomear() {
        if (travado || !info) return
        const novo = (campoNome?.value || "").trim()
        if (!novo || novo === info.name) {
            if (campoNome) campoNome.value = info.name || ""
            return
        }
        historyAwait([showId], { id: "SHOWS", newData: { data: [{ id: showId, show: { name: checkName(novo, showId) } }], replace: true }, location: { page: "drawer" } })
    }
    function teclaNome(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Enter") campoNome.blur()
        else if (e.key === "Escape") {
            campoNome.value = info?.name || ""
            campoNome.blur()
        }
    }

    // ----- categoria -----
    function mudarCategoria(nova: string, aviso = "") {
        if (travado || !info || nova === categoria) return
        historyAwait([showId], { id: "SHOWS", newData: { data: [{ id: showId, show: { category: nova || null } }], replace: true }, location: { page: "drawer" } })
        if (aviso) newToast(aviso)
    }
    function revisada() {
        if (!destino) return newToast("Crie uma categoria de música antes (em Biblioteca, ＋ categoria)")
        mudarCategoria(destino, `Revisada: "${info?.name || "música"}" foi para ${nomeDaCat(destino) || "a biblioteca"}`)
        // o aviso do roteiro aberto vira a musica ja (a montagem do Sirvo so roda conectada; quando rodar, encontra o mesmo item)
        const pid = $activeProject
        const nova = pid ? trocarAvisoPelaMusica(($projects[pid]?.shows || []) as any[], showId) : null
        if (pid && nova) history({ id: "UPDATE", newData: { key: "shows", data: nova }, oldData: { id: pid }, location: { page: "show", id: "project_key" } })
    }

    // ----- informacoes -----
    let abertos: string[] = []
    let fichaDe = ""
    $: if (showId !== fichaDe) {
        fichaDe = showId
        abertos = []
    }
    $: campos = camposDaFicha({ meta: show?.meta as any, extras: $customMetadata.custom, desligados: $customMetadata.disabled, abertos })
    let recemAberto = ""
    let botaoInfo: HTMLElement
    let infoAberta = false
    function adicionarInfo(c: CampoDaFicha) {
        infoAberta = false
        recemAberto = c.chave
        abertos = [...abertos, c.chave]
        const sugestao = sugestaoDaInfo(c.chave, info?.name || "")
        if (sugestao) gravarInfo(c.chave, sugestao)
    }
    function gravarInfo(chave: string, valor: string) {
        const atual = $showsCache[showId]
        if (travado || !atual || String((atual.meta as any)?.[chave] ?? "") === valor) return
        history({ id: "UPDATE", newData: { data: { ...(atual.meta || {}), [chave]: valor }, key: "meta" }, oldData: { id: showId }, location: { page: "show", id: "show_key", override: `show#${showId}_meta_${chave}` } })
    }
    // numero e CCLI tambem moram no acesso rapido (a busca da biblioteca le de la): seguem o que mudar na ficha, tambem no Ctrl+Z
    let copiado: { id: string; number: string; CCLI: string } | null = null
    $: if (show) seguirMeta(showId, String((show.meta as any)?.number ?? ""), String((show.meta as any)?.CCLI ?? ""))
    function seguirMeta(id: string, number: string, CCLI: string) {
        const antes = copiado
        copiado = { id, number, CCLI }
        if (!antes || antes.id !== id) return
        if (antes.number !== number) acessoRapido((q) => ({ ...q, number }))
        if (antes.CCLI !== CCLI) acessoRapido((q) => ({ ...q, metadata: { ...(q.metadata || {}), CCLI } }))
    }
    function gravarDuracao(duration: number) {
        const q = ($showsCache[showId] as any)?.quickAccess || {}
        if (travado || (q.duration || 0) === duration) return
        history({ id: "UPDATE", newData: { data: { ...q, duration }, key: "quickAccess" }, oldData: { id: showId }, location: { page: "show", id: "show_key", override: `show#${showId}_duracao` } })
    }
    function acessoRapido(mexer: (q: any) => any) {
        const novo = mexer(($showsCache[showId] as any)?.quickAccess || {})
        showsCache.update((a: any) => {
            if (a[showId]) a[showId].quickAccess = novo
            return a
        })
        shows.update((a: any) => {
            if (a[showId]) a[showId].quickAccess = novo
            return a
        })
    }
    function teclaInfo(e: KeyboardEvent, valor: string) {
        e.stopPropagation()
        const campo = e.currentTarget as HTMLInputElement
        if (e.key === "Enter") campo.blur()
        else if (e.key === "Escape") {
            campo.value = valor
            campo.blur()
        }
    }
    const focarSe = (no: HTMLInputElement, sim: boolean) => {
        if (sim) setTimeout(() => (no.focus(), no.select()))
    }
    // a duracao que o roteiro soma (so no acesso rapido, como no FreeShow)
    $: duracao = (show as any)?.quickAccess?.duration
    const lerDuracao = (t: string) => Math.max(0, Math.round(Number(t.replace(",", ".")) || 0))

    // ----- sobre -----
    $: totalSlides = show ? getLayoutRef(showId, show).length : 0
    $: principal = telaPrincipal($outputs as any, ($special as any).aliancaSaidaPrincipal)
    $: medida = principal ? getOutputResolution(principal, $outputs) : null
    $: tamanho = medida ? `${medida.width} × ${medida.height}, do ${$outputs[principal]?.name || "telão"}` : ""
    $: usada = dataPorExtenso((show?.timestamps as any)?.used)

    // ----- roteiro -----
    $: noRoteiro = !!$activeProject && ($projects[$activeProject]?.shows || []).some((i) => i.id === showId && (i.type || "show") === "show")
    const porNoRoteiro = () => void porNoRoteiroEscolhendo([{ id: showId, type: "show", name: info?.name || "" }] as any, info?.name || "")

    // midia, audio e acoes dos slides: so quando ha alguma
    $: temMidia = !!show && getLayoutRef(showId, show).some((s: any) => s.data?.background || s.data?.audio?.length || s.data?.mics?.length || s.data?.actions?.slideActions?.length)
    let botaoModelo: HTMLElement
    let partesAbertas = false
    let midiaAberta = false
</script>

{#if info && show}
    <div class="ficha" data-acao="ficha-musica">
        {#if rascunho}
            <div class="rascunho" data-title="A letra veio do Sirvo. Confira os slides e marque como revisada: ela sai de Novas do Sirvo e entra no roteiro.">
                <span class="txt">Rascunho do Sirvo</span>
                <button type="button" class="luz-bt forte" disabled={travado} data-acao="ficha-revisada" data-title={destino ? `Passa para ${nomeDaCat(destino)}` : "Sem categoria de música"} on:click={revisada}>Revisada</button>
            </div>
        {/if}

        {#key showId + (info.name || "")}
            <input bind:this={campoNome} class="nome luz-entrada edit" value={info.name || ""} disabled={travado} spellcheck="false" aria-label="Nome" data-acao="editar-titulo" on:change={renomear} on:keydown={teclaNome} />
        {/key}
        <div data-acao="ficha-categoria" class:morto={travado}>
            <AliancaEscolha rotulo="Categoria" valor={categoria} opcoes={cats} neutra={{ id: "", nome: "Sem categoria" }} on:escolher={(e) => mudarCategoria(e.detail)} />
        </div>

        <div class="info" data-acao="ficha-info">
            {#each campos.preenchidos as c (showId + c.chave)}
                <label class:curta={c.curta}>
                    <span>{c.rotulo}</span>
                    <input class="luz-entrada edit" value={c.valor} disabled={travado} spellcheck="false" data-info={c.chave} use:focarSe={recemAberto === c.chave} on:change={(e) => gravarInfo(c.chave, e.currentTarget.value.trim())} on:keydown={(e) => teclaInfo(e, c.valor)} />
                </label>
            {/each}
            {#if duracao || abertos.includes("duration")}
                <label class="curta">
                    <span>Duração (s)</span>
                    <input class="luz-entrada edit" inputmode="numeric" value={duracao || ""} disabled={travado} data-info="duration" use:focarSe={recemAberto === "duration"} on:change={(e) => gravarDuracao(lerDuracao(e.currentTarget.value))} on:keydown={(e) => teclaInfo(e, String(duracao || ""))} />
                </label>
            {/if}
        </div>
        <button bind:this={botaoInfo} type="button" class="luz-bt" tabindex="-1" disabled={travado} aria-haspopup="dialog" aria-expanded={infoAberta} data-acao="ficha-info-adicionar" on:click={() => (infoAberta = !infoAberta)}>Adicionar informação</button>
        <AliancaJanelinha ancora={botaoInfo} bind:aberto={infoAberta} alinhar="esquerda" larguraMin={240} alturaLimite={420} papel="menu" acao="ficha-info-lista">
            <div class="lista">
                {#each campos.livres as c (c.chave)}
                    <button type="button" class="op" tabindex="-1" data-info-nova={c.chave} on:click={() => adicionarInfo(c)}>{c.rotulo}</button>
                {/each}
                {#if !duracao && !abertos.includes("duration")}<button type="button" class="op" tabindex="-1" data-info-nova="duration" on:click={() => adicionarInfo({ chave: "duration", rotulo: "Duração", valor: "", curta: true })}>Duração</button>{/if}
            </div>
        </AliancaJanelinha>

        <div class="titulo">Modelo</div>
        <button bind:this={botaoModelo} type="button" class="modelo" tabindex="-1" disabled={travado} data-acao="ficha-modelo" title="Trocar o modelo de todos os slides" on:click={() => abrirGaleria({ tipo: "letra", showId, ancora: botaoModelo })}>
            <span>{nomeDoModelo}</span><small>Trocar</small>
        </button>

        <AliancaNotas qual="show" />

        <button type="button" class="dobra" tabindex="-1" aria-expanded={partesAbertas} data-acao="ficha-partes" on:click={() => (partesAbertas = !partesAbertas)}><span>Partes</span><i class:aberta={partesAbertas}>▾</i></button>
        {#if partesAbertas}<div class="dentro partes"><SlideGroups /></div>{/if}
        {#if temMidia}
            <button type="button" class="dobra" tabindex="-1" aria-expanded={midiaAberta} data-acao="ficha-midia" on:click={() => (midiaAberta = !midiaAberta)}><span>Mídia e ações dos slides</span><i class:aberta={midiaAberta}>▾</i></button>
            {#if midiaAberta}<div class="dentro"><Media /></div>{/if}
        {/if}

        <div class="titulo">Sobre</div>
        <dl data-acao="ficha-sobre">
            <dt>Slides</dt>
            <dd>{totalSlides}</dd>
            {#if tamanho}
                <dt>Tamanho</dt>
                <dd data-acao="ficha-tamanho">{tamanho}</dd>
            {/if}
            {#if usada}
                <dt>Usada</dt>
                <dd>{usada}</dd>
            {/if}
        </dl>
        {#if !noRoteiro}
            <div class="fora" data-acao="ficha-fora">
                <span>Fora do roteiro</span>
                <button type="button" class="luz-bt" tabindex="-1" data-acao="ficha-por-no-roteiro" on:click={porNoRoteiro}>Pôr no roteiro</button>
            </div>
        {/if}
    </div>
{/if}

<style>
    .ficha {
        padding: 0 12px 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .ficha > .luz-bt {
        align-self: flex-start;
        margin-top: -4px;
    }
    .rascunho {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 8px 8px 12px;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-laranja-lavagem);
        box-shadow: inset 0 0 0 1px var(--luz-laranja-borda);
        font-size: 13px;
    }
    .txt {
        flex: 1;
    }
    .nome {
        width: 100%;
        height: 40px;
        font-size: 17px;
        font-weight: 600;
    }
    .morto {
        opacity: 0.5;
        pointer-events: none;
    }
    .info {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
    }
    .info:empty {
        display: none;
    }
    .info label {
        grid-column: span 2;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .info label.curta {
        grid-column: span 1;
    }
    .info span {
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .info input {
        width: 100%;
    }
    .titulo {
        margin-top: 4px;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-medio);
    }
    .modelo {
        height: 40px;
        margin-top: -4px;
        padding: 0 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-bt);
        box-shadow: var(--luz-bt-sombra);
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    .modelo:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .modelo span {
        flex: 1;
        text-align: left;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .modelo small {
        font-size: 12px;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .dobra {
        height: 32px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border: 0;
        background: transparent;
        color: var(--luz-medio);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    .dobra i {
        font-style: normal;
        color: var(--luz-mudo);
        transform: rotate(-90deg);
        transition: transform 120ms;
    }
    .dobra i.aberta {
        transform: none;
    }
    .dentro {
        margin-top: -8px;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-poco);
        box-shadow: var(--luz-poco-sombra);
        overflow: auto;
    }
    .dentro.partes {
        height: 280px;
        display: flex;
        flex-direction: column;
    }
    dl {
        margin: -4px 0 0;
        display: grid;
        grid-template-columns: 80px 1fr;
        gap: 8px;
        font-size: 13px;
    }
    dt {
        color: var(--luz-mudo);
    }
    dd {
        margin: 0;
        min-width: 0;
        white-space: normal;
    }
    .fora {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 13px;
        color: var(--luz-mudo);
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
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .op:hover {
        background: var(--luz-hover);
    }
</style>
