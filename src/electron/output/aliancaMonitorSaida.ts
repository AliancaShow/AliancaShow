// Cabine 6 ("aprovo monitor-desconectado", 23/nov): a saida presa ao MONITOR. Desenho: docs/passagem/referencia/desenho-monitor-desconectado.md
//   - registro por saida (screen, aliancaMonitor, tamanho, ligada): o processo principal guarda so uma copia feita na CRIACAO da janela e o
//     UPDATE_BOUNDS nao traz screen/aliancaMonitor (revisao cetica, achado 1). A janela principal manda cada mudanca por ALIANCA_MONITOR_REGISTRO.
//   - DESCONECTADO: o monitor da saida nao esta ligado. A janela fica ESCONDIDA, nada da configuracao muda, a saida continua ligada e o aviso
//     vermelho fica na linha de avisos. Quando o monitor volta (mesmo Display.id, ou o mesmo nome: G9), ela volta sozinha. Nunca vai para o monitor que ficou no lugar.
// Ligado por OutputVisibility (a unica mudanca no fecho). As funcoes de janela entram por `ligarMonitores` para nao criar ciclo de import.
// Leva J (14/dez), TELAS: a CABINE (o monitor da janela principal) tem uma fonte so, `cabineAtual()`, usada aqui, no canal ALIANCA_MONITOR_CABINE
// (a janela principal pergunta; nunca `window.screenX`) e no "Alinhar com a tela". A regra (aliancaMonitorLogica.decidirExibicao): gesto que
// escolhe/move uma saida para a cabine e recusado (arrasto: volta; alinhar: nao move); toggle, partida e a principal que foi parar no monitor do
// telao NUNCA escondem: o telao fica no ar com aviso fixo e o botao da barra de tarefas fica vermelho (sem piscar: revisao G1).
import { ipcMain, screen, type BrowserWindow, type IpcMainEvent, type Rectangle } from "electron"
import { getMainWindow, toApp } from ".."
import { OUTPUT } from "../../types/Channels"
import { ALIANCA_MONITOR_AVISO, ALIANCA_MONITOR_CABINE, ALIANCA_MONITOR_REGISTRO, type AliancaMonitor, type AvisoMonitor, type EstadoMonitor, type RegistroMonitor, type RespostaCabine } from "../../types/aliancaMonitorCanais"
import { alvoDoDestino, decidirExibicao, destinoDaSaida, estaNaCabine, monitorDaCabine, planoDaCabine, planoDoReavaliar, planoDoSoltar, type Destino, type Monitor, type MotivoCabine, type OrigemExibicao } from "./aliancaMonitorLogica"

type Registro = {
    nome: string
    screen: string | null
    aliancaMonitor: AliancaMonitor | null
    bounds: Rectangle | null
    invisible: boolean
    enabled: boolean
    alwaysOnTop: boolean
    /** o operador quer a janela no ar (TOGGLE_OUTPUTS com state true); desligar limpa, para nao voltar sozinha uma saida desligada */
    ligada: boolean
}

type Janelas = {
    janelaDe: (id: string) => BrowserWindow | null | undefined
    mostrar: (janela: BrowserWindow, acimaDasOutras: boolean) => void
    esconder: (janela: BrowserWindow) => void
    posicionar: (id: string, bounds: Rectangle) => void
}

const registros = new Map<string, Registro>()
/** saida -> nome do monitor que sumiu */
const desconectadas = new Map<string, string>()
/** leva G (G9): saida -> numero novo do monitor achado pelo nome (avisa a janela principal uma vez, para ela regravar o numero) */
const renumeradas = new Map<string, string>()
/** G9: saidas que perderam o monitor num display-removed: nao acham pelo nome ate um display-added ou o operador ligar de novo */
const perdidas = new Set<string>()
let janelas: Janelas | null = null

export function monitoresDoSistema(): Monitor[] {
    return screen.getAllDisplays().map((d) => ({ id: d.id, label: d.label, bounds: { ...d.bounds }, scaleFactor: d.scaleFactor }))
}

function avisar(outputId: string, estado: EstadoMonitor, monitor: string) {
    const nome = registros.get(outputId)?.nome || outputId
    const aviso: AvisoMonitor = { outputId, nome, estado, monitor, em: Date.now() }
    if (estado === "desconectado") console.error("[AliancaShow] saida", nome, "monitor desconectado:", monitor)
    else console.info("[AliancaShow] saida", nome, estado, monitor)
    toApp(ALIANCA_MONITOR_AVISO, aviso)
}

