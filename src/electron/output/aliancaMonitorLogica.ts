// Cabine 6 ("aprovo monitor-desconectado", 23/nov): para ONDE vai a janela de uma saida. Puro (sem Electron), testado em aliancaMonitorLogica.test.ts.
// Desenho: docs/passagem/referencia/desenho-monitor-desconectado.md
//   1. `screen` salvo                     -> o monitor inteiro; monitor ausente = DESCONECTADO (antes caia calado nas coordenadas soltas)
//   2. sem `screen`, com `aliancaMonitor` -> tamanho proprio DENTRO do monitor (x = monitor.x + dx); monitor ausente = DESCONECTADO
//   3. sem nenhum dos dois                -> config antiga: as coordenadas soltas de sempre ("antigo"; quem chama avisa para escolher o monitor)
import type { AliancaMonitor } from "../../types/aliancaMonitorCanais"

export type Retangulo = { x: number; y: number; width: number; height: number }
export type Monitor = { id: string | number; label?: string; bounds: Retangulo; scaleFactor?: number }
export type SaidaNoMonitor = { screen?: string | null; aliancaMonitor?: AliancaMonitor | null; bounds?: Partial<Retangulo> | null }

export type Destino = { tipo: "monitor-inteiro"; bounds: Retangulo; monitor: Monitor; peloNome?: true } | { tipo: "dentro-do-monitor"; bounds: Retangulo; monitor: Monitor; escalaMudou: boolean; peloNome?: true } | { tipo: "desconectado"; monitor: string } | { tipo: "antigo" }

const temScreen = (s: SaidaNoMonitor) => s.screen !== null && s.screen !== undefined && s.screen !== ""

export type CarimboSalvo = { aliancaMonitor?: { id: string | number; nome?: string } | null; invisible?: boolean; enabled?: boolean }
/** salvas: os carimbos das saidas com janela e habilitadas; cabine: o monitor da janela principal; semNome: avaliacao de display-removed */
export type ComoAchar = { salvas?: CarimboSalvo[]; cabine?: string | null; semNome?: boolean }

/**
 * leva G (G9): o Windows troca o `Display.id` ao reiniciar (8/dez) e o nome (`Display.label`) fica. Acha pelo numero; senao pelo nome, so se:
 * nome nao vazio e nao generico; um so monitor ligado com o nome; nao e a cabine; a avaliacao nao vem de um monitor que acabou de sair
 * (`semNome`: ai sem o numero e DESCONECTADO, para nao ir para o vizinho igual); e nenhuma outra saida com janela tem carimbo do mesmo nome
 * num numero que EXISTE agora e e outro monitor. Numero que nao existe mais nao prova outro aparelho (reinicios seguidos deixam numeros
 * velhos misturados no disco). Nunca por posicao.
 */
export function acharMonitor(numero: string, nome: string | undefined, monitores: Monitor[], como: ComoAchar = {}): { monitor: Monitor; peloNome: boolean } | null {
    const m = monitores.find((d) => String(d.id) === numero)
    if (m) {
        // leva J (B4/B3 da 2a critica): o numero salvo virou o da CABINE e os dois nomes (validos) provam outro aparelho -> tenta o nome; so
        // troca se o nome ACHAR outro monitor. Nome que nao acha (generico, dois iguais, display-removed) fica no numero: nunca desconectado.
        const cabine = como.cabine !== undefined && como.cabine !== null ? String(como.cabine) : null
        if (cabine !== null && String(m.id) === cabine && nomeValido(nome) && nomeValido(m.label) && nome !== m.label) {
            const p = peloNome(nome!, monitores, como, numero)
            if (p) return { monitor: p, peloNome: true }
        }
        return { monitor: m, peloNome: false }
    }
    if (!nomeValido(nome)) return null
    const p = peloNome(nome!, monitores, como)
    return p ? { monitor: p, peloNome: true } : null
}

/** nome de monitor que serve de prova: nao vazio e nao generico */
export function nomeValido(nome: string | undefined | null): boolean {
    return !!nome && !!nome.trim() && !/generic|gen[eé]ric|pnp|^default|^monitor$/i.test(nome.trim())
}

/** G9: o monitor pelo nome (um so, nao a cabine, nao display-removed, sem carimbo de outra saida num numero que existe). `ignorar`: o numero
 * em questao (na queda da leva J o proprio carimbo da saida aponta para ele, e ele existe: nao e prova de outro aparelho) */
