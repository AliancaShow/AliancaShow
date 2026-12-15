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
import { deleteFile, deleteFileAsync, doesPathExist, doesPathExistAsync, fileContentMatches, getDataFolderPath, moveFileAsync, parseShow, readFile, readFileAsync, writeFile, writeFileAsync } from "../utils/files"
import { checkIfMatching, clone, wait } from "../utils/helpers"
import { marcarGravacaoPropria, renameShows } from "../utils/shows"
import { chavesLevesPresentes, juntarNaFila } from "./aliancaGravacaoLogica"
import { migalha } from "../utils/aliancaMigalhas"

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

    const tipo = data.customTriggers?.aliancaLeve ? "leve" : "completo"
    migalha("salvar", tipo)
    try {
        if (data.customTriggers?.aliancaLeve) await salvarLeve(data)
        else await salvarCompleto(data)
        migalha("salvou", tipo)
    } catch (err) {
        migalha("salvar-falhou", tipo)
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

/** fechar (close.ts exitApp): ha gravacao rodando ou na fila? */
export const gravacaoEmAndamento = () => isSaving || fila.length > 0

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

/**
 * gravacao leve: as lojas que vieram (CHAVES_LEVES) e, no salvar logo ampliado, as musicas (`showsCache`, so as mandadas), renomear e
 * apagar. Ordem: lojas, renomear, musicas, apagar. Musicas e renomear sao ASSINCRONOS (nao prendem o laco do main, que leva o slide ao
 * telao). Nao grava Biblias, nao faz backup, nem espera. Renomear/apagar que falham voltam no SAVE2 (o front devolve a loja).
 */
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

    const gravados: string[] = []
    const renomearFalhou: { id: string; name: string; oldName: string }[] = []
    const apagarFalhou: { id: string; name: string }[] = []
    const musicas = Object.entries(data.showsCache || {})
    const renomear = (data.renamedShows || []).filter(({ id }) => !data.deletedShows?.find((a) => a.id === id))
    const apagar = data.deletedShows || []
    if (musicas.length || renomear.length || apagar.length) {
        const showsPath = getDataFolderPath("shows")
        // B4: avisa o observador da pasta ANTES de cada operacao de arquivo (ele ignora 3 s; as operacoes sao assincronas e podem demorar)

        // renomear: SEQUENCIAL (nao usa renameShows, que roda em paralelo e nao devolve falha). Destino com outro id: recusa
        for (const r of renomear) {
            const de = path.join(showsPath, r.oldName + ".show")
            const para = path.join(showsPath, (r.name || r.id) + ".show")
            if (de === para || !(await doesPathExistAsync(de))) continue
            if (await doesPathExistAsync(para)) {
                const idNoDestino = parseShow((await readFileAsync(para)) || "{}")?.[0]
                if (idNoDestino && idNoDestino !== r.id) {
                    renomearFalhou.push(r)
                    falhas.push({ chave: "SHOW", id: r.id, arquivo: path.basename(para), erro: "outro_id" })
                    continue
                }
                // B1: o destino ja e esta musica (renomear repetido, ou maiuscula/minuscula no Windows): nao move; apaga a origem se ela
                // tambem for esta musica (senao a origem e de outra musica e fica)
                if (idNoDestino === r.id && de.toLowerCase() !== para.toLowerCase()) {
                    const idNaOrigem = parseShow((await readFileAsync(de)) || "{}")?.[0]
                    if (idNaOrigem === r.id) {
                        marcarGravacaoPropria()
                        if (!(await deleteFileAsync(de))) {
                            renomearFalhou.push(r)
                            falhas.push({ chave: "SHOW", id: r.id, arquivo: path.basename(de), erro: "rename" })
                        }
                    }
                    continue
                }
            }
            marcarGravacaoPropria()
            if (!(await moveFileAsync(de, para))) {
                renomearFalhou.push(r)
                falhas.push({ chave: "SHOW", id: r.id, arquivo: path.basename(de), erro: "rename" })
            }
        }

        // musicas: assincrono. Mesmo nome de arquivo do save completo
        const naoRenomeou = new Set(renomearFalhou.map((r) => r.id))
        for (const [id, show] of musicas) {
            if (!show || !isValidJSON(show)) continue
            // B1: o renomear dela falhou: gravar com o nome novo deixaria dois arquivos com o mesmo id. Conta como falha (tenta de novo)
            if (naoRenomeou.has(id)) {
                falhas.push({ chave: "SHOW", id, arquivo: String(show.name || id) + ".show", erro: "rename_pendente" })
                continue
            }
            const t0 = Date.now()
            const arquivo = path.join(showsPath, String(show.name || id) + ".show")
            const conteudo = JSON.stringify([id, show])
            const atual = (await doesPathExistAsync(arquivo)) ? await readFileAsync(arquivo) : null
            if (atual === conteudo) {
                gravados.push(id)
                continue
            }
            const idNoArquivo = atual ? parseShow(atual)?.[0] : null
            if (idNoArquivo && idNoArquivo !== id) {
                sendToMain(ToMain.SHOW2, { error: "outro_id", id })
                falhas.push({ chave: "SHOW", id, arquivo: path.basename(arquivo), erro: "outro_id" })
                continue
            }
            marcarGravacaoPropria()
            if (await writeFileAsync(arquivo, conteudo, id)) gravados.push(id)
            else falhas.push({ chave: "SHOW", id, arquivo: path.basename(arquivo), erro: "no_write" }) // o SHOW2 no_write ja sai do writeFileAsync
            const ms = Date.now() - t0
            tempos["SHOW:" + path.basename(arquivo)] = ms
            if (ms > 50) console.warn("[salvar-logo] a musica " + path.basename(arquivo) + " levou " + ms + " ms (assincrono)")
        }

        // apagar: a mesma regra do completo (confere o id no arquivo; musica de volta no cache nao apaga); falha volta
        for (const a of apagar) {
            if (!a?.id || data.showsCache?.[a.id]) continue
            const arquivo = path.join(showsPath, (a.name || a.id) + ".show")
            if (!(await doesPathExistAsync(arquivo))) continue
            const idNoArquivo = parseShow((await readFileAsync(arquivo)) || "{}")?.[0]
            if (idNoArquivo !== a.id) continue
            marcarGravacaoPropria()
            if (await deleteFileAsync(arquivo)) currentlyDeletedShows.push(a.id)
            else {
                apagarFalhou.push(a)
                falhas.push({ chave: "SHOW", id: a.id, arquivo: path.basename(arquivo), erro: "delete" })
            }
        }
    }

    sendToMain(ToMain.SAVE2, {
        closeWhenFinished: false,
        customTriggers: {
            aliancaLeve: true,
            aliancaLeveN: data.customTriggers?.aliancaLeveN,
            aliancaChaves: chaves,
            aliancaFalhas: falhas,
            aliancaTempos: tempos,
            aliancaShowsGravados: gravados,
            aliancaRenomearFalhou: renomearFalhou,
            aliancaApagarFalhou: apagarFalhou
        }
    })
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
