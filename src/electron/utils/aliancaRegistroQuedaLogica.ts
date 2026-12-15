// Leva K (registro de queda): a conta pura do registro. Sem electron, sem fs: so dados (os testes rodam no node puro).
//   - Anel: as ultimas N migalhas (o que estava acontecendo), so na memoria; vao ao disco na batida.
//   - analisarSessaoAnterior: o sessao.json que ficou da execucao anterior diz "rodando" (ou "fechando", ou saiu com codigo != 0)? = saida anormal.
//   - precisaGirar: o arquivo passa do teto (1 MB) com a linha nova? gira antes de acrescentar.
//   - textoDoErro / linhaJson / blindado: NUNCA lancam (o handler de uncaughtException que lanca encerra o processo com codigo 7, calado).
//   - Contador: erros filtrados e excecoes repetidas viram contagem; so a primeira de cada tipo vai para o arquivo.
//   - dumpsParaApagar: os minidumps alem dos N mais novos.

export const FORMATO_SESSAO = 1
export const BATIDA_MS = 15_000
export const MIGALHAS_MAX = 30
export const TETO_ARQUIVO = 1024 * 1024
export const DUMPS_GUARDADOS = 10
export const DETALHE_MAX = 160

export type Migalha = { em: number; t: string; d?: string }
export type EstadoSessao = "rodando" | "fechando" | "fechou"
export type Sessao = {
    formato: number
    pid: number
    versao: string
    inicio: number
    estado: EstadoSessao
    ultimaBatida: number
    batidas: number
    /** o primeiro passo que pediu o fechar (x, sistema, sinal, tela...); "" enquanto roda */
    origem: string
    /** os passos do fechar na ordem (x -> closeMain -> exitApp -> before-quit -> quit) */
    caminho: string[]
    codigo: number | null
    telaPrincipal: string
    memoria?: { rssMB: number; heapMB: number }
    contadores: Record<string, number>
    migalhas: Migalha[]
}

/** buffer circular de tamanho fixo: empurrar e O(1), nunca cresce */
export class Anel<T> {
    private itens: (T | undefined)[]
    private proximo = 0
    private cheio = false
    constructor(readonly capacidade: number) {
        this.itens = new Array(Math.max(1, capacidade | 0))
    }
    empurrar(x: T) {
        this.itens[this.proximo] = x
        this.proximo = (this.proximo + 1) % this.itens.length
        if (this.proximo === 0) this.cheio = true
    }
    /** do mais antigo para o mais novo */
    lista(): T[] {
        const fim = this.itens.slice(0, this.proximo) as T[]
        return this.cheio ? [...(this.itens.slice(this.proximo) as T[]), ...fim] : fim
    }
    limpar() {
        this.itens.fill(undefined)
        this.proximo = 0
        this.cheio = false
    }
    get tamanho() {
        return this.cheio ? this.itens.length : this.proximo
    }
}

/** corta e tira quebras de linha (uma migalha e uma linha curta) */
export function curto(x: unknown, max = DETALHE_MAX): string {
    let s: string
    try {
        s = typeof x === "string" ? x : x === undefined || x === null ? "" : String(x)
    } catch {
        s = "?"
    }
    s = s.replace(/[\r\n\t]+/g, " ")
    return s.length > max ? s.slice(0, max - 1) + "…" : s
}

/** a mensagem de qualquer coisa lancada (Error, texto, null, objeto com getter que lanca). Nunca lanca */
export function textoDoErro(err: unknown): { mensagem: string; pilha: string; tipo: string } {
    let mensagem = ""
    let pilha = ""
    let tipo: string = typeof err
    try {
        if (err === null) tipo = "null"
        else if (err instanceof Error) tipo = err.name || "Error"
    } catch {
        tipo = "?"
    }
    try {
        const m = (err as any)?.message
        mensagem = typeof m === "string" ? m : err === null || err === undefined ? String(err) : typeof err === "object" ? "" : String(err)
    } catch {
        mensagem = "(mensagem ilegivel)"
    }
    if (!mensagem) {
        try {
            mensagem = JSON.stringify(err) || String(err)
        } catch {
            mensagem = "(erro sem mensagem)"
        }
    }
    try {
        const p = (err as any)?.stack
        pilha = typeof p === "string" ? p : ""
    } catch {
        pilha = ""
    }
    return { mensagem: curto(mensagem, 600), pilha: pilha.slice(0, 2000), tipo }
}