function peloNome(nome: string, monitores: Monitor[], como: ComoAchar, ignorar?: string): Monitor | null {
    if (como.semNome) return null
    const iguais = monitores.filter((d) => d.label === nome)
    if (iguais.length !== 1 || (como.cabine !== undefined && como.cabine !== null && String(iguais[0].id) === String(como.cabine))) return null
    const ids = monitores.map((d) => String(d.id))
    const outro = (como.salvas || []).some((s) => !s.invisible && s.enabled !== false && s.aliancaMonitor?.nome === nome && String(s.aliancaMonitor.id) !== String(iguais[0].id) && String(s.aliancaMonitor.id) !== ignorar && ids.includes(String(s.aliancaMonitor.id)))
    return outro ? null : iguais[0]
}

export function destinoDaSaida(s: SaidaNoMonitor, monitores: Monitor[], como: ComoAchar = {}): Destino {
    if (temScreen(s)) {
        const nome = s.aliancaMonitor && String(s.aliancaMonitor.id) === String(s.screen) ? s.aliancaMonitor.nome : ""
        const a = acharMonitor(String(s.screen), nome, monitores, como)
        if (!a) return { tipo: "desconectado", monitor: nome || String(s.screen) }
        return { tipo: "monitor-inteiro", bounds: { ...a.monitor.bounds }, monitor: a.monitor, ...(a.peloNome ? { peloNome: true as const } : {}) }
    }

    const am = s.aliancaMonitor
    if (am && am.id !== undefined && am.id !== null && String(am.id) !== "") {
        const a = acharMonitor(String(am.id), am.nome, monitores, como)
        if (!a) return { tipo: "desconectado", monitor: am.nome || String(am.id) }
        const m = a.monitor
        const width = Number(s.bounds?.width) || m.bounds.width
        const height = Number(s.bounds?.height) || m.bounds.height
        const escalaMudou = am.escala !== undefined && m.scaleFactor !== undefined && am.escala !== m.scaleFactor
        return { tipo: "dentro-do-monitor", bounds: { x: m.bounds.x + (Number(am.dx) || 0), y: m.bounds.y + (Number(am.dy) || 0), width, height }, monitor: m, escalaMudou, ...(a.peloNome ? { peloNome: true as const } : {}) }
    }

    return { tipo: "antigo" }
}

/**
 * o monitor de uma janela posta pelo operador. Leva J (revisao M2): a MESMA regra da recusa da cabine (monitorDosBounds: o CENTRO, senao mais da
 * metade da area), para o carimbo nunca cair num monitor que a recusa nao olhou. dx/dy relativos a esse monitor (podem ser negativos: x 1900
 * com o projetor em 1920 = projetor, dx -20). null = em monitor nenhum (valor digitado a mao fora das telas): nao carimba.
 */
export function monitorDaJanela(b: Retangulo, monitores: Monitor[]): AliancaMonitor | null {
    const m = monitorDosBounds(b, monitores)
    if (!m) return null
    return { id: String(m.id), nome: m.label || "", dx: b.x - m.bounds.x, dy: b.y - m.bounds.y, ...(m.scaleFactor !== undefined ? { escala: m.scaleFactor } : {}) }
}

