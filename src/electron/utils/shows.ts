import path from "path"
import { ToMain } from "../../types/IPC/ToMain"
import type { Show, Shows, TrimmedShow, TrimmedShows } from "../../types/Show"
import { sendToMain } from "../IPC/main"
import { deleteFile, getDataFolderPath, parseShow, readFile, readFileAsync, readFolder, readFolderAsync, renameFileAsync, writeFile } from "./files"
import { OutputHelper } from "../output/OutputHelper"
import fs from "fs"

export function getAllShows() {
    const showsPath = getDataFolderPath("shows")
    const filesInFolder: string[] = readFolder(showsPath).filter((a) => a.includes(".show") && a.length > 5)
    return filesInFolder
}

export async function renameShows(shows: { id: string; name: string; oldName: string }[], filePath: string) {
    await Promise.all(shows.map((show) => checkFile(show)))
    async function checkFile(show: { id: string; name: string; oldName: string }) {
        const oldName = show.oldName + ".show"
        const newName = (show.name || show.id) + ".show"

        await renameFileAsync(filePath, oldName, newName)
    }
}

// WIP duplicate of setShow.ts
export function trimShow(showCache: Show) {
    let show: TrimmedShow | null = null
    if (!showCache) return show

    show = {
        name: showCache.name,
        category: showCache.category,
        timestamps: showCache.timestamps,
        // AliancaShow (cabine 27/nov): o cantor vai na lista leve para a biblioteca mostrar "Nome · Cantor" sem abrir cada show. A chave
        // existe mesmo vazia: e assim que files.ts sabe que esta entrada do cache ja foi lida com o cantor.
        quickAccess: { ...(showCache.quickAccess || {}), artista: String((showCache.meta as any)?.artist || "").trim() }
    }
    if (showCache.origin) show.origin = showCache.origin
    if (showCache.private) show.private = true
    if (showCache.locked) show.locked = true

    return show
}

/// //

// let hasContent = !!Object.values(show.slides).find((slide) => slide.items.find((item) => item.lines?.find((line) => line.text?.find((text) => text.value?.length))))

function showHasLayoutContent(show: Show) {
    return !!Object.values(show.layouts || {}).find((layout) => layout.slides.length)
}

export function getShowTextContent(show: Show) {
    let textContent = ""
    Object.values(show.slides || {}).forEach((slide) => {
        if (!Array.isArray(slide.items)) return
        slide.items.forEach((item) => {
            if (!Array.isArray(item.lines)) return
            item.lines.forEach((line) => {
                if (!Array.isArray(line.text)) return
                line.text.forEach((text) => {
                    textContent += text.value || ""
                })
            })
        })
    })
    return textContent
}

/// //

export function deleteShows(data: { shows: { name: string; id: string }[] }) {
    const deleted: string[] = []

    const showsPath = getDataFolderPath("shows")

    data.shows.forEach(({ id, name }) => {
        name = (name || id) + ".show"
        const showPath: string = path.join(showsPath, name)
        deleteFile(showPath)
        deleted.push(name)
    })

    refreshAllShows()
    return { deleted }
}

export function deleteShowsNotIndexed(data: { shows: TrimmedShows }) {
    // get all names
    const names: string[] = Object.entries(data.shows).map(([id, { name }]) => (name || id) + ".show")

    const showsPath = getDataFolderPath("shows")

    // list all shows in folder
    const filesInFolder: string[] = readFolder(showsPath)
    if (!filesInFolder.length) return

    const deleted: string[] = []

    for (const name of filesInFolder) checkFile(name)
    function checkFile(name: string) {
        if (names.includes(name) || !name.includes(".show")) return

        const showPath: string = path.join(showsPath, name)
        deleteFile(showPath)
        deleted.push(name)
    }

    return { deleted }
}

/**
 * AliancaShow: observa a pasta de shows e recarrega sozinho quando um arquivo
 * muda por fora do app -- copia manual, sincronizacao de nuvem, ou o proprio
 * instalador colocando as musicas embutidas.
 *
 * Antes disso o FreeShow so lia a pasta na inicializacao, assumindo que so ele
 * mexia nos proprios arquivos. Quem editava por fora tinha que fechar e abrir.
 *
 * Tres cuidados:
 * - o fs.watch dispara varias vezes por operacao, entao ha um atraso que junta
 *   a rajada numa recarga so
 * - nao recarrega enquanto ha saida ativa: no meio de um culto isso causaria um
 *   piscar na tela da congregacao
 * - o proprio app salvando tambem dispara o evento; ignoramos o que aconteceu
 *   logo apos uma gravacao nossa
 */
let temporizador: NodeJS.Timeout | null = null
let observador: fs.FSWatcher | null = null
let ultimaGravacaoPropria = 0

export function marcarGravacaoPropria() {
    ultimaGravacaoPropria = Date.now()
}

