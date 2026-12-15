// Leva J (14/dez), TELAS: a janela principal PERGUNTA ao processo principal qual monitor e a cabine (o da janela principal). Uma fonte so
// (aliancaMonitorSaida.cabineAtual): nunca `window.screenX` (minimizada da -32000; com escalas mistas nao bate com os bounds dos monitores).
// Sem resposta ou sem cabine: falha ALTA e quem chama RECUSA o gesto com texto (nunca "sem cabine = sem recusa").
import { uid } from "uid"
import { ALIANCA_MONITOR_CABINE, type RespostaCabine } from "../../types/aliancaMonitorCanais"
import { falhaAlta } from "./aliancaFalha"

export const PRAZO_CABINE_MS = 2000

/** null = o processo principal nao respondeu no prazo (ou nao ha `window.api`): ja deu falha alta */
export function pedirCabine(prazo = PRAZO_CABINE_MS): Promise<RespostaCabine | null> {
    const api = (window as any).api
    if (!api?.send || !api?.receive) {
        falhaAlta("cabine-sem-api", "window.api ausente: não dá para saber o monitor da cabine")
        return Promise.resolve(null)
    }
    const escuta = ALIANCA_MONITOR_CABINE + uid(6)
    return new Promise((resolve) => {
        let feito = false
        const fim = (v: RespostaCabine | null) => {
            if (feito) return
            feito = true
            clearTimeout(relogio)
            api.removeListener(ALIANCA_MONITOR_CABINE, escuta)
            if (!v) falhaAlta("cabine-sem-resposta", `o processo principal não disse o monitor da cabine em ${prazo} ms`)
            else if (v.cabine === null) falhaAlta("cabine-desconhecida", "o processo principal não achou a janela principal para saber o monitor da cabine")
            resolve(v)
        }
        const relogio = setTimeout(() => fim(null), prazo)
        api.receive(
            ALIANCA_MONITOR_CABINE,
            (resposta: RespostaCabine, id?: string) => {
                if (id === escuta) fim(resposta)
            },
            escuta
        )
        api.send(ALIANCA_MONITOR_CABINE, {}, escuta)
    })
}
