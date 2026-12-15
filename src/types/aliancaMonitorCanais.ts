// Cabine 6 ("aprovo monitor-desconectado", 23/nov): a saida presa ao MONITOR, nao a coordenadas soltas da area de trabalho.
// Canais proprios (fora de Channels.ts, que e do fecho): o preload repassa qualquer canal.
//
// Arquivo so de tipos e constantes: importado pelo processo principal e pela janela principal.

/** janela principal -> processo principal: o que o operador escolheu para a saida (monitor, tamanho, se esta ligada) */
export const ALIANCA_MONITOR_REGISTRO = "ALIANCA_MONITOR_REGISTRO"
/** processo principal -> janela principal: o monitor de uma saida sumiu, voltou, ou foi achado pelo nome com numero novo ("renumerado", G9) */
export const ALIANCA_MONITOR_AVISO = "ALIANCA_MONITOR_AVISO"
/** leva J: janela principal -> processo principal (resposta pelo mesmo canal, ao remetente): qual monitor e a CABINE agora, e as telas */
export const ALIANCA_MONITOR_CABINE = "ALIANCA_MONITOR_CABINE"

/** a tela como a janela principal a usa (o `Display` do Electron, com `internal`, que a JanelaMonitor usa para ordenar) */
export type TelaDaCabine = { id: number | string; label?: string; internal?: boolean; bounds: { x: number; y: number; width: number; height: number }; scaleFactor?: number }
/** `cabine` null = a janela principal nao existe (ou a leitura falhou): quem recusa trata como "nao sei" e RECUSA, nunca libera */
export type RespostaCabine = { cabine: string | null; telas: TelaDaCabine[] }

/**
 * o monitor de uma saida de tamanho proprio (o LED 896x320) e a posicao da janela DENTRO dele, em pixels logicos (como `bounds`).
 * `id` = `Display.id` do Electron: trocar a ordem e desconectar/reconectar nao o mudam (23/nov), mas reiniciar o Windows muda (8/dez, G9).
 * `nome` = `Display.label`, que fica: com ele o monitor e achado de novo (aliancaMonitorLogica.acharMonitor) e o numero novo e regravado.
 */
export type AliancaMonitor = { id: string; nome: string; dx: number; dy: number; escala?: number }

export type RegistroMonitor = {
    outputId: string
    nome?: string
    /** monitor inteiro (o mapa / "Tela de saida" gravam); vazio = janela de tamanho proprio */
    screen?: string | null
    aliancaMonitor?: AliancaMonitor | null
    bounds?: { x: number; y: number; width: number; height: number }
    invisible?: boolean
    enabled?: boolean
    alwaysOnTop?: boolean
}

/**
 * leva J (TELAS): "desconectado-um-monitor" = desconectado com um monitor so (Win+P Duplicar); "na-cabine-*" = saida NO AR no monitor da
 * janela principal (nunca escondida; o motivo escolhe o texto), "na-cabine-voltou"/"na-cabine-fim" = acabou (a principal saiu / a saida
 * desligou); "arrasto-recusado"/"alinhar-recusado" = gesto que levaria a saida para a cabine.
 */
export type EstadoMonitor = "desconectado" | "desconectado-um-monitor" | "voltou" | "sem-monitor" | "escala" | "renumerado" | "na-cabine-forcada" | "na-cabine-partida" | "na-cabine-principal" | "na-cabine-ligada" | "na-cabine-voltou" | "na-cabine-fim" | "arrasto-recusado" | "alinhar-recusado"

export type AvisoMonitor = {
    outputId: string
    nome: string
    estado: EstadoMonitor
    /** nome do monitor ("T27C310") ou o numero, quando o nome nao e conhecido */
    monitor: string
    em: number
}