/**
 * AliancaShow (Preparar): grava UM show no disco na hora, sem o save() geral (que manda todos os stores).
 * A musica criada pelo popup so vivia em memoria ate o Ctrl+S/autosave; se o observador da pasta
 * recarregasse a lista antes disso, a musica sumia e o item do culto ficava orfao.
 */
export function saveShowFile({ id, show, apagarNome }: { id: string; show?: Show; apagarNome?: string }) {
    if (!id) return
    if (!show) {
        // desfazer a criacao: tira o arquivo gravado na hora (senao o observador da pasta traria a musica de volta)
        marcarGravacaoPropria()
        const arquivo: string = path.join(getDataFolderPath("shows"), path.basename(String(apagarNome || id)) + ".show")
        if (parseShow(readFile(arquivo) || "{}")?.[0] === id) deleteFile(arquivo)
        return
    }
    try {
        JSON.stringify(show)
    } catch {
        return
    }
    // AliancaShow (revisao 27/nov, D5): o nome vira so nome de arquivo (basename: nada de gravar fora da pasta) e um arquivo que ja guarda
    // OUTRA musica nunca e sobrescrito (no Windows "saudade" e "Saudade.show" sao o mesmo arquivo). A recusa chega a janela principal.
    const filePath: string = path.join(getDataFolderPath("shows"), path.basename(String(show.name || id)) + ".show")
    const idNoArquivo = fs.existsSync(filePath) ? parseShow(readFile(filePath, "utf8", true) || "{}")?.[0] : null
    if (idNoArquivo && idNoArquivo !== id) {
        console.error("[saveShowFile] recusado: o arquivo ja guarda outra musica", filePath, idNoArquivo, id)
        sendToMain(ToMain.SHOW2, { error: "outro_id", id })
        return
    }
    marcarGravacaoPropria()
    writeFile(filePath, JSON.stringify([id, show]), id)
}

export function watchShowsFolder() {
    if (observador) return

    try {
        const showsPath = getDataFolderPath("shows")

        observador = fs.watch(showsPath, { persistent: false }, (_evento, arquivo) => {
            if (!arquivo || !arquivo.toLowerCase().endsWith(".show")) return

            // o app acabou de salvar: o evento e nosso, nao de fora
            if (Date.now() - ultimaGravacaoPropria < 3000) return

            if (temporizador) clearTimeout(temporizador)
            temporizador = setTimeout(() => {
                temporizador = null

                // so adia se ha projecao DE FATO na tela; as janelas de saida
                // existem sempre, entao contar getKeys() adiaria para sempre
                if (OutputHelper.hasVisibleOutput()) {
                    console.info("Shows mudaram, mas ha projecao na tela -- recarga adiada")
                    return
                }

                console.info("Pasta de shows mudou, recarregando")
                refreshAllShows()
            }, 1500)
        })

        observador.on("error", (err) => {
            console.error("Erro ao observar a pasta de shows:", err)
            observador = null
        })
    } catch (err) {
        console.error("Nao foi possivel observar a pasta de shows:", err)
    }
}

export function refreshAllShows() {
    const showsPath = getDataFolderPath("shows")

    // list all shows in folder
    const filesInFolder: string[] = readFolder(showsPath)
    if (!filesInFolder.length) return

    const newShows: TrimmedShows = {}

    for (const name of filesInFolder) loadFile(name)
    function loadFile(name: string) {
        if (!name.includes(".show")) return

        const showPath: string = path.join(showsPath, name)
        const show = parseShow(readFile(showPath))

        if (!show || !show[1]) return

        const trimmedShow = trimShow({ ...show[1], name: name.replace(".show", "") })
        if (trimmedShow) newShows[show[0]] = trimmedShow
    }

    if (!Object.keys(newShows).length) return
    sendToMain(ToMain.REFRESH_SHOWS2, newShows)
}

const BATCH_SIZE = 100
export async function getEmptyShows(data: { cached: Shows }) {
    const showsPath = getDataFolderPath("shows")

    // list all shows in folder
    const filesInFolder: string[] = await readFolderAsync(showsPath)
    if (!filesInFolder.length) return []

    const emptyShows: { id: string; name: string }[] = []

    // process files in batches to avoid memory issues with thousands of files
    for (let i = 0; i < filesInFolder.length; i += BATCH_SIZE) {
        const batch = filesInFolder.slice(i, i + BATCH_SIZE)
        const results = await Promise.all(batch.map(loadFile))
        emptyShows.push(...results.filter((result): result is { id: string; name: string } => result !== null))
    }

    async function loadFile(name: string): Promise<{ id: string; name: string } | null> {
        if (!name.includes(".show")) return null

        const showPath: string = path.join(showsPath, name)
        const show = parseShow(await readFileAsync(showPath))
        if (!show || !show[1]) return null

        // replace stored data with new unsaved cached data
        if (data.cached?.[show[0]]) show[1] = data.cached[show[0]]
        // check that it is empty
        if (showHasLayoutContent(show[1]) || getShowTextContent(show[1]).length) return null

        return { id: show[0], name: name.replace(".show", "") }
    }

    return emptyShows
}
