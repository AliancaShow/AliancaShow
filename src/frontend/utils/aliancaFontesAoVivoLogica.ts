// Leva I1: o texto e a decisao do aviso da "fonte ao vivo" (camera NDI ou janela de programa no slide) na linha de avisos da cabine.
// Pura. So aliancaFontesAoVivo.ts importa este arquivo (nunca o NDIStream: nao entra no fecho da saida). Testes: aliancaFontesAoVivoLogica.test.ts.
// O processo principal manda so a MUDANCA de estado (canal NDI, ALIANCA_FONTE_ESTADO). `onde` = ids das SAIDAS que mostram a fonte:
// so a janela principal mostrando (miniatura, editor) nao acende aviso; o alarme e do telao.

export type EstadoFonte = "procurando" | "ok" | "nao_encontrada" | "sem_imagem" | "devagar" | "fechada" | "reabriu" | "minimizada" | "ambigua" | "propria" | "sem_ndi" | "negada" | "formato" | "solta"

export type Candidato = { fonteId: string; icone: string }
export type MsgEstadoFonte = { chave: string; estado: EstadoFonte; onde: string[]; devagarEm?: string[]; motivo?: string; candidato?: Candidato }

/** `pergunta` (G1): a janela reabriu; o aviso leva o botao que manda ESTA janela (o candidato) ao telao */
export type AcaoDoAviso = { tipo: "avisar"; texto: string; chave: string; pergunta?: { titulo: string; candidato: Candidato } } | { tipo: "voltou"; texto: string; chave: string } | { tipo: "resolver"; chave: string }

const BONS: EstadoFonte[] = ["ok", "procurando", "solta"]

export function chaveDoAviso(chave: string): string {
    return "fonte:" + chave
}

/** "PC (fonte)" vira "fonte em PC"; nome sem parenteses fica como esta */
export function nomeAmigavel(nomeNdi: string): string {
    const m = /^(.*?) \((.*)\)$/.exec(String(nomeNdi || ""))
    return m ? `${m[2]} em ${m[1]}` : String(nomeNdi || "")
}

function juntar(nomes: string[]): string {
    if (nomes.length <= 1) return nomes[0] || ""
    return nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1]
}

/** o texto do estado ruim. `nomes` = nomes das saidas (onde), ja traduzidos de id para nome */
export function textoDoEstado(chave: string, estado: EstadoFonte, nomes: { onde: string[]; devagar: string[] }, motivo = ""): string {
    const i = chave.indexOf(":")
    const tipo = i < 0 ? "" : chave.slice(0, i)
    const valor = i < 0 ? chave : chave.slice(i + 1)
    const onde = nomes.onde.length ? ` (${nomes.onde.join(", ")})` : ""

    if (estado === "sem_ndi") return "O NDI não está instalado neste computador."

    if (tipo === "janela") {
        const j = `«${valor}»`
        if (estado === "reabriu") return `Janela '${valor}' reabriu — mostrar no telão?`
        if (estado === "fechada") return `A janela ${j} foi fechada. Abra o programa de novo.`
        if (estado === "minimizada") return `A janela ${j} está minimizada.`
        if (estado === "ambigua") return `Há duas janelas ${j} abertas. Feche uma ou escolha de novo.`
        if (estado === "propria") return `A janela ${j} é do próprio AliançaShow. Escolha outra janela.`
        if (estado === "negada") return `A janela ${j} não pôde ser mostrada${motivo ? ": " + motivo : ""}.`
        return `Não achei a janela ${j}. Escolha de novo no item.`
    }

    if (estado === "propria") return "Esta é uma saída do próprio AliançaShow. Escolha outra câmera."
    const camera = tipo === "end" ? `Câmera da rede ${valor}` : `Câmera ${nomeAmigavel(valor)}`
    const aCamera = tipo === "end" ? `a câmera da rede ${valor}` : `a câmera ${nomeAmigavel(valor)}`
    if (estado === "nao_encontrada") {
        if (tipo === "end") return `${camera} não aparece. Se o computador do OBS mudou de endereço, arraste a câmera de novo.`
        return `${camera} não aparece na rede. Confira se o OBS está aberto e o NDI ligado.`
    }
    if (estado === "sem_imagem") return `${camera} está sem imagem há 5 s${onde}.`
    if (estado === "devagar") {
        const quem = nomes.devagar.length ? nomes.devagar : nomes.onde
        const sujeito = quem.length > 1 ? `As saídas ${juntar(quem)} estão` : `O ${quem[0] || "telão"} está`
        return `${sujeito} recebendo ${aCamera} devagar.`
    }
    if (estado === "formato") return `${camera} manda a imagem num formato que o AliançaShow não lê.`
    return `${camera}: estado desconhecido (${estado}).`
}

