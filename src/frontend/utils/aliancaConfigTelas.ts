// Configuracoes > Telas (leva 44): os monitores ligados e a cabine, lidos de uma vez so para os cartoes, o mapa e o ponto de aviso da lista.
import { get, writable, type Writable } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { requestMain } from "../IPC/main"
import { outputs } from "../stores"
import { pedirCabine } from "./aliancaCabine"
import { monitorDesconectado, numeroDaTela, ordenarTelas, type SaidaDoMapa, type TelaDoSistema } from "./aliancaSaidasLogica"

export const telasDoSistema: Writable<{
    telas: TelaDoSistema[]
    cabine: string | null
}> = writable({ telas: [], cabine: null })

export async function lerTelasDoSistema(): Promise<{
    telas: TelaDoSistema[]
    cabine: string | null
}> {
    // gancho so de DEV para a fumaca (t13): telas falsas no lugar das reais, para provar o mover sem um segundo monitor; sai do build de producao
    const falsas = import.meta.env.DEV ? (globalThis as any).__telasDoSistemaFalsas : undefined
    // leva J: a cabine vem do processo principal (uma fonte so); sem resposta = nao sei = os gestos sao recusados (falha alta ja dada)
    const r = await pedirCabine()
    const telas = ordenarTelas((falsas || r?.telas || (await requestMain(Main.GET_DISPLAYS)) || []) as TelaDoSistema[])
    const novo = { telas, cabine: r ? r.cabine : null }
    if (JSON.stringify(get(telasDoSistema)) !== JSON.stringify(novo)) telasDoSistema.set(novo)
    return novo
}

/** a frase curta do cartao: "Monitor 2 + NDI · 896 × 320", "Desligada", "NOVA HD CARD desconectado" */
export function lugarDaTela(o: SaidaDoMapa, telas: TelaDoSistema[], cabine: string | null, saidas: { [id: string]: SaidaDoMapa } = get(outputs) as any): { texto: string; problema: boolean } {
    if (o.enabled === false) return { texto: "Desligada", problema: false }
    const sumido = monitorDesconectado(o, telas, saidas, cabine)
    if (sumido)
        return {
            texto: sumido === "salvo" ? "Monitor desconectado" : `${sumido} desconectado`,
            problema: true
        }
    const n = o.invisible ? 0 : numeroDaTela(telas, o, saidas, cabine)
    const onde = [!o.invisible && (n ? `Monitor ${n}` : "Janela"), o.ndi && "NDI", o.blackmagic && "Blackmagic", (o.rtmp || o.webrtc) && "Transmissão"].filter(Boolean).join(" + ")
    const b = o.bounds
    return {
        texto: [onde || "Sem destino", b?.width && b?.height ? `${Math.round(b.width)} × ${Math.round(b.height)}` : ""].filter(Boolean).join(" · "),
        problema: false
    }
}
