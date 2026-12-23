// Leva 44: a tela que a coluna da direita mostra. Olhar outra tela e so olhar: nada aqui escreve em `outputs`. Nao e gravado: o app abre na principal.
import { writable } from "svelte/store"
import { chaveDaQueda } from "./aliancaQuedaLogica"

/** id escolhido; vazio = a principal */
export const telaVista = writable<string>("")

/** a escolhida, se ainda existe entre as habilitadas; senao a principal */
export function telaQueSeVe(escolhida: string, ids: string[], principal: string): string {
    return escolhida && ids.includes(escolhida) ? escolhida : principal
}

/** telas com aviso FIXO de erro na linha do pe: janela caida ou monitor desconectado (aliancaQuedaAvisos, aliancaMonitorVigia) */
export function telasComProblema(avisos: { chave: string; nivel: string }[], ids: string[]): Set<string> {
    return new Set(ids.filter((id) => avisos.some((a) => a.nivel === "erro" && (a.chave === chaveDaQueda(id) || a.chave === "monitor-saida:" + id))))
}
