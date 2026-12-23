// O telao esta ligado? Vem de `outputState` (por SAIDA), nao de `outputDisplay`, que o FreeShow so escreve quando TODAS as saidas visiveis
// concordam e por isso congela em estado misto. Pura. A faixa AO VIVO do roteiro saiu na leva 43 (André, 22/dez): a pilula do telao ja diz.
export type EstadoDaSaida = { id: string; active: boolean | "invisible" }

/** saida de tela de verdade (nao chave, nao palco) habilitada */
function ehTela(o: any): boolean {
    return !!o && o.enabled === true && !o.isKeyOutput && !o.stageOutput
}

/** a saida esta ligada agora (estado por saida; `invisible` = so NDI, nao e tela) */
function ligada(id: string, estados: EstadoDaSaida[] | null | undefined): boolean {
    return (estados || []).find((s) => s.id === id)?.active === true
}

/** existe saida de tela ligada, saida por saida */
export function telaoLigadoEm(outputs: Record<string, any> | null | undefined, estados: EstadoDaSaida[] | null | undefined): boolean {
    return Object.entries(outputs || {}).some(([id, o]) => ehTela(o) && ligada(id, estados))
}
