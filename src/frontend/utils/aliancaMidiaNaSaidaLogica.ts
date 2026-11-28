import type { AjusteMidia, AliancaFimMidia, Tag } from "../../types/Show"

// AliancaShow (Onda 3, corte C2, "aprovo corte" 28/nov): a conta de pasta de midia que a JANELA DE SAIDA usa (helpers/media, helpers/output,
// audioPlayer, VideoShow): o ajuste, a camada e o fim que a pasta pede, resolvidos na hora de tocar. Saiu de aliancaPastasMidiaLogica.ts SEM
// mudar uma linha do corpo; la ficam reexportadas (os outros usuarios nao mudam) e o resto da logica de pastas sai do fecho da saida.
// Puro: sem stores, sem tela.

export type TagsDeMidia = { [id: string]: Tag }

export type MidiaDaPasta = {
    tags?: string[]
    videoType?: string
    loop?: boolean
    aliancaFim?: AliancaFimMidia
    fit?: string
}

export const ehPasta = (tag: Tag | undefined | null): boolean => !!tag?.aliancaPasta


/** a pasta (id) da mídia: se houver mais de uma, vale a primeira; null se não tem */
export function pastaDaMidia(tags: string[] | undefined, mediaTags: TagsDeMidia): string | null {
    for (const id of tags || []) if (ehPasta(mediaTags?.[id])) return id
    return null
}

/**
 * 25/nov ("aprovo ajuste-pasta", André: "não tentar adivinhar"): o ajuste (encaixar/preencher/esticar/desfocado) que a PASTA da mídia pede.
 * null = a pasta não pede (ou a mídia não está em pasta): vale a Tela da saída. O ajuste próprio da mídia (`fit`) vence este (getMediaStyle).
 */
export const AJUSTES: AjusteMidia[] = ["contain", "cover", "fill", "blur"]
export function ajusteDaPasta(midia: MidiaDaPasta | undefined, mediaTags: TagsDeMidia): AjusteMidia | null {
    const id = pastaDaMidia(midia?.tags, mediaTags)
    const a = id ? mediaTags[id]?.aliancaPasta?.ajuste : undefined
    return a && AJUSTES.includes(a) ? a : null
}

/** a camada na hora de tocar: a própria da mídia, depois a da pasta; null = vale o disco ou o padrão de hoje */
export function camadaNaHora(midia: MidiaDaPasta | undefined, mediaTags: TagsDeMidia): "background" | "foreground" | null {
    if (midia?.videoType === "background" || midia?.videoType === "foreground") return midia.videoType
    const id = pastaDaMidia(midia?.tags, mediaTags)
    if (!id) return null
    return mediaTags[id].aliancaPasta!.camada === "frente" ? "foreground" : "background"
}

export type OrigemDoFim = "proprio" | "item" | "pasta" | "pedido" | "hoje"
export type FimResolvido = {
    loop: boolean | undefined
    origem: OrigemDoFim
    /** no fim do vídeo sem repetir, para no último quadro em vez de limpar o fundo */
    podeCongelar: boolean
}

/**
 * O fim do vídeo, resolvido NA HORA de tocar. Precedência (decisão do André, 14/nov):
 *   ajuste próprio (`aliancaFim`, ou o `loop` que o FreeShow já tinha) > "repetir" do item do culto > pasta > o que quem chamou pediu > padrão de hoje.
 * `semPasta`: as portas que não seguem a pasta (pasta aberta no centro, timeline, API, Bíblia) pulam o passo da pasta.
 * `podeCongelar`: a mídia mora numa pasta (ou tem ajuste de fim próprio); sem repetir, ela para no último quadro.
 */
export function resolverFim(o: { midia?: MidiaDaPasta; mediaTags: TagsDeMidia; loopDoItem?: boolean; loopPedido?: boolean; semPasta?: boolean }): FimResolvido {
    const { midia, mediaTags } = o
    const pastaId = o.semPasta ? null : pastaDaMidia(midia?.tags, mediaTags)
    const podeCongelar = !!pastaId || (!o.semPasta && !!midia?.aliancaFim)

    if (midia?.aliancaFim) return { loop: midia.aliancaFim === "repetir", origem: "proprio", podeCongelar }
    if (typeof midia?.loop === "boolean") return { loop: midia.loop, origem: "proprio", podeCongelar }
    if (typeof o.loopDoItem === "boolean") return { loop: o.loopDoItem, origem: "item", podeCongelar }
    if (pastaId) return { loop: mediaTags[pastaId].aliancaPasta!.fim === "repetir", origem: "pasta", podeCongelar }
    if (typeof o.loopPedido === "boolean") return { loop: o.loopPedido, origem: "pedido", podeCongelar: false }
    return { loop: undefined, origem: "hoje", podeCongelar: false }
}

/** o áudio: o `loop` próprio que já existia vale; a pasta só manda repetir se `repetirAudio` foi ligado de propósito */
export function audioRepete(midia: MidiaDaPasta | undefined, mediaTags: TagsDeMidia): boolean | undefined {
    if (typeof midia?.loop === "boolean") return midia.loop
    const id = pastaDaMidia(midia?.tags, mediaTags)
    if (id && mediaTags[id].aliancaPasta!.repetirAudio) return true
    return undefined
}