function registro(id: string): Registro {
    let r = registros.get(id)
    if (!r) {
        r = { nome: "", screen: null, aliancaMonitor: null, bounds: null, invisible: false, enabled: true, alwaysOnTop: true, ligada: false }
        registros.set(id, r)
    }
    return r
}

function aplicarDados(id: string, d: Partial<RegistroMonitor> & { name?: string }) {
    const r = registro(id)
    if (d.nome !== undefined || d.name !== undefined) r.nome = String(d.nome ?? d.name ?? "")
    if ("screen" in d) r.screen = d.screen === undefined || d.screen === "" ? null : (d.screen ?? null)
    if ("aliancaMonitor" in d) r.aliancaMonitor = d.aliancaMonitor || null
    if (d.bounds) r.bounds = { x: Number(d.bounds.x) || 0, y: Number(d.bounds.y) || 0, width: Number(d.bounds.width) || 0, height: Number(d.bounds.height) || 0 }
    if (d.invisible !== undefined) r.invisible = !!d.invisible
    if (d.enabled !== undefined) r.enabled = d.enabled !== false
    if (d.alwaysOnTop !== undefined) r.alwaysOnTop = d.alwaysOnTop !== false
}

/** leva J: a ultima cabine boa (a principal dentro de um monitor), valida por 1,5 s: no instante do display-removed a principal ainda esta nas
 * coordenadas velhas, fora de todos, e "o mais perto" pode ser o telao */
let ultimaCabine: { id: string; em: number } | null = null

/** A cabine: o monitor de maior area da janela principal (minimizada: os limites normais, nao os -32000). null = sem janela principal. */
export function cabineAtual(): string | null {
    const p = getMainWindow()
    if (!p || p.isDestroyed()) return null
    const monitores = monitoresDoSistema()
    const c = monitorDaCabine(p.isMinimized() ? p.getNormalBounds() : p.getBounds(), monitores)
    if (!c) return null
    if (c.dentro) {
        ultimaCabine = { id: c.id, em: Date.now() }
        return c.id
    }
    const u = ultimaCabine
    if (u && Date.now() - u.em < 1500 && monitores.some((m) => String(m.id) === u.id)) return u.id
    return c.id
}

const nomeDoMonitor = (id: string | null) => {
    const m = id === null ? null : monitoresDoSistema().find((d) => String(d.id) === id)
    return m ? m.label || "" : ""
}

/** o destino da saida pelo registro (o mais novo) */
export function destinoRegistrado(id: string, saida?: { screen?: string | null; aliancaMonitor?: AliancaMonitor | null; bounds?: Partial<Rectangle> | null }, semNome = perdidas.has(id)): Destino {
    const r = registros.get(id)
    const s = r ? { screen: r.screen, aliancaMonitor: r.aliancaMonitor, bounds: r.bounds || saida?.bounds } : saida || {}
    return destinoDaSaida(s, monitoresDoSistema(), { salvas: [...registros.values()], cabine: cabineAtual(), semNome })
}

/**
 * TOGGLE_OUTPUTS de uma saida com janela: guarda o que o operador mandou. `forcada` = o operador pediu "Forcar saida" (nao o cadeado: D1);
 * `partida` = o toggle automatico da partida. Nenhum dos dois esconde nada: so escolhem o aviso da cabine.
 */
export function aoAlternar(output: RegistroMonitor & { id?: string; name?: string; aliancaMonitor?: AliancaMonitor | null }, ligar: boolean, opcoes: { forcada?: boolean; partida?: boolean } = {}): Destino {
    const id = String(output.id || output.outputId || "")
    aplicarDados(id, { ...output, screen: output.screen ?? null, aliancaMonitor: output.aliancaMonitor ?? null })
    const r = registro(id)
    r.ligada = ligar && !r.invisible
    perdidas.delete(id)
    if (ligar && opcoes.forcada) forcadas.add(id)
    else forcadas.delete(id)
    if (!r.ligada) {
        if (desconectadas.delete(id)) avisar(id, "voltou", "desligada pelo operador")
        avaliarCabine(id, "toggle")
        return destinoRegistrado(id)
    }
    const d = destinoRegistrado(id)
    marcar(id, d)
    vigiarArrasto(id)
    avaliarCabine(id, opcoes.partida ? "partida" : "toggle", d, true)
    return d
}

