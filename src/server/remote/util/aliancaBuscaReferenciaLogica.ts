/**
 * AliancaShow (leva K, A5): a busca de referencia do CELULAR (Remote) usa a mesma conta do painel da Biblia (aliancaBibliaLivrosLogica), com o
 * desempate de fora ("jo" + numero = Jó primeiro, João logo depois, REGRA_DO_EMPATE). Antes o celular tinha a conta dele (findBookInArray:
 * exato, comeco, CONTEM): "na" achava Jonas, "jo 3 16" era o primeiro livro que comecasse com "jo".
 *
 * Regras:
 * - Referencia so com numero depois do livro ("jo 3", "jo3:16", "1 jo 4 8"). So o livro ("jo") nao e referencia: segue a busca por texto.
 * - Ambiguo ("ma 5") ou empate ("jo 3 16"): uma linha por livro, nenhum escolhido sozinho. Projetar e sempre o toque num versiculo.
 * - "jo 3" (capitulo sem versiculo): uma linha por livro que so ABRE o capitulo no celular (nao projeta).
 * - Busca de texto com livro ("jo amor"): o livro so vale com nome EXATO, ou sigla exata de 3 letras ou mais ou com numero ("rom", "1jo";
 *   nunca so pelo comeco de uma sigla). Sigla de 2 letras e palavra comum ("os" = Oseias, "na" = Naum, "de"): "os filhos", "na cruz" e
 *   "de graça" continuam busca de texto em toda a Biblia.
 */
import { interpretarBusca, montarChaves, referenciasDaBusca, type ChavesDoLivro, type LivroDaBiblia, type ReferenciaRapida } from "../../../frontend/utils/aliancaBibliaLivrosLogica"

const guardadas = new WeakMap<object, ChavesDoLivro[]>()

/** as chaves de uma Biblia, uma vez por lista de livros */
export function chavesDaBiblia(livros: LivroDaBiblia[] | null | undefined): ChavesDoLivro[] {
    if (!livros?.length) return []
    const ja = guardadas.get(livros)
    if (ja) return ja
    const chaves = montarChaves(livros)
    guardadas.set(livros, chaves)
    return chaves
}

/** as referencias para o texto digitado (vazio = nao e referencia: a busca por texto segue) */
export function resultadosDaBusca(texto: string, chaves: ChavesDoLivro[]): ReferenciaRapida[] {
    const busca = interpretarBusca(texto, chaves, "fora")
    if (busca.tipo !== "livro" || !/\d/.test(busca.resto)) return []
    return referenciasDaBusca(busca, chaves).filter((r) => r.capitulo !== null)
}

/** o livro de uma palavra da busca combinada ("jo amor"): so nome ou sigla exatos; senao null (busca em toda a Biblia) */
export function livroDaBuscaCombinada(chaves: ChavesDoLivro[], palavra: string): number | null {
    if (/\d\s*$/.test(palavra) && !/^[123]\s*\p{L}/u.test(palavra)) return null
    const busca = interpretarBusca(palavra, chaves, "fora")
    if (busca.tipo !== "livro" || busca.resto.trim() || !busca.escolhido) return null
    const e = busca.escolhido
    if (e.nivel > 2 || e.soPorSigla) return null
    // nivel 1 = sigla: so com 3 letras ou mais, ou com numero ("1jo")
    if (e.nivel === 1 && busca.parte.replace(/[^\p{L}]/gu, "").length < 3 && !/^\s*[123iI]/.test(busca.parte)) return null
    return e.numero
}
