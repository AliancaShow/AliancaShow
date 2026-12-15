/**
 * Leva J (culto 13/dez): a busca da pasta Bíblia ("jo 3 16", "joão 3:16", "1 jo 4:8") sem autocompletar destrutivo.
 *
 * Antes, a json-bible trocava "Jo" por "Jó " DENTRO do campo e o Scripture.svelte travava a digitacao por 1,5 s: "João" nao se
 * escrevia letra a letra. Aqui so a CONTA (sem store, sem componente): o que se digitou vira uma lista de livros (para escolher) e,
 * quando da para saber o livro, a referencia que vai abrir ("Abre: João 3:16"). O campo nunca e reescrito por esta conta; so a
 * escolha explicita do operador (clique, ↑↓ + Enter, Tab) troca a parte do livro.
 *
 * Regras (desenho_leva-j-biblia.md + critica):
 * - nivel 0: escrito COM acento e igual ao nome/abreviatura com acento ("jó" → Jó);
 * - nivel 1: abreviatura exata ("jo" → João, "1jo" → 1 João). A abreviatura da Biblia so conta aqui se nao tem acento ("Jó" da NVI e da ARA
 *   nao vira "jo");
 * - nivel 2: nome inteiro exato sem acento ("jo" → Jó, "joao" → João), apelidos inclusive ("cantares", "filemom");
 * - nivel 3: nome ou abreviatura COMECA com o digitado; nivel 4: os numerados quando nao se digitou numero ("jo" → 1/2/3 João).
 * - Nunca "contem" (a biblioteca achava Jonas em "na").
 * - Abre sozinho: o primeiro se o nivel e ate 2, ou se a lista tem um livro so. Senao ninguem abre: o operador escolhe.
 * - Leva K (André 15/dez, "jo + Enter abre Jó em todo lugar"): REGRA_DO_EMPATE = "nomeSempre". Quando o digitado e ao mesmo tempo a sigla de
 *   um livro (nivel 1) e o nome inteiro de outro (nivel 2), o NOME vem primeiro: "jo" → Jó, depois João; "jo 3 16" → Jó 3:16. Desfaz a regra
 *   da leva J no painel (João primeiro). Os outros empates do mesmo tipo estao no teste ("empates sigla x nome").
 */
import { conferirLivro, LIVROS, normalizar } from "./aliancaSpotlightLogica"
import { REGRA_DO_EMPATE, type RegraDoEmpate } from "./aliancaBibliaEmpate"

export type LivroDaBiblia = { number: number | string; name: string; abbreviation?: string; chapters?: { number: number | string; verses?: { number: number | string; endNumber?: number | string }[] }[] }

export type ChavesDoLivro = {
    numero: number
    /** o nome como a Biblia escreve (o que a json-bible compara) */
    nome: string
    /** o nome que a coluna de livros mostra (pode ser o renomeado pela igreja) */
    mostrar: string
    numerado: boolean
    acentuadas: string[]
    abrevs: string[]
    nomes: string[]
    /** siglas curtas que mais de um livro usa ("fl": Filipenses para uns, Filemom para outros): listam, nunca abrem sozinhas */
    siglasFracas: string[]
    /** os capitulos que a Biblia traz (vazio = nao se sabe, Biblia de API): capitulo fora da lista e recusado (a json-bible abriria o 1 com o numero pedido) */
    capitulos: number[]
    /** os versiculos de cada capitulo ([inicio, fim]; fim > inicio nos versiculos juntos, endNumber). So quando a Biblia traz o texto */
    versiculos: { [capitulo: number]: [number, number][] }
}

/** `soPorSigla`: casou so pelo comeco de uma abreviatura, com menos de 3 letras ("fl" → flm): lista, mas nao abre sozinho */
export type Opcao = { numero: number; nome: string; mostrar: string; nivel: number; soPorSigla?: boolean }

export type Trecho = { capitulo: number; /** "" = capitulo inteiro; "16", "16-18", "16+18", "16-18+20"; ou "16-4:2" quando passa de capitulo */ versos: string; ate?: { capitulo: number; verso: number }; numeros: number[] }

export type Alvo = {
    livro: number
    nome: string
    mostrar: string
    /** vazio = so o livro */
    trechos: Trecho[]
    /** a string que vai para o bookSearch / parseMultiChapterReference ("João 3:16", "João 3:16;4:1") */
    canonico: string
    /** o que o operador le na faixa ("João 3:16", "Gênesis 1:1-12; 2:1-10") */
    rotulo: string
    /** mais de um trecho, ou um trecho que passa de capitulo: vai pelo parseMultiChapterReference */
    multiplo: boolean
}

