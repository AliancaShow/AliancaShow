<script lang="ts">
    import { tick } from "svelte"
    import type { Item, ItemType, Line, Slide } from "../../../types/Show"
    import type { TabsObj } from "../../../types/Tabs"
    import { activeEdit, activeShow, copyPasteEdit, overlays, selected, showsCache, storedEditMenuState, templates, undoHistory } from "../../stores"
    import { ajustesDoPainel, pedidoDeAjuste } from "../../utils/aliancaEditarAjustes"
    import { gruposDaBusca } from "../../utils/aliancaEditarAjustesLogica"
    import { avisar } from "../../utils/aliancaAvisos"
    import { alvoDoRodape } from "../../utils/aliancaEditorLogica"
    import { getAccess } from "../../utils/profile"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { clone } from "../helpers/array"
    import { history, undo } from "../helpers/history"
    import { getLayoutRef, isSlideLocked } from "../helpers/show"
    import { _show } from "../helpers/shows"
    import { getStyles } from "../helpers/style"
    import AliancaJanelinha from "../main/AliancaJanelinha.svelte"
    import AliancaNotas from "../main/AliancaNotas.svelte"
    import Center from "../system/Center.svelte"
    import { comDesfazerAgrupado } from "../../utils/aliancaDesfazerAgrupado"
    import { getBoxStyle, getItemStyle, getSlideStyle, setBoxStyle, setItemStyle, setSlideStyle } from "./scripts/itemClipboard"
    import { DEFAULT_ITEM_STYLE } from "./scripts/itemHelpers"
    import { addStyleString } from "./scripts/textStyle"
    import AliancaTextoLigado from "./tools/AliancaTextoLigado.svelte"
    import AliancaListaCampos from "./tools/AliancaListaCampos.svelte"
    import { ehModeloDaLista } from "../../utils/aliancaListaLogica"
    import BoxStyle from "./tools/BoxStyle.svelte"
    import ItemsList from "./tools/ItemsList.svelte"
    import ItemStyle from "./tools/ItemStyle.svelte"
    import SlideFilters from "./tools/SlideFilters.svelte"
    import SlideStyle from "./tools/SlideStyle.svelte"
    import TemplateStyle from "./tools/TemplateStyle.svelte"
    import { itemBoxes } from "./values/boxes"
    import { ehCampoDeDigitar } from "../../utils/aliancaCampoDeTexto"

    // leva 44: a aba da coluna da direita que este painel desenha; "" = nenhuma (fica montado so pelas setas que movem a caixa)
    export let parte: "texto" | "slide" | "" = ""

    let tabs: TabsObj = {
        text: { name: "items.text", icon: "text" },
        item: { name: "tools.item", icon: "item" },
        slide: { name: "tools.slide", icon: "options", overflow: true },
        filters: { name: "edit.filters", icon: "filter", overflow: true } // as abas sairam: o objeto so guarda `remove` (alvoDoRodape olha se ha slide e caixa)
    }
    let active: string = Object.keys(tabs)[0]
    $: tabs.text.icon = item?.type && itemBoxes[item.type] ? itemBoxes[item.type]!.icon : "text"
    $: tabs.text.name = "items." + (item?.type || "text")

    $: activeId = $activeEdit.id || ""
    // leva K: o modelo é da Lista do Sirvo (as fichas "Campos desta Lista")
    $: modeloDaLista = $activeEdit.type === "template" && ehModeloDaLista($templates[activeId])
    $: activeSlide = $activeEdit.slide ?? -1

    // is not template or overlay
    $: isShow = !activeId
    $: tabs.filters.remove = !isShow // TODO: set filters in template / overlay ? ( && $activeEdit.type !== "template")
    $: tabs.slide.remove = (!isShow && $activeEdit.type !== "template" && $activeEdit.type !== "overlay") || templateTextMode
    $: if ((tabs.slide.remove && active === "slide") || (tabs.filters.remove && active === "filters")) active = "text"

    $: templateTextMode = $activeEdit.type === "template" && $templates[activeId]?.settings?.mode === "text"
    $: if (templateTextMode) {
        tabs.item.remove = true
        // tabs.slide.remove = true
    } else {
        tabs.item.remove = false
        // tabs.slide.remove = false
    }
    $: templateItemMode = $activeEdit.type === "template" && $templates[activeId]?.settings?.mode === "item"
    $: if (templateItemMode) {
        if (active === "text") active = "item"
        tabs.text.remove = true
    } else {
        tabs.text.remove = false
    }

    $: showIsActive = $activeShow && ($activeShow.type === undefined || $activeShow.type === "show")
    $: editSlideSelected = $activeEdit.slide !== null && $activeEdit.slide !== undefined
    $: activeIsShow = $activeShow && ($activeShow.type || "show") === "show"

    let slides: Slide[] = []
    $: if (allSlideItems && (($activeEdit?.id && editSlideSelected) || showIsActive))
        slides = _show($activeEdit?.id || $activeShow?.id)
            .slides()
            .get()

    $: isEmpty = !allSlideItems?.length
    $: tabs.item.disabled = isEmpty
    let previousCount = 0
    $: if (isEmpty || activeId || activeSlide) {
        previousCount = 0
    }
    $: if (item !== undefined) itemChanged()
    function itemChanged() {
        if (item === null) {
            if (active === "text" || active === "item") active = "text"
            tabs.text.disabled = true
            return
        }

        let currentCount = allSlideItems.length
        if (previousCount === currentCount) return
        previousCount = currentCount

        tabs.text.disabled = false
    }

    $: ref = getLayoutRef("active", $showsCache)

    $: if (editSlideSelected && activeIsShow && ref.length <= activeSlide && ref.length > 0) activeEdit.set({ slide: 0, items: [], showId: $activeShow?.id })

    let allSlideItems: Item[] = []
    $: {
        if ($activeEdit.type === "overlay") allSlideItems = clone($overlays[activeId]?.items || [])
        else if ($activeEdit.type === "template") allSlideItems = clone($templates[activeId]?.items || [])
        else allSlideItems = editSlideSelected && activeIsShow && ref.length > activeSlide ? clone(_show().slides([ref[activeSlide]?.id]).get("items")[0] || []) : []
    }
    const getItemsByIndex = (array: number[]): Item[] => array.map((i) => allSlideItems[i])

    // select active items or all items
    $: items = $activeEdit.items.length ? getItemsByIndex([...$activeEdit.items].sort((a, b) => a - b)) : allSlideItems
    // select last item
    $: item = items?.length ? items[items.length - 1] : null

    // COPY

    // o rodape age sobre o ALVO (texto, caixa ou slide), nao sobre uma aba (leiaute v2, fatia 3: o painel organizado e o unico)
    let tipoEdicao: "show" | "template" | "overlay" = "show"
    $: tipoEdicao = $activeEdit.type === "overlay" ? "overlay" : $activeEdit.type === "template" ? "template" : "show"
    $: escolhidos = $activeEdit.items.length
    // leva 44: o alvo e o da aba aberta; alvoDoRodape continua valendo quando nenhuma aba diz (o teclado)
    $: alvo = parte === "texto" ? (templateItemMode ? "item" : "text") : parte === "slide" ? "slide" : alvoDoRodape({ escolhidos, templateTextMode, templateItemMode, slideRemovido: !!tabs.slide.remove, tipo: tipoEdicao })
    $: aba = alvo

    $: itemType = aba === "text" ? item?.type || "text" : ""
    $: type = `${aba}${itemType}`
    function copyStyle() {
        const styles = getItemsStyle()

        copyPasteEdit.update((a) => {
            a[type] = styles
            // Preparar: com camada escolhida copia tambem a caixa (posicao, fundo...), para o botao "Colar caixa"
            if (temCaixa && aba !== "item") a["item"] = items.map((it) => getCurrentStyle(it, "item"))
            return a
        })

        console.log("COPIED STYLE", $copyPasteEdit)
    }

    function clearClipboard() {
        copyPasteEdit.update((a) => {
            delete a[type]
            delete a["item"]
            return a
        })
    }

    function getItemsStyle(_updater: any = null) {
        if (!items?.length) return [getCurrentStyle()]
        return items.map((item) => getCurrentStyle(item))
    }

    function getCurrentStyle(item: Item | null = null, alvoDe: string = aba) {
        if (alvoDe === "text" && item) return getBoxStyle(item)
        if (alvoDe === "item" && item) return getItemStyle(item)
        if (alvoDe === "slide") return getSlideStyle()
        return null
    }

    // PASTE

    // o botao do prototipo "Aplicar este estilo em todos os slides": copia o estilo do alvo e cola em todos de uma vez (so show; texto e slide)
    $: podeAplicarEmTodos = isShow && (aba === "text" || aba === "slide")
    async function aplicarEmTodos() {
        if (colando || !podeAplicarEmTodos) return
        const guardado = $copyPasteEdit[type]
        const caixa = $copyPasteEdit["item"]
        const n = ref.length
        const ultima = () => $undoHistory[$undoHistory.length - 1]
        const antes = ultima()
        copyStyle()
        await pasteStyle(true)
        const entrada = ultima()
        // a copia do operador (Copiar estilo) volta a ser a dele
        copyPasteEdit.update((c) => {
            if (guardado) c[type] = guardado
            else delete c[type]
            if (caixa) c["item"] = caixa
            else delete c["item"]
            return c
        })
        if (n === 1) {
            avisar("Só há um slide", "info", "editar-em-todos")
            return
        }
        // nada mudou: sem entrada nova no historico, o Desfazer do aviso apagaria a mudanca ANTERIOR
        if (!entrada || entrada === antes) {
            avisar("Os slides já estão iguais", "info", "editar-em-todos")
            return
        }
        const desfazer = () => (ultima() === entrada ? undo() : avisar("Você mudou outra coisa depois. Use Ctrl+Z para voltar passo a passo", "aviso", "editar-em-todos"))
        avisar(`${aba === "slide" ? "Fundo e modelo aplicados" : "Texto aplicado"} nos ${n} slides`, "info", "editar-em-todos", { acao: { rotulo: "Desfazer", fazer: desfazer } })
    }

    // ----- leva 44: o ⋯ do rodape e a lista "Adicionar ajuste" -----
    let botaoMais: HTMLElement
    let maisAberto = false
    let botaoAjuste: HTMLElement
    let ajusteAberto = false
    let busca = ""
    $: if (!ajusteAberto) busca = ""
    $: ajustes = [...($ajustesDoPainel["text"] || []), ...(mostrarCaixa ? $ajustesDoPainel["item"] || [] : [])]
    $: gruposDeAjuste = gruposDaBusca(ajustes, busca)
    $: temEmUso = ajustes.some((a) => a.emUso)
    function porAjuste(a: { origem: string; chave: string }) {
        ajusteAberto = false
        pedidoDeAjuste.set({ origem: a.origem, chave: a.chave })
    }
    function aoTeclarBusca(e: KeyboardEvent) {
        if (e.key !== "Enter") return
        e.preventDefault()
        const primeiro = gruposDeAjuste[0]?.itens[0]
        if (primeiro) porAjuste(primeiro)
    }
    // a janelinha se muda para o body ao montar (o foco dado na hora se perderia)
    const focar = (no: HTMLElement) => void tick().then(() => no.focus())
    function doMais(acao: () => unknown) {
        maisAberto = false
        void acao()
    }

    // Preparar (8b): trava de clique duplo enquanto cola, e o desfazer da colagem em grupo e UMA entrada so
    let colando = false

    async function pasteStyle(applyToAll = false) {
        let styles = $copyPasteEdit[type]
        if (!Array.isArray(styles)) return
        if (colando) return

        // get selected slide(s)
        let slides: any[] = []
        if ($activeEdit.type === "overlay") slides = [$overlays[activeId]]
        else if ($activeEdit.type === "template") slides = [$templates[activeId]]
        else {
            let activeSlides: string[] = []
            // all slides
            if (applyToAll) activeSlides = []
            // selected slides
            else if ($selected.id === "slide" && $selected.data.length) activeSlides = $selected.data.map(({ index }) => ref[index]?.id)
            // active slide
            else activeSlides = [ref[activeSlide]?.id]

            slides = _show().slides(activeSlides).get()
        }

        slides = clone(slides)

        const agrupar = isShow && (aba === "text" || aba === "slide") && !!$activeShow?.id
        if (agrupar) {
            colando = true
            try {
                await comDesfazerAgrupado($activeShow!.id, () => setNewStyle(true))
            } finally {
                colando = false
            }
        } else setNewStyle()

        function setNewStyle(semHistorico = false) {
            if (aba === "text") return setBoxStyle(styles, slides, itemType as ItemType, semHistorico)
            if (aba === "item") return setItemStyle(styles, slides)
            return setSlideStyle(styles[0], slides, semHistorico)
        }
    }

    // RESET

    async function reset() {
        // Preparar: reset de varios dados num slide = UMA entrada de desfazer
        if (isShow && (aba === "text" || aba === "slide") && $activeShow?.id) {
            if (colando) return
            colando = true
            try {
                await comDesfazerAgrupado($activeShow.id, () => resetar(true))
            } finally {
                colando = false
            }
            return
        }
        resetar(false)
    }

    function resetar(semHistorico: boolean) {
        const semEntrada = semHistorico ? { save: false } : {}
        if (!isShow) {
            if (aba === "item") {
                history({
                    id: "UPDATE",
                    oldData: { id: $activeEdit.id },
                    newData: { key: "items", subkey: "style", data: DEFAULT_ITEM_STYLE, indexes: $activeEdit.items },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: true }
                })
                return
            }

            if (aba === "slide") {
                if ($activeEdit.type !== "template") return

                let id = $activeEdit?.id || ""
                history({ id: "UPDATE", newData: { key: "settings", data: {} }, oldData: { id }, location: { page: "edit", id: "template_settings", override: id } })
                return
            }

            if (aba !== "text") return

            if ($activeEdit.type === "overlay") overlays.update(updateItemValues)
            else if ($activeEdit.type === "template") templates.update(updateItemValues)

            function updateItemValues(a: any) {
                if (!a[$activeEdit.id!]?.items) return

                $activeEdit.items.forEach((i: number) => {
                    if (!a[$activeEdit.id!].items[i]?.lines) return

                    a[$activeEdit.id!].items[i].lines.forEach((line: Line) => {
                        line.text?.forEach((text) => {
                            text.style = ""
                        })
                    })
                })

                a[$activeEdit.id!].modified = Date.now()
                return a
            }

            return
        }

        let ref = getLayoutRef()
        let slideId = ref[activeSlide]?.id
        if (!slideId) return

        storedEditMenuState.set({})

        if (aba === "item") {
            history({
                id: "setStyle",
                newData: { style: { key: "style", values: [DEFAULT_ITEM_STYLE] } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: $activeEdit.items }
            })
            return
        }

        if (aba === "slide") {
            history({
                id: "slideStyle",
                ...semEntrada,
                oldData: { style: _show().slides([slideId]).get("settings")[0] },
                newData: { style: {} },
                location: { page: "edit", show: $activeShow!, slide: slideId }
            })
            return
        }

        if (aba !== "text") return

        let values: any = []
        items.forEach((item) => {
            if (item.lines) {
                let text = item.lines.map((a) => {
                    return (a.text || []).map((a) => {
                        a.style = ""
                        return a
                    })
                })
                values.push(text)
            }
        })

        // let selectedItems = $activeEdit.items.length ? $activeEdit.items : Object.keys(allSlideItems)
        if (values.length) {
            history({
                id: "textStyle",
                ...semEntrada,
                newData: { style: { key: "text", values } },
                location: {
                    page: "edit",
                    show: $activeShow!,
                    slide: slideId,
                    items: $activeEdit.items
                }
            })
        }

        let deleteKeys = ["auto", "textFit", "specialStyle", "scrolling"]
        // reset timer/icon/media/mirror etc. style
        if (item && item[item.type || ""]) deleteKeys = [item.type!]

        deleteKeys.forEach((key) => {
            history({
                id: "setItems",
                ...semEntrada,
                newData: { style: { key, values: [undefined] } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: $activeEdit.items, id: key }
            })
        })

        // WIP refresh edit tools after resetting
    }

    // colar em dezenas de slides leva segundos e a entrada do desfazer so nasce no fim: um Ctrl+Z no meio desfaria outra coisa, mais antiga
    function seguraDesfazer(e: KeyboardEvent) {
        if (!colando || !(e.ctrlKey || e.metaKey) || !["z", "y"].includes(e.key.toLowerCase())) return
        e.preventDefault()
        e.stopImmediatePropagation()
    }

    function keydown(e: KeyboardEvent) {
        // revisao 27/nov: a mesma regra de "a tecla e do campo" do resto do app; antes, setas num campo de numero tambem moviam a caixa
        if (ehCampoDeDigitar(document.activeElement)) return

        // move items with arrow keys
        if (e.key.includes("Arrow") && $activeEdit.items.length) {
            e.preventDefault()

            const key = ["ArrowLeft", "ArrowRight"].includes(e.key) ? "left" : "top"
            let value = ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1
            if (e.ctrlKey || e.metaKey) value *= 10

            let selectedItems: number[] = $activeEdit.items || allSlideItems.map((_, i) => i)
            if (!selectedItems.length) return

            let values: string[] = []

            selectedItems.forEach((index) => {
                let item = allSlideItems[index]
                if (!item) return

                let previousItemValue = Number(getStyles(item.style, true)?.[key] || "0")
                let newValue = previousItemValue + value + "px"

                values.push(addStyleString(item.style, [key, newValue]))
            })

            if (activeId) {
                history({
                    id: "UPDATE",
                    oldData: { id: activeId },
                    newData: { key: "items", subkey: "style", data: values, indexes: selectedItems },
                    location: { page: "edit", id: $activeEdit.type + "_items", override: true }
                })
                return
            }

            let ref = getLayoutRef()
            let slideId = ref[activeSlide ?? ""]?.id

            history({
                id: "setItems",
                newData: { style: { key: "style", values } },
                location: { page: "edit", show: $activeShow!, slide: slideId, items: selectedItems, override: "slideitem_" + slideId + "_items_" + selectedItems.join(",") }
            })
        }
    }

    $: slideActive = !!((slides?.length && showIsActive && activeSlide !== null) || activeId)
    let profile = getAccess("shows")

    $: currentShow = $showsCache[$activeShow?.id || ""]
    $: isLocked = activeId ? false : currentShow?.locked || isSlideLocked($activeShow?.id || "", ref[activeSlide]?.id || "", currentShow) || profile.global === "read" || profile[currentShow?.category || ""] === "read"
    // $: isDefault = $activeEdit.type === "overlay" ? $overlays[activeId || ""]?.isDefault : $activeEdit.type === "template" ? $templates[activeId || ""]?.isDefault : false

    $: currentCopied = $copyPasteEdit[type]
    $: currentItemStyle = getItemsStyle($showsCache[$activeEdit?.id || $activeShow?.id || ""])
    $: copiedStyleDifferent = currentCopied && JSON.stringify(currentCopied) !== JSON.stringify(currentItemStyle)

    // ----- Preparar (8b): painel organizado -----
    // blocos: conteudo (texto/midia...), Caixa (posicao e aparencia) e a secao Slide (fechada, no fim)
    $: temCaixa = escolhidos > 0 && !templateTextMode
    $: mostrarConteudo = !!item && !templateItemMode
    $: mostrarCaixa = !templateTextMode && allSlideItems.length > 0 && (escolhidos > 0 || templateItemMode)
    $: secaoSlide = !tabs.slide.remove && tipoEdicao !== "overlay"
    $: tipoConteudo = item?.type || "text"
    $: comPlano = tipoConteudo === "text" || tipoConteudo === "media"

    let filtrosAbertos = false
    $: voltarASecaoFechada(activeSlide, $activeShow?.id, activeId)
    function voltarASecaoFechada(..._: any[]) {
        filtrosAbertos = false
    }

    // "Colar caixa": a caixa copiada (posicao, fundo...) so nas camadas escolhidas deste slide. Nao ha "caixa em todos": empilharia as caixas.
    $: caixaCopiada = $copyPasteEdit["item"]
    $: caixaAtual = temCaixa && aba !== "item" ? items.map((it) => getItemStyle(it)) : []
    $: difereCaixa = isShow && temCaixa && aba !== "item" && !!caixaCopiada && JSON.stringify(caixaCopiada) !== JSON.stringify(caixaAtual)
    async function colarCaixa() {
        if (colando || !Array.isArray(caixaCopiada) || !ref[activeSlide]?.id) return
        colando = true
        try {
            await setItemStyle(caixaCopiada, clone(_show().slides([ref[activeSlide].id]).get()))
        } finally {
            colando = false
        }
    }

    // function copyToCreateData() {
    //     const slide = $activeEdit?.type === "overlay" ? $overlays[activeId || ""] : $activeEdit?.type === "template" ? $templates[activeId || ""] : null
    //     if (!slide) return

    //     const newSlide = {
    //         isDefault: true,
    //         name: slide.name,
    //         color: slide.color || null,
    //         category: slide.category,
    //         items: trimItems(clone(slide.items))
    //         // settings
    //     } as typeof slide

    //     navigator.clipboard.writeText(JSON.stringify(newSlide))
    //     newToast("Copied!")

    //     function trimItems(items: Item[]) {
    //         items.forEach((item) => {
    //             if (item.type === "text") delete item.type
    //             if (item.auto === false) delete item.auto

    //             item.lines?.forEach((line, lineIndex) => {
    //                 line.align = (line.align || "").replaceAll(";;", ";")
    //                 if (line.align === ";") line.align = ""

    //                 line.text.forEach((text) => {
    //                     text.value = text.value ? (lineIndex + 1).toString() : ""
    //                     text.style = text.style.replace("color:#FFFFFF;", "")
    //                 })
    //             })
    //         })
    //         return items
    //     }
    // }
