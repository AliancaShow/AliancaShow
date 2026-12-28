// AliancaShow (leva 46, André 27/dez): a conta do "guardar no acervo" e dos "arquivos novos na pasta". Pura: sem stores, sem disco.
//  - Midia que mora num lugar PASSAGEIRO (a pasta do Sirvo, que se limpa sozinha, ou Downloads) e entra numa categoria ganha uma copia na
//    pasta da categoria; a categoria passa a usar a copia. O original fica onde esta, e o roteiro continua usando ele.
import { categoriaDe, comBiblioteca, naBiblioteca, normalizar, tagsAoTirar } from "./aliancaBibliotecaMidiaLogica"

type Tags = { [id: string]: any }
type Midias = { [caminho: string]: any }
type PastasDoDisco = { [id: string]: { path?: string; default?: boolean } | undefined }

const doSirvo = (c: string) => /\/online\/sirvo\//.test(c)
const dosDownloads = (c: string) => /^([a-z]:)?\/(users|home)\/[^/]+\/downloads(\/|$)/.test(c)
export const ehPassageiro = (caminho: string) => doSirvo(normalizar(caminho)) || dosDownloads(normalizar(caminho))

const pastaDe = (c: string) => c.replace(/[\\/]+[^\\/]*$/, "")
const semBarra = (c: string) => c.replace(/[\\/]+$/, "")
const barraDe = (c: string) => (c.includes("\\") ? "\\" : "/")
const dentroDe = (c: string, pasta: string) => (normalizar(c) + "/").startsWith(normalizar(semBarra(pasta)) + "/")

/** o que mais aparece na lista (no empate, o primeiro) */
function maisComum(lista: string[]): { valor: string; vezes: number } | null {
    const conta = new Map<string, { valor: string; vezes: number }>()
    for (const v of lista) {
        const k = normalizar(v)
        const ja = conta.get(k)
        if (ja) ja.vezes++
        else conta.set(k, { valor: v, vezes: 1 })
    }
    let melhor: { valor: string; vezes: number } | null = null
    for (const c of conta.values()) if (!melhor || c.vezes > melhor.vezes) melhor = c
    return melhor
}

/** as pastas do disco que servem de acervo: com caminho, fora de Downloads e fora das padrao do Windows (Imagens, Videos) */
const pastasFixas = (mediaFolders: PastasDoDisco) => Object.entries(mediaFolders || {}).filter(([, p]) => !!p?.path && !p.default && !ehPassageiro(p.path)) as [string, { path: string }][]

/** a pasta do disco de onde a categoria nasceu, ou null */
export function pastaLigada(categoriaId: string, mediaTags: Tags, mediaFolders: PastasDoDisco): string | null {
    const ids: string[] = Array.isArray(mediaTags?.[categoriaId]?.aliancaDeDisco) ? mediaTags[categoriaId].aliancaDeDisco : []
    const fixas = new Map(pastasFixas(mediaFolders))
    for (const id of ids) if (fixas.has(id)) return semBarra(fixas.get(id)!.path)
    return null
}

/**
 * A pasta do acervo de uma categoria, nesta ordem: a pasta do disco de onde ela nasceu; a pasta onde ja mora a maioria das midias dela;
 * uma pasta com o nome dela na raiz do acervo (a pasta que contem pelo menos duas das pastas do disco). null = nao ha acervo.
 */
export function pastaDaCategoria(categoriaId: string, e: { mediaTags: Tags; mediaFolders: PastasDoDisco; media: Midias }): string | null {
    const ligada = pastaLigada(categoriaId, e.mediaTags, e.mediaFolders)
    if (ligada) return ligada

    const raiz = maisComum(pastasFixas(e.mediaFolders).map(([, p]) => pastaDe(semBarra(p.path))))
    if (!raiz || raiz.vezes < 2) return null
    const daCategoria = Object.entries(e.media || {}).filter(([c, m]) => m?.tags?.includes(categoriaId) && dentroDe(c, raiz.valor))
    const maioria = maisComum(daCategoria.map(([c]) => pastaDe(c)))
    if (maioria) return maioria.valor

    const nome = String(e.mediaTags?.[categoriaId]?.name || "")
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/[. ]+$/, "")
    return nome ? raiz.valor + barraDe(raiz.valor) + nome : null
}

/** o que uma acao do historico (MEDIA_PASTA) acabou de por em categoria e mora em lugar passageiro */
export function paraGuardar(midia: { [caminho: string]: { tags?: string[] | null } } | undefined, mediaTags: Tags): { caminho: string; categoria: string }[] {
    const lista: { caminho: string; categoria: string }[] = []
    for (const [caminho, m] of Object.entries(midia || {})) {
        const categoria = categoriaDe(m?.tags || [], mediaTags)
        if (categoria && ehPassageiro(caminho)) lista.push({ caminho, categoria })
    }
    return lista
}

/**
 * A troca depois da copia: a copia herda etiquetas e ajustes; o original sai da biblioteca, mas guarda como SEU o fim e a camada da categoria,
 * para tocar igual no roteiro que ja o usa.
 */
export function trocaPelaCopia(original: any, categoriaId: string, mediaTags: Tags): { original: any; copia: any } {
    const pasta = mediaTags?.[categoriaId]?.aliancaPasta || {}
    const ajustes: any = {}
    for (const k of ["aliancaFim", "videoType", "loop", "fit"]) if (original?.[k] !== undefined) ajustes[k] = original[k]
    return {
        // quem vem da pasta "Do Sirvo" entra na categoria sem a marca da biblioteca: sem ela, "Tirar da biblioteca" nao acharia a copia
        copia: { ...ajustes, tags: comBiblioteca(original?.tags) },
        original: {
            tags: tagsAoTirar(original?.tags, mediaTags),
            aliancaFim: ajustes.aliancaFim ?? (ajustes.loop === undefined ? pasta.fim : null) ?? null,
            videoType: ajustes.videoType ?? (pasta.camada ? (pasta.camada === "frente" ? "foreground" : "background") : null)
        }
    }
}

/** os arquivos da pasta que a biblioteca nao conhece e que ninguem dispensou nem tirou */
export function novosNaPasta(arquivos: string[], media: Midias, mediaTags: Tags, ignorados: string[] = []): string[] {
    const fora = new Set(ignorados)
    for (const [c, m] of Object.entries(media || {})) if (naBiblioteca(m?.tags) || categoriaDe(m?.tags, mediaTags)) fora.add(normalizar(c))
    return (arquivos || []).filter((c) => !fora.has(normalizar(c)))
}

/** a lista de dispensados com mais estes (normalizados, sem repetir) */
export const comIgnorados = (atual: string[] | undefined, caminhos: string[]): string[] => Array.from(new Set([...(atual || []), ...caminhos.map(normalizar)]))

export const textoDosNovos = (n: number) => (n === 1 ? "1 arquivo novo na pasta desta categoria" : `${n} arquivos novos na pasta desta categoria`)
