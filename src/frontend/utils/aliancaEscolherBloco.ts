// ----- AliançaShow · leva J, fatia 2 (André 14/dez, culto de 13/dez): "Adicionar em qual bloco?" -----
// Toda porta que põe no roteiro sem posição dada (Enter na busca da Mídia/Áudio/Sobreposições, Ctrl+K, Bíblia, E4, as chamadas de duplo clique que
// sobraram) pergunta o bloco antes. A janela é a "confirm" (JanelaConfirmar, livre) no modo lista; a lista é AliancaListaDeBlocos (o mesmo
// componente do "Várias músicas"). A conta (quais blocos, rótulos, qual vem marcado) está em aliancaRoteiroBlocosLogica.ts.
//   - fechar sem escolher (Esc, clique fora) = null; o foco volta para quem abriu (campo da Bíblia, busca da Mídia...);
//   - sem culto (modelo, só leitura, nenhum aberto) a janela nem abre: vale o motivo de sempre.
import { get } from "svelte/store"
import { seletorAberto } from "./aliancaSeletorAberto"
import { activePopup, activeProject, popupData, projects } from "../stores"
import { newToast } from "./common"
import { motivoSemCulto } from "./aliancaGaveta"
import { porNoBloco, type DestinoDoRoteiro, type RefDoRoteiro, type ResultadoDaPorta } from "./aliancaPortaRoteiro"
import { blocosDoMenu, preSelecao, type OpcaoBloco } from "./aliancaRoteiroBlocosLogica"
import { sirvo, sirvoRoteiro } from "./aliancaSirvo"

export type EscolhaDeBloco = {
    destino: DestinoDoRoteiro
    projetoId: string
    nome: string
}

/** o pedido que a JanelaConfirmar desenha no modo lista */
export type PedidoDeBloco = {
    titulo: string
    subtitulo: string
    opcoes: OpcaoBloco[]
    marcada: number | null
}

/** o bloco no ar do Sirvo, se este culto é o que o Show segue e o culto está ao vivo */
function blocoNoArDe(projeto: any): string | null {
    const r: any = get(sirvoRoteiro)
    if (!r || !projeto?.sirvo?.eventId || projeto.sirvo.eventId !== get(sirvo).cultoId || r.event_id !== projeto.sirvo.eventId) return null
    return r.iniciado_em && !r.encerrado_em ? r.bloco_no_ar || null : null
}

/** as linhas do seletor e do submenu para um culto */
export function opcoesDoCulto(projetoId: string | null): OpcaoBloco[] {
    const projeto: any = projetoId ? (get(projects) as any)[projetoId] : null
    if (!projeto) return []
    return blocosDoMenu(projeto.shows || [], {
        blocoNoAr: blocoNoArDe(projeto),
        ligado: !!projeto.sirvo?.eventId
    })
}

export const destinoDaOpcao = (o: OpcaoBloco): DestinoDoRoteiro => (o.cabecalhoId ? { cabecalhoId: o.cabecalhoId } : { semBlocos: true })

/**
 * Abre o seletor e devolve o bloco escolhido (null = cancelou ou não dá). `projetoId` = outro culto (E4); sem ele, o culto aberto.
 * `nome` = o bloco de mesmo nome vem marcado quando há exatamente um (E4).
 */
export function escolherBloco(pedido: { subtitulo: string; projetoId?: string; nome?: string | null }): Promise<EscolhaDeBloco | null> {
    if (!pedido.projetoId) {
        const motivo = motivoSemCulto()
        if (motivo) {
            newToast(`Não entrou no roteiro: ${motivo}`)
            return Promise.resolve(null)
        }
    }
    if (get(activePopup)) {
        newToast("Feche a janela aberta antes de pôr no roteiro.")
        return Promise.resolve(null)
    }
    const projetoId = pedido.projetoId || get(activeProject)!
    const opcoes = opcoesDoCulto(projetoId)
    if (!opcoes.length) {
        newToast("Não entrou no roteiro: o culto não existe mais")
        return Promise.resolve(null)
    }
    const quemAbriu = document.activeElement as HTMLElement | null
    return new Promise((resolve) => {
        let feito = false
        let armado = false
        let soltar = () => {}
        const fim = (v: EscolhaDeBloco | null) => {
            if (feito) return
            feito = true
            soltar()
            seletorAberto.set(false)
            // revisão B8: o pedido sai do popupData (um "confirm" futuro sem popupData novo não cai no modo lista)
            if ((get(popupData) as any)?.blocos === blocos) popupData.set({})
            resolve(v)
            // D9: o foco volta para quem abriu (senão a próxima tecla vai para o body e as teclas do Mostrar agem)
            setTimeout(() => {
                if (quemAbriu && document.contains(quemAbriu) && !get(activePopup)) quemAbriu.focus?.()
            }, 0)
        }
        const blocos: PedidoDeBloco = {
            titulo: "Adicionar em qual bloco?",
            subtitulo: pedido.subtitulo,
            opcoes,
            marcada: preSelecao(opcoes, pedido.nome)
        }
        popupData.set({
            blocos,
            trigger: (i: number) => {
                const o = opcoes[i]
                fim(o ? { destino: destinoDaOpcao(o), projetoId, nome: o.nome } : null)
            }
        })
        seletorAberto.set(true)
        activePopup.set("confirm")
        soltar = activePopup.subscribe((v) => {
            if (armado && v !== "confirm") fim(null)
        })
        armado = true
    })
}

/** o caminho comum das portas: pergunta o bloco e põe ali (uma entrada de histórico). null = cancelou */
export async function porNoRoteiroEscolhendo(refs: RefDoRoteiro[], subtitulo?: string): Promise<ResultadoDaPorta | null> {
    const validas = refs.filter((r) => r && r.id && r.type)
    const texto = subtitulo || (validas.length === 1 ? validas[0].name || "1 item" : `${validas.length} itens`)
    const escolha = await escolherBloco({ subtitulo: texto })
    if (!escolha) return null
    return porNoBloco(refs, escolha.destino)
}
