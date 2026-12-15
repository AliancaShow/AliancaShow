import { app, desktopCapturer, dialog, screen, shell, systemPreferences } from "electron"
import fs from "fs"
import os from "os"
import path from "path"
import { getMainWindow, isProd, maximizeMain, setGlobalMenu } from ".."
import type { MainResponses } from "../../types/IPC/Main"
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import type { ErrorLog, LyricSearchResult, OS } from "../../types/Main"
import { getAudioMetadata } from "../audio/audio"
import { openNowPlaying, setPlayingState, unsetPlayingAudio } from "../audio/nowPlaying"
import { CaptureHelper } from "../capture/CaptureHelper"
import { canSync, getSyncTeams, hasDataChanged, hasTeamData, markAsNewSync, restoreCloudBackup, syncData } from "../cloud/syncManager"
import { ContentProviderRegistry } from "../contentProviders"
import { ChurchAppsChat } from "../contentProviders/churchApps/ChurchAppsChat"
import { aliancaLogo } from "../data/aliancaLogoArquivo"
import { caixaDaLixeira, separarParaLixeira } from "./aliancaLixeiraLogica"
import { escolherArquivos, selecionarArquivos, selecionarPasta } from "../utils/aliancaSeletor"
import { deleteBackup, getBackups, restoreFiles } from "../data/backup"
import { getLocalIPs } from "../data/bonjour"
import { apagarDaPastaOnline, baixarParaPasta, checkIfMediaDownloaded, criarPastasOnline, downloadLessonsMedia, downloadMedia } from "../data/downloadMedia"
import { importShow } from "../data/import"
import { save } from "../data/save"
import { _store, appDataPath, config, createStores, getStore, getStoreValue, setStoreValue } from "../data/store"
import { captureSlide, doesMediaExist, getThumbnail, getThumbnailFolderPath, pdfToImage, saveImage } from "../data/thumbnails"
import { cabineAtual } from "../output/aliancaMonitorSaida"
import { fontesDaGaveta, type FonteDaGaveta } from "../ndi/aliancaJanelaLogica"
import { nossasJanelas } from "../ndi/aliancaFontesJanela"
import { libreConvert } from "../output/ppt/libreConverter"
import { getPresentationApplications, presentationControl, startSlideshow } from "../output/ppt/presentation"
import { closeServers, startServers, updateServerData } from "../servers"
import { processAudioData, timecodeStart, timecodeStop, updateTimecodeValue } from "../timecode/timecode"
import { apiReturnData, emitOSC, startWebSocketAndRest, stopApiListener } from "../utils/api"
import { closeMain } from "../utils/close"
import { detectEncoders, setRtmpEncoderSetting } from "../streaming/encoderDetection"
import { downloadFfmpeg, resolveFfmpegPath } from "../streaming/ffmpegManager"
import { addToMediaFolder, bundledBiblesFolder, bundleMediaFiles, doesPathExist, getDataFolderPath, getDataFolderRoot, getFileInfo, getMediaCodec, getMediaSyncFolderPath, getMediaTracks, getPaths, getSimularPaths, loadFile, loadShowsAsync, locateMediaFile, openInSystem, readExifData, readFile, readFolder, readFolderContent, setMediaSyncFolderPath, writeFile } from "../utils/files"
import { getMachineId } from "../utils/helpers"
import { LyricSearch } from "../utils/LyricSearch"
import { ligarPartesInternet } from "../utils/aliancaPartesInternet"
import { closeMidiInPorts, getMidiInputs, getMidiOutputs, receiveMidi, sendMidi } from "../utils/midi"
import { deleteShows, deleteShowsNotIndexed, getAllShows, getEmptyShows, refreshAllShows, saveShowFile } from "../utils/shows"
import { correctSpelling } from "../utils/spellcheck"
import { executeSpotifyCommand, getSpotifyState } from "../utils/spotify"
import { testarLixeira } from "../sirvo/limpeza"
import { materialEstado, materialLiberarLimpeza, materialLimpar, materialParar, materialSincronizar } from "../sirvo/material"
import { sirvoAmbiente, sirvoApagarChave, sirvoChamar, sirvoSalvarChave, sirvoTemChave } from "../sirvo/sirvo"
import { sendToMain } from "./main"
import { erroFiltrado } from "../utils/aliancaMigalhas"
import { textoDoErro } from "../utils/aliancaRegistroQuedaLogica"

