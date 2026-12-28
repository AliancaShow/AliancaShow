// Leva 47 (André, 28/dez): vídeo ou foto com o arquivo estragado ia ao ar (tela preta) sem aviso nenhum. Pura: o que conferir e o texto.

export type MidiaNoAr = { caminho: string; nome: string; tipo: "video" | "image" }
type Saida = { enabled?: boolean; stageOutput?: any; out?: { background?: { path?: string; id?: string; name?: string; type?: string } | null } | null }

/** as mídias de arquivo local no fundo ou na frente das saídas ligadas (cada caminho uma vez) */
export function midiasNoAr(outputs: { [id: string]: Saida }, tipoDoArquivo: (caminho: string) => string, ehLocal: (caminho: string) => boolean): MidiaNoAr[] {
    const achadas = new Map<string, MidiaNoAr>()
    for (const o of Object.values(outputs || {})) {
        const fundo = o?.enabled && !o.stageOutput ? o.out?.background : null
        const caminho = fundo?.path || fundo?.id || ""
        if (!caminho || achadas.has(caminho) || !ehLocal(caminho)) continue
        const tipo = fundo?.type || tipoDoArquivo(caminho)
        if (tipo !== "video" && tipo !== "image") continue
        achadas.set(caminho, { caminho, tipo, nome: fundo?.name || caminho.split(/[\\/]/).pop() || caminho })
    }
    return [...achadas.values()]
}

export const chaveDeEstragada = (caminho: string) => "midia-estragada:" + caminho
export const textoDeEstragada = (nome: string) => `"${nome}" foi ao ar, mas não abre: o arquivo está estragado ou num formato que o programa não lê. Troque a mídia.`
