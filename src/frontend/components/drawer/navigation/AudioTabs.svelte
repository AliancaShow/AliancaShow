<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import { ToMain } from "../../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../../IPC/main"
    import { activeRename, audioFolders, audioPlaylists, drawerTabsData, effectsLibrary, labelsDisabled, media } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortObject } from "../../helpers/array"
    import { addDrawerFolder } from "../../helpers/dropActions"
    import Icon from "../../helpers/Icon.svelte"
    import { countFolderMediaItems } from "../../helpers/media"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import NavigationSections from "./NavigationSections.svelte"
    import { caminhosSoltos, soltarNaGavetaDeAudio, soltarNaPlaylist } from "../../../utils/aliancaSoltarAudio"

    const profile = getAccess("audio")
    $: readOnly = profile.global === "read"

    $: activeSubTab = $drawerTabsData.audio?.activeSubTab || ""

    $: foldersList = keysToID($audioFolders)
    $: favoritesListLength = Object.values($media).filter((a) => a.audio && a.favourite).length
    $: effectsLength = $effectsLibrary.length

    let allCount = 0
    let folderLengths: { [key: string]: number } = {}
    $: if (foldersList.length) getCounts()
    async function getCounts() {
        const folderPaths = foldersList.map((a) => a.path || "")
        const data = keysToID((await requestMain(Main.READ_FOLDER, { path: folderPaths })) || {})
        const newFolderLengths: { [key: string]: number } = {}
        allCount = 0

        folderPaths.forEach((folderPath) => {
            const count = countFolderMediaItems(folderPath, data)
            newFolderLengths[folderPath] = count.folder + count.audio
            allCount += count.audio
        })

        folderLengths = newFolderLengths
    }

    $: playlists = !!Object.keys($audioPlaylists).length
    // ...(playlists ? [getAudioPlaylists($audioPlaylists)] : []),

    let sections: any[] = []
    $: sections = [
        [
            { id: "all", label: "category.all", icon: "all", count: allCount },
            { id: "favourites", label: "category.favourites", icon: "star", count: favoritesListLength, hidden: !favoritesListLength && activeSubTab !== "favourites" }
        ],
        [{ id: "inputs", label: "emitters.inputs", icon: "input" }, "SEPARATOR", { id: "metronome", label: "audio.metronome", icon: "metronome" }, { id: "mixer", label: "audio.mixer", icon: "equalizer" }],
        [{ id: "effects_library", label: "category.sound_effects", icon: "effect", count: effectsLength, hidden: !effectsLength && activeSubTab !== "effects_library" }],
        [{ id: "TITLE", label: "audio.playlists" }, ...getAudioPlaylists($audioPlaylists)],
        [{ id: "TITLE", label: "media.folders" }, ...convertToButton(foldersList, folderLengths)]
    ]

    function getAudioPlaylists(playlistUpdater) {
        if (!Object.keys(playlistUpdater).length) return []

        let playlists = sortObject(keysToID(playlistUpdater), "name")
        playlists = playlists.map((a) => {
            const count = a.songs?.length
            return { id: a.id, label: a.name, icon: "playlist", count, boxedIcon: true }
        })
        if (!playlists.length) return []

        return playlists
    }

    function convertToButton(categories: any[], lengths: { [key: string]: number }) {
        return sortObject(categories, "name").map((a) => {
            return { id: a.id, label: a.name, icon: a.icon || "folder", count: lengths[a.path], boxedIcon: true }
        })
    }

    const PICK_ID = uid()
    function addFolder() {
        sendMain(Main.OPEN_FOLDER, { channel: PICK_ID })
    }
    let listenerId = receiveToMain(ToMain.OPEN_FOLDER2, (data) => {
        if (data.channel !== PICK_ID || !data.path) return
        addDrawerFolder(data, "audio")
    })
    onDestroy(() => destroyMain(listenerId))

    function updateName(e: any) {
        const { id, value } = e.detail

        if ($audioPlaylists[id]) {
            audioPlaylists.update((a) => {
                a[id].name = value
                return a
            })
            return
        }

        audioFolders.update((a) => {
            if (a[id].default) delete a[id].default
            a[id].name = value
            return a
        })
    }

    function createPlaylist() {
        let playlistId = uid()
        audioPlaylists.update((a) => {
            a[playlistId] = { name: "", songs: [] }
            return a
        })

        drawerTabsData.update((a) => {
            a.audio.activeSubTab = playlistId
            return a
        })

        activeRename.set("category_audio_" + playlistId)
    }

    // leva J (4): o mesmo soltar da lista do Audio (musica vai para Favoritos, pasta vira pasta de audio, o resto recusa com aviso)
    function arrastando(e: DragEvent) {
        if (!e.dataTransfer?.types?.includes("Files")) return
        e.preventDefault()
    }
    function soltar(e: DragEvent) {
        if (!e.dataTransfer?.files?.length) return
        e.preventDefault()
        e.stopPropagation()
        const { caminhos, semCaminho } = caminhosSoltos(e)
        // na linha de uma PLAYLIST: entra nela (revisão B1); no resto da árvore: Favoritos / pasta de áudio
        const playlistId = playlistDoAlvo(e.target)
        if (playlistId) void soltarNaPlaylist(playlistId, caminhos, semCaminho)
        else void soltarNaGavetaDeAudio(caminhos, undefined, semCaminho)
    }
    function playlistDoAlvo(alvo: EventTarget | null): string | null {
        const item = alvo instanceof Element ? alvo.closest(".selectElem")?.getAttribute("data-item") : null
        if (!item) return null
        try {
            const id = JSON.parse(item)
            return typeof id === "string" && $audioPlaylists[id] ? id : null
        } catch {
            return null
        }
    }
</script>

<!-- leva J (4): arquivo/pasta do Explorer na arvore do Audio. Para aqui (o DropArea "navigation" daria um aviso em ingles e tomaria arquivo
     sem tipo por pasta); arrasto interno (sem "Files", ex.: audio para a playlist) segue para o DropArea -->
<div style="display: contents;" on:dragover={arrastando} on:drop={soltar}>
    <NavigationSections {sections} active={activeSubTab} on:rename={updateName}>
        <div slot="section_3" style="padding: 8px;{playlists ? 'padding-top: 12px;' : ''}">
            <MaterialButton style="width: 100%;" title="new.playlist" variant="outlined" disabled={readOnly} on:click={createPlaylist} small>
                <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
                {#if !$labelsDisabled}<T id="new.playlist" />{/if}
            </MaterialButton>
        </div>
        <div slot="section_4" style="padding: 8px;{foldersList.length ? 'padding-top: 12px;' : ''}">
            <MaterialButton style="width: 100%;" title="new.system_folder" variant="outlined" disabled={readOnly} on:click={addFolder} small>
                <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
                {#if !$labelsDisabled}<T id="new.system_folder" />{/if}
            </MaterialButton>
        </div>
    </NavigationSections>
</div>
