<script lang="ts">
    // Configuracoes > Backup e sistema (leva 44): copia, salvar sozinho, pasta e nuvem.
    import { onDestroy, onMount } from "svelte"
    import type { ContentProviderId } from "../../../../electron/contentProviders/base/types"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, alertMessage, autosave, cloudSyncData, dataPath, driveData, driveKeys, providerConnections, saved, special, statusIndicator } from "../../../stores"
    import { changeTeam, setupCloudSync, socketDisconnect, updateCloudDeviceName } from "../../../utils/cloudSync"
    import { previousAutosave, startAutosave, wait } from "../../../utils/common"
    import { validateKeys } from "../../../utils/drive"
    import { save } from "../../../utils/save"
    import { convertAutosave } from "../../../values/autosave"
    import { getTimeFromInterval, joinTimeBig } from "../../helpers/time"
    import MaterialMediaPicker from "../../inputs/MaterialFilePicker.svelte"
    import MaterialFolderPicker from "../../inputs/MaterialFolderPicker.svelte"
    import AliancaCfgCampo from "../AliancaCfgCampo.svelte"
    import AliancaCfgChave from "../AliancaCfgChave.svelte"
    import AliancaCfgEscolha from "../AliancaCfgEscolha.svelte"
    import AliancaCfgGrupo from "../AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "../AliancaCfgLinha.svelte"

    function updateSpecial(value, key) {
        special.update((a) => {
            if (!value) delete a[key]
            else a[key] = value

            return a
        })
    }

    const autosaveList = [{ value: "never", label: "Nunca" }, ...[2, 5, 10, 15, 30, 60, 120].map((n) => ({ value: `${n}min`, label: `${n} minutos` }))]
    // NOTE: monthly is misspelled as "mothly"
    const autobackupList = [
        { value: "never", label: "Nunca" },
        { value: "daily", label: "Todo dia" },
        { value: "weekly", label: "Toda semana" },
        { value: "mothly", label: "Todo mês" }
    ]

    let mediaFolderPath = ""
    async function updateMediaFolderPath(e: any) {
        mediaFolderPath = e.detail || ""
        sendMain(Main.SET_MEDIA_FOLDER_PATH, mediaFolderPath)

        // get default path again if reset
        if (!mediaFolderPath) mediaFolderPath = (await requestMain(Main.GET_MEDIA_FOLDER_PATH)) || ""
        else sendMain(Main.BUNDLE_MEDIA_FILES, { outputPath: mediaFolderPath })
    }

    // get times
    let nextAutosave = 0
    let nextAutobackup = 0

    let updater: NodeJS.Timeout | null = null
    onMount(async () => {
        checkTimes()
        updater = setInterval(checkTimes, 1000)

        if ($cloudSyncData.enabled && $special.cloudSyncMediaFolder) mediaFolderPath = (await requestMain(Main.GET_MEDIA_FOLDER_PATH)) || ""
    })
    onDestroy(() => {
        if (updater) clearInterval(updater)
    })
    function checkTimes() {
        const now = Date.now()

        // autosave
        const as = $autosave || "15min"
        if (previousAutosave && as !== "never") {
            const saveInterval = convertAutosave[as]
            nextAutosave = now - previousAutosave - saveInterval
        } else {
            nextAutosave = 0
        }

        // auto backup
        const interval = $special.autoBackup || "weekly"
        if (interval === "never" || $activePopup === "initialize") {
            nextAutobackup = 0
            return
        }
        if (nextAutobackup < 0) return
        const lastBackup = $special.autoBackupPrevious || 0
        const minTimeToBackup = getTimeFromInterval(interval)
        nextAutobackup = minTimeToBackup - (now - lastBackup)
        if (nextAutobackup < 0) nextAutobackup = -1
    }

    // CLOUD

    async function receiveKeysFile(e: any) {
        const path = e.detail
        if (!path) {
            driveKeys.set({})
            driveData.set({ mainFolderId: null, disabled: false, initializeMethod: null, disableUpload: false })
            return
        }

        const contents = ((await requestMain(Main.READ_FILE, { path })) || {}).content
        if (contents) validateKeys(contents)
    }

    $: validKeys = typeof $driveKeys === "object" && Object.keys($driveKeys).length

    function updateValue(e: any, key: string) {
        let value = e?.target?.value ?? e
        if (key === "mediaId" && !value) value = "default"
        if (!value) return

        // mainFolderId: It seems the character length is 33 for drive folders and 44 for files.
        driveData.update((a) => {
            a[key] = value
            return a
        })
    }

    function toggleData(checked: boolean, key, invert = false) {
        driveData.update((a) => {
            a[key] = invert ? !checked : checked
            return a
        })
    }

    function updateAutosave(valor: string) {
        autosave.set(valor)
        startAutosave()
    }

    $: salvaEm = nextAutosave ? `Salva de novo em ${joinTimeBig(Math.abs(nextAutosave) / 1000)}` : ""
    function emQuanto(ms: number) {
        const horas = Math.round(ms / 3600000)
        if (horas < 1) return "em menos de 1 hora"
        if (horas < 48) return `em ${horas} hora${horas > 1 ? "s" : ""}`
        return `em ${Math.round(horas / 24)} dias`
    }
    $: copiaEm = nextAutobackup > 0 ? `Próximo ${emQuanto(nextAutobackup)}` : ""
    $: autoBackup = $special.autoBackup || "weekly"

    async function updateDataPath(e: any) {
        if (!$saved) {
            // save files first and backup just in case
            save(false, { backup: true, isAutoBackup: true })
            await wait(1500)
        }

        const oldPath = $dataPath
        const newPath = e.detail

        sendMain(Main.UPDATE_DATA_PATH, { newPath, oldPath })
        dataPath.set(newPath)

        sendMain(Main.REFRESH_SHOWS)
    }

    // CLOUD

    function updateCloudData(key: string, value: any) {
        cloudSyncData.update((a) => {
            a[key] = value
            return a
        })

        if (key === "deviceName") updateCloudDeviceName()
    }

    let disconnecting = false
    async function contentProviderConnect(providerId: ContentProviderId) {
        if (!$providerConnections[providerId]) {
            cloudSyncData.set({})
            special.update((a) => {
                a.churchAppsCloudOnly = true
                return a
            })

            sendMain(Main.PROVIDER_LOAD_SERVICES, { providerId, cloudOnly: true })
        } else {
            if (providerId === "churchApps" && !$special.churchAppsCloudOnly) {
                const enabled = !$cloudSyncData.enabled
                cloudSyncData.set({ enabled, id: "churchApps" })
                toggleSync(enabled)
                return
            }

            disconnecting = true
            await socketDisconnect()
            requestMain(Main.PROVIDER_DISCONNECT, { providerId }, (a) => {
                disconnecting = false
                if (!a?.success) return
                providerConnections.update((c) => {
                    c[providerId] = false
                    return c
                })
            })

            if ($cloudSyncData.id === providerId) cloudSyncData.set({})
        }
    }

    let resetValue = 0
    $: if ($activePopup) resetValue++
    function toggleSync(enabled: boolean) {
        if (enabled) {
            setupCloudSync()
        } else {
            updateCloudData("enabled", false)
        }
    }

    function syncNow() {
        saved.set(false)
        save(false, { autosave: true })
    }

    async function restoreCloudBackupState() {
        if (!$cloudSyncData.id || !$cloudSyncData.team?.churchId || !$cloudSyncData.team?.id) return

        const result = await requestMain(Main.RESTORE_CLOUD_BACKUP, { id: "churchApps", churchId: $cloudSyncData.team.churchId, teamId: $cloudSyncData.team.id })

        alertMessage.set(result?.success ? "Cloud backup restored." : result?.error || "Could not restore cloud backup.")
        activePopup.set("alert")
    }

    let bundled = false
    async function toggleMediaFolder(e: any) {
        updateSpecial(e.detail, "cloudSyncMediaFolder")

        if (e.detail) {
            if (bundled) return
            bundled = true

            // alertMessage.set("media.media_sync_folder_tip")
            // activePopup.set("alert")

            if (!mediaFolderPath) mediaFolderPath = (await requestMain(Main.GET_MEDIA_FOLDER_PATH)) || ""
            sendMain(Main.BUNDLE_MEDIA_FILES, { openFolder: true, outputPath: mediaFolderPath })
        }
    }

    const dataHora = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
    $: ultimo = $special.autoBackupPrevious ? dataHora.format(new Date($special.autoBackupPrevious)) : "Ainda não foi feito"
    let pedido = false
    function fazerBackup() {
        pedido = true
        setTimeout(() => (pedido = false), 4000)
        save(false, { backup: true })
    }
    let trocandoPasta = false
    const nuvemPadrao = (p: string) => p.endsWith("Documents\\AliancaShow\\Media") || p.endsWith("Documents/AliancaShow/Media")
