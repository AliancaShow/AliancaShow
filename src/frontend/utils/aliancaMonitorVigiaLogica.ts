// Cabine 6 ("aprovo monitor-desconectado", 23/nov): a parte pura do vigia que carimba o MONITOR de cada saida (aliancaMonitorVigia.ts).
// Carimba SO em gesto do operador (o mapa, "Tela de saida", valores a mao, Ctrl+arrastar a janela): uma saida que ja existia muda `screen` ou
// `bounds`. Nunca na carga inicial nem numa troca do store inteiro (perfil): uma config antiga carimbaria o monitor errado (o LED de 23/nov
// estava em cima do retorno). Revisao cetica, achado 6.
import type { AliancaMonitor, RegistroMonitor } from "../../types/aliancaMonitorCanais"
import { destinoDaSaida, type Monitor } from "../../electron/output/aliancaMonitorLogica"

export type SaidaVista = {
    name?: string
    enabled?: boolean
    invisible?: boolean
    alwaysOnTop?: boolean
    screen?: string | null
    bounds?: { x?: number; y?: number; width?: number; height?: number } | null
    aliancaMonitor?: AliancaMonitor | null
}

const temJanela = (s: SaidaVista | undefined) => !!s && !s.invisible
const screenDe = (s: SaidaVista) => (s.screen === undefined || s.screen === null || s.screen === "" ? null : String(s.screen))
const limites = (s: SaidaVista) => JSON.stringify([s.bounds?.x ?? null, s.bounds?.y ?? null, s.bounds?.width ?? null, s.bounds?.height ?? null])

export type Carimbos = { peloScreen: string[]; pelaJanela: string[] }

/** o que o operador mudou entre duas fotos das saidas; `antes` null = carga inicial (nao carimba nada) */
export function gestosDoOperador(antes: { [id: string]: SaidaVista } | null, depois: { [id: string]: SaidaVista }): Carimbos {
    const r: Carimbos = { peloScreen: [], pelaJanela: [] }
    if (!antes) return r
    for (const [id, s] of Object.entries(depois)) {
        const a = antes[id]
        if (!a || !temJanela(s)) continue
        const sc = screenDe(s)
        if (sc !== null && sc !== screenDe(a)) r.peloScreen.push(id)
        else if (sc !== null && limites(s) !== limites(a)) r.peloScreen.push(id)
        else if (sc === null && (limites(s) !== limites(a) || screenDe(a) !== null)) r.pelaJanela.push(id)
    }
    return r
}

/** troca do store inteiro (outro perfil, restaurar configuracoes): mais da metade das saidas sumiu ou apareceu de uma vez -> nova carga inicial */
export function trocaDoStoreInteiro(antes: { [id: string]: unknown }, depois: { [id: string]: unknown }): boolean {
    const a = Object.keys(antes)
    const d = new Set(Object.keys(depois))
    const iguais = a.filter((id) => d.has(id)).length
    const total = Math.max(a.length, d.size)
    return total > 0 && iguais * 2 < total
}

/** a saida tem janela, esta habilitada e nao diz em que monitor fica (config antiga: o LED sem `screen`) -> aviso laranja para escolher */
export function precisaEscolherMonitor(s: SaidaVista): boolean {
    return s.enabled !== false && temJanela(s) && screenDe(s) === null && !s.aliancaMonitor
}

/** o que vai para o processo principal pelo canal ALIANCA_MONITOR_REGISTRO */
export function registroDaSaida(id: string, s: SaidaVista): RegistroMonitor {
    const b = s.bounds || {}
    return {
        outputId: id,
        nome: s.name || "",
        screen: screenDe(s),
        aliancaMonitor: s.aliancaMonitor || null,
        ...(b.width && b.height ? { bounds: { x: Number(b.x) || 0, y: Number(b.y) || 0, width: Number(b.width), height: Number(b.height) } } : {}),
        invisible: !!s.invisible,
        enabled: s.enabled !== false,
        alwaysOnTop: s.alwaysOnTop !== false
    }
}

/** as saidas cujo registro mudou (so os campos que o processo principal usa) */
export function registrosMudados(antes: { [id: string]: SaidaVista } | null, depois: { [id: string]: SaidaVista }): string[] {
    return Object.keys(depois).filter((id) => !antes || !antes[id] || JSON.stringify(registroDaSaida(id, antes[id])) !== JSON.stringify(registroDaSaida(id, depois[id])))
}

