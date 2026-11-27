// Aplicar modelo numa musica (revisao 27/nov, 05#8): a regra unica que a Ficha da musica e o cabecalho do Modelo usam.
// So decide e monta dados; quem grava (history) e utils/aliancaAplicarModelo.ts. Sem stores aqui.
import { dicaSegura } from "./aliancaDica"

type Perfil = { global?: string; [categoria: string]: string | undefined }
type ShowMin = { locked?: boolean; category?: string | null; settings?: any; slides?: { [id: string]: any } | null }

/** por que nao pode colar o modelo nesta musica: chave de aviso do FreeShow ("show.locked" / "profile.locked") ou null (pode) */
export function motivoParaNaoColar(show: ShowMin | null | undefined, perfilShows: Perfil | null | undefined): "show.locked" | "profile.locked" | null {
    if (show?.locked) return "show.locked"
    const p = perfilShows || {}
    if (p.global === "read" || p[show?.category || ""] === "read") return "profile.locked"
    return null
}

/**
 * "Sem modelo": a musica sem modelo nenhum. Tira o modelo da musica e o de cada slide (como o "remover modelo" do FreeShow) e as caixas
 * que o modelo colou (as marcadas `fromTemplate` por mergeWithTemplate). A letra e o resto ficam. Devolve uma copia; nao mexe no original.
 */
export function showSemModelo<T extends ShowMin>(show: T): T {
    const novo: any = JSON.parse(JSON.stringify(show || {}))
    novo.settings = { ...(novo.settings || {}), template: null, aliancaModeloColado: "" }
    for (const slide of Object.values(novo.slides || {}) as any[]) {
        if (!slide) continue
        if (Array.isArray(slide.items)) slide.items = slide.items.filter((i: any) => i && !i.fromTemplate)
        if (slide.settings?.template) {
            delete slide.settings.template
            if (!Object.keys(slide.settings).length) delete slide.settings
        }
    }
    return novo
}

/** nada a fazer: o "Sem modelo" nao mudaria a musica */
export function semModeloMudaAlgo(show: ShowMin | null | undefined): boolean {
    if (!show) return false
    if (show.settings?.template || show.settings?.aliancaModeloColado) return true
    return Object.values(show.slides || {}).some((s: any) => !!s?.settings?.template || (s?.items || []).some((i: any) => i?.fromTemplate))
}

/** clique direito na categoria > modelo: quais musicas recebem (as trancadas e as que o perfil so le ficam de fora e sao contadas a parte) */
export function separarParaColar(ids: string[], cache: { [id: string]: ShowMin | undefined }, perfilShows: Perfil | null | undefined): { aplicar: string[]; puladas: string[]; faltando: string[] } {
    const aplicar: string[] = []
    const puladas: string[] = []
    const faltando: string[] = []
    for (const id of ids || []) {
        const s = cache?.[id]
        if (!s) faltando.push(id)
        else if (motivoParaNaoColar(s, perfilShows)) puladas.push(id)
        else aplicar.push(id)
    }
    return { aplicar, puladas, faltando }
}

/** o pedaco de musica que o SHOWS (replace) grava para "colar na proxima abertura": settings com o modelo e sem "ja colado".
 * Leva origin/private/locked de volta porque o SHOWS reescreve essas marcas no indice `shows` a partir do que recebe. */
export function pedacoParaColar(show: ShowMin & { origin?: string; private?: boolean }, modeloId: string): any {
    const pedaco: any = { settings: { ...(show?.settings || {}), template: modeloId, aliancaModeloColado: "" } }
    if (show?.origin) pedaco.origin = show.origin
    if (show?.private) pedaco.private = true
    if (show?.locked) pedaco.locked = true
    return pedaco
}

/** texto para o {@html} da JanelaConfirmar (nome de modelo/categoria vem do usuario) */
export const semHtml = (s: string): string => dicaSegura(s)

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** a pergunta antes de colar na categoria: conta so as que vao receber; as puladas aparecem a parte */
export function perguntaDaCategoria(nomeModelo: string, nomeCategoria: string, aplicar: number, puladas: number): string {
    const fora = puladas ? `<br>${plural(puladas, "música trancada (ou só leitura) fica", "músicas trancadas (ou só leitura) ficam")} como está.` : ""
    return `Aplicar “${semHtml(nomeModelo)}” em ${plural(aplicar, "música", "músicas")} de ${semHtml(nomeCategoria)}?${fora}<br><small>Cada música recebe o modelo uma vez (na próxima vez que abrir). Depois, mudar o modelo não muda as músicas. Ctrl+Z desfaz.</small>`
}
