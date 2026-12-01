import { aliancaTela } from "./aliancaTelaEstado"
import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import type { Projects } from "../../types/Projects"
import type { Shows } from "../../types/Show"
import { customActionActivation } from "../components/actions/actions"
import { stopAllInteractions } from "../components/drawer/pages/interactions"
import { clone, keysToID, removeDeleted } from "../components/helpers/array"
import { isOutCleared } from "../components/helpers/output"
import { sendMain } from "../IPC/main"
import {
    actionTags,
    actions,
    activePopup,
    activeProject,
    alertMessage,
    alertUpdates,
    audioChannelsData,
    audioEffects,
    audioFolders,
    audioPlaylists,
    audioRouting,
    autoOutput,
    autosave,
    calendarAddShow,
    calendars,
    categories,
    cloudSyncData,
    contentProviderData,
    customMetadata,
    customizedIcons,
    dataPath,
    deletedDefaults,
    deletedShows,
    disabledServers,
    drawSettings,
    drawer,
    drawerTabsData,
    driveData,
    driveKeys,
    effects,
    effectsLibrary,
    emitters,
    eqPresets,
    errorHasOccurred,
    events,
    folders,
    formatNewShow,
    fullColors,
    globalRegexes,
    globalTags,
    groupNumbers,
    groups,
    interactions,
    labelsDisabled,
    language,
    lockedOverlays,
    maxConnections,
    media,
    mediaFolders,
    mediaOptions,
    mediaTags,
    metronome,
    obsData,
    openedFolders,
    outLocked,
    outputs,
    overlayCategories,
    overlays,
    playerTags,
    playerVideos,
    ports,
    profiles,
    projectTemplates,
    projects,
    providerConnections,
    redoHistory,
    remotePassword,
    renamedShows,
    resized,
    saved,
    scriptureSettings,
    scriptures,
    scripturesCache,
    serverData,
    shows,
    showsCache,
    showsPath,
    slidesOptions,
    sorted,
    special,
    splitLines,
    stageShows,
    statusIndicator,
    styles,
    templateCategories,
    templates,
    textCache,
    theme,
    themes,
    timeFormat,
    timecode,
    timeline,
    timerTags,
    timers,
    transitionData,
    undoHistory,
    usageLog,
    variableTags,
    variables,
    videoMarkers
} from "../stores"
import type { SaveActions, SaveData, SaveList, SaveListSettings, SaveListSyncedSettings } from "./../../types/Save"
import { audioStreams, companion } from "./../stores"
import { rastreioDeSalvos } from "./aliancaShowsSalvos"
import { socketDisconnect, syncWithCloud } from "./cloudSync"
import { newToast, setStatus, startAutosave } from "./common"
import { syncDrive } from "./drive"
import { autoDisableRemoteController, stopRemoteController } from "./remoteController"

// AliancaShow (leva B, "aprovo salvar-logo"): um pedido de save durante outro nao some mais (roda quando o atual responder);
// "salvo" vale a partir do clone; falha de gravacao do main deixa "nao salvo" e nunca fecha o app
let pedidoNaFila: { close: boolean; triggers: SaveActions } | null = null
let estavaSalvo = true
let emVoo = 0
let ultimaFalhou = false
/** um save completo ja clonou os dados e o main ainda nao respondeu (a gravacao leve espera por ele: aliancaSalvarLogo) */
export const salvamentoEmVoo = () => emVoo > 0

