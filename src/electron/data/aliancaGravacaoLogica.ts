// AliancaShow (leva B, configuracoes perdidas): a parte pura da gravacao no processo principal (electron/data/save.ts).
// Sem imports de electron: so tipos. Testada em aliancaGravacaoLogica.test.ts.
import type { SaveData } from "../../types/Save"

/**
 * o que a gravacao leve pode mandar (lojas). Salvar logo ampliado (leva 32): SHOWS (shows.json) e MEDIA (media.json) entram; o front so
 * as manda com 10 s sem slide novo (passam pelo electron-store, que grava sincrono no main). As musicas vao em `showsCache`, a parte.
 */
export const CHAVES_LEVES = ["SETTINGS", "SYNCED_SETTINGS", "TEMPLATES", "THEMES", "OVERLAYS", "STAGE", "PROJECTS", "EVENTS", "SHOWS", "MEDIA"] as const

/**
 * pedido que chega com outro gravando: duas leves seguidas no fim viram uma (a de depois vence por chave; as musicas juntam por id;
 * renomear e apagar sao concatenados, na ordem); completo nunca some; ordem mantida
 */
export function juntarNaFila(fila: SaveData[], novo: SaveData): void {
    const ultimo = fila[fila.length - 1]
    if (!(ultimo?.customTriggers?.aliancaLeve && novo?.customTriggers?.aliancaLeve)) {
        fila.push(novo)
        return
    }
    // a ordem importa: a de depois vence. Apagada depois -> a musica velha da 1a sai (senao o main grava e pula o apagar, e ela volta);
    // de volta ao cache depois (Ctrl+Z) -> o apagar da 1a sai
    const apagadasDepois = new Set((novo.deletedShows || []).map((a) => a.id))
    const voltaramDepois = new Set(Object.keys(novo.showsCache || {}))
    const cacheVelho = Object.fromEntries(Object.entries(ultimo.showsCache || {}).filter(([id]) => !apagadasDepois.has(id) || voltaramDepois.has(id)))
    const showsCache = ultimo.showsCache || novo.showsCache ? { ...cacheVelho, ...(novo.showsCache || {}) } : undefined
    const renamedShows = ultimo.renamedShows || novo.renamedShows ? [...(ultimo.renamedShows || []), ...(novo.renamedShows || [])] : undefined
    const deletedShows =
        ultimo.deletedShows || novo.deletedShows ? [...(ultimo.deletedShows || []).filter((a) => !voltaramDepois.has(a.id)), ...(novo.deletedShows || [])] : undefined
    Object.assign(ultimo, novo)
    if (showsCache) ultimo.showsCache = showsCache
    if (renamedShows) ultimo.renamedShows = renamedShows
    if (deletedShows) ultimo.deletedShows = deletedShows
}

/** a gravacao leve so grava estas chaves (qualquer outra que venha e ignorada) */
export function chavesLevesPresentes(data: Partial<SaveData> | null | undefined): string[] {
    if (!data) return []
    return CHAVES_LEVES.filter((k) => !!(data as any)[k])
}