// no need to await Promise returns here
// AliancaShow (leva F, F4): o canal proprio da busca de letra com rotulos do "organizar partes"
ligarPartesInternet()

export const mainResponses: MainResponses = {
    // DEV
    [Main.LOG]: (data) => console.info(data),
    [Main.IS_DEV]: () => !isProd,
    [Main.TOGGLE_DEVTOOLS]: () => (isProd ? undefined : getMainWindow()?.webContents.toggleDevTools()),
    [Main.GET_CACHE_PATH]: () => getThumbnailFolderPath(),
    // APP
    [Main.VERSION]: () => getVersion(),
    [Main.GET_OS]: () => getOS(),
    [Main.DEVICE_ID]: () => getMachineId(),
    [Main.GET_DEVICE_NAME]: () => getDeviceName(),
    [Main.IP]: () => getLocalIPs(),
    [Main.CHECK_RAM_USAGE]: () => checkRamUsage(),
    // STORES
    [Main.SETTINGS]: () => getStore("SETTINGS"),
    [Main.SYNCED_SETTINGS]: () => getStore("SYNCED_SETTINGS"),
    [Main.STAGE]: () => getStore("STAGE"),
    [Main.PROJECTS]: () => getStore("PROJECTS"),
    [Main.OVERLAYS]: () => getStore("OVERLAYS"),
    [Main.TEMPLATES]: () => getStore("TEMPLATES"),
    [Main.EVENTS]: () => getStore("EVENTS"),
    [Main.MEDIA]: () => getStore("MEDIA"),
    [Main.THEMES]: () => getStore("THEMES"),
    [Main.DRIVE_API_KEY]: () => getStore("DRIVE_API_KEY"),
    [Main.HISTORY]: () => getStore("HISTORY"),
    [Main.USAGE]: () => getStore("USAGE"),
    [Main.CACHE]: () => getStore("CACHE"),
    // WINDOW
    [Main.CLOSE]: () => closeMain(),
    [Main.MAXIMIZE]: () => maximizeMain(),
    [Main.MAXIMIZED]: () => !!getMainWindow()?.isMaximized(),
    [Main.MINIMIZE]: () => getMainWindow()?.minimize(),
    [Main.FULLSCREEN]: () => getMainWindow()?.setFullScreen(!getMainWindow()?.isFullScreen()),
    [Main.SPELLCHECK]: (a) => correctSpelling(a),
    /// //////////////////////
    [Main.SAVE]: (a) => save(a),
    [Main.BACKUPS]: () => getBackups(),
    [Main.DELETE_BACKUP]: (data) => deleteBackup(data),
    [Main.IMPORT]: (data) => startImport(data),
    [Main.IMPORT_FILES]: (data) => importFiles(data),
    [Main.BIBLE]: (data) => loadScripture(data),
    [Main.SHOW]: (data) => loadShow(data),
    // MAIN
    [Main.SHOWS]: (() => loadShowsAsync()) as any,
    [Main.URL]: (data) => openURL(data),
    [Main.LANGUAGE]: (data) => setGlobalMenu(data.strings),
    [Main.GET_PATHS]: () => getPaths(),
    [Main.DATA_PATH]: () => getDataFolderRoot(),
    [Main.UPDATE_DATA_PATH]: (data) => {
        config.set("dataPath", data.newPath)
        createStores(data.oldPath)
    },
    [Main.LOG_ERROR]: (data) => logError(data),
    [Main.OPEN_LOG]: () => openInSystem(_store.ERROR_LOG?.path || ""),
    [Main.OPEN_CACHE]: () => openInSystem(getThumbnailFolderPath(), true),
    [Main.OPEN_APPDATA]: () => openInSystem(appDataPath, true),
    [Main.OPEN_FOLDER_PATH]: (folderPath) => openInSystem(folderPath, true),
    [Main.OPEN_NOW_PLAYING]: () => openNowPlaying(),
    [Main.GET_STORE_VALUE]: (data) => getStoreValue(data),
    [Main.SET_STORE_VALUE]: (data) => setStoreValue(data),
    // SHOWS
    [Main.DELETE_SHOWS]: (data) => deleteShows(data),
    [Main.DELETE_SHOWS_NI]: (data) => deleteShowsNotIndexed(data),
    [Main.SAVE_SHOW_FILE]: (data) => saveShowFile(data),
    [Main.REFRESH_SHOWS]: () => refreshAllShows(),
    [Main.GET_EMPTY_SHOWS]: (data) => getEmptyShows(data),
    [Main.FULL_SHOWS_LIST]: () => getAllShows(),
    // OUTPUT
    [Main.GET_SCREENS]: () => getScreens(),
    [Main.GET_WINDOWS]: () => getScreens("window"),
    [Main.GET_DISPLAYS]: () => screen.getAllDisplays(),
    [Main.OUTPUT]: (_, e) => (e.sender.id === getMainWindow()?.webContents.id ? "false" : "true"),
    // MEDIA
    [Main.DOES_MEDIA_EXIST]: (data) => doesMediaExist(data),
    [Main.GET_THUMBNAIL]: async (data) => await getThumbnail(data),
    [Main.SAVE_IMAGE]: (data) => saveImage(data),
    [Main.PDF_TO_IMAGE]: (data) => pdfToImage(data),
    [Main.READ_EXIF]: (data) => readExifData(data),
    [Main.MEDIA_CODEC]: (data) => getMediaCodec(data),
    [Main.MEDIA_TRACKS]: (data) => getMediaTracks(data),
    [Main.DOWNLOAD_LESSONS_MEDIA]: (data) => downloadLessonsMedia(data),
    [Main.MEDIA_DOWNLOAD]: (data) => downloadMedia(data),
    [Main.ALIANCA_BAIXAR]: (data) => baixarParaPasta(data),
    [Main.ALIANCA_PASTA_ONLINE]: () => getDataFolderPath("onlineMedia"),
    [Main.ALIANCA_CRIAR_PASTAS]: (data) => criarPastasOnline(data),
    [Main.ALIANCA_APAGAR]: (data) => apagarDaPastaOnline(data.caminho),
    [Main.ALIANCA_LIXEIRA]: (data) => mandarParaLixeira(data?.caminhos || [], data?.usos),
    [Main.ALIANCA_LOGO]: (data) => aliancaLogo(data),
    [Main.MEDIA_IS_DOWNLOADED]: async (data) => await checkIfMediaDownloaded(data),
    [Main.NOW_PLAYING]: (data) => setPlayingState(data),
    [Main.NOW_PLAYING_UNSET]: () => unsetPlayingAudio(),
    // [Main.MEDIA_BASE64]: (data) => storeMedia(data),
    [Main.READ_AUDIO_METADATA]: async (data) => await getAudioMetadata(data.filePath),
    [Main.CAPTURE_SLIDE]: (data) => captureSlide(data),
    [Main.ACCESS_CAMERA_PERMISSION]: () => getPermission("camera"),
    [Main.ACCESS_MICROPHONE_PERMISSION]: () => getPermission("microphone"),
    [Main.ACCESS_SCREEN_PERMISSION]: () => getPermission("screen"),
    // PPT
    [Main.LIBREOFFICE_CONVERT]: (data) => libreConvert(data),
    [Main.SLIDESHOW_GET_APPS]: () => getPresentationApplications(),
    [Main.START_SLIDESHOW]: (data) => startSlideshow(data),
    [Main.PRESENTATION_CONTROL]: (data) => presentationControl(data),
    // SERVERS
    [Main.START]: (data) => startServers(data),
    [Main.STOP]: () => closeServers(),
    [Main.SERVER_DATA]: (data) => updateServerData(data),
    // WebSocket / REST / OSC
    [Main.WEBSOCKET_START]: (port) => startWebSocketAndRest(port),
    [Main.WEBSOCKET_STOP]: () => stopApiListener(),
    [Main.API_TRIGGER]: (data) => apiReturnData(data),
    [Main.EMIT_OSC]: (data) => emitOSC(data),
    // MIDI
    [Main.GET_MIDI_OUTPUTS]: () => getMidiOutputs(),
    [Main.GET_MIDI_INPUTS]: () => getMidiInputs(),
    [Main.SEND_MIDI]: (data) => {
        sendMidi(data)
    },
    [Main.RECEIVE_MIDI]: (data) => receiveMidi(data),
    [Main.CLOSE_MIDI]: (data) => closeMidiInPorts(data.id),
    // LYRICS
    [Main.GET_LYRICS]: (data) => getLyrics(data),
    [Main.SEARCH_LYRICS]: (data) => searchLyrics(data),
    // FILES
    [Main.RESTORE]: (data) => restoreFiles(data),
    [Main.RECORDER]: (data) => saveRecording(data),
    [Main.SYSTEM_OPEN]: (data) => openInSystem(data),
    [Main.LOCATE_MEDIA_FILE]: (data) => locateMediaFile(data),
    [Main.GET_MEDIA_FOLDER_PATH]: () => getMediaSyncFolderPath(),
    [Main.SET_MEDIA_FOLDER_PATH]: (data) => setMediaSyncFolderPath(data),
    [Main.GET_SIMILAR]: (data) => getSimularPaths(data),
    [Main.BUNDLE_MEDIA_FILES]: (data) => bundleMediaFiles(data),
    [Main.MEDIA_FOLDER_COPY]: (data) => addToMediaFolder(data.paths),
    [Main.READ_BIBLES_FOLDER]: () => readBiblesFolder(),
    [Main.FILE_INFO]: (data) => getFileInfo(data),
    [Main.READ_FOLDER]: (data) => readFolderContent(data),
    [Main.READ_FILE]: (data) => ({ content: readFile(data.path) }),
    // AliançaShow leva E (E1): caixas assíncronas (o main não para com a caixa aberta)
    [Main.OPEN_FOLDER]: (data) => selecionarPasta(data),
    [Main.OPEN_FILE]: (data) => selecionarArquivos(data),
    // SYNC
    [Main.CAN_SYNC]: (data) => canSync(data),
    [Main.GET_TEAMS]: (data) => getSyncTeams(data),
    [Main.CLOUD_DATA]: (data) => hasTeamData(data),
    [Main.CLOUD_CHANGED]: (data) => hasDataChanged(data),
    [Main.CLOUD_SYNC]: (data) => syncData(data),
    [Main.RESTORE_CLOUD_BACKUP]: (data) => restoreCloudBackup(data),
    [Main.GET_CONVERSATION_ID]: (data) => getConversationId(data.teamId),
    [Main.SEND_SOCKET_MESSAGE]: (data) => sendSocketMessage(data),
    // Provider-based routing
    [Main.PROVIDER_LOAD_SERVICES]: async (data) => {
        if (data.cloudOnly) markAsNewSync()
        await ContentProviderRegistry.loadServices(data.providerId, data.cloudOnly || false, data.data)
    },
    [Main.PROVIDER_DISCONNECT]: (data) => {
        ContentProviderRegistry.disconnect(data.providerId, data.scope)
        return { success: true }
    },
    [Main.PROVIDER_STARTUP_LOAD]: (data) => ContentProviderRegistry.startupLoad(data.providerId, data.scope || "", data.data, data.cloudOnly),
    [Main.PROVIDER_FETCH_FOLDERS]: (data) => ContentProviderRegistry.fetchFolderTree(data.providerId),
    [Main.PCO_FETCH_SERVICE_TREE]: () => ContentProviderRegistry.fetchServiceTree("planningcenter"),
    [Main.PCO_LOAD_PLAN]: (data) => ContentProviderRegistry.loadSinglePlan(data.serviceTypeId, data.planId),
    // Sirvo (AliançaShow): a chave nunca volta para o renderer
    [Main.SIRVO_TEM_CHAVE]: () => sirvoTemChave(),
    [Main.SIRVO_AMBIENTE]: () => sirvoAmbiente(),
    [Main.SIRVO_SALVAR_CHAVE]: (data) => {
        materialParar() // chave nova pode ser de outra igreja: a fila da antiga não vale
        return sirvoSalvarChave(data.chave)
    },
    [Main.SIRVO_APAGAR_CHAVE]: () => {
        materialParar()
        return sirvoApagarChave()
    },
    [Main.SIRVO_CHAMAR]: (data) => sirvoChamar(data.funcao, data.args || {}),
    // F5: o material do culto. A URL do arquivo nunca atravessa: o estado devolvido não tem URL
    [Main.SIRVO_MATERIAL_SINCRONIZAR]: () => materialSincronizar(),
    [Main.SIRVO_MATERIAL_ESTADO]: () => materialEstado(),
    [Main.SIRVO_MATERIAL_LIMPAR]: (data) => materialLimpar(Array.isArray(data?.vivos) ? data.vivos.filter((v: unknown) => typeof v === "string").slice(0, 5000) : []),
    [Main.SIRVO_LIXEIRA_TESTAR]: async () => {
        const r = await testarLixeira()
        if (r.ok) materialLiberarLimpeza()
        return r
    },
    [Main.PCO_LIVE_GET]: (data) => ContentProviderRegistry.getPcoLiveData(data.serviceTypeId, data.planId).catch(() => null),
    [Main.PCO_PUSHER_AUTH]: (data) => ContentProviderRegistry.getPcoPusherAuth(data.socketId, data.channelName, data.serviceTypeId),
    // Content Library
    [Main.GET_CONTENT_PROVIDERS]: () => {
        const providers = ContentProviderRegistry.getAvailableProviders()
        return providers.map((providerId) => {
            const provider = ContentProviderRegistry.getProvider(providerId)
            return {
                providerId,
                displayName: provider?.displayName || providerId,
                hasContentLibrary: provider?.hasContentLibrary || false
            }
        })
    },
    [Main.GET_CONTENT_LIBRARY]: async (data) => {
        const provider = ContentProviderRegistry.getProvider(data.providerId)
        if (!provider?.getContentLibrary) {
            console.error(`Provider ${data.providerId} does not support content library`)
            return []
        }
        return await provider.getContentLibrary()
    },
    [Main.GET_PROVIDER_CONTENT]: async (data) => {
        const provider = ContentProviderRegistry.getProvider(data.providerId)
        if (!provider?.getContent) {
            console.error(`Provider ${data.providerId} does not support getContent`)
            return []
        }
        return await provider.getContent(data.key)
    },
    [Main.CHECK_MEDIA_LICENSE]: async (data) => {
        const provider = ContentProviderRegistry.getProvider(data.providerId)
        if (!provider?.checkMediaLicense) {
            console.error(`Provider ${data.providerId} does not support checkMediaLicense`)
            return null
        }
        return await provider.checkMediaLicense(data.mediaId)
    },
    // Timecode
    [Main.TIMECODE_START]: (data) => timecodeStart(data),
    [Main.TIMECODE_STOP]: () => timecodeStop(),
    [Main.TIMECODE_VALUE]: (data) => updateTimecodeValue(data),
    [Main.TIMECODE_STATUS]: (data) => console.log(data),
    [Main.TIMECODE_AUDIO_DATA]: (data) => processAudioData(data),
    // Spotify
    [Main.SPOTIFY_GET_STATE]: () => getSpotifyState(),
    [Main.SPOTIFY_COMMAND]: async (data) => {
        await executeSpotifyCommand(data.command, data.value)
        return true
    },
    // FFmpeg
    [Main.FFMPEG_CHECK]: async () => {
        const path = await resolveFfmpegPath()
        return { installed: !!path, path: path || undefined }
    },
    [Main.ENCODER_DETECT]: (data) => detectEncoders(data?.force),
    [Main.SET_RTMP_ENCODER]: (data) => {
        setRtmpEncoderSetting(data.encoder)
        // apply now rather than lying dormant until some unrelated capture event restarts the encode
        CaptureHelper.Lifecycle.updateRtmpState()
    },
    [Main.FFMPEG_DOWNLOAD]: async () => {
        try {
            await downloadFfmpeg((progress) => {
                sendToMain(ToMain.MEDIA_DOWNLOAD_PROGRESS, { url: "ffmpeg", name: "FFmpeg", progress, total: 100, status: "downloading" })
            })
            sendToMain(ToMain.MEDIA_DOWNLOAD_PROGRESS, { url: "ffmpeg", name: "FFmpeg", progress: 100, total: 100, status: "complete" })
            return { success: true }
        } catch (error: any) {
            console.error("FFmpeg download error:", error)
            sendToMain(ToMain.MEDIA_DOWNLOAD_PROGRESS, { url: "ffmpeg", name: "FFmpeg", progress: 0, total: 0, status: "error" })
            return { success: false, error: error?.message || "Unknown download error" }
        }
    }
}

