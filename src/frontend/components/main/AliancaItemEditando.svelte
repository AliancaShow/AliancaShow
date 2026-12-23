<script lang="ts">
    import { tick } from "svelte"
    // Leva 44: a coluna da esquerda de Editar. Em cima, o nome do item (abre a janelinha: busca na biblioteca, "No roteiro", "Aberto da biblioteca", ate 5 em
    // memoria, e "Modelos") e o "+" (slide vazio, parte nova, fotos em sequencia); embaixo, as miniaturas com os selos EDITADO / NO AR (`edit/Slides.svelte`,
    // que guarda a selecao, o arrastar e o carregar aos poucos). No modo Modelos, a lista de modelos no lugar. Nada aqui escreve em `outputs`.
    import { activeEdit, activePopup, activeProject, activeShow, categories, effects, overlays, popupData, projects, refreshEditSlide, shows, showsCache, templateCategories, templates, textCache } from "../../stores"
    import { avulsosEditando, modoDoEditar, ultimoModelo, type Avulso } from "../../utils/aliancaEditarEstado"
    import { SIMBOLO_DO_TIPO, editDoItemDoRoteiro, empurrarAvulso, estaNoRoteiro, itemEmEdicao, tipoDeEdicaoDesconhecido, opcoesDoSeletor, tirarAvulso, type OpcaoDoSeletor, type TipoEditavel } from "../../utils/aliancaEditarLogica"
    import { prepararEdicaoDoShow } from "../../utils/aliancaEditarAcoes"
    import { gaveta } from "../../utils/aliancaGaleria"
    import { buscarShows } from "../../utils/aliancaSpotlight"
    import { rascunhosLetra, ultimaDivisao } from "../../utils/aliancaVarias"
    import { falhaAlta } from "../../utils/aliancaFalha"
    import { abrirItemDoRoteiro } from "../../utils/aliancaRoteiroClique"
    import { showEstaSemLetra } from "../../utils/aliancaSemLetraLogica"
    import { getAccess } from "../../utils/profile"
    import { clone } from "../helpers/array"
    import { history } from "../helpers/history"
    import { getFileName, removeExtension } from "../helpers/media"
    import { getLayoutRef } from "../helpers/show"
    import { loadShows } from "../helpers/setShow"
    import Slides from "../edit/Slides.svelte"
    import AliancaModelosLista from "./AliancaModelosLista.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import { TODOS, modelosDaLista } from "../../utils/aliancaModelosLogica"

    // ----- o item que esta em edicao -----
    const nomeDe = (tipo: TipoEditavel, id: string): string => {
        if (tipo === "show") return $shows[id]?.name || ""
        if (tipo === "media" || tipo === "audio") return removeExtension(getFileName(id))
        if (tipo === "overlay") return $overlays[id]?.name || ""
        if (tipo === "template") return $templates[id]?.name || ""
        if (tipo === "effect") return $effects[id]?.name || ""
        return ($activeEdit as any)?.data?.name || ""
    }
    $: atual = itemEmEdicao({ edit: $activeEdit as any, show: $activeShow as any, nomeDe: (t, i) => (void $shows, void $overlays, void $templates, void $effects, nomeDe(t, i)) })
    $: showId = atual?.tipo === "show" ? atual.id : ""
    $: roteiro = ($activeProject ? $projects[$activeProject]?.shows || [] : []) as { id: string; type?: string; name?: string }[]
    // um activeEdit.type que o seletor nao conhece (pdf, ppt) nao e silenciado: acende a falha, e o seletor diz "Nenhum item aberto"
    $: if (tipoDeEdicaoDesconhecido(($activeEdit as any)?.type)) falhaAlta("editar-tipo-desconhecido", `activeEdit.type ${($activeEdit as any).type} nao se edita aqui`)
    $: foraRoteiro = !!atual && !estaNoRoteiro(roteiro, atual.tipo, atual.id)

    // o que se abre e nao e do roteiro entra na lista de avulsos (a mais recente na frente). Modelo nao: ele mora no modo MODELOS (desenho C, 24/nov)
    let ultimaChave = ""
    $: if (atual && atual.chave !== ultimaChave) {
        ultimaChave = atual.chave
        // abriu um modelo (pela biblioteca, pelo Visual...) = a coluna vira MODELOS; abriu outra coisa = volta para SLIDES
        modoDoEditar.set(atual.tipo === "template" ? "modelos" : "slides")
        if (atual.tipo === "template") ultimoModelo.set(atual.id)
        if (foraRoteiro && atual.tipo !== "template") {
            const item: Avulso = { ...atual, edit: atual.tipo === "show" ? undefined : clone($activeEdit) }
            avulsosEditando.update((l) => empurrarAvulso(l, item) as Avulso[])
        }
    }
    // show apagado sai da lista
    $: for (const a of $avulsosEditando) if (a.tipo === "show" && !$shows[a.id]) avulsosEditando.update((l) => tirarAvulso(l, a.chave) as Avulso[])

    // ----- slides -----
    $: temShow = !!showId && !!$showsCache[showId]

    const profile = getAccess("shows")
    $: show = showId ? $showsCache[showId] : undefined
    $: travado = !!(show?.locked || profile.global === "read" || profile[show?.category || ""] === "read")

    let botaoMais: HTMLElement
    let maisAberto = false
    function maisSlide(e: { shiftKey: boolean; ctrlKey?: boolean; metaKey?: boolean }) {
        maisAberto = false
        if (travado || !temShow) return
        let index = 1
        const slide = ($activeEdit as any)?.slide
        if (slide !== null && slide !== undefined && getLayoutRef(showId)[slide]) index = slide + 1
        // shift cria um slide-pai (parte nova); ctrl cria sem os itens do anterior (o que o botao de antes fazia)
        history({ id: "SLIDES", newData: { index, replace: { parent: e.shiftKey }, addItems: !(e.ctrlKey || e.metaKey) } })
    }
    function maisFotos() {
        maisAberto = false
        gaveta.set({ modo: "novos" })
    }

    // musica sem letra (veio da lista da banda): "Colar letra" no pe, com o "＋ Slide"
    $: semLetra = temShow && !travado && showEstaSemLetra(showId, $shows, $categories, $showsCache, $textCache)
    $: artista = (((show?.meta || {}) as any).artist as string) || ""
    function colarLetra() {
        popupData.set({ modo: "preencher", showId })
        activePopup.set("alianca_letra")
    }

    // ----- o nome abre a janelinha: buscar, trocar de item, modelos -----
    let aberto = false
    let botao: HTMLElement
    let destaque = 0
    let busca = ""

    // a conta (chaves unicas, avulso que ja esta no roteiro nao se repete) mora em `opcoesDoSeletor`; aqui so se pendura o `abrir`
    type Opcao = OpcaoDoSeletor & { abrir: () => void }
    function opcoes(): Opcao[] {
        const avulsos = $avulsosEditando.filter((a) => a.tipo !== "show" || !!$shows[a.id])
        const nomeDeOpcao = (tipo: TipoEditavel, id: string, salvo: string) => (tipo === "show" ? $shows[id]?.name || salvo : tipo === "media" || tipo === "audio" ? removeExtension(getFileName(id)) : salvo)
        return opcoesDoSeletor({ roteiro, avulsos, atualChave: atual?.chave ?? null, indiceAtivo: typeof ($activeShow as any)?.index === "number" ? ($activeShow as any).index : null, nomeDe: nomeDeOpcao }).map((o) => {
            const avulso = o.avulso ? avulsos.find((a) => `avulso:${a.chave}` === o.chave) : undefined
            return { ...o, abrir: () => (avulso ? abrirAvulso(avulso) : abrirDoRoteiro(roteiro[o.indice as number], o.indice as number)) }
        })
    }
    // com texto na busca, a biblioteca (musicas e apresentacoes; modelos nao); sem texto, o roteiro e o que se abriu ha pouco
    type Linha = { chave: string; secao: string; tipo: TipoEditavel; nome: string; detalhe?: string; marcado: boolean; abrir: () => void }
    $: consulta = busca.trim()
    $: lista = (aberto ? (void $shows, void $avulsosEditando, void roteiro, void atual, consulta ? achados(consulta) : opcoes()) : []) as Linha[]
    function achados(q: string): Linha[] {
        const daBiblioteca = buscarShows(q).map((a) => ({ chave: "busca:" + a.id, secao: "Na biblioteca", tipo: "show" as TipoEditavel, nome: a.titulo, detalhe: a.detalhe, marcado: atual?.tipo === "show" && atual.id === a.id, abrir: () => prepararEdicaoDoShow(a.id) }))
        // com uma letra so a busca da biblioteca ainda nao responde: vale o que ja esta na lista
        const daLista = opcoes().filter((o) => q.length < 2 && o.nome.toLowerCase().includes(q.toLowerCase()))
        return [...daLista, ...daBiblioteca]
    }
    // "Criar": a janela de letra nova de sempre, ja com o nome escrito
    function criar() {
        const nome = consulta
        fechar()
        rascunhosLetra.update((a) => ({ ...a, nova: { texto: a.nova?.texto || "", cantor: a.nova?.cantor || "", modo: a.nova?.modo || $ultimaDivisao.modo, n: a.nova?.n || $ultimaDivisao.n, manter: a.nova?.manter || [], nome } }))
        popupData.set({ modo: "nova" })
        activePopup.set("alianca_letra")
    }

    function abrirDoRoteiro(it: { id: string; type?: string }, index: number) {
        try {
            abrirItemDoRoteiro(it as any, index)
            // cada tipo escreve o SEU activeEdit (sem isto o audio ficava com o show anterior e a midia nao trocava com um modelo aberto por cima)
            const edicao = editDoItemDoRoteiro(it)
            if (edicao) activeEdit.set(edicao as any)
            else falhaAlta("editar-abrir-item", `o item ${it.id} (${it.type}) do roteiro nao se edita aqui`)
            refreshEditSlide.set(true)
        } catch (erro) {
            falhaAlta("editar-abrir-item", erro)
        }
    }
    async function abrirAvulso(a: Avulso) {
        try {
            if (a.tipo === "show") {
                await loadShows([a.id])
                activeShow.set({ id: a.id, type: "show" } as any)
                activeEdit.set({ type: "show", slide: 0, items: [], showId: a.id } as any)
            } else if (a.edit) activeEdit.set(clone(a.edit))
            refreshEditSlide.set(true)
        } catch (erro) {
            falhaAlta("editar-abrir-avulso", erro)
        }
    }

    function escolher(o: Linha) {
        fechar()
        if (!o.marcado) o.abrir()
    }
    function fechar() {
        aberto = false
    }
    function alternar() {
        busca = ""
        aberto = !aberto
        if (aberto)
            destaque = Math.max(
                0,
                opcoes().findIndex((o) => o.marcado)
            )
    }
    // a janelinha se muda para o body ao montar (o foco dado na hora se perderia)
    const focar = (no: HTMLElement) => void tick().then(() => no.focus())
    function tecla(e: KeyboardEvent) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault()
            e.stopPropagation()
            const n = lista.length
            if (n) destaque = (destaque + (e.key === "ArrowDown" ? 1 : -1) + n) % n
        } else if (e.key === "Enter") {
            e.preventDefault()
            e.stopPropagation()
            const o = lista[destaque]
            if (o) escolher(o)
            else if (consulta) criar()
        }
    }

    // ----- Slides | Modelos (desenho C) -----
    // o item que estava aberto antes de ir para MODELOS: voltar para SLIDES reabre ele
    let antesDosModelos: any = null
    $: if (atual && atual.tipo !== "template") antesDosModelos = clone($activeEdit)
    $: nomeAntes = antesDosModelos?.showId ? $shows[antesDosModelos.showId]?.name || "" : ""
    function irPara(modo: "slides" | "modelos") {
        fechar()
        if (modo === $modoDoEditar) return
        modoDoEditar.set(modo)
        if (modo === "modelos") {
            const id = $ultimoModelo && $templates[$ultimoModelo] ? $ultimoModelo : modelosDaLista($templates as any, $templateCategories as any, { categoria: TODOS })[0]?.id || ""
            if (id) activeEdit.set({ type: "template", id, items: [] } as any)
        } else if (($activeEdit as any)?.type === "template") {
            if (antesDosModelos) activeEdit.set(clone(antesDosModelos))
            else if ($activeShow?.id && ($activeShow.type || "show") === "show") activeEdit.set({ type: "show", slide: 0, items: [], showId: $activeShow.id } as any)
            else activeEdit.set({ items: [] } as any)
            refreshEditSlide.set(true)
        }
    }
