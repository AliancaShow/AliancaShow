import { NDI } from "../../types/Channels"
import type { Message } from "../../types/Socket"
import { CaptureHelper } from "../capture/CaptureHelper"
import { confirmarJanela, listarJanelas, resolverJanelaSalva } from "./aliancaFontesJanela"
import { NdiReceiver } from "./NdiReceiver"
import { chaveDaFonte } from "./aliancaFontesLogica"
import { migalha } from "../utils/aliancaMigalhas"

export async function receiveNDI(e: Electron.IpcMainEvent, msg: Message) {
    let data
    if (msg.channel in fonteAoVivo) data = await fonteAoVivo[msg.channel as keyof typeof fonteAoVivo](e.sender, msg.data)
    else if (msg.channel in ndiResponses) data = await ndiResponses[msg.channel as keyof typeof ndiResponses](msg.data)

    if (data !== undefined) e.reply(NDI, { channel: msg.channel, data: JSON.stringify(data) })
}

export const ndiResponses = {
    RECEIVE_LIST: async (data: { groups?: string }) => await NdiReceiver.findStreamsNDI(data),

    NDI_DATA: (data: { id: string; framerate?: number }) => setDataNDI(data)

    // SEND_CREATE: (outputId: string) => createSenderNDI(outputId),
    // SEND_DESTORY: (data) => stopSenderNDI(data.outputId),
    // SEND_CAPTURE: (data) => startCapture(data.outputId),
}

// ----- leva I1: a "fonte ao vivo" (camera NDI e janela de programa). A janela vem SEMPRE de e.sender, nunca de um id mandado pela tela -----

const vigiadas = new Set<number>()
/** os tokens de uma janela saem quando ela fecha, cai ou navega no quadro principal (subquadro e mesma pagina nao contam) */
function vigiar(wc: Electron.WebContents) {
    if (vigiadas.has(wc.id)) return
    vigiadas.add(wc.id)
    const id = wc.id
    const soltar = (navegou = false) => NdiReceiver.fontes.soltarJanela(id, navegou)
    wc.once("destroyed", () => {
        vigiadas.delete(id)
        soltar()
    })
    wc.on("render-process-gone", () => soltar())
    wc.on("did-start-navigation", (details: any) => {
        if (details?.isMainFrame && !details?.isSameDocument) soltar(true)
    })
}

type Assinar = { pagina: string; token: string; fonte: any; teto: number }
const fonteAoVivo = {
    ALIANCA_FONTE_ASSINAR: (wc: Electron.WebContents, d: Assinar) => {
        vigiar(wc)
        migalha("fonte-on", chaveDaFonte(d?.fonte) || "?")
        const r = NdiReceiver.fontes.assinar(wc.id, d?.pagina, d?.token, d?.fonte, d?.teto)
        if (!r.ok) console.error("[AliancaShow] fonte ao vivo recusada:", r.motivo, JSON.stringify(d?.fonte))
        return undefined
    },
    ALIANCA_FONTE_SOLTAR: (wc: Electron.WebContents, d: { pagina: string; token: string }) => {
        migalha("fonte-off", "janela " + wc.id)
        NdiReceiver.fontes.soltar(wc.id, d?.pagina, d?.token)
        return undefined
    },
    ALIANCA_QUADRO_OK: (wc: Electron.WebContents, d: { pagina: string; chave: string; seq: number }) => {
        NdiReceiver.fontes.confirmar(wc.id, d?.pagina, d?.chave, d?.seq)
        return undefined
    },
    ALIANCA_FONTE_ESTADO_LOCAL: (wc: Electron.WebContents, d: { pagina: string; token: string; estado: string; motivo?: string }) => {
        NdiReceiver.fontes.estadoLocal(wc.id, d?.pagina, d?.token, d?.estado, d?.motivo)
        return undefined
    },
    ALIANCA_JANELA_RESOLVER: async (_wc: Electron.WebContents, d: { token: string; janela: any }) => {
        try {
            const r = await resolverJanelaSalva(d?.janela || {})
            return { token: d?.token, fonteId: r.fonteId, motivo: r.motivo, candidato: r.candidato }
        } catch (err) {
            console.error("[AliancaShow] resolver janela falhou", err)
            return { token: d?.token, fonteId: null, motivo: "erro" }
        }
    },
    ALIANCA_JANELA_CONFIRMAR: (_wc: Electron.WebContents, d: { fonteId: string }) => {
        confirmarJanela(String(d?.fonteId || ""))
        return undefined
    },
    ALIANCA_FONTES_LISTA: async () => {
        const [ndi, janelas] = await Promise.all([
            NdiReceiver.fontes.lista().catch((err) => {
                console.error("[AliancaShow] lista NDI falhou", err)
                return null
            }),
            listarJanelas().catch((err) => {
                console.error("[AliancaShow] lista de janelas falhou", err)
                return null
            })
        ])
        return { ndi, janelas }
    }
}

export function setDataNDI(data: { id: string; framerate?: number | string }) {
    if (!data?.id) return

    if (data.framerate) {
        if (!CaptureHelper.customFramerates[data.id]) CaptureHelper.customFramerates[data.id] = {}
        CaptureHelper.customFramerates[data.id].ndi = Number(data.framerate)

        CaptureHelper.updateFramerate(data.id)
    }
}