/** liga/desliga o estado DESCONECTADO de uma saida e avisa so na mudanca */
function marcar(id: string, d: Destino) {
    if (d.tipo === "desconectado") {
        // leva J (M7/D7): com um monitor so (Win+P Duplicar, ou so um ligado) o texto ensina o Win+P; Forcar nao resolve
        if (desconectadas.get(id) !== d.monitor) avisar(id, monitoresDoSistema().length === 1 ? "desconectado-um-monitor" : "desconectado", d.monitor)
        desconectadas.set(id, d.monitor)
        return
    }
    const sumido = desconectadas.get(id)
    if (sumido !== undefined) {
        desconectadas.delete(id)
        avisar(id, "voltou", d.tipo === "antigo" ? sumido : d.monitor.label || String(d.monitor.id))
    }
    if (d.tipo !== "antigo" && d.peloNome && renumeradas.get(id) !== String(d.monitor.id)) {
        renumeradas.set(id, String(d.monitor.id))
        avisar(id, "renumerado", `${d.monitor.label} (numero novo ${d.monitor.id})`)
    }
    if (d.tipo === "dentro-do-monitor" && d.escalaMudou) avisar(id, "escala", d.monitor.label || String(d.monitor.id))
}

// ---- leva J: a saida no ar no monitor da cabine (estado proprio, separado de DESCONECTADO) ----
/** saida -> motivo do aviso (forcada / partida / principal / ligada) */
const naCabine = new Map<string, MotivoCabine>()
/** saidas ligadas com "Forcar saida" (limpo ao desligar, ligar sem forcar ou escolher outro monitor) */
const forcadas = new Set<string>()
/** a ultima posicao da janela FORA da cabine (para devolver um arrasto recusado) */
const boas = new Map<string, Rectangle>()

/** onde o destino poe a janela (para devolver um arrasto recusado): o monitor achado, ou os bounds soltos da config antiga. Revisao B6: nunca o
 * `getBounds()` da janela escondida, que ainda esta no lugar velho (pode ser a cabine) */
function boundsDoDestino(d: Destino, r: Registro | undefined): Rectangle | null {
    if (d.tipo === "monitor-inteiro" || d.tipo === "dentro-do-monitor") return { ...d.bounds }
    if (d.tipo === "antigo" && r?.bounds && r.bounds.width > 0 && r.bounds.height > 0) return { ...r.bounds }
    return null
}

/** reavalia o aviso da cabine de uma saida (a decisao: aliancaMonitorLogica.planoDaCabine). `vaiAparecer`: chamada no toggle, antes de mostrar */
function avaliarCabine(id: string, origem: OrigemExibicao, d?: Destino, vaiAparecer = false) {
    const r = registros.get(id)
    const janela = janelas?.janelaDe(id)
    const viva = !!janela && !janela.isDestroyed()
    const dest = r && r.ligada && !r.invisible ? d || destinoRegistrado(id) : null
    const alvo = dest ? alvoDoDestino(dest, r?.bounds) : null
    const noAr = !!alvo && (vaiAparecer || (viva && janela!.isVisible()))
    const cabine = cabineAtual()
    const naC = noAr && estaNaCabine(alvo!, monitoresDoSistema(), cabine)
    if (noAr && !naC && dest) {
        const b = boundsDoDestino(dest, r)
        if (b) boas.set(id, b)
    }
    const antes = naCabine.get(id) || null
    const plano = planoDaCabine({ origem, noAr, naCabine: naC, forcada: forcadas.has(id), invisible: !!r?.invisible, sempreNoTopo: r?.alwaysOnTop !== false, anterior: antes })
    if (plano.aviso) naCabine.set(id, plano.aviso)
    else naCabine.delete(id)
    if (plano.mensagem) avisar(id, plano.mensagem, plano.aviso ? nomeDoMonitor(cabine) : "")
    sinalNaBarra()
}

/**
 * M2 (2a critica): o aviso fica na janela TAPADA pelo telao; o botao da barra de tarefas fica VERMELHO (barra de progresso "erro") enquanto
 * houver saida na cabine. Revisao G1: sem `flashFrame`. No Windows o botao piscando faz a barra subir por cima da janela de tela cheia, e com o
 * monitor da cabine dormindo a barra esta NO PROJETOR: a igreja veria a barra do Windows em cima da letra.
 */
