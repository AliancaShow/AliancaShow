// Leva J (4, culto de 13/dez: "não consigo arrastar música"): soltar arquivos do Explorer na gaveta Áudio (lista e árvore).
// Antes: na lista nada acontecia (sem aviso); na árvore vinha um aviso em inglês e um arquivo sem tipo (flac/opus, conforme o Windows) virava
// "pasta de áudio" falsa (dropActions.ts, dropFileInDrawerNavigation: decide pasta por `file.type`). Aqui quem diz se é pasta é o disco (FILE_INFO).
// Música vai para Favoritos do Áudio (decisão em nome do André: aparece na hora, nada é copiado); pasta vira pasta de áudio; o resto é recusado
// com aviso. A conta e os textos moram em aliancaSoltarArquivoLogica.ts. Só a janela principal importa este arquivo.
import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { addDrawerFolder } from "../components/helpers/dropActions"
import { history } from "../components/helpers/history"
import { requestMain } from "../IPC/main"
import { audioFolders, audioPlaylists, drawerTabsData, media } from "../stores"
import { chaveNoMedia, indiceDoMedia } from "./aliancaBibliotecaMidiaLogica"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
import { getAccess } from "./profile"
import { avisoDaPlaylist, avisoDoAudio, separarSoltos, type Solto } from "./aliancaSoltarArquivoLogica"

const normalizar = (c: string) => c.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase()

/** o perfil só pode ver o Áudio? (o soltar recusa com aviso) */
export const audioSoLeitura = () => getAccess("audio").global === "read"

/** os caminhos dos arquivos soltos (o preload dá o caminho do disco de cada File) e quantos vieram SEM caminho (do navegador, de um anexo...) */
export function caminhosSoltos(e: DragEvent): { caminhos: string[]; semCaminho: number } {
    const arquivos = Array.from(e.dataTransfer?.files || [])
    const caminhos = arquivos.map((f) => ((window as any).api.showFilePath(f) as string) || "").filter(Boolean)
    return { caminhos, semCaminho: arquivos.length - caminhos.length }
}

/** pasta ou arquivo: quem diz é o disco (o tipo do File engana: flac/opus sem tipo no Windows viravam "pasta") */
async function lerSoltos(caminhos: string[]): Promise<Solto[]> {
    const itens: Solto[] = []
    for (const c of caminhos) {
        const info = await requestMain(Main.FILE_INFO, c)
        if (!info) {
            falhaAlta("soltar-audio", `não consegui ler o que foi solto: ${c}`)
            continue
        }
        itens.push({ caminho: c, pasta: !!info.folder })
    }
    return itens
}

/**
 * Soltar no Áudio. `pastaAberta`: o nome da pasta do disco aberta na lista (a música não é copiada para ela; o aviso diz onde ficou).
 * Fora de uma pasta do disco, a lista passa para Favoritos para a pessoa ver o que entrou.
 */
export async function soltarNaGavetaDeAudio(caminhos: string[], pastaAberta?: string, semCaminho = 0): Promise<void> {
    if (audioSoLeitura()) return newToast("Este perfil só pode ver o Áudio: nada foi adicionado")
    const s = separarSoltos(await lerSoltos(caminhos))

    // pastas: confere antes (o addDrawerFolder daria o aviso dele, "Este diretório já existe")
    const ja = new Set(Object.values(get(audioFolders)).map((a: any) => normalizar(a.path || "")))
    let pastas = 0
    let pastasRepetidas = 0
    for (const p of s.pastas) {
        if (ja.has(normalizar(p))) pastasRepetidas++
        else {
            addDrawerFolder({ path: p }, "audio")
            ja.add(normalizar(p))
            pastas++
        }
    }

    // músicas: Favoritos do Áudio (o mesmo formato do "favoritar" do menu: `audio` e `favourite` no `media`)
    // a chave que o `media` já usa para o arquivo (outra barra ou maiúscula): senão nasceriam duas entradas e o "já estava" não reconheceria
    const m = get(media)
    const indice = indiceDoMedia(m)
    const chaves = Array.from(new Set(s.audios.map((c) => chaveNoMedia(m, c, indice))))
    const novas = chaves.filter((c) => !(m[c]?.favourite === true && m[c]?.audio === true))
    if (novas.length) {
        media.update((a) => {
            for (const c of novas) {
                if (!a[c]) a[c] = { filter: "" } as any
                a[c].audio = true
                a[c].favourite = true
            }
            return a
        })
        if (!pastaAberta) abrirFavoritos()
    }

    const aviso = avisoDoAudio({ favoritos: novas.length, jaEram: chaves.length - novas.length, pastas, pastasRepetidas, recusadosMidia: s.midias.length, recusadosOutros: s.outros.length, semCaminho, pastaAberta: novas.length ? pastaAberta : undefined })
    if (aviso) newToast(aviso)
}

/** música solta na linha de uma PLAYLIST da árvore: entra no fim dela (Ctrl+Z desfaz, o mesmo histórico do arrastar da gaveta); o resto recusa */
export async function soltarNaPlaylist(playlistId: string, caminhos: string[], semCaminho = 0): Promise<void> {
    if (audioSoLeitura()) return newToast("Este perfil só pode ver o Áudio: nada foi adicionado")
    const lista = get(audioPlaylists)[playlistId]
    if (!lista) return falhaAlta("soltar-audio", `a playlist ${playlistId} não existe mais`)
    const s = separarSoltos(await lerSoltos(caminhos))
    const ja = new Set((lista.songs || []).map((c: string) => normalizar(c)))
    const novas = Array.from(new Set(s.audios)).filter((c) => !ja.has(normalizar(c)))
    if (novas.length) history({ id: "UPDATE", oldData: { id: playlistId }, newData: { key: "songs", data: [...(lista.songs || []), ...novas] }, location: { page: "drawer", id: "audio_playlist_key" } })
    const aviso = avisoDaPlaylist({ entraram: novas.length, jaEstavam: s.audios.length - novas.length, recusados: s.pastas.length + s.midias.length + s.outros.length, semCaminho, nome: lista.name || "sem nome" })
    if (aviso) newToast(aviso)
}

function abrirFavoritos() {
    drawerTabsData.update((a) => {
        if (!a.audio) a.audio = { enabled: true, activeSubTab: "favourites" }
        else a.audio.activeSubTab = "favourites"
        return a
    })
}
