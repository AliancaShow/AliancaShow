// Leva K (segunda lingua): o EDITOR DE ALINHAMENTO, so a conta. A letra original (colada ou buscada) vira secoes; os slides PT viram cartoes
// na ordem do arranjo, sem repeticao, agrupados pela parte (leva H: globalGroup do pai). Secao casa com parte por tipo e ordem
// (1o verse <-> 1o [Verse], chorus <-> [Chorus]); sem rotulos, paragrafo com parte na ordem. Dentro do par: mesmo numero de linhas -> linha a
// linha; numero diferente -> bloco (melhor que parear errado). Depois, ajuste a mao: corte entre cartoes, Alt+setas, aplicar secao, linha a linha.
// Desenho: LETRA-INGLES-desenho.md §6.
import { linhaDeAcordes, rotuloDoCabecalho, type GrupoGlobal } from "./aliancaPartesLogica"
import { linguaDoSlide, type CodigoLingua, type LinguaDoSlide } from "./aliancaLinguaSaida"
import { normalPT, slidesDaMusica, type ShowDaMusica } from "./aliancaLinguaLogica"

const cheio = (t: unknown) => typeof t === "string" && t.trim().length > 0
const normal = (t: string) =>
    String(t || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()

// ---------------------------------------------------------------- a letra original em secoes

export type SecaoOriginal = { rotulo: GrupoGlobal | null; cabecalho: string; linhas: string[] }

const COLCHETE = /^\s*\[([^\]]{1,40})\]\s*(.*)$/
const SOLTO = /^\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\- ]{1,24}?\s*\d*)\s*:\s*$|^\s*((?:verse|chorus|bridge|pre-?chorus|intro|outro|tag|refrain|coro|estribillo|puente|verso)\s*\d*)\s*$/i
// o Genius cola o proprio cabecalho na 1a linha ("8 ContributorsGoodness of God LyricsI love You") e o rodape na ultima ("...12Embed")
const TOPO_DO_SITE = /^\s*\d+\s*Contributors?.*?\bLyrics(?=[^a-z]|$)/
const RESTO_DO_SITE = /You might also like|\d*Embed\s*$/g
const REPETE_SO = /^\s*(?:\(?\s*\d\s*x\s*\)?|\(?\s*bis\s*\)?|x\s*\d)\s*$/i
const REPETE_FIM = /\s+(?:\(\s*\d\s*x\s*\)|\(\s*bis\s*\)|bis|x\d)\s*$/i

/**
 * o texto colado ou buscado em secoes, mantendo a caixa e os acentos (e o que vai ao telao). Cabecalho "[Verse 1]", "Chorus:", "Refrão:";
 * linha em branco separa paragrafo (secao sem rotulo); linhas de acorde/tablatura e marcas "(2x)" saem.
 */
export function secoesDoOriginal(texto: string): SecaoOriginal[] {
    const secoes: SecaoOriginal[] = []
    let atual: SecaoOriginal = { rotulo: null, cabecalho: "", linhas: [] }
    const fechar = () => {
        if (atual.linhas.length) secoes.push(atual)
    }
    for (const crua of String(texto || "")
        .replace(/\r\n?/g, "\n")
        .split("\n")) {
        const bruta = crua.replace(TOPO_DO_SITE, "").replace(RESTO_DO_SITE, "")
        if (crua.trim() && !bruta.trim()) continue
        const col = COLCHETE.exec(bruta)
        const solto = col ? null : SOLTO.exec(bruta)
        const cab = col?.[1] ?? solto?.[1] ?? solto?.[2]
        const r = cab !== undefined ? rotuloDoCabecalho(cab) : null
        if (cab !== undefined && (col || r)) {
            fechar()
            atual = { rotulo: r?.rotulo ?? null, cabecalho: cab.trim(), linhas: [] }
            const resto = col ? col[2] : ""
            if (resto && !linhaDeAcordes(resto)) atual.linhas.push(resto.trim())
            continue
        }
        if (!bruta.trim()) {
            // paragrafo novo: se a secao atual ja tem linhas, a proxima comeca sem rotulo
            if (atual.linhas.length) {
                fechar()
                atual = { rotulo: null, cabecalho: "", linhas: [] }
            }
            continue
        }
        if (linhaDeAcordes(bruta) || REPETE_SO.test(bruta)) continue
        const l = bruta.replace(REPETE_FIM, "").trim()
        if (l) atual.linhas.push(l)
    }
    fechar()
    return secoes
}

