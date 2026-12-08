// Cabine 6 ("aprovo monitor-desconectado", 23/nov): a saida presa ao MONITOR, nao a coordenadas soltas da area de trabalho.
// Canais proprios (fora de Channels.ts, que e do fecho): o preload repassa qualquer canal.
//
// Arquivo so de tipos e constantes: importado pelo processo principal e pela janela principal.

/** janela principal -> processo principal: o que o operador escolheu para a saida (monitor, tamanho, se esta ligada) */
export const ALIANCA_MONITOR_REGISTRO = "ALIANCA_MONITOR_REGISTRO"
/** processo principal -> janela principal: o monitor de uma saida sumiu, voltou, ou foi achado pelo nome com numero novo ("renumerado", G9) */
export const ALIANCA_MONITOR_AVISO = "ALIANCA_MONITOR_AVISO"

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

export type EstadoMonitor = "desconectado" | "voltou" | "sem-monitor" | "escala" | "renumerado"

export type AvisoMonitor = {
    outputId: string
    nome: string
    estado: EstadoMonitor
    /** nome do monitor ("T27C310") ou o numero, quando o nome nao e conhecido */
    monitor: string
    em: number
}