export function textoDeVolta(chave: string): string {
    const i = chave.indexOf(":")
    const tipo = i < 0 ? "" : chave.slice(0, i)
    const valor = i < 0 ? chave : chave.slice(i + 1)
    if (tipo === "janela") return `A janela «${valor}» voltou.`
    if (tipo === "end") return `Câmera da rede ${valor} voltou.`
    return `Câmera ${nomeAmigavel(valor)} voltou.`
}

/**
 * o que fazer na linha de avisos. Estado ruim numa saida: erro fixo. Voltou ao normal depois de ruim: "voltou" (vai ao historico).
 * Sem saida mostrando (so a principal) ou fonte solta: tira o aviso, sem "voltou".
 */
export function acaoDoEstado(anterior: EstadoFonte | undefined, msg: MsgEstadoFonte, nomeDaSaida: (id: string) => string): AcaoDoAviso {
    const chave = chaveDoAviso(msg.chave)
    const onde = (msg.onde || []).map(nomeDaSaida)
    const ruimAntes = anterior !== undefined && !BONS.includes(anterior)
    if (msg.estado === "solta" || !onde.length) return { tipo: "resolver", chave }
    if (BONS.includes(msg.estado)) return ruimAntes && msg.estado === "ok" ? { tipo: "voltou", texto: textoDeVolta(msg.chave), chave } : { tipo: "resolver", chave }
    const texto = textoDoEstado(msg.chave, msg.estado, { onde, devagar: (msg.devagarEm || []).map(nomeDaSaida) }, msg.motivo || "")
    if (msg.estado === "reabriu" && msg.candidato?.fonteId && msg.chave.startsWith("janela:")) return { tipo: "avisar", texto, chave, pergunta: { titulo: msg.chave.slice("janela:".length), candidato: msg.candidato } }
    return { tipo: "avisar", texto, chave }
}

/**
 * G1: o operador clicou "mostrar no telao". Os itens de janela com esse titulo (e o mesmo icone do candidato) passam a apontar a janela
 * reaberta. Muda `shows` no lugar; devolve os ids dos shows mudados. A regra 1 (mesmo hwnd e icone) liga a janela quando o item remonta.
 */
export function trocarJanelaNosShows(shows: Record<string, any>, titulo: string, candidato: Candidato): string[] {
    const mudados: string[] = []
    for (const [id, d] of itensDeJanela(shows, titulo, candidato)) {
        if (d.fonteId === candidato.fonteId) continue
        d.fonteId = candidato.fonteId
        if (!mudados.includes(id)) mudados.push(id)
    }
    return mudados
}

/** algum item ja aponta o candidato (2o clique, ou o mesmo hwnd com outro titulo: MEDIO-1)? Entao o clique nao e defeito (BAIXO-2) */
export function jaApontaOCandidato(shows: Record<string, any>, titulo: string, candidato: Candidato): boolean {
    return itensDeJanela(shows, titulo, candidato).some(([, d]) => d.fonteId === candidato.fonteId)
}

function itensDeJanela(shows: Record<string, any>, titulo: string, candidato: Candidato): [string, any][] {
    const r: [string, any][] = []
    for (const [id, show] of Object.entries(shows || {})) {
        for (const slide of Object.values<any>(show?.slides || {})) {
            for (const item of slide?.items || []) {
                const d = item?.type === "camera" ? item.device : null
                if (d?.tipo === "janela" && d.name === titulo && (d.icone || "") === candidato.icone) r.push([id, d])
            }
        }
    }
    return r
}
