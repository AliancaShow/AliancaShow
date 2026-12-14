// Leiaute v2, biblioteca: o botao ▶ da linha. Manda o PRIMEIRO slide ao ar, pelo mesmo
// caminho do clique num slide de Mostrar (`slideClick` de show/Slides.svelte: `setOutput("slide")` + `updateOut`). Respeita a saida travada.
// A trava de clique repetido (< 700 ms no mesmo botao) e a global de aliancaToque (o ▶ e um botao dentro de `.context`, na regiao da biblioteca).
// So e importado por componentes da janela principal.
import { get } from "svelte/store"
import { customActionActivation } from "../components/actions/actions"
import { getLayoutRef } from "../components/helpers/show"
import { loadShows } from "../components/helpers/setShow"
import { setOutput } from "../components/helpers/output"
import { checkActionTrigger, updateOut } from "../components/helpers/showActions"
import { outLocked, projects, activeProject, showsCache } from "../stores"
import { newToast } from "./common"

export const MOTIVO_TRAVADA = "o telão está congelado: descongele para mandar ao ar"

// Leva J (André 14/dez): o ▶ NÃO põe mais no roteiro (punha no fim, fora do bloco). Fora do culto aberto, avisa UMA vez por música nesta sessão.
export const AVISO_FORA_DO_ROTEIRO = "No ar, mas fora do roteiro. Para guardar, arraste até um bloco."
const avisados = new Set<string>()

/**
 * Retorna o motivo de nao ter ido ao ar ("" = foi). O roteiro nunca muda.
 * `entrarNoRoteiro: false` e o "Mostrar agora (sem pôr no roteiro)" do botao direito (fatia 6): nem o aviso de "fora do roteiro".
 */
export async function tocarShowNoAr(id: string, opcoes: { entrarNoRoteiro?: boolean } = {}): Promise<string> {
    if (get(outLocked)) {
        newToast(MOTIVO_TRAVADA)
        return MOTIVO_TRAVADA
    }
    const projetoId = get(activeProject)
    const jaNoCulto = !!projetoId && (get(projects)[projetoId]?.shows || []).some((s: { id: string }) => s.id === id)
    if (!jaNoCulto && opcoes.entrarNoRoteiro !== false && projetoId && !avisados.has(id)) {
        avisados.add(id)
        newToast(AVISO_FORA_DO_ROTEIRO)
    }
    await loadShows([id])
    if (!get(showsCache)[id]) {
        newToast("não consegui abrir esse show")
        return "não consegui abrir esse show"
    }
    const layoutRef = getLayoutRef(id)
    const primeiro = layoutRef.findIndex((a: { data: { disabled?: boolean } }) => !a.data.disabled)
    if (primeiro === -1) {
        newToast("esse show não tem slides para mandar ao ar")
        return "sem slides"
    }
    if (get(outLocked)) return MOTIVO_TRAVADA
    customActionActivation("slide_click")
    checkActionTrigger(layoutRef[primeiro]?.data, primeiro)
    setOutput("slide", { id, layout: get(showsCache)[id].settings.activeLayout, index: primeiro, line: 0, revealCount: 0, itemClickReveal: false })
    updateOut(id, primeiro, layoutRef, true)
    return ""
}