</script>

<svelte:window on:keydown={keydown} on:keydown|capture={seguraDesfazer} />

{#if parte}
    <div class="main border editTools" data-parte={parte}>
        {#if slideActive && !isLocked}
            <div class="content">
                {#if parte === "texto"}
                    {#if allSlideItems.length > 1}<div class="camadas"><ItemsList {allSlideItems} recolhivel /></div>{/if}
                    {#if escolhidos === 0 && allSlideItems.length > 1}<p class="todas" data-acao="texto-todas">Nada escolhido: vale para todas as caixas deste slide.</p>{/if}
                    {#if mostrarConteudo || mostrarCaixa}
                        <div class="campos">
                            {#if mostrarConteudo}
                                {#if tipoConteudo === "text" && escolhidos === 1}<AliancaTextoLigado {allSlideItems} />{/if}
                                {#key tipoConteudo}<BoxStyle id={tipoConteudo} agrupar emUso={comPlano} bind:allSlideItems bind:item />{/key}
                            {/if}
                            {#if mostrarCaixa}<ItemStyle agrupar emUso bind:allSlideItems bind:item />{/if}
                            {#if temEmUso}<div class="rotulo">Ajustes em uso</div>{/if}
                            {#if ajustes.length}
                                <button bind:this={botaoAjuste} type="button" class="luz-bt adicionar" tabindex="-1" aria-haspopup="dialog" aria-expanded={ajusteAberto} data-acao="ajuste-adicionar" on:click={() => (ajusteAberto = !ajusteAberto)}>Adicionar ajuste</button>
                                <AliancaJanelinha ancora={botaoAjuste} bind:aberto={ajusteAberto} alinhar="direita" larguraMin={328} alturaLimite={480} acao="ajuste-lista">
                                    <div class="lista editTools">
                                        <input class="luz-entrada edit" type="text" placeholder="Buscar ajuste" bind:value={busca} use:focar on:keydown={aoTeclarBusca} data-acao="ajuste-busca" />
                                        {#each gruposDeAjuste as g (g.grupo)}
                                            <div class="grupo">{g.grupo}</div>
                                            {#each g.itens as a (a.chave)}
                                                <button type="button" class="op" tabindex="-1" data-ajuste={a.chave} on:click={() => porAjuste(a)}>{a.rotulo}</button>
                                            {/each}
                                        {:else}
                                            <p class="nada">Nada com esse nome</p>
                                        {/each}
                                    </div>
                                </AliancaJanelinha>
                            {/if}
                        </div>
                    {:else}
                        <Center faded>
                            <T id="empty.items" />
                        </Center>
                    {/if}
                {:else}
                    {#if modeloDaLista}<AliancaListaCampos {allSlideItems} />{/if}
                    {#if secaoSlide}
                        {#if $activeEdit.type === "template"}
                            <div class="doModelo"><TemplateStyle semCamadas bind:allSlideItems /></div>
                        {:else}
                            <SlideStyle semCamadas bind:allSlideItems />
                        {/if}
                    {/if}
                    {#if isShow}
                        <div class="nota"><AliancaNotas qual="slide" /></div>
                    {/if}
                    <div class="camadas"><ItemsList {allSlideItems} recolhivel /></div>
                    {#if isShow && secaoSlide}
                        <button type="button" class="dobra" tabindex="-1" aria-expanded={filtrosAbertos} data-acao="slide-filtros" on:click={() => (filtrosAbertos = !filtrosAbertos)}>
                            <span>Filtros do slide</span>
                            <Icon id="arrow_back_modern" class="seta {filtrosAbertos ? 'aberta' : ''}" size={0.6} style="opacity: 0.5;" white />
                        </button>
                        {#if filtrosAbertos}
                            <SlideFilters />
                        {/if}
                    {/if}
                {/if}
            </div>

            {#if (parte === "texto" && item) || (parte === "slide" && isShow)}
                <!-- rodape fixo (nao flutua sobre o conteudo): vale para a aba de cima -->
                <div class="rodape" data-acao="editar-rodape">
                    {#if podeAplicarEmTodos}
                        <button type="button" class="luz-bt grande" tabindex="-1" disabled={colando || !currentItemStyle?.length || ref.length < 2} data-acao="editar-em-todos" title={parte === "slide" ? "O fundo da cor e o modelo deste slide passam para todos" : "O texto dos outros slides fica igual ao deste"} on:click={aplicarEmTodos}>{colando ? "Aplicando…" : "Aplicar em todos os slides"}</button>
                    {:else}<span class="grande"></span>{/if}
                    <button bind:this={botaoMais} type="button" class="luz-ic" class:on={maisAberto} tabindex="-1" aria-haspopup="menu" aria-expanded={maisAberto} aria-label="Copiar e colar estilo" data-title="Copiar e colar estilo" data-acao="editar-estilo-mais" on:click={() => (maisAberto = !maisAberto)}>⋯</button>
                    <AliancaJanelinha ancora={botaoMais} bind:aberto={maisAberto} alinhar="direita" larguraMin={240} papel="menu" acao="editar-estilo-menu">
                        <div class="lista editTools">
                            <button type="button" class="op" disabled={!currentItemStyle?.length} on:click={() => doMais(copyStyle)}>Copiar estilo</button>
                            <button type="button" class="op" disabled={colando || !currentCopied || !copiedStyleDifferent} on:click={() => doMais(() => pasteStyle())}>Colar estilo</button>
                            {#if isShow}<button type="button" class="op" disabled={colando || !currentCopied} on:click={() => doMais(() => pasteStyle(true))}>Colar em todos os slides</button>{/if}
                            {#if difereCaixa}<button type="button" class="op" disabled={colando} title="Posição, fundo e borda da caixa copiada" on:click={() => doMais(colarCaixa)}>Colar caixa</button>{/if}
                            {#if currentCopied}<button type="button" class="op" on:click={() => doMais(clearClipboard)}>Esquecer cópia</button>{/if}
                            {#if aba !== "item"}<button type="button" class="op" disabled={colando} on:click={() => doMais(reset)}>Voltar ao padrão</button>{/if}
                        </div>
                    </AliancaJanelinha>
                </div>
            {/if}
        {:else if isLocked}
            <Center faded>
                <Icon id="lock" size={2} white />
                <p style="margin-top: 8px;"><T id="output.state_locked" /></p>
            </Center>
        {:else}
            <Center faded>
                <T id="empty.slides" />
            </Center>
        {/if}
    </div>
{/if}

<style>
    .main {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        flex: 1;
        min-height: 0;
    }

    .content {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        padding-bottom: 12px;
    }
    .content :global(section) {
        padding: 10px;
    }
    .content :global(section div) {
        display: flex;
        justify-content: space-between;
    }

    /* uma coluna so: os dois paineis (texto e caixa) entram com `display: contents` e a ordem diz quem vem antes */
    .campos {
        padding: 0 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .campos > .rotulo {
        order: 3;
        margin-top: 12px;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-medio);
    }
    .campos > .adicionar {
        order: 5;
        margin-top: 8px;
        align-self: flex-start;
    }
    /* os campos do modelo ja trazem 5px: alinha com os 12 das outras abas */
    .doModelo {
        padding: 0 7px;
    }
    .camadas,
    .nota {
        margin-top: 12px;
        padding: 0 12px;
    }
    .todas {
        margin: 0;
        padding: 8px 12px 0;
        font-size: 12px;
        color: var(--luz-mudo);
        white-space: normal;
    }
    .dobra {
        width: calc(100% - 24px);
        height: 32px;
        margin: 12px 12px 0;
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
    .dobra :global(svg.seta) {
        transition: 0.1s transform ease;
        transform: rotate(180deg);
    }
    .dobra :global(svg.seta.aberta) {
        transform: rotate(-90deg);
    }

    .lista {
        width: 100%;
        padding: 8px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .lista .luz-entrada {
        margin-bottom: 4px;
    }
    .lista .grupo {
        padding: 8px 8px 4px;
        font-size: 12px;
        font-weight: 600;
        color: var(--luz-mudo);
    }
    .lista .op {
        height: 32px;
        padding: 0 8px;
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
    .lista .op:hover:not(:disabled) {
        background: var(--luz-hover);
    }
    .lista .op:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .lista .nada {
        margin: 0;
        padding: 12px 8px;
        font-size: 13px;
        color: var(--luz-mudo);
    }

    .rodape {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 12px;
        border-top: 1px solid var(--luz-linha);
    }
    .rodape .grande {
        flex: 1;
    }
</style>
