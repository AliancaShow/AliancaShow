// Leva I1: a conta pura da "fonte ao vivo" (camera NDI e janela de programa no slide). Sem electron, sem grandiose: so tabela e tempo.
// Quem usa: aliancaFontesNdi.ts (o laco do processo principal). Testes: aliancaFontesLogica.test.ts.
//
// Modelo (desenho leva I1 v2, 2b-2d):
// - token = um componente montado numa janela. A janela e o `webContents.id` (vem de e.sender no processo principal, nunca da tela).
// - `pagina` = id da pagina carregada na janela ("<performance.timeOrigin>-<aleatorio>"). Pagina mais nova substitui a velha e leva os
//   tokens dela; mensagem de pagina mais velha e recusada (uma recarga nao deixa token pendurado).
// - por (janela, chave): ate `credito` quadros em voo, cada um com `seq`. So o `seq` em voo libera; confirmacao atrasada nao libera nada.
//   Sem confirmacao em 1 s: libera e CONTA (vira "devagar" se a janela ficar abaixo de 5 qps por 5 s com a fonte mandando).
// - teto (qps maximo) por token; vale o MAIOR teto entre os tokens da janela para aquela chave. 0 = sem teto (o qps da fonte).
// - soltar o ultimo token de uma chave: o laco para depois de 2 s de carencia (reassinar dentro dela nao para nada).

export const CARENCIA_MS = 2000
export const PRAZO_OK_MS = 1000
export const PROCURANDO_MS = 5000
export const SEM_IMAGEM_MS = 5000
export const JANELA_DEVAGAR_MS = 5000
export const QPS_MINIMO = 5
/** margem da navegacao (B5): o timeOrigin da pagina nova e o inicio da navegacao, que pode vir um pouco antes do evento no processo principal */
export const MARGEM_NAVEGACAO_MS = 500

export type FonteAoVivo = { tipo?: string; nome?: string; endereco?: string; janela?: string }

/**
 * a chave da fonte. Item NDI novo: `nome:<nome NDI>` (o SDK acha o endereco). Fundo NDI (como sempre foi): `end:<endereco>`.
 * Janela de programa: `janela:<titulo>`. Sem nada que identifique: null (quem chama falha alto).
 */
export function chaveDaFonte(f: FonteAoVivo | null | undefined): string | null {
    if (!f || typeof f !== "object") return null
    if (f.tipo === "janela") return typeof f.janela === "string" && f.janela ? "janela:" + f.janela : null
    if (typeof f.nome === "string" && f.nome) return "nome:" + f.nome
    if (typeof f.endereco === "string" && f.endereco) return "end:" + f.endereco
    return null
}

export function ehChaveDeJanela(chave: string): boolean {
    return chave.startsWith("janela:")
}

/** a origem para `grandiose.receive`: so o nome (item) ou nome vazio + endereco (fundo, como hoje) */
export function origemDaChave(chave: string): { name: string; urlAddress?: string } | null {
    if (chave.startsWith("nome:")) return { name: chave.slice(5) }
    if (chave.startsWith("end:")) return { name: "", urlAddress: chave.slice(4) }
    return null
}

/** o nome que aparece no aviso: o nome NDI, o endereco ou o titulo da janela */
export function rotuloDaChave(chave: string): string {
    const i = chave.indexOf(":")
    return i < 0 ? chave : chave.slice(i + 1)
}

/** a ordem da pagina: o timeOrigin que abre o id. Id sem numero na frente: 0 (perde para qualquer pagina com numero) */
export function ordemDaPagina(pagina: string): number {
    const n = parseFloat(String(pagina).split("-")[0])
    return Number.isFinite(n) ? n : 0
}

/** "PC (fonte)" -> { pc, fonte }. Nome sem parenteses no fim: null */
export function partesDoNomeNdi(nome: string): { pc: string; fonte: string } | null {
    const m = /^(.*?) \((.*)\)$/.exec(String(nome || ""))
    return m ? { pc: m[1], fonte: m[2] } : null
}

/** a fonte e uma saida NDI DESTE AliancaShow? (este PC e o nome de um emissor nosso, sem diferenca de maiusculas). Outro PC: fonte legitima */
export function ehFontePropria(nomeNdi: string, pc: string, emissores: string[]): boolean {
    const p = partesDoNomeNdi(nomeNdi)
    if (!p || !pc) return false
    if (p.pc.trim().toLowerCase() !== pc.trim().toLowerCase()) return false
    const f = p.fonte.trim().toLowerCase()
    return emissores.some(
        (e) =>
            String(e || "")
                .trim()
                .toLowerCase() === f
    )
}

