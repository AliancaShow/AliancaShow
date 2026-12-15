import { app, dialog, screen, type BrowserWindow } from "electron"
import { isProd, isWindows, setAutoProfile } from ".."
import { ligarPonteDeErro, soltarPonteDeErro } from "../IPC/aliancaErroSolto"
import { catchErrors } from "../IPC/responsesMain"
import { OutputHelper } from "../output/OutputHelper"
import { appDataPath } from "../data/store"
import { ligarFimDeSessao } from "./aliancaFimDeSessao"
import { ligarRegistroDeQueda } from "./aliancaRegistroQueda"
import { detectNewFiles } from "./files"
import { initSpotify } from "./spotify"

export function parseCommandLineArgs() {
    // leva K: o registro de queda liga aqui porque esta e a primeira chamada nossa no topo do index.ts (antes do ready: o crashReporter
    // precisa disso). O index.ts e do fecho da ancora; a sessao so comeca no ready, na instancia que tem a trava
    ligarRegistroDeQueda(appDataPath)
    // leva K (ponte): com o MESMO isProd que liga o catchErrors (mainWindowInitialize), uma excecao solta antes do LOADED nao abre a caixa do
    // Electron que trava o principal; vai ao quedas.log (registro), ao console e a uma caixa que nao trava (uma vez)
    if (isProd) ligarPonteDeErro(erroNaPartida)

    const result: { profile?: string } = {}
    if (!isProd) return result

    const args = process.argv.slice(1)
    for (const arg of args) {
        // support --profile=Name & -p=Name
        if (arg.startsWith("--profile=")) result.profile = arg.substring("--profile=".length)
        else if (arg.startsWith("-p=")) result.profile = arg.substring("-p=".length)
    }

    setAutoProfile(result.profile || "")

    return result
}

let erroNaPartidaMostrado = false
/** a falha na partida nunca fica muda: console e uma caixa NAO modal (showMessageBox assincrono: o processo principal segue), uma vez */
function erroNaPartida(mensagem: string) {
    console.error("[registro] excecao solta antes da tela carregar (o app segue):", mensagem)
    if (erroNaPartidaMostrado) return
    erroNaPartidaMostrado = true
    const mostrar = () =>
        dialog
            .showMessageBox({
                type: "error",
                title: "AliançaShow",
                message: "O AliançaShow teve um erro ao abrir.",
                detail: `${mensagem}\n\nO erro foi salvo no registro de quedas. Se a tela não abrir, feche e abra o AliançaShow de novo.`,
                buttons: ["OK"],
                noLink: true
            })
            .catch((e) => console.error("[registro] caixa do erro na partida", e))
    if (app.isReady()) mostrar()
    else app.whenReady().then(mostrar, () => {})
}

// get LOADED message from frontend
export function mainWindowInitialize() {
    // a ponte da partida sai no LOADED em todo caso (com ou sem catchErrors): dali em diante o comportamento e o de sempre
    soltarPonteDeErro()
    // AliancaShow (A2): desligar/reiniciar o Windows com o app aberto grava antes de fechar
    ligarFimDeSessao()

    // midi
    // createVirtualMidi()

    // servers are now started earlier in parallel in startApp() - no need to require here
    // require("../servers")

    // set app title to app name
    if (isWindows) app.setAppUserModelId(app.name)

    OutputHelper.init()

    detectNewFiles()

    initSpotify()

    if (!isProd) return

    catchErrors()
}

export function openDevTools(window: BrowserWindow) {
    console.info('Opening DevTools... ("[ERROR:CONSOLE] Request Autofill" can be ignored)')
    window.webContents.openDevTools()
    // ERROR:CONSOLE(1)] "Request Autofill.enable failed. - can be ignored:
    // https://github.com/electron/electron/issues/41614
}

export function isWithinDisplayBounds(pos: { x: number; y: number }) {
    const displays = screen.getAllDisplays()
    return displays.reduce((result, display) => {
        const area = display.workArea
        return result || (pos.x >= area.x && pos.y >= area.y && pos.x < area.x + area.width && pos.y < area.y + area.height)
    }, false)
}

// check if draggable top area of the window is visible and accessible on any display (to prevent windows from being inaccessible and unmovable)
export function isDraggableAreaVisible(bounds: { x: number; y: number }, width: number) {
    const displays = screen.getAllDisplays()
    const TITLE_BAR_HEIGHT = 35 // approximated

    return displays.some((display) => {
        const area = display.workArea

        // Check if title bar rectangle intersects with display work area
        const windowLeft = bounds.x
        const windowRight = bounds.x + width
        const windowTop = bounds.y
        const windowTitleBottom = bounds.y + TITLE_BAR_HEIGHT

        const displayLeft = area.x
        const displayRight = area.x + area.width
        const displayTop = area.y
        const displayBottom = area.y + area.height

        return windowLeft < displayRight && windowRight > displayLeft && windowTop < displayBottom && windowTitleBottom > displayTop
    })
}