/// ///////

// IMPORT
export async function startImport(data: { channel: string; format: { name: string; extensions: string[] }; settings?: any }) {
    const files: string[] = await escolherArquivos("", data.format)

    const needsFileAndNoFileSelected = data.format.extensions && !files.length
    if (needsFileAndNoFileSelected) return

    importShow(data.channel, files || null, data.settings || {})
}

function importFiles(data: { id: string; paths: string[] }) {
    importShow(data.id, data.paths, {})
}

// BIBLE
export function loadScripture(msg: { id: string; name: string }) {
    const bibleFolder: string = getDataFolderPath("scriptures")
    let filePath: string = path.join(bibleFolder, msg.name + ".fsb")

    let bible = loadFile(filePath, msg.id)

    // pre v0.5.6
    if (bible.error) filePath = path.join(app.getPath("documents"), "Bibles", msg.name + ".fsb")
    bible = loadFile(filePath, msg.id)

    // convert "value" keys to correct "text" key, pre v1.3.0
    if (bible.content?.[1]?.books?.[0]?.chapters?.[0]?.verses?.[0]?.value) {
        bible.content[1].books.forEach((book: any) => {
            book.chapters.forEach((chapter: any) => {
                chapter.verses.forEach((verse: any) => {
                    if (!verse.text) {
                        verse.text = verse.value || ""
                        delete verse.value
                    }
                })
            })
        })
    }

    return bible
}

