// Leva J, fatia 4 (André 14/dez): copiar e colar blocos e itens do roteiro, entre cultos. A conta, sem store nem DOM.
//   - o bloco copiado leva o cabeçalho (nome, cor, notas, ajustes) e os itens dele; nunca as marcas do Sirvo, a hora, o id nem o "(removido no Sirvo)";
//   - o rodapé "Fora do roteiro" e as linhas de aviso de música não vão;
//   - onde entra: bloco = logo depois do bloco do lugar (ou antes do rodapé); itens = no fim do bloco do lugar (sem lugar: recusa).
import type { ProjectShowRef } from "../../types/Projects"
import { copiaDoItem } from "./aliancaCultoAtualLogica"
import { ehAvisoDeMusica } from "./aliancaRoteiroAvisos"
import { ehSecao, fimDaSecao, posicaoDoNovoBloco, secaoDe } from "./aliancaRoteiroBlocosLogica"
import { papelDoItem } from "./aliancaSirvoProjeto"

type Ref = ProjectShowRef

const PREFIXO_REMOVIDO = /^\(removido no Sirvo\)\s*/

/** o bloco que começa em `cabecalho`: o cabeçalho e o que vem embaixo até a próxima seção */
export function itensDoBloco(lista: Ref[], cabecalho: number): Ref[] {
    if (!ehSecao(lista[cabecalho])) return []
    return lista.slice(cabecalho, fimDaSecao(lista, cabecalho))
}

/** a cópia que entra no roteiro: sem Sirvo, sem `index`; a seção ganha id novo e perde a hora (e o prefixo e a cor da lápide) */
export function prepararColagem(refs: Ref[], novoId: () => string): Ref[] {
    const fora: Ref[] = []
    for (const ref of refs) {
        if (!ref || typeof ref !== "object") continue
        if (ehAvisoDeMusica(ref)) continue
        const papel = papelDoItem(ref)
        if (papel === "rodape") continue
        const c: any = copiaDoItem(ref as any)
        delete c.index
        delete c.played
        // revisão B9: a seleção do roteiro traz o nome de EXIBIÇÃO do show; o show tem o nome dele (o FreeShow apagava ao duplicar)
        if ((c.type || "show") === "show") delete c.name
        if (c.type === "section") {
            c.id = novoId()
            if (c.data && typeof c.data === "object") {
                delete c.data.time
                if (!Object.keys(c.data).length) delete c.data
            }
            if (papel === "lapide") {
                c.name = String(c.name || "").replace(PREFIXO_REMOVIDO, "")
                delete c.color
            }
        }
        fora.push(c)
    }
    return fora
}

/** só seções (Ctrl+C num cabeçalho do operador): cola, mas avisa que os itens não foram junto */
export const soSecoes = (refs: Ref[]): boolean => refs.length > 0 && refs.every((r) => ehSecao(r))

export type Destino = { indice: number } | { recusa: string }

/**
 * Revisão M3: os índices da seleção que ainda apontam para o MESMO item (id igual). A lista anda (o Sirvo pôs uma música acima) e o
 * `selected` guarda o índice velho: só vale o que confere. `mudou` = havia seleção e nada conferiu (nunca cai calado no fim).
 */
export function indicesConferidos(lista: { id: string }[], sel: { id?: string; index?: number }[] | null | undefined): { indices: number[]; mudou: boolean } {
    const dados = (sel || []).filter((d) => d && Number.isInteger(d.index))
    const indices = dados.filter((d) => lista[d.index!]?.id === d.id).map((d) => d.index!)
    return { indices, mudou: dados.length > 0 && indices.length < dados.length }
}

export const ESCOLHA_O_BLOCO = "Escolha o bloco: botão direito num item ou bloco → Colar aqui."

/**
 * Onde a colagem entra. `lugar` = a posição do item/cabeçalho do botão direito ou da seleção (null = espaço vazio / sem seleção).
 *   bloco: depois do bloco do lugar; sem lugar, no rodapé ou abaixo dele: antes do rodapé (posicaoDoNovoBloco);
 *   itens: no fim do bloco do lugar (item solto do começo: no fim dos soltos); sem lugar ou no rodapé: recusa.
 */
export function destinoDoColar(lista: Ref[], bloco: boolean, lugar: number | null): Destino {
    if (bloco) return { indice: posicaoDoNovoBloco(lista, lugar) }
    if (lugar === null || !Number.isInteger(lugar) || lugar < 0 || lugar >= lista.length) return { recusa: ESCOLHA_O_BLOCO }
    if (papelDoItem(lista[lugar]) === "rodape") return { recusa: ESCOLHA_O_BLOCO }
    const s = secaoDe(lista, lugar)
    if (s < 0) {
        const primeira = lista.findIndex((i) => ehSecao(i))
        return { indice: primeira >= 0 ? primeira : lista.length }
    }
    return { indice: fimDaSecao(lista, s) }
}

/** o nome do bloco que começa em `cabecalho` (para os avisos) */
export const nomeDoBloco = (item: Ref | undefined): string => String(item?.name || "").replace(PREFIXO_REMOVIDO, "") || "(sem nome)"

export function textoDoCopiado(bloco: string | null, itens: number, nome: string): string {
    if (bloco !== null) return `Bloco “${bloco}” copiado (${itens} ${itens === 1 ? "item" : "itens"})`
    return itens === 1 ? `“${nome}” copiado` : `${itens} itens copiados`
}

export function textoDoColado(bloco: string | null, itens: number, ondeBloco: string | null): string {
    if (bloco !== null) return `Bloco “${bloco}” colado ${ondeBloco ? `depois de “${ondeBloco}”` : "no fim do roteiro"}`
    const quanto = itens === 1 ? "1 item colado" : `${itens} itens colados`
    return ondeBloco ? `${quanto} em “${ondeBloco}”` : quanto
}

/** o que conferir depois de colar: o que pode ter sumido deste computador */
export type Conferir = {
    tipo: "show" | "arquivo" | "overlay" | "effect"
    chave: string
    nome: string
}
const ARQUIVO = ["video", "image", "audio", "pdf", "ppt"]
export function oQueConferir(refs: Ref[]): Conferir[] {
    const l: Conferir[] = []
    for (const r of refs) {
        const t = r.type || "show"
        const nome = String(r.name || r.id || "")
        if (t === "show") l.push({ tipo: "show", chave: r.id, nome })
        else if (ARQUIVO.includes(t) && !/^https?:/i.test(r.id))
            l.push({
                tipo: "arquivo",
                chave: r.id,
                nome: nome.split(/[\\/]/).pop() || nome
            })
        else if (t === "overlay") l.push({ tipo: "overlay", chave: r.id, nome })
        else if (t === "effect") l.push({ tipo: "effect", chave: r.id, nome })
    }
    return l
}

export function textoDosAusentes(nomes: string[]): string {
    if (!nomes.length) return ""
    const n = nomes.length
    return `${n === 1 ? "1 item não existe" : `${n} itens não existem`} mais neste computador: ${nomes.slice(0, 3).join(", ")}${n > 3 ? "…" : ""}`
}