// ---------------------------------------------------------------- os cartoes (slides PT)

export type Cartao = {
    id: string
    pai: string
    rotulo: GrupoGlobal | null
    /** o nome da parte (group do pai) */
    parte: string
    cor: string | null
    /** linhas PT do item da letra (inclusive vazias) */
    pt: string[]
    /** as linhas da traducao, compactas: no modo linhas, uma por linha PT COM texto (na ordem); no bloco, o texto inteiro */
    trad: string[]
    /** por linha de `trad`: veio da maquina */
    maquina: boolean[]
    bloco: boolean
    /** o PT quando gravou (D8: "PT mudou") */
    base: string[] | null
}

export const vagas = (c: Pick<Cartao, "pt">) => c.pt.filter(cheio).length
const ajustar = (c: Cartao) => {
    while (c.maquina.length < c.trad.length) c.maquina.push(false)
    c.maquina.length = c.trad.length
    if (!c.bloco) return
}
/** depois de mover linhas: linha a linha quando a conta bate, bloco quando nao */
const reavaliar = (c: Cartao) => {
    ajustar(c)
    // bloco so quando SOBRA traducao (mais linhas que o PT); com menos, o cartao segue linha a linha com vagas vazias (sai so PT nelas)
    c.bloco = usadasAte(c.trad) > vagas(c)
}
/** quantas linhas o texto ocupa: ate a ultima cheia (as vagas vazias do fim nao contam) */
const usadasAte = (trad: string[]) => {
    let k = trad.length
    while (k > 0 && !cheio(trad[k - 1])) k--
    return k
}

/** os cartoes do show, com o que ja esta gravado na lingua */
export function cartoesDoShow(show: ShowDaMusica, codigo: CodigoLingua): Cartao[] {
    const slides = show.slides || {}
    return slidesDaMusica(show).map((s) => {
        const sl: any = slides[s.id] || {}
        const pai: any = slides[s.pai] || {}
        const l: LinguaDoSlide | null = linguaDoSlide(sl, codigo)
        const c: Cartao = { id: s.id, pai: s.pai, rotulo: (pai.globalGroup as GrupoGlobal) || null, parte: pai.group || "", cor: pai.color || null, pt: s.linhas, trad: [], maquina: [], bloco: false, base: Array.isArray(l?.base) ? l!.base! : null }
        if (l && Array.isArray(l.bloco) && l.bloco.some(cheio)) {
            c.trad = l.bloco.filter(cheio)
            c.maquina = c.trad.map(() => l.origem === "maquina")
            c.bloco = true
        } else if (l && Array.isArray(l.linhas)) {
            if (l.linhas.length === s.linhas.length) {
                s.linhas.forEach((t, j) => {
                    if (!cheio(t)) return
                    c.trad.push(l.linhas![j] || "")
                    c.maquina.push(!!l.maquina?.[j])
                })
            } else {
                // D8: o PT mudou de numero de linhas: o que estava gravado vira bloco (como a saida mostra)
                c.trad = l.linhas.filter(cheio)
                c.maquina = c.trad.map(() => l.origem === "maquina")
                c.bloco = c.trad.length > 0
            }
        }
        if (!c.bloco) while (c.trad.length < vagas(c)) c.trad.push("")
        ajustar(c)
        return c
    })
}

// ---------------------------------------------------------------- alinhar

export type Partes = { pai: string; rotulo: GrupoGlobal | null; cartoes: number[] }
export function partesDosCartoes(cartoes: Cartao[]): Partes[] {
    const r: Partes[] = []
    cartoes.forEach((c, i) => {
        const ultima = r[r.length - 1]
        if (ultima && ultima.pai === c.pai) ultima.cartoes.push(i)
        else r.push({ pai: c.pai, rotulo: c.rotulo, cartoes: [i] })
    })
    return r
}

/** secoes iguais (refrao repetido no original) contam uma vez: devolve os indices das unicas, na ordem */
export function secoesUnicas(secoes: SecaoOriginal[]): number[] {
    const vistos = new Set<string>()
    const r: number[] = []
    secoes.forEach((s, i) => {
        const k = s.linhas.map(normal).join("|")
        if (vistos.has(k)) return
        vistos.add(k)
        r.push(i)
    })
    return r
}

