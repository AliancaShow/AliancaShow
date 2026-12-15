// Leva K (registro de queda): o handler de erro solto do processo principal, BLINDADO. Antes `err.message.includes` (com `throw "texto"` ou
// `throw null`) ou um logError que falhasse ao gravar o error_log.json lancavam DENTRO do uncaughtException, e o Node encerrava o processo com
// codigo 7, calado. Aqui nada lanca. Separado de responsesMain.ts (que arrasta o app inteiro) para ter teste.
//   - erro do ERROR_FILTER: nao vai ao error_log (como antes); o registro de queda o conta na memoria (uncaughtExceptionMonitor).
//   - rejeicao sem tratamento: no Electron 37 nao vira uncaughtException (modo "warn"), entao antes nao ia a lugar nenhum. Agora vai ao
//     error_log, mas so a PRIMEIRA de cada mensagem (erros de rede repetidos nao reescrevem o error_log.json a cada vez); as outras contam.
import { Contador, padraoFiltrado, textoDoErro } from "../utils/aliancaRegistroQuedaLogica"

export type TipoDeErroSolto = "Uncaught Exception" | "Unhandled Rejection"
export type DepsErroSolto = {
    gravar: (err: unknown, tipo: TipoDeErroSolto) => void
    queixa?: (...a: unknown[]) => void
}
export type ResultadoErroSolto = "gravado" | "filtrado" | "repetida" | "falhou"

export function criarTratarErroSolto(deps: DepsErroSolto) {
    const rejeicoes = new Contador()
    return function tratarErroSolto(err: unknown, tipo: TipoDeErroSolto = "Uncaught Exception"): ResultadoErroSolto {
        try {
            const { mensagem } = textoDoErro(err)
            if (padraoFiltrado(mensagem)) return "filtrado"
            if (tipo === "Unhandled Rejection" && !rejeicoes.contar(mensagem).primeira) return "repetida"
            deps.gravar(err, tipo)
            return "gravado"
        } catch (e) {
            try {
                ;(deps.queixa || console.error)("[registro] o handler de erro do main falhou (o app segue):", textoDoErro(e).mensagem)
            } catch {
                // nada: o handler nunca lanca
            }
            return "falhou"
        }
    }
}

/** os dois ouvintes do processo (so no app empacotado: catchErrors) */
export function ligarErrosSoltos(tratar: (err: unknown, tipo?: TipoDeErroSolto) => unknown) {
    process.on("uncaughtException", (err) => {
        tratar(err)
    })
    process.on("unhandledRejection", (motivo) => {
        tratar(motivo, "Unhandled Rejection")
    })
}
