// Leva I1: o laco da "fonte ao vivo" no processo principal. Camera NDI (item do slide ou fundo) e o estado das janelas de programa.
// Sem electron aqui: o grandiose, o envio as janelas e o aviso a principal entram por injecao (a fumaca roda isto fora do app,
// scripts/alianca-ndi-fumaca.mjs). Quem liga ao app: NdiReceiver.ts. A conta pura: aliancaFontesLogica.ts.
//
// Receptor NDI: UM por chave, em qualidade cheia, REUSADO enquanto houver uso. O grandiose deste repo nao tem destroy de receptor
// (index.d.ts; NDIlib_recv_destroy so roda no GC, grandiose_receive.cc): NAO existe fechamento deterministico. "Parar" = parar de chamar
// video(). Na queda, continuar chamando video(250): o SDK reconecta sozinho (medido 14/dez: o mesmo receptor volta a receber quando o
// emissor religa). So se recria quando o receive() nunca resolveu (nao ha objeto para vazar), a cada 5 s com token.
// Receptor conectado recebe a rede mesmo sem video() (revisao M1): 60 s sem token, a referencia sai do mapa e o GC fecha a conexao.
// Uma fonte NDI que so manda quadro quando a imagem muda (captura de tela, alguns HX) fica "sem imagem" depois de 5 s parada (B10).
// A mesma camera usada como fundo (end:) e como item (nome:) abre 2 receptores. Aceito no desenho.
import { migalha } from "../utils/aliancaMigalhas"
import { chaveDaFonte, ehChaveDeJanela, ehEstadoLocal, ehFontePropria, estadoDaFonte, filtrarProprias, origemDaChave, TabelaDeFontes, type Estado, type FonteAoVivo } from "./aliancaFontesLogica"

export const ALIANCA_QUADRO = "ALIANCA_QUADRO"
export const ALIANCA_FONTE_ESTADO = "ALIANCA_FONTE_ESTADO"
const RECRIAR_MS = 5000
const CRIAR_PRAZO_MS = 10000
const RELOGIO_ESTADO_MS = 500
/** o finder novo leva alguns segundos para listar: um fundo (end:) espera ate isto para saber o NOME do endereco (fonte propria?) */
const FINDER_ASSENTA_MS = 4000
export const OCIOSO_MS = 60_000

export type QuadroNdi = { type?: string; xres: number; yres: number; data: Uint8Array }
export type ReceptorNdi = { video: (timeout?: number) => Promise<QuadroNdi> }
export type FinderNdi = { sources: () => { name: string; urlAddress?: string }[] }
export type GrandioseNdi = {
    receive: (p: any) => Promise<ReceptorNdi> | ReceptorNdi
    find: (p: any) => Promise<FinderNdi>
    COLOR_FORMAT_RGBX_RGBA: number
}

/** `candidato` (estado "reabriu", G1): a janela reaberta que o operador pode mandar ao telao com um clique */
export type MsgEstado = { chave: string; estado: Estado | "solta"; onde: string[]; devagarEm: string[]; motivo?: string; candidato?: { fonteId: string; icone: string } }

export type DepsFontes = {
    carregar: () => Promise<GrandioseNdi | null>
    /** manda ao webContents `wc` no canal NDI */
    enviar: (wc: number, msg: { channel: string; data: any }) => void
    /** manda a janela principal (so a mudanca de estado) */
    avisarPrincipal: (msg: MsgEstado) => void
    /** o id da SAIDA que mora no webContents `wc` (null = principal ou outra janela) */
    saidaDoWc: (wc: number) => string | null
    pc: string
    /** os nomes NDI das saidas deste app: as ligadas E as configuradas com NDI (uma desligada pode ser ligada depois) */
    emissores: () => string[]
    grupos?: () => string
    agora?: () => number
    credito?: number
    /** sem token por este tempo, o receptor e solto (padrao 60 s) */
    ociosoMs?: number
    /**
     * forca o GC depois de soltar um receptor. Medido 14/dez (fumaca NDI): sem GC a conexao no emissor fica aberta (30 s e nada, o
     * processo parado nao coleta); com gc() fecha em ~250 ms. So roda uma vez por receptor solto (no maximo a cada 60 s por fonte)
     */
    coletar?: () => void
    log?: (...a: any[]) => void
}

