import { gravarCampoAberto } from "./aliancaCampoAberto"
import { aliancaTela } from "./aliancaTelaEstado"
import { get, writable } from "svelte/store"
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

// AliancaShow (riscos do fechar N1/N2/A2): um fechar de cada vez, com numero, fase e validade.
// - fase "save": esperando um save responder. UM timer (TETO_FECHAR_MS) decide se passar disso: pergunta ao operador (janela Sair);
//   no fechar do sistema (Windows desligando, SIGTERM) fecha mesmo assim.
// - fase "fim": o save respondeu; nuvem e closeApp. Sem teto (a nuvem tem o dela), mas a marca vence em VALIDADE_FECHAR_MS.
// - o SAVE2 so fecha se trouxer o numero do fechar atual (customTriggers.aliancaFechar): resposta atrasada de um fechar velho nao fecha.
const TETO_FECHAR_MS = 20000
const VALIDADE_FECHAR_MS = 6 * 60 * 1000
type Fechar = { n: number; desde: number; sistema: boolean; fase: "save" | "fim" }
let fechar: Fechar | null = null
let ultimoFechar = 0
let timerDoFechar: ReturnType<typeof setTimeout> | null = null
let appFechando = false
/** N2: o fechar parou no teto (o salvamento nao respondeu); a janela Sair diz isso */
export const fecharParouNoTeto = writable(false)

/** o fechar em curso, ou null; uma marca vencida e descartada (nunca prende o X) */
function fecharAtual(): Fechar | null {
    if (fechar && Date.now() - fechar.desde > VALIDADE_FECHAR_MS) {
        console.warn("[fechar] marca do fechar vencida (" + Math.round((Date.now() - fechar.desde) / 1000) + " s); comeco de novo")
        soltarFechar()
    }
    return fechar
}
function comecarFechar(sistema: boolean): Fechar {
    fecharParouNoTeto.set(false)
    fechar = { n: ++ultimoFechar, desde: Date.now(), sistema, fase: "save" }
    return fechar
}
function soltarFechar() {
    fechar = null
    if (timerDoFechar) clearTimeout(timerDoFechar)
    timerDoFechar = null
}
/** fase "save": arma o teto uma vez so (a fila e o save seguinte contam do comeco da espera) */
function esperarSave(f: Fechar) {
    f.fase = "save"
    if (timerDoFechar) return
    timerDoFechar = setTimeout(() => passouDoTeto(f.n), TETO_FECHAR_MS)
}
function entrarNoFim(f: Fechar) {
    f.fase = "fim"
    if (timerDoFechar) clearTimeout(timerDoFechar)
    timerDoFechar = null
}
function mostrarFechando() {
    alertMessage.set("actions.closing")
    activePopup.set("alert")
}
/** N2: o save nao respondeu no teto. Operador: volta "nao salvo" e pergunta. Sistema: fecha mesmo assim (decisao do André) */
function passouDoTeto(n: number) {
    timerDoFechar = null
    const f = fechar
    if (!f || f.n !== n || f.fase !== "save") return
    console.error("[fechar] o salvamento nao respondeu em " + TETO_FECHAR_MS / 1000 + " s" + (f.sistema ? "; o sistema pediu: fecho assim mesmo" : "; pergunto ao operador"))
    if (f.sistema) {
        entrarNoFim(f)
        closeApp()
        return
    }
    soltarFechar()
    if (pedidoNaFila) pedidoNaFila.close = false
    saved.set(false)
    fecharParouNoTeto.set(true)
    activePopup.set("unsaved")
}

