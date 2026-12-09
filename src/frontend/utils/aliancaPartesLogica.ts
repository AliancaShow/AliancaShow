// Leva F (F4): organizar as partes das musicas do acervo. A conta inteira, pura (sem Svelte, stores nem IPC), para o teste.
//
// Para cada musica sai uma sugestao de grupo global (verse, chorus, pre_chorus, bridge, intro, outro, tag) para os slides PAIS. Nunca divide
// nem junta slides, nunca mexe no texto nem na ordem. O nome ("Verso", "Refrão") e a cor seguem o grupo global (o FreeShow ja faz isso a cada
// abertura, helpers/show.ts createGroups) e o numero ("Verso 1, 2") o FreeShow poe sozinho.
//
// Duas fontes:
//  a) a propria letra: o bloco que se repete (o mesmo pai repetido no arranjo, ou pais diferentes com o texto quase igual) e o refrao; o
//     repetido menor logo antes do refrao e o pre-refrao; o resto e verso. So SUGESTAO: nunca e aplicada sozinha;
//  b) o texto achado na internet com rotulos ([Verse 1], [Chorus], [Refrão], [Primeira Parte]...): as linhas da musica sao casadas com as do
//     texto e o rotulo da secao vai para o slide. So esta pode ser aplicada sozinha, e so com confianca ALTA: >= 80% das linhas casam, todo
//     pai recebe rotulo certo, nenhuma fronteira de secao cai no meio de um pai, a ordem bate e o titulo do texto achado e o da musica.
// Qualquer duvida vai para "Para revisar", com a sugestao e o motivo.

export type GrupoGlobal = "verse" | "chorus" | "pre_chorus" | "bridge" | "intro" | "outro" | "tag"
export const GRUPOS: GrupoGlobal[] = ["verse", "chorus", "pre_chorus", "bridge", "intro", "outro", "tag"]
export const NOMES_PT: { [g in GrupoGlobal]: string } = { verse: "Verso", chorus: "Refrão", pre_chorus: "Pré-refrão", bridge: "Ponte", intro: "Intro", outro: "Final", tag: "Tag" }

/** um slide pai: o texto dele JUNTO com o dos filhos (estrofe quebrada em varios slides) */
export type PaiDaMusica = { id: string; texto: string; group?: string | null; globalGroup?: string | null; color?: string | null }
/** `pais` sem repeticao, na ordem da 1a aparicao; `arranjo` = os ids dos pais na ordem do leiaute ATIVO, com as repeticoes */
export type MusicaParaPartes = { nome: string; artista?: string; pais: PaiDaMusica[]; arranjo: string[] }
export type Rotulos = { [paiId: string]: GrupoGlobal }

// ---------------------------------------------------------------- texto

const MARCAS_DE_REPETICAO = /\(?\s*(?:\d+\s*x|x\s*\d+|bis|repete|repetir)\s*\)?/gi

export function normalizarLinha(t: string): string {
    return (t || "")
        .replace(MARCAS_DE_REPETICAO, " ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
}
export const linhasDe = (texto: string): string[] => (texto || "").split(/\r?\n/).map(normalizarLinha).filter(Boolean)

/** semelhanca de 0 a 1 (distancia de edicao), como o `similarity` do txt.ts, sem importar o conversor */
export function semelhanca(a: string, b: string): number {
    if (a === b) return 1
    const [longa, curta] = a.length >= b.length ? [a, b] : [b, a]
    if (!longa.length) return 1
    let anterior = Array.from({ length: curta.length + 1 }, (_, j) => j)
    for (let i = 1; i <= longa.length; i++) {
        const atual = [i]
        for (let j = 1; j <= curta.length; j++) atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (longa[i - 1] === curta[j - 1] ? 0 : 1))
        anterior = atual
    }
    return (longa.length - anterior[curta.length]) / longa.length
}

// ---------------------------------------------------------------- ja tem partes?

const GENERICOS = new Set(["", "-", "verso", "verse", "slide", "estrofe"])
const nomeLimpo = (g: string | null | undefined) => normalizarLinha(g || "").replace(/\s*\d+$/, "")

/** "ja tem partes" = algum pai com grupo global diferente de verso, ou com nome proprio que nao e o generico ("", "—", "Verso", "Slide") */
export function jaTemPartes(m: MusicaParaPartes): boolean {
    return m.pais.some((p) => (p.globalGroup && p.globalGroup !== "verse") || (!p.globalGroup && !GENERICOS.has(nomeLimpo(p.group))))
}

// ---------------------------------------------------------------- a) pela propria letra

export const SEMELHANCA_REPETIDA = 0.95

export type SugestaoDaLetra = { rotulos: Rotulos; motivos: string[]; avisos: string[] }

export function pareceMedley(nome: string): boolean {
    const n = (nome || "").toLowerCase()
    return /medley|pot[- ]?pourri/.test(n) || /\S\s*\/\s*\S/.test(n) || /\s\+\s/.test(n) || /\S\s[-–]\s\S/.test(n.replace(/\(.*?\)/g, ""))
}