/** JSON de uma linha, sem lancar (ciclo, BigInt, getter que lanca). `em` (ISO) vai na frente */
export function linhaJson(evento: string, dados: Record<string, unknown> = {}, agora = Date.now()): string {
    const base = { em: new Date(agora).toISOString(), evento }
    try {
        const vistos = new WeakSet<object>()
        return (
            JSON.stringify({ ...base, ...dados }, (_k, v) => {
                if (typeof v === "bigint") return v.toString()
                if (v && typeof v === "object") {
                    if (vistos.has(v)) return "[ciclo]"
                    vistos.add(v)
                }
                return v
            }) + "\n"
        )
    } catch (e) {
        try {
            return JSON.stringify({ ...base, falhaAoSerializar: curto((e as any)?.message ?? e) }) + "\n"
        } catch {
            return `{"evento":"${evento.replace(/[^\w-]/g, "")}"}\n`
        }
    }
}

/** embrulha um handler: o que ele lancar some (com um aviso opcional, tambem blindado). Para uncaughtException e afins */
export function blindado<A extends unknown[]>(fn: (...a: A) => void, aoFalhar?: (e: unknown) => void): (...a: A) => void {
    return (...a: A) => {
        try {
            fn(...a)
        } catch (e) {
            try {
                aoFalhar?.(e)
            } catch {
                // nada: o handler nunca pode lancar
            }
        }
    }
}

/** girar antes de acrescentar `novo` bytes num arquivo de `tamanho` bytes? (arquivo vazio nunca gira: uma linha enorme entra sozinha) */
export function precisaGirar(tamanho: number, novo: number, teto = TETO_ARQUIVO): boolean {
    return tamanho > 0 && tamanho + novo > teto
}

/** conta por chave; `primeira` = e a primeira vez desta chave (so ela vai inteira ao arquivo) */
export class Contador {
    private mapa = new Map<string, number>()
    constructor(private readonly chavesMax = 200) {}
    contar(chave: string): { vezes: number; primeira: boolean } {
        const k = curto(chave, 120)
        const n = (this.mapa.get(k) || 0) + 1
        if (n === 1 && this.mapa.size >= this.chavesMax) {
            const outros = (this.mapa.get("(outros)") || 0) + 1
            this.mapa.set("(outros)", outros)
            return { vezes: outros, primeira: false }
        }
        this.mapa.set(k, n)
        return { vezes: n, primeira: n === 1 }
    }
    paraObjeto(): Record<string, number> {
        return Object.fromEntries(this.mapa)
    }
}

/** a sessao nova, gravada na partida */
export function novaSessao(pid: number, versao: string, agora: number): Sessao {
    return { formato: FORMATO_SESSAO, pid, versao, inicio: agora, estado: "rodando", ultimaBatida: agora, batidas: 0, origem: "", caminho: [], codigo: null, telaPrincipal: "ok", contadores: {}, migalhas: [] }
}

export type Analise =
    | { anormal: false; motivo: "primeira" | "normal" }
    | {
          anormal: true
          tipo: "rodando" | "fechando" | "codigo" | "ilegivel" | "sistema"
          /** o texto curto para o operador (sem detalhes tecnicos); null = registro neutro, sem aviso (o Windows desligando) */
          aviso: string | null
          /** o registro que vai para o quedas.log */
          registro: Record<string, unknown>
      }

const hhmm = (ms: number) => {
    const d = new Date(ms)
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
}
export const horaCurta = hhmm

/** "por volta de 12:52" (hoje) ou "em 15/12 por volta de 12:52" (outro dia). A hora vem da batida: ate 15 s antes da queda */
export function quandoTexto(ms: number, agora: number): string {
    if (!ms) return "em hora desconhecida"
    const d = new Date(ms)
    const h = new Date(agora)
    const mesmoDia = d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate()
    const dia = String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0")
    return (mesmoDia ? "" : "em " + dia + " ") + "por volta de " + hhmm(ms)
}

