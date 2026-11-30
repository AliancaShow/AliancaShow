// AliancaShow (30/nov, Andre: "quando alguem troca uma musica ou adiciona um video ou uma foto durante o culto, nao ha aviso"): o que CHEGOU
// ao projeto do culto numa passada do Sirvo (aliancaSirvoMontar), para o aviso "Novo item: [nome] chegou". Puro: sem store, com teste.
//
// Moldura nunca conta: cabecalho, lapide e rodape do Sirvo (papelDoItem) e as secoes do operador. O AVISO de musica (secao `smf_<linha>`
// com `data.sirvoMusica`, aliancaSirvoMusicas.itemDe) CONTA: e a musica nova do Sirvo que ainda falta no PC.
//
// Item com marca do Sirvo conta pela MARCA (a linha do Sirvo), nao pelo id: a mesma linha muda de id sem nada chegar
// (aviso -> show quando o operador cria/importa a musica, revisa o rascunho `sn_` ou responde "E esta"; aviso "Falta criar" ->
// aviso "Rascunho" muda so o nome; versao nova de um material troca o caminho no lugar). Marca nova = chegou.
//
// Troca de musica no Sirvo (lido no codigo): a marca e `rundown_musicas.id`, o id da LINHA. Se o Sirvo apaga a linha e cria
// outra, a marca e nova e conta. Se ele edita a linha (muda o show_id ou o nome), a marca FICA e so o objeto muda no lugar
// (musicasNaFamilia -> ajustarMarcado). Por isso, com a mesma marca, conta como chegada:
//   - show A -> show B (outro show), salvo quando A era o rascunho `sn_` da propria linha;
//   - show -> aviso (trocou por uma musica que falta no PC);
//   - aviso -> aviso com OUTRO nome de musica (os prefixos "Falta criar/Falta no PC/Rascunho" nao contam).
// Nao conta aviso -> show: a conta nao sabe o nome do show para separar "a linha foi resolvida" de "trocou por uma que existe";
// o caso comum (resolver a linha) vence. Material com a mesma marca nunca conta (versao nova nao e item novo).
//
// Sem marca (o que nao veio do Sirvo): conta por chave (tipo + id) e por exemplar; mover nao e chegada. Todos os itens de
// `antes` alimentam essa conta, para a copia que perdeu a marca repetida (tirarMarcasRepetidas) nao parecer nova.
import type { ProjectShowRef } from "../../types/Projects"
import { marcaDoMaterial } from "./aliancaSirvoMaterialConta"
import { idDoRascunho, marcaDe as marcaDeMusica } from "./aliancaSirvoMusicas"
import { papelDoItem } from "./aliancaSirvoProjeto"

type Ref = ProjectShowRef | null | undefined

const chave = (r: ProjectShowRef) => `${r.type || "show"}|${r.id}`
const ehSecao = (r: ProjectShowRef) => r.type === "section"
const valido = (r: Ref): r is ProjectShowRef => !!r && typeof r === "object" && !!r.id

/** entra na conta: tudo com id, menos a moldura do Sirvo (papelDoItem) e as secoes do operador (secao sem marca de musica) */
const contaComo = (r: Ref): r is ProjectShowRef => valido(r) && !papelDoItem(r) && (!ehSecao(r) || !!marcaDeMusica(r))

const PREFIXOS_AVISO = /^\s*(⚠\s*Falta (?:criar|no PC):|✎\s*Rascunho:)\s*/i
const SUFIXO_RASCUNHO = /\s*—\s*revise em .*$/i

/** o nome da musica dentro do texto do aviso ("⚠ Falta criar: X", "✎ Rascunho: X — revise em ..."); "" se nao ha */
export function nomeNoAviso(nome: unknown): string {
    const n = String(nome ?? "")
        .replace(PREFIXOS_AVISO, "")
        .replace(SUFIXO_RASCUNHO, "")
        .trim()
    return n.toLowerCase() === "música" ? "" : n // "música" e o que desejadoDe poe quando o Sirvo nao manda nome
}