type Receptor = { rx: ReceptorNdi | null; criando: boolean; ultimaTentativa: number; tentativas: number }

/** o candidato do "reabriu" chega como texto (o motivo do estado local): {fonteId, icone} em JSON */
export function candidatoDe(texto: string): { fonteId: string; icone: string } | null {
    try {
        const c = JSON.parse(texto)
        return typeof c?.fonteId === "string" && c.fonteId ? { fonteId: c.fonteId, icone: typeof c.icone === "string" ? c.icone : "" } : null
    } catch {
        return null
    }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class FontesAoVivo {
    readonly tabela: TabelaDeFontes
    private receptores = new Map<string, Receptor>()
    private lacos = new Set<string>()
    private erros = new Map<string, Estado>()
    private ociosoDesde = new Map<string, number>()
    private iniciando = new Set<string>()
    private ultimoEstado = new Map<string, string>()
    private finder: FinderNdi | null = null
    private finderPedido: Promise<FinderNdi | null> | null = null
    private finderDesde = 0
    private relogio: ReturnType<typeof setInterval> | null = null
    private parado = false
    /** contadores para a fumaca e o diagnostico */
    readonly contagem = { receptoresCriados: 0, receptoresSoltos: 0, coletas: 0, quadrosRecebidos: 0, quadrosEnviados: 0, quadrosTortos: 0, criadosPorChave: {} as Record<string, number> }

    constructor(private deps: DepsFontes) {
        this.tabela = new TabelaDeFontes({ credito: deps.credito ?? 1 })
    }

    private agora() {
        return this.deps.agora ? this.deps.agora() : Date.now()
    }
    private log(...a: any[]) {
        ;(this.deps.log || console.error)(...a)
    }

    // ----- mensagens das janelas -----

    assinar(wc: number, pagina: string, token: string, fonte: FonteAoVivo, teto: number): { ok: boolean; motivo?: string } {
        const chave = chaveDaFonte(fonte)
        if (!chave) {
            this.log("[AliancaShow] fonte ao vivo sem identidade", JSON.stringify(fonte))
            return { ok: false, motivo: "sem_fonte" }
        }
        const r = this.tabela.assinar(wc, String(pagina), String(token), chave, Number(teto) || 0, this.agora())
        if (r !== "ok") return { ok: false, motivo: r }
        this.armarRelogio()
        if (ehChaveDeJanela(chave)) return { ok: true }
        // o finder (um so) e quem diz "nao aparece na rede": nasce junto com a primeira assinatura NDI
        void this.iniciar(chave)
        return { ok: true }
    }

    /** o laco so comeca depois de saber se a fonte e uma saida do proprio app (M4: um fundo pelo endereco espera o finder assentar) */
    private async iniciar(chave: string) {
        if (this.iniciando.has(chave)) return
        this.iniciando.add(chave)
        try {
            const f = await this.pegarFinder()
            const o = origemDaChave(chave)
            if (f && o?.urlAddress) while (!this.nomeDoEndereco(o.urlAddress) && this.agora() - this.finderDesde < FINDER_ASSENTA_MS) await esperar(250)
        } finally {
            this.iniciando.delete(chave)
        }
        if (this.conferirPropria(chave)) return
        if (!this.lacos.has(chave) && this.tabela.temTokens(chave)) void this.laco(chave)
    }

    soltar(wc: number, pagina: string, token: string) {
        this.tabela.soltar(wc, String(pagina), String(token), this.agora())
    }

    soltarJanela(wc: number, navegou = false) {
        this.tabela.soltarJanela(wc, this.agora(), navegou)
    }

    confirmar(wc: number, pagina: string, chave: string, seq: number) {
        this.tabela.confirmar(wc, String(pagina), String(chave), Number(seq), this.agora())
    }

    estadoLocal(wc: number, pagina: string, token: string, estado: unknown, motivo?: string) {
        if (!ehEstadoLocal(estado)) return this.log("[AliancaShow] estado local desconhecido da fonte ao vivo", estado)
        this.tabela.estadoLocal(wc, String(pagina), String(token), estado, motivo ? String(motivo) : "")
        this.publicarEstados()
    }

    /** a lista "Na rede (NDI)" do popup: sem as saidas do proprio app. Finder novo: espera a lista assentar (ate 4 s) */
    async lista(): Promise<{ name: string; endereco: string }[]> {
        const f = await this.pegarFinder()
        if (!f) return []
        let anterior = -1
        for (let i = 0; i < 8 && this.agora() - this.finderDesde < 4000; i++) {
            const n = f.sources().length
            if (n && n === anterior) break
            anterior = n
            await esperar(500)
        }
        return filtrarProprias(f.sources(), this.deps.pc, this.deps.emissores()).map((s) => ({ name: s.name, endereco: s.urlAddress || "" }))
    }

    /** a gaveta NDI (RECEIVE_LIST) tambem sem as saidas do proprio app (M4) */
    semProprias<T extends { name: string }>(fontes: T[]): T[] {
        return filtrarProprias(fontes, this.deps.pc, this.deps.emissores())
    }

    /** o app fecha: todos os lacos param (os receptores ficam para o GC) */
    parar() {
        this.parado = true
        if (this.relogio) clearInterval(this.relogio)
        this.relogio = null
    }

    // ----- finder (um so, para a lista e para "nao aparece na rede") -----

    private async pegarFinder(): Promise<FinderNdi | null> {
        if (this.finder) return this.finder
        if (!this.finderPedido) {
            this.finderPedido = (async () => {
                const g = await this.deps.carregar()
                if (!g) return null
                try {
                    this.finder = await g.find({ showLocalSources: true, groups: this.deps.grupos?.() || "" })
                    this.finderDesde = this.agora()
                    return this.finder
                } catch (err) {
                    this.log("[AliancaShow] NDI: o finder falhou", err)
                    return null
                } finally {
                    this.finderPedido = null
                }
            })()
        }
        return this.finderPedido
    }

    private listada(chave: string): boolean {
        if (!this.finder) return true // sem finder nao da para dizer "nao aparece": fica em "sem imagem"
        const o = origemDaChave(chave)
        if (!o) return false
        const fontes = this.finder.sources()
        if (o.urlAddress) return fontes.some((s) => s.urlAddress === o.urlAddress)
        return fontes.some((s) => s.name.toLowerCase() === o.name.toLowerCase())
    }

    private nomeDoEndereco(endereco: string): string {
        return this.finder?.sources().find((s) => s.urlAddress === endereco)?.name || ""
    }

    /** a fonte e uma saida NDI deste app? Recusa ALTA (estado "propria", aviso na cabine) e o laco para. Conferida de novo a cada 500 ms */
    private conferirPropria(chave: string): boolean {
        const o = origemDaChave(chave)
        if (!o) return false
        const nome = o.urlAddress ? this.nomeDoEndereco(o.urlAddress) : o.name
        const propria = !!nome && ehFontePropria(nome, this.deps.pc, this.deps.emissores())
        const era = this.erros.get(chave) === "propria"
        if (propria && !era) {
            this.erros.set(chave, "propria")
            this.log("[AliancaShow] fonte ao vivo recusada: e uma saida do proprio AliancaShow (" + nome + ")")
            this.publicarEstados()
        } else if (!propria && era) this.erros.delete(chave)
        return propria
    }

    // ----- receptor e laco -----

    private receptor(chave: string): ReceptorNdi | null {
        let r = this.receptores.get(chave)
        if (r?.rx) return r.rx
        if (!r) {
            r = { rx: null, criando: false, ultimaTentativa: -Infinity, tentativas: 0 }
            this.receptores.set(chave, r)
        }
        if (r.criando || this.agora() - r.ultimaTentativa < RECRIAR_MS) return null
        r.criando = true
        r.ultimaTentativa = this.agora()
        r.tentativas++
        const alvo = r
        void (async () => {
            try {
                const g = await this.deps.carregar()
                if (!g) {
                    this.erros.set(chave, "sem_ndi")
                    return
                }
                if (this.erros.get(chave) === "sem_ndi") this.erros.delete(chave)
                const origem = origemDaChave(chave)
                let prazo: ReturnType<typeof setTimeout> | null = null
                migalha("ndi-receber", chave)
                try {
                    const rx = await Promise.race([Promise.resolve(g.receive({ source: origem, colorFormat: g.COLOR_FORMAT_RGBX_RGBA, allowVideoFields: false })), new Promise<never>((_, rej) => (prazo = setTimeout(() => rej(new Error("o receive() do NDI nao respondeu em 10 s")), CRIAR_PRAZO_MS)))])
                    alvo.rx = rx
                    migalha("ndi-receptor-ok", chave)
                    this.contagem.receptoresCriados++
                    this.contagem.criadosPorChave[chave] = (this.contagem.criadosPorChave[chave] || 0) + 1
                } finally {
                    if (prazo) clearTimeout(prazo)
                }
            } catch (err) {
                this.log("[AliancaShow] NDI: nao consegui criar o receptor de " + chave + " (tento de novo em 5 s)", err)
            } finally {
                alvo.criando = false
            }
        })()
        return null
    }

    private async laco(chave: string) {
        this.lacos.add(chave)
        try {
            while (!this.parado && !this.tabela.deveParar(chave, this.agora())) {
                if (this.erros.get(chave) === "propria") break
                const rx = this.receptor(chave)
                if (!rx) {
                    await esperar(250)
                    continue
                }
                let q: QuadroNdi
                try {
                    q = await rx.video(250)
                } catch (err: any) {
                    // "No video data received" (o proprio video(250) ja esperou), "source change", "Non-video data": segue chamando.
                    // NUNCA recria o receptor por erro (desenho 2c). Erro que volta na hora: um respiro curto para nao girar em falso.
                    if (!String(err?.message || "").includes("No video data")) await esperar(10)
                    continue
                }
                if (!q || !q.data || !q.xres || !q.yres) continue
                this.contagem.quadrosRecebidos++
                if (q.data.length !== q.xres * q.yres * 4) {
                    // o ImageData da tela lancaria. Falha ALTA, nao manda (D3)
                    this.contagem.quadrosTortos++
                    if (this.erros.get(chave) !== "formato") this.log("[AliancaShow] NDI: quadro com tamanho inesperado", chave, q.xres, q.yres, q.data.length)
                    this.erros.set(chave, "formato")
                    continue
                }
                if (this.erros.get(chave) === "formato") this.erros.delete(chave)
                const agora = this.agora()
                this.tabela.quadroDaFonte(chave, agora)
                for (const d of this.tabela.destinos(chave, agora)) {
                    try {
                        this.deps.enviar(d.wc, { channel: ALIANCA_QUADRO, data: { chave, seq: d.seq, xres: q.xres, yres: q.yres, data: q.data } })
                        this.contagem.quadrosEnviados++
                    } catch (err) {
                        // a janela sumiu entre a tabela e o envio: o `destroyed` dela solta os tokens
                        this.log("[AliancaShow] NDI: envio do quadro falhou", d.wc, err)
                    }
                }
            }
        } finally {
            this.lacos.delete(chave)
            this.tabela.esquecer(chave, this.agora())
            this.publicarEstados()
        }
    }

    // ----- estado -> janela principal (so a mudanca) -----

    private armarRelogio() {
        if (this.relogio || this.parado) return
        this.relogio = setInterval(() => this.tique(), RELOGIO_ESTADO_MS)
    }

    private tique() {
        const agora = this.agora()
        for (const chave of this.tabela.chavesAtivas()) {
            if (ehChaveDeJanela(chave)) continue
            // M4/B7: o finder pode ter achado o nome do endereco agora, ou uma saida com NDI foi ligada/configurada depois
            if (this.iniciando.has(chave)) continue
            const propria = this.conferirPropria(chave)
            if (!propria && !this.lacos.has(chave)) void this.laco(chave)
        }
        // M1: receptor 60 s sem token sai (o GC fecha a conexao NDI). UM GC por tique, e so se saiu um receptor de verdade (MEDIO-3:
        // medido ~60 ms por gc() com 125 MB de heap; 3 fontes soltas juntas davam 3 GCs seguidos)
        let soltouReceptor = false
        for (const chave of [...this.receptores.keys()]) {
            if (this.tabela.temTokens(chave) || this.lacos.has(chave)) {
                this.ociosoDesde.delete(chave)
                continue
            }
            const desde = this.ociosoDesde.get(chave) ?? agora
            this.ociosoDesde.set(chave, desde)
            if (agora - desde < (this.deps.ociosoMs ?? OCIOSO_MS) || this.receptores.get(chave)?.criando) continue
            soltouReceptor = soltouReceptor || !!this.receptores.get(chave)?.rx
            migalha("ndi-receptor-solto", chave)
            this.receptores.delete(chave)
            this.ociosoDesde.delete(chave)
            this.contagem.receptoresSoltos++
        }
        if (soltouReceptor) {
            this.contagem.coletas++
            try {
                this.deps.coletar?.()
            } catch (err) {
                this.log("[AliancaShow] NDI: o GC forcado falhou (a conexao do receptor solto so fecha no proximo GC)", err)
            }
        }
        this.publicarEstados()
    }

    /** quantos receptores NDI o app segura agora (fumaca e diagnostico) */
    receptoresVivos(): number {
        return [...this.receptores.values()].filter((r) => r.rx).length
    }

    estadoDe(chave: string): MsgEstado {
        const agora = this.agora()
        const janelas = this.tabela.janelasDaChave(chave)
        const saidas = (lista: number[]) => [...new Set(lista.map((wc) => this.deps.saidaDoWc(wc)).filter((s): s is string => !!s))]
        const onde = saidas(janelas)
        if (!janelas.length) return { chave, estado: "solta", onde: [], devagarEm: [] }
        const devagarEm = saidas(janelas.filter((wc) => this.tabela.devagar(wc, chave, agora)))
        const janela = ehChaveDeJanela(chave)
        // B3: o estado da janela de programa vem so das SAIDAS que a mostram (o editor na principal nao acende aviso sobre o telao)
        const janelasDeSaida = janelas.filter((wc) => !!this.deps.saidaDoWc(wc))
        const soSaidas = janelasDeSaida.length ? janelasDeSaida : undefined
        const estado = estadoDaFonte({
            agora,
            assinadaEm: this.tabela.assinadaEm(chave) ?? agora,
            listada: janela ? true : this.listada(chave),
            ultimoQuadro: this.tabela.ultimoQuadro(chave),
            erro: this.erros.get(chave) || null,
            local: this.tabela.locais(chave, soSaidas),
            janela,
            devagar: devagarEm.length > 0
        })
        const msg: MsgEstado = { chave, estado, onde, devagarEm }
        if (estado === "negada") {
            const m = this.tabela.motivoDe(chave, "negada", soSaidas)
            if (m) msg.motivo = m
        }
        if (estado === "reabriu") {
            const c = candidatoDe(this.tabela.motivoDe(chave, "reabriu", soSaidas))
            if (c) msg.candidato = c
            else this.log("[AliancaShow] janela reabriu sem candidato valido", chave)
        }
        return msg
    }

    publicarEstados() {
        const chaves = new Set([...this.tabela.chavesAtivas(), ...this.ultimoEstado.keys()])
        for (const chave of chaves) {
            const msg = this.estadoDe(chave)
            const json = JSON.stringify(msg)
            if (this.ultimoEstado.get(chave) === json) continue
            if (msg.estado === "solta") this.ultimoEstado.delete(chave)
            else this.ultimoEstado.set(chave, json)
            try {
                this.deps.avisarPrincipal(msg)
            } catch (err) {
                this.log("[AliancaShow] fonte ao vivo: aviso a principal falhou", err)
            }
        }
        if (!chaves.size && this.relogio && !this.lacos.size && !this.receptores.size) {
            clearInterval(this.relogio)
            this.relogio = null
        }
    }
}
