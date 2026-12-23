// Leva 44, Editar: os gestos da folha da letra que gravam. A conta mora em aliancaEditarLetraLogica.ts; aqui: pegar o show, gravar UMA entrada de
// historico por gesto (page "edit": o history nao solta a selecao) e acertar a foto do slide no ar. Nada aqui manda nada para o telao.
import { get } from "svelte/store"
import { uid } from "uid"
import { clone } from "../components/helpers/array"
import { history } from "../components/helpers/history"
import { showsCache } from "../stores"
import { avisar } from "./aliancaAvisos"
import { cortarNaFolha, escrever, juntarNaFolha, motivoDeNaoEscrever, quebrarLinha, trocarParte, unirComACima } from "./aliancaEditarLetraLogica"
import { reapontarFotos } from "./aliancaTesoura"
import { motivoDeNaoCortar, motivoDeNaoJuntar, type RascunhoDoShow } from "./aliancaTesouraLogica"

type Rascunho = RascunhoDoShow & { [k: string]: any }
const rascunho = (showId: string): Rascunho | null => {
    const s: any = get(showsCache)[showId]
    return s ? clone(s) : null
}
const dizer = (motivo: string) => avisar(motivo, "aviso", "folha-da-letra")

function gravar(showId: string, r: Rascunho, mexeuNoLayout = false) {
    history({ id: "UPDATE", newData: mexeuNoLayout ? { data: r } : { key: "slides", data: r.slides }, oldData: { id: showId }, location: { page: "edit", id: "show_key" } })
}

/** roda `mexer` num rascunho e grava se ela disser que mudou algo (devolver algo diferente de false/null) */
function noSlide<T>(showId: string, slideId: string, mexer: (r: Rascunho) => T): T | null {
    const r = rascunho(showId)
    if (!r) return null
    const motivo = motivoDeNaoEscrever(r, slideId)
    if (motivo) {
        dizer(motivo)
        return null
    }
    const v = mexer(r)
    if (v === false || v === null) return v
    gravar(showId, r)
    return v
}

export const escreverLinha = (showId: string, slideId: string, caixa: number, linha: number, texto: string) => noSlide(showId, slideId, (r) => escrever(r, slideId, caixa, linha, texto))

/** Enter (ou colar varias linhas): grava o que esta escrito e parte no cursor, numa entrada so */
export const partirNoCursor = (showId: string, slideId: string, caixa: number, linha: number, texto: string, pos: number, novas: string[] = []) =>
    noSlide(showId, slideId, (r) => {
        escrever(r, slideId, caixa, linha, texto)
        return quebrarLinha(r, slideId, caixa, linha, pos, novas)
    })

/** Backspace no comeco da linha: devolve onde o cursor fica na linha de cima */
export const colarNaDeCima = (showId: string, slideId: string, caixa: number, linha: number, texto: string) =>
    noSlide(showId, slideId, (r) => {
        escrever(r, slideId, caixa, linha, texto)
        return unirComACima(r, slideId, caixa, linha)
    })

/** corta o slide depois de `linhaIdx` linhas. Devolve o id do slide novo */
export function cortarSlide(showId: string, slideId: string, caixa: number, linhaIdx: number, antes?: (r: Rascunho) => void): string | null {
    const r = rascunho(showId)
    if (!r) return null
    const motivo = motivoDeNaoCortar(r, slideId)
    if (motivo) {
        dizer(motivo)
        return null
    }
    antes?.(r)
    const novoId = uid()
    const res = cortarNaFolha(r, slideId, caixa, linhaIdx, novoId)
    if (!res) return null
    gravar(showId, r, res.mexeuNoLayout)
    return novoId
}

/** Ctrl+Enter: corta o slide no cursor (no meio da linha, a linha tambem se parte) */
export function cortarNoCursorDaFolha(showId: string, slideId: string, caixa: number, linha: number, texto: string, pos: number): string | null {
    const noComeco = pos <= 0
    const noFim = pos >= texto.length
    return cortarSlide(showId, slideId, caixa, noComeco ? linha : linha + 1, (r) => {
        escrever(r, slideId, caixa, linha, texto)
        if (!noComeco && !noFim) quebrarLinha(r, slideId, caixa, linha, pos)
    })
}

/** junta o slide no de cima (mesma parte). Devolve o id do que ficou */
export function juntarNoDeCima(showId: string, slideId: string): string | null {
    const r = rascunho(showId)
    if (!r) return null
    const motivo = motivoDeNaoJuntar(r, slideId)
    if (motivo) {
        dizer(motivo)
        return null
    }
    const res = juntarNaFolha(r, slideId)
    if (!res) return null
    reapontarFotos(showId, [slideId], res.anteriorId)
    gravar(showId, r, res.mexeuNoLayout)
    return res.anteriorId
}

export function mudarParte(showId: string, paiId: string, parte: { id: string; nome: string; cor: string | null }): boolean {
    return !!noSlide(showId, paiId, (r) => trocarParte(r, paiId, parte))
}
