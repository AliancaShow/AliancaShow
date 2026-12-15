// Leva K (recarregar a tela sem apagar o telao): as decisoes puras do lado do processo principal. O modulo com electron e aliancaRecargaTela.ts.

/** a marca no endereco da tela recarregada depois da queda (o renderer le no hash: updateSettings pula a partida das saidas) */
export const MARCA_RECARGA = "alianca-recarga"

/** o endereco da tela recarregada: o mesmo, sem hash antigo, com a marca */
export function urlDeRecarga(url: string): string {
    const base = String(url || "").split("#")[0]
    if (!base) return ""
    return `${base}#${MARCA_RECARGA}`
}

export type SaidaViva = { id: string; visivel: boolean; invisivel?: boolean; desconectada?: boolean }
export type EstadoDaSaida = { id: string; active: boolean | "invisible" }

/**
 * o estado de cada saida conhecida pela tela, como o OUTPUT_STATE do principal (OutputVisibility): "invisible" = saida so de captura/NDI;
 * ligada = visivel, ou escondida porque o monitor dela foi desconectado (a saida continua LIGADA, aliancaMonitorSaida)
 */
export function estadosDasSaidas(saidas: SaidaViva[], outputs: Record<string, any> | null | undefined): EstadoDaSaida[] {
    if (!outputs || typeof outputs !== "object") return []
    return saidas.filter((s) => s && typeof s.id === "string" && s.id in outputs).map((s) => ({ id: s.id, active: s.invisivel || outputs[s.id]?.invisible ? ("invisible" as const) : !!(s.visivel || s.desconectada) }))
}

/** o que o principal guarda da ultima mensagem OUTPUTS da tela (o retrato do que esta no ar) e o que manda de volta na recarga */
export type DadosDaRecarga = { ok: true; outputs: Record<string, unknown>; estados: EstadoDaSaida[]; reenviarTudo: boolean } | { ok: false; motivo: string }

/**
 * monta a resposta da recarga: sem retrato da tela nao ha como reconectar (nunca inventa um estado). `reenviarTudo`: uma saida pediu os dados
 * (REQUEST_DATA_MAIN) durante a barreira, isto e, recarregou com a tela morta e ficou sem as lojas
 */
export function dadosDaRecarga(retrato: Record<string, unknown> | null, saidas: SaidaViva[], reenviarTudo = false): DadosDaRecarga {
    if (!retrato || typeof retrato !== "object" || !Object.keys(retrato).length) return { ok: false, motivo: "o processo principal não tem o retrato das saídas de antes da queda" }
    return { ok: true, outputs: retrato, estados: estadosDasSaidas(saidas, retrato as any), reenviarTudo }
}

export const TEXTO_CAIXA_BARREIRA = "O telão não está recebendo desta tela."
export function detalheDaCaixaBarreira(segundos: number): string {
    return `A tela foi recarregada há ${segundos} s e não se reconectou ao telão. O telão continua mostrando o que estava no ar, mas nada do que for feito na tela chega a ele.\n\n“Retomar o telão” volta a mandar (o telão passa a mostrar o que a tela tem). “Deixar como está” mantém o telão congelado.`
}