/** o monitor inteiro escolhido no mapa / em "Tela de saida": o carimbo dele (dx/dy 0) */
export function carimboDoMonitorInteiro(m: Monitor): AliancaMonitor {
    return { id: String(m.id), nome: m.label || "", dx: 0, dy: 0, ...(m.scaleFactor !== undefined ? { escala: m.scaleFactor } : {}) }
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Leva J (14/dez), frente TELAS: a regra da cabine. Desenho: scratchpad desenho_leva-j-telas-v2 + criticas. A regra vale no GESTO que escolhe
// ou move uma saida (recusa antes de gravar); fora dele (toggle, partida, principal que foi parar no monitor do telao) o telao fica no ar com
// aviso. Saida `invisible` (so NDI/captura) nunca e tocada.

const area = (a: Retangulo, b: Retangulo) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
const contem = (m: Monitor, p: { x: number; y: number }) => p.x >= m.bounds.x && p.x < m.bounds.x + m.bounds.width && p.y >= m.bounds.y && p.y < m.bounds.y + m.bounds.height

/**
 * o monitor da cabine: o de MAIOR area em comum com a janela principal (a conta do `screen.getDisplayMatching`). Fora de todos: o mais perto
 * do centro (`dentro: false`, para quem chama poder preferir a ultima cabine boa no instante do display-removed). Sem janela: null.
 * Minimizada: quem chama passa `getNormalBounds()` (no Windows o `getBounds()` da minimizada da -32000).
 */
export function monitorDaCabine(principal: Retangulo | null | undefined, monitores: Monitor[]): { id: string; dentro: boolean } | null {
    if (!principal || !monitores.length) return null
    let melhor: Monitor | null = null
    let maior = 0
    for (const m of monitores) {
        const a = area(principal, m.bounds)
        if (a > maior) ((maior = a), (melhor = m))
    }
    if (melhor) return { id: String(melhor.id), dentro: true }
    const c = { x: principal.x + principal.width / 2, y: principal.y + principal.height / 2 }
    const dist = (m: Monitor) => {
        const dx = Math.max(m.bounds.x - c.x, 0, c.x - (m.bounds.x + m.bounds.width))
        const dy = Math.max(m.bounds.y - c.y, 0, c.y - (m.bounds.y + m.bounds.height))
        return dx * dx + dy * dy
    }
    const perto = [...monitores].sort((a, b) => dist(a) - dist(b))[0]
    return { id: String(perto.id), dentro: false }
}

/** onde a saida esta: o monitor achado (monitor inteiro / tamanho proprio) ou so `bounds` soltos (config antiga, valores digitados, arrasto) */
export type AlvoDaSaida = { monitorId: string | number } | { bounds: Retangulo }

/** o monitor de `bounds` soltos: o que contem o CENTRO; sem centro em nenhum, o que tem mais da metade da area; senao nenhum */
export function monitorDosBounds(b: Retangulo, monitores: Monitor[]): Monitor | null {
    const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    const peloCentro = monitores.find((m) => contem(m, c))
    if (peloCentro) return peloCentro
    const total = Math.max(1, b.width * b.height)
    return monitores.find((m) => area(b, m.bounds) / total > 0.5) || null
}

/**
 * a saida esta no monitor da cabine? Monitor achado: compara o ID (nunca a geometria: com escalas diferentes os retangulos DIP de vizinhos se
 * sobrepoem). Bounds soltos: o monitor do centro (ou de > 50 % da area). Cabine desconhecida: false (quem RECUSA trata o "nao sei" a parte).
 */
export function estaNaCabine(alvo: AlvoDaSaida, monitores: Monitor[], cabine: string | null | undefined): boolean {
    if (cabine === null || cabine === undefined || cabine === "") return false
    if ("monitorId" in alvo) return String(alvo.monitorId) === String(cabine)
    const m = monitorDosBounds(alvo.bounds, monitores)
    return !!m && String(m.id) === String(cabine)
}

/** o alvo de um destino calculado (null = desconectado: a janela nem aparece) */
export function alvoDoDestino(d: Destino, bounds?: Partial<Retangulo> | null): AlvoDaSaida | null {
    if (d.tipo === "monitor-inteiro" || d.tipo === "dentro-do-monitor") return { monitorId: d.monitor.id }
    if (d.tipo === "antigo" && bounds && Number(bounds.width) > 0 && Number(bounds.height) > 0) return { bounds: { x: Number(bounds.x) || 0, y: Number(bounds.y) || 0, width: Number(bounds.width), height: Number(bounds.height) } }
    return null
}

/** porque uma saida no ar esta no monitor da cabine (o aviso): forcada > partida > principal (a cabine mudou para cima dela) > ligada */
export type MotivoCabine = "forcada" | "partida" | "principal" | "ligada"
export type OrigemExibicao = "gesto" | "toggle" | "partida" | "principal" | "reavaliar"

/**
 * a decisao unica da cabine. `gesto` (escolher/mover a saida: arrasto, alinhar) na cabine = RECUSA. Todo o resto MOSTRA (B1 da 2a critica:
 * Ctrl+O, a pilula, Companion e o menu nunca apagam o telao) e so diz o aviso. Saida invisible, desligada ou que nao cobre (alwaysOnTop
 * desligado: a janelinha de retorno de proposito, M8) = sem aviso. `anterior`: o motivo que ja vale (reavaliar nao troca "forcada" por outro).
 * Revisao M3 (decisao do coordenador): a janela que NAO fica por cima segue f70b32a tambem no gesto (arrasto, alinhar, Escolher tela, Avancado,
 * Valores manuais aceitam a cabine); so o mapa de Telas e saidas a recusa (aliancaSaidasLogica.recusaDaCabine com `mapa`).
 */
export function decidirExibicao(e: { origem: OrigemExibicao; naCabine: boolean; forcadaPeloOperador?: boolean; invisible?: boolean; ligada?: boolean; sempreNoTopo?: boolean; anterior?: MotivoCabine | null }): { mostrar: boolean; aviso: MotivoCabine | null } {
    if (e.invisible || e.ligada === false) return { mostrar: true, aviso: null }
    if (!e.naCabine) return { mostrar: true, aviso: null }
    if (e.sempreNoTopo === false) return { mostrar: true, aviso: null }
    if (e.origem === "gesto") return { mostrar: false, aviso: null }
    if (e.forcadaPeloOperador) return { mostrar: true, aviso: "forcada" }
    if (e.origem === "partida") return { mostrar: true, aviso: "partida" }
    if (e.anterior) return { mostrar: true, aviso: e.anterior }
    if (e.origem === "principal") return { mostrar: true, aviso: "principal" }
    return { mostrar: true, aviso: "ligada" }
}

/**
 * B3 (1a critica): a ordem do `reavaliar`. Decide antes, posiciona, e so MOSTRA o que ele mesmo escondeu (desconectada que voltou). Nunca
 * mostra uma janela que o toggle deixou escondida ou uma desligada; nunca esconde por causa da cabine.
 */
export function planoDoReavaliar(e: { ligada: boolean; invisible: boolean; destino: Destino["tipo"]; estavaDesconectada: boolean; visivel: boolean; mesmoLugar: boolean; temBoundsAntigos: boolean }): { posicionar: boolean; mostrar: boolean; esconder: boolean } {
    const nada = { posicionar: false, mostrar: false, esconder: false }
    if (!e.ligada || e.invisible) return nada
    if (e.destino === "desconectado") return { ...nada, esconder: e.visivel }
    if (e.destino === "antigo") return e.estavaDesconectada && e.temBoundsAntigos ? { posicionar: true, mostrar: true, esconder: false } : nada
    return { posicionar: !e.mesmoLugar, mostrar: e.estavaDesconectada, esconder: false }
}

/** o aviso que vai para a janela principal: "na-cabine-<motivo>" ao entrar/trocar de motivo; "voltou" (no ar, fora da cabine) / "fim" (desligada) ao sair */
export type MensagemCabine = `na-cabine-${MotivoCabine}` | "na-cabine-voltou" | "na-cabine-fim"

/**
 * revisao M5: o `avaliarCabine` do processo principal, puro. `noAr` = a saida ligada vai aparecer (toggle) ou ja esta visivel. Devolve o motivo
 * que passa a valer e a mensagem a mandar (null = nada mudou: nao repete o aviso).
 */
export function planoDaCabine(e: { origem: OrigemExibicao; noAr: boolean; naCabine: boolean; forcada: boolean; invisible: boolean; sempreNoTopo: boolean; anterior: MotivoCabine | null }): { aviso: MotivoCabine | null; mensagem: MensagemCabine | null } {
    const dec = decidirExibicao({ origem: e.origem, naCabine: e.noAr && e.naCabine, forcadaPeloOperador: e.forcada, invisible: e.invisible, ligada: e.noAr, sempreNoTopo: e.sempreNoTopo, anterior: e.anterior })
    if (dec.aviso) return { aviso: dec.aviso, mensagem: e.anterior === dec.aviso ? null : `na-cabine-${dec.aviso}` }
    if (e.anterior) return { aviso: null, mensagem: e.noAr ? "na-cabine-voltou" : "na-cabine-fim" }
    return { aviso: null, mensagem: null }
}

/**
 * revisao M5: o `aoSoltar` (fim do arrasto de uma janela de saida), puro. Fora da cabine (ou janela que nao fica por cima: M3) = aceita e vira a
 * posicao boa. Na cabine = volta para o lugar do destino salvo (se ele nao for a cabine) ou para a ultima posicao boa; sem nenhum = fica, com o
 * aviso fixo da cabine (nunca esconde).
 */
export function planoDoSoltar(e: { naCabine: boolean; sempreNoTopo: boolean; destino: { bounds: Retangulo; naCabine: boolean } | null; boa: Retangulo | null }): { tipo: "aceita" } | { tipo: "volta"; bounds: Retangulo } | { tipo: "fica" } {
    if (decidirExibicao({ origem: "gesto", naCabine: e.naCabine, ligada: true, sempreNoTopo: e.sempreNoTopo }).mostrar) return { tipo: "aceita" }
    const volta = (e.destino && !e.destino.naCabine ? e.destino.bounds : null) || e.boa
    return volta ? { tipo: "volta", bounds: { ...volta } } : { tipo: "fica" }
}
