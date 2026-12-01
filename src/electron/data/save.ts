import type { Bible } from "json-bible/lib/Bible"
import path from "path"
import type { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import type { FalhaDeGravacao, SaveData } from "../../types/Save"
import { currentlyDeletedShows } from "../cloud/drive"
import { setLocalFileModified } from "../cloud/syncManager"
import { startBackup } from "../data/backup"
import { defaultSettings, defaultSyncedSettings } from "../data/defaults"
import { _store, safeStoreSet } from "../data/store"
import { sendMain, sendToMain } from "../IPC/main"
import { deleteFile, doesPathExist, fileContentMatches, getDataFolderPath, parseShow, readFile, writeFile } from "../utils/files"
import { checkIfMatching, clone, wait } from "../utils/helpers"
import { marcarGravacaoPropria, renameShows } from "../utils/shows"
import { chavesLevesPresentes, juntarNaFila } from "./aliancaGravacaoLogica"

// Full-file stores that use real edit timestamps instead of file mtime for cloud sync comparison.
// Prevents sync writes from falsely flagging stores as newer.
const TRACK_FILE_MODIFIED = ["EVENTS", "THEMES", "MEDIA"]

// AliancaShow (leva B, configuracoes perdidas):
// - um pedido que chega com outro gravando entra na FILA (antes: `return`, o pedido sumia e o front ficava "salvando" ate 60 s);
// - try/finally: uma excecao no meio nao trava mais `isSaving` para sempre, e o front recebe SAVE2 com a falha "geral";
// - cada loja que nao foi ao disco volta no SAVE2 (`aliancaFalhas`): o front fica "nao salvo" e nao fecha;
// - a gravacao LEVE (`customTriggers.aliancaLeve`, do aliancaSalvarLogo do front) grava so as lojas de configuracao que mudaram.
let isSaving = false
const fila: SaveData[] = []
export async function save(data: SaveData) {
    if (isSaving) return juntarNaFila(fila, data)
    isSaving = true

    try {
        if (data.customTriggers?.aliancaLeve) await salvarLeve(data)
        else await salvarCompleto(data)
    } catch (err) {
        console.error("[salvar] erro inesperado:", err)
        if (!data.customTriggers?.reset) {
            const falha: FalhaDeGravacao = { chave: "geral", arquivo: "", erro: String((err as any)?.message || err) }
            sendToMain(ToMain.SAVE2, { closeWhenFinished: !!data.closeWhenFinished, customTriggers: { ...data.customTriggers, aliancaChaves: [], aliancaFalhas: [falha] } })
        }
    } finally {
        isSaving = false
    }

    const prox = fila.shift()
    if (prox) await save(prox)
}

/** so testes: zera a trava e a fila */
export function _zerarGravacao() {
    isSaving = false
    fila.length = 0
}

/** grava uma loja; devolve a falha (ou null) e `ms` = tempo SINCRONO no main (ler + comparar + gravar, sem a espera de 100 ms) */
async function gravarLoja(key: string, store: any, newData: any, reset: boolean): Promise<{ falha: FalhaDeGravacao | null; ms: number }> {
    if (!store || !newData || !isValidJSON(newData)) return { falha: null, ms: 0 }

    const t0 = Date.now()
    let currentData
    try {
        currentData = store.store
    } catch {
        currentData = {}
    }
    if (checkIfMatching(currentData, newData)) return { falha: null, ms: Date.now() - t0 }
    const msLeitura = Date.now() - t0

    const r = await safeStoreSet(store, newData, key, false)
    if (!r.ok) return { falha: { chave: key, arquivo: path.basename(r.arquivo), erro: r.erro }, ms: msLeitura }
    if (TRACK_FILE_MODIFIED.includes(key)) await setLocalFileModified(key, Date.now())

    if (reset) sendMain(key as Main, newData)
    return { falha: null, ms: msLeitura + r.ms }
}

/** gravacao leve: so as lojas de configuracao que vieram (CHAVES_LEVES). Nao grava shows, Biblias, renomear/apagar, backup, nem espera */
async function salvarLeve(data: SaveData) {
    const chaves = chavesLevesPresentes(data)
    const falhas: FalhaDeGravacao[] = []
    const tempos: { [chave: string]: number } = {}
    for (const k of chaves) {
        const { falha, ms } = await gravarLoja(k, (_store as any)[k], (data as any)[k], false)
        tempos[k] = ms
        if (ms > 50) console.warn("[salvar-logo] " + k + " levou " + ms + " ms no main")
        if (falha) falhas.push(falha)
    }
    sendToMain(ToMain.SAVE2, { closeWhenFinished: false, customTriggers: { aliancaLeve: true, aliancaChaves: chaves, aliancaFalhas: falhas, aliancaTempos: tempos } })
}

async function salvarCompleto(data: SaveData) {
    const falhas: FalhaDeGravacao[] = []

    // auto backup right after startup does not need to write again
    const isAutoBackupOnly = !!data.customTriggers?.backup && !!data.customTriggers?.isAutoBackup && !data.customTriggers?.autosave && !data.closeWhenFinished
    if (isAutoBackupOnly) {
        // write SETTINGS to disk on backup only to keep "special.autoBackupPrevious" up to date
        if (_store.SETTINGS && data.SETTINGS && isValidJSON(data.SETTINGS)) {
            const r = await safeStoreSet(_store.SETTINGS, data.SETTINGS, "SETTINGS", false)
            if (!r.ok) falhas.push({ chave: "SETTINGS", arquivo: path.basename(r.arquivo), erro: r.erro })
        }

        startBackup({ customTriggers: data.customTriggers }).catch((err) => console.error("Backup failed:", err))
        sendToMain(ToMain.SAVE2, { closeWhenFinished: false, customTriggers: { ...data.customTriggers, aliancaChaves: data.SETTINGS ? ["SETTINGS"] : [], aliancaFalhas: falhas } })
        return
    }

    const reset = !!data.customTriggers?.reset
    if (reset) {
        data.SETTINGS = clone(defaultSettings)
        data.SYNCED_SETTINGS = clone(defaultSyncedSettings)
    }

    // save to files
    for (const [key, store] of Object.entries(_store)) {
        const { falha } = await gravarLoja(key, store, (data as any)[key], reset)
        if (falha) falhas.push(falha)
    }

    // scriptures (igual a antes: `writeFile` devolve false tambem quando o conteudo e igual ao disco, e o erro de verdade ja vem por SHOW2)
    const scriptureFolderPath = getDataFolderPath("scriptures")
    if (data.scripturesCache) Object.entries(data.scripturesCache).forEach(saveScripture)
    function saveScripture([id, value]: [string, Bible]) {
        if (!value || !isValidJSON(value)) return
        const filePath: string = path.join(scriptureFolderPath, value.name + ".fsb")
        writeFile(filePath, JSON.stringify([id, value]), id)
    }

    const showsPath = getDataFolderPath("shows")

    // avisa o observador da pasta: o que vier a seguir e gravacao nossa
    marcarGravacaoPropria()
    // rename shows
    if (data.renamedShows) {
        const renamedShows = data.renamedShows.filter(({ id }: { id: string }) => !data.deletedShows?.find((a) => a.id === id))
        await renameShows(renamedShows, showsPath)
    }

    // shows
    if (data.showsCache) Object.entries(data.showsCache).forEach(saveShow)
    function saveShow([id, value]: [string, any]) {
        if (!value || !isValidJSON(value)) return
        const filePath: string = path.join(showsPath, String(value.name || id) + ".show")
        const conteudo = JSON.stringify([id, value])
        // leva B: igual ao disco nao e falha; diferente e `writeFile` devolvendo false e falha de verdade (o SHOW2 do writeFile da o aviso da musica)
        if (fileContentMatches(conteudo, filePath)) return
        if (!writeFile(filePath, conteudo, id)) falhas.push({ chave: "SHOW", arquivo: path.basename(filePath), erro: "no_write" })
    }

    // delete shows
    if (data.deletedShows) data.deletedShows.forEach(deleteShow)
    function deleteShow({ name, id }: { name: string; id: string }) {
        if (!id || data.showsCache?.[id]) return

        const filePath: string = path.join(showsPath, (name || id) + ".show")
        if (!doesPathExist(filePath)) return

        // load file to double check the ID (as a new show with the same name might have been created)
        const jsonData = readFile(filePath) || "{}"
        const show = parseShow(jsonData)
        if (show?.[0] !== id) return

        deleteFile(filePath)

        // update cloud
        currentlyDeletedShows.push(id)
    }

    // SAVED

    if (data.customTriggers?.backup) startBackup({ customTriggers: data.customTriggers }).catch((err) => console.error("Backup failed:", err))

    if (data.closeWhenFinished) await wait(300) // make sure files are written before closing
    const aliancaChaves = Object.keys(_store).filter((k) => !!(data as any)[k])
    if (!reset) sendToMain(ToMain.SAVE2, { closeWhenFinished: data.closeWhenFinished, customTriggers: { ...data.customTriggers, aliancaChaves, aliancaFalhas: falhas } })
}

function isValidJSON(object: any) {
    try {
        JSON.stringify(object)
        return true
    } catch {
        return false
    }
}
