// Leva J (4, culto de 13/dez: "não consigo arrastar música"): soltar arquivos do Explorer na gaveta Áudio (lista e árvore).
// Antes: na lista nada acontecia (sem aviso); na árvore vinha um aviso em inglês e um arquivo sem tipo (flac/opus, conforme o Windows) virava
// "pasta de áudio" falsa (dropActions.ts, dropFileInDrawerNavigation: decide pasta por `file.type`). Aqui quem diz se é pasta é o disco (FILE_INFO).
// Música vai para Favoritos do Áudio (decisão em nome do André: aparece na hora, nada é copiado); pasta vira pasta de áudio; o resto é recusado
// com aviso. A conta e os textos moram em aliancaSoltarArquivoLogica.ts. Só a janela principal importa este arquivo.
import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { addDrawerFolder } from "../components/helpers/dropActions"
import { requestMain } from "../IPC/main"
import { audioFolders, drawerTabsData, media } from "../stores"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
import { getAccess } from "./profile"
import { avisoDoAudio, separarSoltos, type Solto } from "./aliancaSoltarArquivoLogica"

const normalizar = (c: string) => c.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase()

/** o perfil só pode ver o Áudio? (o soltar recusa com aviso) */
export const audioSoLeitura = () => getAccess("audio").global === "read"

/** os caminhos dos arquivos soltos (o preload dá o caminho do disco de cada File) */
export function caminhosSoltos(e: DragEvent): string[] {
    return Array.from(e.dataTransfer?.files || [])
        .map((f) => (window as any).api.showFilePath(f) as string)
        .filter(Boolean)
}

/**
 * Soltar no Áudio. `pastaAberta`: o nome da pasta do disco aberta na lista (a música não é copiada para ela; o aviso diz onde ficou).
 * Fora de uma pasta do disco, a lista passa para Favoritos para a pessoa ver o que entrou.
 */
export async function soltarNaGavetaDeAudio(caminhos: string[], pastaAberta?: string): Promise<void> {
    if (audioSoLeitura()) return newToast("Seu perfil só pode ver o Áudio: nada foi adicionado")
    const itens: Solto[] = []
    for (const c of caminhos) {
        const info = await requestMain(Main.FILE_INFO, c)
        if (!info) {
            falhaAlta("soltar-audio", `não consegui ler o que foi solto: ${c}`)
            continue
        }
        itens.push({ caminho: c, pasta: !!info.folder })
    }
    const s = separarSoltos(itens)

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
    const m = get(media)
    const novas = s.audios.filter((c) => !(m[c]?.favourite === true && m[c]?.audio === true))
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

    const aviso = avisoDoAudio({ favoritos: novas.length, jaEram: s.audios.length - novas.length, pastas, pastasRepetidas, recusados: s.midias.length + s.outros.length, pastaAberta: novas.length ? pastaAberta : undefined })
    if (aviso) newToast(aviso)
}

function abrirFavoritos() {
    drawerTabsData.update((a) => {
        if (!a.audio) a.audio = { enabled: true, activeSubTab: "favourites" }
        else a.audio.activeSubTab = "favourites"
        return a
    })
}
