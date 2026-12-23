// Leva J (4, culto de 13/dez: "não consigo arrastar música; fotos e vídeos beleza"): soltar arquivos do Explorer na Mídia e no Áudio.
// Só a conta (separar o que foi solto e o texto do aviso), sem store nem componente, para testar.
import { ehAudioDaBiblioteca, ehVideoOuImagem } from "./aliancaBibliotecaMidiaLogica"

export type Solto = { caminho: string; pasta: boolean }
export type Separados = { pastas: string[]; audios: string[]; midias: string[]; outros: string[] }

/** pastas, músicas, vídeos/imagens e o resto (pdf, .mid, sem extensão...) */
export function separarSoltos(itens: Solto[]): Separados {
    const r: Separados = { pastas: [], audios: [], midias: [], outros: [] }
    for (const { caminho, pasta } of itens) {
        if (!caminho) continue
        if (pasta) r.pastas.push(caminho)
        else if (ehAudioDaBiblioteca(caminho)) r.audios.push(caminho)
        else if (ehVideoOuImagem(caminho)) r.midias.push(caminho)
        else r.outros.push(caminho)
    }
    return r
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

// REGRA DO MOSTRAR para o soltar (decisão em nome do André, leva J): no Mostrar ACRESCENTAR é permitido (importar na Mídia, Favoritos, playlist
// e pasta no Áudio: nada do que já existe muda e nada vai ao ar); MUDAR o que já existe é recusado (a categoria de uma música; tirar e apagar
// já eram recusados, aliancaBibliotecaMidia.ts NO_MOSTRAR).

/**
 * Arquivo solto que não tem lugar no disco (arrastado do navegador, do WhatsApp Web, de um anexo do Outlook): o Electron não dá o caminho.
 * Nunca calado: diz quantos e o que fazer.
 */
export function avisoSemCaminho(n: number): string {
    if (!n) return ""
    return `${n === 1 ? "1 arquivo não tem lugar no disco" : `${n} arquivos não têm lugar no disco`} (veio do navegador?): salve no computador e solte de lá`
}

const juntar = (...frases: string[]) => frases.filter(Boolean).join(" · ")

/** o aviso da Mídia depois de importar (o que entrou; nada entrou: recusa dizendo o que serve; e o que veio sem caminho) */
export function avisoDoImportar(e: { audios: number; midias: number; tentou: boolean; semCaminho?: number }): string {
    const partes: string[] = []
    if (e.audios) partes.push(plural(e.audios, "música", "músicas"))
    if (e.midias) partes.push(plural(e.midias, "mídia", "mídias"))
    const sem = avisoSemCaminho(e.semCaminho || 0)
    if (!partes.length) return juntar(e.tentou ? "Nada importado: solte vídeo, imagem ou música" : "", sem)
    const total = e.audios + e.midias
    return juntar(`${partes.join(" e ")} ${total === 1 ? "importada" : "importadas"} (${total === 1 ? "o arquivo fica onde está" : "os arquivos ficam onde estão"})`, sem)
}

/** a pasta solta na Mídia que não tem nada que a biblioteca aceite */
export const avisoDaPastaVazia = (nome: string) => `A pasta "${nome}" não tem vídeo, imagem nem música`

/**
 * O aviso do Áudio: músicas vão para Favoritos do Áudio, pastas viram pasta de áudio, o resto é recusado.
 * `pastaAberta`: o nome da pasta do disco aberta na gaveta (a música NÃO é copiada para ela: o aviso diz onde ficou).
 */
export function avisoDoAudio(e: { favoritos: number; jaEram: number; pastas: number; pastasRepetidas: number; recusadosMidia: number; recusadosOutros: number; semCaminho?: number; pastaAberta?: string }): string {
    const frases: string[] = []
    if (e.favoritos) {
        const onde = e.pastaAberta ? ` (${e.favoritos === 1 ? "não foi copiada" : "não foram copiadas"} para a pasta "${e.pastaAberta}")` : ""
        frases.push(`${plural(e.favoritos, "música", "músicas")} em Favoritos do Áudio${onde}`)
    }
    if (e.jaEram) frases.push(e.jaEram === 1 ? "1 música já estava em Favoritos" : `${e.jaEram} músicas já estavam em Favoritos`)
    if (e.pastas) frases.push(e.pastas === 1 ? "1 pasta de áudio adicionada" : `${e.pastas} pastas de áudio adicionadas`)
    if (e.pastasRepetidas) frases.push(e.pastasRepetidas === 1 ? "Esta pasta já está no Áudio" : `${e.pastasRepetidas} pastas já estavam no Áudio`)
    if (e.recusadosMidia) frases.push("Aqui só entra música ou pasta. Fotos e vídeos vão na Mídia")
    else if (e.recusadosOutros) frases.push("Aqui só entra música ou pasta")
    frases.push(avisoSemCaminho(e.semCaminho || 0))
    return juntar(...frases)
}

/** o aviso da música solta na linha de uma playlist da árvore do Áudio (só música entra numa playlist) */
export function avisoDaPlaylist(e: { entraram: number; jaEstavam: number; recusados: number; semCaminho?: number; nome: string }): string {
    return juntar(e.entraram ? `${plural(e.entraram, "música", "músicas")} na playlist "${e.nome}"` : "", e.jaEstavam ? (e.jaEstavam === 1 ? `1 música já estava na playlist "${e.nome}"` : `${e.jaEstavam} músicas já estavam na playlist "${e.nome}"`) : "", e.recusados ? "Na playlist só entra música" : "", avisoSemCaminho(e.semCaminho || 0))
}

/** soltar no Áudio pode virar Favorito? (a playlist aberta já tratou o drop; entradas, metrônomo e efeitos não são lista de músicas) */
export function audioAceitaSoltar(e: { jaTratado: boolean; playlist: boolean; aba: string | null; soLeitura: boolean }): boolean {
    if (e.jaTratado || e.playlist || e.soLeitura) return false
    return !["inputs", "metronome", "effects_library"].includes(e.aba || "")
}

// ---------------------------------------------------------------- música solta numa categoria da árvore de Shows (M4)
// O FreeShow troca a categoria da música solta numa categoria da árvore (dropActions.ts, `navigation`). Fica (decisão do André, 14/dez), mas
// nunca calada: depois do drop, um aviso com o nome da categoria e o Ctrl+Z. No Mostrar a biblioteca não muda: recusa com aviso.

export const CATEGORIA_NO_MOSTRAR = "Em Mostrar a música não muda de categoria. No Editar, abra Biblioteca, embaixo."

/** o aviso depois de trocar a categoria (`nome` null = "Sem categoria") */
export function avisoDaCategoria(quantas: number, nome: string | null): string {
    const onde = nome ? `a categoria "${nome}"` : `"Sem categoria"`
    return `${quantas === 1 ? "Música movida" : `${quantas} músicas movidas`} para ${onde} · Ctrl+Z desfaz`
}

/** o id da categoria do alvo (o `data-item` do SelectElem da árvore é o id em JSON); "all" e o que não é categoria: null (nada muda) */
export function categoriaDoAlvo(dataItem: string | null | undefined, categorias: { [id: string]: any }): { id: string | null; nome: string | null } | null {
    if (!dataItem) return null
    let id: unknown
    try {
        id = JSON.parse(dataItem)
    } catch {
        return null
    }
    if (id === "unlabeled") return { id: null, nome: null }
    if (typeof id !== "string" || !categorias?.[id]) return null
    return { id, nome: categorias[id].name || "(sem nome)" }
}
