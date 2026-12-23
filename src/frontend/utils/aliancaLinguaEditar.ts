// Leva 43 (André, 22/dez): o editor da segunda lingua ficou dificil de corrigir (a estrofe inteira entrava num clique e a sobra de um slide
// empurrava os outros). Aqui, so a conta do jeito novo: uma linha do original entra NA linha escolhida; varias linhas descem a partir dela, e
// nada mais sai do lugar. Slides com a mesma letra aparecem uma vez so e recebem o mesmo texto. Puro (testado em aliancaLinguaEditar.test.ts).
import { cartoesMudados, vagas, type Cartao } from "./aliancaLinguaAlinhar"
import { normalPT } from "./aliancaLinguaLogica"

const cheio = (t: unknown) => typeof t === "string" && t.trim().length > 0

/** `k` linhas em `v` lugares, na ordem, juntando vizinhas quando sobra: o corte que deixa os lugares mais parecidos com o tamanho do PT */
export function juntarEm(linhas: string[], v: number, pt: string[] = []): string[] {
    const cheias = linhas.map((t) => t.trim()).filter(Boolean)
    if (v < 1) return []
    if (cheias.length <= v) return [...cheias, ...Array(v - cheias.length).fill("")]
    const total = cheias.join("").length
    const totalPT = pt.join("").length
    const alvo = (i: number) => (totalPT && pt.length === v ? (total * pt[i].length) / totalPT : total / v)
    // custo[i][j]: as primeiras j linhas nos primeiros i lugares (cada lugar leva pelo menos uma)
    const n = cheias.length
    const custo = Array.from({ length: v + 1 }, () => Array(n + 1).fill(Infinity))
    const de = Array.from({ length: v + 1 }, () => Array(n + 1).fill(0))
    custo[0][0] = 0
    for (let i = 1; i <= v; i++)
        for (let j = i; j <= n; j++)
            for (let k = i - 1; k < j; k++) {
                const c = custo[i - 1][k] + (cheias.slice(k, j).join("").length - alvo(i - 1)) ** 2
                if (c < custo[i][j]) ((custo[i][j] = c), (de[i][j] = k))
            }
    const r: string[] = []
    for (let i = v, j = n; i > 0; i--) {
        r.unshift(cheias.slice(de[i][j], j).join(" "))
        j = de[i][j]
    }
    return r
}

/** o cartao sempre linha a linha: o bloco antigo (mais linhas que o PT) vira uma linha embaixo de cada linha do PT */
export function semBloco(c: Cartao): Cartao {
    const v = vagas(c)
    if (!c.bloco && c.trad.length === v) return c
    const maq = c.maquina.some(Boolean)
    const pt = c.pt.filter(cheio)
    const trad = juntarEm(c.trad, v, pt)
    return { ...c, trad, maquina: trad.map((t) => maq && cheio(t)), bloco: false }
}

export type Grupo = { chave: string; indices: number[] }

/** slides com a mesma letra no PT num grupo so (o refrao que volta). Traducoes gravadas diferentes ficam separadas: nada e apagado calado */
export function agruparIguais(cartoes: Cartao[]): Grupo[] {
    const grupos: (Grupo & { trad: string })[] = []
    cartoes.forEach((c, i) => {
        const chave = c.pt.filter(cheio).map(normalPT).join("|")
        const trad = c.trad.some(cheio) ? c.trad.map((t) => t.trim()).join("|") : ""
        const g = chave ? grupos.find((x) => x.chave === chave && (!trad || !x.trad || x.trad === trad)) : undefined
        if (!g) grupos.push({ chave, indices: [i], trad })
        else {
            g.indices.push(i)
            g.trad = g.trad || trad
        }
    })
    return grupos.map(({ chave, indices }) => ({ chave, indices }))
}

/** o cartao que fala pelo grupo: o primeiro com traducao, senao o primeiro */
export const doGrupo = (cartoes: Cartao[], g: Grupo): Cartao => cartoes[g.indices.find((i) => cartoes[i].trad.some(cheio)) ?? g.indices[0]]

