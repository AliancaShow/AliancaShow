// Leva I1: liga o estado da "fonte ao vivo" (camera NDI ou janela de programa no slide) a LINHA DE AVISOS da cabine.
// O processo principal manda so a mudanca (canal NDI, ALIANCA_FONTE_ESTADO; aliancaFontesNdi.ts). O texto e a decisao: aliancaFontesAoVivoLogica.ts.
// Ligado uma vez por AliancaAvisos.svelte (so a janela principal). Nunca escreve no telao: o item so fica vazio la.
import { get } from "svelte/store"
import { NDI } from "../../types/Channels"
import { outputs } from "../stores"
import { avisar, resolverAviso } from "./aliancaAvisos"
import { falhaAlta } from "./aliancaFalha"
import { acaoDoEstado, type EstadoFonte, type MsgEstadoFonte } from "./aliancaFontesAoVivoLogica"

const ESCUTA = "alianca-fontes-ao-vivo"
let ligado = false

export function ligarFontesAoVivo(): () => void {
    const api = (window as any).api
    if (!api?.receive) {
        falhaAlta("fontes-ao-vivo-sem-api", "window.api.receive ausente: os avisos das cameras da rede nao chegam")
        return () => {}
    }
    if (ligado) return () => {}
    ligado = true
    const ultimo = new Map<string, EstadoFonte>()
    const nomeDaSaida = (id: string) => get(outputs)?.[id]?.name || id

    api.receive(
        NDI,
        (msg: any) => {
            if (msg?.channel !== "ALIANCA_FONTE_ESTADO") return
            const m = msg.data as MsgEstadoFonte
            if (!m?.chave || !m?.estado) return falhaAlta("fontes-ao-vivo-estado-torto", JSON.stringify(m))
            const a = acaoDoEstado(ultimo.get(m.chave), m, nomeDaSaida)
            if (m.estado === "solta") ultimo.delete(m.chave)
            else ultimo.set(m.chave, m.estado)
            if (a.tipo === "avisar") avisar(a.texto, "erro", a.chave, { fixo: true, soma: false })
            else if (a.tipo === "voltou") avisar(a.texto, "info", a.chave, { soma: false })
            else resolverAviso(a.chave)
        },
        ESCUTA
    )
    return () => {
        api.removeListener?.(NDI, ESCUTA)
        ligado = false
    }
}
