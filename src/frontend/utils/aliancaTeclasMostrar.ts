// Leva F (F3): as teclas novas da tela Mostrar, ligadas ao app. A conta esta em aliancaMostrarLogica (testada).
// Chamado pelo keydown do Preview.svelte DEPOIS das acoes com tecla (keypressActivate) e dos atalhos postos a mao num slide (slide_shortcut),
// que vencem; e ANTES dos atalhos de sempre (Esc, setas, Espaco, F1-F5), que nao mudam. No Mostrar estas teclas substituem os atalhos de grupo
// do FreeShow (V/C/B), o `numberKeys` antigo (pulava sem Enter) e a letra automatica (`autoLetterShortcut`).
// So agem: na tela Mostrar, sem janela/menu aberto, sem foco num campo de texto, sem Ctrl/Alt/Meta, sem tecla segurada; e sempre no show ABERTO
// no centro (onde estao os selos), pelo mesmo caminho do clique (aliancaTocarSlide).
// Na janela do telao (foco nela) estas teclas nao chegam: o repasse fica em shortcuts.ts (vigiado), que so deixa passar Esc/setas/Espaco/F1-F5.
import { get } from "svelte/store"
import type { Show } from "../../types/Show"
import { actions, activePopup, activeShow, outputs, quickSearchActive, showsCache } from "../stores"
import { _show } from "../components/helpers/shows"
import { getActiveOutputs } from "../components/helpers/output"
import { ehCampoDeDigitar } from "./aliancaCampoDeTexto"
import { telaAtual } from "./aliancaTela"
import { cancelaNumero, confirmar, indiceDoNumero, indicesDosRefroes, partesDoArranjo, proximoRefrao, selosDasMiniaturas, teclaDoMostrar, teclasOcupadas, type ItemDoArranjo, type SlideDaParte } from "./aliancaMostrarLogica"
import { numeroAgora, somarDigito, zerarNumero } from "./aliancaNumeroPendente"
import { tocarSlide } from "./aliancaTocarSlide"

const letrasDasAcoes = (acoes: unknown): unknown[] => Object.values((acoes || {}) as { [id: string]: { keypressActivate?: unknown } }).map((a) => a?.keypressActivate)

function arranjoDe(showId: string): ItemDoArranjo[] {
    return ((_show(showId).layouts("active").ref()[0] || []) as unknown) as ItemDoArranjo[]
}

/** os selos das miniaturas do show aberto (Slides.svelte, AliancaSlidesTexto) */
export function selosDoShow(showId: string, show: Show | undefined, _layout: unknown, acoes: unknown): { [indice: number]: string[] } {
    if (!show) return {}
    const arranjo = arranjoDe(showId)
    const slides = (show.slides || {}) as { [id: string]: SlideDaParte }
    const ocupadas = teclasOcupadas(letrasDasAcoes(acoes), arranjo)
    const partes = partesDoArranjo(arranjo, slides, ocupadas)
    return selosDasMiniaturas(arranjo, partes, !ocupadas.has("Z") && indicesDosRefroes(arranjo, slides).length > 0)
}

/** as teclas que uma acao ou um atalho posto a mao no show aberto ja usam (a folha "?" esconde) */
export function teclasOcupadasAgora(): Set<string> {
    const id = showAberto()
    return teclasOcupadas(letrasDasAcoes(get(actions)), id ? arranjoDe(id) : [])
}

function showAberto(): string {
    const a = get(activeShow)
    if (!a?.id || (a.type || "show") !== "show" || !get(showsCache)[a.id]) return ""
    return a.id
}

/** a posicao do slide no ar, SE o show aberto for o que esta no ar (senao null: o Z vai ao primeiro refrao) */
function posicaoNoAr(showId: string): number | null {
    const outs = get(outputs)
    const layout = _show(showId).get("settings.activeLayout")
    for (const id of getActiveOutputs(outs, true, true, true)) {
        const s = outs[id]?.out?.slide
        if (s?.id === showId && s.layout === layout && typeof s.index === "number") return s.index
    }
    return null
}

/** ha janela, menu ou busca aberta por cima do Mostrar */
function algoAberto(): boolean {
    if (get(activePopup) || get(quickSearchActive)) return true
    // revisao M3: qualquer janela (role=dialog), como a de Organizar partes, tambem conta
    // leva 44: so o que esta VISIVEL. As de Chamar e Recado ficam montadas e escondidas (guardam o texto digitado); a dica ao passar o mouse nao conta
    if (typeof document === "undefined") return false
    return [...document.querySelectorAll('[role="menu"], [role="dialog"], .luz-janelinha:not([role="tooltip"]), .contextMenu')].some((e) => e.getClientRects().length > 0)
}

/** as teclas do Mostrar valem agora (e nao a regra antiga do FreeShow)? */
export const emMostrar = (): boolean => telaAtual() === "mostrar"

/**
 * true = a tecla foi do Mostrar (o Preview da preventDefault e para). false = segue o caminho de sempre.
 * Chamado so com a saida destravada e sem Ctrl/Meta (o Preview ja checou), depois das acoes e do slide_shortcut.
 */
export function teclaNoMostrar(e: KeyboardEvent): boolean {
    if (!emMostrar() || algoAberto() || ehCampoDeDigitar(e.target) || ehCampoDeDigitar(document.activeElement)) return false
    const showId = showAberto()
    if (!showId) return false
    const arranjo = arranjoDe(showId)

    // revisao M2: o atalho posto a mao num slide e procurado no show ABERTO (onde esta o selo) e toca pelo caminho do clique.
    // Antes o Preview procurava no show do AR e tocava aquele indice no show aberto.
    if (!e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key || "").length === 1) {
        const k = e.key.toLowerCase()
        const i = arranjo.findIndex((item) => (item.data?.actions?.slide_shortcut?.key || "").toLowerCase() === k)
        if (i > -1) {
            if (!e.repeat) tocarSlide(showId, i)
            return true
        }
    }

    const agora = Date.now()
    const t = teclaDoMostrar(e, !!numeroAgora(agora))
    if (!t) return false
    if (t.tipo === "segurada") return true

    if (t.tipo === "digito") {
        somarDigito(t.digito, agora)
        return true
    }
    if (t.tipo === "enter") {
        const n = confirmar(numeroAgora(agora), agora)
        zerarNumero()
        const i = n === null ? null : indiceDoNumero(n, arranjo)
        if (i !== null) tocarSlide(showId, i)
        return true
    }
    const slides = (get(showsCache)[showId]?.slides || {}) as { [id: string]: SlideDaParte }
    const ocupadas = teclasOcupadas(letrasDasAcoes(get(actions)), arranjo)
    if (t.tipo === "parte") {
        const parte = partesDoArranjo(arranjo, slides, ocupadas).find((p) => p.letra && p.letra === "QWERTYUIOP"[t.n])
        if (!parte) return false
        tocarSlide(showId, parte.indice)
        return true
    }
    // refrao (Z)
    if (ocupadas.has("Z")) return false
    const i = proximoRefrao(indicesDosRefroes(arranjo, slides), posicaoNoAr(showId))
    if (i === null) return false
    tocarSlide(showId, i)
    return true
}

/** revisao A1: no Mostrar, qualquer tecla que nao seja digito/Enter cancela o numero pendente (chamado no comeco do keydown do Preview) */
export function talvezCancelarNumero(e: KeyboardEvent) {
    if (emMostrar() && cancelaNumero(e)) zerarNumero()
}