export type Busca =
    | { tipo: "vazio" }
    | { tipo: "naoEReferencia"; motivo: string }
    | {
          tipo: "livro"
          /** o que se digitou como livro, para os textos ("ma", "1 jo") */
          parte: string
          /** o que vem depois do livro, como foi digitado ("3 16", "3:16; 4:1") */
          resto: string
          opcoes: Opcao[]
          escolhido: Opcao | null
          /** o escolhido veio por abreviatura e outro livro tambem casa exato ("jo": João, mas existe Jó) */
          concorrente: Opcao | null
          erro: string | null
          alvo: Alvo | null
      }

/** apelidos que contam como NOME (nivel 2/3), pelo numero da tabela: nomes que as Biblias e o povo usam */
const APELIDOS: { [n: number]: string[] } = {
    19: ["salmo"],
    22: ["cantico", "canticos", "canticodoscanticos", "cantares", "cantaresdesalomao"],
    25: ["lamentacoesdejeremias"],
    44: ["atosdosapostolos"],
    57: ["filemom", "filemon"]
}

/** siglas de 2 letras que a tabela nao tem e que o povo usa para mais de um livro (revisao M2: "Fl" e Filipenses na Biblia de Jerusalem) */
const SIGLAS_FRACAS: { [n: number]: string[] } = {
    50: ["fl"]
}

/** o maior trecho de uma vez (Salmo 119 tem 176) */
export const MAX_TRECHO = 200

