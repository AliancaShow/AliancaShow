// AliancaShow (riscos do fechar, A2): a parte pura do fim de sessao do Windows (aliancaFimDeSessao.ts). Sem imports.

/** o renderer tem 20 s de teto para o save + ~5 s de espera da fila no exitApp; passou disso o main fecha sozinho */
export const TETO_FIM_DE_SESSAO_MS = 25000
export type Decisao = { bloquear: boolean; pedirFechar: boolean }
/** todo pedido do Windows bloqueia (menos o critico, que nao deixa) ate o app fechar; so o primeiro pede o fechar */
export function decidirFimDeSessao(jaPediu: boolean, motivos: string[] | undefined): Decisao {
    return { bloquear: !(motivos || []).includes("critical"), pedirFechar: !jaPediu }
}
