import { get } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import type { FileFolder } from "../../../types/Main"
import type { ShowList } from "../../../types/Show"
import { requestMain } from "../../IPC/main"
import { drawerTabsData, scriptures, scripturesCache, textCache } from "../../stores"
import { formatSearch } from "../../utils/search"
import { buildBibleIndex, fastBibleSearch } from "../../utils/searchFast"
import { getTextSnippet } from "./searchHighlight"
import { sortByClosestMatch } from "../actions/apiHelper"
import { loadJsonBible } from "../drawer/bible/scripture"
import { interpretarBusca, montarChaves, referenciasDaBusca } from "../../utils/aliancaBibliaLivrosLogica"
import { getExtension, getMediaType } from "../helpers/media"

export function showResult(show: ShowList, rawSearchValue: string) {
    return { ...show, description: getTextSnippet(get(textCache)[show.id] || "", rawSearchValue) }
}

// guarda a PROMESSA (a varredura em voo e dividida entre as buscas seguidas) e vence depois de um tempo: arquivo copiado durante o culto aparece
export const VALIDADE_VARREDURA_MS = 60_000
type Varredura = { em: number; dados: Promise<{ [key: string]: FileFolder }> }
const mediaCache = new Map<string, Varredura>()
export async function getMediaResults(searchValue: string, folderPaths: string[], agora: number = Date.now()) {
    if (!searchValue || searchValue.length < 2) return []

    const key = `${folderPaths[0]}_${folderPaths.length}`
    let varredura = mediaCache.get(key)
    if (!varredura || agora - varredura.em >= VALIDADE_VARREDURA_MS) {
        const nova: Varredura = { em: agora, dados: Promise.resolve(requestMain(Main.READ_FOLDER, { path: folderPaths })).then((d) => d || {}) }
        // se a leitura falhar nao fica guardada: a proxima busca tenta de novo
        nova.dados.catch(() => mediaCache.get(key) === nova && mediaCache.delete(key))
        mediaCache.set(key, nova)
        varredura = nova
    }
    const data = await varredura.dados
    const matches: any[] = []

    for (const [path, item] of Object.entries(data)) {
        if (formatSearch(item.name || "").includes(searchValue)) {
            const type = getMediaType(getExtension(path))

            matches.push({
                id: path,
                name: item.name,
                icon: type === "audio" ? "music" : type === "video" ? "movie" : "image",
                data: {
                    name: item.name,
                    type
                }
            })
        }
    }

    return sortByClosestMatch(matches, searchValue)
}

export async function getBibleResults(searchValue: string) {
    const results: any[] = []
    if (!searchValue || searchValue.length < 2) return results

    const activeBibleId = get(drawerTabsData).scripture?.activeSubTab
    if (!activeBibleId) return results

    const bibleData = await loadJsonBible(activeBibleId)
    if (!bibleData) return results

    // Reference Search
    // Leva J: a json-bible lia "jo 3 16" como Jó (o nome "Jó" sem acento casa exato com "jo" antes da abreviatura de João). A mesma conta da
    // pasta Bíblia (aliancaBibliaLivrosLogica): "jo" e Jó (nomeSempre, leva K), com João logo depois; ambiguo ("ma 5") lista um resultado por livro, nenhum escolhido
    // calado; capitulo ou versiculo que a Biblia nao tem nao vira resultado (a json-bible abriria o capitulo 1 com o numero pedido).
    const chaves = montarChaves(bibleData.data?.books as any)
    for (const ref of referenciasDaBusca(interpretarBusca(searchValue, chaves), chaves)) {
        let versePreview = ""
        try {
            const Book = await bibleData.getBook(ref.livro)
            const Chapter = await Book.getChapter(ref.capitulo || 1)
            const firstVerse = Chapter.getVerse(ref.versiculos[0] || 1)
            versePreview =
                firstVerse
                    ?.getHTML()
                    ?.replace(/<[^>]*>/g, "")
                    .slice(0, 100) || ""
            if (versePreview.length === 100) versePreview += "..."
        } catch (e) {
            // Ignore errors in preview fetching
        }

        results.push({
            id: activeBibleId, // We use the bible ID, data will contain the reference
            name: ref.rotulo,
            icon: "scripture",
            type: "bible",
            description: versePreview,
            data: {
                reference: {
                    book: ref.livro,
                    chapter: ref.capitulo || 1, // Default to chapter 1 if only book is searched
                    verses: ref.versiculos.length ? [ref.versiculos] : [[1]]
                },
                play: ref.capitulo !== null // Auto-play if specific chapter/verse is found? Or maybe just open
            }
        })
    }

    // Text Search
    // Only search if length > 2 to avoid too many results
    if (searchValue.length > 2) {
        let textResults: any[] = []

        const scriptureData = get(scriptures)[activeBibleId]
        if (!scriptureData?.api) {
            // Local Bible: Use our fast inverted index search
            const rawBible = get(scripturesCache)[activeBibleId]
            if (rawBible) {
                await buildBibleIndex(activeBibleId, rawBible)
                const fastResults = fastBibleSearch(searchValue)
                textResults = fastResults.map((r) => ({
                    reference: r.reference,
                    book: r.book,
                    chapter: r.chapter,
                    verse: { number: r.verse, text: r.text }
                }))
            }
        }

        // Fallback to library search if index search didn't yield results or for API bibles
        if (textResults.length === 0) {
            textResults = (await bibleData.textSearch(searchValue)) || []
        }

        if (textResults) {
            textResults.forEach((res) => {
                results.push({
                    id: activeBibleId,
                    name: res.reference, // e.g. "John 3:16"
                    icon: "scripture",
                    type: "bible",
                    description: res.verse.text, // Show verse text
                    data: {
                        reference: {
                            book: res.book,
                            chapter: res.chapter,
                            verses: [[res.verse.number]]
                        },
                        play: true // Play when selecting specific verse match
                    }
                })
            })
        }
    }

    return results
}
