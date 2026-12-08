import type { NativeImage, ResizeOptions } from "electron"
import { app, BrowserWindow, nativeImage } from "electron"
import fs from "fs"
import path from "path"
import { loadWindowContent } from ".."
import { OUTPUT } from "../../types/Channels"
import { ToMain } from "../../types/IPC/ToMain"
import type { Output } from "../../types/Output"
import type { Resolution } from "../../types/Settings"
import { requestToMain, sendToMain } from "../IPC/main"
import { OutputHelper } from "../output/OutputHelper"
import { createFolder, deleteFile, doesPathExist, doesPathExistAsync, getDataFolderPath, getFileStatsAsync, makeDir, openInSystem, sanitizeFileName } from "../utils/files"
import { captureOptions } from "../utils/windowOptions"
import { criarFilaDeMiniaturas } from "./aliancaFilaMiniaturas"
import { imageExtensions, videoExtensions } from "./media"
import { appDataPath } from "./store"

export async function doesMediaExist(data: { path: string; creationTime?: number; noCache?: boolean }) {
    if (!(await doesPathExistAsync(data.path))) {
        deleteThumbnails(data.path)
        return { path: data.path, exists: false }
    }

    if (data.noCache) {
        return { path: data.path, exists: true }
    }

    // if it exists, get the creation date
    const stats = await getFileStatsAsync(data.path)
    const creationTime = Math.floor(stats?.ctimeMs || 0)
    if (data.creationTime && creationTime !== data.creationTime) {
        deleteThumbnails(data.path)
        return { path: data.path, exists: false }
    }

    return { path: data.path, exists: true, creationTime }
}

// delete thumbnail cache
const sizes = [900, 500, 250, 100]
function deleteThumbnails(filePath: string) {
    sizes.forEach((size) => {
        const outputPath = getThumbnailPath(filePath, size)
        if (doesPathExist(outputPath)) deleteFile(outputPath)
    })
}

// AliançaShow leva E (E1): a fila serial com teto (aliancaFilaMiniaturas.ts). Uma geração por vez (com vídeo no ar, N decodificações juntas
// estrangulavam a GPU), 16 s no máximo cada (o teto da captura, 15 s, vence antes), fim idempotente; quem pede espera a conclusão DAQUELE item, não 10 s fixos.
type Thumbnail = { input: string; output: string; size: number }
const fila = criarFilaDeMiniaturas<Thumbnail>({ limite: 1, teto: 16000, gerar: (_id, item) => void generateThumbnail(item) })

export async function getThumbnail(data: { input: string; size: number }) {
    const inputStats = await getFileStatsAsync(data.input)
    if (!inputStats) return { ...data, output: "" }

    const size = data.size || 500
    const mediaId = `${data.input}-${size}`
    const outputPath = getThumbnailPath(data.input, size)

    if (!fila.pendente(mediaId)) {
        const outputStats = await getFileStatsAsync(outputPath)
        if (outputStats) {
            // source file is newer than thumbnail, delete old thumbnail
            if (inputStats.mtimeMs > outputStats.mtimeMs) deleteFile(outputPath)
            else return { ...data, output: outputPath }
        }
    }

    const r = await fila.pedir(mediaId, { input: data.input, output: outputPath, size })
    // caminho de miniatura que não existe nunca volta (o renderer guardaria um caminho quebrado até reiniciar)
    if (!r.ok || !(await doesPathExistAsync(outputPath))) return { ...data, output: "" }
    return { ...data, output: outputPath }
}

export function createThumbnail(filePath: string, size = 250) {
    if (!filePath) return ""

    const outputPath = getThumbnailPath(filePath, size)

    void fila.pedir(`${filePath}-${size}`, { input: filePath, output: outputPath, size })

    return outputPath
}

function generationFinished(mediaId: string, ok = true) {
    fila.terminou(mediaId, ok)
}

async function generateThumbnail(data: Thumbnail) {
    const mediaId = `${data.input}-${data.size}`
    try {
        if (![...imageExtensions, ...videoExtensions].includes(getExtension(data.input))) return generationFinished(mediaId, false)
        if (await doesPathExistAsync(data.output)) return generationFinished(mediaId)

        await generate(data.input, data.output, String(data.size) + "x?", { seek: 0.5 }, mediaId)
    } catch (err) {
        console.error(err)
        generationFinished(mediaId, false)
    }
}
let thumbnailFolderPath = ""
export function getThumbnailFolderPath() {
    if (thumbnailFolderPath) return thumbnailFolderPath

    // use app data path for cache, fallback to temp if appData is not available
    let folderPath: string
    try {
        folderPath = path.join(appDataPath, "media-cache")
        if (!doesPathExist(folderPath)) makeDir(folderPath)
    } catch (err) {
        // fallback to temp directory if app data path is not accessible
        // temp folder is periodically deleted on macOS
        folderPath = path.join(app.getPath("temp"), "freeshow-cache")
        if (!doesPathExist(folderPath)) makeDir(folderPath)
    }

    thumbnailFolderPath = folderPath
    return folderPath
}

