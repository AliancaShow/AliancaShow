// Revisão G1 (leva J): o estado ÚNICO "o seletor de bloco está aberto". Toda captura de teclado de janela que mexe no telão ou tira itens
// (a Bíblia no ar, Scripture.svelte) lê daqui e não age enquanto ele está aberto: a ordem de registro das capturas no `window` não decide mais
// quem fica com a tecla. Sem imports além do svelte/store (a janela de saída pode importar sem puxar nada).
import { writable } from "svelte/store"

export const seletorAberto = writable(false)
