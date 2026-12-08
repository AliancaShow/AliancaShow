// Leva F (F3, revisao A1): o numero digitado esperando o Enter, num lugar so. O selo "→ 12" (numeroDigitado) e o valor escondido andam
// JUNTOS: o clique num slide, as letras das partes, o Z, o Esc, as setas, qualquer outra tecla e os 2 s sem tecla zeram os dois.
// Antes o clique so apagava o selo e o Enter depois ainda ia ao numero "cancelado".
import { writable } from "svelte/store"
import { digitar, vivo, PRAZO_NUMERO_MS, type NumeroPendente } from "./aliancaMostrarLogica"

/** o que o selo mostra */
export const numeroDigitado = writable<string>("")

let pendente: NumeroPendente = null
let relogio: ReturnType<typeof setTimeout> | null = null

function publicar() {
    numeroDigitado.set(pendente?.texto || "")
    if (relogio) clearTimeout(relogio)
    relogio = pendente ? setTimeout(zerarNumero, PRAZO_NUMERO_MS) : null
}

/** o numero vivo agora (null = nenhum) */
export function numeroAgora(agora = Date.now()): NumeroPendente {
    pendente = vivo(pendente, agora)
    return pendente
}
export function somarDigito(digito: string, agora = Date.now()) {
    pendente = digitar(pendente, digito, agora)
    publicar()
}
export function zerarNumero() {
    if (!pendente && !relogio) return numeroDigitado.set("")
    pendente = null
    publicar()
}
