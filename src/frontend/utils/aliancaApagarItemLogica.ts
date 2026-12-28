// AliançaShow (leva 47): os textos da pergunta antes de apagar categoria, playlist, efeito e vídeo online. Pura: sem store.
import { NOMES_NA_CONFIRMACAO, escaparHtml } from "./aliancaDestrutivoLogica"

export type TipoDeApagar = "categoria-musicas" | "categoria-efeitos" | "categoria-modelos" | "playlist" | "pasta-audio" | "efeito" | "video-online"

const NOME: { [t in TipoDeApagar]: [string, string] } = {
    "categoria-musicas": ["a categoria", "categorias"],
    "categoria-efeitos": ["a categoria", "categorias"],
    "categoria-modelos": ["a categoria", "categorias"],
    playlist: ["a playlist", "playlists"],
    "pasta-audio": ["a pasta", "pastas"],
    efeito: ["o efeito", "efeitos"],
    "video-online": ["o vídeo online", "vídeos online"]
}
const DENTRO: { [t in TipoDeApagar]?: [string, string] } = { "categoria-musicas": ["música", "músicas"], "categoria-efeitos": ["efeito", "efeitos"], "categoria-modelos": ["modelo", "modelos"] }

/** `dentro` = quantos itens moram na categoria (eles ficam, em "Sem categoria"), ou quantos áudios a playlist tem (os arquivos ficam) */
export function textoDeApagarItem(tipo: TipoDeApagar, nomes: string[], dentro: number): string {
    const n = nomes.length
    const titulo = n === 1 ? `Apagar ${NOME[tipo][0]} "${escaparHtml(nomes[0])}"?` : `Apagar ${n} ${NOME[tipo][1]}?`
    const lista = n > 1 ? "<br><br>" + [...nomes.slice(0, NOMES_NA_CONFIRMACAO).map((x) => "• " + escaparHtml(x)), ...(n > NOMES_NA_CONFIRMACAO ? [`… e mais ${n - NOMES_NA_CONFIRMACAO}`] : [])].join("<br>") : ""
    const d = DENTRO[tipo]
    let fica = ""
    if (d) fica = dentro ? `${dentro} ${dentro === 1 ? `${d[0]} fica` : `${d[1]} ficam`} na biblioteca, em "Sem categoria". ` : n === 1 ? "Ela está vazia. " : "Elas estão vazias. "
    else if (tipo === "playlist") fica = "Os áudios continuam na biblioteca. "
    else if (tipo === "pasta-audio") fica = "Os arquivos continuam no computador. "
    return `${titulo}${lista}<br><br>${fica}Ctrl+Z desfaz.`
}