export function save(closeWhenFinished = false, customTriggers: SaveActions = {}) {
    startAutosave() // reset auto save timer

    // salvando: guarda o pedido (varios viram um save normal; fechar vence) e roda quando o atual responder
    if (get(statusIndicator) === "saving") {
        pedidoNaFila = { close: !!pedidoNaFila?.close || closeWhenFinished, triggers: pedidoNaFila ? {} : customTriggers }
        return
    }

    console.info("SAVING...")
    if ((!customTriggers.autosave || !get(saved)) && !customTriggers.backup) {
        setStatus("saving")
        customActionActivation("save")
    }

    if (closeWhenFinished) {
        alertMessage.set("actions.closing")
        activePopup.set("alert")
    }

    // reset auto backup timer
    if (customTriggers.backup) {
        special.update((s) => {
            // subtract one hour from time to keep it relatively the same with each backup
            s.autoBackupPrevious = Date.now() - 3600000
            return s
        })
    }

    const { SETTINGS: settings, SYNCED_SETTINGS: syncedSettings } = montarConfiguracoes()

    const allSavedData: SaveData = {
        // SETTINGS
        SETTINGS: settings,
        SYNCED_SETTINGS: syncedSettings,
        // SHOWS
        SHOWS: get(shows),
        STAGE: get(stageShows),
        // STORES
        PROJECTS: { projects: get(projects), folders: get(folders), projectTemplates: get(projectTemplates) },
        OVERLAYS: get(overlays),
        TEMPLATES: get(templates),
        EVENTS: get(events),
        MEDIA: get(media),
        THEMES: get(themes),
        DRIVE_API_KEY: get(driveKeys),
        // CACHES SAVED TO MULTIPLE FILES
        showsCache: get(showsCache),
        scripturesCache: get(scripturesCache),
        deletedShows: get(deletedShows),
        renamedShows: get(renamedShows),
        // CACHES
        CACHE: { text: get(textCache) },
        HISTORY: { undo: get(undoHistory), redo: get(redoHistory) },
        USAGE: get(usageLog),
        // SAVE INFO DATA
        closeWhenFinished,
        customTriggers
    }

    // catálogo do Sirvo: guarda o que está indo para o disco (vira "salvo" quando o main confirmar)
    if (!customTriggers.backup) rastreioDeSalvos.salvando(get(showsCache))

    const saveData = clone(allSavedData)

    deletedShows.set([])
    renamedShows.set([])
    // "salvo" vale a partir do CLONE: o que mudar enquanto o disco grava poe `saved` em false de novo e fica false depois da resposta.
    // O backup automatico so grava o SETTINGS no main (isAutoBackupOnly): esse nao marca salvo.
    estavaSalvo = get(saved)
    if (!(customTriggers.backup && customTriggers.isAutoBackup && !customTriggers.autosave && !closeWhenFinished)) saved.set(true)
    emVoo++

    if (customTriggers.backup) newToast("settings.backup_started")
    // trigger toast before saving
    setTimeout(() => sendMain(Main.SAVE, saveData))
}

/** AliancaShow (leva B): SETTINGS e SYNCED_SETTINGS como o save grava (so mudou de lugar); a gravacao leve (aliancaSalvarLogo) usa a mesma montagem */
export function montarConfiguracoes(): { SETTINGS: { [key in SaveListSettings]: any }; SYNCED_SETTINGS: { [key: string]: any } } {
    // strip runtime state that should not save
    const sanitizedOutputs = clone(get(outputs))
    Object.values(sanitizedOutputs).forEach((out: any) => {
        if (out.webrtcData) out.webrtcData.streaming = false
        if (out.rtmpData) out.rtmpData.streaming = false
        // AliancaShow: a foto do slide e so da sessao (ao reabrir, sem foto, le ao vivo como sempre)
        if (out.out?.slide?.foto) delete out.out.slide.foto
    })

    const settings: { [key in SaveListSettings]: any } = {
        initialized: true,
        activeProject: get(activeProject),
        alertUpdates: get(alertUpdates),
        audioFolders: get(audioFolders),
        autoOutput: get(autoOutput),
        maxConnections: get(maxConnections),
        ports: get(ports),
        disabledServers: get(disabledServers),
        serverData: get(serverData),
        autosave: get(autosave),
        timeFormat: get(timeFormat),
        // events: get(events),
        showsPath: get(showsPath), // DEPRECATED
        dataPath: get(dataPath), // DEPRECATED
        lockedOverlays: get(lockedOverlays),
        drawer: get(drawer),
        drawerTabsData: get(drawerTabsData),
        groupNumbers: get(groupNumbers),
        fullColors: get(fullColors),
        formatNewShow: get(formatNewShow),
        labelsDisabled: get(labelsDisabled),
        language: get(language),
        mediaFolders: get(mediaFolders),
        mediaOptions: get(mediaOptions),
        openedFolders: get(openedFolders),
        outLocked: get(outLocked),
        outputs: sanitizedOutputs,
        sorted: get(sorted),
        remotePassword: get(remotePassword),
        resized: get(resized),
        aliancaTela: get(aliancaTela),
        slidesOptions: get(slidesOptions),
        splitLines: get(splitLines),
        // templates: get(templates),
        theme: get(theme),
        transitionData: get(transitionData),
        // themes: get(themes),
        audioChannelsData: get(audioChannelsData),
        cloudSyncData: get(cloudSyncData),
        driveData: get(driveData),
        calendarAddShow: get(calendarAddShow),
        metronome: get(metronome),
        audioEffects: get(audioEffects),
        eqPresets: get(eqPresets),
        effectsLibrary: get(effectsLibrary),
        special: get(special),
        timeline: get(timeline),
        timecode: get(timecode),
        contentProviderData: get(contentProviderData),
        obsData: get(obsData)
    }

    const syncedSettings: { [key: string]: any } = {}
    Object.entries(getSyncedSettings()).forEach(([key, store]) => {
        syncedSettings[key] = get(store)
    })

    return { SETTINGS: settings, SYNCED_SETTINGS: syncedSettings }
}