/** o fechar foi pedido pelo sistema (Windows desligando/reiniciando/saindo, Restart Manager) */
export function fecharDoSistema(origem: unknown, caminho: unknown): boolean {
    const eh = (p: unknown) => typeof p === "string" && p.startsWith("sistema:")
    return eh(origem) || (Array.isArray(caminho) && caminho.some(eh))
}

/**
 * O sessao.json da execucao anterior (texto cru, ou null se nao existe). Anormal quando:
 *   - "rodando": ninguem marcou o fim (queda nativa, processo morto de fora, codigo 7, falta de luz);
 *   - "fechando": o fechar comecou e o processo nao chegou ao fim (travou fechando: os zumbis de 14/dez);
 *   - "fechou" com codigo diferente de 0;
 *   - ilegivel (gravacao cortada no meio).
 * "rodando"/"fechando" com o fechar pedido pelo sistema: registro neutro ("sistema"), SEM aviso ao operador (o Windows desligou o PC).
 */
export function analisarSessaoAnterior(txt: string | null, agora: number): Analise {
    if (txt === null || txt === undefined) return { anormal: false, motivo: "primeira" }
    let s: Partial<Sessao> | null = null
    try {
        s = JSON.parse(txt)
    } catch {
        s = null
    }
    if (!s || typeof s !== "object" || typeof s.estado !== "string") {
        return {
            anormal: true,
            tipo: "ilegivel",
            aviso: "O AliançaShow não fechou direito da última vez. Registro salvo.",
            registro: { tipo: "ilegivel", inicioDestaExecucao: new Date(agora).toISOString(), conteudo: curto(txt, 300) }
        }
    }
    const ultima = Number(s.ultimaBatida) || Number(s.inicio) || 0
    const migalhas = Array.isArray(s.migalhas) ? s.migalhas : []
    const ultimaMigalha = migalhas.length ? Number(migalhas[migalhas.length - 1]?.em) || 0 : 0
    const vistoVivo = Math.max(ultima, ultimaMigalha)
    const comum = {
        pid: s.pid,
        versao: s.versao,
        inicio: s.inicio ? new Date(s.inicio).toISOString() : null,
        ultimaBatida: ultima ? new Date(ultima).toISOString() : null,
        janela: { de: vistoVivo ? new Date(vistoVivo).toISOString() : null, ate: new Date(agora).toISOString(), segundos: vistoVivo ? Math.round((agora - vistoVivo) / 1000) : null },
        batidas: s.batidas,
        estado: s.estado,
        origem: s.origem || "",
        caminho: s.caminho || [],
        codigo: s.codigo ?? null,
        telaPrincipal: s.telaPrincipal,
        memoria: s.memoria,
        contadores: s.contadores || {},
        migalhas
    }
    const quando = quandoTexto(vistoVivo, agora)
    if ((s.estado === "rodando" || s.estado === "fechando") && fecharDoSistema(s.origem, s.caminho)) return { anormal: true, tipo: "sistema", aviso: null, registro: { tipo: "sistema", ...comum } }
    if (s.estado === "rodando") return { anormal: true, tipo: "rodando", aviso: `O AliançaShow fechou sozinho ${quando}. Registro salvo.`, registro: { tipo: "rodando", ...comum } }
    if (s.estado === "fechando") return { anormal: true, tipo: "fechando", aviso: `O AliançaShow não terminou de fechar ${quando}. Registro salvo.`, registro: { tipo: "fechando", ...comum } }
    if (s.estado === "fechou" && s.codigo !== null && s.codigo !== undefined && s.codigo !== 0) {
        return { anormal: true, tipo: "codigo", aviso: `O AliançaShow fechou com erro (código ${s.codigo}) ${quando}. Registro salvo.`, registro: { tipo: "codigo", ...comum } }
    }
    return { anormal: false, motivo: "normal" }
}

