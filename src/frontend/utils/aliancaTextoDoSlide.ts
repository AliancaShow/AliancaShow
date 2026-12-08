// Leva F: o texto de um slide LINHA A LINHA (o getSlideText do FreeShow cola as linhas sem quebra). Puro, sem stores.
// Usado pelo modo "So texto"/"Por partes" do Mostrar e pela organizacao das partes (texto do pai + filhos).

type ItemComLinhas = { lines?: { text?: { value?: string }[] }[] | null; type?: string } | null | undefined
type SlideComItens = { items?: ItemComLinhas[] | null; children?: string[] | null } | null | undefined

/** as linhas de texto do slide, sem as vazias (cada item de texto, na ordem) */
export function linhasDoSlide(slide: SlideComItens): string[] {
    const r: string[] = []
    for (const item of slide?.items || []) {
        if (!Array.isArray(item?.lines)) continue
        for (const line of item!.lines!) {
            const t = (Array.isArray(line?.text) ? line.text.map((x) => x?.value || "").join("") : "").replace(/<[^>]*>/g, "").trim()
            if (t) r.push(t)
        }
    }
    return r
}

/** o texto da estrofe: o pai mais os filhos (estrofe quebrada em varios slides), linha a linha */
export function textoDaEstrofe(paiId: string, slides: { [id: string]: SlideComItens }): string {
    const pai = slides[paiId]
    const ids = [paiId, ...((pai?.children || []) as string[]).flat()]
    return ids.flatMap((id) => linhasDoSlide(slides[id])).join("\n")
}
