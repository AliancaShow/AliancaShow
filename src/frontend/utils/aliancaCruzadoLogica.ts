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

// Leva K (15/dez, fade da Bíblia): o cruzado SOMA o velho e o novo de cada caixa. Cada caixa do slide (um índice) vive numa "vaga" isolada
// (SlideContent: `.cruzado`, isolation) e as camadas que entram são compostas com `mix-blend-mode: plus-lighter`: com o velho a 1−s e o novo
// a s, o que é IGUAL nos dois (painel, nome da versão, a parte igual da referência, a imagem do modelo) fica constante; o que muda dissolve.
// Antes (source-over) o igual caía até ~25 % no meio do fade e a camada de baixo aparecia. Quem chama: SlideItemTransition.svelte.

/** Só dá para somar quando a troca é só de opacidade (fade, none ou sem duração): slide/escala/giro mexem na posição e a soma passaria de 1 */
export function trocaSoDeOpacidade(t: any): boolean {
    if (!t) return true
    const tipo = t.type || "fade"
    return tipo === "fade" || tipo === "none" || !(Number(t.duration ?? 500) > 0)
}

/** A entrada que está em curso numa vaga: quando o fade começa e termina (ms, relógio do performance.now) e o jeito dele */
export type EntradaNaVaga = { inicioFade: number; fim: number; duracao: number; easing: string; tipo: string; fundo: boolean }

export function entradaNaVaga(t: any, agora: number, fundo = false): EntradaNaVaga {
    const duracao = Number(t?.duration ?? 500) || 0
    const inicioFade = agora + (Number(t?.delay) || 0)
    return { inicioFade, fim: inicioFade + duracao, duracao, easing: t?.easing || "sine", tipo: t?.type || "fade", fundo }
}

/**
 * Setas rápidas: o novo que chega enquanto o anterior ainda ENTRAVA (na espera do autosize ou no meio do fade) herda o horário dele: o atraso
 * vira `inicioFade − agora` (negativo = começa no meio do fade, na mesma opacidade em que o anterior estava) e o anterior some quando o novo
 * entra. O velho que estava inteiro continua saindo no ritmo dele, que já casava com o do anterior: a soma das opacidades fica 1 e a tela nunca
 * fica só com o fundo. Devolve o atraso, ou null quando não herda (o anterior já entrou, outro tipo/duração/jeito, ou a imagem segurada do G2).
 */
export function atrasoHerdado(t: any, anterior: EntradaNaVaga | null | undefined, agora: number, fundo = false): number | null {
    if (!t || !anterior || fundo || anterior.fundo) return null
    if (agora >= anterior.fim) return null
    if ((t.type || "fade") !== anterior.tipo || (Number(t.duration ?? 500) || 0) !== anterior.duracao || (t.easing || "sine") !== anterior.easing) return null
    if (!trocaSoDeOpacidade(t)) return null
    return anterior.inicioFade - agora
}

/** Folga (ms) do alinhamento: diferença maior entre o começo dos dois fades é de propósito (fadeInOffset gravado, showTimer) e fica */
export const FOLGA_DO_ALINHAMENTO = 150

/**
 * O novo e o velho de uma vaga só somam 1 se os dois fades começam no MESMO instante. O novo nasce depois do velho começar a sair (os
 * setTimeout do SlideContent e a montagem das caixas, dezenas de ms numa troca pesada), então começa atrasado. Devolve quanto ADIANTAR (ms,
 * >= 0) cada um: só se adianta a que começaria depois (o Svelte tira a animação no fim que ele calculou; adiantar nunca passa desse fim).
 */
export function ajusteDoFade(inicioNovo: number, inicioVelho: number, folga = FOLGA_DO_ALINHAMENTO): { novo: number; velho: number } {
    const d = inicioNovo - inicioVelho
    if (!Number.isFinite(d) || Math.abs(d) > folga || d === 0) return { novo: 0, velho: 0 }
    return d > 0 ? { novo: d, velho: 0 } : { novo: 0, velho: -d }
}

// ---------------------------------------------------------------- leva K, revisão (B1, M2, D2): QUANDO somar
/** Item com mix-blend-mode próprio (campo `blend` ou escrito no estilo): mistura com o que está por baixo do slide, então não vai para caixa
 * isolada nem soma (D2: o estilo também conta, não só o campo) */
export function temMistura(item: any): boolean {
    if (!item) return false
    if (item.blend && item.blend !== "normal") return true
    return /mix-blend-mode\s*:\s*(?!normal\b)[a-z-]+/i.test(String(item.style || ""))
}

