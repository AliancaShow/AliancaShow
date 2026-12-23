// Leva 44: a galeria unica de modelos (Letra, Biblia, Listas). So a conta: de que aba e cada modelo, o que esta valendo, onde a janela abre.
// Sem stores e sem DOM. Quem grava: aliancaGaleriaAcoes.ts.
import type { TipoDeModelo } from "./aliancaGaleria"
import { ehModeloDaLista } from "./aliancaListaLogica"
import { categoriasDaLista, modelosDaLista, TODOS, type CategoriaDaLista, type ModeloDaLista } from "./aliancaModelosLogica"
import { casaDe, SLIDE, versoesDoModelo, type QuantasVersoes, type Visual } from "./aliancaVisualLogica"

export const CATEGORIA_BIBLIA = "scripture"
export type Versoes = "1" | QuantasVersoes
export const TODAS_AS_VERSOES: Versoes[] = ["1", "2", "3", "4"]
type Mapa = { [id: string]: any }

/** a aba de um modelo */
export const tipoDoModelo = (m: any): TipoDeModelo => (ehModeloDaLista(m) ? "listas" : m?.category === CATEGORIA_BIBLIA ? "biblia" : "letra")

const doTipo = (modelos: Mapa, tipo: TipoDeModelo): Mapa => Object.fromEntries(Object.entries(modelos || {}).filter(([, m]) => tipoDoModelo(m) === tipo))

/** os modelos da aba, por nome. `valendo` entra mesmo sendo de outra aba (uma tela pode usar na Biblia um modelo que nao e de Biblia) */
export function modelosDaAba(modelos: Mapa, categorias: Mapa, f: { tipo: TipoDeModelo; categoria?: string; busca?: string; valendo?: string }): ModeloDaLista[] {
    const lista = modelosDaLista(doTipo(modelos, f.tipo), categorias, { categoria: f.categoria || TODOS, busca: f.busca })
    const v = f.valendo && modelos?.[f.valendo]
    if (!v || (f.categoria || TODOS) !== TODOS || lista.some((m) => m.id === f.valendo) || tipoDoModelo(v) === f.tipo) return lista
    return [...modelosDaLista({ [f.valendo as string]: v }, categorias, { categoria: TODOS, busca: f.busca }), ...lista]
}

/** as categorias da aba Letra: sem as que so guardam Biblia ou Lista. Vazia aparece (acabou de ser criada) */
export function categoriasDaLetra(modelos: Mapa, categorias: Mapa, traduzir?: (k: string) => string): CategoriaDaLista[] {
    const deFora = new Set(
        Object.values(modelos || {})
            .filter((m) => tipoDoModelo(m) === "listas")
            .map((m) => m.category)
    )
    const letra = doTipo(modelos, "letra")
    return categoriasDaLista(letra, categorias, traduzir).filter((c) => c.id !== CATEGORIA_BIBLIA && c.id !== "alianca_lista" && (c.total || !deFora.has(c.id)))
}

/** o modelo que vale na tela: id, ou "" = sem troca (o slide como foi feito) */
export function valendoNaTela(v: Visual | null, modelos: Mapa, saidaId: string, tipo: TipoDeModelo, versoes: Versoes = "1"): string {
    if (tipo !== "biblia") return limpa(casaDe(v, saidaId, "musica"))
    const base = limpa(casaDe(v, saidaId, "biblia"))
    if (versoes === "1") return base
    const doModelo = base ? versoesDoModelo(modelos?.[base]) : {}
    if (versoes in doModelo) return limpa(doModelo[versoes])
    return limpa((v?.saidas?.[saidaId] as any)?.[`biblia${versoes}`])
}
const limpa = (casa: string | undefined) => (!casa || casa === SLIDE ? "" : casa)

/** o modelo de 2, 3 e 4 versoes mora no modelo da Biblia: as outras telas que usam o mesmo mudam junto */
export function outrasComOMesmo(v: Visual | null, telas: { id: string; nome: string }[], saidaId: string): { id: string; nome: string }[] {
    const base = limpa(casaDe(v, saidaId, "biblia"))
    return base ? telas.filter((t) => t.id !== saidaId && limpa(casaDe(v, t.id, "biblia")) === base) : []
}

/** ha um versiculo no ar nesta tela? A Biblia da biblioteca sai como "temp"; a do roteiro e uma apresentacao com referencia de Biblia */
export function versiculoNoAr(saida: any, shows: Mapa): boolean {
    const s = saida?.enabled === false ? null : saida?.out?.slide
    if (!s?.id) return false
    if (s.id === "temp") return true
    if (shows?.[s.id]?.reference?.type === "scripture") return true
    return Object.keys(s.foto?.slide?.customDynamicValues || s.customDynamicValues || {}).some((k) => k.startsWith("scripture"))
}

type Ret = { left: number; top: number; right: number; bottom: number }
/** a janela inteira cabe na tela: em cima do botao se der, senao embaixo, senao encostada na borda; sem botao, no centro */
export function lugarDaGaleria(botao: Ret | null, janela: { w: number; h: number }, quer: { w: number; h: number }, borda = 16, vao = 8): { left: number; top: number; width: number; height: number } {
    const width = Math.min(quer.w, janela.w - borda * 2)
    const height = Math.min(quer.h, janela.h - borda * 2)
    const preso = (n: number, max: number) => Math.round(Math.max(borda, Math.min(n, max - borda)))
    if (!botao) return { left: Math.round((janela.w - width) / 2), top: Math.round((janela.h - height) / 2), width, height }
    const cabeEmCima = botao.top - vao - height >= borda
    return { left: preso(botao.left, janela.w - width), top: preso(cabeEmCima ? botao.top - vao - height : botao.bottom + vao, janela.h - height), width, height }
}

const AMOSTRA: [RegExp, string][] = [
    [/\{scripture\d*_(reference|ref)[a-z_]*\}/gi, "Salmos 23.1"],
    [/\{scripture\d*_(number|verse_number|verses)\}/gi, "1"],
    [/\{scripture\d*_book[a-z_]*\}/gi, "Salmos"],
    [/\{scripture\d*_chapter\}/gi, "23"],
    [/\{scripture\d*_name[a-z_]*\}/gi, "Almeida"],
    [/\{scripture\d*_text[a-z_]*\}/gi, "O Senhor é o meu pastor; nada me faltará."],
    [/\{slide_text[a-z_]*\}/gi, "Letra da música"],
    [/\{lista_nome\}/gi, "Nome da pessoa"],
    [/\{lista_foto\}/gi, "Foto"],
    [/\{lista_[a-z_]+\}/gi, "Complemento"]
]
/** a miniatura mostra um exemplo no lugar dos codigos ({scripture_text}, {lista_nome}) */
export function comAmostra(itens: any[]): any[] {
    return (itens || []).map((i) => {
        if (!JSON.stringify(i?.lines || "").match(/\{(scripture|slide_text|lista_)/)) return i
        const novo = JSON.parse(JSON.stringify(i))
        for (const l of novo.lines || []) for (const t of l?.text || []) if (typeof t?.value === "string") t.value = AMOSTRA.reduce((s, [r, x]) => s.replace(r, x), t.value)
        return novo
    })
}