/** a mesma linha de musica do Sirvo, antes e depois: trocou de musica? (ver o comentario do topo) */
function trocouDeMusica(antes: ProjectShowRef, depois: ProjectShowRef, marca: string): boolean {
    const a = ehSecao(antes)
    const d = ehSecao(depois)
    if (a && !d) return false // aviso -> show: a linha foi resolvida
    if (!a && d) return true // show -> aviso
    if (!a && !d) return antes.id !== depois.id && antes.id !== idDoRascunho(marca)
    return nomeNoAviso(antes.name).toLowerCase() !== nomeNoAviso(depois.name).toLowerCase()
}

/** os itens de `depois` que chegaram nesta passada (ver o comentario do topo), na ordem de `depois` */
export function itensQueChegaram(antes: Ref[] | null | undefined, depois: Ref[] | null | undefined): ProjectShowRef[] {
    const listaAntes = Array.isArray(antes) ? antes : []
    const listaDepois = Array.isArray(depois) ? depois : []

    const musicaAntes = new Map<string, ProjectShowRef>()
    const materialAntes = new Set<string>()
    const sobra = new Map<string, number>()
    for (const r of listaAntes) {
        if (!contaComo(r)) continue
        const m = marcaDeMusica(r)
        if (m && !musicaAntes.has(m)) musicaAntes.set(m, r)
        const mat = marcaDoMaterial(r)
        if (mat) materialAntes.add(mat)
        sobra.set(chave(r), (sobra.get(chave(r)) || 0) + 1)
    }

    const vistas = new Set<string>()
    const chegaram: ProjectShowRef[] = []
    for (const r of listaDepois) {
        if (!contaComo(r)) continue
        const m = marcaDeMusica(r)
        if (m) {
            if (vistas.has("m|" + m)) continue
            vistas.add("m|" + m)
            const velho = musicaAntes.get(m)
            if (!velho || trocouDeMusica(velho, r, m)) chegaram.push(r)
            continue
        }
        const mat = marcaDoMaterial(r)
        if (mat) {
            if (vistas.has("a|" + mat)) continue
            vistas.add("a|" + mat)
            if (!materialAntes.has(mat)) chegaram.push(r)
            continue
        }
        const n = sobra.get(chave(r)) || 0
        if (n > 0) sobra.set(chave(r), n - 1)
        else chegaram.push(r)
    }
    return chegaram
}

/** como o rascunho se chama sem nome (rascunhoDaLetra) */
export const NOME_SEM_MUSICA = "Música nova"
export const NOME_SEM_ARQUIVO = "Arquivo novo"

/** o nome que o aviso mostra: o da biblioteca (musica), o da musica dentro do aviso, o do item, ou o arquivo sem pasta e sem extensao */
export function nomeDaChegada(r: ProjectShowRef, nomeDoShow: (id: string) => string | undefined): string {
    if ((r.type || "show") === "show") return String(nomeDoShow(r.id) || "").trim() || NOME_SEM_MUSICA
    if (ehSecao(r)) return nomeNoAviso(r.name) || NOME_SEM_MUSICA
    if (r.name && String(r.name).trim()) return String(r.name).trim()
    const arquivo = (String(r.id).split(/[\\/]/).pop() || "").trim()
    return arquivo.replace(/\.[^.]+$/, "").trim() || arquivo || NOME_SEM_ARQUIVO
}

const MAX_NOMES = 3

/** o texto do aviso: um item = "Novo item: X chegou"; mais = os primeiros nomes e quantos sobram */
export function textoDaChegada(nomes: string[]): string {
    const n = (Array.isArray(nomes) ? nomes : []).filter(Boolean)
    if (!n.length) return ""
    if (n.length === 1) return `Novo item: ${n[0]} chegou`
    const mostra = n.slice(0, MAX_NOMES).join(", ")
    const resto = n.length - MAX_NOMES
    return `${n.length} itens novos chegaram: ${mostra}${resto > 0 ? ` e mais ${resto}` : ""}`
}