function readBiblesFolder() {
    const bibleFolder: string = getDataFolderPath("scriptures")
    const names = readFolder(bibleFolder)
    // as que vieram no instalador (bundled-bibles/ ou resources/bibles) sao registradas sozinhas no front
    let embutidas = new Set<string>()
    try {
        const origem = bundledBiblesFolder()
        if (doesPathExist(origem)) embutidas = new Set(readFolder(origem).map((n) => n.toLowerCase()))
    } catch (err) {
        console.error("Could not read bundled Bibles folder:", err)
    }
    const lista: { path: string; name: string; embutida?: boolean; legado?: boolean }[] = names.map((name) => {
        const filePath = path.join(bibleFolder, name)
        return { path: filePath, name: name.replace(/\.fsb$/i, ""), embutida: embutidas.has(name.toLowerCase()) }
    })
    // pasta legada (pre v0.5.6): loadScripture ainda abre dali
    try {
        const legada = path.join(app.getPath("documents"), "Bibles")
        if (legada !== bibleFolder && doesPathExist(legada)) {
            for (const name of readFolder(legada)) {
                const nome = name.replace(/\.fsb$/i, "")
                if (/\.fsb$/i.test(name) && !lista.some((x) => x.name.toLowerCase() === nome.toLowerCase())) lista.push({ path: path.join(legada, name), name: nome, legado: true })
            }
        }
    } catch (err) {
        console.error("Could not read legacy Bibles folder:", err)
    }
    return lista
}

