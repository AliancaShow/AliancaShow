// ----- AliançaShow · leva E (E1, culto de 6/dez): seletores de arquivo/pasta ASSÍNCRONOS -----
// `files.ts` usa `dialog.showOpenDialogSync`: com a caixa aberta o processo main fica parado (IPC janela->telão, timers, Sirvo e a batida do
// vigia do telão, que acusava "a tela não responde" em falso). Aqui é `dialog.showOpenDialog` com a mesma dona (a janela principal continua
// modal) e os mesmos filtros/múltiplos/caminho inicial. Só OPEN_FILE, OPEN_FOLDER e o startImport apontam para cá (responsesMain.ts);
// files.ts, backup.ts e libreConverter.ts ficam como estavam (backup e PPT não rodam durante o culto).
import { dialog } from "electron"
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import { sendMain, sendToMain } from "../IPC/main"
import { mainWindow } from "./../index"
import { loadShows, readFile } from "./files"
import { getAllShows } from "./shows"
import { criarTravaDeSeletor } from "./aliancaSeletorTrava"

const trava = criarTravaDeSeletor()

async function abrirCaixa(options: Electron.OpenDialogOptions): Promise<string[]> {
    const r = mainWindow && !mainWindow.isDestroyed() ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options)
    return r.canceled ? [] : r.filePaths || []
}

/** o mesmo que selectFilesDialog, sem parar o main */
export function escolherArquivos(title = "", filters: Electron.FileFilter, multiple = true, initialPath = ""): Promise<string[]> {
    // quebra se vazio no electron v37 (muda o objeto como o selectFilesDialog: o startImport lê `format.extensions` depois)
    if (!filters.extensions?.length) filters.extensions = ["*"]
    const options: Electron.OpenDialogOptions = { properties: ["openFile"], filters: [{ name: filters.name, extensions: filters.extensions }] }
    if (title) options.title = title
    if (multiple) options.properties!.push("multiSelections")
    if (initialPath) options.defaultPath = initialPath
    return trava.uma(() => abrirCaixa(options), [])
}

/** o mesmo que selectFolderDialog, sem parar o main */
export async function escolherPasta(title = "", defaultPath = ""): Promise<string> {
    const options: Electron.OpenDialogOptions = { properties: ["openDirectory"] }
    if (title) options.title = title
    if (defaultPath) options.defaultPath = defaultPath
    const r = await trava.uma(() => abrirCaixa(options), [])
    return r[0] || ""
}

// OPEN_FOLDER (o mesmo que files.selectFolder)
export async function selecionarPasta(msg: { channel: string; title?: string; path?: string }) {
    const folder = await escolherPasta(msg.title, msg.path)
    if (!folder) return

    if (msg.channel === "SHOWS") {
        sendMain(Main.FULL_SHOWS_LIST, getAllShows())
        sendMain(Main.SHOWS, loadShows())
    }

    sendToMain(ToMain.OPEN_FOLDER2, { channel: msg.channel, path: folder })
}

// OPEN_FILE (o mesmo que files.selectFiles)
export async function selecionarArquivos(msg: { id: string; channel: string; title?: string; filter: Electron.FileFilter; multiple: boolean; read?: boolean }) {
    const files = await escolherArquivos(msg.title, msg.filter, msg.multiple === undefined ? true : msg.multiple)
    if (!files.length) return

    const content: { [key: string]: string } = {}
    if (msg.read) files.forEach((filePath) => (content[filePath] = readFile(filePath)))

    sendToMain(ToMain.OPEN_FILE2, { channel: msg.channel, id: msg.id, files, content })
}
