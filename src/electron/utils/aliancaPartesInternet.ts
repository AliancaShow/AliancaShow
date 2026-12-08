// AliancaShow (leva F, F4 "organizar partes"): canal IPC proprio do lote, fora de Main/ToMain (o WebSearch.svelte escuta SEARCH_LYRICS/GET_LYRICS
// sem filtrar o id de escuta, e receberia os resultados do lote). Uma pergunta por vez, respondida no mesmo canal com o id de escuta.
//  { acao: "buscar", titulo, artista } -> { resultados, respondeu, falhou, bloqueado, fontes } (so Genius e Ultimate Guitar, as que trazem rotulos)
//  { acao: "pegar", resultado }        -> { texto, estado, bloqueado }
// Leva G (G1): "respondeu" = quantas fontes deram a resposta esperada; "falhou" = rede, prazo, 5xx ou formato inesperado. O lote so grava
// "a internet nao achou" (para nunca mais consultar sozinho) quando alguma fonte respondeu de verdade. bloqueado = 403/429 (o lote para).
import { ipcMain, type IpcMainEvent } from "electron"
import type { LyricSearchResult } from "../../types/Main"
import { ALIANCA_PARTES_LETRA } from "../../types/aliancaPartesCanal"
import { LyricSearch } from "./LyricSearch"

type Pedido = { acao: "buscar"; titulo: string; artista?: string } | { acao: "pegar"; resultado: LyricSearchResult }

let ligado = false
export function ligarPartesInternet() {
    if (ligado) return
    ligado = true
    ipcMain.on(ALIANCA_PARTES_LETRA, async (e: IpcMainEvent, pedido: Pedido | undefined, listenerId?: string) => {
        let resposta: unknown = null
        try {
            if (pedido?.acao === "buscar") resposta = await LyricSearch.buscarComRotulos(String(pedido.artista || ""), String(pedido.titulo || ""))
            else if (pedido?.acao === "pegar" && pedido.resultado) {
                const r = await LyricSearch.pegarComRotulos(pedido.resultado)
                resposta = { texto: r.texto, estado: r.estado, bloqueado: r.estado === "bloqueado" }
            }
        } catch (err) {
            console.error("[AliancaShow] organizar partes: busca na internet falhou", err)
            resposta = null
        }
        if (!e.sender.isDestroyed()) e.reply(ALIANCA_PARTES_LETRA, resposta, listenerId)
    })
}
