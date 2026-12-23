// Configuracoes > Telas e saidas (C4): a parte pura do mapa das telas e da lista "Todas as saidas".
import { acharMonitor, estaNaCabine, type AlvoDaSaida } from "../../electron/output/aliancaMonitorLogica"

export type SaidaDoMapa = {
    enabled?: boolean
    name?: string
    screen?: string | null
    invisible?: boolean
    /** false = a janela nao fica por cima (retorno/palco de proposito num canto da cabine) */
    alwaysOnTop?: boolean
    stageOutput?: string
    ndi?: boolean
    blackmagic?: boolean
    webrtc?: boolean
    rtmp?: boolean
    ndiData?: { framerate?: string | number }
    bounds?: { x?: number; y?: number; width?: number; height?: number }
    /** cabine 6 ("aprovo monitor-desconectado"): o monitor de uma saida de tamanho proprio (o LED 896x320) */
    aliancaMonitor?: { id: string; nome?: string; dx?: number; dy?: number } | null
}
export type TelaDoSistema = { id: number | string; internal?: boolean; label?: string; bounds: { x: number; y: number; width: number; height: number } }

const temScreen = (s: SaidaDoMapa) => s.screen !== null && s.screen !== undefined && s.screen !== ""
const numeroSalvo = (s: SaidaDoMapa) => (temScreen(s) ? String(s.screen) : s.aliancaMonitor?.id ? String(s.aliancaMonitor.id) : null)
const nomeSalvo = (s: SaidaDoMapa, id: string) => (s.aliancaMonitor && String(s.aliancaMonitor.id) === id ? s.aliancaMonitor.nome : undefined)

/**
 * leva G (G9): o monitor ligado de um numero salvo, pelo numero ou pelo nome (o Windows troca o numero ao reiniciar). A MESMA regra do
 * processo principal (acharMonitor): o mapa nao diz "desconectado" para a saida que esta no ar. `saidas` = todas (o acharMonitor so olha as
 * com janela e habilitadas); `cabine` = o monitor da janela principal (nunca e achado pelo nome).
 */
function telaSalva(s: SaidaDoMapa, telas: TelaDoSistema[], saidas: { [id: string]: SaidaDoMapa }, cabine: string | null): TelaDoSistema | null {
    const id = numeroSalvo(s)
    if (id === null) return null
    const a = acharMonitor(id, nomeSalvo(s, id), telas, { salvas: Object.values(saidas), cabine })
    return a ? (a.monitor as TelaDoSistema) : null
}

/** o monitor que a saida diz ocupar (screen ou carimbo) nao esta ligado? (lista vazia = ainda lendo: nao acusa) */
export function monitorDesconectado(s: SaidaDoMapa, telas: TelaDoSistema[], saidas: { [id: string]: SaidaDoMapa } = {}, cabine: string | null = null): string | null {
    if (s.invisible || !telas.length) return null
    const id = numeroSalvo(s)
    if (id === null || telaSalva(s, telas, saidas, cabine)) return null
    return nomeSalvo(s, id) || "salvo"
}

/** a saida tem tamanho proprio, menor que a tela (o LED 896x320 num monitor 1024x768)? Mover pelo mapa mantem o tamanho, no canto da tela */
export function tamanhoProprio(s: SaidaDoMapa, tela: TelaDoSistema): boolean {
    const w = Number(s.bounds?.width) || 0
    const h = Number(s.bounds?.height) || 0
    return !temScreen(s) && w > 0 && h > 0 && w <= tela.bounds.width && h <= tela.bounds.height && (w < tela.bounds.width || h < tela.bounds.height)
}

/** ordem das telas como o sistema as mostra: a interna primeiro, depois da esquerda para a direita */
export function ordenarTelas<T extends TelaDoSistema>(telas: T[]): T[] {
    return [...telas].sort((a, b) => Number(!!b.internal) - Number(!!a.internal) || a.bounds.x - b.bounds.x)
}

/** numero (1, 2, 3...) da tela na ordem acima; 0 = a saida nao esta em tela nenhuma */
export function numeroDaTela(telas: TelaDoSistema[], s: SaidaDoMapa, saidas: { [id: string]: SaidaDoMapa } = {}, cabine: string | null = null): number {
    return ordenarTelas(telas).findIndex((t) => ocupaATela(s, t, telas, saidas, cabine)) + 1
}

/**
 * a saida e dona da tela? pelo id da tela; sem id, pelo monitor carimbado (o LED 896x320 ocupa o monitor dele sem cobri-lo inteiro: antes
 * aparecia "2 Livre"); sem os dois (saida antiga), pelos limites iguais (o mesmo casamento que o popup "Tela de saida" faz).
 * Com `telas` (todas as ligadas), o numero salvo tambem acha a tela pelo nome (G9).
 */