// SHOW
export function loadShow(msg: { id: string; name: string }) {
    const showsFolder = getDataFolderPath("shows")
    const filePath = path.join(showsFolder, (msg.name || msg.id) + ".show")
    const show = loadFile(filePath, msg.id)

    return show
}

function getVersion() {
    try {
        return app.getVersion()
    } catch (err) {
        console.error("Could not get version:", err)
        return "0.0.0"
    }
}

async function getConversationId(teamId: string): Promise<string | null> {
    return ChurchAppsChat.getOrCreateConversation(teamId)
}

async function sendSocketMessage(data: { churchId: string; teamId: string; displayName: string; content: string }): Promise<boolean> {
    const conversationId = await ChurchAppsChat.getOrCreateConversation(data.teamId)
    if (!conversationId) return false
    return ChurchAppsChat.sendMessage({ churchId: data.churchId, conversationId, displayName: data.displayName, content: data.content })
}

function getOS() {
    return { platform: os.platform(), name: os.hostname(), arch: os.arch() } as OS
}

function getDeviceName() {
    return (os.hostname() || "").replace(".local", "")
}

function checkRamUsage() {
    const total = os.totalmem()
    const free = os.freemem()

    return { total, free, performanceMode: shouldEnablePerformanceMode() }

    function shouldEnablePerformanceMode() {
        const totalGB = total / 1024 / 1024 / 1024
        const lowTotalRAM = totalGB <= 8

        const usedPercent = (total - free) / total
        const highUsage = usedPercent > 0.98

        return lowTotalRAM || highUsage
    }
}

