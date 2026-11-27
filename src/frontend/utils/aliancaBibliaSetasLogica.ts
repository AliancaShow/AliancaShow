// AliancaShow (cabine 27/nov): a conta pura dos passos da Biblia pedidos enquanto a aba abre (aliancaBibliaSetas). Apertar "proximo" duas
// vezes e "anterior" uma vez enquanto a Biblia monta = andar um versiculo para frente.

export function somarPasso(pendente: number, anterior: boolean): number {
    return pendente + (anterior ? -1 : 1)
}

export function tirarPasso(pendente: number): { anterior: boolean; resto: number } {
    if (pendente < 0) return { anterior: true, resto: pendente + 1 }
    return { anterior: false, resto: Math.max(0, pendente - 1) }
}