export type ResultadoDoAlinhamento = { cartoes: Cartao[]; pares: { pai: string; secao: number | null }[]; sobrando: number[] }

/** distribui as linhas de uma secao pelos cartoes de uma parte */
function distribuir(cartoes: Cartao[], idx: number[], linhas: string[]) {
    const n = idx.reduce((a, i) => a + vagas(cartoes[i]), 0)
    const m = linhas.length
    let ini = 0
    let acum = 0
    idx.forEach((i, k) => {
        const c = cartoes[i]
        acum += vagas(c)
        const fim = n === m ? acum : k === idx.length - 1 ? m : Math.round((m * acum) / Math.max(1, n))
        c.trad = linhas.slice(ini, fim)
        c.maquina = c.trad.map(() => false)
        c.bloco = n !== m && c.trad.length !== vagas(c) && c.trad.some(cheio)
        if (!c.bloco) while (c.trad.length < vagas(c)) c.trad.push("")
        ajustar(c)
        ini = fim
    })
}

/** a sugestao automatica: secao com parte, depois linha com linha. Substitui o que os cartoes tinham */
export function alinhar(cartoesBase: Cartao[], secoes: SecaoOriginal[]): ResultadoDoAlinhamento {
    const cartoes: Cartao[] = cartoesBase.map((c) => ({ ...c, pt: [...c.pt], trad: [], maquina: [], bloco: false }))
    const unicas = secoesUnicas(secoes)
    const usadas = new Set<number>()
    const pares: ResultadoDoAlinhamento["pares"] = []
    const comRotulo = secoes.some((s) => !!s.rotulo)
    const porTipo = new Map<string, number>()
    let ultima = -1
    for (const p of partesDosCartoes(cartoes)) {
        let escolhida: number | null = null
        if (comRotulo && p.rotulo) {
            const k = porTipo.get(p.rotulo) || 0
            porTipo.set(p.rotulo, k + 1)
            const doTipo = unicas.filter((i) => secoes[i].rotulo === p.rotulo)
            escolhida = doTipo[k] ?? null
        } else {
            // sem rotulo (no original ou na parte): a proxima secao livre na ordem
            escolhida = unicas.find((i) => i > ultima && !usadas.has(i) && (!comRotulo || !p.rotulo)) ?? null
        }
        if (escolhida !== null && !usadas.has(escolhida)) {
            usadas.add(escolhida)
            ultima = Math.max(ultima, escolhida)
            distribuir(cartoes, p.cartoes, secoes[escolhida].linhas)
        } else {
            escolhida = null
            for (const i of p.cartoes) cartoes[i].trad = Array(vagas(cartoes[i])).fill("")
            for (const i of p.cartoes) ajustar(cartoes[i])
        }
        pares.push({ pai: p.pai, secao: escolhida })
    }
    const sobrando = unicas.filter((i) => !usadas.has(i))
    return { cartoes, pares, sobrando }
}

// ---------------------------------------------------------------- ajuste a mao (sempre devolve copia)

const copia = (cs: Cartao[]): Cartao[] => cs.map((c) => ({ ...c, pt: [...c.pt], trad: [...c.trad], maquina: [...c.maquina], base: c.base ? [...c.base] : null }))

/** o corte entre o cartao `i` e o `i+1`: delta +1 = o corte desce (o de cima ganha a 1a linha do de baixo); -1 = sobe */
export function moverCorte(cartoes: Cartao[], i: number, delta: 1 | -1): Cartao[] {
    const cs = copia(cartoes)
    const a = cs[i]
    const b = cs[i + 1]
    if (!a || !b) return cartoes
    const tiraVazias = (c: Cartao) => {
        // as vagas vazias do fim (modo linhas) nao sao linhas de verdade: nao viajam
        while (c.trad.length && !cheio(c.trad[c.trad.length - 1])) {
            c.trad.pop()
            c.maquina.pop()
        }
    }
    tiraVazias(a)
    tiraVazias(b)
    if (delta === 1) {
        if (!b.trad.length) return cartoes
        a.trad.push(b.trad.shift()!)
        a.maquina.push(b.maquina.shift() || false)
    } else {
        if (!a.trad.length) return cartoes
        b.trad.unshift(a.trad.pop()!)
        b.maquina.unshift(a.maquina.pop() || false)
    }
    for (const c of [a, b]) {
        reavaliar(c)
        if (!c.bloco) while (c.trad.length < vagas(c)) (c.trad.push(""), c.maquina.push(false))
    }
    return cs
}

