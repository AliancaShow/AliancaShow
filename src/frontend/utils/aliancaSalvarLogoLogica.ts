// AliancaShow (leva B, configuracoes perdidas): a parte pura do "salvar logo" (aliancaSalvarLogo.ts).
// A configuracao (modelos, estilos, Biblia, saidas, roteiros) vai ao disco ~3 s depois de mudar, sem esperar o autosave nem o fechar.
// Sem imports: so contas. Testada em aliancaSalvarLogoLogica.test.ts.

/** grava 3 s depois da ULTIMA mudanca */
export const ESPERA_MS = 3000
/** mudancas seguidas empurram a gravacao, mas no maximo 30 s depois da primeira pendente */
export const TETO_MS = 30000
/** slide indo ao ar ha menos de 1,5 s: espera (ate o teto) */
export const QUIETO_AO_VIVO_MS = 1500
/** falhou: tenta de novo em 30 s */
export const NOVA_TENTATIVA_MS = 30000
/** save completo em voo segura a gravacao leve no maximo 15 s; depois segue */
export const TETO_ESPERA_SAVE_MS = 15000
/** A4: gravacao leve sem resposta em 30 s: solta e suja a chave de novo (nunca fica morta o culto inteiro) */
export const PRAZO_LEVE_MS = 30000
/** A4: save completo sem resposta ha 60 s: registra no console e volta "nao salvo" */
export const SAVE_TRAVADO_MS = 60000
/**
 * salvar logo ampliado: as chaves PESADAS (musicas, renomear/apagar, SHOWS, MEDIA) so gravam com 10 s sem slide novo (MEDIA e shows.json
 * passam pelo electron-store, que grava sincrono no main, e o slide passa pelo main). No louvor ficam para a pausa
 */
export const QUIETO_PESADO_MS = 10000
/** teto das pesadas: passado isto a espera cai para o quieto das leves (QUIETO_AO_VIVO_MS); nunca no instante de um slide */
export const TETO_PESADO_MS = 120000

/**
 * chaves do SETTINGS que NAO disparam a gravacao leve, de proposito: estado de tela e coisas que nao sao `saveList` no FreeShow
 * (vao no save completo, como sempre). `outputs` e tratado a parte (so a configuracao das saidas conta, nunca o slide no ar).
 */
export const SETTINGS_FORA_DOS_GATILHOS = ["initialized", "activeProject", "showsPath", "dataPath", "lockedOverlays", "drawer", "drawerTabsData", "openedFolders", "outLocked", "sorted", "resized", "aliancaTela", "calendarAddShow", "metronome", "timeline"] as const

/**
 * A1: lojas do SYNCED_SETTINGS que NAO disparam a gravacao leve. Mudam sozinhas durante o culto (o Sirvo escreve sirvo_bloco/sirvo_fim a cada
 * minuto, a mensagem de palco e espelhada em variavel, o numero aleatorio): cada mudanca seria o settings_synced.json inteiro gravado no
 * processo que leva o slide ao telao. Continuam no CONTEUDO quando outra coisa suja a chave, e no save completo como sempre.
 */
export const SYNCED_FORA_DOS_GATILHOS = ["variables", "timers"] as const

export type Bloqueios = { salvandoTudo: boolean; popupBloqueia: boolean; leveEmVoo: boolean }

export class AgendaDeGravacao {
    private ultimaMudanca = 0
    private primeiraPendente: number | null = null
    private ultimoAoVivo = -Infinity
    // salvar logo ampliado: a classe PESADA tem pendencia propria (as leves nao esperam por ela)
    private ultimaMudancaPesada = 0
    private primeiraPendentePesada: number | null = null
    mudou(agora: number) {
        this.ultimaMudanca = agora
        if (this.primeiraPendente === null) this.primeiraPendente = agora
    }
    aoVivo(agora: number) {
        this.ultimoAoVivo = agora
    }
    pendente() {
        return this.primeiraPendente !== null
    }
    gravou() {
        this.primeiraPendente = null
    }
    /** continua pendente e tenta de novo em NOVA_TENTATIVA_MS */
    falhou(agora: number) {
        this.primeiraPendente = agora
        this.ultimaMudanca = agora + NOVA_TENTATIVA_MS - ESPERA_MS
    }
    /** "gravar", quantos ms esperar, ou null (nada pendente) */
    decidir(agora: number, b: Bloqueios): "gravar" | number | null {
        if (this.primeiraPendente === null) return null
        if (b.salvandoTudo || b.popupBloqueia || b.leveEmVoo) return 500
        const faltaEspera = this.ultimaMudanca + ESPERA_MS - agora
        const passouTeto = agora - this.primeiraPendente >= TETO_MS
        if (faltaEspera > 0 && !passouTeto) return faltaEspera
        const faltaQuieto = this.ultimoAoVivo + QUIETO_AO_VIVO_MS - agora
        if (faltaQuieto > 0 && !passouTeto) return faltaQuieto
        return "gravar"
    }

