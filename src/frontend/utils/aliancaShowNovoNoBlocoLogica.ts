// ----- AliançaShow · leva K, parte B (B2): o show novo pergunta o bloco. A conta pura (sem store, sem DOM); quem executa é aliancaShowNovoNoBloco.ts -----
// Todo show criado com `remember: { project }` (Criar apresentação, Ctrl+N da Bíblia, importar um show, PDF→show, Canva, calendário...) chega
// aqui pelo gancho `showNovoNoRoteiro` (historyHelpers.select). Nada entra no roteiro sem o operador escolher o bloco:
//   - fila FIFO: um seletor por vez, na ordem dos pedidos;
//   - UMA conferência antes de abrir (no setTimeout 0 do pedido, e de novo quando a fila avança): show sumiu, janela alheia aberta, culto trocado;
//   - o seletor sempre sem nada marcado (semPreSelecao);
//   - `fechou` com um pedido na mesma tarefa = foi o `activePopup.set(null)` de um criador (importHelpers.setTempShows): o pedido volta à frente.

export type PedidoShowNovo = { id: string; nome: string; projetoId: string }

/** o que a conferência antes de abrir decide */
export type Conferencia = { abrir: true } | { abrir: false; alto: boolean; texto: string }

export type EstadoNaHora = {
    /** o activePopup agora (null = nenhuma janela) */
    popup: string | null
    /** o culto aberto agora */
    projetoAberto: string | null
    /** o show ainda está na biblioteca (get(shows)[id]) */
    showExiste: boolean
}

const nomeDe = (p: PedidoShowNovo): string => String(p.nome || "").trim() || "Show sem nome"

export const textoJanelaAlheia = (p: PedidoShowNovo): string => `"${nomeDe(p)}" foi criado na biblioteca e NÃO entrou no roteiro: feche a janela e use botão direito → Adicionar ao roteiro`
export const textoCultoTrocado = (p: PedidoShowNovo): string => `"${nomeDe(p)}" ficou só na biblioteca: o culto aberto mudou (botão direito → Adicionar ao roteiro)`
export const textoShowSumiu = (p: PedidoShowNovo): string => `"${nomeDe(p)}" não está mais na biblioteca: nada entrou no roteiro`
export const textoFechou = (p: PedidoShowNovo): string => `"${nomeDe(p)}" ficou só na biblioteca (não entrou no roteiro)`
export const textoReabrir = "O seletor foi fechado por outra janela; abrindo de novo"
export const textoOutraJanela = (p: PedidoShowNovo): string => `"${nomeDe(p)}" ficou só na biblioteca: outra janela abriu por cima do seletor (botão direito → Adicionar ao roteiro)`

/**
 * A conferência ÚNICA antes de abrir o seletor. Sem prazo e sem espera: ou abre agora, ou diz por que não.
 * A ordem: show sumido primeiro (apagado ou desfeito: dizer "foi criado na biblioteca" seria mentira), depois janela alheia (falha ALTA: um
 * criador deixou janela aberta, ou o operador abriu uma no meio), depois o culto trocado (recusa com aviso).
 */
export function conferirAntesDeAbrir(p: PedidoShowNovo, e: EstadoNaHora): Conferencia {
    if (!e.showExiste) return { abrir: false, alto: false, texto: textoShowSumiu(p) }
    if (e.popup) return { abrir: false, alto: true, texto: textoJanelaAlheia(p) }
    if (!e.projetoAberto || e.projetoAberto !== p.projetoId) return { abrir: false, alto: false, texto: textoCultoTrocado(p) }
    return { abrir: true }
}

export type ComoTerminou = "escolheu" | "fechou" | "outraJanela" | "naoAbriu"

export type DepoisDoSeletor =
    | { acao: "porNoBloco" }
    /** o pedido volta à FRENTE da fila e o seletor reabre */
    | { acao: "reabrir"; texto: string }
    /** o show fica só na biblioteca; `alto` = falha alta além do toast */
    | { acao: "biblioteca"; alto: boolean; texto: string }
    /** nem abriu: quem abriu já disse o motivo */
    | { acao: "nada" }

/** o que fazer com o fim do seletor. `pedidoNestaTarefa` = chegou um pedido de show novo na MESMA tarefa em que o seletor fechou */
export function depoisDoSeletor(p: PedidoShowNovo, como: ComoTerminou, pedidoNestaTarefa: boolean): DepoisDoSeletor {
    if (como === "escolheu") return { acao: "porNoBloco" }
    if (como === "naoAbriu") return { acao: "nada" }
    if (como === "outraJanela") return { acao: "biblioteca", alto: true, texto: textoOutraJanela(p) }
    if (pedidoNestaTarefa) return { acao: "reabrir", texto: textoReabrir }
    return { acao: "biblioteca", alto: false, texto: textoFechou(p) }
}

/** a fila FIFO dos pedidos (um seletor por vez) */
export class FilaDePedidos {
    private itens: PedidoShowNovo[] = []
    entrar(p: PedidoShowNovo): void {
        this.itens.push(p)
    }
    /** o pedido fechado por outra janela volta na frente */
    voltarAFrente(p: PedidoShowNovo): void {
        this.itens.unshift(p)
    }
    proximo(): PedidoShowNovo | null {
        return this.itens.shift() || null
    }
    get tamanho(): number {
        return this.itens.length
    }
    esvaziar(): void {
        this.itens = []
    }
}