// URL: open url in default web browser
export const openURL = (url: string) => {
    shell.openExternal(url)
    return
}

async function searchLyrics({ artist, title }: { artist: string; title: string }) {
    const songs = await LyricSearch.search(artist, title)
    return songs
}

async function getLyrics({ song }: { song: LyricSearchResult }) {
    const lyrics = await LyricSearch.get(song)
    return { lyrics, source: song.source, title: song.title, artist: song.artist }
}

// GET DEVICE MEDIA PERMISSION
function getPermission(id: "camera" | "microphone" | "screen") {
    if (process.platform !== "darwin") return

    if (id === "screen") systemPreferences.getMediaAccessStatus(id)
    else systemPreferences.askForMediaAccess(id)
}

// AliancaShow leva J (TELAS): telas com a marca da cabine (a gaveta recusa) e janelas SEM as nossas (aliancaJanelaLogica.fontesDaGaveta)
function getScreens(type: "window" | "screen" = "screen"): Promise<FonteDaGaveta[]> {
    return new Promise((resolve) => {
        desktopCapturer
            .getSources({ types: [type] })
            .then((sources) => resolve(fontesDaGaveta(type, sources, type === "window" ? nossasJanelas() : [], type === "screen" ? cabineAtual() : null)))
            .catch((err) => {
                console.error("Could not get screens:", err)
                resolve([])
            })
    })
}

