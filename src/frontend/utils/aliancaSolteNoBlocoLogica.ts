// Leva E (E2, culto de 6/dez): soltar um item num bloco do roteiro cujo cabecalho e TRANCADO (Sirvo, "secoes travadas") ou esta NO AR
// (AliancaBlocoVivo), e num bloco VAZIO ("Ofertas" sem nada). Sem isso o soltar caia as cegas: a metade de cima do cabecalho trancado mandava o
// item para o fim do bloco ANTERIOR e o bloco no ar (sem .selectElem) mandava para o fim do culto, depois de "Fora do roteiro".
// So a conta, sem store nem componente. O alvo (AliancaSolteNoBloco.svelte) imita o contrato do `ondrop` (drop.ts): um `.selectElem` com
// `data-item.index` = onde o item entra e um `.TriggerBlock#start` (o "start" nunca soma 1, e uma acao arrastada para ali e recusada pelo
// dropActions, que so grava acao num cabecalho). Nada de SelectElem, drop.ts nem dropActions.ts muda.

export type PapelDoCabecalho = "cabecalho" | "lapide" | "rodape" | null

/** onde o item solto no bloco entra: logo abaixo do cabecalho (o primeiro do bloco) */
export const indiceDoBloco = (indiceDoCabecalho: number): number => indiceDoCabecalho + 1

/**
 * O que o bloco ganha:
 * - `cobrir`: durante o arrasto o cabecalho inteiro vira um alvo so (para dentro do bloco). Vale para o cabecalho trancado (nao selecionavel:
 *   o SelectElem dele nao realca e a metade de cima ia para o bloco anterior) e para o bloco no ar (que nao tem SelectElem nenhum).
 * - `faixa`: a faixa "Solte aqui" debaixo do cabecalho de bloco vazio. Lapide (o bloco foi apagado no Sirvo) e rodape ("Fora do roteiro")
 *   nao ganham faixa: ninguem deve ser convidado a por coisa ali.
 */
export function alvoDoBloco(e: { papel: PapelDoCabecalho; trancado: boolean; noAr: boolean; vazio: boolean }): { cobrir: boolean; faixa: boolean } {
    return { cobrir: e.trancado || e.noAr, faixa: e.vazio && e.papel !== "lapide" && e.papel !== "rodape" }
}