let sinalAceso = false
function sinalNaBarra() {
    const aceso = naCabine.size > 0
    if (aceso === sinalAceso) return
    const p = getMainWindow()
    if (!p || p.isDestroyed()) return
    sinalAceso = aceso
    try {
        if (aceso) p.setProgressBar(1, { mode: "error" })
        else p.setProgressBar(-1)
    } catch (err) {
        console.error("[AliancaShow] sinal da cabine na barra de tarefas falhou", err)
    }
}

/** G6: arrasto da janela de uma saida (so com mover liberado) que termina na cabine = recusado: volta para onde estava, e o store sabe */
const comArrasto = new WeakSet<BrowserWindow>()
function vigiarArrasto(id: string) {
    const j = janelas?.janelaDe(id)
    if (!j || j.isDestroyed() || comArrasto.has(j)) return
    comArrasto.add(j)
    j.on("moved", () => aoSoltar(id, j))
}

function aoSoltar(id: string, j: BrowserWindow) {
    const r = registros.get(id)
    if (!r || r.invisible || j.isDestroyed() || !janelas) return
    const b = j.getBounds()
    const cabine = cabineAtual()
    const monitores = monitoresDoSistema()
    const d = destinoRegistrado(id)
    const bd = boundsDoDestino(d, r)
    const alvo = alvoDoDestino(d, r.bounds)
    const plano = planoDoSoltar({
        naCabine: estaNaCabine({ bounds: b }, monitores, cabine),
        sempreNoTopo: r.alwaysOnTop !== false,
        destino: bd && alvo ? { bounds: bd, naCabine: estaNaCabine(alvo, monitores, cabine) } : null,
        boa: boas.get(id) || null
    })
    if (plano.tipo === "aceita") {
        boas.set(id, b)
        return
    }
    if (plano.tipo === "fica") {
        // nao ha lugar fora da cabine para devolver: fica, com o aviso fixo da cabine (nunca esconde)
        console.error("[AliancaShow] saida", r.nome || id, "arrastada para a cabine sem lugar anterior para voltar")
        avaliarCabine(id, "reavaliar")
        return
    }
    janelas.posicionar(id, plano.bounds)
    toApp(OUTPUT, { channel: "MOVE", data: { id, bounds: plano.bounds } })
    avisar(id, "arrasto-recusado", nomeDoMonitor(cabine))
}

/**
 * G5: "Alinhar com a tela" escolheu o monitor da cabine para esta saida? Entao nao alinha (nem screen, nem MOVE). Avisa so se a janela esta
 * VISIVEL (revisao B9: as desligadas escondidas na cabine so ficam onde estao, sem ruido na linha de avisos). A janela que nao fica por cima
 * alinha como em f70b32a (M3).
 */
export function alinharNaCabine(outputId: string, monitorId: string | number, visivel = true): boolean {
    const cabine = cabineAtual()
    const sempreNoTopo = registros.get(outputId)?.alwaysOnTop !== false
    if (decidirExibicao({ origem: "gesto", naCabine: estaNaCabine({ monitorId }, [], cabine), ligada: true, sempreNoTopo }).mostrar) return false
    if (visivel) avisar(outputId, "alinhar-recusado", nomeDoMonitor(cabine))
    return true
}

export const estaDesconectada = (id: string) => desconectadas.has(id)

/** reavalia uma saida ligada: esconde se o monitor sumiu; traz de volta (no lugar certo) se voltou. So MOSTRA o que ela mesma escondeu (B3) */
function reavaliar(id: string, saiu = false, origem: OrigemExibicao = "reavaliar") {
    const r = registros.get(id)
    if (!r || !r.ligada || r.invisible || !janelas) return
    const janela = janelas.janelaDe(id)
    if (!janela || janela.isDestroyed()) return
    vigiarArrasto(id)
    const estava = desconectadas.has(id)
    const d = destinoRegistrado(id, undefined, saiu || perdidas.has(id))
    if (d.tipo !== "desconectado") perdidas.delete(id)
    else if (saiu) perdidas.add(id)
    marcar(id, d)
    const alvo = d.tipo === "monitor-inteiro" || d.tipo === "dentro-do-monitor" ? d.bounds : d.tipo === "antigo" ? r.bounds : null
    const plano = planoDoReavaliar({ ligada: r.ligada, invisible: r.invisible, destino: d.tipo, estavaDesconectada: estava, visivel: janela.isVisible(), mesmoLugar: !alvo || JSON.stringify(janela.getBounds()) === JSON.stringify(alvo), temBoundsAntigos: !!r.bounds })
    if (plano.esconder) janelas.esconder(janela)
    if (plano.posicionar && alvo) janelas.posicionar(id, alvo)
    if (plano.mostrar) janelas.mostrar(janela, r.alwaysOnTop)
    avaliarCabine(id, origem, d)
}