</script>

<AliancaCfgGrupo titulo="Backup">
    <AliancaCfgLinha nome="Último backup" ajuste="backup" dica={ultimo}><button type="button" class="luz-bt" data-acao="sis-backup" disabled={pedido} on:click={fazerBackup}>{pedido ? "Fazendo…" : "Fazer agora"}</button></AliancaCfgLinha>
    <AliancaCfgLinha nome="Backup automático" ajuste="backup-auto" dica={copiaEm}><AliancaCfgEscolha rotulo="Backup automático" acao="sis-backup-auto" valor={autoBackup} opcoes={autobackupList} on:muda={(e) => updateSpecial(e.detail, "autoBackup")} /></AliancaCfgLinha>
    <AliancaCfgLinha nome="Salvar sozinho" ajuste="salvar" dica={salvaEm}><AliancaCfgEscolha rotulo="Salvar sozinho" acao="sis-salvar" valor={$autosave || "15min"} opcoes={autosaveList} on:muda={(e) => updateAutosave(e.detail)} /></AliancaCfgLinha>
    <AliancaCfgLinha nome="Voltar de um backup" ajuste="restaurar"><button type="button" class="luz-bt" data-acao="sis-restaurar" on:click={() => activePopup.set("restore")}>Escolher</button></AliancaCfgLinha>
    <AliancaCfgLinha nome="Pasta dos dados" ajuste="pasta" dica={$dataPath}>
        <button type="button" class="luz-bt" data-acao="sis-pasta-abrir" on:click={() => sendMain(Main.OPEN_FOLDER_PATH, $dataPath)}>Abrir</button>
        <button type="button" class="luz-bt" class:on={trocandoPasta} data-acao="sis-pasta-mudar" aria-expanded={trocandoPasta} on:click={() => (trocandoPasta = !trocandoPasta)}>{trocandoPasta ? "Fechar" : "Mudar"}</button>
        <div slot="mais">
            {#if trocandoPasta}<div class="dentro campo"><MaterialFolderPicker label="settings.data_location" value={$dataPath} on:change={updateDataPath} /></div>{/if}
        </div>
    </AliancaCfgLinha>
</AliancaCfgGrupo>
<AliancaCfgGrupo titulo="Nuvem">
    {#if !$providerConnections.churchApps || (!$special.churchAppsCloudOnly && !$cloudSyncData.enabled)}
        <AliancaCfgLinha nome="Copiar para a nuvem" ajuste="nuvem" dica="Pelo ChurchApps"><button type="button" class="luz-bt" data-acao="nuvem-conectar" on:click={() => contentProviderConnect("churchApps")}>Conectar</button></AliancaCfgLinha>
    {:else}
        <AliancaCfgLinha nome="ChurchApps" ajuste="nuvem" dica={$cloudSyncData.team?.name || ""}>
            {#if $cloudSyncData.enabled}<button type="button" class="luz-bt" data-acao="nuvem-agora" disabled={$statusIndicator === "syncing"} on:click={syncNow}>Atualizar</button>{/if}
            <button type="button" class="luz-bt" data-acao="nuvem-desconectar" disabled={disconnecting} on:click={() => contentProviderConnect("churchApps")}>Desconectar</button>
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="Manter igual em todos os computadores">
            {#if $cloudSyncData.enabled && ($cloudSyncData.team?.count || 0) > 1}<button type="button" class="luz-bt" data-acao="nuvem-equipe" on:click={changeTeam}>Trocar a equipe</button>{/if}
            {#key resetValue}<AliancaCfgChave rotulo="Manter igual em todos os computadores" acao="nuvem-ligar" ligada={!!$cloudSyncData.enabled} on:muda={(e) => toggleSync(e.detail)} />{/key}
        </AliancaCfgLinha>
        {#if $cloudSyncData.enabled}
            <AliancaCfgLinha nome="Nome deste computador"><AliancaCfgCampo rotulo="Nome deste computador" acao="nuvem-nome" valor={$cloudSyncData.deviceName || ""} on:muda={(e) => updateCloudData("deviceName", e.detail)} /></AliancaCfgLinha>
            <AliancaCfgLinha nome="Só receber" dica="O que mudar aqui não vai para os outros"><AliancaCfgChave rotulo="Só receber" acao="nuvem-so-ler" ligada={$cloudSyncData.cloudMethod === "read_only"} on:muda={(e) => updateCloudData("cloudMethod", e.detail ? "read_only" : "merge")} /></AliancaCfgLinha>
            <!-- Files in this folder will automatically be checked to find missing files -->
            <AliancaCfgLinha nome="Levar fotos e vídeos" dica="Junta os arquivos usados numa pasta só">
                <AliancaCfgChave rotulo="Levar fotos e vídeos" acao="nuvem-midia" ligada={!!$special.cloudSyncMediaFolder} on:muda={toggleMediaFolder} />
                <div slot="mais">
                    {#if $special.cloudSyncMediaFolder}<div class="dentro campo"><MaterialFolderPicker label="media.media_sync_folder" value={mediaFolderPath} on:change={updateMediaFolderPath} allowEmpty={!nuvemPadrao(mediaFolderPath)} /></div>{/if}
                </div>
            </AliancaCfgLinha>
            <AliancaCfgLinha nome="Voltar da cópia da nuvem"><button type="button" class="luz-bt" data-acao="nuvem-restaurar" disabled={$statusIndicator === "syncing"} on:click={restoreCloudBackupState}>Voltar</button></AliancaCfgLinha>
        {/if}
    {/if}
    <!-- o Google Drive antigo do FreeShow: so para quem ja tinha a chave -->
    {#if !$providerConnections.churchApps && validKeys}
        <div class="dentro campo"><MaterialMediaPicker label="Google Drive" title="Import keys file" value="Trocar a chave" filter={{ name: "Key file", extensions: ["json"] }} icon="key" on:change={receiveKeysFile} allowEmpty /></div>
        <AliancaCfgLinha nome="Usar o Google Drive"><AliancaCfgChave rotulo="Usar o Google Drive" acao="drive-usar" ligada={!$driveData.disabled} on:muda={(e) => toggleData(e.detail, "disabled", true)} /></AliancaCfgLinha>
        <AliancaCfgLinha nome="Só receber do Drive"><AliancaCfgChave rotulo="Só receber do Drive" acao="drive-so-ler" ligada={!!$driveData.disableUpload} on:muda={(e) => toggleData(e.detail, "disableUpload")} /></AliancaCfgLinha>
        <AliancaCfgLinha nome="Pasta do Drive"><AliancaCfgCampo rotulo="Pasta do Drive" acao="drive-pasta" valor={$driveData?.mainFolderId || ""} on:muda={(e) => updateValue(e.detail, "mainFolderId")} /></AliancaCfgLinha>
    {/if}
</AliancaCfgGrupo>

<style>
    .dentro {
        border-top: 1px solid var(--luz-linha);
        padding-left: 12px;
    }
    .campo {
        padding: 8px 12px 8px 16px;
    }
</style>
