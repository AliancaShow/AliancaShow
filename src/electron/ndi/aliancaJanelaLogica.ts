// Leva I1: achar de novo a janela de programa gravada no item do slide. Pura (sem electron). Testes: aliancaJanelaLogica.test.ts.
// Regra ESTRITA (Andre, 14/dez): nunca "parecida". Janela errada no telao (WhatsApp, e-mail) e pior que item vazio com aviso alto.
//   1. o `fonteId` gravado ainda existe E o icone bate E (o titulo bate OU esse hwnd ja foi confirmado nesta execucao do app): e ela.
//      Titulo mudado (aba do navegador, outro arquivo na mesma janela) so passa se o hwnd foi visto como ESTA janela nesta execucao:
//      depois de reiniciar o PC o numero do hwnd pode cair em outra janela do mesmo programa (revisao B, MEDIO-1) -> `reabriu`, pede clique.
//   2. senao, exatamente UMA janela com o mesmo titulo e o mesmo icone: e ela (o programa foi reaberto, hwnd novo).
//   3. senao: `nao_encontrada` (nenhuma) ou `ambigua` (mais de uma).
// Janelas do proprio AliancaShow (principal, saidas, auxiliares) nunca valem: `nossa`.

export type JanelaListada = { fonteId: string; name: string; icone: string }
export type JanelaSalva = { fonteId?: string; name?: string; icone?: string }
/**
 * `reabriu` (G1, decisao do Andre 14/dez): a janela salva fechou e outra com o mesmo titulo e icone abriu (hwnd novo). NAO vai ao ar
 * sozinha: `fonteId` fica null e `candidato` diz qual e; so o clique do operador na cabine troca o fonteId salvo no item.
 * So a MESMA janela (mesmo hwnd: restaurada de minimizada, regra 1) volta sozinha.
 */
export type Resolucao = { fonteId: string | null; motivo: "regra1" | "reabriu" | "nao_encontrada" | "ambigua" | "nossa"; candidato?: { fonteId: string; icone: string } }

/** o hwnd do id do desktopCapturer ("window:<hwnd>:<n>"). As nossas janelas voltam de getMediaSourceId com outro final (":1"), entao compara o hwnd */
export function hwndDoId(id: string | undefined): string {
    const partes = String(id || "").split(":")
    return partes[0] === "window" && partes[1] ? partes[1] : ""
}

export function ehNossa(fonteId: string | undefined, nossas: string[]): boolean {
    const h = hwndDoId(fonteId)
    return !!h && nossas.some((n) => hwndDoId(n) === h)
}

/**
 * uma promessa compartilhada e reusada por `ms` (MEDIO-2: o getSources trava o processo principal ~60 ms; todos os pedidos dentro
 * da janela de tempo dividem UMA chamada, e a chamada em voo tambem e dividida). Erro: nao guarda
 */
export function guardarPorUmTempo<T>(buscar: () => Promise<T>, ms: number, agora: () => number = Date.now): () => Promise<T> {
    let ultima: { p: Promise<T>; em: number } | null = null
    return () => {
        if (ultima && agora() - ultima.em < ms) return ultima.p
        const atual = { p: buscar(), em: agora() }
        ultima = atual
        atual.p.catch(() => {
            if (ultima === atual) ultima = null
        })
        return atual.p
    }
}

/** o DevTools do Electron (aberto em dev) nao esta em BrowserWindow.getAllWindows(): sai pelo titulo */
const DEVTOOLS = /^Developer Tools - /

/** a lista para o popup: sem as nossas (nem o DevTools) e sem titulo vazio */
export function filtrarJanelas<T extends { fonteId: string; name: string }>(lista: T[], nossas: string[]): T[] {
    return lista.filter((j) => !!String(j.name || "").trim() && !DEVTOOLS.test(j.name) && !ehNossa(j.fonteId, nossas))
}

/**
 * `confirmadas`: hwnds (fonteId) que o processo principal ja resolveu como a janela salva nesta execucao (titulo igual) ou que o operador
 * confirmou no botao "mostrar no telao"
 */
export function resolverJanela(salvo: JanelaSalva, lista: JanelaListada[], nossas: string[], confirmadas: ReadonlySet<string> = new Set()): Resolucao {
    if (ehNossa(salvo?.fonteId, nossas)) return { fonteId: null, motivo: "nossa" }
    const livres = filtrarJanelas(lista, nossas)
    const icone = salvo?.icone || ""
    const mesmoId = livres.find((j) => j.fonteId === salvo?.fonteId)
    // programa sem icone (B6): o icone vazio nao identifica nada. Regra 1 exige tambem o titulo igual; regra 2 nao vale
    if (mesmoId && mesmoId.icone === icone) {
        if (mesmoId.name === salvo?.name || (icone && confirmadas.has(mesmoId.fonteId))) return { fonteId: mesmoId.fonteId, motivo: "regra1" }
        // o mesmo hwnd com outro titulo, nunca visto como esta janela nesta execucao: pode ser hwnd herdado (MEDIO-1). Pede o clique
        if (icone) return { fonteId: null, motivo: "reabriu", candidato: { fonteId: mesmoId.fonteId, icone } }
    }
    if (!icone) return { fonteId: null, motivo: "nao_encontrada" }
    const iguais = livres.filter((j) => j.name === salvo?.name && j.icone === icone)
    if (iguais.length === 1) return { fonteId: null, motivo: "reabriu", candidato: { fonteId: iguais[0].fonteId, icone: iguais[0].icone } }
    return { fonteId: null, motivo: iguais.length > 1 ? "ambigua" : "nao_encontrada" }
}

/**
 * Leva J (14/dez), TELAS: a lista de Midia > Entradas > Telas e Janelas (getScreens). Telas: levam o `display_id` e a marca `cabine` (a tela do
 * AliancaShow: no telao ela mostraria a si mesma sem fim; a gaveta recusa). Janelas: SEM as nossas (antes o FreeShow acrescentava a principal e
 * as saidas: um clique punha o AliancaShow dentro dele mesmo).
 */
export type FonteDaGaveta = { name: string; id: string; display_id?: string; cabine?: boolean }
export function fontesDaGaveta(tipo: "window" | "screen", fontes: { id: string; name: string; display_id?: string }[], nossas: string[], cabine: string | null): FonteDaGaveta[] {
    if (tipo === "screen") return fontes.map((f) => ({ name: f.name, id: f.id, display_id: String(f.display_id ?? ""), cabine: cabine !== null && f.display_id !== undefined && f.display_id !== "" && String(f.display_id) === String(cabine) }))
    return fontes.filter((f) => !ehNossa(f.id, nossas) && !DEVTOOLS.test(f.name)).map((f) => ({ name: f.name, id: f.id }))
}