function reavaliarTodas(saiu = false, origem: OrigemExibicao = "reavaliar") {
    registros.forEach((_r, id) => reavaliar(id, saiu, origem))
}

// canal da janela principal: registrado no CARREGAMENTO do modulo (antes do primeiro TOGGLE_OUTPUTS), para a primeira escolha nao se perder
ipcMain.on(ALIANCA_MONITOR_REGISTRO, (_e, dados: RegistroMonitor | RegistroMonitor[]) => {
    for (const d of Array.isArray(dados) ? dados : [dados]) {
        const id = String(d?.outputId || "")
        if (!id) continue
        const antes = registros.get(id)
        const lugarAntes = antes ? JSON.stringify([antes.screen, antes.aliancaMonitor?.id ?? null]) : null
        aplicarDados(id, d)
        const r = registro(id)
        // leva J (D2): "forcada" vale ate o operador escolher outro monitor
        if (lugarAntes !== null && lugarAntes !== JSON.stringify([r.screen, r.aliancaMonitor?.id ?? null])) forcadas.delete(id)
        if (d.enabled === false) {
            r.ligada = false
            forcadas.delete(id)
            if (desconectadas.delete(id)) avisar(id, "voltou", "saída desabilitada")
            avaliarCabine(id, "reavaliar")
            continue
        }
        // escolha nova do operador: vale na hora (revisao cetica, achado 2)
        reavaliar(id)
    }
})

// leva J (M2/D4 das criticas): a janela principal PERGUNTA a cabine (uma fonte so); responde ao remetente, como ALIANCA_FONTE_SAIDA
ipcMain.on(ALIANCA_MONITOR_CABINE, (e: IpcMainEvent, _dados: unknown, listenerId?: string) => {
    let resposta: RespostaCabine
    try {
        resposta = { cabine: cabineAtual(), telas: screen.getAllDisplays().map((d) => ({ id: d.id, label: d.label, internal: d.internal, bounds: { ...d.bounds }, scaleFactor: d.scaleFactor })) }
    } catch (err) {
        console.error("[AliancaShow] cabine: leitura dos monitores falhou", err)
        resposta = { cabine: null, telas: [] }
    }
    if (!e.sender.isDestroyed()) e.reply(ALIANCA_MONITOR_CABINE, resposta, listenerId)
})

let escutando = false
let principalVigiada = false
/** a janela principal mudou de lugar (arrasto, Win+Shift+seta, o Windows, maximizar, minimizar): so reavalia os AVISOS da cabine (B2: `move`, nao
 * `moved`, que so vem do arrasto). Nunca esconde saida e nunca move a principal. */
function vigiarPrincipal() {
    const p = getMainWindow()
    if (principalVigiada || !p || p.isDestroyed()) return
    principalVigiada = true
    let espera: NodeJS.Timeout | null = null
    const depois = () => {
        if (espera) clearTimeout(espera)
        espera = setTimeout(() => {
            espera = null
            registros.forEach((_r, id) => avaliarCabine(id, "principal"))
        }, 400)
    }
    for (const ev of ["move", "maximize", "unmaximize", "restore", "minimize"]) p.on(ev as "move", depois)
}

/** primeiro TOGGLE_OUTPUTS (o app ja esta pronto: `screen` so funciona depois do ready): funcoes de janela + escutadores de monitor proprios */
export function ligarMonitores(j: Janelas) {
    janelas = j
    vigiarPrincipal()
    if (escutando) return
    escutando = true
    // display-removed: esconde NA HORA (o Windows ja puxou o vizinho para o lugar do que sumiu)
    screen.on("display-removed", () => reavaliarTodas(true, "principal"))
    // added/metrics: depois da reposicao do OutputLifecycle (500/1000 ms), para nao brigar com ela
    screen.on("display-added", () => setTimeout(() => (perdidas.clear(), reavaliarTodas(false, "principal")), 1200))
    screen.on("display-metrics-changed", () => setTimeout(() => reavaliarTodas(false, "principal"), 700))
}
