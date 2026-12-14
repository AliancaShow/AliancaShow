// Leva I1: achar de novo a janela de programa gravada no item do slide. Pura (sem electron). Testes: aliancaJanelaLogica.test.ts.
// Regra ESTRITA (Andre, 14/dez): nunca "parecida". Janela errada no telao (WhatsApp, e-mail) e pior que item vazio com aviso alto.
//   1. o `fonteId` gravado ainda existe E o icone bate: e ela (mesmo com titulo mudado, ex.: aba do navegador). O icone protege contra
//      hwnd reaproveitado por outro programa.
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

/** o DevTools do Electron (aberto em dev) nao esta em BrowserWindow.getAllWindows(): sai pelo titulo */
const DEVTOOLS = /^Developer Tools - /

/** a lista para o popup: sem as nossas (nem o DevTools) e sem titulo vazio */
export function filtrarJanelas<T extends { fonteId: string; name: string }>(lista: T[], nossas: string[]): T[] {
    return lista.filter((j) => !!String(j.name || "").trim() && !DEVTOOLS.test(j.name) && !ehNossa(j.fonteId, nossas))
}

export function resolverJanela(salvo: JanelaSalva, lista: JanelaListada[], nossas: string[]): Resolucao {
    if (ehNossa(salvo?.fonteId, nossas)) return { fonteId: null, motivo: "nossa" }
    const livres = filtrarJanelas(lista, nossas)
    const icone = salvo?.icone || ""
    const mesmoId = livres.find((j) => j.fonteId === salvo?.fonteId)
    // programa sem icone (B6): o icone vazio nao identifica nada. Regra 1 exige tambem o titulo igual; regra 2 nao vale
    if (mesmoId && mesmoId.icone === icone && (icone || mesmoId.name === salvo?.name)) return { fonteId: mesmoId.fonteId, motivo: "regra1" }
    if (!icone) return { fonteId: null, motivo: "nao_encontrada" }
    const iguais = livres.filter((j) => j.name === salvo?.name && j.icone === icone)
    if (iguais.length === 1) return { fonteId: null, motivo: "reabriu", candidato: { fonteId: iguais[0].fonteId, icone: iguais[0].icone } }
    return { fonteId: null, motivo: iguais.length > 1 ? "ambigua" : "nao_encontrada" }
}