export function getSyncedSettings(): { [key in SaveListSyncedSettings]: any } {
    return {
        categories,
        drawSettings,
        groups,
        overlayCategories,
        scriptures,
        scriptureSettings,
        templateCategories,
        styles,
        profiles,
        timers,
        variables,
        interactions,
        audioStreams,
        audioPlaylists,
        midiIn: actions,
        emitters,
        playerVideos,
        videoMarkers,
        calendars,
        mediaTags,
        playerTags,
        actionTags,
        variableTags,
        timerTags,
        customizedIcons,
        companion,
        globalTags,
        globalRegexes,
        customMetadata,
        effects,
        audioRouting,
        deletedDefaults
    }
}

export async function saveComplete({ closeWhenFinished, customTriggers }: { closeWhenFinished: boolean; customTriggers?: SaveActions }) {
    // a gravacao leve (aliancaSalvarLogo) tem ouvinte proprio do SAVE2: aqui nada muda
    if (customTriggers?.aliancaLeve) return
    // o SAVE2 do main sempre traz customTriggers; a janela Sair e o Unsaved chamam direto, sem
    const doMain = !!customTriggers
    if (doMain) {
        if (emVoo > 0) emVoo--
        ultimaFalhou = !!customTriggers?.aliancaFalhas?.length
    } else if (closeWhenFinished) {
        // fechar com tudo "salvo" enquanto um save ainda grava: espera a resposta dele (ate 10 s) antes de fechar
        const esperou = emVoo > 0
        const t0 = Date.now()
        while (emVoo > 0 && Date.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 100))
        // a ultima gravacao falhou: nunca fecha calado, mesmo que algo tenha posto `saved` em true depois
        // (volta `saved` a false para a janela mostrar "Salvar e sair" de novo e "Sair sem salvar", nunca um laco de "Sair")
        if (ultimaFalhou) {
            saved.set(false)
            return activePopup.set("unsaved")
        }
        // o que mudou enquanto o save em voo gravava ainda nao esta no disco: grava e so entao fecha
        if (esperou && !get(saved)) return save(true)
    }
    if (doMain && ultimaFalhou) {
        // o main nao conseguiu gravar (arquivo preso, disco): fica "nao salvo" e nunca fecha; o aviso em pt-BR e do aliancaSalvarLogo
        saved.set(false)
        const fecharNaFila = !!pedidoNaFila?.close
        pedidoNaFila = null
        setStatus("", 0)
        if (closeWhenFinished || fecharNaFila) activePopup.set("unsaved")
        return
    }
    if (doMain && pedidoNaFila) {
        const p = pedidoNaFila
        pedidoNaFila = null
        setStatus("", 0)
        save(p.close || closeWhenFinished, p.triggers)
        return
    }
    const alreadySaved = doMain ? estavaSalvo : get(saved)
    if (!customTriggers?.backup) rastreioDeSalvos.salvo()
    if (!closeWhenFinished) {
        if ((!customTriggers?.autosave || !alreadySaved) && !customTriggers?.backup) setStatus("saved", 1)

        console.info("SAVED!")
    }

    // cloud sync (only when autosaving or closing)
    if ((customTriggers?.autosave || closeWhenFinished) && (get(providerConnections).churchApps || !get(driveData)?.mainFolderId)) {
        if (closeWhenFinished) {
            alertMessage.set("actions.closing")
            activePopup.set("alert")
        }

        let shouldSync = true
        if (customTriggers?.autosave) {
            // don't sync if already saved or if a slide is currently outputted
            if (alreadySaved || !isOutCleared("slide")) shouldSync = false
        }

        if (shouldSync) await syncWithCloud(false, closeWhenFinished)

        if (closeWhenFinished) {
            await socketDisconnect()
            closeApp()
        }
        return
    }

    if (customTriggers?.backup || customTriggers?.reset) return

    // DEPRECATED drive sync
    const mainFolderId = get(driveData)?.mainFolderId
    if (!mainFolderId || get(driveData)?.disabled === true || !Object.keys(get(driveKeys)).length) {
        if (closeWhenFinished) closeApp()

        return
    }

    syncDrive(false, closeWhenFinished)
}