const semEspaco = (s: string) => normalizar(s).replace(/ /g, "")
/** minusculo, sem espaco nem pontuacao, COM acento (NFC) */
const comAcento = (s: string) =>
    String(s ?? "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "")

/** a entrada da tabela em portugues para este livro: pelo NOME (qualquer contagem de livros), senao pelo numero numa Biblia de 66 que nao diz outro livro */
function daTabela(nome: string, numero: number, total: number) {
    const n = semEspaco(nome)
    const peloNome = LIVROS.find((l) => semEspaco(l.nome) === n || (APELIDOS[l.n] || []).includes(n))
    if (peloNome) return peloNome
    if (total === 66 && LIVROS[numero - 1] && conferirLivro(nome, numero).resultado !== "outro") return LIVROS[numero - 1]
    return null
}

/** uma vez por Biblia (nao a cada tecla): as chaves de cada livro */
export function montarChaves(livros: LivroDaBiblia[] | null | undefined, mostrados: (string | undefined | null)[] = []): ChavesDoLivro[] {
    if (!livros?.length) return []
    return livros.map((livro, i) => {
        const numero = Number(livro.number)
        const nome = String(livro.name ?? "")
        const mostrar = String(mostrados[i] || nome)
        const tabela = daTabela(nome, numero, livros.length)
        const abrevDaBiblia = String(livro.abbreviation ?? "")
        const acentuadas = [nome, mostrar, abrevDaBiblia, tabela?.nome || ""].map(comAcento).filter(Boolean)
        // a abreviatura da Biblia so vale sem acento: "Jó" nao pode virar a abreviatura "jo" (que e João)
        const abrevs = [...(tabela?.abrevs || []), comAcento(abrevDaBiblia) === semEspaco(abrevDaBiblia) ? semEspaco(abrevDaBiblia) : ""].filter(Boolean)
        const nomes = [nome, mostrar, tabela?.nome || "", ...(tabela ? APELIDOS[tabela.n] || [] : [])].map(semEspaco).filter(Boolean)
        const capitulos = (livro.chapters || []).map((c) => Number(c?.number)).filter((c) => Number.isFinite(c) && c > 0)
        const versiculos: { [capitulo: number]: [number, number][] } = {}
        for (const c of livro.chapters || []) {
            if (!Array.isArray(c?.verses) || !c.verses.length) continue
            versiculos[Number(c.number)] = c.verses.map((v) => [Number(v.number), Math.max(Number(v.number), Number(v.endNumber) || 0)] as [number, number])
        }
        return {
            numero,
            nome,
            mostrar,
            numerado: /^[123]/.test(semEspaco(nome)),
            acentuadas: [...new Set(acentuadas)],
            abrevs: [...new Set(abrevs)],
            nomes: [...new Set(nomes)],
            siglasFracas: tabela ? SIGLAS_FRACAS[tabela.n] || [] : [],
            capitulos,
            versiculos
        }
    })
}

/** tira os sinais soltos de tecla morta ("Jo~" no meio de "João" no teclado ABNT2) */
function semTeclaMorta(texto: string) {
    return String(texto ?? "")
        .normalize("NFC")
        .replace(/[~´`^¨]/g, "")
}

/** separa o livro do resto. `null` quando nao comeca com livro ("3:16", "amor") */
export function separarBusca(texto: string): { prefixo: number | null; palavra: string; resto: string; parte: string } | null {
    const t = semTeclaMorta(texto).replace(/\s+/g, " ").trim()
    if (!t) return null
    const m = /^(?:([123])\s*[ºª°.]?\s*|(i{1,3})(?:\s+|\.\s*))?(\p{L}+(?:\s+\p{L}+)*)?\s*(.*)$/iu.exec(t)
    if (!m) return null
    const prefixo = m[1] ? Number(m[1]) : m[2] ? m[2].length : null
    const palavra = m[3] || ""
    const resto = m[4] || ""
    // so numero ("3:16", "123"): nao comeca com livro. O "1" sozinho (ou "1 ") lista os livros que comecam com 1
    if (!palavra && (!prefixo || resto)) return null
    return { prefixo, palavra, resto, parte: t.slice(0, t.length - resto.length).trim() }
}

/** a lista de livros para o que se digitou como livro, na ordem da faixa */
export function sugerirLivros(chaves: ChavesDoLivro[], prefixo: number | null, palavra: string): Opcao[] {
    const p = prefixo ? String(prefixo) : ""
    const chave = p + semEspaco(palavra)
    const digitado = p + comAcento(palavra)
    if (!chave) return []
    const temAcento = digitado !== chave
    // abaixo de 3 letras o comeco de uma ABREVIATURA so lista ("fl" e o comeco de "flm", Filemom, mas muita gente escreve Fl para Filipenses)
    const curta = !prefixo && semEspaco(palavra).length < 3
    const opcoes: Opcao[] = []
    for (const c of chaves) {
        let nivel: number | null = null
        let soPorSigla = false
        if (temAcento && c.acentuadas.includes(digitado)) nivel = 0
        else if (c.abrevs.includes(chave)) nivel = 1
        else if (c.nomes.includes(chave)) nivel = 2
        else if (c.nomes.some((k) => k.startsWith(chave))) nivel = c.numerado && !prefixo ? 4 : 3
        else if (c.abrevs.some((k) => k.startsWith(chave))) {
            nivel = c.numerado && !prefixo ? 4 : 3
            soPorSigla = curta
        } else if (curta && c.siglasFracas.includes(chave)) {
            nivel = 3
            soPorSigla = true
        } else if (!prefixo && c.numerado && c.nomes.some((k) => /^[123]/.test(k) && k.slice(1).startsWith(chave))) nivel = 4
        if (nivel !== null) opcoes.push({ numero: c.numero, nome: c.nome, mostrar: c.mostrar, nivel, ...(soPorSigla ? { soPorSigla } : {}) })
    }
    return opcoes.sort((a, b) => a.nivel - b.nivel || a.numero - b.numero)
}

// a regra do empate (REGRA_DO_EMPATE, "nomeSempre") mora em aliancaBibliaEmpate, lida tambem pelo Ctrl+K
export { REGRA_DO_EMPATE, type RegraDoEmpate }
export type Onde = "painel" | "fora"

/** o nome inteiro exato (nivel 2) passa na frente da sigla exata (nivel 1) quando a regra manda; so reordena, nao tira ninguem */
export function desempatar(opcoes: Opcao[], onde: Onde = "painel", regra: RegraDoEmpate = REGRA_DO_EMPATE): Opcao[] {
    const nomePrimeiro = regra === "nomeSempre" || (regra === "nomeFora" && onde === "fora")
    if (!nomePrimeiro) return opcoes
    const peso = (n: number) => (n === 1 ? 2 : n === 2 ? 1 : n)
    return [...opcoes].sort((a, b) => peso(a.nivel) - peso(b.nivel) || a.numero - b.numero)
}

/** o livro que abre sem escolher: nivel ate 2, ou o unico da lista (menos o que so casou pelo comeco de uma sigla curta) */
export function livroEscolhido(opcoes: Opcao[]): Opcao | null {
    if (!opcoes.length) return null
    return opcoes[0].nivel <= 2 || (opcoes.length === 1 && !opcoes[0].soPorSigla) ? opcoes[0] : null
}

const ESCREVA_ASSIM = "Escreva assim: João 3:16, João 3:16-18 ou João 3."

/**
 * Um trecho so de numeros. Separador de capitulo e versiculo: ":", ".", "," ou espaco ("3 16", "3,16", "3.16" = 3:16).
 * Depois do 1o versiculo: "-" ou espaco = ate ("3 16 18", "3:16 18" = 3:16-18); "+" ou "," = mais um ("3:16,18" = 16 e 18).
 * "3:16-4:2" passa de capitulo. Separador no fim (digitando) nao conta. O resto ("3 16 18 20") nao e adivinhado: volta o motivo.
 */
export function lerTrecho(texto: string): Trecho | { erro: string } | null {
    const s = String(texto ?? "")
        .replace(/–/g, "-")
        .trim()
        .replace(/[\s:.,+-]+$/, "")
    if (!s) return null
    const naoEntendi = { erro: `Não entendi "${String(texto).trim()}". ${ESCREVA_ASSIM}` }
    const cruz = /^(\d{1,3})\s*[:.,]\s*(\d{1,3})\s*-\s*(\d{1,3})\s*[:.,]\s*(\d{1,3})$/.exec(s)
    if (cruz) {
        const [c, v, c2, v2] = cruz.slice(1).map(Number)
        if (!c || !v || !c2 || !v2) return { erro: "Capítulo e versículo começam no 1." }
        if (c2 < c) return { erro: `O trecho ${s} está ao contrário.` }
        if (c2 === c) return v2 < v ? { erro: `O trecho ${s} está ao contrário.` } : faixa(c, [[v, v2]])
        return { capitulo: c, versos: `${v}-${c2}:${v2}`, ate: { capitulo: c2, verso: v2 }, numeros: [] }
    }
    const so = /^(\d{1,3})$/.exec(s)
    if (so) {
        const c = Number(so[1])
        return c ? { capitulo: c, versos: "", numeros: [] } : { erro: "Não existe capítulo 0." }
    }
    const m = /^(\d{1,3})(?:\s*[:.,]\s*|\s+)(\d{1,3})(?:(?:\s*-\s*|\s+)(\d{1,3}))?((?:\s*[+,]\s*\d{1,3}(?:\s*-\s*\d{1,3})?)*)$/.exec(s)
    if (!m) return naoEntendi
    const c = Number(m[1])
    if (!c) return { erro: "Não existe capítulo 0." }
    const partes: [number, number][] = [[Number(m[2]), m[3] ? Number(m[3]) : Number(m[2])]]
    for (const x of (m[4] || "").matchAll(/[+,]\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?/g)) partes.push([Number(x[1]), x[2] ? Number(x[2]) : Number(x[1])])
    return faixa(c, partes)

    function faixa(capitulo: number, pedacos: [number, number][]): Trecho | { erro: string } {
        if (pedacos.some(([a]) => !a)) return { erro: "Não existe versículo 0." }
        const ruim = pedacos.find(([a, b]) => b < a)
        if (ruim) return { erro: `O trecho ${ruim[0]}-${ruim[1]} está ao contrário.` }
        const numeros: number[] = []
        for (const [a, b] of pedacos) for (let v = a; v <= b; v++) if (!numeros.includes(v)) numeros.push(v)
        if (numeros.length > MAX_TRECHO) return { erro: `São ${numeros.length} versículos: o máximo de uma vez é ${MAX_TRECHO}.` }
        const versos = pedacos.map(([a, b]) => (b > a ? `${a}-${b}` : `${a}`)).join("+")
        return { capitulo, versos, numeros: numeros.sort((x, y) => x - y) }
    }
}

const textoDoTrecho = (t: Trecho) => (t.versos ? `${t.capitulo}:${t.versos}` : `${t.capitulo}`)

/** o que se digitou na busca da pasta Bíblia, contra os livros da Biblia aberta */
export function interpretarBusca(texto: string, chaves: ChavesDoLivro[], onde: Onde = "painel", regra: RegraDoEmpate = REGRA_DO_EMPATE): Busca {
    if (!String(texto ?? "").trim()) return { tipo: "vazio" }
    const sep = separarBusca(texto)
    if (!sep) return { tipo: "naoEReferencia", motivo: "Comece pelo livro: jo 3 16, Sl 23, 1 Co 13." }
    const parte = sep.parte
    const opcoes = desempatar(sugerirLivros(chaves, sep.prefixo, sep.palavra), onde, regra)
    const escolhido = livroEscolhido(opcoes)
    // sigla x nome: o outro que tambem casa exato (nivel 1 ou 2) e o concorrente, qualquer que seja a ordem da regra
    const exato = (o: Opcao) => o.nivel === 1 || o.nivel === 2
    const concorrente = escolhido && exato(escolhido) ? opcoes.find((o) => o.numero !== escolhido.numero && exato(o)) || null : null
    const base = { tipo: "livro" as const, parte, resto: sep.resto, opcoes, escolhido, concorrente }
    if (!escolhido) return { ...base, erro: null, alvo: null }

    // o resto: trechos separados por ";" (o 2o pode repetir o livro: "jo 3:16; jo 4:1")
    const trechos: Trecho[] = []
    const pedacos = sep.resto.split(";")
    for (let i = 0; i < pedacos.length; i++) {
        let pedaco = pedacos[i].trim()
        if (i > 0 && !pedaco) continue
        if (i > 0 && /^\p{L}|^[123]\s*\p{L}/u.test(pedaco)) {
            const outro = separarBusca(pedaco)
            const dele = outro ? livroEscolhido(desempatar(sugerirLivros(chaves, outro.prefixo, outro.palavra), onde, regra)) : null
            if (!outro || !dele || dele.numero !== escolhido.numero) return { ...base, erro: `Um livro por vez: "${pedaco}" não é ${escolhido.mostrar}. Abra esse trecho depois.`, alvo: null }
            pedaco = outro.resto
        }
        const lido = lerTrecho(pedaco)
        if (lido && "erro" in lido) return { ...base, erro: lido.erro, alvo: null }
        if (!lido) {
            if (i === 0) continue
            return { ...base, erro: `Falta o capítulo depois do ";". ${ESCREVA_ASSIM}`, alvo: null }
        }
        if (i > 0 && !trechos.length) return { ...base, erro: `Falta o capítulo antes do ";". ${ESCREVA_ASSIM}`, alvo: null }
        trechos.push(lido)
    }
    // revisao G1: a json-bible abre o capitulo 1 (com o numero pedido) quando o capitulo nao existe; M3: versiculo que nao existe virava o capitulo inteiro
    const falta = oQueNaoExiste(
        chaves.find((c) => c.numero === escolhido.numero),
        escolhido.mostrar,
        trechos
    )
    if (falta) return { ...base, erro: falta, alvo: null }
    const multiplo = trechos.length > 1 || trechos.some((t) => !!t.ate)
    const textos = trechos.map(textoDoTrecho)
    const alvo: Alvo = {
        livro: escolhido.numero,
        nome: escolhido.nome,
        mostrar: escolhido.mostrar,
        trechos,
        canonico: [escolhido.nome, textos.join(";")].filter(Boolean).join(" "),
        rotulo: [escolhido.mostrar, textos.join("; ")].filter(Boolean).join(" "),
        multiplo
    }
    return { ...base, erro: null, alvo }
}

/** o capitulo ou versiculo pedido que a Biblia nao tem (com o que ela tem). `null` = tudo existe, ou a Biblia nao diz (API) */
export function oQueNaoExiste(livro: ChavesDoLivro | undefined, nome: string, trechos: Trecho[]): string | null {
    if (!livro) return null
    const temCapitulo = (c: number) => !livro.capitulos.length || livro.capitulos.includes(c)
    const qtos = livro.capitulos.length
    const semCapitulo = (c: number) => `${nome} tem ${qtos} capítulo${qtos === 1 ? "" : "s"}: não existe ${nome} ${c}. Nada foi enviado.`
    for (const t of trechos) {
        for (const c of [t.capitulo, ...(t.ate ? [t.ate.capitulo] : [])]) if (!temCapitulo(c)) return semCapitulo(c)
        const pedidos: [number, number[]][] = t.ate
            ? [
                  [t.capitulo, [Number(t.versos.split("-")[0])]],
                  [t.ate.capitulo, [t.ate.verso]]
              ]
            : [[t.capitulo, t.numeros]]
        for (const [c, numeros] of pedidos) {
            const lista = livro.versiculos[c]
            if (!lista) continue
            const v = numeros.find((n) => !lista.some(([a, b]) => n >= a && n <= b))
            if (v !== undefined) return `${nome} ${c} tem ${lista[lista.length - 1][1]} versículos: não existe o ${v}. Nada foi enviado.`
        }
    }
    return null
}

/** o texto do campo depois de escolher um livro na faixa: troca SO a parte do livro ("ma 5" + Mateus = "Mateus 5") */
export function textoAoEscolher(busca: Busca, opcao: Opcao): string {
    const resto = busca.tipo === "livro" ? busca.resto.trim() : ""
    // o nome da Biblia (o renomeado pela igreja pode ter pontuacao, "S. João", que a busca nao le de volta)
    return resto ? `${opcao.nome} ${resto}` : `${opcao.nome} `
}

export type Aberta = { book: number | string | null; chapters: (number | string)[]; verses: (number | string)[][] }

/** os numeros que um id de versiculo da gaveta cobre: 16, "16", "16_2" (parte de versiculo dividido), "16-17" e "16_1-17" (versiculos juntos) */
export function numerosDoId(id: number | string): number[] {
    const m = /^(\d+)(?:_\d+)?(?:-(\d+))?$/.exec(String(id).trim())
    if (!m) return []
    const a = Number(m[1])
    const b = m[2] ? Math.max(a, Number(m[2])) : a
    return Array.from({ length: b - a + 1 }, (_, i) => a + i)
}

/**
 * O Enter / Ctrl+Enter da busca (nos dois sentidos do enterSwapped) so manda para o roteiro ou para o ar o que o campo diz, ja aberto.
 * Antes, com o texto ambiguo ("ma 5") ou ainda abrindo, ia a selecao ANTERIOR da gaveta. Campo vazio: vale a selecao feita no clique.
 * `abrindo`: a gaveta ainda carrega o que o campo pediu ("aperte Enter de novo" e verdade). Sem isso e sem conferir, a selecao e OUTRA
 * (o operador clicou noutro versiculo depois de digitar): o Enter reabre o que o campo diz e diz isso.
 */
export function podeUsarOEnter(busca: Busca, aberta: Aberta, estado: { abrindo?: boolean; bibliaCarregando?: boolean } = {}): { pode: true } | { pode: false; motivo: string; reabrir: boolean } {
    if (busca.tipo === "vazio") return { pode: true }
    if (estado.bibliaCarregando) return { pode: false, motivo: "Carregando a Bíblia… Aperte Enter de novo em instantes. Nada foi enviado.", reabrir: false }
    if (busca.tipo === "naoEReferencia") return { pode: false, motivo: busca.motivo, reabrir: false }
    if (!busca.opcoes.length) return { pode: false, motivo: `Nenhum livro começa com "${busca.parte}". Nada foi enviado.`, reabrir: false }
    if (!busca.escolhido) return { pode: false, motivo: `Mais de um livro começa com "${busca.parte}". Escolha um abaixo (↓ e Enter) ou clique. Nada foi enviado.`, reabrir: false }
    if (busca.erro || !busca.alvo) return { pode: false, motivo: busca.erro || ESCREVA_ASSIM, reabrir: false }
    const alvo = busca.alvo
    if (!alvo.trechos.length) return { pode: false, motivo: `Falta o capítulo: escreva ${alvo.mostrar} 3 ou ${alvo.mostrar} 3:16. Nada foi enviado.`, reabrir: false }
    const naoConfere = estado.abrindo ? { pode: false as const, motivo: `Ainda abrindo ${alvo.rotulo}. Aperte Enter de novo.`, reabrir: false } : { pode: false as const, motivo: `A seleção da gaveta não é ${alvo.rotulo}: abri ${alvo.rotulo} de novo. Confira e aperte Enter.`, reabrir: true }
    if (String(aberta.book ?? "") !== String(alvo.livro)) return naoConfere
    const capitulos = alvo.multiplo ? capitulosDoAlvo(alvo) : [alvo.trechos[0].capitulo]
    if (aberta.chapters.map(Number).join(",") !== capitulos.join(",")) return naoConfere
    if (!alvo.multiplo && alvo.trechos[0].numeros.length) {
        // cada versiculo pedido esta aberto, e cada id aberto cobre algum pedido (o versiculo junto "16-17" cobre o 16 e o 17)
        const ids = (aberta.verses[0] || []).map(numerosDoId)
        const pedidos = alvo.trechos[0].numeros
        const cobertos = new Set(ids.flat())
        if (pedidos.some((v) => !cobertos.has(v)) || ids.some((nums) => !nums.some((n) => pedidos.includes(n)))) return naoConfere
    }
    return { pode: true }
}

function capitulosDoAlvo(alvo: Alvo): number[] {
    const lista: number[] = []
    for (const t of alvo.trechos) {
        const fim = t.ate ? t.ate.capitulo : t.capitulo
        for (let c = t.capitulo; c <= fim; c++) lista.push(c)
    }
    return lista
}

/** uma referencia da busca rapida (quicksearchData): o livro, o capitulo (null = so o livro) e os versiculos; `rotulo` como a faixa mostra */
export type ReferenciaRapida = { livro: number; rotulo: string; capitulo: number | null; versiculos: number[] }

/**
 * A busca rapida mostra uma LISTA de resultados (nao tem faixa): o livro resolvido primeiro ("jo 3 16" → João 3:16) e, se outro livro tambem casa
 * exato, ele logo depois (Jó 3:16); ambiguo ("ma 5"): um resultado por livro, cada um com o resto relido para ESSE livro (capitulo que ele nao tem
 * fica de fora). Erro (capitulo/versiculo que nao existe, texto fora da regra) ou referencia multipla: nenhum resultado (a busca por texto segue).
 */
export function referenciasDaBusca(busca: Busca, chaves: ChavesDoLivro[], maximo = 8): ReferenciaRapida[] {
    if (busca.tipo !== "livro" || !busca.opcoes.length) return []
    const paraOpcao = (o: Opcao): ReferenciaRapida[] => {
        const relida = interpretarBusca(textoAoEscolher(busca, o), chaves)
        if (relida.tipo !== "livro" || relida.escolhido?.numero !== o.numero) return []
        return deAlvo(relida)
    }
    if (busca.escolhido) {
        const lista = deAlvo(busca)
        if (lista.length && busca.concorrente) lista.push(...paraOpcao(busca.concorrente))
        return lista
    }
    return busca.opcoes.slice(0, maximo).flatMap(paraOpcao)
}

function deAlvo(busca: Busca): ReferenciaRapida[] {
    if (busca.tipo !== "livro" || busca.erro || !busca.alvo || busca.alvo.multiplo) return []
    const t = busca.alvo.trechos[0]
    return [{ livro: busca.alvo.livro, rotulo: busca.alvo.rotulo, capitulo: t ? t.capitulo : null, versiculos: t ? t.numeros : [] }]
}

// ---------------------------------------------------------------- leva K: a lista logo abaixo da busca (MENUS-BIBLIA-desenho, rodada 2)

/** uma linha da lista: `enviar` = a referencia resolvida (o Enter segue para a guarda e o roteiro; Ctrl+Enter, ar); `escolher` = so troca o texto do campo */
export type LinhaDaLista = { rotulo: string; opcao: Opcao; acao: "escolher" | "enviar"; /** o campo depois de escolher (so em `escolher`) */ texto: string }

/**
 * As linhas da lista (so opcoes, sem linha de estado). Nenhuma linha: vazio, "nao e referencia", nenhum livro (erro de digitacao),
 * capitulo/versiculo que nao existe, texto fora da regra. A 1a linha e sempre a destacada (o Enter pega ela).
 * - resolvido com capitulo: a referencia (`enviar`) e, se outro livro tambem casa exato, ele relido (`escolher`): "jo 3 16" → Jó 3:16, João 3:16;
 * - ambiguo com resto ("ma 5"): um livro por linha, com o resto relido para cada um (quem nao tem o capitulo sai), todos `escolher`;
 * - so letras ("jo", "ma", "gn"): um livro por linha (`escolher`); os numerados so com a letra ("jo" nao lista 1 João) quando ha outros;
 *   a linha cujo texto ja e o do campo ("Gênesis ") nao aparece.
 */
export function linhasDaLista(busca: Busca, chaves: ChavesDoLivro[], textoDoCampo: string, maximo = 8): LinhaDaLista[] {
    if (busca.tipo !== "livro" || !busca.opcoes.length || busca.erro) return []
    const escolha = (o: Opcao, rotulo: string): LinhaDaLista => ({ rotulo, opcao: o, acao: "escolher", texto: textoAoEscolher(busca, o) })
    const relida = (o: Opcao): LinhaDaLista[] => {
        const r = interpretarBusca(textoAoEscolher(busca, o), chaves)
        if (r.tipo !== "livro" || r.escolhido?.numero !== o.numero || r.erro || !r.alvo?.trechos.length) return []
        return [escolha(o, r.alvo.rotulo)]
    }
    const temResto = !!busca.resto.trim()
    if (busca.escolhido && busca.alvo?.trechos.length) {
        const linhas: LinhaDaLista[] = [{ rotulo: busca.alvo.rotulo, opcao: busca.escolhido, acao: "enviar", texto: textoDoCampo }]
        if (busca.concorrente) linhas.push(...relida(busca.concorrente))
        return linhas
    }
    if (temResto) {
        // ambiguo ("ma 5"); o livro escolhido sem trecho com resto nao acontece (o resto vira trecho ou erro)
        return busca.opcoes.slice(0, maximo).flatMap(relida)
    }
    const semNumerados = busca.opcoes.some((o) => o.nivel < 4) ? busca.opcoes.filter((o) => o.nivel < 4) : busca.opcoes
    const campo = String(textoDoCampo ?? "").normalize("NFC")
    return semNumerados
        .slice(0, maximo)
        .map((o) => escolha(o, o.mostrar))
        .filter((l) => l.texto.normalize("NFC") !== campo)
}

// ---------------------------------------------------------------- leva K (A1): a referencia que vem de FORA (API, Companion, celular, importacao)

/**
 * PERGUNTA RESPONDIDA (André 15/dez): de fora, capitulo sem versiculo ("jo 3", "rm 8") e recusado: o `start_scripture` vai com play:true e poria
 * o capitulo inteiro no ar. `false` volta a abrir o capitulo inteiro.
 */
export const RECUSAR_CAPITULO_SEM_VERSICULO_DE_FORA = true

export type MotivoDaRecusa = "nenhumLivro" | "naoEReferencia" | "ambiguo" | "faltaCapitulo" | "faltaVersiculo" | "naoExiste" | "variosTrechos"
/** `opcoes` (tambem no ok): a lista que o painel mostraria ("jo 3 16" → Jó 3:16 e João 3:16; "jo 3" → Jó 3 e João 3, so capitulos), para o celular listar */
export type Resolvida = { ok: true; livro: number; nome: string; capitulo: number; /** vazio = o capitulo inteiro (so com RECUSAR_CAPITULO_SEM_VERSICULO_DE_FORA = false ou recusarCapitulo false) */ versiculos: number[]; rotulo: string; opcoes: ReferenciaRapida[] } | { ok: false; motivo: MotivoDaRecusa; texto: string; opcoes: ReferenciaRapida[] }

/**
 * A mesma conta do painel para quem pede de fora: nada de "capitulo 1" inventado, nada de livro adivinhado. Ambiguo ou incompleto recusa
 * (com as opcoes, para o celular listar). Os nomes renomeados pela igreja nao valem aqui (igual a busca rapida).
 */
export function resolverReferencia(texto: string, livros: LivroDaBiblia[] | null | undefined, regra: RegraDoEmpate = REGRA_DO_EMPATE, recusarCapitulo = RECUSAR_CAPITULO_SEM_VERSICULO_DE_FORA): Resolvida {
    const chaves = montarChaves(livros)
    const busca = interpretarBusca(texto, chaves, "fora", regra)
    const recusa = (motivo: MotivoDaRecusa, t: string, opcoes: ReferenciaRapida[] = []): Resolvida => ({ ok: false, motivo, texto: t, opcoes })
    if (busca.tipo === "vazio") return recusa("naoEReferencia", "o pedido veio sem texto")
    if (busca.tipo === "naoEReferencia") return recusa("naoEReferencia", `"${String(texto).trim()}" não é uma referência (${busca.motivo})`)
    if (!busca.opcoes.length) return recusa("nenhumLivro", `não há livro chamado "${busca.parte}"`)
    const nomes = (lista: { mostrar: string }[]) => lista.map((o) => o.mostrar).join(" e ")
    if (!busca.escolhido) {
        const opcoes = referenciasDaBusca(busca, chaves)
        return recusa("ambiguo", `"${busca.parte}" serve para ${nomes(busca.opcoes.slice(0, 4))}: escreva o nome do livro`, opcoes)
    }
    if (busca.concorrente && regra === "listarFora") {
        return recusa("ambiguo", `"${busca.parte}" serve para ${nomes([busca.escolhido, busca.concorrente])}: escreva o nome do livro`, referenciasDaBusca(busca, chaves))
    }
    if (busca.erro) return recusa(/não existe|tem \d+ (capítulo|versículo)/i.test(busca.erro) ? "naoExiste" : "naoEReferencia", busca.erro.replace(/\s*Nada foi enviado\.$/, ""))
    const alvo = busca.alvo
    if (!alvo || !alvo.trechos.length) return recusa("faltaCapitulo", `falta o capítulo: escreva ${busca.escolhido.mostrar} 3:16`)
    if (alvo.multiplo) return recusa("variosTrechos", `${alvo.rotulo} tem mais de um trecho: de fora vai um capítulo por vez`)
    const t = alvo.trechos[0]
    if (!t.numeros.length && recusarCapitulo) {
        // as opcoes sao os CAPITULOS (versiculos vazios): no celular a linha so abre o capitulo, nunca projeta um versiculo inventado
        return recusa("faltaVersiculo", `falta o versículo: ${alvo.rotulo} poria o capítulo inteiro no ar; escreva ${alvo.rotulo}:1`, referenciasDaBusca(busca, chaves))
    }
    return { ok: true, livro: alvo.livro, nome: alvo.nome, capitulo: t.capitulo, versiculos: t.numeros, rotulo: alvo.rotulo, opcoes: referenciasDaBusca(busca, chaves) }
}
