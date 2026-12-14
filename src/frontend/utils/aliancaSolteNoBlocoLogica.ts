// Leva E (E2, culto de 6/dez): soltar um item num bloco do roteiro cujo cabecalho e TRANCADO (Sirvo, "secoes travadas") ou esta NO AR
// (AliancaBlocoVivo), e num bloco VAZIO ("Ofertas" sem nada). Sem isso o soltar caia as cegas: a metade de cima do cabecalho trancado mandava o
// item para o fim do bloco ANTERIOR e o bloco no ar (sem .selectElem) mandava para o fim do culto, depois de "Fora do roteiro".
// So a conta, sem store nem componente. O alvo (AliancaSolteNoBloco.svelte) imita o contrato do `ondrop` (drop.ts): um `.selectElem` com
// `data-item.index` e um `.TriggerBlock` cujo id decide a conta (gatilhoDoBloco). Nada de SelectElem, drop.ts nem dropActions.ts muda.

export type PapelDoCabecalho = "cabecalho" | "lapide" | "rodape" | null

/** onde o item solto no bloco entra: logo abaixo do cabecalho (o primeiro do bloco) */
export const indiceDoBloco = (indiceDoCabecalho: number): number => indiceDoCabecalho + 1

/** copia de `areaChildren.project` (drop.ts, nao exportado): os tipos para os quais o `ondrop` soma 1 num gatilho "end" */
export const SOMA_NO_FIM = ["show", "media", "audio", "audio_effect", "show_drawer", "player", "action"]

/**
 * O `data-item.index` e o id do `.TriggerBlock` do alvo, conforme o que esta sendo arrastado:
 * - tipos de `areaChildren.project` (inclusive a ACAO): index = o cabecalho, gatilho "end". O `ondrop` soma 1 (o item entra logo abaixo do
 *   cabecalho, dentro do bloco) e o dropActions tira 1 de volta para a acao, que e gravada no cabecalho DESTE bloco (como soltar na metade de
 *   baixo do cabecalho fazia antes). Com "start" e cabecalho+1, num bloco vazio a acao ia parar no cabecalho do bloco SEGUINTE.
 * - os outros (overlay, scripture, effect, tela, camera...: o `ondrop` nao soma 1 para eles): index = cabecalho+1, gatilho "start".
 */
export function gatilhoDoBloco(indiceDoCabecalho: number, tipoArrastado: string | null | undefined): { indice: number; gatilho: "start" | "end" } {
    if (tipoArrastado && SOMA_NO_FIM.includes(tipoArrastado)) return { indice: indiceDoCabecalho, gatilho: "end" }
    return { indice: indiceDoBloco(indiceDoCabecalho), gatilho: "start" }
}

/**
 * Leva J (decisão 5): o cabeçalho COMUM recebe o item no FIM do bloco. `fim` = a posição de entrada (onde o bloco acaba: o índice da próxima
 * seção, ou o tamanho da lista). Mesma regra de soma do `ondrop`: tipos de `areaChildren.project` vão com fim-1 e "end" (o ondrop soma 1);
 * os outros com fim e "start". Num bloco vazio fim-1 é o próprio cabeçalho, que é o mesmo do gatilhoDoBloco.
 */
export function gatilhoDoFim(fim: number, tipoArrastado: string | null | undefined): { indice: number; gatilho: "start" | "end" } {
    if (tipoArrastado && SOMA_NO_FIM.includes(tipoArrastado)) return { indice: fim - 1, gatilho: "end" }
    return { indice: fim, gatilho: "start" }
}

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
