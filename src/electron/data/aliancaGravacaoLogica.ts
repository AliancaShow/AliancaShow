// AliancaShow (leva B, configuracoes perdidas): a parte pura da gravacao no processo principal (electron/data/save.ts).
// Sem imports de electron: so tipos. Testada em aliancaGravacaoLogica.test.ts.
import type { SaveData } from "../../types/Save"

/** o que a gravacao leve pode mandar. MEDIA fica fora nesta leva: media.json pode ser grande (continua no save completo) */
export const CHAVES_LEVES = ["SETTINGS", "SYNCED_SETTINGS", "TEMPLATES", "THEMES", "OVERLAYS", "STAGE", "PROJECTS", "EVENTS"] as const

/** pedido que chega com outro gravando: duas leves seguidas no fim viram uma (a de depois vence por chave); completo nunca some; ordem mantida */
export function juntarNaFila(fila: SaveData[], novo: SaveData): void {
    const ultimo = fila[fila.length - 1]
    if (ultimo?.customTriggers?.aliancaLeve && novo?.customTriggers?.aliancaLeve) Object.assign(ultimo, novo)
    else fila.push(novo)
}

/** a gravacao leve so grava estas chaves (qualquer outra que venha e ignorada) */
export function chavesLevesPresentes(data: Partial<SaveData> | null | undefined): string[] {
    if (!data) return []
    return CHAVES_LEVES.filter((k) => !!(data as any)[k])
}
