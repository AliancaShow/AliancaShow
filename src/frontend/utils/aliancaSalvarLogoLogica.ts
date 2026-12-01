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
 * chaves do SETTINGS que NAO disparam a gravacao leve, de proposito: estado de tela e coisas que nao sao `saveList` no FreeShow
 * (vao no save completo, como sempre). `outputs` e tratado a parte (so a configuracao das saidas conta, nunca o slide no ar).
 */
export const SETTINGS_FORA_DOS_GATILHOS = ["initialized", "activeProject", "showsPath", "dataPath", "lockedOverlays", "drawer", "drawerTabsData", "openedFolders", "outLocked", "sorted", "resized", "aliancaTela", "calendarAddShow", "metronome", "audioEffects", "eqPresets", "effectsLibrary", "timeline", "timecode", "obsData"] as const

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
