// Leva 44 (André, 23/dez): "soltar varias fotos = um slide por foto". So a conta: onde cai, quais arquivos servem, e como fica a musica.
// Quem grava (UMA entrada de desfazer) e utils/aliancaFotos.ts. Sem stores e sem DOM.

export type Caixa = { index: number; left: number; top: number; right: number; bottom: number }
export type Linha = { left: number; top: number; width: number; height: number }
/** "fundo" = vira o fundo daquele slide; "entre" = um slide por foto a partir da posicao `index` */
export type Alvo = { tipo: "fundo"; index: number; linha: null } | { tipo: "entre"; index: number; linha: Linha | null }

const GROSSURA = 3
const dentro = (c: Caixa, x: number, y: number) => x >= c.left && x <= c.right && y >= c.top && y <= c.bottom
const mesmaFileira = (a: Caixa, b: Caixa) => a.top < b.bottom && b.top < a.bottom

/**
 * Onde o que esta sendo solto vai cair. Uma foto em cima de um slide = fundo dele. Varias (ou o vao entre os slides) = entram ali, na borda
 * mais perto. `bordaTambem`: arrasto de UMA midia da biblioteca, em que a beirada do slide (1/4) ja significava "entre".
 */
export function alvoDoSoltar(caixas: Caixa[], x: number, y: number, quantas: number, { bordaTambem = false } = {}): Alvo {
    if (!caixas.length) return { tipo: "entre", index: 0, linha: null }
    const umaColuna = !caixas.some((c, i) => i > 0 && mesmaFileira(c, caixas[i - 1]))

    let perto = caixas.find((c) => dentro(c, x, y)) || null
    if (perto && quantas === 1) {
        const parte = umaColuna ? (y - perto.top) / (perto.bottom - perto.top || 1) : (x - perto.left) / (perto.right - perto.left || 1)
        if (!bordaTambem || (parte >= 0.25 && parte <= 0.75)) return { tipo: "fundo", index: perto.index, linha: null }
    }
    if (!perto) {
        const ultima = caixas[caixas.length - 1]
        // embaixo de tudo, ou depois do ultimo na fileira dele: no fim
        if (y > ultima.bottom || (y >= ultima.top && x > ultima.right)) return entre(caixas, ultima, true, umaColuna)
        // a fileira mais perto e, nela, o slide mais perto
        const longe = (a: number, de: number, ate: number) => (a < de ? de - a : a > ate ? a - ate : 0)
        perto = caixas.reduce((m, c) => {
            const [dm, dc] = [longe(y, m.top, m.bottom) * 1000 + longe(x, m.left, m.right), longe(y, c.top, c.bottom) * 1000 + longe(x, c.left, c.right)]
            return dc < dm ? c : m
        })
    }
    const depois = umaColuna ? y > (perto.top + perto.bottom) / 2 : x > (perto.left + perto.right) / 2
    return entre(caixas, perto, depois, umaColuna)
}

function entre(caixas: Caixa[], c: Caixa, depois: boolean, umaColuna: boolean): Alvo {
    const i = caixas.indexOf(c)
    const vizinha = caixas[depois ? i + 1 : i - 1]
    const index = depois ? c.index + 1 : c.index
    if (umaColuna) {
        const borda = depois ? c.bottom : c.top
        const meio = vizinha ? (borda + (depois ? vizinha.top : vizinha.bottom)) / 2 : borda + (depois ? 2 : -2)
        return { tipo: "entre", index, linha: { left: c.left, top: meio - GROSSURA / 2, width: c.right - c.left, height: GROSSURA } }
    }
    const borda = depois ? c.right : c.left
    const meio = vizinha && mesmaFileira(vizinha, c) ? (borda + (depois ? vizinha.left : vizinha.right)) / 2 : borda + (depois ? 2 : -2)
    return { tipo: "entre", index, linha: { left: meio - GROSSURA / 2, top: c.top, width: GROSSURA, height: c.bottom - c.top } }
}

/** o que o arrasto traz do computador, antes de soltar (o navegador so conta os arquivos) */
export function quantosArquivos(itens: ArrayLike<{ kind: string }> | null | undefined): number {
    return Array.from(itens || []).filter((i) => i?.kind === "file").length
}

/** separa os arquivos soltos, sem mudar a ordem: fotos e videos viram slide, musica e o resto ficam de fora */
export function separarArquivos<T extends { name: string }>(arquivos: T[], tipoDe: (nome: string) => "foto" | "audio" | ""): { servem: T[]; audios: T[]; fora: T[] } {
    const r = { servem: [] as T[], audios: [] as T[], fora: [] as T[] }
    for (const a of arquivos) {
        const t = tipoDe(a?.name || "")
        ;(t === "foto" ? r.servem : t === "audio" ? r.audios : r.fora).push(a)
    }
    return r
}

