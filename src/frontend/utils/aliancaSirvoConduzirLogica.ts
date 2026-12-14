// ----- AliançaShow · conduzir o BLOCO do Sirvo: a regra pura (revisão 27/nov, 03#10 e 03#11) -----
//
// Antes, "encerrar bloco", "desfazer" (30 s) e o tempo restante viviam duplicados (e já divergentes) em AliancaBlocoVivo.svelte e
// SirvoConduzir.svelte. A regra mora aqui, sem store nem rede; o módulo de ação (aliancaSirvoConduzir.ts) faz os pedidos e os
// componentes só desenham.
// - O bloco a encerrar é CAPTURADO antes do pedido: ler o reativo depois do await pode agir no bloco que entrou no ar nesse meio tempo.
// - O Desfazer só some quando o Sirvo respondeu ok. Em rede/"ocupado"/recusa, fica (até os 30 s) e o erro aparece.
// - O rótulo do encerrar que mudou nasce inerte 3 s (carência): senão "Encerrar Louvor" vira "Encerrar Palavra" no mesmo pixel.
// Este arquivo NÃO entra no fecho da janela de saída: só a janela principal o importa.

export const DESFAZER_MS = 30_000
export const INERTE_MS = 3000
export const DURACAO_MAX_MIN = 600

/** o mínimo de um bloco do roteiro que a regra lê */
export type BlocoConduzir = { id: string; titulo: string; fim_previsto?: string | null; concluido_em?: string | null; duracao_min?: number }
/** o mínimo do roteiro que a regra lê */
export type RoteiroConduzir = { event_id: string; blocos: BlocoConduzir[]; bloco_no_ar?: string | null; iniciado_em?: string | null; encerrado_em?: string | null }
/** o último bloco que ESTE Show encerrou (o Desfazer vive 30 s) */
export type Encerrado = { blocoId: string; titulo: string; ate: number }
export type Resposta = { ok: true; dados: any } | { ok: false; mensagem: string; codigo?: string }

/** "m:ss" que falta; "+m:ss" quando estourou; "" sem horário válido */
export function restanteDoBloco(fimIso: string | null | undefined, agoraSirvoMs: number): string {
    if (!fimIso) return ""
    const fim = new Date(fimIso).getTime()
    if (isNaN(fim)) return ""
    const s = Math.trunc((fim - agoraSirvoMs) / 1000)
    const a = Math.abs(s)
    const txt = `${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`
    return s < 0 ? `+${txt}` : txt
}

export const estourou = (restante: string) => restante.startsWith("+")

/** o Desfazer que vale agora: dentro dos 30 s e com o bloco ainda encerrado no roteiro */
export function desfazerVisivel(ultimo: Encerrado | null, agoraMs: number, r: RoteiroConduzir | null): Encerrado | null {
    if (!ultimo || ultimo.ate <= agoraMs || !r) return null
    return r.blocos.some((b) => b.id === ultimo.blocoId && !!b.concluido_em) ? ultimo : null
}

export const segundosDoDesfazer = (d: Encerrado, agoraMs: number) => Math.max(0, Math.ceil((d.ate - agoraMs) / 1000))

/** carência do rótulo: o bloco no ar mudou -> inerte por 3 s */
export function carencia(estado: { visto: string | null; inerteAte: number }, idAtual: string | null, agoraMs: number): { visto: string | null; inerteAte: number } {
    if (idAtual === estado.visto) return estado
    return { visto: idAtual, inerteAte: agoraMs + INERTE_MS }
}

/** os argumentos de "encerrar o bloco no ar", ou o motivo de não pedir. O bloco vem CAPTURADO por quem chamou. */
export function planoEncerrar(r: RoteiroConduzir | null, bloco: BlocoConduzir | null, motivo: string): { pedir: true; args: { p_event: string; p_ao_vivo_esperado: string } } | { pedir: false; motivo: string } {
    if (motivo) return { pedir: false, motivo }
    if (!r || !bloco) return { pedir: false, motivo: "Nenhum bloco no ar no Sirvo." }
    if (r.bloco_no_ar && r.bloco_no_ar !== bloco.id) return { pedir: false, motivo: "O bloco no ar mudou. Confira e tente de novo." }
    return { pedir: true, args: { p_event: r.event_id, p_ao_vivo_esperado: bloco.id } }
}

