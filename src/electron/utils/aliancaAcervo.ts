// AliancaShow (leva 46): liga o canal do "guardar no acervo". A conta e a copia: aliancaAcervoCopia.ts
import { ipcMain, type IpcMainEvent } from "electron"
import { ALIANCA_ACERVO, type PedidoDoAcervo } from "../../types/aliancaAcervoCanal"
import { copiarParaAcervo } from "./aliancaAcervoCopia"

let ligado = false
export function ligarAcervo() {
    if (ligado) return
    ligado = true
    ipcMain.on(ALIANCA_ACERVO, async (e: IpcMainEvent, pedido: PedidoDoAcervo, listenerId?: string) => {
        const resposta = await copiarParaAcervo(pedido)
        if (!e.sender.isDestroyed()) e.reply(ALIANCA_ACERVO, resposta, listenerId)
    })
}
