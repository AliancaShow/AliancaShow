// Leva 44, Editar: o fio entre o botao unico "Adicionar ajuste" (EditTools) e os dois paineis que desenham os campos (BoxStyle e ItemStyle, via EditValues).
import { writable } from "svelte/store"
import type { GrupoDeAjuste } from "./aliancaEditarAjustesLogica"

export type AjusteDaLista = { origem: string; chave: string; rotulo: string; grupo: GrupoDeAjuste; emUso: boolean }
/** cada painel publica a sua lista (origem: "text" ou "item") */
export const ajustesDoPainel = writable<{ [origem: string]: AjusteDaLista[] }>({})
/** o que o operador escolheu na lista: o painel dono abre o ajuste e limpa o pedido */
export const pedidoDeAjuste = writable<{ origem: string; chave: string } | null>(null)