/** pasta temporaria: imagem arrastada de um site mora la por instantes e depois some (tem de ir embutida, nao pelo caminho) */
export const emPastaTemporaria = (caminho: string): boolean => /[\\/](te?mp|INetCache)[\\/]/i.test(caminho)

/** o aviso do que ficou de fora ("" = nada ficou) */
export function avisoDosQueFicaram(fora: number, entraram: number): string {
    if (!fora) return ""
    if (!entraram) return fora === 1 ? "Este arquivo não vira slide. Solte foto ou vídeo." : `Nenhum dos ${fora} arquivos vira slide. Solte fotos ou vídeos.`
    return fora === 1 ? "1 arquivo ficou de fora: não é foto nem vídeo." : `${fora} arquivos ficaram de fora: não são foto nem vídeo.`
}

/** liga/desliga um item da escolha, guardando a ordem dos cliques */
export const alternarNaOrdem = (escolha: string[], item: string): string[] => (escolha.includes(item) ? escolha.filter((x) => x !== item) : [...escolha, item])

export type FotoDoSlide = { path: string; name: string; [campo: string]: any }

const copia = <T>(v: T): T => JSON.parse(JSON.stringify(v))

/** a posicao na grade -> o slide da lista do leiaute e, se for filho, qual filho (mesma conta de `_show().layouts().ref()`) */
function posicoes(show: any, layoutId: string): { pai: number; filho: number }[] {
    const r: { pai: number; filho: number }[] = []
    ;(show?.layouts?.[layoutId]?.slides || []).forEach((l: any, pai: number) => {
        if (!l || !show.slides?.[l.id]) return
        r.push({ pai, filho: -1 })
        ;(show.slides[l.id].children || []).forEach((_: any, filho: number) => r.push({ pai, filho }))
    })
    return r
}

/** a entrada da musica para este arquivo, com o mesmo som e a mesma repeticao (o video que toca uma vez com som nao serve de fundo mudo) */
const jaTem = (midias: any, f: FotoDoSlide): string | undefined => Object.keys(midias).find((k) => midias[k]?.path === f.path && !!midias[k].loop === !!f.loop && !!midias[k].muted === !!f.muted)

/**
 * A musica com um slide por foto a partir da posicao `index` da grade, na ordem dada. Devolve uma copia; null = nao da (slide do lugar travado).
 * Entre dois grupos: cada foto e um slide solto, com o nome do arquivo. No MEIO de um grupo: as fotos entram no grupo, naquele ponto (senao
 * cairiam no fim dele, longe de onde foram soltas), e o fundo vale em cada repeticao do grupo.
 */
export function comFotos(show: any, layoutId: string, index: number, fotos: FotoDoSlide[], novoId: () => string): { show: any; primeiro: number; ids: string[] } | null {
    if (!show?.layouts?.[layoutId] || !fotos.length) return null
    const novo = copia(show)
    const layout = novo.layouts[layoutId]
    const ref = posicoes(novo, layoutId)
    const em = Math.max(0, Math.min(index, ref.length))
    novo.media = novo.media || {}
    novo.slides = novo.slides || {}
    layout.slides = layout.slides || []

    const feitas = fotos.map((f) => {
        // a mesma foto nao entra duas vezes na lista de midias da musica
        let midia = jaTem(novo.media, f)
        if (!midia) {
            midia = novoId()
            novo.media[midia] = copia(f)
        }
        return { id: novoId(), midia, nome: f.name || "" }
    })
    const vazio = (group: string | null) => ({ group, color: null, settings: {}, notes: "", items: [] })

    const alvo = ref[em]
    if (alvo && alvo.filho >= 0) {
        const paiId = layout.slides[alvo.pai].id
        const pai = novo.slides[paiId]
        if (pai.locked) return null
        for (const f of feitas) novo.slides[f.id] = vazio(null)
        pai.children.splice(alvo.filho, 0, ...feitas.map((f) => f.id))
        for (const l of Object.values(novo.layouts) as any[])
            for (const s of l?.slides || []) {
                if (s?.id !== paiId) continue
                s.children = { ...(s.children || {}) }
                for (const f of feitas) s.children[f.id] = { background: f.midia }
            }
    } else {
        for (const f of feitas) novo.slides[f.id] = vazio(f.nome)
        layout.slides.splice(alvo ? alvo.pai : layout.slides.length, 0, ...feitas.map((f) => ({ id: f.id, background: f.midia })))
    }
    return { show: novo, primeiro: em, ids: feitas.map((f) => f.id) }
}

