// Leva F (F2/F3): "tocar o slide i" do show ABERTO no centro, o MESMO caminho do clique na miniatura (Slides.svelte slideClick):
// acao "slide_click", gatilhos de acao do slide (checkActionTrigger), linhas, revelar por clique, revelar por linha, e o refresh quando o
// slide ja estava no ar. Serve a grade, aos modos "Por partes" e "So texto", ao numero + Enter e as letras das partes.
// Antes o numero (numberKeys) usava `playSlideAtIndex` do Preview, que pulava as acoes do clique.
import { get, writable } from "svelte/store"
import { outLocked, outputs } from "../stores"
import { customActionActivation } from "../components/actions/actions"
import { getActiveOutputs, refreshOut, setOutput } from "../components/helpers/output"
import { checkActionTrigger, getFewestOutputLines, getItemWithMostLines, updateOut } from "../components/helpers/showActions"
import { _show } from "../components/helpers/shows"
import { soRetornoLigado } from "./aliancaSoRetorno"
import { indiceDaFoto } from "./aliancaFotoLogica"

/** o numero digitado esperando o Enter ("→ 12" no canto da grade); some com o clique em qualquer slide */
export const numeroDigitado = writable<string>("")

/** o slide `index` (posicao no arranjo do leiaute ativo) do show `showId` ja esta no ar em alguma saida? */
export function slideJaNoAr(showId: string, layoutId: string, index: number): boolean {
    const outs = get(outputs)
    return getActiveOutputs(outs, false, true).some((id) => {
        const s = outs[id]?.out?.slide
        return !!s && s.id === showId && s.layout === layoutId && s.index === index
    })
}

export type OpcoesDoToque = { altKey?: boolean; jaNoAr?: boolean; layout?: string }

/** devolve false quando nao tocou (saida travada, slide inexistente) */
export function tocarSlide(showId: string, index: number, opcoes: OpcoesDoToque = {}): boolean {
    numeroDigitado.set("")
    if (get(outLocked) || !showId) return false
    const activeLayout: string = opcoes.layout || _show(showId).get("settings.activeLayout")
    const slideRef = _show(showId).layouts([activeLayout]).ref()[0] || []
    if (!slideRef[index]) return false
    const jaNoAr = opcoes.jaNoAr ?? slideJaNoAr(showId, activeLayout, index)

    customActionActivation("slide_click")

    const data = slideRef[index]?.data
    checkActionTrigger(data, index)
    // allow custom actions to trigger first
    setTimeout(() => {
        const outs = get(outputs)
        const outputId = getActiveOutputs(outs, true, true, true)[0]
        const currentOutput = outs[outputId] || {}
        const outSlide = currentOutput.out?.slide || null
        const amountOfLinesToShow = getFewestOutputLines()
        const showSlide = _show(showId).slides([slideRef[index]?.id]).get()?.[0]
        const mesmo = !!outSlide && outSlide.id === showId && outSlide.layout === activeLayout && outSlide.index === index
        let line = 0
        if (mesmo && amountOfLinesToShow > 0) {
            line = (outSlide!.line || 0) + amountOfLinesToShow
            const slideLines = showSlide ? getItemWithMostLines(showSlide) : 0
            // loop back to line start
            if (line >= slideLines) line = 0
        }

        // get item click reveal
        const clickRevealItems = (showSlide?.items || []).filter((a) => a?.clickReveal)
        const isRevealed = clickRevealItems.length ? !!outSlide?.itemClickReveal : true
        const itemClickReveal = mesmo && clickRevealItems.length > 0

        // get lines reveal
        const linesRevealItems = (showSlide?.items || []).filter((a) => a?.lineReveal)
        let revealCount = outSlide?.revealCount ?? 0
        if (mesmo && linesRevealItems.length && isRevealed) {
            revealCount++
            const maxLines = getItemWithMostLines({ items: linesRevealItems })
            if (revealCount > maxLines) revealCount = 0
        } else revealCount = 0

        setOutput("slide", { id: showId, layout: activeLayout, index, line, revealCount, itemClickReveal })
        updateOut(showId, index, slideRef, !opcoes.altKey)

        // force update output if index is the same as previous
        if (jaNoAr && !soRetornoLigado()) refreshOut(true, true)
    })
    return true
}

/** as posicoes do arranjo que estao no ar (marcadas nos modos "Por partes" e "So texto", como o `activeSlides` da grade) */
export function indicesNoAr(showId: string, layoutId: string, outs: any, cache: any = {}): Set<number> {
    const r = new Set<number>()
    getActiveOutputs(outs, false, true).forEach((id) => {
        const o = outs[id]
        if (!o || o.stageOutput) return
        const s = o.out?.slide || cache[id]
        if (!s || s.id !== showId || s.layout !== layoutId) return
        const ref = _show(showId).layouts([layoutId]).ref()[0] || []
        const i = s.foto ? indiceDaFoto(s.foto, s.index, ref as any) : s.index
        if (typeof i === "number" && i >= 0) r.add(i)
    })
    return r
}
