// AliancaShow (revisao 27/nov, "aprovo teclas-campos"): UMA regra para "esta tecla e do campo onde o operador esta digitando". Havia quatro
// (shortcuts.ts so olhava a classe `edit` no elemento em foco; aliancaModo e aliancaSegueTeclado tinham copias iguais de outra regra; o
// EditTools olhava `.edit` por ancestral). Campo sem `edit` deixava o ESPACO mandar o proximo slide ao telao, o Backspace apagar o item
// selecionado e as setas andarem o slide ou moverem a caixa. A classe `edit` continua valendo (convencao do FreeShow), mas o campo nativo
// tambem conta, com ou sem ela. Sem dependencias, para o teste.

/** tipos de <input> que nao recebem texto: a tecla continua sendo atalho */
const INPUT_SEM_TEXTO = new Set(["button", "checkbox", "radio", "range", "submit", "reset", "file", "image", "color", "hidden"])

type Alvo = { closest?: (seletor: string) => unknown; tagName?: string; type?: string; isContentEditable?: boolean } | null | undefined

export function ehCampoDeDigitar(alvo: Alvo | EventTarget): boolean {
    const el = alvo as Alvo
    if (!el || typeof el.closest !== "function") return false
    if (el.isContentEditable) return true
    const tag = String(el.tagName || "").toUpperCase()
    if (tag === "TEXTAREA" || tag === "SELECT") return true
    if (tag === "INPUT") return !INPUT_SEM_TEXTO.has(String(el.type || "text").toLowerCase())
    // dentro de uma area de edicao (caixa de texto do slide, celula de tabela, acordes) ou de um campo marcado com `edit`
    return !!el.closest('.edit, [contenteditable="true"]')
}