export function ocupaATela(s: SaidaDoMapa & { bounds?: { x?: number; y?: number; width?: number; height?: number } }, tela: TelaDoSistema, telas?: TelaDoSistema[], saidas: { [id: string]: SaidaDoMapa } = {}, cabine: string | null = null): boolean {
    if (telas && numeroSalvo(s) !== null) return String(telaSalva(s, telas, saidas, cabine)?.id ?? "") === String(tela.id)
    if (temScreen(s)) return String(s.screen) === String(tela.id)
    if (s.aliancaMonitor?.id) return String(s.aliancaMonitor.id) === String(tela.id)
    const b = s.bounds
    return !!b && b.x === tela.bounds.x && b.y === tela.bounds.y && b.width === tela.bounds.width && b.height === tela.bounds.height
}

/** o que a tela mostra no mapa: o nome da saida que a ocupa; sem saida, "Cabine" (tela interna) ou "Livre" */
export function rotuloDaTela(tela: TelaDoSistema, saidas: { [id: string]: SaidaDoMapa }, escolhida: string, telas?: TelaDoSistema[], cabine: string | null = null): { nome: string; ocupadaPelaEscolhida: boolean } {
    const donas = Object.entries(saidas).filter(([, s]) => s.enabled !== false && !s.invisible && ocupaATela(s, tela, telas, saidas, cabine))
    const minha = donas.find(([id]) => id === escolhida)
    if (minha) return { nome: minha[1].name || "Saída", ocupadaPelaEscolhida: true }
    if (donas.length) return { nome: donas[0][1].name || "Saída", ocupadaPelaEscolhida: false }
    const ehCabine = cabine !== null ? String(tela.id) === String(cabine) : !!tela.internal
    return { nome: ehCabine ? "Cabine" : "Livre", ocupadaPelaEscolhida: false }
}

/** a linha cinza de "Todas as saidas": "Monitor 2 + NDI", "só NDI · 1080p30", "Monitor 3 · palco “Palavra”" */
export function resumoDaSaida(s: SaidaDoMapa, telas: TelaDoSistema[], nomeDoPalco = "", saidas: { [id: string]: SaidaDoMapa } = {}, cabine: string | null = null): string {
    const redes = [s.ndi && "NDI", s.blackmagic && "Blackmagic", s.webrtc && "WebRTC", s.rtmp && "RTMP"].filter(Boolean) as string[]
    const n = numeroDaTela(telas, s, saidas, cabine)
    const sumido = monitorDesconectado(s, telas, saidas, cabine)
    const tam = s.bounds?.width && s.bounds?.height && !temScreen(s) && s.aliancaMonitor ? ` (${s.bounds.width}×${s.bounds.height})` : ""
    const janela = !s.invisible ? (sumido ? (sumido === "salvo" ? "monitor salvo desconectado" : `monitor ${sumido} desconectado`) : n ? `Monitor ${n}${tam}` : "janela") : ""
    const partes = [janela, ...redes].filter(Boolean)
    let base = partes.join(" + ")
    if (s.invisible && redes.length) {
        const h = s.bounds?.height || 1080
        const fps = s.ndiData?.framerate ? String(s.ndiData.framerate) : "30"
        base = `só ${redes.join(" + ")} · ${h}p${fps}`
    }
    if (nomeDoPalco) base += (base ? " · " : "") + `palco “${nomeDoPalco}”`
    return base || "desligada"
}

/** resumo de uma secao rara recolhida, para o cabecalho: "nenhuma placa encontrada", "desligado", "2 destinos" */
export function resumoDeRede(tipo: "blackmagic" | "rtmp" | "webrtc", s: { blackmagic?: boolean; rtmp?: boolean; webrtc?: boolean; blackmagicData?: { deviceId?: string; displayMode?: string }; rtmpData?: { destinations?: { url?: string }[] }; webrtcData?: { url?: string } }, placas = 0): string {
    if (tipo === "blackmagic") {
        if (!s.blackmagic) return placas ? `${placas} placa${placas > 1 ? "s" : ""} encontrada${placas > 1 ? "s" : ""}` : "nenhuma placa encontrada"
        return s.blackmagicData?.displayMode || (s.blackmagicData?.deviceId ? "placa escolhida" : "ligado")
    }
    if (tipo === "rtmp") {
        if (!s.rtmp) return "desligado"
        const n = (s.rtmpData?.destinations || []).filter((d) => d.url).length
        return n ? `${n} destino${n > 1 ? "s" : ""}` : "sem destino"
    }
    if (!s.webrtc) return "desligado"
    return s.webrtcData?.url ? "com endereço" : "sem endereço"
}

/** leva J: o processo principal nao disse a cabine (sem resposta, ou sem janela principal): o gesto e RECUSADO, nunca liberado */
export const TEXTO_CABINE_DESCONHECIDA = "Não deu para saber agora qual monitor é a cabine (onde está o AliançaShow). Tente de novo em um instante."