/** o que fazer com a resposta de "encerrar": o aviso (se houver) e o Desfazer a guardar (só no ok de verdade) */
export function resultadoEncerrar(bloco: BlocoConduzir, res: Resposta, agoraMs: number): { aviso: string; encerrado: Encerrado | null } {
    if (!res.ok) return { aviso: res.mensagem || "O Sirvo não aceitou.", encerrado: null }
    if (res.dados?.ja_estava) return { aviso: `${bloco.titulo} já estava encerrado.`, encerrado: null }
    return { aviso: "", encerrado: { blocoId: bloco.id, titulo: bloco.titulo, ate: agoraMs + DESFAZER_MS } }
}

/** os argumentos de "desfazer o último encerrado". "limpar" = o bloco já não está encerrado no roteiro: não há o que desfazer. */
export function planoDesfazer(d: Encerrado | null, r: RoteiroConduzir | null, motivo: string): { acao: "nada"; motivo: string } | { acao: "limpar" } | { acao: "pedir"; args: { p_bloco: string; p_done_at: string } } {
    if (!d || !r) return { acao: "nada", motivo: "" }
    if (motivo) return { acao: "nada", motivo }
    const feito = r.blocos.find((b) => b.id === d.blocoId)?.concluido_em
    if (!feito) return { acao: "limpar" }
    return { acao: "pedir", args: { p_bloco: d.blocoId, p_done_at: feito } }
}

/**
 * o que fazer com a resposta de "desfazer". Só zera o Desfazer no ok, e só se ele ainda for o MESMO que foi desfeito (outro encerrar
 * pode ter chegado enquanto o pedido ia). Na falha o Desfazer fica e o erro aparece.
 */
export function resultadoDesfazer(d: Encerrado, res: Resposta, atual: Encerrado | null): { aviso: string; zerar: boolean } {
    if (!res.ok) return { aviso: `Não deu para desfazer ${d.titulo}: ${res.mensagem || "o Sirvo não aceitou."}`, zerar: false }
    return { aviso: "", zerar: !!atual && atual.blocoId === d.blocoId && atual.ate === d.ate }
}

/** a duração nova do bloco (0 a 600 min), ou null se não muda */
export function novaDuracao(base: number, delta: number): number | null {
    const novo = Math.max(0, Math.min(DURACAO_MAX_MIN, base + delta))
    return novo === base ? null : novo
}

/** iniciar/encerrar o CULTO apaga o Desfazer de bloco (no ok); reabrir não */
export const cultoZeraDesfazer = (funcao: "show_iniciar" | "show_encerrar" | "show_reabrir") => funcao !== "show_reabrir"

/**
 * Quem desenha os controles do bloco no ar quando os dois podem aparecer (03#10): a linha do bloco ao vivo no roteiro
 * (AliancaBlocoVivo) ganha; a linha de conduzir da faixa (SirvoConduzir) só oferece "Encerrar <bloco>" quando nenhuma linha viva
 * mostra aquele bloco, e só mostra o Desfazer quando não há linha viva na tela.
 */
export function donoDosControles(vivosNaTela: readonly string[], blocoNoAr: string | null): { faixaEncerra: boolean; faixaDesfaz: boolean } {
    return { faixaEncerra: !!blocoNoAr && !vivosNaTela.includes(blocoNoAr), faixaDesfaz: vivosNaTela.length === 0 }
}

// ----- leva J (roteiro, André 14/dez): mover um bloco do Sirvo pelo botão direito, pelo arrasto ou pelo painel Conduzir -----
// Uma regra só para os três. O Show pede, o Sirvo decide; nada muda no projeto antes da ordem nova chegar.

/** a pendência da montagem do projeto aberto (a mesma regra de aliancaSirvoMontar: só a ordem ALHEIA conta, o material não) */
export type PendenciaConduzir = { eventId: string | null; pendente: "roteiro_vazio" | "muitos_sumiram" | "no_ar" | null; materialPendente: boolean }

export type ContextoMover = {
    r: RoteiroConduzir | null
    /** a ordem dos cabeçalhos do Sirvo como está NO PROJETO (sem lápides) */
    visivel: string[]
    pendencia: PendenciaConduzir | null
    /** o culto do Sirvo ao qual o projeto aberto está ligado */
    eventoDoProjeto: string | null
    /** porQueNaoConduz() */
    motivo: string
    /** um pedido de mover deste Show ainda esperando a ordem nova chegar */
    pedindo?: boolean
}

export type PlanoMover = { args: { p_bloco: string; p_depois_de: string | null }; ordem: string[]; titulo: string } | { recusa: string } | { nada: true }

export const ESPERANDO_ORDEM = "Esperando a ordem nova do Sirvo chegar…"