/** a musica com a foto no fundo do slide da posicao `index` (o que estava la volta com o desfazer). null = nao ha slide, ou esta travado */
export function comFundo(show: any, layoutId: string, index: number, foto: FotoDoSlide, novoId: () => string): any | null {
    const lugar = posicoes(show, layoutId)[index]
    if (!lugar) return null
    const novo = copia(show)
    const linha = novo.layouts[layoutId].slides[lugar.pai]
    const pai = novo.slides[linha.id]
    const filhoId = lugar.filho >= 0 ? pai.children[lugar.filho] : ""
    if (pai.locked || novo.slides[filhoId]?.locked) return null
    novo.media = novo.media || {}
    let midia = jaTem(novo.media, foto)
    if (!midia) {
        midia = novoId()
        novo.media[midia] = copia(foto)
    }
    if (filhoId) linha.children = { ...(linha.children || {}), [filhoId]: { ...(linha.children?.[filhoId] || {}), background: midia } }
    else linha.background = midia
    return novo
}

// ---------------------------------------------------------------- gaveta de fotos

export const TODAS = "todas"
export const SEM_PASTA = "sem-pasta"
export type FotoDaGaveta = { path: string; nome: string; pasta: string; nomeDaPasta: string }
export type PastaDaGaveta = { id: string; nome: string; total: number }

const limpo = (s: string) =>
    String(s || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()

/** as pastas da coluna, com a conta: Todas, cada pasta (ate as vazias) e as fotos soltas da raiz (so se houver) */
export function pastasDaGaveta(fotos: FotoDaGaveta[], pastas: { id: string; nome: string }[]): PastaDaGaveta[] {
    const conta = (id: string) => fotos.filter((f) => f.pasta === id).length
    const soltas = conta(SEM_PASTA)
    return [{ id: TODAS, nome: "Todas", total: fotos.length }, ...pastas.map((p) => ({ ...p, total: conta(p.id) })), ...(soltas ? [{ id: SEM_PASTA, nome: "Sem pasta", total: soltas }] : [])]
}

/** com busca: em TODAS as pastas, pelo nome do arquivo ou da pasta (o nome do arquivo primeiro). Sem busca: a pasta aberta */
export function fotosDaGaveta(fotos: FotoDaGaveta[], pasta: string, busca: string): FotoDaGaveta[] {
    const b = limpo(busca)
    const ordem = (a: FotoDaGaveta, c: FotoDaGaveta) => a.nome.localeCompare(c.nome, "pt-BR", { numeric: true, sensitivity: "base" })
    if (!b) return fotos.filter((f) => pasta === TODAS || f.pasta === pasta).sort(ordem)
    const noNome = (f: FotoDaGaveta) => limpo(f.nome).includes(b)
    return fotos.filter((f) => noNome(f) || limpo(f.nomeDaPasta).includes(b)).sort((a, c) => Number(noNome(c)) - Number(noNome(a)) || ordem(a, c))
}

/** como a foto cabe na tela: inteira (contain) ou preenchendo (cover) */
export type AjusteDaFoto = "contain" | "cover"
export const lerAjuste = (v: unknown): AjusteDaFoto | "" => (v === "contain" || v === "cover" ? v : "")

/** as midias cujo ajuste muda, antes e depois ("" = segue a pasta ou a tela). Nada a mudar = null */
export function trocasDeAjuste(midias: { [c: string]: any }, caminhos: string[], ajuste: AjusteDaFoto, fora: Set<string>): { antes: { [c: string]: string }; depois: { [c: string]: string } } | null {
    const mudam = Array.from(new Set(caminhos)).filter((c) => c && !fora.has(c) && midias?.[c]?.fit !== ajuste)
    if (!mudam.length) return null
    return { antes: Object.fromEntries(mudam.map((c) => [c, midias?.[c]?.fit || ""])), depois: Object.fromEntries(mudam.map((c) => [c, ajuste])) }
}

/** o botao aceso: a escolha lembrada; sem escolha, o que vale hoje, se for o mesmo para todas ("" = nenhum) */
export function ajusteAceso(lembrado: AjusteDaFoto | "", deHoje: string[]): AjusteDaFoto | "" {
    if (lembrado) return lembrado
    return deHoje.length && deHoje.every((f) => f === deHoje[0]) ? lerAjuste(deHoje[0]) : ""
}