export function sugestaoPelaLetra(m: MusicaParaPartes): SugestaoDaLetra {
    const motivos: string[] = []
    const avisos: string[] = []
    const rotulos: Rotulos = {}
    const pais = m.pais.filter((p) => linhasDe(p.texto).length)
    if (!pais.length) return { rotulos, motivos: ["sem letra"], avisos }

    // grupos de texto (pais diferentes com o mesmo texto contam juntos)
    const textos = pais.map((p) => linhasDe(p.texto).join(" "))
    const grupoDe: number[] = []
    const grupos: number[][] = []
    pais.forEach((_, i) => {
        const g = grupos.findIndex((membros) => semelhanca(textos[membros[0]], textos[i]) >= SEMELHANCA_REPETIDA)
        if (g >= 0) {
            grupos[g].push(i)
            grupoDe[i] = g
        } else {
            grupoDe[i] = grupos.length
            grupos.push([i])
        }
    })
    const vezes = (i: number) => Math.max(1, m.arranjo.filter((id) => id === pais[i].id).length)
    const ocorrencias = grupos.map((membros) => membros.reduce((s, i) => s + vezes(i), 0))
    const repetidos = grupos.map((_, g) => g).filter((g) => ocorrencias[g] >= 2)

    if (grupos.some((membros) => membros.length > 1)) avisos.push("o mesmo texto está em slides diferentes: o FreeShow vai numerar (Refrão 1, Refrão 2)")
    if (pareceMedley(m.nome)) motivos.push("o nome parece de medley (duas músicas juntas)")

    if (!repetidos.length) {
        motivos.push("nenhum bloco se repete: sem refrão claro")
        // hino com o refrao DENTRO de cada estrofe (o mesmo fim de estrofe em todos os slides)
        const finais = pais.map((p) => linhasDe(p.texto).slice(-2).join(" "))
        if (pais.length >= 3 && finais.every((f) => f && semelhanca(f, finais[0]) >= 0.9)) motivos.push("as estrofes terminam iguais: o refrão parece estar dentro dos slides")
        pais.forEach((p) => (rotulos[p.id] = "verse"))
        return { rotulos, motivos, avisos }
    }

    // refrao: o repetido mais vezes (empate: o de mais linhas)
    const linhasDoGrupo = (g: number) => linhasDe(pais[grupos[g][0]].texto).length
    const ordenados = [...repetidos].sort((a, b) => ocorrencias[b] - ocorrencias[a] || linhasDoGrupo(b) - linhasDoGrupo(a))
    const refrao = ordenados[0]
    if (ordenados.length > 1 && ocorrencias[ordenados[1]] === ocorrencias[refrao] && linhasDoGrupo(ordenados[1]) === linhasDoGrupo(refrao)) motivos.push("dois blocos se repetem igual: não dá para saber qual é o refrão")
    if (repetidos.length > 1) motivos.push("mais de um bloco se repete")

    // pre-refrao: repetido, menor que o refrao, e SEMPRE logo antes dele no arranjo
    const idsDoRefrao = new Set(grupos[refrao].map((i) => pais[i].id))
    const sempreAntesDoRefrao = (g: number) => {
        const ids = new Set(grupos[g].map((i) => pais[i].id))
        const posicoes = m.arranjo.map((id, k) => (ids.has(id) ? k : -1)).filter((k) => k >= 0)
        return posicoes.length > 0 && posicoes.every((k) => idsDoRefrao.has(m.arranjo[k + 1]))
    }
    pais.forEach((p, i) => {
        const g = grupoDe[i]
        if (g === refrao) rotulos[p.id] = "chorus"
        else if (repetidos.includes(g) && linhasDoGrupo(g) < linhasDoGrupo(refrao) && sempreAntesDoRefrao(g)) rotulos[p.id] = "pre_chorus"
        else rotulos[p.id] = "verse"
    })

    const primeiroRefrao = m.arranjo.findIndex((id) => idsDoRefrao.has(id))
    if (primeiroRefrao === 0) motivos.push("a música começa pelo refrão")
    // bloco unico no fim, diferente, depois do ultimo refrao: pode ser ponte, mas so a internet confirma
    const ultimoRefrao = m.arranjo.map((id, k) => (idsDoRefrao.has(id) ? k : -1)).reduce((a, b) => Math.max(a, b), -1)
    const depois = m.arranjo.slice(ultimoRefrao + 1).filter((id) => rotulos[id] === "verse")
    if (ultimoRefrao >= 0 && depois.length && pais.filter((p) => rotulos[p.id] === "verse").length > 1) motivos.push("há um bloco diferente depois do último refrão (ponte ou final?)")
    return { rotulos, motivos, avisos }
}

// ---------------------------------------------------------------- b) pela internet

export type Certeza = "certa" | "media"
export type Secao = { rotulo: GrupoGlobal | null; certeza: Certeza; original: string; linhas: string[] }

/** "[Verse 1]", "[Chorus: Nome]", "[Refrão]", "[Primeira Parte]", "Refrão:", "Coro" (linha sozinha) -> o grupo global */
export function rotuloDoCabecalho(cab: string): { rotulo: GrupoGlobal | null; certeza: Certeza } | null {
    let t = normalizarLinha(cab.replace(/:.*$/, "")).replace(/\s*\d+$/, "")
    t = t.replace(/^(tab|solo)\b.*$/, "solo")
    if (/^(verse|verso|estrofe)$/.test(t)) return { rotulo: "verse", certeza: "certa" }
    if (/^(chorus|refrao|coro|refrain)$/.test(t)) return { rotulo: "chorus", certeza: "certa" }
    if (/^(pre ?chorus|pre ?refrao)$/.test(t)) return { rotulo: "pre_chorus", certeza: "certa" }
    if (/^(bridge|ponte)$/.test(t)) return { rotulo: "bridge", certeza: "certa" }
    if (/^(intro|introducao)$/.test(t)) return { rotulo: "intro", certeza: "certa" }
    if (/^(outro|final|ending|encerramento)$/.test(t)) return { rotulo: "outro", certeza: "certa" }
    if (/^(tag|post ?chorus|pos ?refrao)$/.test(t)) return { rotulo: "tag", certeza: "certa" }
    // Cifra Club / UG em portugues: "Segunda Parte" muitas vezes e pre-refrao. Verso, mas so para revisar
    if (/^((primeira|segunda|terceira|quarta|quinta) parte|parte)$/.test(t)) return { rotulo: "verse", certeza: "media" }
    if (/^(solo|interludio|instrumental|riff)$/.test(t)) return { rotulo: null, certeza: "certa" }
    return null
}