/** o texto da recusa por pendência, pelo motivo (o mesmo assunto da faixa) */
export function textoDaPendenciaMover(motivo: PendenciaConduzir["pendente"]): string {
    if (motivo === "roteiro_vazio") return "O roteiro do Sirvo veio vazio. Confira a faixa acima antes de mexer na ordem."
    if (motivo === "muitos_sumiram") return "Muitos blocos sumiram no Sirvo. Confira a faixa acima antes de mexer na ordem."
    return "Aplique a ordem do Sirvo primeiro (faixa acima)."
}

const noArDe = (r: RoteiroConduzir, id: string) => r.bloco_no_ar === id && !!r.iniciado_em && !r.encerrado_em
/** bloco que trava o que vem antes dele: o que já passou e o que está no ar */
const fixo = (r: RoteiroConduzir, b: BlocoConduzir) => !!b.concluido_em || noArDe(r, b.id)

/** a conferência comum (antes de olhar a posição nova): a recusa, ou o índice do bloco no roteiro */
function conferirMover(c: ContextoMover, blocoId: string): { recusa: string } | { i: number; r: RoteiroConduzir } {
    if (c.motivo) return { recusa: c.motivo }
    const r = c.r
    if (!r || !c.eventoDoProjeto || r.event_id !== c.eventoDoProjeto) return { recusa: "Este culto não é o que o Show está seguindo no Sirvo." }
    const i = r.blocos.findIndex((b) => b.id === blocoId)
    if (i < 0) return { recusa: "Este bloco não está mais no roteiro do Sirvo." }
    const p = c.pendencia
    if (p && p.eventId === r.event_id && p.pendente && !p.materialPendente) return { recusa: textoDaPendenciaMover(p.pendente) }
    if (c.pedindo || c.visivel.join("\n") !== r.blocos.map((b) => b.id).join("\n")) return { recusa: ESPERANDO_ORDEM }
    const b = r.blocos[i]
    if (noArDe(r, b.id)) return { recusa: "O bloco no ar não sai do lugar." }
    if (b.concluido_em) return { recusa: "Bloco que já passou não muda de lugar." }
    return { i, r }
}

/** a ordem nova vale? nada que já passou (nem o bloco no ar) pode ficar DEPOIS do bloco movido */
function planoDaOrdem(r: RoteiroConduzir, blocoId: string, ordem: string[]): PlanoMover {
    const atual = r.blocos.map((b) => b.id)
    if (ordem.join("\n") === atual.join("\n")) return { nada: true }
    const k = ordem.indexOf(blocoId)
    const porId = new Map(r.blocos.map((b) => [b.id, b]))
    if (ordem.slice(k + 1).some((id) => fixo(r, porId.get(id)!))) return { recusa: "Nada vai para antes do que já passou nem do bloco no ar." }
    return { args: { p_bloco: blocoId, p_depois_de: k > 0 ? ordem[k - 1] : null }, ordem, titulo: porId.get(blocoId)!.titulo }
}

/** "Subir no roteiro" / "Descer no roteiro" (botão direito e painel Conduzir) */
export function planoMoverBloco(c: ContextoMover, blocoId: string, sentido: "subir" | "descer"): PlanoMover {
    const ok = conferirMover(c, blocoId)
    if ("recusa" in ok) return ok
    const { i, r } = ok
    const ids = r.blocos.map((b) => b.id)
    if (sentido === "subir" && i === 0) return { recusa: "Já é o primeiro bloco." }
    if (sentido === "descer" && i === ids.length - 1) return { recusa: "Já é o último bloco." }
    const j = sentido === "subir" ? i - 1 : i + 1
    const ordem = [...ids]
    ;[ordem[i], ordem[j]] = [ordem[j], ordem[i]]
    return planoDaOrdem(r, blocoId, ordem)
}

/** arrastar o cabeçalho do Sirvo e soltar antes/depois de outro cabeçalho do Sirvo */
export function planoArrastarBloco(c: ContextoMover, blocoId: string, alvoId: string, lado: "antes" | "depois"): PlanoMover {
    if (blocoId === alvoId) return { nada: true }
    const ok = conferirMover(c, blocoId)
    if ("recusa" in ok) return ok
    const { r } = ok
    const ordem = r.blocos.map((b) => b.id).filter((id) => id !== blocoId)
    const a = ordem.indexOf(alvoId)
    if (a < 0) return { recusa: "Solte em cima de outro bloco do Sirvo." }
    ordem.splice(lado === "antes" ? a : a + 1, 0, blocoId)
    return planoDaOrdem(r, blocoId, ordem)
}

/** o aviso do ok: `"Louvor" desceu no roteiro` */
export function textoDoMovido(titulo: string, antes: string[], depois: string[], blocoId: string): string {
    return `“${titulo}” ${depois.indexOf(blocoId) < antes.indexOf(blocoId) ? "subiu" : "desceu"} no roteiro`
}
