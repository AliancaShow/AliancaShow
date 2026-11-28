// AliancaShow (Onda 3, corte C5, "aprovo corte" 28/nov): o que o shortcuts.ts (fecho) perguntava direto a vista Dividir, a lista das
// marcacoes da gaveta e as abas escondidas do editor. Agora pergunta por gancho (aliancaGanchos) e a janela principal registra estas funcoes
// (aliancaPrincipal). Assim aliancaDividir, aliancaGavetaEstado e aliancaAbasEditor saem do fecho da saida.
import { get } from "svelte/store"
import { abaEscondidaNoEditor } from "./aliancaAbasEditor"
import { dividirAberto } from "./aliancaDividir"
import { listaAberta } from "./aliancaGavetaEstado"

/** a vista Dividir (tesoura entre linhas) esta aberta? */
export function dividirAbertoAgora(): boolean {
    return !!get(dividirAberto)
}

/** a lista curta das marcacoes da gaveta esta aberta? */
export function listaDaGavetaAberta(): boolean {
    return !!get(listaAberta)
}

/** Esc no Editar: fecha a vista Dividir ou, se ela nao estava aberta, a lista das marcacoes (a decisao foi tomada na hora da tecla) */
export function fecharDividirOuLista(fecharDividir: boolean, fecharLista: boolean): void {
    if (fecharDividir) dividirAberto.set(null)
    else if (fecharLista) listaAberta.set(false)
}

/** Ctrl+1..8 no editor de um show: as abas escondidas da gaveta ficam fora da contagem */
export const abaEscondidaNaContagem = (id: string): boolean => abaEscondidaNoEditor(id)