export function filtrarProprias<T extends { name: string }>(fontes: T[], pc: string, emissores: string[]): T[] {
    return fontes.filter((f) => !ehFontePropria(f.name, pc, emissores))
}

export type Estado = "procurando" | "ok" | "nao_encontrada" | "sem_imagem" | "devagar" | "fechada" | "reabriu" | "minimizada" | "ambigua" | "propria" | "sem_ndi" | "negada" | "formato"

/** estados que a janela de saida conta da captura de janela (ALIANCA_FONTE_ESTADO_LOCAL), do pior para o melhor */
export const ESTADOS_LOCAIS: Estado[] = ["negada", "propria", "fechada", "reabriu", "minimizada", "ambigua", "nao_encontrada", "procurando", "ok"]

export function ehEstadoLocal(e: unknown): e is Estado {
    return typeof e === "string" && (ESTADOS_LOCAIS as string[]).includes(e)
}

/**
 * o estado de UMA fonte. NDI: pelo tempo desde a assinatura, a lista do finder e o ultimo quadro. Janela: o pior estado local entre as
 * janelas que a mostram. `erro` (sem_ndi, propria, formato) manda sobre tudo.
 */
export function estadoDaFonte(p: { agora: number; assinadaEm: number; listada: boolean; ultimoQuadro: number | null; erro?: Estado | null; local?: Estado[]; janela?: boolean; devagar?: boolean }): Estado {
    if (p.erro) return p.erro
    if (p.janela) {
        const locais = p.local || []
        if (!locais.length) return "procurando"
        for (const e of ESTADOS_LOCAIS) if (locais.includes(e)) return e
        return "procurando"
    }
    if (p.ultimoQuadro !== null && p.agora - p.ultimoQuadro < SEM_IMAGEM_MS) return p.devagar ? "devagar" : "ok"
    if (p.agora - p.assinadaEm < PROCURANDO_MS) return "procurando"
    return p.listada ? "sem_imagem" : "nao_encontrada"
}

type Token = { wc: number; token: string; chave: string; teto: number; local: Estado | null; motivo: string }
type Entrega = { emVoo: Map<number, number>; ultimoEnvio: number; entregas: number[]; prazos: number; desde: number }
type InfoChave = { assinadaEm: number; soltaEm: number | null; quadros: number[]; ultimoQuadro: number | null }

const chaveDoToken = (wc: number, token: string) => wc + "|" + token
const chaveDaEntrega = (wc: number, chave: string) => wc + "|" + chave
const cortar = (lista: number[], agora: number, janela: number) => {
    while (lista.length && agora - lista[0] > janela) lista.shift()
}

export class TabelaDeFontes {
    private paginas = new Map<number, string>()
    /** depois de uma navegacao do quadro principal, a ordem minima aceita por janela (B5: ASSINAR atrasado da pagina velha nao vira "primeira") */
    private minimas = new Map<number, number>()
    private tokens = new Map<string, Token>()
    private entregas = new Map<string, Entrega>()
    private chaves = new Map<string, InfoChave>()
    private seq = 0
    readonly credito: number

    constructor(opcoes: { credito?: number } = {}) {
        this.credito = Math.max(1, Math.floor(opcoes.credito ?? 1))
    }

    /** a pagina vale? Primeira da janela ou mais nova: vale (a mais nova leva os tokens da velha). Mais velha: recusada */
    private aceitarPagina(wc: number, pagina: string, agora: number): boolean {
        const atual = this.paginas.get(wc)
        if (atual === pagina) return true
        if (ordemDaPagina(pagina) < (this.minimas.get(wc) ?? -Infinity)) return false
        if (atual !== undefined && ordemDaPagina(pagina) <= ordemDaPagina(atual)) return false
        if (atual !== undefined) this.soltarJanela(wc, agora)
        this.paginas.set(wc, pagina)
        return true
    }

