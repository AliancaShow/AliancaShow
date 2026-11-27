// AliancaShow (revisao geral 27/nov, 02#3): a conta da porta unica do "+ roteiro" (aliancaPortaRoteiro.ts).
// Pura: sem store, sem IPC. Show, midia, audio, sobreposicao e Biblia entram no MESMO lugar (o fim do roteiro, antes do rodape do Sirvo).
import type { ProjectShowRef } from "../../types/Projects"
import { posicaoDeEntradaNoCulto } from "./aliancaGavetaLogica"
import { posicaoNoBloco } from "./aliancaTiradosLogica"

export type RefDoRoteiro = { id: string; type: string; name?: string }

/** os itens validos (com id e tipo), na ordem dada; o que vier torto fica de fora e e contado em `tortos` */
export function refsValidas(refs: (RefDoRoteiro | null | undefined)[]): { validas: RefDoRoteiro[]; tortos: number } {
    const validas: RefDoRoteiro[] = []
    let tortos = 0
    for (const r of refs || []) {
        if (r && typeof r.id === "string" && r.id && typeof r.type === "string" && r.type) validas.push(r)
        else tortos++
    }
    return { validas, tortos }
}

/**
 * Poe TODOS os itens juntos, na ordem dada, no fim do roteiro: antes do rodape do Sirvo, se houver (a mesma posicao do "+" do show).
 * `jaEstavam` = quantos ja tinham item igual (mesmo tipo e id) no roteiro: entram de novo, e o aviso diz.
 */
export function inserirNoFimDoRoteiro(vivos: ProjectShowRef[], refs: RefDoRoteiro[]): { lista: ProjectShowRef[]; pos: number; jaEstavam: number } {
    const lista0 = vivos || []
    const pos = posicaoDeEntradaNoCulto("fim", lista0.length, null, posicaoNoBloco(lista0, null))
    const novos = refs.map((r) => {
        const item: any = { id: r.id, type: r.type }
        if (r.name !== undefined && r.type !== "show") item.name = r.name
        return item as ProjectShowRef
    })
    const jaEstavam = refs.filter((r) => lista0.some((v) => v && (v.type || "show") === r.type && v.id === r.id)).length
    return { lista: [...lista0.slice(0, pos), ...novos, ...lista0.slice(pos)], pos, jaEstavam }
}

/** a chave da trava de clique repetido: o MESMO conjunto de itens pedido de novo em menos de 500 ms e o mesmo pedido */
export function chaveDoPedido(refs: RefDoRoteiro[]): string {
    return refs.map((r) => r.type + ":" + r.id).join("|")
}

/** o aviso de quando entrou: um item diz o nome; varios dizem quantos */
export function avisoDeEntrada(refs: RefDoRoteiro[], jaEstavam: number): string {
    if (refs.length === 1) {
        const nome = refs[0].name || "o item"
        return jaEstavam ? `"${nome}" já estava no roteiro; entrou de novo no fim` : `"${nome}" entrou no fim do roteiro`
    }
    const base = `${refs.length} itens entraram no fim do roteiro`
    if (!jaEstavam) return base
    return `${base} (${jaEstavam} ${jaEstavam === 1 ? "já estava" : "já estavam"})`
}
