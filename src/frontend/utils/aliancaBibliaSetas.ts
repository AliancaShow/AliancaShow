// AliancaShow (cabine 27/nov, "aprovo", Andre): com a Biblia no ar, a seta (e PageUp/PageDown/espaco, os botoes de avancar, o remoto) anda o
// versiculo e nunca cai na musica aberta. O OutputHelper (fecho) so avisa, pelo evento "alianca:biblia-seta"; quem anda e a propria Biblia
// (Scripture.svelte se registra quando esta pronta: montada e com a selecao carregada). Com a aba Biblia fechada, a biblioteca volta para
// ela (a regra de 26/nov: quando a seta faz algo, tem que aparecer na tela) e os passos pedidos enquanto ela abre sao aplicados em ordem.
// Se a Biblia nao ficar pronta, a falha e alta: o operador ve que o versiculo nao andou.
import { get } from "svelte/store"
import { getAllActiveOutputIds } from "../components/helpers/output"
import { activeDrawerTab, outputs } from "../stores"
import { saidaDeLeitura } from "./aliancaSoRetorno"
import { falhaAlta } from "./aliancaFalha"
import { somarPasso, tirarPasso } from "./aliancaBibliaSetasLogica"

/**
 * A Biblia esta no ar na saida que o avanco le? A MESMA regra da guarda do OutputHelper.advanceOutputs: com o modo "so retorno" ligado, a
 * saida de leitura e o retorno (a Biblia parada no telao enquanto o retorno mostra a letra NAO conta).
 */
export function bibliaNaSaidaDeLeitura(): boolean {
    return getAllActiveOutputIds().some((id) => get(outputs)[saidaDeLeitura(id)]?.out?.slide?.id === "temp")
}

/** anda um versiculo; resolve quando o slide novo foi pedido */
export type Andar = (anterior: boolean) => Promise<void>
const ESPERA_MS = 3000

let andar: Andar | null = null
let aoFicarPronta: (() => void) | null = null

/** Scripture.svelte chama quando a Biblia esta montada, no ar e com a selecao carregada; o retorno desfaz */
export function registrarAndarDaBiblia(f: Andar): () => void {
    andar = f
    aoFicarPronta?.()
    return () => {
        if (andar === f) andar = null
    }
}

function esperarBiblia(): Promise<boolean> {
    if (andar) return Promise.resolve(true)
    return new Promise((resolver) => {
        const limite = setTimeout(() => {
            aoFicarPronta = null
            resolver(false)
        }, ESPERA_MS)
        aoFicarPronta = () => {
            clearTimeout(limite)
            aoFicarPronta = null
            resolver(true)
        }
    })
}

/** passos ainda nao aplicados (+1 = proximo, -1 = anterior) */
let pendente = 0
let aplicando = false

export async function andarNaBiblia(anterior: boolean): Promise<void> {
    pendente = somarPasso(pendente, anterior)
    if (aplicando) return
    aplicando = true
    try {
        if (!andar) {
            activeDrawerTab.set("scripture")
            if (!(await esperarBiblia())) {
                pendente = 0
                falhaAlta("biblia-setas", "a Bíblia não abriu: o versículo no ar não andou")
                return
            }
        }
        while (pendente !== 0 && andar) {
            const { anterior: voltar, resto } = tirarPasso(pendente)
            pendente = resto
            await andar(voltar)
        }
    } catch (erro) {
        falhaAlta("biblia-setas", erro)
    } finally {
        // passo que nao foi aplicado (erro, ou a Biblia saiu no meio) nao fica guardado para a proxima tecla
        pendente = 0
        aplicando = false
    }
}

/** So a janela principal chama (AliancaTela). Devolve o desligar. */
export function iniciarSetasDaBiblia(): () => void {
    const ouvir = (e: Event) => void andarNaBiblia(!!(e as CustomEvent<{ anterior?: boolean }>).detail?.anterior)
    window.addEventListener("alianca:biblia-seta", ouvir)
    return () => window.removeEventListener("alianca:biblia-seta", ouvir)
}