/** Alt+↑/↓ na linha `j` do cartao `i`: troca com a vizinha; na beirada, passa para o cartao vizinho. Devolve os cartoes e onde a linha foi parar */
export function moverLinha(cartoes: Cartao[], i: number, j: number, dir: 1 | -1): { cartoes: Cartao[]; i: number; j: number } {
    const c = cartoes[i]
    if (!c) return { cartoes, i, j }
    const ultimaCheia = (() => {
        let k = c.trad.length - 1
        while (k > 0 && !cheio(c.trad[k])) k--
        return k
    })()
    if (dir === -1 && j === 0) {
        if (i === 0) return { cartoes, i, j }
        const novos = moverCorte(cartoes, i - 1, 1)
        if (novos === cartoes) return { cartoes, i, j }
        const k = novos[i - 1].trad.reduce((acc, t, x) => (cheio(t) ? x : acc), 0)
        return { cartoes: novos, i: i - 1, j: k }
    }
    if (dir === 1 && j >= ultimaCheia) {
        if (i === cartoes.length - 1) return { cartoes, i, j }
        const novos = moverCorte(cartoes, i, -1)
        if (novos === cartoes) return { cartoes, i, j }
        return { cartoes: novos, i: i + 1, j: 0 }
    }
    const cs = copia(cartoes)
    const t = cs[i].trad
    const m = cs[i].maquina
    const k = j + dir
    ;[t[j], t[k]] = [t[k], t[j]]
    ;[m[j], m[k]] = [m[k], m[j]]
    return { cartoes: cs, i, j: k }
}

/** clicar numa secao a esquerda: ela vira a traducao do cartao (linha a linha se a conta bate, senao bloco) */
export function aplicarSecao(cartoes: Cartao[], i: number, linhas: string[]): Cartao[] {
    const cs = copia(cartoes)
    const c = cs[i]
    if (!c) return cartoes
    c.trad = [...linhas]
    c.maquina = linhas.map(() => false)
    reavaliar(c)
    if (!c.bloco) while (c.trad.length < vagas(c)) (c.trad.push(""), c.maquina.push(false))
    return cs
}

/** "tentar linha a linha": o que sobra vai para o comeco do proximo cartao; o que falta fica vazio */
export function linhaALinha(cartoes: Cartao[], i: number): Cartao[] {
    const cs = copia(cartoes)
    const c = cs[i]
    if (!c) return cartoes
    const v = vagas(c)
    const sobra = c.trad.slice(v)
    const sobraM = c.maquina.slice(v)
    c.trad = c.trad.slice(0, v)
    c.maquina = c.maquina.slice(0, v)
    while (c.trad.length < v) (c.trad.push(""), c.maquina.push(false))
    c.bloco = false
    const prox = cs[i + 1]
    if (sobra.length && prox) {
        const resto = prox.trad.filter(cheio)
        prox.trad = [...sobra, ...resto]
        prox.maquina = [...sobraM, ...prox.maquina.filter((_m, k) => cheio(prox.trad[k]))].slice(0, prox.trad.length)
        reavaliar(prox)
        if (!prox.bloco) while (prox.trad.length < vagas(prox)) (prox.trad.push(""), prox.maquina.push(false))
    }
    return cs
}

/** digitar numa linha (a pessoa escreveu: deixa de ser maquina) */
export function escreverLinha(cartoes: Cartao[], i: number, j: number, texto: string): Cartao[] {
    const cs = copia(cartoes)
    if (!cs[i]) return cartoes
    cs[i].trad[j] = texto
    cs[i].maquina[j] = false
    return cs
}

/** o bloco editado como texto (uma linha por linha) */
export function escreverBloco(cartoes: Cartao[], i: number, texto: string): Cartao[] {
    const cs = copia(cartoes)
    if (!cs[i]) return cartoes
    cs[i].trad = String(texto).split(/\r?\n/)
    cs[i].maquina = cs[i].trad.map(() => false)
    cs[i].bloco = true
    return cs
}

