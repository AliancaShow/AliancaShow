// Leva G (G6): rastro do Editar. O André viu uma "lista" no lugar da edição (não reproduzido). Causa mais provável: a vista "Texto" do editor
// (`editMode = "text_edit"`) ficava grudada de uma ida ao Editar para a outra. Agora o Editar sempre abre na vista Slide e, quando ia abrir no Texto,
// deixa um rastro aqui (localStorage, os últimos 20), sem acender nada: o console não vai a disco no app instalado.
// O detector do sintoma (o centro do Mostrar dentro do Editar) usa `noVisivelNoCentro`: só acende a faixa de falha se o nó estiver à vista.
// Puro, exceto `anotarRastroEditar`/`lerRastroEditar` (localStorage, com try: nunca lança).

export const CHAVE_RASTRO_EDITAR = "aliancaShow.diag.editarTexto"
export const RASTROS_GUARDADOS = 20

export type RastroEditar = { em: number; tipo: "abriu-em-texto" | "mostrar-dentro"; show: string; modo: string; extra?: string }

/** a vista em que o Editar abre: sempre "default" (Slide). `grudou` diz se ela estava em outra (Texto/Acordes) da visita anterior */
export function vistaAoEntrar(modoAtual: string | null | undefined): { modo: "default"; grudou: boolean } {
    return { modo: "default", grudou: !!modoAtual && modoAtual !== "default" }
}

/** acrescenta no fim e guarda só os últimos `max` */
export function anotar(lista: RastroEditar[], novo: RastroEditar, max = RASTROS_GUARDADOS): RastroEditar[] {
    return [...(Array.isArray(lista) ? lista : []), novo].slice(-max)
}

export function lerLista(texto: string | null | undefined): RastroEditar[] {
    try {
        const v = JSON.parse(texto || "[]")
        return Array.isArray(v) ? v.filter((r) => r && typeof r === "object" && typeof r.tipo === "string") : []
    } catch (e) {
        // rastro ilegível: recomeça vazio (é só diagnóstico)
        return []
    }
}

type Caixa = { left: number; top: number; right: number; bottom: number; width: number; height: number }

/** o nó achado está de fato à vista: tem tamanho e cruza a área do centro */
export function noVisivelNoCentro(no: Caixa | null | undefined, centro: Caixa | null | undefined): boolean {
    if (!no || !centro) return false
    if (!(no.width > 0 && no.height > 0)) return false
    const largura = Math.min(no.right, centro.right) - Math.max(no.left, centro.left)
    const altura = Math.min(no.bottom, centro.bottom) - Math.max(no.top, centro.top)
    return largura > 0 && altura > 0
}

export function lerRastroEditar(): RastroEditar[] {
    try {
        return lerLista(localStorage.getItem(CHAVE_RASTRO_EDITAR))
    } catch (e) {
        // sem localStorage (teste): nada guardado
        return []
    }
}

export function anotarRastroEditar(novo: RastroEditar): void {
    try {
        localStorage.setItem(CHAVE_RASTRO_EDITAR, JSON.stringify(anotar(lerRastroEditar(), novo)))
    } catch (e) {
        // localStorage cheio ou ausente: o rastro é só diagnóstico, não pode atrapalhar a entrada no Editar
        console.warn("[AliancaShow] rastro do Editar não gravado", e)
    }
}