// RECORDER
// only open once per session
let systemOpened = false
export function saveRecording(data: { blob: ArrayBuffer; name: string }) {
    const folder = getDataFolderPath("recordings")
    const filePath = path.join(folder, data.name)

    const buffer = Buffer.from(data.blob)
    writeFile(filePath, buffer)

    if (!systemOpened) {
        openInSystem(folder)
        systemOpened = true
    }
}

// ERROR LOGGER
const maxLogLength = 250
export function logError(log: ErrorLog, key: "main" | "renderer" | "request" = "renderer") {
    if (!isProd) log.dev = true

    const storedLog = getStore("ERROR_LOG")

    let previousLog = storedLog[key] || []
    previousLog.push(log)

    if (previousLog.length > maxLogLength) previousLog = previousLog.slice(previousLog.length - maxLogLength)
    if (!previousLog.length) return

    // _store.ERROR_LOG?.clear()
    _store.ERROR_LOG?.set({ [key]: previousLog })
}

const ERROR_FILTER = [
    "ENOENT: no such file or directory", // file/folder does not exist
    "::internal::", // internal errors (v8 / partition_alloc)
    "crash_reporter::DumpWithoutCrashing", // chromium crashes
    "ERR_INTERNET_DISCONNECTED", // internet disconnected
    "First argument to DataView constructor must be an ArrayBuffer" // mp4box issue
]
/**
 * leva K: o handler NUNCA lanca. Antes `err.message.includes` (com `throw "texto"` ou `throw null`) ou um logError que falhasse ao gravar o
 * error_log.json lancavam DENTRO do handler, e o Node encerrava o processo com codigo 7, calado. Os erros do filtro deixam de sumir:
 * contam no registro de queda (aliancaRegistroQueda.ts; a primeira de cada padrao vai ao quedas.log). A excecao inteira o registro ja
 * pegou antes (uncaughtExceptionMonitor).
 */