function getThumbnailPath(filePath: string, size = 250) {
    const folderPath = thumbnailFolderPath || getThumbnailFolderPath()
    return path.join(folderPath, `${filePathHashCode(filePath)}-${size}.png`)
}

export function filePathHashCode(str: string) {
    let hash = 0

    for (let i = 0; i < str.length; i++) {
        const chr = str.charCodeAt(i)
        hash = (hash << 5) - hash + chr // bit shift
        hash |= 0 // convert to 32bit integer
    }

    if (hash < 0) return "i" + hash.toString().slice(1)
    return "a" + hash.toString()
}

/// // GENERATE /////

interface Config {
    seek?: number // 0-1
    // format?: "jpg" | "jpeg" | "png"
    // quality?: number // 0-100
}
// const customImageCapture = ["gif", "webp"]
async function generate(input: string, output: string, size: string, config: Config = {}, mediaId: string) {
    if (!input || !output) {
        generationFinished(mediaId, false)
        return
    }

    const parsedSize = parseSize(size)
    // let extension = getExtension(input)

    // capture images directly from electron nativeImage (fastest)
    // WIP this was unreliable
    // if (!customImageCapture.includes(extension) && defaultSettings.imageExtensions.includes(extension)) return captureImage(input, output, parsedSize)

    // capture other media with canvas in main window
    await captureWithCanvas({ input, output, size: parsedSize, extension: getExtension(input), config, id: mediaId })
}

let mediaBeingCaptured = 0
const captureTimeouts = new Map<string, NodeJS.Timeout>()
const CAPTURE_TIMEOUT = 15000
// leva 33 (I3c) limitava a 3 aqui, mas a espera vinha DEPOIS do CAPTURE_CANVAS e não segurava nada. Leva E: quem limita é a fila (1 por vez)
async function captureWithCanvas(data: { input: string; output: string; size: ResizeOptions; extension: string; config: Config; id: string }) {
    if (!(await doesPathExistAsync(data.input))) {
        generationFinished(data.id, false)
        return
    }

    mediaBeingCaptured++

    const timeout = setTimeout(() => {
        mediaBeingCaptured = Math.max(0, mediaBeingCaptured - 1)
        captureTimeouts.delete(data.id)
        generationFinished(data.id, false)
    }, CAPTURE_TIMEOUT)
    captureTimeouts.set(data.id, timeout)

    sendToMain(ToMain.CAPTURE_CANVAS, data)
}

export function saveImage(data: { id?: string; path?: string; base64?: string; buffer?: ArrayBuffer; filePath?: string[]; format?: "png" | "jpg"; openFolder?: boolean }) {
    const dataURL = data.base64
    const buffer = data.buffer
    let savePath = data.path || ""

    if (data.id && captureTimeouts.has(data.id)) {
        clearTimeout(captureTimeouts.get(data.id))
        captureTimeouts.delete(data.id)
    }

    if (data.filePath?.length) {
        const fileName = data.filePath.pop()!
        const exportFolder = getDataFolderPath("exports")
        const folderPath = path.join(exportFolder, ...data.filePath)
        createFolder(folderPath)
        savePath = path.join(folderPath, fileName)

        if (data.openFolder) openInSystem(folderPath, true)
    } else {
        mediaBeingCaptured = Math.max(0, mediaBeingCaptured - 1)
        // leva E: o clear() global das travas de TODOS os itens saiu (a fila cuida de cada um)
    }

    if ((!dataURL && !buffer) || !savePath) {
        if (!data.id) return
        setTimeout(() => generationFinished(data.id!, false))
        return
    }

    const image = buffer ? nativeImage.createFromBuffer(Buffer.from(buffer)) : nativeImage.createFromDataURL(dataURL!)
    saveToDisk(savePath, image, data.format || "png", data.id)
}

