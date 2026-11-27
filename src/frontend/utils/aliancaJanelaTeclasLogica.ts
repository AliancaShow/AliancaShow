// AliancaShow (revisao 27/nov): o Enter das janelas proprias (JanelaConfirmar, JanelaApagarShow, JanelaSair) confirma a acao principal,
// MENOS quando o operador levou o foco (Tab) para outro botao: ai o Enter e daquele botao (ex.: "Cancelar"). O App tira o foco do botao antes
// do keydown da janela, entao a regra olha o ALVO do evento, nunca document.activeElement.

/** true = o Enter pertence a outro botao (a janela nao deve confirmar) */
export function enterEDeOutroBotao(alvo: EventTarget | null, principal: Element | null | undefined): boolean {
    const el = alvo as Element | null
    const botao = el && typeof el.closest === "function" ? el.closest("button") : null
    return !!botao && botao !== principal
}