// ---------------------------------------------------------------- rascunho de maquina (so linhas vazias)

/** onde a maquina pode escrever: linhas vazias de cartoes no modo linhas. Devolve [cartao, linha, texto PT] */
export function vaziasParaMaquina(cartoes: Cartao[]): { i: number; j: number; pt: string }[] {
    const r: { i: number; j: number; pt: string }[] = []
    cartoes.forEach((c, i) => {
        if (c.bloco) return
        const pts = c.pt.filter(cheio)
        c.trad.forEach((t, j) => {
            if (!cheio(t) && pts[j]) r.push({ i, j, pt: pts[j] })
        })
    })
    return r
}

/** poe o que a maquina devolveu. Texto vazio ou faltando = nada muda naquela linha (nada adivinhado) */
export function porMaquina(cartoes: Cartao[], respostas: { i: number; j: number; texto: string | null }[]): Cartao[] {
    const cs = copia(cartoes)
    for (const r of respostas) {
        const c = cs[r.i]
        if (!c || c.bloco || !cheio(r.texto) || cheio(c.trad[r.j])) continue
        c.trad[r.j] = String(r.texto).trim()
        c.maquina[r.j] = true
    }
    return cs
}

// ---------------------------------------------------------------- gravar e conferir

/** o que vai para slide.aliancaLinguas[codigo]; null = tirar a lingua deste slide (nada escrito) */
export function paraGravar(c: Cartao): LinguaDoSlide | null {
    const cheias = c.trad.filter(cheio)
    if (!cheias.length) return null
    const maq = c.maquina.some(Boolean)
    if (c.bloco || usadasAte(c.trad) > vagas(c)) {
        const out: LinguaDoSlide = { bloco: c.trad.filter(cheio).map((t) => t.trim()), base: [...c.pt], origem: maq ? "maquina" : "original", revisado: !maq }
        return out
    }
    let k = 0
    const linhas: string[] = []
    const maquina: boolean[] = []
    for (const t of c.pt) {
        if (!cheio(t)) {
            linhas.push("")
            maquina.push(false)
            continue
        }
        linhas.push(String(c.trad[k] || "").trim())
        maquina.push(!!c.maquina[k])
        k++
    }
    const out: LinguaDoSlide = { linhas, base: [...c.pt], origem: maq ? "maquina" : "original", revisado: !maq }
    if (maq) out.maquina = maquina
    return out
}

export type SeloDoCartao = { tipo: "ok" | "falta" | "bloco" | "mudou" | "maquina" | "naoCabe" | "sem"; texto: string }

export function mudouLinha(c: Cartao, j: number): boolean {
    return !!c.base && (c.base.length !== c.pt.length || normalPT(c.base[j] || "") !== normalPT(c.pt[j] || ""))
}

export function selosDoCartao(c: Cartao, naoCabe = false): SeloDoCartao[] {
    const r: SeloDoCartao[] = []
    const cheias = c.trad.filter(cheio).length
    if (!cheias) r.push({ tipo: "sem", texto: "vazio: sai só PT" })
    else if (c.bloco) r.push({ tipo: "bloco", texto: `bloco · ${vagas(c)} PT / ${cheias}` })
    else if (cheias < vagas(c)) r.push({ tipo: "falta", texto: `falta ${vagas(c) - cheias}` })
    else r.push({ tipo: "ok", texto: "ok" })
    if (c.base && c.pt.some((_t, j) => mudouLinha(c, j))) r.push({ tipo: "mudou", texto: "PT mudou" })
    if (c.maquina.some(Boolean)) r.push({ tipo: "maquina", texto: "máquina" })
    if (naoCabe) r.push({ tipo: "naoCabe", texto: "não cabe" })
    return r
}