/** os dumps alem dos `manter` mais novos (por data de modificacao) */
export function dumpsParaApagar(dumps: { nome: string; mtime: number }[], manter = DUMPS_GUARDADOS): string[] {
    return [...dumps]
        .sort((a, b) => b.mtime - a.mtime || (a.nome < b.nome ? 1 : -1))
        .slice(Math.max(0, manter))
        .map((d) => d.nome)
}

/** os dumps gravados desde `desde` (a partida da execucao que caiu) */
export function dumpsNovos(dumps: { nome: string; mtime: number }[], desde: number): string[] {
    return dumps.filter((d) => d.mtime >= desde).map((d) => d.nome)
}

/** os erros que o handler do main engole (antes em responsesMain.ts): o registro so os CONTA, na memoria (saem com a batida) */
export const ERROR_FILTER = [
    "ENOENT: no such file or directory", // file/folder does not exist
    "::internal::", // internal errors (v8 / partition_alloc)
    "crash_reporter::DumpWithoutCrashing", // chromium crashes
    "ERR_INTERNET_DISCONNECTED", // internet disconnected
    "First argument to DataView constructor must be an ArrayBuffer" // mp4box issue
]
export function padraoFiltrado(mensagem: string): string | null {
    return ERROR_FILTER.find((a) => mensagem.includes(a)) || null
}

/**
 * A pasta do registro. Empacotado: <pasta de dados>/registro. Dev (`electron .`, nao empacotado): "registro-dev", para que uma sessao de dev
 * morta a forca nunca faca o instalado (mesma pasta de dados) avisar "fechou sozinho"; com --user-data-dir, dentro dele.
 */
export function pastaDoRegistroPara(o: { empacotado: boolean; userDataDir?: string | null; pastaDeDados: string }): { base: string; nome: string } {
    if (o.empacotado) return { base: o.pastaDeDados, nome: "registro" }
    return { base: o.userDataDir || o.pastaDeDados, nome: "registro-dev" }
}

/** uma linha do console para o main.log: tokens redigidos, corpo longo cortado */
export const LINHA_CONSOLE_MAX = 500
export function limparLinhaDoConsole(txt: string, max = LINHA_CONSOLE_MAX): string {
    let s = String(txt)
    s = s.replace(/\b(bearer|basic)\s+[A-Za-z0-9\-._~+/]+=*/gi, "$1 [redigido]")
    s = s.replace(/(["']?(?:authorization|x-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|senha|token)["']?\s*[:=]\s*)(["'])(?:(?!\2).)*\2/gi, "$1$2[redigido]$2")
    s = s.replace(/(["']?(?:authorization|x-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|senha|token)["']?\s*[:=]\s*)(?!["'\[])[^\s,;}&]+/gi, "$1[redigido]")
    s = s.replace(/[\r\n]+/g, " ⏎ ")
    return s.length > max ? s.slice(0, max - 1) + "…" : s
}

/**
 * O lote do console entre duas descargas. Numa enxurrada guarda o COMECO (a causa costuma estar nas primeiras linhas) e o fim, e conta o
 * meio que ficou de fora ("N linhas omitidas").
 */
export class LoteDoConsole {
    private cabeca: string[] = []
    private cauda: Anel<string>
    private omitidas = 0
    constructor(
        private readonly cabecaMax = 300,
        caudaMax = 100
    ) {
        this.cauda = new Anel<string>(caudaMax)
    }
    por(linha: string) {
        if (this.cabeca.length < this.cabecaMax) {
            this.cabeca.push(linha)
            return
        }
        if (this.cauda.tamanho === this.cauda.capacidade) this.omitidas++
        this.cauda.empurrar(linha)
    }
    get vazio() {
        return !this.cabeca.length && !this.cauda.tamanho
    }
    /** o texto do lote e esvazia */
    tirar(marca: (n: number) => string): string {
        const partes = [...this.cabeca]
        if (this.omitidas) partes.push(marca(this.omitidas))
        partes.push(...this.cauda.lista())
        this.cabeca = []
        this.cauda.limpar()
        this.omitidas = 0
        return partes.join("")
    }
}