export function tratarErroSolto(err: unknown, tipo: "Uncaught Exception" | "Unhandled Rejection" = "Uncaught Exception") {
    try {
        const { mensagem } = textoDoErro(err)
        const padrao = ERROR_FILTER.find((a) => mensagem.includes(a))
        if (padrao) return erroFiltrado(padrao, mensagem)
        logError(createLog(err, tipo), "main")
    } catch (e) {
        try {
            console.error("[registro] o handler de erro do main falhou (o app segue):", textoDoErro(e).mensagem)
        } catch {
            // nada: o handler nunca lanca
        }
    }
}
export function catchErrors() {
    process.on("uncaughtException", (err) => tratarErroSolto(err))
    process.on("unhandledRejection", (motivo) => tratarErroSolto(motivo, "Unhandled Rejection"))
}

export function createLog(err: unknown, tipo = "Uncaught Exception") {
    const t = textoDoErro(err)
    return {
        time: new Date(),
        os: process.platform || "Unknown",
        version: getVersion(),
        type: tipo,
        source: "See stack",
        message: t.mensagem,
        stack: t.pilha
    } as ErrorLog
}

// AliancaShow: autoErrorReport removido. Ela so inicializava o Sentry do autor
// e ja retornava cedo em qualquer fork, pela comparacao de app.name.

// STORE MEDIA AS BASE64
// function storeMedia(files: { id: string; path: string }[]) {
//     let encodedFiles: { id: string; content: string }[] = []
//     files.forEach(({ id, path }) => {
//         let content = readFile(path, "base64")
//         encodedFiles.push({ id, content })
//     })
//     return encodedFiles
// }

// cabine-5 (aprovado pelo André 19/nov): "Apagar do computador" da biblioteca de midia. Quem decide e o processo principal (caixa nativa), nao a tela.
// leva 33: o lote inteiro numa caixa so; um arquivo por vez, em sequencia, depois do sim; devolve os caminhos ORIGINAIS que foram apagados
// revisao M2: um lote por vez tambem aqui (a trava da tela solta no prazo do pedido; a caixa e a Lixeira podem seguir depois dele)
let lixeiraOcupada = false
async function mandarParaLixeira(caminhos: string[], usos: { noRoteiroOuShows: number; noAr?: number } | undefined): Promise<{ apagados: string[]; falhas: { caminho: string; mensagem: string }[]; cancelado: boolean; ocupado?: boolean }> {
    if (lixeiraOcupada) return { apagados: [], falhas: [], cancelado: true, ocupado: true }
    lixeiraOcupada = true
    try {
        return await mandarLote(caminhos, usos)
    } finally {
        lixeiraOcupada = false
    }
}
async function mandarLote(caminhos: string[], usos: { noRoteiroOuShows: number; noAr?: number } | undefined): Promise<{ apagados: string[]; falhas: { caminho: string; mensagem: string }[]; cancelado: boolean }> {
    const ehArquivo = (abs: string) => !!fs.statSync(abs, { throwIfNoEntry: false })?.isFile()
    const { validos, recusados } = separarParaLixeira(caminhos, ehArquivo, (c) => path.resolve(c || ""))
    if (!validos.length) return { apagados: [], falhas: recusados, cancelado: false }
    const opcoes: Electron.MessageBoxOptions = caixaDaLixeira(validos, recusados, usos)
    const janela = getMainWindow()
    const r = janela ? await dialog.showMessageBox(janela, opcoes) : await dialog.showMessageBox(opcoes)
    if (r.response !== 0) return { apagados: [], falhas: [], cancelado: true }
    const apagados: string[] = []
    const falhas: { caminho: string; mensagem: string }[] = []
    for (const c of validos) {
        const alvo = path.resolve(c)
        try {
            await shell.trashItem(alvo)
        } catch (e) {
            falhas.push({ caminho: c, mensagem: "A Lixeira não aceitou o arquivo (rede/OneDrive?): " + c })
            continue
        }
        if (fs.existsSync(alvo)) falhas.push({ caminho: c, mensagem: "O arquivo continua no lugar depois da Lixeira: " + c })
        else apagados.push(c)
    }
    return { apagados, falhas: [...recusados, ...falhas], cancelado: false }
}
