// AliancaShow (revisao geral 27/nov, 02#3): a conta da porta unica do "+ roteiro" (aliancaPortaRoteiro.ts).
// Pura: sem store, sem IPC. Leva J (André 14/dez): nada entra mais "no fim do roteiro". Show, mídia, áudio, sobreposição, Bíblia e as marcações
// entram no FIM DO BLOCO que o operador escolheu (o seletor "Adicionar em qual bloco?" ou o submenu "Adicionar ao roteiro → bloco").
import type { ProjectShowRef } from "../../types/Projects"
import { ehBloco, fimDaSecao, posicaoDoNovoBloco } from "./aliancaRoteiroBlocosLogica"

/** `data` vai junto quando vem (câmera: `groupId`; player: os dados do vídeo) */
export type RefDoRoteiro = {
    id: string
    type: string
    name?: string
    data?: any
}

/** onde entra: no fim do bloco deste cabeçalho; `semBlocos` = culto sem blocos (antes do rodapé, ou no fim) */
export type DestinoDoRoteiro = { cabecalhoId: string } | { semBlocos: true }

/** os itens validos (com id e tipo), na ordem dada; o que vier torto fica de fora e e contado em `tortos` */
export function refsValidas(refs: (RefDoRoteiro | null | undefined)[]): {
    validas: RefDoRoteiro[]
    tortos: number
} {
    const validas: RefDoRoteiro[] = []
    let tortos = 0
    for (const r of refs || []) {
        if (r && typeof r.id === "string" && r.id && typeof r.type === "string" && r.type) validas.push(r)
        else tortos++
    }
    return { validas, tortos }
}

const refParaItem = (r: RefDoRoteiro): ProjectShowRef => {
    const item: any = { id: r.id, type: r.type }
    if (r.name !== undefined && r.type !== "show") item.name = r.name
    if (r.data !== undefined && r.data !== null) item.data = JSON.parse(JSON.stringify(r.data))
    return item as ProjectShowRef
}

/**
 * Põe TODOS os itens juntos, na ordem dada, no FIM do bloco do destino (antes da próxima seção). `bloco` = o nome do bloco (para o aviso).
 * O cabeçalho sumiu (Sirvo, outro PC, Ctrl+Z com o seletor aberto): recusa, nunca põe em outro lugar.
 * `jaEstavam` = quantos já tinham item igual (mesmo tipo e id) no roteiro: entram de novo, e o aviso diz.
 */
export function inserirNoBloco(
    vivos: ProjectShowRef[],
    refs: RefDoRoteiro[],
    destino: DestinoDoRoteiro
):
    | {
          lista: ProjectShowRef[]
          pos: number
          jaEstavam: number
          bloco: string | null
      }
    | { recusa: string } {
    const lista0 = vivos || []
    let pos: number
    let bloco: string | null = null
    if ("semBlocos" in destino) {
        // revisão B3: o culto ganhou blocos com o seletor aberto (o Sirvo mandou): recusa, nunca cai calado no fim do último bloco
        if (lista0.some((v) => ehBloco(v as any))) return { recusa: "o roteiro mudou e agora tem blocos. Escolha de novo." }
        pos = posicaoDoNovoBloco(lista0, null)
    } else {
        const cab = lista0.findIndex((v) => v && v.type === "section" && v.id === destino.cabecalhoId)
        if (cab < 0)
            return {
                recusa: "o roteiro mudou e esse bloco não existe mais. Escolha de novo."
            }
        pos = fimDaSecao(lista0, cab)
        bloco = String(lista0[cab].name || "").trim() || "(sem nome)"
    }
    const novos = refs.map(refParaItem)
    const jaEstavam = refs.filter((r) => lista0.some((v) => v && (v.type || "show") === r.type && v.id === r.id)).length
    return {
        lista: [...lista0.slice(0, pos), ...novos, ...lista0.slice(pos)],
        pos,
        jaEstavam,
        bloco
    }
}

/** a chave da trava de clique repetido: o MESMO conjunto de itens pedido de novo para o MESMO bloco em menos de 500 ms e o mesmo pedido */
export function chaveDoPedido(refs: RefDoRoteiro[], destino?: DestinoDoRoteiro): string {
    const onde = !destino ? "" : "semBlocos" in destino ? ">sem" : ">" + destino.cabecalhoId
    return refs.map((r) => r.type + ":" + r.id).join("|") + onde
}

/** o aviso de quando entrou: um item diz o nome e o bloco; vários dizem quantos */
export function avisoDeEntrada(refs: RefDoRoteiro[], jaEstavam: number, bloco: string | null): string {
    const onde = bloco ? `em “${bloco}”` : "no roteiro"
    if (refs.length === 1) {
        const nome = refs[0].name || "o item"
        return jaEstavam ? `“${nome}” já estava no roteiro; entrou de novo ${onde}` : `“${nome}” entrou ${onde}`
    }
    const base = `${refs.length} itens entraram ${onde}`
    if (!jaEstavam) return base
    return `${base} (${jaEstavam} ${jaEstavam === 1 ? "já estava" : "já estavam"})`
}