export async function pdfToImage({ filePath }: { filePath: string }) {
    // normalize filePath to handle special characters robustly
    filePath = path.normalize(filePath)
    const rawPdfName = path.basename(filePath, path.extname(filePath))
    const pdfName = sanitizeFileName(rawPdfName)
    const pdfImportPath = getDataFolderPath("imports", "PDF")
    const pathName = createFolder(path.join(pdfImportPath, pdfName))
    const renderPhasePercent = 80
    const savePhasePercent = 20

    const sendPdfImportProgress = (data: { progress: number; total?: number; status: "importing" | "complete" | "error"; message?: string }) => {
        sendToMain(ToMain.PDF_IMPORT_PROGRESS, {
            filePath,
            name: pdfName,
            progress: data.progress,
            total: data.total || 100,
            status: data.status,
            ...(data.message ? { message: data.message } : {})
        })
    }

    try {
        // Large PDFs can take significantly longer than the default 15s IPC timeout.
        const response: { pages?: string[] } | null = await requestToMain(ToMain.API, { action: "get_pdf_thumbnails", data: { path: filePath } }, undefined, 5 * 60 * 1000)
        const pdfImages = response?.pages

        if (!Array.isArray(pdfImages) || !pdfImages.length) {
            sendPdfImportProgress({ progress: 0, total: 1, status: "error", message: "PDF import failed (timeout or unsupported file)." })
            return
        }

        const images: string[] = []
        for (let i = 0; i < pdfImages.length; i++) {
            const base64 = pdfImages[i]
            const image = nativeImage.createFromDataURL(base64)
            const imagePath = path.join(pathName, `${i + 1}.jpg`)

            createFolder(pathName)
            saveToDisk(imagePath, image, "jpg")
            images.push(imagePath)

            const saveProgress = renderPhasePercent + Math.round(((i + 1) / Math.max(1, pdfImages.length)) * savePhasePercent)
            sendPdfImportProgress({ progress: saveProgress, status: "importing" })
        }

        if (images.length) {
            sendToMain(ToMain.IMAGES_TO_SHOW, { images, name: pdfName })
            sendPdfImportProgress({ progress: 100, status: "complete" })
        }
    } catch (error: any) {
        sendPdfImportProgress({ progress: 0, total: 1, status: "error", message: `PDF import failed: ${error?.message || "Unknown error"}` })
    }

    // const loadingTask = getDocument(filePath)
    // const pdfDoc = await loadingTask.promise
    // const pageCount = pdfDoc.numPages

    // let images: string[] = []
    // for (let i = 0; i < pageCount; i++) {
    //     const pdfPage = await pdfDoc.getPage(i + 1)
    //     const operatorList = await pdfPage.getOperatorList()

    //     const imgIndex = operatorList.fnArray.indexOf(OPS.paintImageXObject)
    //     const imgArgs = operatorList.argsArray[imgIndex]
    //     const { data } = pdfPage.objs.get(imgArgs[0])

    //     const imagePath = path.join(pathName, `${i + 1}.jpg`)

    //     // let image = nativeImage.createFromDataURL(data)
    //     let image = nativeImage.createFromBuffer(data)
    //     saveToDisk(imagePath, image, false, "jpg")

    //     images.push(imagePath)
    // }

    // await loadingTask.destroy()

    // return images
}

// https://www.electronjs.org/docs/latest/api/native-image
// function captureImage(input: string, output: string, size: ResizeOptions) {
//     let outputImage = nativeImage.createFromPath(input)
//     outputImage = outputImage.resize(size)

//     saveToDisk(output, outputImage)
// }

function getExtension(filePath: string) {
    return path.extname(filePath).slice(1).toLowerCase()
}

function parseSize(sizeStr: string): ResizeOptions {
    const size: ResizeOptions = {}

    const sizeRegex = /(\d+|\?)x(\d+|\?)/g
    const sizeResult = sizeRegex.exec(sizeStr)
    if (sizeResult) {
        const [, w, h] = sizeResult
        if (w !== "?") size.width = parseInt(w, 10)
        if (h !== "?") size.height = parseInt(h, 10)

        return size
    }

    throw new Error("Invalid size string")
}

/// // SAVE /////

const jpegQuality = 90 // 0-100
function saveToDisk(savePath: string, image: NativeImage, format: "png" | "jpg", id?: string) {
    let img
    if (format === "jpg") img = image.toJPEG(jpegQuality)
    else img = image.toPNG() // higher file size, but supports transparent images

    fs.writeFile(savePath, img, (err) => {
        if (!id) return
        generationFinished(id, !err)
    })
}

/// // CAPTURE SLIDE /////

export function captureSlide(data: { output: { [key: string]: Output }; resolution: Resolution }): Promise<{ base64: string } | null> {
    return new Promise((resolve) => {
        const outSlide = Object.values(data.output)[0].out?.slide
        const OUTPUT_ID = "capture" + String(outSlide?.id) + String(outSlide?.layout) + String(outSlide?.index)
        if (OutputHelper.getOutput(OUTPUT_ID)) return

        const window = new BrowserWindow({ ...captureOptions, width: data.resolution?.width, height: data.resolution?.height })
        loadWindowContent(window, "output")

        OutputHelper.setOutput(OUTPUT_ID, { window })

        window.on("ready-to-show", () => {
            // send correct output data after load
            setTimeout(() => {
                if (window.isDestroyed()) return resolve(null)

                window.webContents.send(OUTPUT, { channel: "OUTPUTS", data: data.output })
                window.webContents.setAudioMuted(true)

                // wait for content load
                setTimeout(async () => {
                    if (window.isDestroyed()) return resolve(null)

                    const page = await window.capturePage()
                    const base64 = page.toDataURL({ scaleFactor: 1 })
                    resolve({ base64 })

                    window.destroy()
                    OutputHelper.deleteOutput(OUTPUT_ID)
                }, 3000)
            }, 3000)
        })
    })
}
