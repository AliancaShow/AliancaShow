// AliancaShow (cabine 30/nov, "botao direito no capitulo so tem 'Criar show', e ele joga no Louvor"): as decisoes do "＋ roteiro" da Biblia,
// sem stores nem componentes (o teste le sem carregar o app). Quem age e aliancaBibliaNoCulto.
//
// Por que o "Criar show" caia no Louvor: createScriptureShow (scripture.ts, fecho) grava o show com `remember: { project, index: activeShow.index + 1 }`,
// isto e, LOGO DEPOIS do item aberto no centro (no culto, quase sempre uma musica do bloco Louvor), e ainda abre o show novo. O "＋ roteiro" da
// Biblia vai pela porta unica (aliancaPortaRoteiro): no fim do roteiro, antes do rodape do Sirvo, sem abrir nada.
//
// Por que varios versiculos caem num slide: getScriptureShow (scripture.ts, fecho) agrupa pelos ajustes globais da Biblia (smartSplit ligado
// por padrao, ou `versesPerSlide`, 3). Aprovo 3 (Andre 30/nov): getScriptureShow(conteudo, true) da um versiculo por slide, sem a divisao
// inteligente, no ＋ roteiro, no ＋ do capitulo e no arrastar. O telao ao vivo segue os ajustes do
// operador. Ainda agrupam como antes: o "Por no culto" das marcacoes (aliancaGaveta, vigiado: espera aprovo) e o projeto importado com
// referencia (generateScriptureShowFromReference, do FreeShow).

/** a selecao da gaveta (o `activeScripture.reference`) */
export type RefDaGaveta = { book: number | string; chapters: (number | string)[]; verses: (number | string)[][] }

/** uma entrada do `scriptureHistory` (playScripture grava a cada envio ao telao; a ultima e a que esta no ar) */
export type Tocado = { tabId?: string; book?: number | string; chapter?: number | string; verse?: (number | string)[] }

/** o pedido para a gaveta reabrir uma referencia sem tocar (o `openScripture` com `play: false`) */
export type Reabrir = { book: number | string; chapter: number | string; verses: (number | string)[]; play: false }

/** o que o botao direito guardou do numero do capitulo (Scripture.svelte): a aba da gaveta, a Biblia da previa, o livro e o capitulo clicados */
export type MarcaDoCapitulo = { aba: string; biblia: string; livro: number | string; capitulo: string }

export const AVISO_CAPITULO_INCOMPLETO = "Não entrou no roteiro: a Bíblia não devolveu o capítulo inteiro. Tente de novo."

/** o que o "＋ Adicionar ao roteiro" pede: o capitulo inteiro (botao direito no numero do capitulo) ou a selecao de versiculos da tela */
export type PedidoDaBiblia = "capitulo" | "selecao"

/** a classe `#layout` do elemento `.context` em que o botao direito foi dado (o mesmo criterio do ContextMenu do FreeShow) */
export function classeDoMenu(classes: Iterable<string> | null | undefined): string {
    for (const c of classes || []) if (c.startsWith("#")) return c
    return ""
}

/** null = o clique nao e do "＋ roteiro" da Biblia (segue para quem trata os outros menus: a biblioteca nao tem destino para versiculos) */
export function pedidoDaBibliaNoMenu(id: string, classe: string): PedidoDaBiblia | null {
    if (id !== "alianca_roteiro") return null
    if (classe === "#scripture_chapter") return "capitulo"
    if (classe === "#scripture_verse") return "selecao"
    return null
}

const textos = (lista: (number | string)[] | undefined) => (lista || []).map(String)
const mesmoConjunto = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join(",") === [...b].sort().join(",")

/** os numeros dos versiculos de um capitulo (o `data.verses` do capitulo da Biblia; sem numero, a posicao) */
export function versiculosDoCapitulo(dados: { number?: number | string }[] | null | undefined): number[] {
    return (dados || []).map((v, i) => Number(v?.number ?? i + 1)).filter((n) => Number.isFinite(n) && n > 0)
}

/**
 * O conteudo que a Biblia montou (getActiveScripturesContent, o 1o da colecao) e mesmo o capitulo pedido inteiro? null = sim; senao o aviso.
 * Versiculo partido (smartSplit, "1_1", "1_2") conta pelo numero base.
 */
export function conferirCapitulo(p: {
    conteudo: { bookId?: number | string; chapters?: (number | string)[]; activeVerses?: (number | string)[][] } | null | undefined
    livro: number | string
    capitulo: number | string
    versiculos: number
}): string | null {
    const c = p.conteudo
    if (!c || String(c.bookId) !== String(p.livro)) return AVISO_CAPITULO_INCOMPLETO
    if (c.chapters?.length !== 1 || String(c.chapters[0]) !== String(p.capitulo)) return AVISO_CAPITULO_INCOMPLETO
    const base = new Set((c.activeVerses?.[0] || []).map((v) => String(v).split("_")[0]))
    if (c.activeVerses?.length !== 1 || !p.versiculos || base.size !== p.versiculos) return AVISO_CAPITULO_INCOMPLETO
    return null
}

/** a selecao continua a mesma (livro, capitulos e versiculos; numero ou texto tanto faz)? Recusa o show que montou com a selecao trocada no meio */
export function mesmaReferencia(a: RefDaGaveta | undefined, b: RefDaGaveta | undefined): boolean {
    if (!a || !b) return a === b
    if (String(a.book) !== String(b.book)) return false
    if (textos(a.chapters).join(",") !== textos(b.chapters).join(",")) return false
    if (a.verses.length !== b.verses.length) return false
    return a.verses.every((v, i) => mesmoConjunto(textos(v), textos(b.verses[i])))
}

/**
 * Com a Biblia no ar, o proximo "avancar" (seta, botao, remoto) anda a partir da SELECAO da gaveta, em blocos do tamanho dela: um capitulo inteiro
 * selecionado mandaria o capitulo seguinte inteiro ao telao. Depois de por no roteiro, a gaveta volta ao versiculo que esta no ar (a ultima
 * entrada do historico de envio). null = nada a fazer: Biblia fora do ar, historico vazio, outra Biblia (aba) ou a selecao ja e a do ar.
 *
 * Limite conhecido (playScripture, scripture.ts, fecho): o historico guarda so `chapters[0]` e `verses[0]`. Uma passagem no ar que cruza
 * capitulos (Jo 3:35-4:2) volta so com a 1a parte (Jo 3:35-36); o proximo avancar anda a partir dela, em blocos do tamanho dela. Mesmo assim
 * restaurar e o lado seguro: sem restaurar, o avancar andaria a partir do capitulo inteiro selecionado e mandaria o capitulo seguinte ao telao.
 */
export function voltaParaONoAr(p: { noAr: boolean; aba: string; ultimoTocado: Tocado | undefined; selecao: RefDaGaveta | undefined }): Reabrir | null {
    const t = p.ultimoTocado
    if (!p.noAr || !t || t.book === undefined || t.chapter === undefined || !t.verse?.length) return null
    if (t.tabId !== p.aba) return null
    const noAr: RefDaGaveta = { book: t.book, chapters: [t.chapter], verses: [t.verse] }
    if (mesmaReferencia(noAr, p.selecao)) return null
    return { book: t.book, chapter: t.chapter, verses: [...t.verse], play: false }
}
