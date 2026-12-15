<script lang="ts">
    import JSONBible from "json-bible"
    import { ApiBible } from "json-bible/lib/api"
    import type { Verse } from "json-bible/lib/Bible"
    import type { VerseReference } from "json-bible/lib/reference"
    import { onDestroy, onMount, tick } from "svelte"
    import { sanitizeVerseText } from "../../../../common/scripture/sanitizeVerseText"
    import { defaultBibleBookNames } from "../../../converters/bebliaBible"
    import { activeEdit, activeScripture, activeTriggerFunction, customScriptureBooks, notFound, openScripture, outLocked, outputs, resized, scriptureHistory, scriptureMode, scriptures, scriptureSettings, selected } from "../../../stores"
    import { naoEMostrar, tela } from "../../../utils/aliancaTela"
    import { marcarBiblia } from "../../../utils/aliancaGaveta"
    import { teclaIgnorada } from "../../../utils/aliancaModo"
    import { interpretarBusca, linhasDaLista, montarChaves, podeUsarOEnter, type Busca, type ChavesDoLivro, type LinhaDaLista } from "../../../utils/aliancaBibliaLivrosLogica"
    import { falhaAlta } from "../../../utils/aliancaFalha"
    import { andarEmEspera, bibliaEmEspera, bibliaNoRoteiro, marcarCapituloDoMenu, referenciaAoMontarAGaveta, tocarEmEspera, toqueNoEmprestimo } from "../../../utils/aliancaBibliaNoCulto"
    import { bibliaNaSaidaDeLeitura, registrarAndarDaBiblia } from "../../../utils/aliancaBibliaSetas"
    import { gavetaNaoToca, podeMarcar } from "../../../utils/aliancaGavetaToque"
    import { cliqueVaiSerEngolido } from "../../../utils/aliancaToque"
    import { wait } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import { clone } from "../../helpers/array"
    import { brightenDarkColor, fadeColor } from "../../helpers/color"
    import { setDrawerTabData } from "../../helpers/historyHelpers"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import FloatingInputs from "../../input/FloatingInputs.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialCheckbox from "../../inputs/MaterialCheckbox.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import TextInput from "../../inputs/TextInput.svelte"
    import Loader from "../../main/Loader.svelte"
    import Center from "../../system/Center.svelte"
    import { formatBibleText, getShortBibleName, getVerseIdParts, getVersePartLetter, joinRange, loadJsonBible, moveSelection, playScripture, scriptureRangeSelect, sortScriptureSelection, splitText, swapPreviewBible } from "./scripture"
    import { seletorAberto } from "../../../utils/aliancaSeletorAberto"

    export let active: string | null
    export let searchValue: string

    $: activeScriptureId = active || ""
    $: activeScriptures = [activeScriptureId]
    $: if ($scriptures[activeScriptureId]?.collection?.versions) activeScriptures = $scriptures[activeScriptureId].collection.versions

    $: previewBibleIndex = $scriptures[activeScriptureId]?.collection?.previewIndex || 0
    $: previewBibleId = activeScriptures[previewBibleIndex] || activeScriptures[0]
    $: previewBibleData = clone($scriptures[previewBibleId] || null)

    $: isApi = !!previewBibleData?.api
    $: isCollection = activeScriptures.length > 1

    // custom data
    $: if (previewBibleData?.copyright) previewBibleData.metadata = { ...(previewBibleData.metadata || {}), copyright: previewBibleData.copyright }
    $: if (previewBibleData?.customName) previewBibleData.name = previewBibleData.customName

    // auto load scriptures when changed
    // timeout is to load drawer tab "instantly", before loading scripture
    $: setTimeout(() => loadScripture(previewBibleId), 10)

    // Load all scriptures in collection for multi-version display
    $: if (isCollection) {
        activeScriptures.forEach((id) => {
            if (id && !data[id]) {
                loadScriptureForCollection(id)
            }
        })
    }

    async function loadScriptureForCollection(id: string) {
        if (!id || data[id]) return
        try {
            const jsonBible = await loadJsonBible(id)
            if (!jsonBible) return

            data[id] = { bibleData: jsonBible }
            data = data // trigger reactivity
        } catch (err) {
            console.error("Error loading collection scripture:", id, err)
        }
    }

    // Track what book/chapter each scripture's data is loaded for
    let collectionLoadedFor: { [scriptureId: string]: { book: number | string | null; chapter: number | string | null } } = {}

    // Reset tracking when the active scripture/collection changes
    $: if (activeScriptureId) collectionLoadedFor = {}

    // Load book/chapter data for all collection scriptures when navigating
    async function loadCollectionBookChapter(targetBook: number | string, targetChapter: number | string) {
        if (!isCollection) return

        for (const scriptureId of activeScriptures) {
            if (scriptureId === previewBibleId) continue
            const scriptureData = data[scriptureId]
            if (!scriptureData?.bibleData) continue

            const currentLoaded = collectionLoadedFor[scriptureId]
            const bookNeedsReload = !scriptureData.bookData || currentLoaded?.book !== targetBook
            const chapterNeedsReload = !scriptureData.chapterData || currentLoaded?.chapter !== targetChapter || bookNeedsReload

            try {
                // Load book if needed (book changed or not loaded)
                if (bookNeedsReload) {
                    scriptureData.bookData = await scriptureData.bibleData.getBook(targetBook)
                    // Clear chapter data when book changes since it's for the old book
                    delete scriptureData.chapterData
                }
                // Load chapter if needed (chapter changed or not loaded)
                if (chapterNeedsReload && scriptureData.bookData) {
                    scriptureData.chapterData = await scriptureData.bookData.getChapter(Number(targetChapter))
                }

                // Update tracking for this scripture
                collectionLoadedFor[scriptureId] = { book: targetBook, chapter: targetChapter }

                data = data // trigger reactivity
            } catch (err) {
                console.error("Error loading collection book/chapter:", scriptureId, err)
            }
        }
    }

    // Trigger loading book/chapter for all collection scriptures when reference changes
    $: if (isCollection && activeReference.book && activeReference.chapters.length) {
        loadCollectionBookChapter(activeReference.book, activeReference.chapters[0])
    }

    const GOLDEN_ANGLE = 137.508
    const BASE_HUE = 330
    function getVersionColor(index: number): string {
        const hue = (BASE_HUE + index * GOLDEN_ANGLE) % 360
        return `hsl(${hue}, 75%, 65%)`
    }
    function getVersionBgColor(index: number): string {
        const hue = (BASE_HUE + index * GOLDEN_ANGLE) % 360
        return `hsla(${hue}, 70%, 50%, 0.12)`
    }

    // Get verses for all scriptures in a collection
    function getCollectionVerses(verseId: string | number, _updater: any): { id: string; name: string; text: string; isSplit: boolean }[] {
        if (!isCollection) return []

        const { id, subverse } = getVerseIdParts(verseId)
        const isSplit = subverse > 0

        return activeScriptures
            .map((scriptureId) => {
                const scriptureData = data[scriptureId]
                const scriptureMeta = $scriptures[scriptureId]
                const name = scriptureMeta?.customName || scriptureMeta?.name || scriptureId

                const offset = getOffset(scriptureId)
                const currentId = id + offset

                if (!scriptureData?.chapterData || (offset && (currentId < 1 || currentId > scriptureData.chapterData.data.verses.length))) {
                    return { id: scriptureId, name, text: "", isSplit: false }
                }

                try {
                    const verse = scriptureData.chapterData.getVerse(currentId)
                    const fullText = verse.getHTML() || verse?.data?.text || ""

                    if (isSplit && fullText) {
                        const splitParts = splitText(fullText, splitChars, splitTolerance)
                        if (splitParts.length > 1) {
                            return { id: scriptureId, name, text: splitParts[subverse - 1] || "", isSplit: true }
                        }
                    }

                    return { id: scriptureId, name, text: fullText, isSplit: false }
                } catch {
                    return { id: scriptureId, name, text: "", isSplit: false }
                }
            })
            .filter((v) => v.text)
    }

    // revisao 27/nov ("bíblia-só-retorno"): "a Biblia esta no ar" na saida que o avanco le (no modo "so retorno", o retorno), a mesma regra
    // da guarda do OutputHelper; antes olhava so a 1a saida (o telao) e o atalho da Biblia roubava a seta da musica que estava no retorno
    const bibliaNoAr = (..._dependencias: unknown[]) => bibliaNaSaidaDeLeitura()
    $: isActiveInOutput = bibliaNoAr($outputs)

    // Andre, 25/nov ("soltar a Biblia mais rapido"): em Mostrar o DUPLO CLIQUE no versiculo vai ao ar. O 1o clique ja mostra a previa; o 2o (clique
    // repetido) e engolido pela trava de toque, que deixa este duplo clique passar (aliancaToque, VERSICULO_2_CLIQUES). Em Editar nada vai ao ar.
    // O "Mostrar agora" (evento sintetico, guarda levantada) segue o caminho de antes. Telao congelado: playScripture nao faz nada.
    function duploNoVersiculo(e: MouseEvent) {
        if (!gavetaNaoToca()) {
            if (!(isActiveInOutput && !e.ctrlKey && !e.metaKey)) tocarOVersiculo()
            return
        }
        if (podeMarcar() || e.ctrlKey || e.metaKey || e.shiftKey) return
        tocarOVersiculo()
    }

    // AliancaShow (revisao 30/nov, 3a): enquanto a Biblia monta o capitulo do "＋" do botao direito, o store `activeScripture` esta emprestado
    // com o capitulo inteiro (aliancaBibliaNoCulto explica) e o playScripture o leria. Os envios diretos (Ctrl+R, Ctrl+Enter, Enter da busca, ▶)
    // esperam com aviso. O clique/duplo clique no versiculo troca a selecao antes de tocar: so espera se a troca nao aconteceu.
    function tocarDaGaveta() {
        if (tocarEmEspera()) return
        playScripture()
    }
    function tocarOVersiculo() {
        if (toqueNoEmprestimo()) return
        playScripture()
    }
    // o Ctrl+N (shortcuts.ts, fecho) cria o show da selecao: durante o emprestimo seria o capitulo inteiro, logo depois do item aberto
    function teclaNaEspera(e: KeyboardEvent) {
        if ($seletorAberto) return
        if (!bibliaEmEspera() || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "n") return
        e.preventDefault()
        e.stopImmediatePropagation()
        tocarEmEspera()
    }
    onMount(() => {
        window.addEventListener("keydown", teclaNaEspera, true)
        return () => window.removeEventListener("keydown", teclaNaEspera, true)
    })

    // o botao direito no numero do capitulo so guarda a marca (o "＋ Adicionar ao roteiro" do menu monta o capitulo sem mexer na gaveta).
    // Fora de um numero, ou com o livro ainda carregando, a marca e null (o "＋" avisa). Nada aqui troca a selecao nem para o andar.
    function marcarCapitulo(e: MouseEvent) {
        const numero = e.target instanceof Element ? e.target.closest(".chapters > span") : null
        const livroPronto = !!data[previewBibleId]?.bookData && activeReference.book !== null && !!active
        marcarCapituloDoMenu(numero?.id && livroPronto ? { aba: active!, biblia: previewBibleId, livro: activeReference.book!, capitulo: numero.id } : null)
    }

    // Cabine 27/nov: com a Biblia no ar, setas/PageUp/PageDown/espaco andam o versiculo. Antes caiam no atalho geral (OutputHelper), que
    // trata o slide "temp" da Biblia como show e mandava ao ar o proximo slide da ULTIMA MUSICA aberta. Captura no window: chega antes do
    // Preview e do shortcuts.ts. Campo de texto em foco (busca, editor) fica com a tecla.
    const TECLAS_DA_BIBLIA = ["ArrowRight", "ArrowLeft", "PageDown", "PageUp", " "]
    function teclaComBibliaNoAr(e: KeyboardEvent) {
        if (!TECLAS_DA_BIBLIA.includes(e.key) || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
        // leva J (revisão G1): com o seletor de bloco aberto a tecla é dele (ele engole; o telão não anda)
        if ($seletorAberto) return
        if (!isActiveInOutput || !activeReference.book || $activeEdit.items.length) return
        const foco = document.activeElement as HTMLElement | null
        if (foco?.closest?.('input, textarea, select, [contenteditable="true"], .edit')) return
        e.preventDefault()
        e.stopImmediatePropagation()
        _moveSelection(e.key === "ArrowLeft" || e.key === "PageUp", teclaIgnorada(e))
    }
    onMount(() => {
        window.addEventListener("keydown", teclaComBibliaNoAr, true)
        return () => window.removeEventListener("keydown", teclaComBibliaNoAr, true)
    })
    // o avancar que vem do OutputHelper (botoes, remoto, ou a seta com esta aba fechada: aliancaBibliaSetas reabre a aba e espera aqui).
    // So se registra PRONTA: no ar, sem abertura de referencia pendente, com a selecao E o texto do capitulo carregados (o andar le
    // os versiculos do capitulo; registrar antes disso fazia o primeiro passo se perder). Quem esperava a aba abrir e avisado nesse momento.
    $: bibliaPronta = isActiveInOutput && !$openScripture && !!activeReference.book && !!activeReference.verses?.[0]?.length && !!verses?.length && splittedVerses.length > 0
    let tirarRegistro: (() => void) | null = null
    $: if (bibliaPronta && !tirarRegistro) tirarRegistro = registrarAndarDaBiblia((anterior) => _moveSelection(anterior, naoEMostrar()))
    else if (!bibliaPronta && tirarRegistro) {
        tirarRegistro()
        tirarRegistro = null
    }
    onDestroy(() => tirarRegistro?.())

    type Reference = {
        book: number | string | null
        chapters: (number | string)[] // can have multiple chapters open
        verses: (number | string)[][] // can have multiple verses open per chapter
    }

    // AliancaShow: a gaveta (re)montada durante o emprestimo do capitulo comeca na selecao de antes, nao no capitulo inteiro emprestado
    const referenciaInicial = referenciaAoMontarAGaveta()
    let activeReference: Reference = {
        book: referenciaInicial?.book || null,
        chapters: referenciaInicial?.chapters || [],
        verses: referenciaInicial?.verses || []
    }

    type BibleReturn = Awaited<ReturnType<typeof JSONBible>> | Awaited<ReturnType<typeof ApiBible>>
    type TBook = Awaited<ReturnType<BibleReturn["getBook"]>>
    type TChapter = Awaited<ReturnType<TBook["getChapter"]>>
    type TVerse = ReturnType<TChapter["getVerses"]>
    type Data = {
        bibleData?: BibleReturn
        bookData?: TBook
        chapterData?: TChapter
        verseData?: TVerse
    }

    let data: { [key: string]: Data } = {}

    $: currentBibleData = data[previewBibleId] || null
    $: currentBible = currentBibleData?.bibleData?.data || null
    $: books = currentBible?.books || null
    $: chapters = currentBibleData?.bookData?.data?.chapters || null
    // $: verses = currentBibleData?.chapterData?.data?.verses || null
    $: verses = currentBibleData?.chapterData?.data?.verses?.map((a) => ({ ...a, text: currentBibleData?.chapterData?.getVerse(a.number).getHTML() || "" })) || null

    // category color / abbreviation data
    $: booksData = currentBibleData?.bibleData?.getBooksData() || []

    // Check if any translation in collection supports splitting for verses
    function checkCollectionSplitSupport(): { [verseNumber: number]: number } {
        if (!isCollection || !$scriptureSettings.splitLongVerses || !verses) return {}

        const splitCounts: { [verseNumber: number]: number } = {}

        activeScriptures.forEach((scriptureId) => {
            const chapterData = data[scriptureId]?.chapterData
            if (!chapterData) return

            verses.forEach((verse) => {
                try {
                    const verseObj = chapterData.getVerse(verse.number)
                    const fullText = verseObj.getHTML() || verseObj?.data?.text || ""
                    if (!fullText) return

                    const splitParts = splitText(fullText, splitChars, splitTolerance)
                    if (splitParts.length > 1) {
                        splitCounts[verse.number] = Math.max(splitCounts[verse.number] || 0, splitParts.length)
                    }
                } catch {}
            })
        })

        return splitCounts
    }

    // Extract values to ensure proper reactivity
    $: splitChars = Number($scriptureSettings.longVersesChars || 100)
    $: splitTolerance = Number($scriptureSettings.longVersesTolerance || 0)
    $: splitEnabled = $scriptureSettings.splitLongVerses

    let collectionSplitCounts: { [verseNumber: number]: number } = {}
    $: collectionSplitCounts = isCollection && splitEnabled ? checkCollectionSplitSupport() : {}

    let splittedVerses: (Verse & { id: string })[] = []
    $: splittedVerses = updateSplitted(verses, $scriptureSettings, collectionSplitCounts)

    let apiError = false

    async function loadScripture(id: string) {
        apiError = false

        if (!id) return
        if (data[id]) {
            openBook()
            return
        }

        try {
            const jsonBible = await loadJsonBible(id)
            if (!jsonBible) return

            data[id] = { bibleData: jsonBible }
        } catch (err) {
            console.error(err)
            if (isApi) apiError = true
            return
        }

        openBook()
    }

    // WIP similar to getSplittedVerses in scripture.ts
    function updateSplitted(verses: Verse[] | null, _updater: any, collectionSplitCounts: { [verseNumber: number]: number } = {}) {
        if (!verses) return []
        if (!$scriptureSettings.splitLongVerses) return verses.map((verse) => ({ ...verse, id: (verse.number || "").toString() + (verse.endNumber ? "-" + verse.endNumber : "") }))

        const newVerses: (Verse & { id: string })[] = []
        verses.forEach((verse) => {
            const sanitizedVerse = sanitizeVerseText(verse.text)
            const newVerseStrings = splitText(sanitizedVerse, splitChars, splitTolerance)
            const end = verse.endNumber ? `-${verse.endNumber}` : ""
            const numParts = Math.max(newVerseStrings.length, collectionSplitCounts[verse.number] || 0)

            if (numParts > 1) {
                for (let i = 0; i < numParts; i++) {
                    const text = newVerseStrings[i] || (i === 0 ? newVerseStrings[0] || verse.text : "")
                    newVerses.push({ ...verse, id: `${verse.number}_${i + 1}${end}`, text })
                }
            } else {
                newVerses.push({ ...verse, id: `${verse.number}${end}`, text: newVerseStrings[0] || verse.text })
            }
        })

        return newVerses
    }

    function buildVerseLabel(id: number, subverse: number, endNumber: number, showSuffix: boolean) {
        const baseVisible = !subverse || subverse === 1 || showSuffix
        const base = baseVisible ? `${id}${endNumber ? "-" + endNumber : ""}` : ""
        const suffix = showSuffix && subverse ? getVersePartLetter(subverse) : ""
        return { base, suffix }
    }

    function toggleChapter(e: any, id: string) {
        if (e.ctrlKey || e.metaKey) {
            if (activeReference.chapters?.find((cid) => cid?.toString() === id)) {
                // remove chapter
                const newChapters = activeReference.chapters.filter((cid) => cid.toString() !== id)
                const newVerses = activeReference.verses.filter((_, i) => i < newChapters.length)
                openChapter(newChapters, newVerses)
            } else {
                // add chapter
                openChapter([...activeReference.chapters, id], [...activeReference.verses, []])
            }
        } else openChapter([id])
    }

    let navigationId = 0

    let pendingBookId: string | null = null
    let pendingBookPromise: any | null = null

    let pendingChapterId: string | null = null
    let pendingChapterPromise: any | null = null

    async function openBook(bookNumber?: number | string, chapterNumbers?: (number | string)[], verseNumbers?: (number | string)[][], navId?: number): Promise<boolean> {
        const currentNavId = navId ?? ++navigationId

        const targetBookNumber = bookNumber ?? activeReference.book ?? 1

        const currentData = data[previewBibleId]?.bibleData
        if (!currentData) return false

        // remove current data so loading shows again
        delete data[previewBibleId].bookData
        delete data[previewBibleId].chapterData
        delete data[previewBibleId].verseData
        data = data

        // load new data
        const bookId = `${previewBibleId}_${targetBookNumber}`
        try {
            if (pendingBookId !== bookId) {
                pendingBookId = bookId
                pendingBookPromise = currentData.getBook(targetBookNumber)
            }
            data[previewBibleId].bookData = await pendingBookPromise
        } catch (err) {
            console.error(err)
            return false
        }

        if (currentNavId !== navigationId) return false

        // reset chapter and verse when changing book
        if (bookNumber && !chapterNumbers) activeReference.chapters = []
        if (bookNumber && !verseNumbers) activeReference.verses = []
        activeReference.book = targetBookNumber

        return await openChapter(chapterNumbers, verseNumbers, currentNavId)
    }

    async function openChapter(chapterNumbers?: (number | string)[], verseNumbers?: (number | string)[][], navId?: number): Promise<boolean> {
        const currentNavId = navId ?? ++navigationId
        const targetChapterNumbers = chapterNumbers?.length ? chapterNumbers : activeReference.chapters?.length ? activeReference.chapters : [1]
        const currentData = data[previewBibleId]?.bookData
        if (!currentData) return false

        // remove current data so loading shows again
        delete data[previewBibleId].chapterData
        delete data[previewBibleId].verseData
        data = data

        // load new data
        // NOTE: if chapter is not a number it does not work
        const chapterNumber = Number(targetChapterNumbers[targetChapterNumbers.length - 1])

        const chapterId = `${previewBibleId}_${activeReference.book}_${chapterNumber}`
        try {
            if (pendingChapterId !== chapterId) {
                pendingChapterId = chapterId
                pendingChapterPromise = currentData.getChapter(chapterNumber)
            }
            data[previewBibleId].chapterData = await pendingChapterPromise
        } catch (err) {
            console.error(err)
            return false
        }

        if (currentNavId !== navigationId) return false

        // reset verse when changing chapter
        if (chapterNumbers && !verseNumbers) activeReference.verses = []
        activeReference.chapters = targetChapterNumbers

        openVerse(verseNumbers)
        return true
    }

    let playWhenLoaded = false
    async function openVerse(verseNumbers?: (number | string)[][]) {
        verseNumbers = verseNumbers?.length ? verseNumbers : activeReference.verses.length ? activeReference.verses : [[1]]
        activeReference.verses = verseNumbers

        const currentData = data[previewBibleId]?.chapterData
        if (!currentData) return

        // load new data
        try {
            data[previewBibleId].verseData = currentData.getVerses(verseNumbers.map(Number))
        } catch {
            // failed to load
            return
        }

        // newToast(translateText("toast.verse_undefined").replace("{}", verse))

        if (playWhenLoaded) setTimeout(tocarOVersiculo)
        playWhenLoaded = false
    }

    // update active reference
    $: if (activeReference.verses[0]?.length && activeReference.book !== null) {
        activeScripture.set({
            id: previewBibleId,
            reference: {
                book: activeReference.book,
                chapters: activeReference.chapters,
                verses: activeReference.verses
            }
        })
    }

    // WIP move this?
    // select book & chapter when opening bible show reference
    $: if ($openScripture) setTimeout(openReference, 200)
    function openReference() {
        if ($openScripture?.book === undefined) {
            openScripture.set(null)
            return
        }

        if ($openScripture.play) playWhenLoaded = true

        let verses = $openScripture.verses
        if (!Array.isArray(verses)) verses = [[1]]
        if (!Array.isArray(verses[0])) verses = [verses]

        // AliancaShow (revisao 30/nov): o andar descarta o passo enquanto $openScripture existe; se o openBook lancar, as setas
        // ficariam paradas caladas pelo resto do culto. Sempre solta.
        try {
            openBook(Number($openScripture.book), [$openScripture.chapter], verses)
        } finally {
            openScripture.set(null)
        }
    }

    /// HISTORY ///

    let historyOpened = false
    $: currentHistory = clone($scriptureHistory).reverse()
    $: sameHistoryVersions = currentHistory.map((a) => a.version).every((v, _i, arr) => v === arr[0])

    function openHistoryEntry(item) {
        let targetTabId = item.tabId
        if (!$scriptures[targetTabId]) targetTabId = item.id
        if (!$scriptures[targetTabId]) return // tab no longer exists

        const isOpen = targetTabId === activeScriptureId
        // if (isOpen) {
        //     openBook(item.book, [item.chapter], [item.verse])
        //     playWhenLoaded = true
        //     return
        // }

        // switch the drawer tab
        if (!isOpen) setDrawerTabData("scripture", targetTabId)

        // navigate (once loaded)
        // Preparar F6: abrir uma referência do histórico não vai para o ar
        openScripture.set({ book: item.book, chapter: item.chapter, verses: item.verse, play: !gavetaNaoToca() })
    }

    /// AUTOSCROLL ///

    let booksScrollElem: HTMLElement | undefined
    let chaptersScrollElem: HTMLElement | undefined
    let versesScrollElem: HTMLElement | undefined
    $: if (activeScriptureId && activeReference.book) setTimeout(() => scrollToActive(booksScrollElem))
    $: if (activeScriptureId && activeReference.chapters.length) setTimeout(() => scrollToActive(chaptersScrollElem))
    $: if (activeScriptureId && activeReference.verses[0]?.length) setTimeout(() => scrollToActive(versesScrollElem))
    function scrollToActive(scrollElem) {
        if (!scrollElem || isSelected) return

        let selectedElemTop = scrollElem.querySelector(".isActive")?.offsetTop || 0

        // don't scroll if elem is in view
        let visibleElemPos = selectedElemTop - scrollElem.scrollTop
        if (visibleElemPos > 0 && visibleElemPos < scrollElem.offsetHeight) return

        scrollElem.scrollTo(0, Math.max(0, selectedElemTop - 70))
    }

    /// SELECTION ///

    onMount(() => selected.set({ id: "scripture", data: [] }))

    let previousSelection: (number | string)[] = []
    let isSelected = false
    let selectedTimeout: NodeJS.Timeout | null = null
    function updateVersesSelection(e: any, verseNumber: string, isClick: boolean = false) {
        const selectedVerses = clone(activeReference.verses)

        if (isClick) {
            if (previousSelection?.find((a) => a.toString() === verseNumber)) {
                return [[verseNumber]]
            }
            return selectedVerses
        }

        previousSelection = clone(selectedVerses[selectedVerses.length - 1]) || []

        isSelected = true
        if (selectedTimeout) clearTimeout(selectedTimeout)
        selectedTimeout = setTimeout(() => (isSelected = false), 100)

        const keys = e.ctrlKey || e.metaKey || e.shiftKey
        if (keys || !selectedVerses[selectedVerses.length - 1]?.find((a) => a && (a.toString() === verseNumber || a === getVerseId(verseNumber)))) {
            selectedVerses[selectedVerses.length - 1] = scriptureRangeSelect(e, selectedVerses[selectedVerses.length - 1], verseNumber, splittedVerses)

            // Remove plain verse IDs if split versions exist (e.g., remove "1" if "1_1", "1_2" are present)
            const currentSelection = selectedVerses[selectedVerses.length - 1]
            const splitVerseIds = currentSelection.filter((id) => id.toString().includes("_"))
            if (splitVerseIds.length > 0) {
                const baseIdsToRemove = new Set(splitVerseIds.map((id) => id.toString().split("_")[0]))
                selectedVerses[selectedVerses.length - 1] = currentSelection.filter((id) => {
                    const idStr = id.toString()
                    return idStr.includes("_") || !baseIdsToRemove.has(idStr)
                })
            }

            // deselecting a verse
            if (!selectedVerses[selectedVerses.length - 1]?.find((id) => id.toString() === verseNumber)) {
                previousSelection = clone(selectedVerses[selectedVerses.length - 1]) || []
            }
        }

        // drop action (create slide/show from drag&drop)
        selected.set({ id: "scripture", data: [] })

        return selectedVerses

        function getVerseId(verseRef: number | string) {
            if (!verseRef) return 1
            return Number(verseRef.toString().split("_")[0])
        }
    }

    $: if ($activeTriggerFunction === "scripture_selectAll") selectAllVerses()
    function selectAllVerses() {
        if (!splittedVerses) return

        openVerse([splittedVerses.map((a) => a.id)])

        // update
        setTimeout(() => (activeReference = activeReference))
    }

    /// SEARCH ///

    // Leva J (culto 13/dez): "Jo" virava "Jó " DENTRO do campo (a json-bible autocompletava e este arquivo escrevia o `autocompleted` de volta,
    // travando a digitacao por 1,5 s) e "João" nao se escrevia letra a letra. Agora o campo NUNCA e reescrito enquanto se digita: a conta
    // (aliancaBibliaLivrosLogica) da as linhas da lista e a referencia que abre. So a escolha do operador (clique, ↑↓ + Enter, Tab) troca o campo.
    // Leva K (MENUS-BIBLIA-desenho, rodada 2): a faixa de 32 px sai. A lista fica logo ABAIXO do campo (ancorada na .buscaCaixa), so com opcoes:
    // a 1a vem destacada, com o selo "Enter". Enter numa linha de livro so escreve no campo; Enter na referencia resolvida segue para a guarda
    // do Enter (roteiro; Ctrl+Enter, ar). Erro de digitacao: nenhuma linha. A linha laranja "Nada foi enviado" so aparece depois de um Enter
    // recusado, ate a proxima tecla.
    let chavesDosLivros: ChavesDoLivro[] = []
    let chavesDe = ""
    $: atualizarChaves(books, $customScriptureBooks[previewBibleId], previewBibleId)
    // uma vez por Biblia (o `books` e reavaliado a cada `data = data` do abrir livro/capitulo; refazer aqui zerava o destaque da lista)
    function atualizarChaves(livros: typeof books, nomes: string[] | undefined, id: string) {
        const assinatura = `${id}|${livros?.length || 0}|${livros?.[0]?.name || ""}|${JSON.stringify(nomes || [])}`
        if (assinatura === chavesDe) return
        chavesDe = assinatura
        chavesDosLivros = montarChaves(
            livros as any,
            (livros || []).map((_, i) => nomes?.[i])
        )
    }

    let busca: Busca = { tipo: "vazio" }
    let destaque = 0
    let compondo = false
    let textoVisto = ""
    /** o motivo do ultimo Enter recusado: a linha laranja, ate a proxima tecla */
    let avisoDoEnter = ""
    /** o texto para o qual a lista foi fechada (Esc, ou depois de um Enter aceito): reabre quando o texto muda */
    let fechadaPara: string | null = null
    let linhas: LinhaDaLista[] = []
    $: recalcular(searchValue || "", chavesDosLivros, compondo)
    function recalcular(texto: string, chaves: ChavesDoLivro[], emComposicao: boolean) {
        // tecla morta (ABNT2 "~" + "a"): durante a composicao a lista fica como estava
        if (emComposicao) return
        if (texto !== textoVisto) {
            textoVisto = texto
            avisoDoEnter = ""
            if (fechadaPara !== null && fechadaPara !== texto) fechadaPara = null
        }
        busca = interpretarBusca(texto, chaves)
        linhas = linhasDaLista(busca, chaves, texto)
        destaque = 0
        if (busca.tipo === "livro") referenceSearch(busca)
    }
    $: linhasVisiveis = fechadaPara === null ? linhas : []

    // a lista so existe com o foco no campo e o campo com texto (o Scripture so esta montado com a aba Biblia aberta)
    let campoFocado = false
    function foco(e: FocusEvent) {
        if (!(e.target instanceof HTMLElement) || !e.target.classList.contains("drawer_search")) return
        campoFocado = e.type === "focusin"
    }
    $: listaAberta = campoFocado && !!(searchValue || "").trim() && (linhasVisiveis.length > 0 || !!avisoDoEnter)

    let listaElem: HTMLElement | null = null
    function campoDaBusca(): HTMLInputElement | null {
        return document.querySelector("input.drawer_search")
    }
    // acessibilidade: o campo diz se a lista esta aberta e qual opcao esta destacada
    $: marcarCampo(listaAberta, destaque, linhasVisiveis.length)
    function marcarCampo(aberta: boolean, i: number, n: number) {
        const campo = campoDaBusca()
        if (!campo) return
        campo.setAttribute("aria-controls", "sugestoesBiblia")
        campo.setAttribute("aria-expanded", String(aberta))
        if (aberta && n && i >= 0 && i < n) campo.setAttribute("aria-activedescendant", "sugestaoBiblia" + i)
        else campo.removeAttribute("aria-activedescendant")
    }
    onMount(() => () => {
        const campo = campoDaBusca()
        for (const a of ["aria-controls", "aria-expanded", "aria-activedescendant"]) campo?.removeAttribute(a)
    })

    /**
     * A lista mora no Scripture (dono da logica) mas o no vai para dentro da .buscaCaixa do cabecalho (position: relative): 6 px abaixo do
     * campo, alinhada pela direita. Sem a caixa (cabecalho mudou) a lista nao aparece e grita: nada de lista solta no meio da tela.
     */
    function ancorar(no: HTMLElement) {
        let vivo = true
        const levar = () => {
            const caixa = campoDaBusca()?.closest(".buscaCaixa")
            if (caixa) caixa.appendChild(no)
            return !!caixa
        }
        // o cabecalho pode entrar no documento depois desta montagem: tenta de novo uma vez, na proxima tarefa
        if (!levar())
            setTimeout(() => {
                if (!vivo || levar()) return
                falhaAlta("biblia-lista-sem-caixa", "a lista da busca da Bíblia não achou a caixa do campo (.buscaCaixa): ela não vai aparecer")
                no.remove()
            })
        return {
            destroy: () => {
                vivo = false
                no.remove()
            }
        }
    }
    // revisao (A1): a lista abre SEMPRE para baixo, como o .pop do mesmo painel (AliancaBibliotecaPainel: "para cima saia do painel
    // (overflow: hidden) e sumia atras dos slides"). Painel baixo: a lista encolhe ate o fim do PAINEL (nao da janela) e rola por dentro
    let alturaMax: number | null = null
    $: if (listaAberta) medirEspaco()
    function medirEspaco() {
        const campo = campoDaBusca()
        const caixa = campo?.getBoundingClientRect()
        const painel = campo?.closest(".painelBib")?.getBoundingClientRect()
        alturaMax = caixa && painel ? Math.max(40, Math.floor(painel.bottom - caixa.bottom - 6 - 8)) : null
    }

    async function escolher(linha: LinhaDaLista) {
        const novo = linha.texto
        searchValue = novo
        await tick()
        const campo = campoDaBusca()
        if (!campo) return
        campo.focus()
        campo.setSelectionRange(novo.length, novo.length)
    }
    async function mostrarDestaque() {
        await tick()
        listaElem?.querySelector('[role="option"][aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" })
    }
    function parar(e: Event) {
        e.preventDefault()
        e.stopImmediatePropagation()
    }
    const SO_MODIFICADOR = ["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock"]
    // Captura no window: o campo mora no AliancaBibliotecaPainel e o Esc do shortcuts.ts tiraria o foco antes do ouvinte comum deste arquivo
    function teclaDaFaixa(e: KeyboardEvent) {
        const campo = campoDaBusca()
        if (!campo || e.target !== campo) return
        if (e.isComposing || e.keyCode === 229) return
        // a linha "Nada foi enviado" vale ate a proxima tecla (o Enter recusado de novo a poe de volta, no keydown comum)
        if (avisoDoEnter && !SO_MODIFICADOR.includes(e.key)) avisoDoEnter = ""
        const opcoes = linhasVisiveis
        const linha = destaque >= 0 ? opcoes[destaque] : undefined
        // revisao G2: Enter com QUALQUER modificador (Ctrl, Shift, Alt) e destaque numa linha de livro: so escolhe, nao manda nada
        if (e.key === "Enter" && linha?.acao === "escolher") {
            parar(e)
            escolher(linha)
            return
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if ((e.key === "ArrowDown" || e.key === "ArrowUp") && opcoes.length) {
            parar(e)
            const n = opcoes.length
            destaque = e.key === "ArrowDown" ? (destaque + 1) % n : destaque <= 0 ? n - 1 : destaque - 1
            mostrarDestaque()
            return
        }
        // Tab numa linha de livro escolhe; na referencia resolvida o Enter segue (guarda, roteiro / ar) e o Tab sai do campo
        if (e.key === "Tab" && !e.shiftKey && linha?.acao === "escolher") {
            parar(e)
            escolher(linha)
            return
        }
        if (e.key === "Escape" && (opcoes.length || avisoDoEnter)) {
            parar(e)
            fechadaPara = searchValue || ""
            avisoDoEnter = ""
        }
    }
    function composicao(e: CompositionEvent) {
        if (!(e.target instanceof HTMLElement) || !e.target.classList.contains("drawer_search")) return
        compondo = e.type === "compositionstart"
    }
    onMount(() => {
        window.addEventListener("keydown", teclaDaFaixa, true)
        window.addEventListener("compositionstart", composicao, true)
        window.addEventListener("compositionend", composicao, true)
        window.addEventListener("focusin", foco, true)
        window.addEventListener("focusout", foco, true)
        campoFocado = document.activeElement === campoDaBusca()
        return () => {
            window.removeEventListener("keydown", teclaDaFaixa, true)
            window.removeEventListener("compositionstart", composicao, true)
            window.removeEventListener("compositionend", composicao, true)
            window.removeEventListener("focusin", foco, true)
            window.removeEventListener("focusout", foco, true)
        }
    })

    /** o Enter / Ctrl+Enter da busca so manda o que o campo diz, ja aberto (senao a selecao ANTERIOR ia ao roteiro ou ao ar). Devolve o motivo da recusa */
    /** o que o Enter vai mandar de fato: o activeScripture (o bibliaNoRoteiro e o playScripture leem o store, nao a tela) */
    function selecaoQueVai() {
        const vai = $activeScripture
        if (!vai?.reference || vai.id !== previewBibleId) return { book: null, chapters: [], verses: [] }
        return { book: vai.reference.book ?? null, chapters: vai.reference.chapters || [], verses: vai.reference.verses || [] }
    }
    function recusaDoEnter(): string | null {
        // fumaca t38: confere a selecao que VAI (o store), nao so a da tela; se forem diferentes do que a faixa diz que abre, recusa alto
        const veredito = podeUsarOEnter(busca, selecaoQueVai(), { abrindo: abrindo > 0, bibliaCarregando: !books?.length })
        if (!veredito.pode) {
            if (veredito.reabrir) referenceSearch(busca)
            return veredito.motivo
        }
        if (busca.tipo === "livro" && busca.alvo && !busca.alvo.multiplo && busca.alvo.trechos.length) {
            // revisao G1 (rede para Biblia de API, que nao traz os capitulos): a json-bible abre o capitulo 1 com o numero pedido quando o capitulo nao existe
            const pedido = busca.alvo.trechos[0].capitulo
            const carregado = currentBibleData?.chapterData?.data?.number
            if (carregado !== undefined && carregado !== null && Number(carregado) !== pedido) return `${busca.alvo.mostrar} não tem o capítulo ${pedido} nesta Bíblia. Nada foi enviado.`
            // o versiculo pedido existe no capitulo aberto? (a biblioteca nao recusa: cairia num slide vazio)
            if (busca.alvo.trechos[0].numeros.length && verses?.length) {
                const tem = (v: number) => verses!.some((x: any) => Number(x.number) === v || (x.endNumber && v > Number(x.number) && v <= Number(x.endNumber)))
                const falta = busca.alvo.trechos[0].numeros.find((v) => !tem(v))
                if (falta) return `${busca.alvo.mostrar} ${pedido} não tem o versículo ${falta}. Nada foi enviado.`
            }
        }
        return null
    }

    let selectAllTimeout: NodeJS.Timeout | null = null

    let currentSearchId = 0
    /** o referenceSearch em curso (0 = nenhum): o Enter diz "Ainda abrindo" so quando e verdade */
    let abrindo = 0
    async function referenceSearch(b: Busca) {
        const searchId = ++currentSearchId
        abrindo = searchId
        try {
            await abrirDaBusca(b, searchId)
        } finally {
            if (abrindo === searchId) abrindo = 0
        }
    }
    async function abrirDaBusca(b: Busca, searchId: number) {
        if (selectAllTimeout) clearTimeout(selectAllTimeout)
        // fumaca t38 (14/dez): este caminho comeca DENTRO da rodada dos `$:` (o `$: recalcular`). No mesmo capitulo ("jo 3 1" → "jo 3 16")
        // o openVerse gravava activeReference.verses sem nenhum await antes, e no Svelte 3 essa atribuicao nao refaz o `$:` (declarado antes)
        // que copia a selecao para o activeScripture: a tela marcava o 16 e o roteiro/ar recebia o "selecionar tudo" do "jo 3".
        // Esperar o tick joga o abrir numa rodada nova (aliancaBibliaFlushLogica.test.ts prova o mecanismo).
        await tick()
        if (searchId !== currentSearchId) return
        if (b.tipo !== "livro" || !b.alvo || !currentBibleData?.bibleData) return
        const alvo = b.alvo

        if (alvo.multiplo) {
            // o nome e o da Biblia (a json-bible acha o livro pelo nome exato); o rotulo nao volta mais para o campo
            const multiReference = await parseMultiChapterReference(alvo.canonico)
            if (searchId !== currentSearchId || !multiReference) return
            await openBook(multiReference.bookNumber, multiReference.chapters, multiReference.verses)
            return
        }

        const trecho = alvo.trechos[0]
        const result = { book: alvo.livro, chapter: trecho?.capitulo || 0, verses: trecho?.numeros || [] }

        const bookChanged = result.book.toString() !== activeReference.book?.toString()
        // varios capitulos abertos (Ctrl+clique ou referencia multipla) e agora um so: tambem e troca
        const chapterChanged = !!result.chapter && (activeReference.chapters.length !== 1 || result.chapter.toString() !== activeReference.chapters[0]?.toString())

        let newVerses: (number | string)[][] | undefined = undefined
        if (result.verses.length) {
            // revisao M1: Biblia importada (Beblia, OpenSong) traz o numero do versiculo em texto
            newVerses = !bookChanged && !chapterChanged && splittedVerses ? [splittedVerses.filter((a) => result.verses.includes(Number(a.number))).map((a) => a.id)] : [result.verses]
        }

        let success = true
        if (bookChanged) {
            success = await openBook(result.book, result.chapter ? [result.chapter] : undefined, newVerses)
        } else if (chapterChanged) {
            success = await openChapter([result.chapter], newVerses)
        } else if (result.chapter) {
            // Same book and chapter
            if (newVerses) openVerse(newVerses)
        }

        if (searchId !== currentSearchId || !success) return

        // revisao G1: capitulo que a Biblia nao tem (API) abre o 1 com o numero pedido: a faixa diz, e o Enter recusa (recusaDoEnter)
        const carregado = currentBibleData?.chapterData?.data?.number
        // (leva K: sem aviso enquanto se digita; o Enter recusa com o motivo, recusaDoEnter)
        if (result.chapter && carregado !== undefined && carregado !== null && Number(carregado) !== result.chapter) return

        if (result.chapter && !newVerses) {
            selectAllTimeout = setTimeout(selectAllVerses)
        }
    }

    type MultiReference = {
        bookNumber: number
        referenceLabel: string
        chapters: (number | string)[]
        verses: (number | string)[][]
    }

    // Parse references like "Genesis 1:1-12;2:1-10" into discrete chapter/verse selections.
    async function parseMultiChapterReference(value: string): Promise<MultiReference | null> {
        const bibleData = currentBibleData?.bibleData
        if (!bibleData) return null

        const sanitizedValue = value?.replace(/\s+/g, " ").trim()
        if (!sanitizedValue) return null

        const rawSegments = sanitizedValue
            .split(";")
            .map((segment) => segment.trim())
            .filter(Boolean)
        const segmentsToProcess = rawSegments.length ? rawSegments : [sanitizedValue]

        const firstSegment = segmentsToProcess[0]
        let baseResult = bibleData.bookSearch(firstSegment)
        if (!baseResult?.book && firstSegment.includes("-")) {
            const fallbackTarget = firstSegment.split("-")[0]?.trim()
            if (fallbackTarget) baseResult = bibleData.bookSearch(fallbackTarget)
        }
        if (!baseResult?.book) return null

        const bookNumber = Number(baseResult.book)
        const canonicalBookName = books?.find((book) => Number(book.number) === bookNumber)?.name || firstSegment

        const resolvedSegments: string[] = []
        for (let i = 0; i < segmentsToProcess.length; i++) {
            const rawSegment = segmentsToProcess[i]
            const normalizedSegment = normalizeSegment(rawSegment, canonicalBookName, bookNumber, bibleData)
            const expandedSegments = await expandCrossChapterSegment(normalizedSegment, canonicalBookName, bookNumber, bibleData)
            resolvedSegments.push(...expandedSegments)
        }

        const hasExplicitSplit = rawSegments.length > 1
        if (!hasExplicitSplit && resolvedSegments.length <= 1) return null

        const chapters: (number | string)[] = []
        const verses: (number | string)[][] = []
        for (const segment of resolvedSegments) {
            const parsed = bibleData.bookSearch(segment)
            if (!parsed?.chapter) return null

            const chapterNumber = Number(parsed.chapter)
            const verseList = parsed.verses?.length ? parsed.verses : await getEntireChapterVerses(bookNumber, chapterNumber, bibleData)
            if (!verseList?.length) return null

            chapters.push(chapterNumber)
            verses.push(verseList)
        }

        return {
            bookNumber,
            referenceLabel: buildReferenceLabel(canonicalBookName, resolvedSegments),
            chapters,
            verses
        }
    }

    // Ensure a reference chunk includes the book name so bookSearch can resolve it reliably.
    function normalizeSegment(segment: string, bookName: string, bookNumber: number, bibleData: any) {
        const trimmed = segment?.trim()
        if (!trimmed) return bookName

        const attempt = bibleData.bookSearch(trimmed)
        if (attempt?.book === bookNumber) return trimmed

        return `${bookName} ${trimmed}`.replace(/\s+/g, " ").trim()
    }

    // Break a cross-chapter span (e.g. "1:1-2:10") into per-chapter segments.
    async function expandCrossChapterSegment(segment: string, bookName: string, bookNumber: number, bibleData: any) {
        const escapedBook = escapeRegExp(bookName)
        const remainder = segment.replace(new RegExp(`^${escapedBook}\\s*`, "i"), "").trim()
        const multiChapterMatch = remainder.match(/^(\d+):(\d+)\s*-\s*(\d+):(\d+)/)
        if (!multiChapterMatch) return [segment]

        const [_, startChapterStr, startVerseStr, endChapterStr, endVerseStr] = multiChapterMatch
        const startChapter = Number(startChapterStr)
        const startVerse = Number(startVerseStr)
        const endChapter = Number(endChapterStr)
        const endVerse = Number(endVerseStr)
        if (!startChapter || !endChapter || startChapter === endChapter) return [segment]

        const expanded: string[] = []
        for (let chapter = startChapter; chapter <= endChapter; chapter++) {
            const chapterStart = chapter === startChapter ? startVerse : 1
            const chapterEnd = chapter === endChapter ? endVerse : await getChapterLastVerse(bookNumber, chapter, bibleData)
            if (!chapterEnd) return [segment]
            expanded.push(`${bookName} ${chapter}:${chapterStart}-${chapterEnd}`)
        }

        return expanded
    }

    // Get the final verse number for a chapter so we can include the whole section when needed.
    async function getChapterLastVerse(bookNumber: number, chapterNumber: number, bibleData: any) {
        try {
            const bookData = await bibleData.getBook(bookNumber)
            const chapterData = await bookData.getChapter(chapterNumber)
            const verseEntries = chapterData?.data?.verses || []
            return Number(verseEntries[verseEntries.length - 1]?.number || verseEntries.length || 0)
        } catch (err) {
            console.error(err)
            return 0
        }
    }

    // Return every verse index for a chapter when no explicit range was provided.
    async function getEntireChapterVerses(bookNumber: number, chapterNumber: number, bibleData: any) {
        try {
            const bookData = await bibleData.getBook(bookNumber)
            const chapterData = await bookData.getChapter(chapterNumber)
            return (chapterData?.data?.verses || []).map((verse) => Number(verse.number)).filter(Boolean)
        } catch (err) {
            console.error(err)
            return []
        }
    }

    // Format the combined reference so the UI shows "Book 1:1-12 ; 2:1-10".
    function buildReferenceLabel(bookName: string, segments: string[]) {
        const escapedBook = escapeRegExp(bookName)
        const bookRegex = new RegExp(`^${escapedBook}\\s*`, "i")
        const [firstSegment, ...rest] = segments
        const firstLabel = firstSegment.replace(bookRegex, "").trim() || firstSegment
        const restLabels = rest.map((segment) => segment.replace(bookRegex, "").trim())
        const suffix = restLabels.length ? restLabels.map((label) => ` ; ${label}`).join("") : ""
        return `${bookName} ${firstLabel}${suffix}`.trim()
    }

    // Escape user-facing book names before building regular expressions.
    function escapeRegExp(value: string) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    }

    let contentSearchFieldActive = false
    let contentSearchValue = ""
    let contentSearchResults: VerseReference[] | null = null

    // auto search when char length is 5 or longer
    function searchValueChanged(e: any) {
        contentSearchValue = e.target?.value || ""
        if (contentSearchValue.length < 5) {
            contentSearchResults = null
            return
        }

        searchInBible()
    }

    async function searchInBible() {
        if (contentSearchValue.length < 3) {
            contentSearchResults = null
            return
        }

        try {
            const result = await currentBibleData?.bibleData?.textSearch(contentSearchValue)
            if (!result) return

            contentSearchResults = result
        } catch (err) {
            console.error(err)
        }
    }

    // reset if another reference is loaded
    $: if (activeReference) resetContentSearch()
    function resetContentSearch() {
        contentSearchValue = ""
        contentSearchResults = null
        contentSearchFieldActive = false
    }

    /// KEYBOARD SHORTCUTS ///

    function mouseup(e: any) {
        if (e.target.closest(".drawer")) return
        if (!contentSearchResults) resetContentSearch()
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            resetContentSearch()
            return
        }

        if (e.key === "Enter") {
            // revisao (A2): Enter que fecha uma composicao (IME, tecla morta) nao e envio: a busca ainda esta congelada e mandaria a anterior
            if (e.isComposing || e.keyCode === 229) return
            // Enter in search to add to project or play
            if (e.target?.closest(".search")) {
                // leva J (B1): nos dois sentidos do enterSwapped, texto ambiguo, errado ou ainda abrindo nao manda nada (antes ia a selecao anterior)
                const recusa = recusaDoEnter()
                if (recusa) {
                    e.preventDefault()
                    avisoDoEnter = recusa
                    // revisao B4: a lista fechada no Esc volta, com a linha da recusa
                    fechadaPara = null
                    return
                }
                // Enter aceito: a lista fecha ate o texto mudar (o foco fica no campo sem tapar os versiculos)
                fechadaPara = searchValue || ""
                const enterSwapped = $scriptureSettings.enterSwapped
                const ctrlKey = e.ctrlKey || e.metaKey
                if (enterSwapped ? !ctrlKey : ctrlKey) {
                    if (teclaIgnorada()) return
                    tocarDaGaveta()
                    ;(document.activeElement as any)?.blur()
                } else {
                    // AliancaShow (cabine 30/nov): o Enter da busca poe no roteiro, sem abrir (o createScriptureShow punha logo depois do item aberto, no Louvor)
                    // revisao M4: o foco so volta ao campo se nada mais o pegou (o seletor de bloco do roteiro, um aviso)
                    const searchElem = document.activeElement as HTMLElement | null
                    const devolverFoco = () => {
                        const agora = document.activeElement
                        if (searchElem && (!agora || agora === document.body || agora === searchElem)) searchElem.focus()
                    }
                    bibliaNoRoteiro().finally(devolverFoco)
                    setTimeout(devolverFoco)
                }
                return
            }

            // Ctrl+Enter to play
            if (e.target?.closest?.(".edit")) return
            if (e.ctrlKey || e.metaKey) {
                if (teclaIgnorada()) return
                tocarDaGaveta()
            }
            return
        }

        // assign chapter:verse divider when pressing arrow right
        if (e.key === "ArrowRight" && document.activeElement?.classList?.contains("search")) {
            if (searchValue.includes(" ") && searchValue.length > 3 && /\d/.test(searchValue) && !searchValue.includes(":")) {
                searchValue += ":"

                // move caret
                let searchInput: any = document.activeElement
                setTimeout(() => (searchInput.selectionStart = searchInput.selectionEnd = 100))
            }

            return
        }

        if (!e.ctrlKey && !e.metaKey) return

        // Ctrl+N Converts to show (shortcuts.ts)

        // Refresh
        if (e.key === "r") {
            if (!isActiveInOutput) return
            e.preventDefault()
            if (teclaIgnorada(e)) return
            tocarDaGaveta()
            return
        }

        // Toggle History
        if (e.key === "h") {
            e.preventDefault()
            historyOpened = !historyOpened
            return
        }

        // toggle Bible content search
        if (e.key === "b") {
            if (contentSearchFieldActive) resetContentSearch()
            else contentSearchFieldActive = true
            return
        }

        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
        if ($activeEdit.items.length) return

        // go to next/previous verse
        let left = e.key.includes("Left")
        // AliancaShow: no Preparar a selecao anda, mas nao re-toca no telao
        _moveSelection(left, teclaIgnorada(e))
    }

    /// MOVE SELECTION ///

    let chapterLengths: { [key: number]: number } = {}
    $: if ($activeTriggerFunction === "scripture_next") _moveSelection(false)
    $: if ($activeTriggerFunction === "scripture_previous") _moveSelection(true)
    async function _moveSelection(moveLeft: boolean, semTocar = false) {
        if (!activeReference.book) return
        // AliancaShow (revisao 30/nov): enquanto a Biblia monta o capitulo do "＋" (store emprestado com o capitulo inteiro), ou a gaveta
        // ainda volta ao versiculo do ar (openScripture pendente, curto e sem aviso), andar mandaria o capitulo inteiro ao telao. Todo andar
        // passa aqui (setas, remoto, botoes, scripture_next/previous): o passo e descartado, com aviso no maximo a cada 3 s.
        if (andarEmEspera() || $openScripture) return

        // WIP this seems like duplicated code
        // most of the time the code underneath is never run I think, but it's the main code

        // Check if we're dealing with split verses
        const currentVerses = sortScriptureSelection(activeReference.verses[0] || [])
        const currentVerseId = currentVerses[0]?.toString()
        const selectionCount = currentVerses.length
        if (currentVerseId && splittedVerses.length) {
            const currentIndex = splittedVerses.findIndex((v) => v.id === currentVerseId || getVerseIdParts(v.id).id === Number(currentVerseId))
            if (currentIndex !== -1) {
                // Navigate within split verses, maintaining selection count
                const newIndex = moveLeft ? currentIndex - selectionCount : currentIndex + selectionCount

                if (newIndex >= 0 && newIndex + selectionCount - 1 < splittedVerses.length) {
                    // Stay within current split verses range, select the same count
                    const newSelection: string[] = []
                    for (let i = 0; i < selectionCount; i++) {
                        newSelection.push(splittedVerses[newIndex + i].id)
                    }

                    await wait(1) // this fixes API next not changing selection
                    openVerse([newSelection])
                    if (isActiveInOutput && !semTocar) setTimeout(tocarOVersiculo)
                    return
                } else if (newIndex < 0 || newIndex + selectionCount - 1 >= splittedVerses.length) {
                    // Need to move to next/previous chapter or book
                    // Fall through to the regular moveSelection logic below
                }
            }
        }

        let versesCount = verses?.length || 0 // splittedVerses.length

        // get length from previous chapter when moving left from verse 1
        const normalizedVerses = (verses || []).map((v) => getVerseIdParts(v.number).id)
        const firstVerse = normalizedVerses[0]
        if (moveLeft && firstVerse === 1) {
            // get verses count from previous chapter
            const chapterNumber = activeReference.chapters[0]
            const prevChapterIndex = (chapters || []).findIndex((c) => c.number?.toString() === chapterNumber?.toString()) - 1
            const prevChapter = chapters?.[prevChapterIndex]
            versesCount = prevChapter ? prevChapter.verses.length || chapterLengths[Number(chapterNumber) - 1] : 0
        }

        const lengths = {
            book: books?.length || 0,
            chapters: chapters?.length || 0,
            verses: versesCount
        }

        const selection = {
            book: Number(activeReference.book),
            chapters: [Number(activeReference.chapters[0])],
            verses: sortScriptureSelection(activeReference.verses[0] || [])
        }

        // store
        if (lengths.verses) chapterLengths[selection.chapters[0]] = lengths.verses

        const newSelection = moveSelection(lengths, selection, moveLeft)

        openBook(newSelection.book, newSelection.chapters, [newSelection.verses])

        if (isActiveInOutput && !semTocar) setTimeout(tocarOVersiculo)
    }

    $: reference = getReference({ data, activeReference })
    function getReference(_updater: any) {
        const book = data[previewBibleId]?.bookData?.name || ""
        const referenceDivider = $scriptureSettings.referenceDivider || ":"
        const range = joinRange(sortScriptureSelection(activeReference.verses[0] || []))
        const reference = `${book} ${activeReference.chapters}${referenceDivider}${range}`
        return reference
    }

    // OFFSETS

    $: useOffset = Object.keys($scriptures[activeScriptureId]?.collection?.offsets || {}).length > 0
    function updateOffset(scriptureId: string, value: number) {
        const offsetId = `${scriptureId}-${activeReference.book}-${activeReference.chapters[0]}`

        scriptures.update((a) => {
            const collection = a[activeScriptureId]?.collection
            if (!collection) return a

            const currentOffsets = collection.offsets || {}
            const newOffsets = { ...currentOffsets, [offsetId]: value }
            a[activeScriptureId].collection!.offsets = newOffsets

            return a
        })
    }
    function getOffset(scriptureId: string, _updater: any = null) {
        const offsetId = `${scriptureId}-${activeReference.book}-${activeReference.chapters[0]}`

        const offsets = $scriptures[activeScriptureId]?.collection?.offsets || {}
        return offsets[offsetId] || 0
    }
</script>

<svelte:window on:keydown={keydown} on:mouseup={mouseup} />

<!-- leva K: a lista da busca, logo abaixo do campo (o no vai para a .buscaCaixa do cabecalho; nao ocupa lugar no fluxo) -->
<div class="sugestoesBiblia" style:max-height={alturaMax === null ? null : `min(${alturaMax}px, calc(6px + 6 * 28px + 6px + 2 * 20px))`} id="sugestoesBiblia" role="listbox" aria-label="Livros e referências" data-acao="sugestoes-biblia" hidden={!listaAberta} bind:this={listaElem} use:ancorar>
    {#if listaAberta}
        {#if avisoDoEnter}
            <div class="recusa" role="presentation">{avisoDoEnter}</div>
        {/if}
        {#each linhasVisiveis as linha, i (linha.acao + linha.opcao.numero + linha.rotulo)}
            <!-- mousedown|preventDefault: o clique nao tira o foco do campo. Clique na referencia resolvida so destaca (manda e o Enter) -->
            <div class="opcao" id="sugestaoBiblia{i}" role="option" tabindex="-1" aria-selected={i === destaque} data-livro={linha.opcao.numero} data-acao-linha={linha.acao} on:mousedown|preventDefault on:click={() => (linha.acao === "escolher" ? escolher(linha) : (destaque = i))} on:keydown={() => {}}>
                <span class="rotulo">{linha.rotulo}</span>
                {#if i === destaque}<span class="selo">Enter</span>{/if}
            </div>
        {/each}
    {/if}
</div>

<div class="scroll" style="flex: 1;overflow-y: auto;">
    <div class="main scripture">
        {#if !previewBibleId || $notFound.bible?.includes(previewBibleId) || !$scriptures[previewBibleId] || apiError}
            <Center faded>
                <T id="error.bible{apiError ? '_api' : ''}" />
            </Center>
        {:else if contentSearchResults !== null}
            {#if contentSearchResults.length}
                <div class="verses verseList">
                    {#each contentSearchResults as match}
                        <span
                            class="verse"
                            class:showAllText={$resized.rightPanelDrawer <= 5}
                            on:dblclick={() => {
                                openBook(match.book, [match.chapter], [[match.verse.number]])
                                playWhenLoaded = !gavetaNaoToca()
                            }}
                            data-title={formatBibleText(match.verse.text)}
                        >
                            <span style="width: 250px;text-align: start;color: var(--text);" class="v">{match.reference}</span>{@html formatBibleText(match.verse.text, true)}
                        </span>
                    {/each}
                </div>
            {:else}
                <Center faded>
                    <T id="empty.search" />
                </Center>
            {/if}
        {:else if historyOpened}
            {#if currentHistory.length}
                <div class="verses verseList">
                    {#each currentHistory as item}
                        <span class="verse" class:showAllText={$resized.rightPanelDrawer <= 5} on:dblclick={() => openHistoryEntry(item)} data-title={formatBibleText(item.text)}>
                            <span style="width: 250px;text-align: start;color: var(--text);{!sameHistoryVersions && item.version ? 'padding-left: 0;' : ''}" class="v">
                                {#if !sameHistoryVersions && item.version}<span class="v history-version">{getShortBibleName(item.version)}</span>{/if}
                                {item.reference}
                            </span>
                            {@html formatBibleText(item.text, true)}
                        </span>
                    {/each}
                </div>
            {:else}
                <Center faded>
                    <T id="empty.general" />
                </Center>
            {/if}
        {:else}
            <!-- LIST/GRID MODE -->
            <div class={$scriptureMode === "grid" ? "grid" : "list"}>
                <div class="books" bind:this={booksScrollElem} class:center={!books?.length}>
                    {#if books?.length}
                        {#key books}
                            {#each books as book, i}
                                {@const id = book.number?.toString()}
                                {@const color = booksData[i]?.category?.color || ""}
                                {@const name = $scriptureMode === "grid" ? booksData[i]?.abbreviation : $customScriptureBooks[previewBibleId]?.[i] || book.name}
                                {@const isActive = activeReference.book?.toString() === id}

                                <span {id} class={isApi || isCollection || !Object.values(defaultBibleBookNames).includes(book.name) ? "" : "context #bible_book_local"} class:isActive style="{color ? `border-${$scriptureMode === 'grid' ? 'bottom' : 'left'}: 2px solid ${color};` : ''}{$scriptureMode === 'grid' ? `border-radius: 2px;background-color: ${fadeColor(color, 0.15)};color: ${brightenDarkColor(color)};` : ''}" on:click={() => openBook(id)} role="none">
                                    {name}
                                </span>
                            {/each}
                        {/key}
                    {:else}
                        <Loader />
                    {/if}
                </div>
                <div class="content">
                    <!-- AliancaShow (revisao 30/nov, 3a): o botao direito no numero so guarda a marca do capitulo para o "＋ Adicionar ao roteiro"; nao abre o capitulo nem seleciona (FreeShow selecionava todos) -->
                    <div class="chapters context #scripture_chapter" on:contextmenu|capture={marcarCapitulo} bind:this={chaptersScrollElem} style="text-align: center;" class:center={!chapters?.length}>
                        {#if chapters?.length}
                            {#each chapters as chapter}
                                {@const id = chapter.number.toString()}
                                {@const isActive = activeReference.chapters?.find((cid) => cid?.toString() === id)}

                                <span {id} data-item class:isActive on:click={(e) => toggleChapter(e, id)} role="none">
                                    {chapter.number}
                                </span>
                            {/each}
                        {:else}
                            <Loader />
                        {/if}
                    </div>
                    <div class="verses context #scripture_verse" class:showFloatingButtons={$resized.rightPanelDrawer > 5 && splittedVerses.length > 10} bind:this={versesScrollElem} class:center={!splittedVerses.length}>
                        {#if isCollection && useOffset && splittedVerses.length}
                            <InputRow style="width: 100%;margin-bottom: 5px;">
                                {#each activeScriptures as scriptureId, i}
                                    {@const scripture = $scriptures[scriptureId]}
                                    <MaterialNumberInput label={scripture.name} value={getOffset(scriptureId, activeReference)} disabled={i === 0} min={-10} max={10} on:change={(e) => updateOffset(scriptureId, e.detail)} />
                                {/each}
                            </InputRow>
                        {/if}

                        {#if splittedVerses.length}
                            {#each splittedVerses as content}
                                {@const { id, subverse, endNumber } = getVerseIdParts(content.id)}
                                {@const showSplitSuffix = $scriptureSettings.splitLongVersesSuffix}
                                {@const showSuffixInPicker = $scriptureMode === "grid" || (isCollection && $scriptureSettings.showAllVersions) ? true : showSplitSuffix}
                                {@const verseLabel = buildVerseLabel(id, subverse, endNumber, showSuffixInPicker)}
                                {@const isActive = activeReference.verses[activeReference.verses.length - 1]?.find((vid) => vid.toString() === content.id || vid.toString() === id.toString())}
                                {@const text = formatBibleText(content.text, true) || (isCollection ? '<span style="opacity: 0.6; font-size: 0.85em; margin: 0; padding: 0;">~</span>' : "")}
                                {@const collectionVerses = $scriptureSettings.showAllVersions && isCollection && $scriptureMode !== "grid" ? getCollectionVerses(content.id, $scriptures) : []}

                                <!-- custom drag -->
                                <span
                                    id={content.id.toString()}
                                    class="verse"
                                    class:showAllText={$resized.rightPanelDrawer <= 5}
                                    class:isActive
                                    class:collection-verse={isCollection && $scriptureMode !== "grid"}
                                    data-title="{text}<br><br>{translateText('tooltip.scripture')}"
                                    draggable="true"
                                    on:mousedown={(e) => (cliqueVaiSerEngolido(e) ? null : openVerse(updateVersesSelection(e, content.id)))}
                                    on:click={(e) => openVerse(updateVersesSelection(e, content.id, true))}
                                    on:click={(e) => (!gavetaNaoToca() && isActiveInOutput && !e.ctrlKey && !e.metaKey ? tocarOVersiculo() : false)}
                                    on:dblclick={duploNoVersiculo}
                                    role="none"
                                >
                                    <span class="v" style={endNumber && subverse && showSuffixInPicker ? "width: 60px;" : ""}
                                        >{verseLabel.base}{#if verseLabel.suffix}<span style="padding: 0;color: var(--text);opacity: 0.5;font-size: 0.8em;">{verseLabel.suffix}</span>{/if}</span
                                    >

                                    {#if $scriptureMode !== "grid"}
                                        {#if isCollection && $scriptureSettings.showAllVersions}
                                            <!-- Show all versions for collections -->
                                            <div class="collection-versions">
                                                {#each collectionVerses as cv, cvIndex}
                                                    <div class="version-item" style="--version-color: {getVersionColor(cvIndex)}; --version-bg: {getVersionBgColor(cvIndex)}">
                                                        <span class="version-text">
                                                            <!-- && cv.text !== collectionVerses.reduce((acc, v) => acc + v.text, "") -->
                                                            {#if cv.isSplit}
                                                                <span style="opacity: 0.6; font-size: 0.85em; margin: 0; padding: 0;">~</span>
                                                            {/if}
                                                            {@html formatBibleText(cv.text, true)}
                                                        </span>
                                                    </div>
                                                {/each}
                                            </div>
                                        {:else}
                                            {@html text}
                                        {/if}
                                    {/if}
                                </span>
                            {/each}

                            {#if $scriptureMode !== "grid"}
                                {#if previewBibleData?.metadata?.copyright}
                                    <copy>{previewBibleData?.metadata?.copyright}</copy>
                                {/if}
                            {/if}
                        {:else}
                            <Loader />
                        {/if}
                    </div>
                </div>
            </div>
        {/if}
    </div>
</div>

{#if $scriptureMode !== "grid"}
    <FloatingInputs side="left">
        <span class="version" style={isCollection && $scriptureSettings.showAllVersions === false ? "padding-left: 0;" : ""}>
            {#if previewBibleData?.name}
                <!-- swap translation preview in collections -->
                {#if isCollection && $scriptureSettings.showAllVersions}
                    <!--  -->
                {:else if isCollection}
                    <MaterialButton icon="refresh" on:click={() => swapPreviewBible(activeScriptureId)} title={$scriptures[activeScriptures[(previewBibleIndex + 1) % activeScriptures.length]]?.name || ""} style="padding-right: 0.2em;font-weight: normal;">
                        {#if isApi}<Icon id="web" style="margin: 0 5px;" size={0.8} white />{/if}
                        {previewBibleData.name}:
                    </MaterialButton>
                {:else}
                    {#if isApi}<Icon id="web" style="margin-right: 5px;" white />{/if}
                    <span style="opacity: 0.8;">{previewBibleData.name}:</span>
                {/if}

                {#key data}
                    {reference}

                    {#if isCollection}
                        <MaterialCheckbox
                            label="scripture.show_all"
                            checked={$scriptureSettings.showAllVersions}
                            on:change={(e) => {
                                scriptureSettings.update((s) => ({ ...s, showAllVersions: e.detail }))
                            }}
                            small
                        />

                        <MaterialCheckbox label="edit.offset" checked={useOffset} on:change={(e) => (useOffset = e.detail)} small />
                    {/if}

                    <!-- WIP had some issues with selecting multiple verses -->
                    <!-- !NaN = temp solution to split long verses -->
                    <!-- {#if !currentBibleData?.verseData?.getReference()?.includes("NaN")}
                        {currentBibleData?.verseData?.getReference() || "..."}
                    {/if} -->
                {/key}
            {/if}
        </span>
    </FloatingInputs>
{/if}

{#if contentSearchFieldActive}
    <FloatingInputs>
        <TextInput placeholder={translateText("scripture.search")} value={contentSearchValue} on:input={searchValueChanged} on:change={searchInBible} style="width: 300px;border-radius: 20px;" autofocus />
    </FloatingInputs>
{:else if $scriptureMode !== "grid" || $resized.rightPanelDrawer > 5}
    <FloatingInputs>
        {#if isActiveInOutput}
            <MaterialButton disabled={activeReference.book?.toString() === "1" && !!activeReference.chapters?.find((a) => a.toString() === "1") && !!activeReference.verses[0]?.find((a) => a.toString() === "1")} title="{translateText('preview._previous_slide')} [Ctrl+Arrow Left]" on:click={() => _moveSelection(true, naoEMostrar())}>
                <Icon size={1.3} id="previous" />
            </MaterialButton>
            <MaterialButton disabled={activeReference.book?.toString() === books?.length.toString() && activeReference.chapters?.includes(chapters ? chapters.length : 1) && activeReference.verses[0]?.includes(verses ? verses.length : 1)} title="{translateText('preview._next_slide')} [Ctrl+Arrow Right]" on:click={() => _moveSelection(false, naoEMostrar())}>
                <Icon size={1.3} id="next" />
            </MaterialButton>
        {/if}

        <MaterialButton disabled={$outLocked} title={isActiveInOutput ? "preview._update [Ctrl+R]" : "menu._title_display"} on:click={tocarDaGaveta}>
            <Icon size={isActiveInOutput ? 1.1 : 1.3} id={isActiveInOutput ? "refresh" : "play"} white={!isActiveInOutput} />
        </MaterialButton>

        <!-- cabine 27/nov: poe a selecao (um capitulo inteiro, uma serie com Shift+clique) no roteiro, sem abrir e sem ir ao ar -->
        <MaterialButton disabled={!activeReference?.verses?.[0]?.length} title="Pôr os versículos selecionados no roteiro (você escolhe o bloco), um versículo por slide (botão direito no número do capítulo põe o capítulo inteiro; Shift+clique seleciona uma série)" on:click={bibliaNoRoteiro}>
            <span class="noRoteiro" data-acao="biblia-no-roteiro">＋ roteiro</span>
        </MaterialButton>

        {#if $tela !== "mostrar"}
            <!-- Preparar F6: separa a seleção atual para levar ao culto (vira um show por referência no "Pôr no culto") -->
            <MaterialButton disabled={!activeReference?.verses?.[0]?.length} title="Marcar para o culto" on:click={() => (tocarEmEspera() ? null : marcarBiblia())}>
                <Icon size={1.3} id="check" white />
            </MaterialButton>
        {/if}

        <div class="divider" />

        <MaterialButton disabled={historyOpened} on:click={() => scriptureMode.set($scriptureMode === "list" ? "grid" : "list")} title="show.{[$scriptureMode === 'grid' ? 'grid' : 'list']}">
            <Icon size={1.3} id={$scriptureMode === "grid" ? "grid" : "list"} white />
        </MaterialButton>

        {#if currentHistory.length}
            <div class="divider" />

            <MaterialButton disabled={!currentHistory.length && !historyOpened} isActive={historyOpened} on:click={() => (historyOpened = !historyOpened)} title="popup.history [Ctrl+H]">
                <Icon size={1.2} id="history" white />
            </MaterialButton>
        {/if}

        <!-- content search is not supported for YouVersion Bibles (at the moment)-->
        <MaterialButton title="scripture.search [Ctrl+B]" disabled={typeof $scriptures[activeScriptureId]?.id === "string" ? $scriptures[activeScriptureId].id.includes("YOUVERSION") : false} on:click={() => (contentSearchFieldActive = true)}>
            <Icon size={1.1} id="search" white />
        </MaterialButton>
    </FloatingInputs>
{/if}

<style>
    /* leva K: a mesma caixa do menu (luz.css), 6 px abaixo do campo, a largura dele, pela direita */
    .sugestoesBiblia {
        position: absolute;
        top: calc(100% + 6px);
        right: 0;
        z-index: 40;
        width: 300px;
        max-width: 300px;
        box-sizing: border-box;
        max-height: calc(6px + 6 * 28px + 6px + 2 * 20px);
        overflow-y: auto;
        padding: 6px;
        display: flex;
        flex-direction: column;
        background: var(--luz-pop-opaco);
        border-radius: var(--luz-raio-menu);
        box-shadow:
            inset 0 0 0 1px var(--luz-borda),
            var(--luz-sombra-pop);
        font-size: 13px;
    }
    .sugestoesBiblia[hidden] {
        display: none;
    }
    .sugestoesBiblia .recusa {
        padding: 5px 8px;
        color: var(--luz-laranja);
        line-height: 18px;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        cursor: default;
    }
    .sugestoesBiblia .opcao {
        flex: 0 0 28px;
        height: 28px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 8px;
        border-radius: var(--luz-raio-item);
        color: var(--luz-texto);
        cursor: pointer;
        white-space: nowrap;
    }
    .sugestoesBiblia .opcao:hover {
        background: var(--luz-hover);
    }
    .sugestoesBiblia .opcao[aria-selected="true"] {
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font-weight: 600;
    }
    .sugestoesBiblia .rotulo {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .sugestoesBiblia .selo {
        flex: 0 0 auto;
        padding: 0 5px;
        line-height: 16px;
        font-size: var(--luz-fs-selo);
        font-weight: 400;
        border-radius: var(--luz-raio-selo);
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--luz-tinta) 22%, transparent);
        opacity: 0.8;
    }

    .main {
        display: flex;
        height: 100%;
        width: 100%;
    }
    .main div {
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        overflow-x: hidden;
        align-content: flex-start;

        position: relative;
        scroll-behavior: smooth;
    }
    .main div:not(.verses):not(.grid):not(.list):not(.list .content):not(.grid div) {
        border-inline-end: 2px solid var(--primary-lighter);
    }
    .main div:not(.grid):not(.list):not(.list .content):not(.grid div) {
        padding-bottom: 60px;
    }
    .main .verses {
        flex: 1;
        flex-flow: wrap;
    }

    .main .grid .verses.showFloatingButtons::after {
        content: "";
        display: block;
        width: 250px;
        height: 50px;
        flex-shrink: 0;
    }

    .main div.center {
        display: flex;
        align-content: center;
        justify-content: center;
    }

    .main span {
        padding: 4px 10px;
    }
    .main span.isActive,
    .main :global(p).isActive {
        background-color: var(--focus);
        outline: none;
    }
    .main span:hover:not(.isActive):not(.v),
    .main :global(p):hover:not(.isActive) {
        background-color: var(--hover);
    }
    .main span:focus,
    .main span:active:not(.isActive):not(.v),
    .main :global(p):focus,
    .main :global(p):active:not(.isActive) {
        background-color: var(--focus);
    }

    .main span.verse {
        width: 100%;
        padding: 4px 10px;

        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;

        /* text-align-last: justify; */
    }
    .main .list :global(.v),
    .main .verseList :global(.v) {
        color: var(--secondary);
        font-weight: bold;
        display: inline-block;
        width: 45px;
        margin-inline-end: 10px;
        text-align: center;
        white-space: nowrap;
    }
    .main span.verse.showAllText {
        white-space: initial;
    }
    /* .add, .wj, .w, .xt */
    /* .main :global(.add) {
    font-style: italic;
  } */
    .main :global(.wj) {
        color: #ff5050;
    }
    .main :global(.xt) {
        position: absolute;
        display: flex;
        width: 400px;
        white-space: initial;
        background-color: var(--primary-lighter);
        padding: 10px;

        display: none;
    }
    .main copy {
        opacity: 0.5;
        padding: 32px 120px;
        font-size: 0.8em;
        font-style: italic;
        width: 100%;
        text-align: center;
    }

    /* bible parts */
    .main :global(.uncertain) {
        opacity: 0.7;
        font-size: 0.8em;
        font-style: italic;
    }

    /* LIST MODE */

    .list {
        display: flex !important;
        flex-direction: row !important;
        width: 100%;
    }
    .list .content {
        display: flex;
        flex-direction: row;
        flex: 1;
    }

    /* GRID MODE */

    .grid {
        display: flex;
        flex-direction: column;
    }
    .grid .books {
        border-bottom: 2px solid var(--primary-lighter);
    }
    .grid .chapters {
        border-inline-end: 2px solid var(--primary-lighter);
    }

    .grid .books,
    .grid .content {
        flex-direction: row;
        height: 50%;
    }
    .grid .chapters,
    .grid .verses {
        flex-direction: row;
        width: 50%;
    }

    .grid .books,
    .grid .chapters,
    .grid .verses {
        flex-wrap: wrap;
        align-content: normal;
    }

    .grid span {
        display: flex;
        justify-content: center;
        align-items: center;

        min-width: 40px;
        flex: 1;

        font-weight: 600;
    }
    .grid .verses .v span {
        display: inline;
        flex: none;
        min-width: 0;
    }
    .grid .books span {
        min-width: 52px;
    }

    .grid .verses {
        color: var(--secondary);
        font-weight: bold;
    }

    /* Version */

    .version {
        flex: 1;
        padding: 0 10px;
        display: flex;
        gap: 5px;
        align-items: center;
    }

    /* Collection multi-version display */
    .verse.collection-verse {
        display: block !important;
        flex: none !important;
        height: auto !important;
        min-height: 0 !important;
        padding: 2px 10px 2px 0 !important;
        margin: 0 !important;
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: unset !important;
    }

    .collection-versions {
        display: block !important;
        width: 100%;
        padding: 0 !important;
        margin: 2px 0 0 0 !important;
    }

    .version-item {
        display: block !important;
        padding: 3px 6px 3px 8px !important;
        margin: 0 0 2px 0 !important;
        border-left: 4px solid var(--version-color, var(--secondary));
        background: var(--version-bg, transparent);
        border-radius: 0 4px 4px 0;
        line-height: 1.2;
    }

    .version-item:last-child {
        margin-bottom: 0 !important;
    }

    .version-text {
        display: inline !important;
        font-size: 0.9em;
        line-height: 1.2;
        font-weight: normal;
        padding: 0 !important;
        margin: 0 !important;
    }

    /* history */

    .history-version {
        color: var(--text) !important;

        margin-right: 5px !important;
        width: initial !important;
        min-width: 45px;

        border: 1px solid var(--primary-lighter);
        background-color: var(--primary-darkest);
        font-size: 0.7em;
        border-radius: 20px;
        opacity: 0.9;
    }
</style>
