// Leva E (E1): "um seletor aberto por vez". Com a caixa assíncrona (aliancaSeletor.ts) um duplo clique no "+" abriria duas caixas; o segundo
// pedido, com uma caixa já aberta, é ignorado (como se tivesse cancelado). Puro, sem electron, para o vitest.

export function criarTravaDeSeletor() {
    let aberta = false
    return {
        get aberta() {
            return aberta
        },
        /** roda `abrir` se nenhuma caixa estiver aberta; senão devolve `vazio` sem abrir */
        async uma<T>(abrir: () => Promise<T>, vazio: T): Promise<T> {
            if (aberta) return vazio
            aberta = true
            try {
                return await abrir()
            } finally {
                aberta = false
            }
        }
    }
}