/** o texto do aviso de monitor na linha de avisos */
export function textoDoMonitor(estado: string, saida: string, monitor: string): { texto: string; nivel: "info" | "aviso" | "erro"; fixo: boolean } | null {
    switch (estado) {
        case "desconectado":
            return { texto: `${saida}: monitor ${monitor} desconectado. A saída volta sozinha quando ele for religado, ou escolha outra tela em Configurações › Saídas.`, nivel: "erro", fixo: true }
        case "voltou":
            return { texto: `${saida}: monitor ${monitor} de volta.`, nivel: "info", fixo: false }
        case "escala":
            return { texto: `${saida}: a escala do Windows no monitor ${monitor} mudou desde que a saída foi posta lá. Confira o tamanho.`, nivel: "aviso", fixo: false }
        case "sem-monitor":
            return { texto: `${saida}: escolha o monitor desta saída em Configurações › Saídas (ela ainda está em coordenadas soltas e pode cair no monitor errado se o Windows trocar a ordem).`, nivel: "aviso", fixo: false }
        // leva J (TELAS)
        case "desconectado-um-monitor":
            return { texto: `${saida}: monitor ${monitor} desconectado, e o Windows está mostrando um monitor só (Duplicar, ou só um ligado). Para voltar: Ctrl+O desliga as saídas, depois Win+P › Estender. Forçar saída não resolve. A saída volta sozinha quando o monitor dela aparecer.`, nivel: "erro", fixo: true }
        // revisao B7: a principal foi parar no monitor do telao (arrasto, Win+Shift+seta, ou o monitor da cabine dormiu/desligou)
        case "na-cabine-principal":
            return { texto: `A janela do AliançaShow está no monitor do telão “${saida}”${monitor ? ` (${monitor})` : ""}; o telão continua no ar. Leve o AliançaShow de volta para o monitor da cabine (arraste, ou Win+Shift+seta); se o monitor da cabine apagou, ligue-o de novo.`, nivel: "aviso", fixo: true }
        // revisao M1: aqui o AliançaShow JA esta na cabine; quem esta no lugar errado e a SAIDA (nunca mandar mover a janela do AliançaShow)
        case "na-cabine-ligada":
            return { texto: `“${saida}” está ligado no monitor onde está o AliançaShow${monitor ? ` (${monitor})` : ""} e tapa os controles. Desligue (Ctrl+O desliga as saídas) ou escolha outra tela para “${saida}” em Configurações › Telas e saídas.`, nivel: "aviso", fixo: true }
        case "na-cabine-partida":
            return { texto: `“${saida}” abriu no monitor onde está o AliançaShow${monitor ? ` (${monitor})` : ""}, como estava salvo, e está no ar. Se não for de propósito: Ctrl+O desliga as saídas; depois escolha outra tela para a saída em Configurações › Telas e saídas. Com um monitor só, use Win+P › Estender.`, nivel: "aviso", fixo: true }
        case "na-cabine-forcada":
            return { texto: `“${saida}” foi FORÇADA no monitor do AliançaShow${monitor ? ` (${monitor})` : ""} e está tapando os controles. Para tirar: Ctrl+O desliga as saídas, ou escolha outra tela para a saída.`, nivel: "erro", fixo: true }
        case "na-cabine-voltou":
            return { texto: `${saida}: não está mais no mesmo monitor do AliançaShow.`, nivel: "info", fixo: false }
        case "na-cabine-fim":
            return { texto: `${saida}: desligada; não está mais no monitor do AliançaShow.`, nivel: "info", fixo: false }
        case "arrasto-recusado":
            return { texto: `${saida}: o monitor ${monitor || "da cabine"} é onde está o AliançaShow. A janela da saída voltou para onde estava.`, nivel: "aviso", fixo: false }
        case "alinhar-recusado":
            return { texto: `${saida}: "Alinhar com a tela" escolheria o monitor ${monitor || "da cabine"}, onde está o AliançaShow. A saída ficou onde estava; escolha a tela dela em Configurações › Telas e saídas.`, nivel: "aviso", fixo: false }
        case "fora-das-telas":
            return { texto: `${saida}: a janela não está em nenhum monitor. Escolha a tela em Configurações › Saídas.`, nivel: "aviso", fixo: false }
    }
    return null
}

export type Renumeracao = { screen?: string; aliancaMonitor: AliancaMonitor }

/**
 * leva G (G9): o Windows troca o numero do monitor ao reiniciar e o nome fica. As saidas com carimbo cujo monitor so e achado pelo NOME (a
 * mesma regra do processo principal, destinoDaSaida) recebem o numero novo: `screen` (se tinha) e `aliancaMonitor.id`. Nada mais muda (nome,
 * dx, dy, escala, bounds): o aviso "a escala mudou" continua valendo. Nao fere a regra de 23/nov "nunca carimba na partida": nao cria
 * carimbo, nao acha por posicao, so troca o numero de um monitor que o operador ja escolheu. Depois disso acha pelo numero: nada a fazer.
 * `cabine` = o monitor da janela principal (nunca e achado pelo nome).
 */
export function renumeracoes(saidas: { [id: string]: SaidaVista }, telas: Monitor[], cabine: string | null = null): { [id: string]: Renumeracao } {
    const r: { [id: string]: Renumeracao } = {}
    const todas = Object.values(saidas)
    for (const [id, s] of Object.entries(saidas)) {
        if (!temJanela(s) || !s.aliancaMonitor) continue
        const d = destinoDaSaida(s, telas, { salvas: todas, cabine })
        if (d.tipo !== "monitor-inteiro" && d.tipo !== "dentro-do-monitor") continue
        if (!d.peloNome) continue
        const novo = String(d.monitor.id)
        r[id] = { ...(screenDe(s) !== null ? { screen: novo } : {}), aliancaMonitor: { ...s.aliancaMonitor, id: novo } }
    }
    return r
}
