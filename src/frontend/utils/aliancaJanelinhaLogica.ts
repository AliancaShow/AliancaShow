// AliancaShow (cabine 27/nov, "geral de codigo"): a posicao de uma janelinha presa a um campo (AliancaJanelinha): paleta de cor, menu de
// escolha. Pura, sem DOM, para o teste.

export type Retangulo = { left: number; top: number; right: number; bottom: number }
export type Tamanho = { w: number; h: number }

export type Alinhamento = "direita" | "esquerda"

/**
 * Onde uma janelinha (paleta de cor, menu de escolha) abre, em coordenadas da janela para `position: fixed`: logo abaixo do campo, a `vao` px,
 * alinhada a borda direita do campo (cresce para dentro do painel) ou a esquerda. Sem espaco embaixo e com mais espaco em cima, abre em cima.
 * Nunca sai da janela (margem `borda`). `alturaMax` e o espaco disponivel no lado escolhido (para a janelinha rolar por dentro).
 */
export function posicionarJanelinha(campo: Retangulo, janelinha: Tamanho, janela: Tamanho, { vao = 6, borda = 8, alinhar = "direita" as Alinhamento } = {}): { left: number; top: number; acima: boolean; alturaMax: number } {
    let left = alinhar === "direita" ? campo.right - janelinha.w : campo.left
    if (left < borda) left = Math.min(campo.left, janela.w - janelinha.w - borda)
    left = Math.max(borda, Math.min(left, janela.w - janelinha.w - borda))

    const espacoEmbaixo = janela.h - borda - (campo.bottom + vao)
    const espacoEmCima = campo.top - vao - borda
    const acima = janelinha.h > espacoEmbaixo && espacoEmCima > espacoEmbaixo
    const alturaMax = Math.max(0, acima ? espacoEmCima : espacoEmbaixo)
    const altura = Math.min(janelinha.h, alturaMax)
    const top = acima ? campo.top - vao - altura : campo.bottom + vao
    return { left: Math.round(left), top: Math.round(Math.max(borda, top)), acima, alturaMax: Math.round(alturaMax) }
}