    mudouPesada(agora: number) {
        this.ultimaMudancaPesada = agora
        if (this.primeiraPendentePesada === null) this.primeiraPendentePesada = agora
    }
    pesadaPendente() {
        return this.primeiraPendentePesada !== null
    }
    gravouPesada() {
        this.primeiraPendentePesada = null
    }
    falhouPesada(agora: number) {
        this.primeiraPendentePesada = agora
        this.ultimaMudancaPesada = agora + NOVA_TENTATIVA_MS - ESPERA_MS
    }
    /**
     * pesadas: 3 s depois da ultima mudanca (teto de 30 s, como as leves) E 10 s sem slide novo; passado TETO_PESADO_MS desde a
     * primeira pendente, o quieto cai para QUIETO_AO_VIVO_MS (mas nunca zero: nunca grava no instante de um slide)
     */
    decidirPesadas(agora: number, b: Bloqueios): "gravar" | number | null {
        if (this.primeiraPendentePesada === null) return null
        if (b.salvandoTudo || b.popupBloqueia || b.leveEmVoo) return 500
        const faltaEspera = this.ultimaMudancaPesada + ESPERA_MS - agora
        if (faltaEspera > 0 && agora - this.primeiraPendentePesada < TETO_MS) return faltaEspera
        const quieto = agora - this.primeiraPendentePesada >= TETO_PESADO_MS ? QUIETO_AO_VIVO_MS : QUIETO_PESADO_MS
        const faltaQuieto = this.ultimoAoVivo + quieto - agora
        if (faltaQuieto > 0) return faltaQuieto
        return "gravar"
    }
}

/** chaves cuja assinatura difere da gravada; assinatura null (nao deu para ler) nunca grava */
export function chavesParaGravar(atuais: Record<string, string | null>, gravadas: Record<string, string | null | undefined>): string[] {
    return Object.keys(atuais).filter((k) => atuais[k] !== null && atuais[k] !== gravadas[k])
}

/** o save completo segura a leve so ate TETO_ESPERA_SAVE_MS (guarda desde quando o viu em voo) */
export class EsperaDoSaveCompleto {
    private desde: number | null = null
    bloqueia(emVoo: boolean, agora: number): boolean {
        if (!emVoo) {
            this.desde = null
            return false
        }
        if (this.desde === null) this.desde = agora
        return agora - this.desde < TETO_ESPERA_SAVE_MS
    }
}

/** A4: avisa UMA vez por trava quando o save completo fica em voo mais de SAVE_TRAVADO_MS */
export class VigiaDoSaveTravado {
    private desde: number | null = null
    private avisou = false
    passo(emVoo: boolean, agora: number): "nada" | "travou" {
        if (!emVoo) {
            this.desde = null
            this.avisou = false
            return "nada"
        }
        if (this.desde === null) this.desde = agora
        if (!this.avisou && agora - this.desde > SAVE_TRAVADO_MS) {
            this.avisou = true
            return "travou"
        }
        return "nada"
    }
}

export type Falha = { chave: string; arquivo: string; erro: string }

/** estado das falhas por chave depois de um SAVE2: chave mandada e sem falha sai; falha nova entra ou troca */
export function atualizarFalhas(atual: Record<string, Falha>, mandadas: string[], falhas: Falha[]): Record<string, Falha> {
    const r: Record<string, Falha> = { ...atual }
    const comFalha = new Set(falhas.map((f) => f.chave))
    for (const k of mandadas) if (!comFalha.has(k)) delete r[k]
    for (const f of falhas) r[f.chave] = f
    return r
}

