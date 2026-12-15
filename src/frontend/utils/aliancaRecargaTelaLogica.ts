// Leva K (recarregar a tela sem apagar o telao): as decisoes puras do lado da tela. O processo principal: src/electron/utils/aliancaRecargaTela.ts.

/** a mesma marca do processo principal (aliancaRecargaTelaLogica.ts) e do updateSettings.ts (que pula a partida das saidas com ela) */
export const MARCA_RECARGA = "alianca-recarga"

export const CANAL_RECARGA_PEDIR = "ALIANCA_RECARGA_PEDIR"
export const CANAL_RECARGA_DADOS = "ALIANCA_RECARGA_DADOS"
export const CANAL_RECARGA_PRONTA = "ALIANCA_RECARGA_PRONTA"
export const CANAL_RECARGA_LIBERAR = "ALIANCA_RECARGA_LIBERAR"

/** o prazo da reconexao inteira: estourou = falha alta (a barreira nunca fica fechada calada) */
export const PRAZO_RECONEXAO_MS = 25_000
/**
 * a partida da tela tem timers que mandam ao telao alguns segundos depois de `loaded` (toggleRemoteStream ~2,8 s, App.svelte). O PRONTA so sai
 * depois deste sossego: o que a partida mandar antes disso a barreira segura. REGRA para quem escrever timer novo de partida que mande ao
 * OUTPUT: ele precisa sair antes disto, ou olhar `ehRecargaDaQueda`.
 */
export const SOSSEGO_DEPOIS_DE_LOADED_MS = 4_000

export function ehRecargaDaQueda(hash: string | null | undefined): boolean {
    return String(hash || "")
        .replace(/^#/, "")
        .split("&")
        .includes(MARCA_RECARGA)
}

/**
 * os shows no ar (o slide de cada saida) que a tela carrega para o painel No ar. A Biblia vai ao ar como slide "temp" com o texto dentro
 * (tempItems, scripture.ts): nao e show, nao se carrega.
 */
export function showsNoAr(outputs: Record<string, any> | null | undefined): string[] {
    const ids = new Set<string>()
    Object.values(outputs || {}).forEach((o: any) => {
        const s = o?.out?.slide
        if (!s?.id || typeof s.id !== "string") return
        if (s.id === "temp" || s.tempItems) return
        if (s.type && s.type !== "show") return
        ids.add(s.id)
    })
    return [...ids]
}

export type EstadoDaSaida = { id: string; active: boolean | "invisible" }
export type DadosDaRecarga = { ok: true; outputs: Record<string, any>; estados: EstadoDaSaida[]; reenviarTudo: boolean } | { ok: false; motivo: string }

/** confere a resposta do processo principal (nunca aceita um retrato vazio: seria apagar o telao) */
export function conferirDados(d: unknown): DadosDaRecarga {
    const x = d as any
    if (!x || typeof x !== "object") return { ok: false, motivo: "resposta vazia do processo principal" }
    if (x.ok !== true) return { ok: false, motivo: String(x.motivo || "o processo principal recusou") }
    if (!x.outputs || typeof x.outputs !== "object" || !Object.keys(x.outputs).length) return { ok: false, motivo: "retrato das saídas vazio" }
    const estados: EstadoDaSaida[] = Array.isArray(x.estados) ? x.estados.filter((e: any) => e && typeof e.id === "string").map((e: any) => ({ id: e.id, active: e.active === "invisible" ? "invisible" : e.active === true })) : []
    return { ok: true, outputs: x.outputs, estados, reenviarTudo: x.reenviarTudo === true }
}

/** o botao do telao na tela, como o receptor OUTPUT_STATE calcula: so os estados booleanos contam ("invisible" = NDI/captura, fora) */
export function telaoLigado(estados: EstadoDaSaida[]): boolean {
    return estados.some((e) => e.active === true)
}

/** o `out` de cada saida, para ver se o operador (ou um comando remoto) mexeu no telao enquanto a tela reconectava */
export function marcaDoNoAr(outputs: Record<string, any> | null | undefined): string {
    try {
        return JSON.stringify(Object.fromEntries(Object.entries(outputs || {}).map(([id, o]: [string, any]) => [id, o?.out || {}])))
    } catch {
        return ""
    }
}

export function textoDaFalha(motivo: string): string {
    return `A tela voltou, mas não se reconectou ao telão (${motivo}). O telão continua como estava e não recebe nada desta tela. “Retomar o telão” volta a mandar (o telão pode mudar).`
}
export const TEXTO_RECONECTANDO = "Reconectando ao telão… o que for mandado ao telão agora não sai até terminar."
export const TEXTO_ACAO_PERDIDA = "Durante a reconexão uma mudança no telão não foi enviada: o telão manteve o que estava no ar. Repita se precisar."
export function textoShowSemCarregar(ids: string[]): string {
    return `O telão segue no ar, mas o painel No ar pode ficar sem a letra (não carreguei: ${ids.join(", ")}).`
}
