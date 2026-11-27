// AliancaShow (revisao geral 27/nov, O2): "o ULTIMO clique vence". Um pedido que espera algo (o disco, no MediaCard) so segue se nenhum
// pedido mais novo comecou depois dele: clicar A e logo B nunca deixa A no ar porque o disco de A respondeu por ultimo.
// Puro e sem store: cada porta cria o seu contador no nivel do modulo.

export type Geracao = { nova(): number; vale(n: number): boolean }

export function criarGeracao(): Geracao {
    let atual = 0
    return {
        nova: () => ++atual,
        vale: (n: number) => n === atual
    }
}
