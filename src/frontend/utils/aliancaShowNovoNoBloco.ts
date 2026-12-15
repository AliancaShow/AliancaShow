// ----- AliançaShow · leva K, parte B (B2): o show novo pergunta o bloco (a implementação do gancho `showNovoNoRoteiro`) -----
// historyHelpers.select (FreeShow, vigiado) não põe mais o show criado no roteiro: na última linha ele chama o gancho, e este módulo (livre,
// registrado em aliancaPrincipal) executa a conta de aliancaShowNovoNoBlocoLogica.ts:
//   1. fila FIFO: um seletor por vez; o próximo abre quando o anterior termina;
//   2. setTimeout 0 e UMA conferência (de novo quando a fila avança): show sumido → aviso; janela alheia → falha ALTA na hora; culto trocado → aviso;
//   3. o seletor sempre sem nada marcado (escolherBlocoComFim com semPreSelecao): Enter sozinho não põe;
//   4. `fechou` com pedido nesta tarefa (o `activePopup.set(null)` de um criador) → o pedido volta à frente e o seletor reabre; `outraJanela` →
//      falha alta, show na biblioteca; `fechou` sem pedido = o operador (Esc, clique fora) → aviso, show na biblioteca;
//   5. escolheu → confere o show e o culto de novo (culto trocado com o seletor aberto → aviso, nunca o culto velho) → porNoBloco (uma entrada de histórico) → activeShow.index = a posição no roteiro.
// Determinístico: nada depende de prazo.
import { get } from "svelte/store"
import { activePopup, activeProject, activeShow, projects, shows } from "../stores"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
import { avisarPedidoDeCriador, escolherBlocoComFim, type FimDoSeletor } from "./aliancaEscolherBloco"
import { porNoBloco } from "./aliancaPortaRoteiro"
import { conferirAntesDeAbrir, depoisDoSeletor, FilaDePedidos, textoCultoTrocado, textoShowSumiu, type PedidoShowNovo } from "./aliancaShowNovoNoBlocoLogica"

const ORIGEM = "show-novo-no-bloco"

const fila = new FilaDePedidos()
/** um seletor nosso aberto (a fila espera) */
let ocupado = false
/** já há um setTimeout 0 marcado para avançar a fila */
let agendado = false
/** chegou pedido nesta tarefa (limpo num setTimeout 0): distingue o `activePopup.set(null)` de um criador do Esc do operador */
let pedidoNestaTarefa = false
let limpeza: ReturnType<typeof setTimeout> | null = null

function alto(texto: string) {
    newToast(texto)
    falhaAlta(ORIGEM, texto)
}

/** o gancho `showNovoNoRoteiro`: o show `id` acabou de ser criado com `remember.project = projetoId`. Nunca põe sozinho */
export function showNovoNoRoteiro(p: PedidoShowNovo): void {
    if (!p || !p.id) {
        falhaAlta(ORIGEM, "pedido de show novo sem id")
        return
    }
    fila.entrar({ id: p.id, nome: p.nome || "", projetoId: p.projetoId })
    pedidoNestaTarefa = true
    // o seletor de OUTRA porta fechado por este criador na mesma tarefa recusa alto (escolherBloco), nao vira "cancelou" calado
    avisarPedidoDeCriador()
    // a limpeza vem ANTES do avanço (mesmo atraso, ordem de criação): quando a fila avança, o pedido já não conta como "desta tarefa"
    if (!limpeza)
        limpeza = setTimeout(() => {
            pedidoNestaTarefa = false
            limpeza = null
        }, 0)
    agendar()
}

function agendar() {
    if (ocupado || agendado || !fila.tamanho) return
    agendado = true
    setTimeout(() => {
        agendado = false
        void avancar()
    }, 0)
}

async function avancar(): Promise<void> {
    if (ocupado) return
    const p = fila.proximo()
    if (!p) return
    const c = conferirAntesDeAbrir(p, { popup: (get(activePopup) as string | null) || null, projetoAberto: get(activeProject) || null, showExiste: !!get(shows)[p.id] })
    if (!c.abrir) {
        if (c.alto) alto(c.texto)
        else newToast(c.texto)
        agendar()
        return
    }

    ocupado = true
    let fim: FimDoSeletor
    try {
        fim = await escolherBlocoComFim({ subtitulo: p.nome || "Show novo", semPreSelecao: true })
    } catch (e) {
        newToast(`"${p.nome}" ficou só na biblioteca: o seletor de bloco falhou`)
        falhaAlta(ORIGEM, e)
        fim = { como: "naoAbriu" }
    }
    // lido AQUI, na mesma tarefa em que o seletor fechou (a continuação do await é microtarefa dessa tarefa)
    const d = depoisDoSeletor(p, fim.como, pedidoNestaTarefa)
    try {
        if (d.acao === "reabrir") {
            newToast(d.texto)
            fila.voltarAFrente(p)
        } else if (d.acao === "biblioteca") {
            if (d.alto) alto(d.texto)
            else newToast(d.texto)
        } else if (d.acao === "porNoBloco" && fim.como === "escolheu") {
            porNoBlocoEscolhido(p, fim.escolha)
        }
    } catch (e) {
        falhaAlta(ORIGEM, e)
    } finally {
        ocupado = false
        agendar()
    }
}

function porNoBlocoEscolhido(p: PedidoShowNovo, escolha: Extract<FimDoSeletor, { como: "escolheu" }>["escolha"]) {
    if (!get(shows)[p.id]) {
        newToast(textoShowSumiu(p))
        return
    }
    // revisao (B2): o culto mudou com o seletor aberto (o Sirvo trocou, ou o operador abriu outro): recusa com aviso, NUNCA entra no culto velho
    const aberto = get(activeProject) || null
    if (aberto !== escolha.projetoId || aberto !== p.projetoId) {
        console.warn("[show-novo]", "culto mudou com o seletor aberto", { pedido: p.projetoId, escolha: escolha.projetoId, aberto })
        newToast(textoCultoTrocado(p))
        return
    }
    const r = porNoBloco([{ id: p.id, type: "show", name: p.nome }], escolha.destino, { projetoId: escolha.projetoId })
    if (!r.entrou) return // a porta já disse o motivo
    // o roteiro volta a destacar o show novo, e o próximo "criar" acha o selectedIndex
    const indice = ((get(projects) as any)[escolha.projetoId]?.shows || []).findIndex((s: any) => s?.id === p.id)
    if (indice >= 0 && get(activeShow)?.id === p.id) activeShow.update((a) => (a && a.id === p.id ? { ...a, index: indice } : a))
}

/** só testes */
export function _zerarShowNovo(): void {
    fila.esvaziar()
    ocupado = false
    agendado = false
    pedidoNestaTarefa = false
    if (limpeza) clearTimeout(limpeza)
    limpeza = null
}