const CABECALHO_COLCHETE = /^\s*\[([^\]]{1,40})\]\s*(.*)$/
const CABECALHO_SOLTO = /^\s*((?:verso|verse|refr[aã]o|coro|chorus|ponte|bridge|pr[eé][- ]?refr[aã]o|pre[- ]?chorus|intro(?:du[cç][aã]o)?|final|outro|tag|estrofe|(?:primeira|segunda|terceira|quarta) parte)(?:\s*\d+)?)\s*:?\s*$/i
const ACORDE = /^[A-G](?:#|b)?(?:m|maj|min|dim|aug|sus|add|M|º|°|\+)?\d*(?:(?:sus|add|maj|M|\+|-)?\d+)*(?:\([^)]*\))?(?:\/[A-G](?:#|b)?)?$/

/** linha so de acordes (UG traz as cifras junto) ou de tablatura */
export function linhaDeAcordes(linha: string): boolean {
    const t = linha.trim()
    if (!t) return false
    if (/[|]-|-{3,}/.test(t)) return true
    const pedacos = t.split(/\s+/).filter((p) => p && !/^[|/()-]+$/.test(p))
    return pedacos.length > 0 && pedacos.every((p) => ACORDE.test(p))
}

export function analisarTextoDaInternet(texto: string): Secao[] {
    const secoes: Secao[] = []
    let atual: Secao = { rotulo: null, certeza: "certa", original: "", linhas: [] }
    const fechar = () => {
        if (atual.linhas.length || atual.original) secoes.push(atual)
    }
    for (const bruta of (texto || "").split(/\r?\n/)) {
        // "[Intro] G D Em C": o cabecalho e o resto da linha (acordes saem; letra fica)
        const colchete = CABECALHO_COLCHETE.exec(bruta)
        const cab = colchete?.[1] ?? CABECALHO_SOLTO.exec(bruta)?.[1]
        let resto = colchete ? colchete[2] : bruta
        if (cab !== undefined) {
            const r = rotuloDoCabecalho(cab)
            fechar()
            atual = { rotulo: r?.rotulo ?? null, certeza: r?.certeza ?? "media", original: cab.trim(), linhas: [] }
            if (!colchete) resto = ""
        }
        if (linhaDeAcordes(resto)) continue
        const l = normalizarLinha(resto)
        if (l) atual.linhas.push(l)
    }
    fechar()
    return secoes.filter((s) => s.linhas.length)
}

export const temRotulos = (secoes: Secao[]): boolean => secoes.some((s) => s.original)

export const SEMELHANCA_LINHA = 0.8
export const COBERTURA_MINIMA = 0.8

export type CasamentoInternet = {
    rotulos: Rotulos
    cobertura: number
    todosRotulados: boolean
    fronteiraNoMeio: string[]
    ordemOk: boolean
    tituloOk: boolean
    certezaMedia: boolean
    alta: boolean
    motivos: string[]
}

export function tituloBate(nome: string, achado: string | undefined): boolean {
    if (!achado) return true
    const a = normalizarLinha(nome.replace(/\(.*?\)/g, ""))
    const b = normalizarLinha(achado.replace(/\(.*?\)/g, ""))
    if (!a || !b) return true
    return a.includes(b) || b.includes(a) || semelhanca(a, b) >= 0.7
}

export function casarComInternet(m: MusicaParaPartes, secoes: Secao[], achado: { titulo?: string; artista?: string } = {}): CasamentoInternet {
    const rotulos: Rotulos = {}
    const motivos: string[] = []
    const fronteiraNoMeio: string[] = []
    let total = 0
    let casadas = 0
    let certezaMedia = false
    const secaoDoPai: { [id: string]: number } = {}

    for (const p of m.pais) {
        const linhas = linhasDe(p.texto)
        if (!linhas.length) continue
        const porSecao = new Map<number, number>()
        for (const l of linhas) {
            total++
            let melhor = -1
            let nota = 0
            secoes.forEach((s, si) =>
                s.linhas.forEach((sl) => {
                    const n = semelhanca(l, sl)
                    // empate: a secao que ja recebeu linhas deste pai (refrao repetido no site fica com a mesma secao)
                    if (n > nota || (n === nota && n > 0 && porSecao.has(si) && !porSecao.has(melhor))) {
                        nota = n
                        melhor = si
                    }
                })
            )
            if (nota >= SEMELHANCA_LINHA) {
                casadas++
                porSecao.set(melhor, (porSecao.get(melhor) || 0) + 1)
            }
        }
        if (!porSecao.size) continue
        const [si] = [...porSecao.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
        secaoDoPai[p.id] = si
        const rotulosDoPai = new Set([...porSecao.keys()].map((k) => secoes[k].rotulo ?? "?"))
        if (rotulosDoPai.size > 1) fronteiraNoMeio.push(p.id)
        const s = secoes[si]
        if (s.rotulo) {
            rotulos[p.id] = s.rotulo
            if (s.certeza === "media") certezaMedia = true
        }
    }

    const cobertura = total ? casadas / total : 0
    const pais = m.pais.filter((p) => linhasDe(p.texto).length)
    const todosRotulados = pais.every((p) => rotulos[p.id])

    // ordem: as secoes NOVAS (texto ainda nao visto) aparecem na ordem do texto achado
    let ordemOk = true
    const vistas: string[] = []
    let ultima = -1
    for (const id of m.arranjo) {
        const si = secaoDoPai[id]
        if (si === undefined) continue
        const chave = secoes[si].linhas.join(" ")
        if (vistas.includes(chave)) continue
        vistas.push(chave)
        const primeira = secoes.findIndex((s) => s.linhas.join(" ") === chave)
        if (primeira < ultima) ordemOk = false
        ultima = Math.max(ultima, primeira)
    }

    const tituloOk = tituloBate(m.nome, achado.titulo)
    if (cobertura < COBERTURA_MINIMA) motivos.push(`só ${Math.round(cobertura * 100)}% das linhas casam com o texto achado`)
    if (!todosRotulados) motivos.push("algum slide ficou sem parte no texto achado")
    if (fronteiraNoMeio.length) motivos.push("uma divisão de parte cai no meio de um slide")
    if (!ordemOk) motivos.push("a ordem das partes é diferente do texto achado")
    if (!tituloOk) motivos.push(`o texto achado é de outra música ("${achado.titulo}")`)
    if (certezaMedia) motivos.push('o texto achado usa "Primeira/Segunda Parte" (pode ser pré-refrão)')
    const alta = cobertura >= COBERTURA_MINIMA && todosRotulados && !fronteiraNoMeio.length && ordemOk && tituloOk && !certezaMedia
    return { rotulos, cobertura, todosRotulados, fronteiraNoMeio, ordemOk, tituloOk, certezaMedia, alta, motivos }
}

// ---------------------------------------------------------------- a decisao

export type Decisao = {
    acao: "aplicar" | "revisar" | "sem-mudanca" | "pular"
    origem: "internet" | "letra" | null
    rotulos: Rotulos
    motivos: string[]
    avisos: string[]
}

export const rotuloAtual = (p: PaiDaMusica): GrupoGlobal | null => (GRUPOS.includes(p.globalGroup as GrupoGlobal) ? (p.globalGroup as GrupoGlobal) : null)
export const mudaAlgo = (m: MusicaParaPartes, rotulos: Rotulos): boolean => m.pais.some((p) => rotulos[p.id] && rotulos[p.id] !== rotuloAtual(p))

/** `consulta` = o que a consulta a internet deu (leva G, G1/G8). Sem ela: "desligada" (sem `internet`) ou "nao-achou" (com `internet`) */
export function decidir(m: MusicaParaPartes, opcoes: { internet?: { secoes: Secao[]; titulo?: string; artista?: string } | null; consulta?: Consulta; refazer?: boolean; soEsta?: boolean } = {}): Decisao {
    if (jaTemPartes(m) && !opcoes.refazer) return { acao: "pular", origem: null, rotulos: {}, motivos: ["já tem partes"], avisos: [] }
    const letra = sugestaoPelaLetra(m)
    const net = opcoes.internet && temRotulos(opcoes.internet.secoes) ? casarComInternet(m, opcoes.internet.secoes, opcoes.internet) : null

    if (net?.alta) {
        if (!mudaAlgo(m, net.rotulos)) return { acao: "sem-mudanca", origem: "internet", rotulos: net.rotulos, motivos: [], avisos: letra.avisos }
        return { acao: "aplicar", origem: "internet", rotulos: net.rotulos, motivos: [], avisos: letra.avisos }
    }
    // a internet achou a musica mas com duvida: a sugestao dela vai para revisar; senao, a da letra
    const usarNet = !!net && net.cobertura >= 0.5 && net.tituloOk
    const rotulos = usarNet ? { ...letra.rotulos, ...net!.rotulos } : letra.rotulos
    const consulta: Consulta = opcoes.consulta ?? (opcoes.internet === undefined || opcoes.internet === null ? "desligada" : "nao-achou")
    const motivos = [...(net ? net.motivos : [motivoDaConsulta(consulta, opcoes.soEsta)].filter(Boolean)), ...(usarNet ? [] : letra.motivos)]
    if (!mudaAlgo(m, rotulos)) return { acao: "sem-mudanca", origem: usarNet ? "internet" : "letra", rotulos, motivos, avisos: letra.avisos }
    return { acao: "revisar", origem: usarNet ? "internet" : "letra", rotulos, motivos, avisos: letra.avisos }
}

// ---------------------------------------------------------------- leva G (G1/G8): a consulta a internet, rodada a rodada
// Rodadas de 20 consultas que continuam de onde pararam. A memoria (por maquina) guarda o que ja foi consultado: o que a internet NAO achou
// nunca e consultado de novo sozinho (o dono arruma a mao, pelo ⋮ "Organizar so esta musica"); falha de rede/da fonte volta na proxima
// rodada, ate TENTATIVAS_MAX rodadas seguidas (depois sai da fila automatica e fica na lista para o operador). "Para revisar" acumula entre
// rodadas e volta ao reabrir a janela.
//
// Regra do "nao achou" (revisao da leva G): so quando TODAS as fontes consultaveis responderam sem achar. Fonte que falhou (rede, prazo,
// 5xx, formato inesperado) ou recusou por excesso (403/429) impede: a musica volta. A UNICA excecao e o Genius "indisponivel" (recusou com
// 403/429/desafio e ficou fora do ar nesta sessao): ele nao conta como fonte consultavel, senao, com o Genius morto, nada nunca seria "nao achou".

export const RODADA_INTERNET = 20
export const FALHAS_SEGUIDAS = 3
export const TENTATIVAS_MAX = 3
export const TETO_MEMORIA = 20000
export const TETO_REVISAR = 500

export type ResultadoDaConsulta = "achou" | "sem-rotulos" | "nao-achou" | "falhou" | "bloqueado"
/** `desistiu` = falhou TENTATIVAS_MAX rodadas seguidas: saiu da fila automatica */
export type Consulta = ResultadoDaConsulta | "desistiu" | "desligada" | "nao-consultada"

/** o motivo que aparece no item (tabela unica) */
export const MOTIVO_DA_CONSULTA: { [c in Consulta]: string } = {
    achou: "",
    "sem-rotulos": "a internet achou a letra, mas sem as partes marcadas",
    "nao-achou": "a internet não achou",
    falhou: "a internet não respondeu (tenta de novo na próxima rodada)",
    desistiu: `a internet não respondeu (${TENTATIVAS_MAX} tentativas): arrume à mão`,
    bloqueado: "o site recusou (excesso de pedidos); tenta de novo na próxima rodada",
    desligada: "consulta desligada",
    "nao-consultada": "não consultada ainda (próxima rodada)"
}

/** no ⋮ "Organizar só esta música" nao ha rodada nem fila automatica: sem "próxima rodada" nem "arrume à mão" (segunda revisao, 6) */
const MOTIVO_SO_ESTA: { [c in Consulta]?: string } = {
    falhou: "a internet não respondeu: tente de novo daqui a pouco",
    desistiu: "a internet não respondeu: tente de novo daqui a pouco",
    bloqueado: "o site recusou (excesso de pedidos): tente de novo daqui a pouco"
}
export const motivoDaConsulta = (c: Consulta, soEsta = false): string => (soEsta && MOTIVO_SO_ESTA[c]) || MOTIVO_DA_CONSULTA[c]

/** a frase curta ao lado do nome da musica */
export function seloDaConsulta(consulta: Consulta | undefined, origem: Decisao["origem"], soEsta = false): string {
    if (origem === "internet") return "pela internet"
    if (soEsta && (consulta === "falhou" || consulta === "desistiu")) return "a internet não respondeu agora"
    if (consulta === "nao-achou") return "a internet não achou"
    if (consulta === "sem-rotulos") return "achou a letra, sem as partes marcadas"
    if (consulta === "desistiu") return `não respondeu (${TENTATIVAS_MAX} tentativas)`
    if (consulta === "falhou" || consulta === "nao-consultada") return MOTIVO_DA_CONSULTA[consulta]
    if (consulta === "bloqueado") return "o site recusou (excesso de pedidos)"
    if (consulta === "achou") return "pela letra"
    return "consulta desligada"
}

export type RespostaDaBusca = { resultados?: ResultadoDaBusca[]; respondeu?: number; falhou?: number; indisponivel?: number; bloqueado?: boolean; fontes?: { [fonte: string]: string } } | null | undefined
export type ResultadoDaBusca = { source?: string; title?: string; artist?: string; key?: string }
export type RespostaDoPegar = { texto?: string; estado?: string; bloqueado?: boolean } | null | undefined

/** a busca: null = achou um resultado, segue para pegar a letra (mesmo que outra fonte tenha recusado). Ver a regra do "nao achou" acima */
export function classificarBusca(busca: RespostaDaBusca, achouResultado: boolean): ResultadoDaConsulta | null {
    if (!busca) return "falhou"
    if (achouResultado) return null
    if ((busca.falhou || 0) > 0) return "falhou"
    if (busca.bloqueado) return "bloqueado"
    if ((busca.respondeu || 0) > 0) return "nao-achou"
    return "falhou"
}

/** pegar a letra: so e "nao achou" se a pagina veio no formato esperado e sem letra; erro de rede/fonte (ou fonte que saiu do ar) = falhou */
export function classificarPegar(pegar: RespostaDoPegar, secoes: Secao[]): ResultadoDaConsulta {
    if (!pegar) return "falhou"
    if (pegar.bloqueado || pegar.estado === "bloqueado") return "bloqueado"
    if (pegar.estado !== "respondeu") return "falhou"
    if (!String(pegar.texto || "").trim()) return "nao-achou"
    return temRotulos(secoes) ? "achou" : "sem-rotulos"
}

/** os resultados a tentar, na ordem: o melhor e, se houver, o melhor da OUTRA fonte (o Genius sem letra ainda tenta o UG; segunda revisao, 3) */
export function candidatosDaBusca<T extends ResultadoDaBusca>(nome: string, artista: string, lista: T[]): T[] {
    const melhor = melhorResultado(nome, artista, lista)
    if (!melhor) return []
    const outro = melhorResultado(
        nome,
        artista,
        lista.filter((r) => r.source !== melhor.source)
    )
    return outro ? [melhor, outro] : [melhor]
}

export type AchadoDaInternet = { resultado: ResultadoDaConsulta; secoes?: Secao[]; titulo?: string; artista?: string; fontes?: { [fonte: string]: string } }
/** pergunta ao main (o lote passa o canal; os testes, uma internet simulada) */
export type PerguntaDaInternet = (pedido: { acao: "buscar"; titulo: string; artista: string } | { acao: "pegar"; resultado: ResultadoDaBusca }) => Promise<any>

/** a consulta de uma musica: busca, escolhe e pega a letra. O que uma fonte achou vale mesmo com a outra recusando (bloqueado ou em pausa;
 *  segunda revisao, 1). Sem pagina com letra, "nao achou" so se todas as fontes consultaveis responderam (a regra acima) */
export async function consultarLetra(m: { nome: string; artista?: string }, perguntar: PerguntaDaInternet): Promise<AchadoDaInternet> {
    const busca: RespostaDaBusca = await perguntar({ acao: "buscar", titulo: m.nome.replace(/\(.*?\)/g, "").trim(), artista: m.artista || "" })
    const lista = Array.isArray(busca?.resultados) ? busca!.resultados! : []
    const fontes = busca?.fontes
    const tentar = candidatosDaBusca(m.nome, m.artista || "", lista)
    const r1 = classificarBusca(busca, tentar.length > 0)
    if (r1 || !tentar.length) return { resultado: r1 || "nao-achou", fontes }
    let semRotulos: AchadoDaInternet | null = null
    const ruins: ResultadoDaConsulta[] = []
    for (const c of tentar) {
        const pegar: RespostaDoPegar = await perguntar({ acao: "pegar", resultado: c })
        const secoes = pegar?.texto ? analisarTextoDaInternet(pegar.texto) : []
        const r = classificarPegar(pegar, secoes)
        const achado: AchadoDaInternet = { resultado: r, secoes, titulo: c.title, artista: c.artist, fontes }
        if (r === "achou") return achado
        if (r === "sem-rotulos") semRotulos = semRotulos || achado
        else ruins.push(r)
    }
    if (semRotulos) return semRotulos
    if (ruins.includes("falhou")) return { resultado: "falhou", fontes }
    if (ruins.includes("bloqueado")) return { resultado: "bloqueado", fontes }
    // as paginas vieram sem letra; se alguma fonte da busca falhou ou recusou, ela ainda pode ter a letra: volta
    const daBusca = classificarBusca(busca, false)
    return { resultado: daBusca === "falhou" || daBusca === "bloqueado" ? daBusca : "nao-achou", fontes }
}

// ----- a memoria das consultas (localStorage)
/** `precisa` = lida, precisa da internet, ainda nao consultada (a fila); `falhou` = com `tentativas` (volta ate TENTATIVAS_MAX) */
export type NaMemoria = "achou" | "sem-rotulos" | "nao-achou" | "sem-precisar" | "nao-musica" | "precisa" | "falhou"
/** `juntou` (leva H, H3): 1 = ja passou pela regra de blocos; 0 = "achou" de antes da leva H com um rotulo por linha (precisa consultar de
 *  novo, uma vez); sem o campo = "achou" de antes da leva H ainda nao lida */
export type EntradaDaMemoria = { em: number; resultado: NaMemoria; modificado: number | null; tentativas?: number; juntou?: 0 | 1 }
export type MemoriaDasConsultas = { [showId: string]: EntradaDaMemoria }

/** bloqueado (o site recusou por excesso) NAO entra: nao e culpa da musica, volta sem contar tentativa */
export const entraNaMemoria = (r: string | undefined): r is NaMemoria => r === "achou" || r === "sem-rotulos" || r === "nao-achou" || r === "sem-precisar" || r === "nao-musica" || r === "precisa" || r === "falhou"

/** falhou TENTATIVAS_MAX rodadas seguidas: sai da fila automatica */
export const desistiu = (e: EntradaDaMemoria | undefined): boolean => (e?.resultado === "falhou" || (e?.resultado === "achou" && e.juntou === 0)) && (e.tentativas || 0) >= TENTATIVAS_MAX

/** a rodada pula esta musica? O que foi consultado nunca volta sozinho; "sem-precisar"/"nao-musica" voltam se a musica mudou depois
 *  (e "sem-precisar" tambem com "refazer as que ja tem partes"); "precisa" e a fila; "falhou" volta ate TENTATIVAS_MAX */
export function pulaPelaMemoria(e: EntradaDaMemoria | undefined, modificadoAgora: number | null | undefined, refazer = false): boolean {
    if (!e) return false
    if (e.resultado === "sem-precisar" || e.resultado === "nao-musica") {
        if (refazer && e.resultado === "sem-precisar") return false
        return !((modificadoAgora || 0) > (e.modificado || 0))
    }
    if (e.resultado === "precisa") return false
    if (e.resultado === "falhou") return desistiu(e)
    // leva H (H3): o "achou" de antes da regra de blocos volta UMA vez (so e consultado de novo se tem um rotulo por linha)
    if (e.resultado === "achou" && e.juntou !== 1) return desistiu(e)
    return true
}

/** os candidatos que a proxima rodada le, sem os que a memoria pula e sem os pulados agora (em uso etc.) nesta sessao da janela.
 *  As que ja falharam vao para o fim da fila (nao gastam as primeiras vagas de toda rodada) */
export function proximaRodada<T extends { id: string; modificado?: number | null }>(candidatos: T[], memoria: MemoriaDasConsultas, refazer = false, puladasAgora: Set<string> = new Set()): T[] {
    const fila = candidatos.filter((c) => !puladasAgora.has(c.id) && !pulaPelaMemoria(memoria[c.id], c.modificado, refazer))
    return [...fila.filter((c) => memoria[c.id]?.resultado !== "falhou"), ...fila.filter((c) => memoria[c.id]?.resultado === "falhou")]
}

/** o que falta: `paraConsultar` = ja lidas que precisam da internet (inclui as que falharam); `naoLidas` = ainda nao lidas (podem ja ter partes) */
export function contarFaltam<T extends { id: string; modificado?: number | null }>(candidatos: T[], memoria: MemoriaDasConsultas, refazer = false, puladasAgora: Set<string> = new Set()): { paraConsultar: T[]; naoLidas: T[] } {
    const fila = proximaRodada(candidatos, memoria, refazer, puladasAgora)
    const conhecida = (c: T) => memoria[c.id]?.resultado === "precisa" || memoria[c.id]?.resultado === "falhou" || precisaReagrupar(memoria[c.id])
    return { paraConsultar: fila.filter(conhecida), naoLidas: fila.filter((c) => !conhecida(c)) }
}

/** leva H (H3): ja lida, tem rotulo por linha, falta a consulta de novo */
export const precisaReagrupar = (e: EntradaDaMemoria | undefined): boolean => e?.resultado === "achou" && e.juntou === 0

/** a rodada ja fez as consultas dela */
export const rodadaCheia = (consultas: number, teto = RODADA_INTERNET) => consultas >= teto

/** o que custou uma consulta (ou desistiu) nunca e podado por idade: podar faria a internet ser consultada de novo (segunda revisao, 4) */
const guardaParaSempre = (e: EntradaDaMemoria) => e.resultado === "achou" || e.resultado === "sem-rotulos" || e.resultado === "nao-achou" || e.resultado === "falhou"

/** anota (bloqueado nao entra) e, acima do teto, poda as mais antigas das que se refazem so lendo (sem-precisar, nao-musica, precisa).
 *  "falhou" soma uma tentativa a uma falha anterior */
/** `juntou` so vale para "achou"; `falhouAgora` (H3): a nova consulta de uma "achou" falhou e conta uma tentativa, como as demais */
export function anotarNaMemoria(mem: MemoriaDasConsultas, showId: string, resultado: string | undefined, modificado: number | null | undefined, agora: number, teto = TETO_MEMORIA, juntou?: 0 | 1, falhouAgora = false): MemoriaDasConsultas {
    if (!entraNaMemoria(resultado)) return mem
    const antes = mem[showId]
    const entrada: EntradaDaMemoria = { em: agora, resultado, modificado: modificado ?? null }
    if (resultado === "achou" && juntou !== undefined) entrada.juntou = juntou
    if (resultado === "achou" && juntou === 0 && falhouAgora) entrada.tentativas = (antes?.resultado === "achou" && antes.juntou === 0 ? antes.tentativas || 0 : 0) + 1
    if (resultado === "falhou") entrada.tentativas = (antes?.resultado === "falhou" ? antes.tentativas || 1 : 0) + 1
    const novo = { ...mem, [showId]: entrada }
    const ids = Object.keys(novo)
    if (ids.length <= teto) return novo
    ids.filter((id) => !guardaParaSempre(novo[id]))
        .sort((a, b) => novo[a].em - novo[b].em)
        .slice(0, ids.length - teto)
        .forEach((id) => delete novo[id])
    return novo
}

export function lerMemoria(texto: string | null | undefined): MemoriaDasConsultas {
    try {
        const v = JSON.parse(texto || "{}")
        if (!v || typeof v !== "object" || Array.isArray(v)) return {}
        const r: MemoriaDasConsultas = {}
        Object.entries(v).forEach(([id, e]: [string, any]) => {
            if (!e || !entraNaMemoria(e.resultado) || typeof e.em !== "number") return
            r[id] = { em: e.em, resultado: e.resultado, modificado: typeof e.modificado === "number" ? e.modificado : null }
            if (e.resultado === "falhou") r[id].tentativas = typeof e.tentativas === "number" ? e.tentativas : 1
            if (e.resultado === "achou" && (e.juntou === 0 || e.juntou === 1)) r[id].juntou = e.juntou
            if (e.resultado === "achou" && e.juntou === 0 && typeof e.tentativas === "number") r[id].tentativas = e.tentativas
        })
        return r
    } catch (e) {
        // memoria ilegivel: recomeca (as "nao achou" seriam consultadas de novo uma vez)
        return {}
    }
}

/** musica pulada com o show lido: so o que e permanente vai para a memoria (e volta se a musica mudar). Em uso (aberta, no roteiro, no ar),
 *  rascunho do Sirvo e categoria so de leitura sao passageiros: null = "pulada agora", volta na proxima rodada */
export function memoriaDoPulo(s: SituacaoDaMusica): "nao-musica" | null {
    // travada e passageira (volta quando destravar): pulada agora, como as em uso (segunda revisao, 5)
    if (s.referencia) return "nao-musica"
    return null
}

// ----- "Para revisar" guardado entre as rodadas (so os rotulos sugeridos: nada de texto da internet nem motivos, que sao recalculados)
/** leva H: `cadeias` (os pais a juntar em bloco, como ids) e `repetidos` (os oferecidos para sair); `soRepetidos` = a musica ja foi organizada,
 *  so os repetidos esperam. Refazer os blocos pela internet exigiria consultar de novo: por isso guarda as listas */
export type ItemGuardado = { showId: string; nome: string; consulta?: Consulta; origem: Decisao["origem"]; rotulos: Rotulos; modificado: number | null; cadeias?: string[][]; repetidos?: RepetidoGuardado[]; soRepetidos?: boolean; arranjo?: string[] }
export type RepetidoGuardado = { tipo: "copia" | "referencia"; cabeca: string; ocorrencia: number; nome: string; depoisDe: string | null; noFim: boolean; slides: number; linhas: string[] }
const listaDeIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string")
const repetidoValido = (x: any): x is RepetidoGuardado => !!x && (x.tipo === "copia" || x.tipo === "referencia") && typeof x.cabeca === "string" && typeof x.ocorrencia === "number"

/** junta os novos (o mesmo show troca de lugar: vale o mais novo) e tira os resolvidos; guarda os ultimos `teto` */
export function juntarRevisar(guardados: ItemGuardado[], novos: ItemGuardado[], tirar: string[] = [], teto = TETO_REVISAR): ItemGuardado[] {
    const fora = new Set([...tirar, ...novos.map((n) => n.showId)])
    return [...guardados.filter((g) => !fora.has(g.showId)), ...novos].slice(-teto)
}

export function lerRevisar(texto: string | null | undefined): ItemGuardado[] {
    try {
        const v = JSON.parse(texto || "[]")
        return Array.isArray(v)
            ? v
                  .filter((g) => g && typeof g.showId === "string" && g.rotulos && typeof g.rotulos === "object")
                  .map((g) => {
                      const item: ItemGuardado = { showId: g.showId, nome: String(g.nome || ""), consulta: g.consulta, origem: g.origem ?? null, rotulos: g.rotulos, modificado: typeof g.modificado === "number" ? g.modificado : null }
                      const cadeias = Array.isArray(g.cadeias) ? g.cadeias.filter(listaDeIds) : []
                      const repetidos = Array.isArray(g.repetidos) ? g.repetidos.filter(repetidoValido).map((x: any) => ({ tipo: x.tipo, cabeca: x.cabeca, ocorrencia: x.ocorrencia, nome: String(x.nome || ""), depoisDe: typeof x.depoisDe === "string" ? x.depoisDe : null, noFim: !!x.noFim, slides: Number(x.slides) || 0, linhas: listaDeIds(x.linhas) ? x.linhas : [] })) : []
                      if (cadeias.length) item.cadeias = cadeias
                      if (repetidos.length) item.repetidos = repetidos
                      if (g.soRepetidos === true) item.soRepetidos = true
                      if (listaDeIds(g.arranjo)) item.arranjo = g.arranjo
                      return item
                  })
            : []
    } catch (e) {
        // ilegivel: lista vazia
        return []
    }
}

/** a musica mudou depois da sugestao (pela lista leve): o item volta marcado e o "Aplicar" fica desligado */
export const mudouDesde = (g: { modificado: number | null }, modificadoAgora: number | null | undefined): boolean => (modificadoAgora || 0) > (g.modificado || 0)

// ----- localStorage: o diario do Desfazer tem prioridade
/** tenta gravar; se nao couber, libera espaco (na ordem dada) e tenta de novo. false = nao gravou (quem chama NAO aplica a musica) */
export function gravarComPrioridade(gravar: () => void, liberar: (() => void)[] = []): boolean {
    for (let i = 0; i <= liberar.length; i++) {
        if (i > 0) {
            try {
                liberar[i - 1]()
            } catch (e) {
                // liberar falhou: tenta o proximo
            }
        }
        try {
            gravar()
            return true
        } catch (e) {
            // sem espaco: libera e tenta de novo
        }
    }
    return false
}

/** backup novo a cada rodada (e um para o que for aplicado a mao antes da 1a rodada) */
export const chaveDoBackup = (loteId: string, rodada: number) => `${loteId}:${rodada}`

// ----- o resumo da rodada
export type NumerosDaRodada = {
    rodada: number
    consultadas: number
    achadas: number
    aplicadas: number
    paraRevisar: number
    jaCertas: number
    naoAchou: number
    falhou: number
    desistiu?: number
    jaTinham: number
    faltam: number
    naoLidas?: number
    /** puladas agora (voltam na proxima rodada), por motivo */
    puladas?: { [motivo: string]: number }
    /** leva H (H3): ja tinham partes (um rotulo por linha) e foram reorganizadas em blocos */
    reorganizadas?: number
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function resumoDaRodada(n: NumerosDaRodada): string {
    const dasAchadas = [n.aplicadas ? plural(n.aplicadas, "aplicada", "aplicadas") : "", n.paraRevisar ? `${n.paraRevisar} para revisar` : "", n.jaCertas ? plural(n.jaCertas, "já certa", "já certas") : ""].filter(Boolean).join(", ")
    const partes = [plural(n.achadas, "achada", "achadas") + (dasAchadas ? ` (${dasAchadas})` : ""), n.naoAchou ? `${n.naoAchou} a internet não achou` : "", n.falhou ? `${n.falhou} sem resposta (tenta de novo na próxima)` : "", n.desistiu ? `${n.desistiu} sem resposta ${TENTATIVAS_MAX} vezes (arrume à mão)` : ""].filter(Boolean)
    const inicio = `Rodada ${n.rodada}: ${plural(n.consultadas, "consultada", "consultadas")} — ${partes.join(", ")}.`
    const tinham = (n.jaTinham ? ` ${n.jaTinham} já ${n.jaTinham === 1 ? "tinha" : "tinham"} partes.` : "") + (n.reorganizadas ? ` ${plural(n.reorganizadas, "música reorganizada", "músicas reorganizadas")} em blocos (já tinham partes).` : "")
    const motivos = Object.entries(n.puladas || {}).filter(([, q]) => q > 0)
    const totalPuladas = motivos.reduce((t, [, q]) => t + q, 0)
    const puladas = totalPuladas ? ` ${plural(totalPuladas, "pulada", "puladas")} agora (${motivos.map(([m, q]) => `${m}: ${q}`).join("; ")}); ${totalPuladas === 1 ? "volta" : "voltam"} na próxima vez que abrir a janela.` : ""
    const naoLidas = n.naoLidas ? ` (e ${plural(n.naoLidas, "ainda não lida", "ainda não lidas")})` : ""
    const faltam = n.faltam ? ` Faltam ${plural(n.faltam, "música", "músicas")} para consultar na internet${naoLidas}.` : n.naoLidas ? ` ${plural(n.naoLidas, "música ainda não lida", "músicas ainda não lidas")}.` : totalPuladas ? " Só faltam as puladas agora." : " Não falta nenhuma música."
    return inicio + tinham + puladas + faltam
}

// ---------------------------------------------------------------- aplicar e desfazer

export type EstadoDoSlide = { group: string | null | undefined; globalGroup: string | null | undefined; color: string | null | undefined }
export type Mudanca = { slideId: string; antes: EstadoDoSlide; depois: EstadoDoSlide }
export type EntradaDoDiario = Mudanca & { showId: string }

/** `grupos` = os grupos do app ({ chorus: { name, color, default } }): o nome que o FreeShow poria e a cor do grupo */
export function mudancasDe(m: MusicaParaPartes, rotulos: Rotulos, grupos: { [id: string]: { name?: string; color?: string | null; default?: boolean } | undefined } = {}, traduzir: (nome: string) => string = (n) => n): Mudanca[] {
    const r: Mudanca[] = []
    for (const p of m.pais) {
        const g = rotulos[p.id]
        if (!g || g === rotuloAtual(p)) continue
        const def = grupos[g]
        const nome = def?.name ? (def.default ? traduzir(def.name) : def.name) : NOMES_PT[g]
        r.push({ slideId: p.id, antes: { group: p.group, globalGroup: p.globalGroup, color: p.color }, depois: { group: nome, globalGroup: g, color: def?.color ?? null } })
    }
    return r
}

const igual = (a: EstadoDoSlide | undefined, b: EstadoDoSlide) => !!a && (a.group ?? null) === (b.group ?? null) && (a.globalGroup ?? null) === (b.globalGroup ?? null) && (a.color ?? null) === (b.color ?? null)

/** Desfazer: so volta onde o slide ainda esta como o lote deixou (o que o operador mudou depois fica). Devolve as entradas a restaurar. */
export function oQueDesfazer(diario: EntradaDoDiario[], atual: (showId: string, slideId: string) => EstadoDoSlide | undefined): EntradaDoDiario[] {
    return diario.filter((e) => igual(atual(e.showId, e.slideId), e.depois))
}

// ---------------------------------------------------------------- resumo e resultado da busca

export function resumoDoLote(acoes: Decisao["acao"][]): string {
    const n = (a: Decisao["acao"]) => acoes.filter((x) => x === a).length
    return `${n("aplicar")} organizadas, ${n("revisar")} para revisar, ${n("sem-mudanca")} sem mudança, ${n("pular")} puladas`
}

/** dos resultados da busca (Genius, Ultimate Guitar), o melhor pelo titulo; nenhum que bata = null */
export function melhorResultado<T extends { title?: string; artist?: string; source?: string }>(nome: string, artista: string, resultados: T[]): T | null {
    let melhor: T | null = null
    let nota = 0
    for (const r of resultados) {
        if (!tituloBate(nome, r.title)) continue
        let n = semelhanca(normalizarLinha(nome), normalizarLinha(r.title || ""))
        if (artista && r.artist && semelhanca(normalizarLinha(artista), normalizarLinha(r.artist)) >= 0.7) n += 0.5
        if (n > nota) {
            nota = n
            melhor = r
        }
    }
    return melhor
}

// ---------------------------------------------------------------- quem fica de fora (revisao M1/A2)

export type SituacaoDaMusica = {
    rascunho?: boolean
    travada?: boolean
    somenteLeitura?: boolean
    /** `show.reference.type` lido do show carregado (a lista leve `shows` nao tem): Biblia, agenda, licoes... */
    referencia?: string | null
    noAr?: boolean
    aberta?: boolean
    noRoteiro?: boolean
}

/** null = pode mexer. `todas` = lote de todas as musicas (a aberta e as do roteiro ficam de fora; na musica do ⋮ so o "no ar" impede) */
export function motivoParaPular(s: SituacaoDaMusica, todas: boolean): string | null {
    if (s.rascunho) return "rascunho do Sirvo"
    if (s.travada) return "bloqueada (Bloquear alterações)"
    if (s.somenteLeitura) return "categoria só de leitura neste perfil"
    if (s.referencia) return "não é música (Bíblia, agenda, aula…)"
    if (s.noAr) return "está no ar"
    if (todas && s.aberta) return "está aberta no centro"
    if (todas && s.noRoteiro) return "está no roteiro aberto"
    return null
}

/** Na HORA de gravar (cada fatia): o que ainda pode ser gravado e o que passou a ficar de fora (entrou no ar, foi aberta...) */
export function separarParaGravar(ids: string[], situacao: (id: string) => SituacaoDaMusica, todas: boolean): { gravar: string[]; fora: { id: string; motivo: string }[] } {
    const gravar: string[] = []
    const fora: { id: string; motivo: string }[] = []
    ids.forEach((id) => {
        const m = motivoParaPular(situacao(id), todas)
        if (m) fora.push({ id, motivo: m })
        else gravar.push(id)
    })
    return { gravar, fora }
}

// ---------------------------------------------------------------- o backup que EU pedi (revisao B2)

/** o nome do zip como o main monta (getTimePointString: data em UTC do toISOString + hora e minuto locais) */
export function nomeDoBackup(d: Date): string {
    const iso = d.toISOString()
    return `${iso.slice(0, iso.indexOf("T"))}_${String(d.getHours()).padStart(2, "0")}-${String(d.getMinutes()).padStart(2, "0")}_auto`
}

/** o aviso de backup pronto e o do backup que o lote pediu: automatico e com o minuto entre o pedido e agora */
export function backupEhOMeu(caminho: string | undefined, inicio: number, agora: number): boolean {
    if (!caminho) return false
    const arquivo = caminho.split(/[\\/]/).pop() || ""
    for (let t = inicio - 60000; t <= agora + 60000; t += 60000) if (arquivo === nomeDoBackup(new Date(t)) + ".zip") return true
    return false
}