export const NOMES: Record<string, string> = {
    TEMPLATES: "os modelos",
    SYNCED_SETTINGS: "as configurações (estilos, Bíblia)",
    SETTINGS: "as configurações do programa (saídas, Visual)",
    PROJECTS: "os roteiros",
    STAGE: "os modelos de retorno",
    THEMES: "os temas",
    OVERLAYS: "as sobreposições",
    EVENTS: "a agenda",
    MEDIA: "os ajustes de mídia",
    HISTORY: "o histórico de desfazer",
    CACHE: "o cache",
    USAGE: "o registro de uso",
    DRIVE_API_KEY: "a chave do Drive",
    SHOWS: "a lista de músicas",
    SHOW: "a música",
    geral: "os dados"
}

function juntarComE(partes: string[]): string {
    if (partes.length <= 1) return partes[0] || ""
    return partes.slice(0, -1).join(", ") + " e " + partes[partes.length - 1]
}

/**
 * "Não consegui gravar os modelos (templates.json). O arquivo pode estar preso pelo OneDrive ou pelo antivírus. As mudanças estão só na
 * memória: não feche o programa e tente Salvar (Ctrl+S) de novo." Várias: "...gravar os modelos (templates.json) e os roteiros (projects.json)..."
 */
export function textoDaFalhaDeGravacao(falhas: Falha[]): string {
    if (!falhas.length) return ""
    const partes = falhas.map((f) => {
        const nome = NOMES[f.chave] || "um arquivo de dados"
        return f.arquivo ? `${nome} (${f.arquivo})` : nome
    })
    const soGeral = falhas.every((f) => f.chave === "geral")
    const motivo = soGeral ? " (erro inesperado)." : ". O arquivo pode estar preso pelo OneDrive ou pelo antivírus."
    return `Não consegui gravar ${juntarComE(partes)}${motivo} As mudanças estão só na memória: não feche o programa e tente Salvar (Ctrl+S) de novo.`
}

// ---------------------------------------------------------------------------------------------------------------------------------
// salvar logo ampliado (leva 32): musicas, lista de musicas, estrutura de variaveis/timers. Toda decisao compara ASSINATURA, nunca so o
// `modified`: ir ao ar sobe `timestamps.modified` (updateOut -> _show().set("timestamps.used")), e isso nao pode gravar nada.

/** a musica sem `timestamps` (used/modified mudam ao ir ao ar); null se nao der para ler */
export function assinaturaDaMusica(show: any): string | null {
    if (!show || typeof show !== "object") return null
    try {
        const { timestamps: _t, ...resto } = show
        return JSON.stringify(resto)
    } catch {
        return null
    }
}

export type BaseDaMusica = { modified: number; assinatura: string | null }
export type MusicasParaGravar = {
    /** ids que vao a leve (conteudo mudou de verdade, ou musica apagada pela leve que voltou ao cache) */
    mandar: string[]
    /** a assinatura de cada uma das `mandar` (para a base, na resposta) */
    assinaturas: Record<string, string | null>
    /** o `modified` subiu, mas o conteudo e o mesmo (ir ao ar): so atualiza a base */
    soAtualizarBase: [string, number][]
}
/**
 * candidatas = `modified` maior que o da base; decide pela assinatura sem `timestamps`. Musica sem base fica de fora (a base e tirada na
 * 1a vez que ela aparece no cache). Id em `apagadasPelaLeve` que esta no cache vai a forca (o desfazer de um apagar).
 */
export function musicasParaGravar(cache: Record<string, any> | null | undefined, base: Record<string, BaseDaMusica>, apagadasPelaLeve: Set<string> = new Set()): MusicasParaGravar {
    const r: MusicasParaGravar = { mandar: [], assinaturas: {}, soAtualizarBase: [] }
    for (const [id, show] of Object.entries(cache || {})) {
        if (!show) continue
        const modified = Number(show.timestamps?.modified) || 0
        if (apagadasPelaLeve.has(id)) {
            r.mandar.push(id)
            r.assinaturas[id] = assinaturaDaMusica(show)
            continue
        }
        const b = base[id]
        if (!b || modified <= b.modified) continue
        const a = assinaturaDaMusica(show)
        if (a === null) continue
        if (a === b.assinatura) r.soAtualizarBase.push([id, modified])
        else {
            r.mandar.push(id)
            r.assinaturas[id] = a
        }
    }
    return r
}

