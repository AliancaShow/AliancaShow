// AliancaShow (revisao geral 27/nov, 02#6): acao destrutiva da biblioteca ("Tirar da biblioteca", "Apagar do computador") so no que o operador VE.
// Diferente de `alvosDoMenu` (aliancaPastasMidia.ts, fecho), que junta os MARCADOS de outras categorias fora da tela: aqui vale so a selecao.
// Pura: sem store. O texto da confirmacao vai para a JanelaConfirmar, que desenha HTML: todo nome de arquivo e escapado.
import { dicaSegura } from "./aliancaDica"

/** os caminhos da selecao (cartoes de midia: `path`, ou `id`), sem repetir, na ordem da selecao. Marcados de fora da tela NAO entram */
export function caminhosDaSelecao(dados: unknown[] | null | undefined): string[] {
    const saida: string[] = []
    for (const d of dados || []) {
        const c = typeof d === "string" ? d : (d as any)?.path || (d as any)?.id || ""
        if (typeof c === "string" && c && !saida.includes(c)) saida.push(c)
    }
    return saida
}

/** texto como TEXTO no {@html} da JanelaConfirmar: a mesma regra das dicas (aliancaDica), uma implementacao so */
export const escaparHtml = (texto: string): string => dicaSegura(texto)

/** o nome do arquivo (sem a pasta) */
export function nomeDoArquivo(caminho: string): string {
    return caminho.split(/[\\/]/).filter(Boolean).pop() || caminho
}

export const NOMES_NA_CONFIRMACAO = 12

/**
 * O texto (HTML) da confirmacao UNICA: quantos e quais (ate 12 nomes; o resto vira "e mais N"). `acao`:
 *   "tirar"  = sai do programa, o arquivo fica no computador (Ctrl+Z desfaz);
 *   "apagar" = vai para a Lixeira do Windows.
 */
export function textoDaConfirmacao(acao: "tirar" | "apagar", caminhos: string[]): string {
    const n = caminhos.length
    const qual = n === 1 ? "este arquivo" : `estes ${n} arquivos`
    const titulo = acao === "tirar" ? `Tirar ${qual} da biblioteca?` : `Mandar ${qual} para a Lixeira do Windows?`
    const nomes = caminhos.slice(0, NOMES_NA_CONFIRMACAO).map((c) => "• " + escaparHtml(nomeDoArquivo(c)))
    if (n > NOMES_NA_CONFIRMACAO) nomes.push(`… e mais ${n - NOMES_NA_CONFIRMACAO}`)
    const nota = acao === "tirar" ? "O arquivo continua no computador. Ctrl+Z desfaz." : "O Windows ainda confirma cada arquivo antes de apagar."
    return `${titulo}<br><br>${nomes.join("<br>")}<br><br>${nota}`
}