export function save(closeWhenFinished = false, customTriggers: SaveActions = {}) {
    startAutosave() // reset auto save timer

    // fechar: usa o fechar em curso ou comeca um (o teto do N2 so conta a espera pelo save)
    let f: Fechar | null = null
    if (closeWhenFinished) {
        f = fecharAtual() || comecarFechar(false)
        esperarSave(f)
    }

    // salvando: guarda o pedido (varios viram um save normal; fechar vence) e roda quando o atual responder
    if (get(statusIndicator) === "saving") {
        pedidoNaFila = { close: !!pedidoNaFila?.close || closeWhenFinished, triggers: pedidoNaFila ? {} : customTriggers }
        // N2: o fechar na fila mostra "Fechando..." (antes nao aparecia nada)
        if (closeWhenFinished) mostrarFechando()
        return
    }
    // o SAVE2 deste save so fecha o app se o numero for o do fechar atual
    if (f) customTriggers = { ...customTriggers, aliancaFechar: f.n }

    console.info("SAVING...")
    if ((!customTriggers.autosave || !get(saved)) && !customTriggers.backup) {
        setStatus("saving")
        customActionActivation("save")
    }

    if (closeWhenFinished) mostrarFechando()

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
    let f: Fechar | null = null
    if (doMain) {
        if (emVoo > 0) emVoo--
        ultimaFalhou = !!customTriggers?.aliancaFalhas?.length
        if (!ultimaFalhou) fecharParouNoTeto.set(false)
        // N2/N1: so fecha o SAVE2 que traz o numero do fechar atual (resposta atrasada de um fechar velho grava, mas nao fecha)
        if (closeWhenFinished) {
            const atual = fecharAtual()
            // so na fase "save": um SAVE2 repetido do mesmo fechar nao entra no rabo duas vezes
            if (atual && customTriggers?.aliancaFechar === atual.n && atual.fase === "save") f = atual
            else closeWhenFinished = false
        }
    } else if (closeWhenFinished) {
        // N1: ja ha um fechar em curso (segundo X, "Sair" durante a espera): o primeiro continua
        if (fecharAtual()) return mostrarFechando()
        f = comecarFechar(false)
        try {
            // fechar com tudo "salvo" enquanto um save ainda grava: espera a resposta dele (teto do N2: passouDoTeto) antes de fechar
            const esperou = emVoo > 0
            if (esperou) {
                esperarSave(f)
                while (emVoo > 0 && fechar === f) await new Promise((r) => setTimeout(r, 100))
                // o teto ja decidiu (janela Sair, ou o sistema fechou)
                if (fechar !== f) return
            }
            // a ultima gravacao falhou: nunca fecha calado, mesmo que algo tenha posto `saved` em true depois
            // (volta `saved` a false para a janela mostrar "Salvar e sair" de novo e "Sair sem salvar", nunca um laco de "Sair")
            if (ultimaFalhou) {
                // A2: o sistema pediu para fechar (Windows desligando): fecha mesmo com a falha, sem a janela Sair
                if (f.sistema) {
                    console.error("[fechar] a gravacao falhou, mas o sistema pediu para fechar: fecho assim mesmo")
                    entrarNoFim(f)
                    return closeApp()
                }
                soltarFechar()
                saved.set(false)
                return activePopup.set("unsaved")
            }
            // o que mudou enquanto o save em voo gravava ainda nao esta no disco: grava e so entao fecha (mesmo fechar)
            if (esperou && !get(saved)) return save(true)
        } catch (e) {
            if (fechar === f) soltarFechar()
            throw e
        }
    }
    if (doMain && ultimaFalhou) {
        // o main nao conseguiu gravar (arquivo preso, disco): fica "nao salvo" e nunca fecha; o aviso em pt-BR e do aliancaSalvarLogo
        saved.set(false)
        const fecharNaFila = !!pedidoNaFila?.close
        pedidoNaFila = null
        setStatus("", 0)
        const fa = f || (fecharNaFila ? fecharAtual() : null)
        // A2: o sistema pediu para fechar (Windows desligando): fecha mesmo com a falha, para o Windows seguir (decisao do André)
        if (fa?.sistema) {
            console.error("[fechar] a gravacao falhou, mas o sistema pediu para fechar: fecho assim mesmo")
            entrarNoFim(fa)
            closeApp()
            return
        }
        if (closeWhenFinished || fecharNaFila) {
            soltarFechar()
            activePopup.set("unsaved")
        }
        return
    }
    if (doMain && pedidoNaFila) {
        const p = pedidoNaFila
        pedidoNaFila = null
        setStatus("", 0)
        // o save do fechar respondeu: o teto do save seguinte conta de novo (mede "um save sem resposta", nao o fechar inteiro)
        if (f) entrarNoFim(f)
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
            if (!f) return
            entrarNoFim(f)
            mostrarFechando()
        }

        let shouldSync = true
        if (customTriggers?.autosave) {
            // don't sync if already saved or if a slide is currently outputted
            if (alreadySaved || !isOutCleared("slide")) shouldSync = false
        }
        // A2: no fechar do sistema (Windows desligando) a nuvem e pulada: segurar o Windows ate 5 min nao serve
        if (f?.sistema) shouldSync = false

        try {
            if (shouldSync) await syncWithCloud(false, closeWhenFinished)

            if (closeWhenFinished) {
                // N1: o fechar foi solto ou trocado enquanto a nuvem rodava: nao fecha por ele
                if (fechar !== f) return
                await socketDisconnect()
                closeApp()
            }
        } catch (e) {
            // N1: falhou antes de fechar: solta a marca para o proximo X tentar de novo (o erro segue como antes)
            if (f && fechar === f) soltarFechar()
            throw e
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

    // Drive antigo: o fechar segue pelo SYNC_DATA (receivers.ts); a marca nao fica presa nele. O sistema nao espera o Drive
    if (f?.sistema) return closeApp()
    if (f) soltarFechar()
    syncDrive(false, closeWhenFinished)
}

export function initializeClosing(skipPopup = false) {
    // N1: ja ha um fechar em curso (segundo X, menu Sair, Windows desligando): o primeiro continua; so mostra "Fechando..." de novo
    const atual = fecharAtual()
    if (atual) {
        // A2: o sistema pediu (Main.CLOSE com true): este fechar passa a fechar sempre e sem nuvem
        if (skipPopup) atual.sistema = true
        return mostrarFechando()
    }
    // A2: Main.CLOSE com true = o sistema pediu (Windows desligando/reiniciando/saindo, SIGTERM, SIGINT): sem pergunta, sempre um save
    // completo (o main pula o que ja esta igual no disco), sem nuvem, e fecha mesmo se a gravacao falhar
    if (skipPopup) {
        comecarFechar(true)
        return gravarCampoAberto(() => save(true), { agora: true })
    }
    gravarCampoAberto(fecharDaPessoa)
}

function fecharDaPessoa() {
    // o segundo X pode ter chegado enquanto o campo era gravado
    if (fecharAtual()) return mostrarFechando()
    // don't save automatically if an error has happened in case it breaks something
    if (get(special).showClosePopup || get(errorHasOccurred)) activePopup.set("unsaved")
    // "saved" does not count for all minor changes, but should be fine
    else if (get(saved)) saveComplete({ closeWhenFinished: true })
    else save(true)
}

export async function closeApp() {
    // N1: fecha uma vez so (segundo clique, resposta atrasada da nuvem)
    if (appFechando) return
    appFechando = true
    // o Main.CLOSE nao fechou em 15 s (janela do main ja sem referencia): solta, para o X nao ficar mudo
    setTimeout(() => {
        console.warn("[fechar] o app nao fechou 15 s depois do pedido; o X volta a valer")
        appFechando = false
        soltarFechar()
    }, 15000)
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
