import type { Bible } from "json-bible/lib/Bible"
import type { Event } from "./Calendar"
import type { History, HistoryNew } from "./History"
import type { Media } from "./Main"
import type { Folders, Projects } from "./Projects"
import type { Themes } from "./Settings"
import type { Overlays, Shows, Templates, TrimmedShows } from "./Show"
import type { StageLayouts } from "./Stage"

export type SaveList = SaveListSettings | SaveListSyncedSettings | "themes" | "events" | "templates" | "overlays" | "driveKeys"

export type SaveListSyncedSettings =
    | "categories"
    | "drawSettings"
    | "overlayCategories"
    | "templateCategories"
    | "styles"
    | "profiles"
    | "timers"
    | "variables"
    | "interactions"
    | "audioStreams"
    | "audioPlaylists"
    | "scriptures"
    | "scriptureSettings"
    | "groups"
    | "midiIn"
    | "emitters"
    | "playerVideos"
    | "videoMarkers"
    | "calendars"
    | "mediaTags"
    | "playerTags"
    | "actionTags"
    | "variableTags"
    | "timerTags"
    | "customizedIcons"
    | "companion"
    | "globalTags"
    | "globalRegexes"
    | "customMetadata"
    | "effects"
    | "audioRouting"
    | "deletedDefaults"

export type SaveListSettings =
    | "initialized"
    | "activeProject"
    | "alertUpdates"
    | "audioFolders"
    | "autoOutput"
    | "autosave"
    | "timeFormat"
    | "showsPath"
    | "dataPath"
    | "lockedOverlays"
    | "drawer"
    | "aliancaTela"
    | "drawerTabsData"
    | "groupNumbers"
    | "fullColors"
    | "formatNewShow"
    | "labelsDisabled"
    | "language"
    | "maxConnections"
    | "mediaFolders"
    | "mediaOptions"
    | "openedFolders"
    | "outputs"
    | "sorted"
    | "outLocked"
    | "ports"
    | "disabledServers"
    | "serverData"
    | "remotePassword"
    | "resized"
    | "slidesOptions"
    | "splitLines"
    | "theme"
    | "transitionData"
    | "audioChannelsData"
    | "cloudSyncData"
    | "driveData"
    | "calendarAddShow"
    | "metronome"
    | "audioEffects"
    | "eqPresets"
    | "effectsLibrary"
    | "special"
    | "timeline"
    | "timecode"
    | "contentProviderData"
    | "obsData"

export interface SaveData {
    // SETTINGS
    SETTINGS: { [key in SaveListSettings]: any } | {}
    SYNCED_SETTINGS: { [key in SaveListSyncedSettings]: any } | {}
    // SHOWS
    SHOWS: TrimmedShows
    STAGE: StageLayouts
    // STORES
    PROJECTS: { projects: Projects; folders: Folders; projectTemplates: Projects }
    OVERLAYS: Overlays
    TEMPLATES: Templates
    EVENTS: { [key: string]: Event }
    MEDIA: Media
    THEMES: { [key: string]: Themes }
    DRIVE_API_KEY: any
    // CACHES SAVED TO MULTIPLE FILES
    showsCache?: Shows
    scripturesCache?: { [key: string]: Bible }
    deletedShows?: { name: string; id: string }[]
    renamedShows?: { id: string; name: string; oldName: string }[]
    // CACHES
    CACHE: { text: any }
    HISTORY: { undo: (History | HistoryNew)[]; redo: (History | HistoryNew)[] }
    USAGE: any
    // SAVE INFO DATA
    closeWhenFinished: boolean
    customTriggers: SaveActions
}
// `id`: a musica que falhou (salvar logo), para tentar de novo so ela
export type FalhaDeGravacao = { chave: string; arquivo: string; erro: string; id?: string }
export type SaveActions = {
    backup?: boolean
    isAutoBackup?: boolean
    autosave?: boolean
    reset?: boolean
    // AliancaShow (leva B): gravacao leve (so lojas de configuracao) e a resposta do main
    aliancaLeve?: boolean
    aliancaChaves?: string[]
    aliancaFalhas?: FalhaDeGravacao[]
    aliancaTempos?: { [chave: string]: number }
    /** riscos do fechar: o numero do fechar que pediu este save (so ele fecha o app) */
    aliancaFechar?: number
    /** salvar logo: ids das musicas que a gravacao leve gravou; renomear/apagar que falharam (devolvidos a loja) */
    aliancaShowsGravados?: string[]
    aliancaRenomearFalhou?: { id: string; name: string; oldName: string }[]
    aliancaApagarFalhou?: { id: string; name: string }[]
    /** salvar logo: o numero da gravacao leve (o main devolve no SAVE2; o front so aplica a resposta da leve em voo) */
    aliancaLeveN?: number
}
