// AliancaShow (revisao 27/nov, "aprovo segurança-sirvo"): a forma minima do que o Sirvo devolve, conferida ANTES de usar. O processo
// principal repassa qualquer resposta 200 como { ok: true, dados } (dados = null quando o corpo nao e JSON, ex.: um proxy devolvendo HTML);
// sem esta conferencia, o roteiro nulo ou sem blocos lancava TypeError dentro do ciclo e o Sirvo morria calado com a pilula "conectado".
// Pura, para o teste.

/** o roteiro tem o que o Show usa sem conferir de novo: id do culto, rev numerico e a lista de blocos */
export function roteiroValido(dados: unknown): boolean {
    if (!dados || typeof dados !== "object") return false
    const r = dados as { event_id?: unknown; rev?: unknown; blocos?: unknown }
    return typeof r.event_id === "string" && r.event_id.length > 0 && Number.isFinite(Number(r.rev)) && Array.isArray(r.blocos)
}
