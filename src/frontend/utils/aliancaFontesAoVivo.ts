// Leva I1: liga o estado da "fonte ao vivo" (camera NDI ou janela de programa no slide) a LINHA DE AVISOS da cabine.
// O processo principal manda so a mudanca (canal NDI, ALIANCA_FONTE_ESTADO; aliancaFontesNdi.ts). O texto e a decisao: aliancaFontesAoVivoLogica.ts.
// Ligado uma vez por AliancaAvisos.svelte (so a janela principal). Nunca escreve no telao: o item so fica vazio la.
import { get } from "svelte/store"
import { NDI } from "../../types/Channels"
import { outputs, saved, showsCache } from "../stores"
import { avisar, resolverAviso } from "./aliancaAvisos"
import { falhaAlta } from "./aliancaFalha"
import { acaoDoEstado, jaApontaOCandidato, trocarJanelaNosShows, type Candidato, type EstadoFonte, type MsgEstadoFonte } from "./aliancaFontesAoVivoLogica"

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
            if (a.tipo === "avisar") {
                const p = a.pergunta
                const acao = p ? { rotulo: "Mostrar no telão", fazer: () => mostrarJanelaReaberta(p.titulo, p.candidato) } : undefined
                avisar(a.texto, "erro", a.chave, { fixo: true, soma: false, acao })
            } else if (a.tipo === "voltou") avisar(a.texto, "info", a.chave, { soma: false })
            else resolverAviso(a.chave)
        },
        ESCUTA
    )
    return () => {
        api.removeListener?.(NDI, ESCUTA)
        ligado = false
    }
}

/**
 * G1 (decisao do Andre, 14/dez): a janela reaberta so vai ao telao pelo clique do operador. Grava o fonteId novo nos itens; o item remonta
 * (a chave do {#key} no SlideItems inclui o fonteId) e a regra 1 liga a janela. O processo principal guarda o hwnd como confirmado (MEDIO-1:
 * o mesmo hwnd com outro titulo so liga depois deste clique). Clicar de novo nao faz nada (BAIXO-2). Nenhum item com a janela: falha alta.
 */
function mostrarJanelaReaberta(titulo: string, candidato: Candidato) {
    try {
        ;(window as any).api.send(NDI, { channel: "ALIANCA_JANELA_CONFIRMAR", data: { fonteId: candidato.fonteId } })
    } catch (err) {
        return falhaAlta("fonte-ao-vivo-confirmar-janela", err)
    }
    let mudados: string[] = []
    let jaAponta = false
    showsCache.update((a) => {
        mudados = trocarJanelaNosShows(a as any, titulo, candidato)
        jaAponta = !mudados.length && jaApontaOCandidato(a as any, titulo, candidato)
        const agora = Date.now()
        mudados.forEach((id) => {
            const show: any = a[id]
            if (show) show.timestamps = { ...(show.timestamps || {}), modified: agora }
        })
        return a
    })
    if (jaAponta) return
    if (!mudados.length) return falhaAlta("fonte-ao-vivo-reabriu-sem-item", `nenhum item com a janela "${titulo}" para apontar a reaberta`)
    saved.set(false)
}
