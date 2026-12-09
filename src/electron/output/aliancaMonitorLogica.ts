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
    if (m) return { monitor: m, peloNome: false }
    if (como.semNome || !nome || !nome.trim() || /generic|gen[eé]ric|pnp|^default|^monitor$/i.test(nome.trim())) return null
    const iguais = monitores.filter((d) => d.label === nome)
    if (iguais.length !== 1 || (como.cabine !== undefined && como.cabine !== null && String(iguais[0].id) === String(como.cabine))) return null
    const ids = monitores.map((d) => String(d.id))
    const outro = (como.salvas || []).some((s) => !s.invisible && s.enabled !== false && s.aliancaMonitor?.nome === nome && String(s.aliancaMonitor.id) !== String(iguais[0].id) && ids.includes(String(s.aliancaMonitor.id)))
    return outro ? null : { monitor: iguais[0], peloNome: true }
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
 * o monitor de uma janela posta pelo operador: o que contem o CANTO SUPERIOR ESQUERDO dela (o LED 896x320 cabe no canto do monitor; o centro
 * de uma janela grande pode cair no vizinho). null = o canto nao esta em monitor nenhum (valor digitado a mao fora das telas): nao carimba.
 */
export function monitorDaJanela(b: Retangulo, monitores: Monitor[]): AliancaMonitor | null {
    const m = monitores.find((d) => b.x >= d.bounds.x && b.y >= d.bounds.y && b.x < d.bounds.x + d.bounds.width && b.y < d.bounds.y + d.bounds.height)
    if (!m) return null
    return { id: String(m.id), nome: m.label || "", dx: b.x - m.bounds.x, dy: b.y - m.bounds.y, ...(m.scaleFactor !== undefined ? { escala: m.scaleFactor } : {}) }
}

/** o monitor inteiro escolhido no mapa / em "Tela de saida": o carimbo dele (dx/dy 0) */
export function carimboDoMonitorInteiro(m: Monitor): AliancaMonitor {
    return { id: String(m.id), nome: m.label || "", dx: 0, dy: 0, ...(m.scaleFactor !== undefined ? { escala: m.scaleFactor } : {}) }
}
