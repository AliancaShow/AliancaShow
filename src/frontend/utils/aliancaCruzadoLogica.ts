// Leva E (E3, culto de 6/dez): troca de slide CRUZADA. O texto novo começa a entrar no mesmo instante em que o velho começa a sair, com a
// mesma duração. Só a CONTA: quem chama é SlideContent.svelte (a espera antes de mostrar o novo) e SlideItemTransition.svelte (os atrasos de
// entrada/saída do caminho com autosize). O efeito no DOM (o velho que some de vez) está em aliancaCruzado.ts.

/**
 * Quanto esperar (ms) entre o velho começar a sair e o novo começar a entrar. O padrão passou de 50% para 0 (cruzado). Um `fadeInOffset`
 * gravado (escolhido no popup da transição) é respeitado, inclusive 50.
 */
export function esperaParaMostrar(duracao: number | null | undefined, fadeInOffset: number | null | undefined): number {
    const d = Number(duracao) || 0
    if (d <= 0) return 0
    const pct = typeof fadeInOffset === "number" && Number.isFinite(fadeInOffset) ? Math.min(100, Math.max(0, fadeInOffset)) : 0
    return d * (pct / 100)
}

/**
 * O atraso efetivo quando o pré-cálculo do autosize já está pronto: tira a parte que veio só do autosize (500 ms na saída, 490 na entrada).
 * Sem pré-cálculo pronto (caminho legado) fica como está: os dois atrasados juntos, que já é cruzado e evita o texto no tamanho errado.
 */
export function atrasoSemAutoSize(atraso: number | null | undefined, parteDoAutoSize: number | null | undefined, preCalculoPronto: boolean): number {
    const a = Number(atraso) || 0
    const p = Number(parteDoAutoSize) || 0
    if (!preCalculoPronto || !p) return a
    return Math.max(0, a - p)
}

/** O valor que o popup da transição mostra quando nada foi gravado */
export const FADE_IN_OFFSET_PADRAO = 0

/**
 * Cliques rápidos: com o cruzado, setas em sequência empilhariam 2 ou 3 textos semitransparentes. Quando um texto começa a sair, os que já
 * estavam saindo há mais de `janela` ms (de uma troca anterior) somem de vez. Os que começaram a sair juntos (as várias caixas do mesmo slide)
 * ficam. Devolve os índices de `saindo` (os inícios de saída, em ms) que devem sumir.
 */
export function quemSomeDeVez(saindo: number[], agora: number, janela = 50): number[] {
    const r: number[] = []
    saindo.forEach((inicio, i) => {
        if (agora - inicio > janela) r.push(i)
    })
    return r
}