/** A saída que está em curso numa vaga, do jeito que a soma precisa conferir */
export type SaidaNaVaga = { tipo: string; duracao: number; easing: string; atraso: number; ocultar: number }

export function descreverSaida(t: any, ocultarSeg: number | null | undefined = 0): SaidaNaVaga | null {
    if (!t) return null
    return { tipo: t.type || "fade", duracao: Number(t.duration ?? 500) || 0, easing: t.easing || "sine", atraso: Number(t.delay) || 0, ocultar: Number(ocultarSeg) || 0 }
}

/** Diferença máxima (ms) entre o atraso da entrada e o da saída para ainda somar (a do autosize é 490 contra 500) */
export const FOLGA_DO_ATRASO = 60

/**
 * A regra (documentada, sem recuo calado): o novo só SOMA com o velho (plus-lighter) quando os dois fades são do mesmo jeito: só opacidade,
 * mesma duração, mesmo easing, o mesmo atraso (±FOLGA_DO_ATRASO; na herança o atraso é o do anterior) e sem hideTimer no velho. Fora disso a
 * vaga volta ao normal de antes (source-over): a soma passaria de 1 (o painel escurece, o branco estoura, cores viram outras).
 * Com herança, só soma se a anterior somava (o atraso não é conferido de novo). Devolve null (soma) ou o motivo; `avisar` = é um recuo de verdade (vai para o registro uma vez), não só "não há o que somar".
 */
export function porQueNaoSoma(entrada: any, saida: SaidaNaVaga | null | undefined, o: { herdou?: boolean; anteriorSomava?: boolean; fundo?: boolean; mistura?: boolean; naCaixa?: boolean } = {}): { motivo: string; avisar: boolean } | null {
    if (o.fundo) return { motivo: "imagem segurada do G2 (fica por baixo, normal)", avisar: false }
    if (!saida) return { motivo: "nada saindo na vaga", avisar: false }
    // 2ª revisão D1: quem herda o relógio herda também a decisão (a anterior no normal = o motivo dela já foi avisado)
    if (o.herdou && !o.anteriorSomava) return { motivo: "a anterior (de quem herdou o relógio) não somava", avisar: false }
    if (!entrada) return { motivo: "sem transição de entrada", avisar: false }
    if (o.mistura) return { motivo: "item com mix-blend-mode próprio", avisar: true }
    if (!o.naCaixa) return { motivo: "camada fora da caixa isolada da vaga", avisar: true }
    const d = Number(entrada.duration ?? 500) || 0
    if (d <= 1 || saida.duracao <= 1) return { motivo: "troca sem fade", avisar: false }
    if (!trocaSoDeOpacidade(entrada) || !trocaSoDeOpacidade({ type: saida.tipo, duration: saida.duracao })) return { motivo: "transição que não é só opacidade", avisar: true }
    if (d !== saida.duracao) return { motivo: `durações diferentes (entra ${d} ms, sai ${saida.duracao} ms)`, avisar: true }
    if ((entrada.easing || "sine") !== saida.easing) return { motivo: `easings diferentes (${entrada.easing || "sine"} / ${saida.easing})`, avisar: true }
    if (saida.ocultar > 0) return { motivo: "hideTimer no item que sai", avisar: true }
    if (!o.herdou && Math.abs((Number(entrada.delay) || 0) - saida.atraso) > FOLGA_DO_ATRASO) return { motivo: `atrasos diferentes (entra ${Number(entrada.delay) || 0} ms, sai ${saida.atraso} ms)`, avisar: true }
    return null
}

// ---------------------------------------------------------------- leva K, 2ª revisão: SÓ NA BÍBLIA (e a chave para desligar)
/** A chave: false = a soma, a vaga e o relógio do Svelte saem de todo slide (tudo volta ao caminho da leva 40; o G2 da Bíblia da gaveta fica) */
export const SOMA_CRUZADA_LIGADA = true
/**
 * A soma (vaga, caixa isolada, plus-lighter, relógio do Svelte) só vale para slides de Bíblia: o slide "temp" da gaveta ou um show cuja
 * referência é "scripture" (o mesmo teste do getStyleTemplate, output.ts). Músicas, mídia e o resto seguem o caminho de antes, byte a byte.
 */
export function somaCruzadaNoSlide(outSlide: { id?: string } | null | undefined, show: { reference?: { type?: string } } | null | undefined): boolean {
    if (!SOMA_CRUZADA_LIGADA || !outSlide) return false
    return outSlide.id === "temp" || show?.reference?.type === "scripture"
}
