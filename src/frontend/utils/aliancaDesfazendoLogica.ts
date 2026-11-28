// AliancaShow (Onda 3, corte C2, "aprovo corte" 28/nov): a marca "estamos num Ctrl+Z" que o history.ts (fecho) liga. Saiu de
// aliancaTiradosLogica.ts SEM mudar o corpo; la fica reexportada. Assim a logica dos rastros do roteiro sai do fecho da saida.

let emDesfazerRefazer = false

/** history.ts liga em volta de `history(lastUndo, true)` e do refazer: a escrita em `projects` é síncrona */
export function durante<T>(fn: () => T): T {
    const antes = emDesfazerRefazer
    emDesfazerRefazer = true
    try {
        return fn()
    } finally {
        emDesfazerRefazer = antes
    }
}
export const desfazendoAgora = () => emDesfazerRefazer