/** o rodape: "7 de 9 slides com EN · 1 bloco · 1 PT mudou · nada passa da caixa" */
export function rodape(cartoes: Cartao[], codigo: CodigoLingua, naoCabem = 0): string {
    const com = cartoes.filter((c) => c.trad.some(cheio)).length
    const bloco = cartoes.filter((c) => c.bloco && c.trad.some(cheio)).length
    const mudou = cartoes.filter((c) => c.base && c.pt.some((_t, j) => mudouLinha(c, j))).length
    const partes = [`${com} de ${cartoes.length} slides com ${codigo.toUpperCase()}`]
    if (bloco) partes.push(`${bloco} ${bloco === 1 ? "bloco" : "blocos"}`)
    if (mudou) partes.push(`${mudou} PT mudou`)
    partes.push(naoCabem ? `${naoCabem} ${naoCabem === 1 ? "passa" : "passam"} da caixa` : "nada passa da caixa")
    return partes.join(" · ")
}

/**
 * as linhas do original ja usadas em algum cartao (apagadas a esquerda): "secao:linha". Vale a linha inteira, ou ela dentro de um lugar que so
 * junta linhas vizinhas do original; um pedaco de outra linha ("Santo" em "Santo é o Senhor") nao conta
 */
export function linhasUsadas(secoes: SecaoOriginal[], cartoes: Cartao[]): Set<string> {
    const usadas = new Set(cartoes.flatMap((c) => c.trad.filter(cheio).map(normal)))
    const r = new Set<string>()
    secoes.forEach((s, i) => {
        const linhas = s.linhas.map(normal)
        for (let j = 0; j < linhas.length; j++) {
            let junto = ""
            for (let k = j; k < linhas.length; k++) {
                junto = [junto, linhas[k]].filter(Boolean).join(" ")
                if (junto && usadas.has(junto)) for (let x = j; x <= k; x++) if (linhas[x]) r.add(`${i}:${x}`)
            }
        }
    })
    return r
}

// ---------------------------------------------------------------- gravar (puro: aliancaLingua.ts so poe no historico)

/**
 * revisao 7: os cartoes que o operador mexeu desde a abertura (texto, bloco ou maquina). Os outros NAO sao regravados: guardam a `base`
 * antiga (o "rev" continua) e o modo (o D8 nao vira bloco para sempre)
 */
export function cartoesMudados(antes: Cartao[], depois: Cartao[]): Cartao[] {
    const chave = (c: Cartao) => JSON.stringify([c.trad.map((t) => String(t || "").trim()), c.bloco, c.maquina.map(Boolean)])
    const porId = new Map(antes.map((c) => [c.id, chave(c)]))
    return depois.filter((c) => porId.get(c.id) !== chave(c))
}

const comModified = (show: any, agora: number) => ({ ...show, timestamps: { ...(show.timestamps || {}), modified: agora } })

/**
 * o show com a lingua dos `cartoes` gravada (copia; o original nao muda). Revisao B1: sobe `timestamps.modified` (salvar logo da leva B,
 * rastreio de nao salvos e o "mexido" do Sirvo dependem disso). Cartao vazio tira a lingua daquele slide.
 */
export function showComLingua(show: any, codigo: CodigoLingua, cartoes: Cartao[], origem: { titulo?: string; artista?: string; fonte?: string; url?: string } | null, agora: number): any {
    const novo = comModified(JSON.parse(JSON.stringify(show)), agora)
    for (const c of cartoes) {
        const sl = novo.slides?.[c.id]
        if (!sl) continue
        const dado = paraGravar(c)
        const linguas = { ...(sl.aliancaLinguas || {}) }
        if (dado) linguas[codigo] = dado
        else delete linguas[codigo]
        if (Object.keys(linguas).length) sl.aliancaLinguas = linguas
        else delete sl.aliancaLinguas
    }
    if (origem && (origem.titulo || origem.artista || origem.fonte)) novo.meta = { ...(novo.meta || {}), aliancaLinguas: { ...(novo.meta?.aliancaLinguas || {}), [codigo]: { ...origem } } }
    return novo
}

/** o show sem a lingua `codigo` em nenhum slide (null = nao tinha nada). Sobe `modified` (B1) */
export function showSemLingua(show: any, codigo: CodigoLingua, agora: number): any | null {
    const novo = JSON.parse(JSON.stringify(show))
    let mudou = false
    for (const sl of Object.values(novo.slides || {}) as any[]) {
        if (!sl?.aliancaLinguas?.[codigo]) continue
        delete sl.aliancaLinguas[codigo]
        if (!Object.keys(sl.aliancaLinguas).length) delete sl.aliancaLinguas
        mudou = true
    }
    return mudou ? comModified(novo, agora) : null
}
