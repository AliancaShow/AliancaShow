// AliancaShow (leva 44): os campos da Letra, da Ficha e das notas gravam ao SAIR deles. Ctrl+S ou fechar o app com o cursor dentro salvava o texto
// velho. Aqui o campo e solto antes de salvar, como se a pessoa tivesse clicado fora. Sem imports: entra no fecho da saida por shortcuts.ts e save.ts.

type Campo = HTMLInputElement | HTMLTextAreaElement

function campoAberto(): Campo | null {
    if (typeof document === "undefined") return null
    const el = document.activeElement as Campo | null
    return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") ? el : null
}

/** solta o campo com o cursor (o `change` dele roda na hora). `agora` = sem esperar: o Windows esta desligando */
export function gravarCampoAberto(depois: () => void, { agora = false, devolver = false } = {}) {
    const campo = campoAberto()
    if (!campo) return depois()

    const inicio = campo.selectionStart
    const fim = campo.selectionEnd
    campo.blur()
    if (agora) return depois()

    // um tique: ha campo que grava num setTimeout depois do `change`
    setTimeout(() => {
        if (devolver && campo.isConnected && (!document.activeElement || document.activeElement === document.body)) {
            campo.focus({ preventScroll: true })
            if (inicio !== null) campo.setSelectionRange(inicio, fim)
        }
        depois()
    }, 20)
}
