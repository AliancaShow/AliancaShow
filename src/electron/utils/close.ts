import { app, ipcMain, powerSaveBlocker } from "electron"
import { mainWindow, powerSaveBlockerId, resetMainWindow } from ".."
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import { sendMain, sendToMain } from "../IPC/main"
import { NdiReceiver } from "../ndi/NdiReceiver"
import { OutputHelper } from "../output/OutputHelper"
import { closeServers } from "../servers"
import { gravacaoEmAndamento } from "../data/save"
import { RtmpStreamer } from "../streaming/RtmpStreamer"
import { stopApiListener } from "./api"
import { stopMidi } from "./midi"
import { marcarFechar, pedidoDeFechar, vaiSairDeVez } from "./aliancaMigalhas"

export let dialogClose = false // is unsaved
export function callClose(e: Electron.Event) {
    if (dialogClose) return
    // leva K: a tela principal caiu (render-process-gone): nao ha renderer para gravar e responder o Main.CLOSE; o X fecha direto.
    // Estado real (isCrashed), nao um flag: depois de recarregar a tela o X volta a pedir ao renderer (gravar antes de fechar)
    if (rendererPrincipalCaiu()) return marcarFechar("x-sem-tela")
    // o X so PEDE: o renderer ainda pode perguntar e o operador cancelar (a origem so vale quando o fechar e confirmado)
    pedidoDeFechar("x")
    e.preventDefault()

    sendMain(Main.CLOSE, false)
}

function rendererPrincipalCaiu(): boolean {
    try {
        return !!mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents.isCrashed()
    } catch {
        return false
    }
}

export function saveAndClose() {
    marcarFechar("saveAndClose")
    sendMain(Main.CLOSE, true)
}

/** exitApp espera a fila de gravacao do main no maximo isto */
const ESPERA_GRAVACAO_MS = 5000
let isExiting = false
export async function exitApp() {
    if (isExiting) return
    isExiting = true
    marcarFechar("exitApp")

    console.info("Closing app!")

    dialogClose = false

    RtmpStreamer.stopAll()
    // AliancaShow (riscos do fechar, item 4): nao corta uma gravacao no meio (leve, Ctrl+S, fila do main): espera ate 5 s
    const t0 = Date.now()
    while (gravacaoEmAndamento() && Date.now() - t0 < ESPERA_GRAVACAO_MS) await new Promise((r) => setTimeout(r, 50))
    if (gravacaoEmAndamento()) console.warn("[fechar] fechando com gravacao em andamento depois de " + ESPERA_GRAVACAO_MS / 1000 + " s")
    await OutputHelper.Lifecycle.closeAllOutputs()
    NdiReceiver.stopReceiversNDI()

    closeServers()
    stopApiListener()

    stopMidi()

    // relaunch does not work very well as it launched new processes
    // if (!isProd) {
    //     console.log("Dev mode active - Relaunching...")
    //     app.relaunch()
    // } else {
    // this has to be called to actually remove the process!
    // https://stackoverflow.com/a/43520274
    mainWindow?.removeAllListeners("close")
    ipcMain.removeAllListeners()
    // }

    resetMainWindow()

    if (powerSaveBlockerId !== null) {
        powerSaveBlocker.stop(powerSaveBlockerId)
    }

    try {
        app.quit()

        // shouldn't need to use exit!
        setTimeout(() => {
            vaiSairDeVez("app.exit depois de 500 ms")
            app.exit()
        }, 500)
    } catch (err) {
        console.error("Failed closing app:", err)
        isExiting = false
    }
}

export function closeMain() {
    marcarFechar("closeMain")
    dialogClose = true
    mainWindow?.close()
}

// not in use currently - was used when custom data location changed previously
export function forceCloseApp() {
    sendToMain(ToMain.ALERT, "actions.closing")
    // let user read message and action finish
    setTimeout(exitApp, 2000)
}
