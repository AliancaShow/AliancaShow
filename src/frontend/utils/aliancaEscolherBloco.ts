// ----- AliançaShow · leva J, fatia 2 (André 14/dez, culto de 13/dez): "Adicionar em qual bloco?" -----
// Toda porta que põe no roteiro sem posição dada (Enter na busca da Mídia/Áudio/Sobreposições, Ctrl+K, Bíblia, E4, as chamadas de duplo clique que
// sobraram) pergunta o bloco antes. A janela é a "confirm" (JanelaConfirmar, livre) no modo lista; a lista é AliancaListaDeBlocos (o mesmo
// componente do "Várias músicas"). A conta (quais blocos, rótulos, qual vem marcado) está em aliancaRoteiroBlocosLogica.ts.
//   - fechar sem escolher (Esc, clique fora) = null; o foco volta para quem abriu (campo da Bíblia, busca da Mídia...);
//   - leva K: escolherBlocoComFim diz COMO terminou (escolheu / fechou / outraJanela / naoAbriu), para o show novo (aliancaShowNovoNoBloco).
//   - sem culto (modelo, só leitura, nenhum aberto) a janela nem abre: vale o motivo de sempre.
import { get } from "svelte/store"
import { seletorAberto } from "./aliancaSeletorAberto"
import { activePopup, activeProject, popupData, projects } from "../stores"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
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

export type PedidoDoSeletor = { subtitulo: string; projetoId?: string; nome?: string | null; semPreSelecao?: boolean }

/**
 * Leva K (B2.4): COMO o seletor terminou.
 *   escolheu    = o operador escolheu um bloco;
 *   fechou      = `activePopup` virou null sem escolha (Esc, clique fora... ou o `activePopup.set(null)` de um criador: quem chama decide);
 *   outraJanela = `activePopup` virou OUTRA janela com o seletor aberto;
 *   naoAbriu    = nem abriu (sem culto, janela aberta, culto sumido): o motivo já foi dito em toast.
 */
export type FimDoSeletor = { como: "escolheu"; escolha: EscolhaDeBloco } | { como: "fechou" | "outraJanela" | "naoAbriu" }

/**
 * Abre o seletor e devolve o bloco escolhido (null = cancelou ou não dá). `projetoId` = outro culto (E4); sem ele, o culto aberto.
 * `nome` = o bloco de mesmo nome vem marcado quando há exatamente um (E4). `semPreSelecao` = nada marcado, nem com um bloco só (leva K).
 */
export async function escolherBloco(pedido: PedidoDoSeletor): Promise<EscolhaDeBloco | null> {
    const r = await escolherBlocoComFim(pedido)
    // revisao (G3): o seletor DESTA porta (Enter da Bíblia, Ctrl+K, E4...) foi fechado por um criador na mesma tarefa (setTempShows fecha o
    // popup ao chegar um show novo): nao e o operador cancelando. Recusa ALTA, nunca um "cancelou" calado; o show novo segue pela fila dele
    if (r.como === "fechou" && criadorNestaTarefa) {
        const texto = `Não entrou no roteiro: "${pedido.subtitulo}". Um show novo chegou e fechou a escolha do bloco; escolha de novo.`
        newToast(texto)
        falhaAlta("escolher-bloco", texto)
        return null
    }
    return r.como === "escolheu" ? r.escolha : null
}

/** um criador pediu o seletor do show novo nesta tarefa (aliancaShowNovoNoBloco avisa; limpo num setTimeout 0) */
let criadorNestaTarefa = false
export function avisarPedidoDeCriador(): void {
    criadorNestaTarefa = true
    setTimeout(() => {
        criadorNestaTarefa = false
    }, 0)
}

/** o mesmo seletor, dizendo como terminou (leva K, B2.4: o show novo distingue "o operador fechou" de "outra janela fechou/abriu") */
export function escolherBlocoComFim(pedido: PedidoDoSeletor): Promise<FimDoSeletor> {
    if (!pedido.projetoId) {
        const motivo = motivoSemCulto()
        if (motivo) {
            newToast(`Não entrou no roteiro: ${motivo}`)
            return Promise.resolve({ como: "naoAbriu" })
        }
    }
    if (get(activePopup)) {
        newToast("Feche a janela aberta antes de pôr no roteiro.")
        return Promise.resolve({ como: "naoAbriu" })
    }
    const projetoId = pedido.projetoId || get(activeProject)!
    const opcoes = opcoesDoCulto(projetoId)
    if (!opcoes.length) {
        newToast("Não entrou no roteiro: o culto não existe mais")
        return Promise.resolve({ como: "naoAbriu" })
    }
    const quemAbriu = (typeof document !== "undefined" ? document.activeElement : null) as HTMLElement | null
    return new Promise((resolve) => {
        let feito = false
        let armado = false
        let soltar = () => {}
        const fim = (v: FimDoSeletor) => {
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
            marcada: preSelecao(opcoes, pedido.nome, !!pedido.semPreSelecao)
        }
        popupData.set({
            blocos,
            trigger: (i: number) => {
                const o = opcoes[i]
                fim(o ? { como: "escolheu", escolha: { destino: destinoDaOpcao(o), projetoId, nome: o.nome } } : { como: "fechou" })
            }
        })
        seletorAberto.set(true)
        activePopup.set("confirm")
        soltar = activePopup.subscribe((v) => {
            if (armado && v !== "confirm") fim({ como: v ? "outraJanela" : "fechou" })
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