    assinar(wc: number, pagina: string, token: string, chave: string, teto: number, agora: number): "ok" | "pagina_velha" {
        if (!this.aceitarPagina(wc, pagina, agora)) return "pagina_velha"
        const k = chaveDoToken(wc, token)
        const velho = this.tokens.get(k)
        if (velho && velho.chave !== chave) this.soltar(wc, pagina, token, agora)
        let info = this.chaves.get(chave)
        if (!info) {
            info = { assinadaEm: agora, soltaEm: null, quadros: [], ultimoQuadro: null }
            this.chaves.set(chave, info)
        } else if (!this.temTokens(chave) && (info.soltaEm === null || agora - info.soltaEm >= CARENCIA_MS)) info.assinadaEm = agora
        info.soltaEm = null
        this.tokens.set(k, { wc, token, chave, teto: Math.max(0, Number(teto) || 0), local: velho?.chave === chave ? velho.local : null, motivo: velho?.chave === chave ? velho.motivo : "" })
        const e = chaveDaEntrega(wc, chave)
        if (!this.entregas.has(e)) this.entregas.set(e, { emVoo: new Map(), ultimoEnvio: -Infinity, entregas: [], prazos: 0, desde: agora })
        return "ok"
    }

    /** solta um token. Desconhecido ou de outra pagina: nada muda (false) */
    soltar(wc: number, pagina: string, token: string, agora: number): boolean {
        if (this.paginas.get(wc) !== pagina) return false
        const k = chaveDoToken(wc, token)
        const t = this.tokens.get(k)
        if (!t) return false
        this.tokens.delete(k)
        this.depoisDeSoltar(wc, t.chave, agora)
        return true
    }

    /**
     * a janela fechou, caiu ou navegou (quadro principal): todos os tokens dela saem. `navegou`: daqui em diante so pagina carregada depois
     * da navegacao vale (a mensagem atrasada da pagina velha e recusada)
     */
    soltarJanela(wc: number, agora: number, navegou = false): void {
        if (navegou) this.minimas.set(wc, agora - MARGEM_NAVEGACAO_MS)
        const chaves = new Set<string>()
        for (const [k, t] of this.tokens) {
            if (t.wc !== wc) continue
            this.tokens.delete(k)
            chaves.add(t.chave)
        }
        this.paginas.delete(wc)
        chaves.forEach((c) => this.depoisDeSoltar(wc, c, agora))
    }

    private depoisDeSoltar(wc: number, chave: string, agora: number) {
        if (!this.tokensDaJanela(wc, chave).length) this.entregas.delete(chaveDaEntrega(wc, chave))
        const info = this.chaves.get(chave)
        if (info && !this.temTokens(chave)) info.soltaEm = agora
    }

    private tokensDaJanela(wc: number, chave: string): Token[] {
        return [...this.tokens.values()].filter((t) => t.wc === wc && t.chave === chave)
    }

    temTokens(chave: string): boolean {
        for (const t of this.tokens.values()) if (t.chave === chave) return true
        return false
    }

    /** o laco da chave para: sem token e a carencia de 2 s passou (ou a chave nunca foi assinada) */
    deveParar(chave: string, agora: number): boolean {
        if (this.temTokens(chave)) return false
        const info = this.chaves.get(chave)
        if (!info || info.soltaEm === null) return true
        return agora - info.soltaEm >= CARENCIA_MS
    }

    chavesAtivas(): string[] {
        return [...new Set([...this.tokens.values()].map((t) => t.chave))]
    }

    janelasDaChave(chave: string): number[] {
        return [...new Set([...this.tokens.values()].filter((t) => t.chave === chave).map((t) => t.wc))]
    }

    /** o teto da janela para a chave: o maior entre os tokens dela (0 = sem teto vence) */
    tetoDaJanela(wc: number, chave: string): number {
        const tetos = this.tokensDaJanela(wc, chave).map((t) => t.teto)
        if (!tetos.length) return 0
        return tetos.includes(0) ? 0 : Math.max(...tetos)
    }

    assinadaEm(chave: string): number | null {
        return this.chaves.get(chave)?.assinadaEm ?? null
    }

    ultimoQuadro(chave: string): number | null {
        return this.chaves.get(chave)?.ultimoQuadro ?? null
    }

    /** um quadro chegou da fonte (o laco chama antes de `destinos`) */
    quadroDaFonte(chave: string, agora: number): void {
        const info = this.chaves.get(chave)
        if (!info) return
        info.ultimoQuadro = agora
        info.quadros.push(agora)
        cortar(info.quadros, agora, JANELA_DEVAGAR_MS)
    }

    /** qps da fonte nos ultimos 5 s */
    qpsDaFonte(chave: string, agora: number): number {
        const info = this.chaves.get(chave)
        if (!info) return 0
        cortar(info.quadros, agora, JANELA_DEVAGAR_MS)
        return info.quadros.length / (JANELA_DEVAGAR_MS / 1000)
    }

