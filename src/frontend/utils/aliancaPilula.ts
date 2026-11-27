// 1a, D2: os stores da pilula e dos chips do Preparar e o anteparo de 700 ms. A conta e do aliancaPilulaLogica.ts.
// Sem `.subscribe(` no nivel do modulo (a janela de saida importa a arvore de stores). ("Abrir o primeiro pendente" saiu em 27/nov: ninguem chamava.)
// Nada aqui escreve em `outputs`.
import { derived } from "svelte/store"
import { drawSettings, drawTool, paintCache } from "../stores"
import { trocarTela } from "./aliancaTela"
import { chipChat, chipDesenho, chipRoteiro, desenhoAtivo, dicaDaPilula, naoChegou, pilulaClicavel, textoDaPilula, ANTEPARO_MS, type Chip } from "./aliancaPilulaLogica"
import { sirvo, sirvoAvisos } from "./aliancaSirvo"
import { sirvoChat } from "./aliancaSirvoChat"
import { sirvoMaterialEstado } from "./aliancaSirvoMaterial"
import { pendenciasDoCulto } from "./aliancaSemLetra"

export { ANTEPARO_MS }

// ---------------------------------------------------------------- a pilula

export const pilula = derived([pendenciasDoCulto, sirvoMaterialEstado], ([$p, $m]) => {
    const n = { conferir: $p.conferir, semLetra: $p.semLetra, naoChegou: naoChegou($m as any) }
    const t = textoDaPilula(n)
    return { ...t, clicavel: pilulaClicavel(n), dica: dicaDaPilula(n, $m as any) }
})

export const chips = derived([sirvoAvisos, sirvoChat, sirvo, drawTool, drawSettings, paintCache], ([$avisos, $chat, $sirvo, $tool, $settings, $paint]): Chip[] => {
    const lista = [chipRoteiro($avisos as any), chipChat($chat as any, $sirvo.cultoId), chipDesenho(desenhoAtivo($tool, $settings, $paint as any))]
    return lista.filter((c): c is Chip => !!c)
})

// ---------------------------------------------------------------- chips e anteparo

// o anteparo mora em aliancaTela.ts (fatia 2): toda chegada em Mostrar o arma pela porta `trocarTela`
export { armarAnteparo, anteparoAte } from "./aliancaTela"

/** clique em qualquer chip: arma o anteparo PRIMEIRO, depois a pagina, depois o modo. O chip so le: nao dispensa, nao marca lido, nao abre `draw`. */
export function irAoCulto(): void {
    trocarTela("show", "chip")
}