export function initializeClosing(skipPopup = false) {
    // don't save automatically if an error has happened in case it breaks something
    if (!skipPopup && (get(special).showClosePopup || get(errorHasOccurred))) activePopup.set("unsaved")
    // "saved" does not count for all minor changes, but should be fine
    else if (get(saved)) saveComplete({ closeWhenFinished: true })
    else save(true)
}

export async function closeApp() {
    try {
        const timeout = <T>(promise: Promise<T>, ms: number): Promise<T | void> => {
            return Promise.race([promise, new Promise<void>((resolve) => setTimeout(resolve, ms))])
        }

        await timeout(stopAllInteractions(), 500)
        await timeout(stopRemoteController(), 500)
        autoDisableRemoteController()
    } catch (e) {
        console.error("Could not stop interactions before closing!", e)
    }

    sendMain(Main.CLOSE)
}

// GET SAVED STATE

export function unsavedUpdater() {
    const cachedValues: { [key: string]: string } = {}
    const s = { ...saveList, folders, projects, showsCache, stageShows, deletedShows, renamedShows }

    let initialized = false
    Object.keys(s).forEach((id) => {
        if (!s[id]) return

        s[id].subscribe((a: any) => {
            if (customSavedListener[id] && a) {
                a = customSavedListener[id](clone(a))
                let stringObj
                try {
                    stringObj = JSON.stringify(a)
                } catch {
                    return
                }
                if (cachedValues[id] === stringObj) return

                cachedValues[id] = stringObj
            }

            if (!initialized) return
            // o save esvazia deletedShows/renamedShows depois do clone: isso nao e mudanca (leva B)
            if ((id === "deletedShows" || id === "renamedShows") && !a?.length) return

            saved.set(false)
            if (id === "deletedShows" || id === "renamedShows") {
                setTimeout(() => saved.set(false))
            }
        })

        // set cached custom listener on load
        let store = get(s[id])
        if (customSavedListener[id] && store) {
            store = customSavedListener[id](clone(store))
            try {
                cachedValues[id] = JSON.stringify(store)
            } catch (e) {
                console.debug("Could not cache custom listener value for:", id, e)
            }
        }
    })

    initialized = true
}

const customSavedListener = {
    showsCache: (data: Shows) => {
        if (!data) return data
        Object.keys(data).forEach((id) => {
            if (!data[id]?.slides) return

            delete (data[id] as any).timestamps
            delete (data[id] as any).settings

            Object.values(data[id].slides).forEach((slide) => {
                if (!slide) return
                delete slide.id
            })
        })

        return data
    },
    projects: (data: Projects) => {
        if (!data) return data
        removeDeleted(keysToID(data)).forEach((a) => {
            data[a.id].shows?.map((show) => {
                delete show.layout
            })
        })

        return data
    }
}

const saveList: { [key in SaveList]: any } = {
    initialized: null,
    activeProject: null,
    alertUpdates,
    audioFolders,
    autoOutput,
    categories,
    autosave,
    timeFormat,
    maxConnections,
    ports,
    disabledServers,
    serverData,
    events,
    showsPath: null,
    dataPath: null,
    lockedOverlays: null,
    drawer: null,
    drawerTabsData: null,
    drawSettings,
    groupNumbers,
    fullColors,
    formatNewShow,
    groups,
    labelsDisabled,
    language,
    mediaFolders,
    mediaOptions,
    openedFolders: null,
    outLocked: null,
    outputs: null,
    sorted: null,
    styles,
    profiles,
    overlayCategories,
    overlays,
    playerVideos,
    remotePassword,
    resized: null,
    aliancaTela: null,
    scriptures,
    scriptureSettings,
    slidesOptions,
    splitLines,
    templateCategories,
    templates,
    timers,
    variables,
    interactions,
    audioStreams,
    audioPlaylists,
    theme,
    themes,
    transitionData,
    audioChannelsData,
    midiIn: actions,
    emitters,
    videoMarkers,
    calendars: null,
    mediaTags,
    playerTags,
    actionTags,
    variableTags,
    timerTags,
    customizedIcons,
    driveKeys,
    cloudSyncData,
    driveData,
    calendarAddShow: null,
    metronome: null,
    audioEffects: null,
    eqPresets: null,
    effectsLibrary: null,
    special,
    timeline: null,
    timecode: null,
    companion: null,
    globalTags,
    globalRegexes: null,
    customMetadata: null,
    contentProviderData,
    obsData: null,
    effects,
    audioRouting,
    deletedDefaults: null
}
