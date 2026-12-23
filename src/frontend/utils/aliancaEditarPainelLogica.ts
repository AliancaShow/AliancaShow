// Leva 44, Editar: quais abas a coluna da direita tem e para qual ela vai sozinha. Pura.
export type AbaDoEditar = "ficha" | "slide" | "texto" | "previa"
export type SituacaoDoPainel = { tipo: "show" | "template" | "overlay"; vista: "visual" | "letra" | "acordes"; caixas: number; tipoDaCaixa: string; modeloDeTexto?: boolean }

const NOME_DA_CAIXA: { [t: string]: string } = { media: "Mídia", camera: "Câmera", timer: "Timer", clock: "Relógio" }

export function abasDoPainel(e: SituacaoDoPainel): { id: AbaDoEditar; nome: string }[] {
    const ficha = { id: "ficha" as const, nome: "Ficha" }
    if (e.tipo === "show" && e.vista !== "visual") return [{ id: "previa", nome: "Como fica no telão" }, ficha]
    const abas: { id: AbaDoEditar; nome: string }[] = e.tipo === "show" ? [ficha, { id: "slide", nome: "Slide" }] : e.tipo === "template" ? [{ id: "slide", nome: "Modelo" }] : []
    if (e.caixas > 0) abas.push({ id: "texto", nome: NOME_DA_CAIXA[e.tipoDaCaixa] || (e.tipoDaCaixa && e.tipoDaCaixa !== "text" ? "Item" : "Texto") })
    return abas
}

/** a aba que se ve: a escolhida, se ainda existe; senao a primeira (na Letra, a previa) */
export const abaQueSeVe = (abas: { id: AbaDoEditar }[], escolhida: AbaDoEditar): AbaDoEditar | "" => (abas.some((a) => a.id === escolhida) ? escolhida : abas[0]?.id || "")

/**
 * escolher uma caixa abre Texto; soltar a caixa no MESMO slide volta para Slide. Trocar de slide (ou de item) guarda a aba.
 * null = fica como esta
 */
export function abaDepoisDaSelecao(antes: { lugar: string; escolhidas: number }, agora: { lugar: string; escolhidas: number }, aba: AbaDoEditar): AbaDoEditar | null {
    if (antes.lugar !== agora.lugar) return null
    if (!antes.escolhidas && agora.escolhidas) return aba === "texto" ? null : "texto"
    if (antes.escolhidas && !agora.escolhidas && aba === "texto") return "slide"
    return null
}