</script>

{#if $modoDoEditar === "modelos"}
    <div class="cab">
        <button type="button" class="luz-bt" tabindex="-1" data-acao="editar-modo-slides" title={nomeAntes ? `Voltar para ${nomeAntes}` : "Voltar"} on:click={() => irPara("slides")}>‹ {nomeAntes || "Voltar"}</button>
        <span class="tit">Modelos</span>
    </div>
    <AliancaModelosLista />
{:else}
    <div class="cab">
        <button bind:this={botao} class="sel" class:aberto type="button" tabindex="-1" aria-haspopup="listbox" aria-expanded={aberto} title={atual?.nome || ""} data-acao="editando-seletor" on:click={alternar}>
            <span class="nome">{atual?.nome || "Abrir"}</span>
            {#if atual && foraRoteiro}<span class="etq">BIBLIOTECA</span>{/if}
            <span class="chev" class:aberto>▾</span>
        </button>
        <span class="folga"></span>
        {#if temShow}
            <button bind:this={botaoMais} type="button" class="luz-ic" class:on={maisAberto} tabindex="-1" disabled={travado} aria-haspopup="menu" aria-expanded={maisAberto} aria-label="Adicionar slides" data-title="Adicionar slides" data-acao="editando-mais" on:click={() => (maisAberto = !maisAberto)}>＋</button>
            <AliancaJanelinha ancora={botaoMais} bind:aberto={maisAberto} alinhar="direita" larguraMin={220} papel="menu" acao="editando-mais-menu">
                <div class="menu">
                    <button type="button" class="op" tabindex="-1" data-acao="editando-mais-slide" title="Shift: parte nova · Ctrl: sem as caixas do anterior" on:click={maisSlide}>Slide novo</button>
                    <button type="button" class="op" tabindex="-1" data-acao="editando-mais-parte" on:click={() => maisSlide({ shiftKey: true })}>Slide em parte nova</button>
                    <button type="button" class="op" tabindex="-1" data-acao="editando-mais-fotos" on:click={maisFotos}>Fotos em sequência</button>
                </div>
            </AliancaJanelinha>
        {/if}
        <AliancaJanelinha ancora={botao} bind:aberto alinhar="esquerda" larguraMin={320} alturaLimite={560} acao="editando-lista">
            <div class="pop">
                <input class="luz-entrada edit" type="text" placeholder="Abrir música…" spellcheck="false" bind:value={busca} use:focar on:input={() => (destaque = 0)} on:keydown={tecla} data-acao="editando-busca" />
                <div class="rolar" role="listbox">
                    {#each lista as o, i (o.chave)}
                        {#if i === 0 || lista[i - 1].secao !== o.secao}<div class="secao">{o.secao}</div>{/if}
                        <button type="button" role="option" tabindex="-1" aria-selected={o.marcado} class="op" class:marcado={o.marcado} class:destaque={destaque === i} on:mouseenter={() => (destaque = i)} on:click={() => escolher(o)}>
                            <span class="tp">{SIMBOLO_DO_TIPO[o.tipo]}</span>
                            <span class="on"
                                >{o.nome || "—"}{#if o.detalhe}<small>{o.detalhe}</small>{/if}</span
                            >
                            <span class="ck">{o.marcado ? "✓" : ""}</span>
                        </button>
                    {:else}
                        {#if !consulta}<div class="vazio">Nada no roteiro ainda</div>{/if}
                    {/each}
                    {#if consulta}<button type="button" class="op criar" tabindex="-1" data-acao="editando-criar" on:click={criar}>Criar “{consulta}”</button>{/if}
                </div>
                {#if !consulta}
                    <button type="button" class="op rodape" tabindex="-1" data-acao="editar-modo-modelos" on:click={() => irPara("modelos")}><span class="on">Modelos</span><span class="ck">›</span></button>
                {/if}
            </div>
        </AliancaJanelinha>
    </div>

    <!-- os slides ficam direto no painel: num fundo escuro, o slide preto sumia (André 23/dez) -->
    <div class="slides" data-acao="editando-slides">
        {#if atual?.tipo === "show"}
            {#key showId}
                <Slides />
            {/key}
        {:else if atual}
            <div class="semSlides">Sem slides.</div>
        {:else}
            <div class="semSlides">Escolha uma música no nome aí em cima.</div>
        {/if}
    </div>

    {#if semLetra}
        <button type="button" class="luz-bt letra" data-acao="editando-colar-letra" title="Colar a letra desta música (pode ter acordes em cima)" on:click={colarLetra}
            >Colar letra{#if artista}&nbsp;· {artista}{/if}</button
        >
    {/if}
{/if}

<style>
    .cab {
        height: 48px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 8px;
    }
    .cab > .luz-bt {
        min-width: 0;
        max-width: 60%;
        overflow: hidden;
        text-overflow: ellipsis;
        display: block;
    }
    .tit {
        font-size: 13px;
        color: var(--luz-mudo);
    }
    .folga {
        flex: 1;
    }
    .sel {
        min-width: 0;
        max-width: 280px;
        height: 32px;
        padding: 0 8px;
        display: flex;
        align-items: center;
        gap: 8px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 15px;
        font-weight: 600;
        cursor: pointer;
    }
    .sel:hover,
    .sel.aberto {
        background: var(--luz-hover);
    }
    .nome {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .etq {
        flex-shrink: 0;
        font-size: 10px;
        font-weight: 700;
        color: var(--luz-mudo);
        background: var(--luz-trilho);
        border-radius: var(--luz-raio-selo);
        padding: 2px 5px;
    }
    .chev {
        flex-shrink: 0;
        color: var(--luz-mudo);
        font-size: 12px;
        font-weight: 400;
        transition: transform 120ms;
    }
    .chev.aberto {
        transform: rotate(180deg);
    }
    .pop,
    .menu {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .pop {
        max-width: 420px;
    }
    .pop .luz-entrada {
        flex-shrink: 0;
        width: 100%;
        margin-bottom: 4px;
    }
    .rolar {
        max-height: 440px;
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .secao {
        padding: 8px 8px 4px;
        font-size: 12px;
        font-weight: 600;
        color: var(--luz-mudo);
    }
    .op {
        flex-shrink: 0;
        min-height: 32px;
        padding: 0 8px;
        display: flex;
        align-items: center;
        gap: 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .menu .op:hover,
    .op.rodape:hover,
    .op.criar:hover,
    .op.destaque {
        background: var(--luz-hover);
    }
    .op.marcado {
        font-weight: 600;
    }
    .op.rodape {
        margin-top: 8px;
        box-shadow: 0 -5px 0 -4px var(--luz-borda);
    }
    .tp {
        width: 20px;
        flex-shrink: 0;
        color: var(--luz-mudo);
        font-size: 12px;
    }
    .on {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .on small {
        margin-left: 8px;
        font-size: 12px;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .ck {
        width: 14px;
        flex-shrink: 0;
        font-weight: 700;
    }
    .vazio {
        padding: 12px 8px;
        color: var(--luz-mudo);
        font-size: 13px;
    }
    .slides {
        flex: 1;
        min-height: 0;
        display: flex;
        margin: 0 8px 8px;
        overflow: hidden;
    }
    .slides :global(.autoscroll),
    .slides :global(.scroll) {
        min-height: 0;
    }
    .semSlides {
        margin: auto;
        padding: 16px;
        color: var(--luz-mudo);
        font-size: 13px;
        text-align: center;
        white-space: normal;
    }
    .letra {
        margin: 0 8px 8px;
    }
</style>