/**
 * leva J (TELAS): a recusa do GESTO que escolhe ou move uma saida para a cabine (mapa, Escolher tela, Avancado, Valores manuais). A regra e a de
 * aliancaMonitorLogica.estaNaCabine: monitor escolhido pelo id; bounds soltos pelo centro. `cabine` undefined/null = nao sei = recusa.
 * Saida so de rede (invisible) nunca e recusada (bounds 0,0 do NDI caem na cabine e nao tapam nada).
 * Revisao M3 (decisao do coordenador, a confirmar com o André): a janela que NAO fica por cima (alwaysOnTop false) segue f70b32a: so o MAPA a
 * recusa (`mapa: true`); Escolher tela, Avancado e Valores manuais aceitam a cabine para ela, e o processo principal nao avisa.
 */
export function recusaDaCabine(s: SaidaDoMapa, alvo: AlvoDaSaida, telas: TelaDoSistema[], cabine: string | null | undefined, como: { mapa?: boolean } = {}): string | null {
    if (s.invisible) return null
    if (s.alwaysOnTop === false && !como.mapa) return null
    if (cabine === undefined || cabine === null) return TEXTO_CABINE_DESCONHECIDA
    if (!estaNaCabine(alvo, telas, cabine)) return null
    const nome = s.name || "Esta saída"
    if (telas.length === 1) return `Só há um monitor ligado, e ele é a cabine (onde está o AliançaShow): “${nome}” taparia os controles. Ligue outro monitor (Win+P › Estender) ou use uma saída só NDI.`
    const n = ordenarTelas(telas).findIndex((t) => String(t.id) === String(cabine)) + 1
    return `O Monitor ${n} é a tela da cabine, onde está o AliançaShow. “${nome}” não pode ir para lá: taparia os controles. Escolha outro monitor.`
}

export type PodeMover = { ok: true } | { ok: false; motivo: string }

/** pode mover a saida `id` para a tela `tela`? Recusa dizendo o porque (nunca em silencio): cabine, tela ocupada, saida so de rede, posicao travada */
export function podeMover(id: string, saidas: { [id: string]: SaidaDoMapa & { boundsLocked?: boolean } }, tela: TelaDoSistema, telas: TelaDoSistema[], cabine: string | null): PodeMover {
    const s = saidas[id]
    if (!s) return { ok: false, motivo: "Escolha uma saída antes de mover." }
    const nome = s.name || "Esta saída"
    const n = ordenarTelas(telas).findIndex((t) => String(t.id) === String(tela.id)) + 1
    if (s.invisible) return { ok: false, motivo: `“${nome}” é só de rede (NDI, WebRTC, RTMP ou Blackmagic): não tem janela para mover.` }
    if (s.boundsLocked) return { ok: false, motivo: `“${nome}” está com a posição travada (cadeado em Tela de saída). Destrave antes de mover.` }
    if (ocupaATela(s, tela, telas, saidas, cabine)) return { ok: false, motivo: `“${nome}” já está no Monitor ${n}.` }
    const naCabine = cabine !== null ? recusaDaCabine(s, { monitorId: tela.id }, telas, cabine, { mapa: true }) : null
    if (naCabine) return { ok: false, motivo: naCabine }
    const dona = Object.entries(saidas).find(([oid, o]) => oid !== id && o.enabled !== false && !o.invisible && ocupaATela(o, tela, telas, saidas, cabine))
    if (dona) return { ok: false, motivo: `O Monitor ${n} já é de “${dona[1].name || "outra saída"}”. Mova aquela saída primeiro.` }
    return { ok: true }
}

type SaidaComConteudo = SaidaDoMapa & { out?: { [k: string]: any } | null }

/** a saida esta mostrando alguma coisa agora? (slide, fundo, overlay ou efeito; `refresh` e `transition` nao contam) */
function temConteudoNoAr(s: SaidaComConteudo): boolean {
    const o = s.out || {}
    return (["background", "slide", "effects", "overlays"] as const).some((k) => (Array.isArray(o[k]) ? o[k].length > 0 : !!o[k]))
}

/** "" desligada; "ligada" habilitada (verde); "ar" so quando a janela esta ligada E ha conteudo na saida (vermelho) */
export function estadoDaSaida(s: SaidaComConteudo, janelasLigadas: boolean): "" | "ligada" | "ar" {
    if (s.enabled === false) return ""
    return janelasLigadas && temConteudoNoAr(s) ? "ar" : "ligada"
}

/**
 * Leva 44: mexer na saida desta tela agora apareceria para alguem? Mais larga que "ar": o retorno nao guarda o que mostra em `out` (basta estar
 * ligado com as janelas), a tela sem janela (NDI) segue mandando com as janelas desligadas, e quem transmite pela internet esta sempre no ar.
 */
export function telaTrava(s: (SaidaComConteudo & { stageOutput?: any; rtmpData?: any; webrtcData?: any }) | null | undefined, janelasLigadas: boolean): boolean {
    if (!s || s.enabled === false) return false
    if (s.rtmpData?.streaming || s.webrtcData?.streaming) return true
    if (s.stageOutput) return janelasLigadas || !!s.invisible
    return (janelasLigadas || !!s.invisible) && temConteudoNoAr(s)
}