    /**
     * as janelas que recebem ESTE quadro: uma vez por janela (mesmo com N tokens), com credito livre e fora do teto. Ja marca o `seq` em voo.
     * Confirmacao vencida (1 s) libera o credito e conta.
     */
    destinos(chave: string, agora: number): { wc: number; seq: number }[] {
        const saida: { wc: number; seq: number }[] = []
        for (const wc of this.janelasDaChave(chave)) {
            const e = this.entregas.get(chaveDaEntrega(wc, chave))
            if (!e) continue
            for (const [s, em] of e.emVoo) {
                if (agora - em < PRAZO_OK_MS) continue
                e.emVoo.delete(s)
                e.prazos++
            }
            if (e.emVoo.size >= this.credito) continue
            const teto = this.tetoDaJanela(wc, chave)
            if (teto > 0 && agora - e.ultimoEnvio < 1000 / teto - 1) continue
            const seq = ++this.seq
            e.emVoo.set(seq, agora)
            e.ultimoEnvio = agora
            saida.push({ wc, seq })
        }
        return saida
    }

    /** QUADRO_OK: so o `seq` em voo da pagina atual libera. Devolve se liberou */
    confirmar(wc: number, pagina: string, chave: string, seq: number, agora: number): boolean {
        if (this.paginas.get(wc) !== pagina) return false
        const e = this.entregas.get(chaveDaEntrega(wc, chave))
        if (!e || !e.emVoo.has(seq)) return false
        e.emVoo.delete(seq)
        e.entregas.push(agora)
        cortar(e.entregas, agora, JANELA_DEVAGAR_MS)
        return true
    }

    /** quantos prazos de 1 s venceram para (janela, chave) */
    prazosVencidos(wc: number, chave: string): number {
        return this.entregas.get(chaveDaEntrega(wc, chave))?.prazos ?? 0
    }

    /**
     * a janela esta recebendo devagar: assinada ha 5 s ou mais, o que ela PODERIA receber (teto e qps da fonte) e de 10 qps ou mais, e ela
     * confirmou menos de 5 qps nos ultimos 5 s. Fonte lenta ou teto baixo (miniatura a 2 qps) nunca e "devagar".
     */
    devagar(wc: number, chave: string, agora: number): boolean {
        const e = this.entregas.get(chaveDaEntrega(wc, chave))
        if (!e || agora - e.desde < JANELA_DEVAGAR_MS) return false
        const fonte = this.qpsDaFonte(chave, agora)
        const teto = this.tetoDaJanela(wc, chave)
        const possivel = teto > 0 ? Math.min(teto, fonte) : fonte
        if (possivel < 2 * QPS_MINIMO) return false
        cortar(e.entregas, agora, JANELA_DEVAGAR_MS)
        return e.entregas.length / (JANELA_DEVAGAR_MS / 1000) < QPS_MINIMO
    }

    /** o estado que a janela conta da captura de janela. Token desconhecido ou pagina velha: ignorado */
    estadoLocal(wc: number, pagina: string, token: string, estado: Estado, motivo = ""): boolean {
        if (this.paginas.get(wc) !== pagina) return false
        const t = this.tokens.get(chaveDoToken(wc, token))
        if (!t) return false
        t.local = estado
        t.motivo = motivo
        return true
    }

    /** os estados locais da chave; `soJanelas` (B3): so os tokens dessas janelas (as saidas), para o editor na principal nao acender aviso */
    locais(chave: string, soJanelas?: number[]): Estado[] {
        return this.tokensLocais(chave, soJanelas).map((t) => t.local as Estado)
    }

    /** o motivo (texto do erro) de um token da chave com o estado `estado` (B1: nunca de outra chave) */
    motivoDe(chave: string, estado: Estado, soJanelas?: number[]): string {
        return this.tokensLocais(chave, soJanelas).find((t) => t.local === estado && t.motivo)?.motivo || ""
    }

    private tokensLocais(chave: string, soJanelas?: number[]): Token[] {
        return [...this.tokens.values()].filter((t) => t.chave === chave && t.local && (!soJanelas || soJanelas.includes(t.wc)))
    }

    /** as janelas com estado local `estado` para a chave */
    janelasComLocal(chave: string, estado: Estado): number[] {
        return [...new Set([...this.tokens.values()].filter((t) => t.chave === chave && t.local === estado).map((t) => t.wc))]
    }

    /** a chave sem tokens e fora da carencia sai da tabela (o receptor NDI continua vivo fora daqui) */
    esquecer(chave: string, agora: number): void {
        if (this.deveParar(chave, agora)) this.chaves.delete(chave)
    }
}