export type Lugar = { g: number; j: number }

/** o lugar seguinte (proxima linha, ou a 1a do proximo grupo com letra); null = acabou */
export function proximoLugar(cartoes: Cartao[], grupos: Grupo[], l: Lugar): Lugar | null {
    if (!grupos[l.g]) return null
    if (l.j + 1 < vagas(cartoes[grupos[l.g].indices[0]])) return { g: l.g, j: l.j + 1 }
    for (let g = l.g + 1; g < grupos.length; g++) if (vagas(cartoes[grupos[g].indices[0]])) return { g, j: 0 }
    return null
}

/** escreve `texto` na linha `j` de todos os slides do grupo */
export function escreverNoLugar(cartoes: Cartao[], grupos: Grupo[], l: Lugar, texto: string): Cartao[] {
    const g = grupos[l.g]
    if (!g) return cartoes
    const base = doGrupo(cartoes, g)
    const trad = Array.from({ length: vagas(base) }, (_, j) => (j === l.j ? texto : base.trad[j] || ""))
    const maquina = trad.map((_t, j) => (j === l.j ? false : !!base.maquina[j]))
    const novos = [...cartoes]
    for (const i of g.indices) novos[i] = { ...cartoes[i], trad: [...trad], maquina: [...maquina], bloco: false }
    return novos
}

/** as linhas entram a partir do lugar escolhido, uma por linha; so elas mudam. `depois` = onde a proxima entraria (null = acabou a musica); `sobrou` = sem lugar */
export function porNoLugar(cartoes: Cartao[], grupos: Grupo[], l: Lugar, linhas: string[]): { cartoes: Cartao[]; depois: Lugar | null; sobrou: number } {
    const cheias = linhas.map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean)
    let onde: Lugar | null = l
    let novos = cartoes
    let k = 0
    for (; k < cheias.length && onde; k++) {
        novos = escreverNoLugar(novos, grupos, onde, cheias[k])
        onde = proximoLugar(novos, grupos, onde)
    }
    return { cartoes: novos, depois: onde, sobrou: cheias.length - k }
}

/** todos os slides de cada grupo com o texto do grupo (o repetido vazio recebe o do primeiro) */
export function igualarGrupos(cartoes: Cartao[], grupos: Grupo[]): Cartao[] {
    const novos = [...cartoes]
    for (const g of grupos) {
        const base = doGrupo(cartoes, g)
        for (const i of g.indices) if (cartoes[i] !== base && cartoes[i].trad.join("\n") !== base.trad.join("\n")) novos[i] = { ...cartoes[i], trad: [...base.trad], maquina: [...base.maquina], bloco: false }
    }
    return novos
}

/**
 * o que Gravar escreve: so os grupos em que alguma coisa mudou desde que abriu. `gravados` = como esta no show; `abertos` = os mesmos com o bloco
 * arrumado para a tela. Bloco ou "PT mudou" em que ninguem mexeu fica como estava, com o seu aviso, e nao e copiado para o repetido vazio
 */
export function aGravar(gravados: Cartao[], abertos: Cartao[], cartoes: Cartao[], grupos: Grupo[]): Cartao[] {
    const mudou = (antes: Cartao[], i: number) => cartoesMudados([antes[i]], [cartoes[i]]).length > 0
    const velho = (c: Cartao) => c.bloco || (!!c.base && c.base.map(normalPT).join("|") !== c.pt.map(normalPT).join("|"))
    const r: number[] = []
    for (const g of grupos) {
        const mudados = g.indices.filter((i) => mudou(abertos, i))
        if (!mudados.length) continue
        // so o repetido vazio foi preenchido, com o texto de um cartao que ninguem conferiu
        const fala = g.indices.find((i) => cartoes[i].trad.some(cheio) && !mudados.includes(i))
        if (fala !== undefined && velho(gravados[fala]) && mudados.every((i) => !gravados[i].trad.some(cheio))) continue
        r.push(...g.indices.filter((i) => mudou(gravados, i)))
    }
    return r.sort((a, b) => a - b).map((i) => cartoes[i])
}