/** a lista de musicas (shows.json) sem `timestamps` de cada entrada; null se nao der para ler */
export function assinaturaDaListaDeMusicas(shows: Record<string, any> | null | undefined): string | null {
    if (!shows || typeof shows !== "object") return null
    try {
        const limpo: Record<string, any> = {}
        for (const id of Object.keys(shows)) {
            const v = shows[id]
            if (v && typeof v === "object") {
                const { timestamps: _t, ...resto } = v
                limpo[id] = resto
            } else limpo[id] = v
        }
        return JSON.stringify(limpo)
    } catch {
        return null
    }
}

/** campos que mudam ao vivo (Sirvo, mensagem de palco, numero aleatorio, API): fora da assinatura de estrutura */
export const CAMPOS_AO_VIVO_DAS_VARIAVEIS = ["number", "text", "enabled", "setLog", "setName", "activeTextSet"]
/** `start`/`end` dos timers mudam por API (editTimer, Companion) */
export const CAMPOS_AO_VIVO_DOS_TIMERS = [...CAMPOS_AO_VIVO_DAS_VARIAVEIS, "start", "end"]
const TIMERS_AO_VIVO = ["sirvo_live", "pco_live"]

function semCampos(lista: Record<string, any> | null | undefined, fora: string[], pular: (id: string, v: any) => boolean) {
    const r: Record<string, any> = {}
    for (const id of Object.keys(lista || {}).sort()) {
        const v = (lista as any)[id]
        if (pular(id, v)) continue
        if (!v || typeof v !== "object") {
            r[id] = v
            continue
        }
        const c: Record<string, any> = {}
        for (const k of Object.keys(v).sort()) if (!fora.includes(k)) c[k] = v[k]
        r[id] = c
    }
    return r
}
/**
 * a ESTRUTURA de variaveis e timers (criar, renomear, configurar, apagar): sem ids `sirvo_*`, sem timers `sirvo_live`/`pco_live` e sem os
 * campos ao vivo (A1 continua: o valor que o Sirvo, a mensagem de palco e o numero aleatorio mudam nao grava)
 */
export function assinaturaDeEstrutura(variables: Record<string, any> | null | undefined, timers: Record<string, any> | null | undefined): string | null {
    try {
        const doSirvo = (id: string) => id.startsWith("sirvo_")
        const v = semCampos(variables, CAMPOS_AO_VIVO_DAS_VARIAVEIS, (id) => doSirvo(id))
        const t = semCampos(timers, CAMPOS_AO_VIVO_DOS_TIMERS, (id, x) => doSirvo(id) || TIMERS_AO_VIVO.includes(x?.type))
        return JSON.stringify({ v, t })
    } catch {
        return null
    }
}

/** obsData sem `connected` (muda sozinho: obsTalk.ts) */
export function semConectado(obsData: any): any {
    if (!obsData || typeof obsData !== "object") return obsData
    const { connected: _c, ...resto } = obsData
    return resto
}

export type Renomeado = { id: string; name: string; oldName: string }
/**
 * renomear que falhou volta a loja JUNTANDO por id: se a loja ja tem o mesmo id (o operador renomeou de novo), fica o `name` da loja e o
 * `oldName` do que falhou (A->B falhou + B->C novo = A->C); senao entra o que falhou
 */
export function devolverRenomeados(loja: Renomeado[] | null | undefined, falhos: Renomeado[] | null | undefined): Renomeado[] {
    const r = [...(loja || [])]
    for (const f of falhos || []) {
        const i = r.findIndex((x) => x.id === f.id)
        if (i >= 0) r[i] = { id: f.id, name: r[i].name, oldName: f.oldName }
        else r.push(f)
    }
    return r
}

/** B2: as musicas renomeadas que estao no cache vao junto na leve (renomear pela biblioteca nao sobe o `modified`) */
export function musicasDoRenomear(renomear: Renomeado[] | null | undefined, cache: Record<string, any> | null | undefined): string[] {
    const c = cache || {}
    return [...new Set((renomear || []).map((r) => r.id).filter((id) => !!c[id]))]
}

/** B5: renomear que falha tantas vezes seguidas aparece na linha de avisos */
export const TENTATIVAS_DO_RENOMEAR = 3

export function textoDoRenomearQueFalhou(r: Renomeado, erro: string): string {
    const de = r.oldName || r.id
    const para = r.name || r.id
    if (erro === "outro_id") return `Não consegui renomear a música “${de}” para “${para}”: já existe outra música com esse nome. Escolha outro nome.`
    return `Não consegui renomear a música “${de}” para “${para}”. O arquivo pode estar preso pelo OneDrive ou pelo antivírus; tento de novo sozinho.`
}
