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

// Leva G (G2, 8/dez): no cruzado, a imagem de tela cheia DO MODELO (caixa de mídia do slide) não cruza: só o texto. Senão as duas imagens ficam
// semitransparentes no meio do fade e a camada Fundo aparece por baixo. A velha fica inteira por baixo até a nova terminar de entrar (o Svelte a
// tira do DOM no fim) e fora do "não empilhar" (quemSomeDeVez); a nova dissolve por cima dela. No clique rápido (a imagem anterior ainda estava
// entrando, congelada no meio pelo fade do Svelte) a nova entra sem fade. Quem chama: SlideContent.svelte (o plano) e SlideItemTransition.svelte.

const BASE_L = 1920
const BASE_A = 1080

function pxDoEstilo(estilo: string, prop: string): number | null {
    const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?[\\d.]+)px`, "i").exec(estilo)
    return m ? Number(m[1]) : null
}

/**
 * Imagem/vídeo de tela cheia: caixa de mídia que cobre >= 90 % da base 1920×1080 (as posições gravadas são sempre dessa base: a decisão é a mesma
 * em toda saída). Ficam fora: câmera, item girado, semitransparente (opacity < 1, blend, filtro com opacity) e o que pode não estar na tela
 * (condição, clique para revelar).
 */
export function ehItemDeFundo(item: any): boolean {
    if (!item || item.type !== "media" || item.clickReveal) return false
    if (item.conditions && Object.keys(item.conditions).length) return false
    if (item.blend && item.blend !== "normal") return false
    if (/opacity\(/i.test(String(item.filter || ""))) return false
    const estilo = String(item.style || "")
    if (/rotate\(/i.test(estilo)) return false
    const op = /(?:^|;)\s*opacity\s*:\s*([\d.]+)/i.exec(estilo)
    if (op && Number(op[1]) < 1) return false
    const l = pxDoEstilo(estilo, "left") ?? 0
    const t = pxDoEstilo(estilo, "top") ?? 0
    const w = pxDoEstilo(estilo, "width") ?? 0
    const h = pxDoEstilo(estilo, "height") ?? 0
    const cobreL = Math.max(0, Math.min(BASE_L, l + w) - Math.max(0, l))
    const cobreA = Math.max(0, Math.min(BASE_A, t + h) - Math.max(0, t))
    return (cobreL * cobreA) / (BASE_L * BASE_A) >= 0.9
}

/** Os índices em que o slide que SAI e o que ENTRA têm imagem de tela cheia NO MESMO índice (fora disso, o cruzado de sempre). Limpando: nenhum. */
export function trocaDeFundo(velhos: any[] | null | undefined, novos: any[] | null | undefined, limpando: boolean): number[] {
    if (limpando || !Array.isArray(velhos) || !Array.isArray(novos)) return []
    return novos.map((n, i) => (ehItemDeFundo(velhos[i]) && ehItemDeFundo(n) ? i : -1)).filter((i) => i >= 0)
}

/** A imagem nova leva o fade do slide e, por dentro, o fade de 0,5 s do Image.svelte ao carregar: o que for maior. */
export const FADE_DA_IMAGEM = 500
/** Teto (ms) da parte "atraso de entrada + fade" do segurar: um showTimer longo não segura a velha (nem empilha imagens) por segundos */
export const TETO_SEGURAR = 2500

/** Quanto a imagem velha fica inteira (ms): a espera + o atraso de entrada da nova + o fade (no mínimo o da imagem), com teto, + folga para carregar. */
export function atrasoDeSegurar(espera: number, duracao: number, atrasoEntrada: number): number {
    return (Number(espera) || 0) + Math.min(TETO_SEGURAR, (Number(atrasoEntrada) || 0) + Math.max(FADE_DA_IMAGEM, Number(duracao) || 0)) + 250
}

/** A duração da ENTRADA de um item: a transição própria dele (entre slides), senão a global. "none" = 0; sem duração gravada = 500 (o padrão do custom). */
export function duracaoDeEntrada(item: any, duracaoGlobal: number): number {
    const t = item?.actions?.transition
    if (!t) return Number(duracaoGlobal) || 0
    const e = t.between || t.in || t
    if (e.type === "none") return 0
    return Number(e.duration ?? 500) || 0
}

/** A nova entra sem fade quando a imagem anterior ainda estava entrando (até 100 ms depois do fim previsto da entrada dela). */
export function entraSemFade(agora: number, fimDaEntradaAnterior: number | null | undefined): boolean {
    return typeof fimDaEntradaAnterior === "number" && agora < fimDaEntradaAnterior + 100
}

export type SegurarFundo = { indices: number[]; atraso: number; semFade: boolean }
/** O que vai a CADA índice numa troca que segura algo: `aqui` = este índice segura (os outros só sabem que a troca segura) */
export type SegurarNoIndice = { atraso: number; semFade: boolean; aqui: boolean }

export function fundoDoIndice(plano: SegurarFundo | null | undefined, indice: number): SegurarNoIndice | null {
    if (!plano) return null
    return { atraso: plano.atraso, semFade: plano.semFade, aqui: plano.indices.includes(indice) }
}

/**
 * Teto das seguradas vivas: dada a lista (da mais antiga para a mais nova) de "está inteira" (caixa e imagem opacas), as anteriores à mais nova
 * inteira somem: ela já cobre tudo por baixo. Devolve os índices que somem.
 */
export function seguradasCobertas(inteiras: boolean[]): number[] {
    const ultima = inteiras.lastIndexOf(true)
    return ultima > 0 ? Array.from({ length: ultima }, (_, i) => i) : []
}

/**
 * O plano de uma atualização do SlideContent. `entre` = o slide mudou (sem isso, nada entra de novo e o fim guardado continua). `segurar` vai ao
 * SlideItemTransition (null = o cruzado de sempre); `fimEntrada` é guardado pelo SlideContent para a troca seguinte (null = o novo não tem imagem
 * de tela cheia). `duracao` é a do slide; o tempo de segurar usa a da ENTRADA da própria imagem nova (`duracaoGlobal` se ela não tem transição
 * própria).
 */
export function planoDoFundo(
    velhos: any[] | null | undefined,
    novos: any[] | null | undefined,
    c: { entre: boolean; limpando: boolean; duracao: number; duracaoGlobal: number; espera: number; atrasoEntrada: number; agora: number; fimAnterior: number | null }
): { segurar: SegurarFundo | null; fimEntrada: number | null } {
    if (!c.entre) return { segurar: null, fimEntrada: c.fimAnterior }
    const fundosNovos = Array.isArray(novos) ? novos.filter(ehItemDeFundo) : []
    const duracao = Math.max(0, ...fundosNovos.map((n) => duracaoDeEntrada(n, c.duracaoGlobal)))
    if (Math.max(Number(c.duracao) || 0, duracao) <= 0 || c.limpando || !fundosNovos.length) return { segurar: null, fimEntrada: null }
    const atrasoEntrada = (Number(c.atrasoEntrada) || 0) + Math.max(0, ...fundosNovos.map((n) => (Number(n?.actions?.showTimer) || 0) * 1000))
    const fimEntrada = c.agora + (Number(c.espera) || 0) + Math.min(TETO_SEGURAR, atrasoEntrada + Math.max(FADE_DA_IMAGEM, duracao))
    const indices = trocaDeFundo(velhos, novos, c.limpando)
    if (!indices.length) return { segurar: null, fimEntrada }
    return { segurar: { indices, atraso: atrasoDeSegurar(c.espera, duracao, atrasoEntrada), semFade: entraSemFade(c.agora, c.fimAnterior) }, fimEntrada }
}
