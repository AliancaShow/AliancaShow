// ----- AliançaShow · leva 33: a grade virtual da Mídia sem cartão vazio ao rolar -----
// A conta pura do MediaGrid: que índices desenhar (fileiras inteiras) e como chegar lá sem desenhar tudo de uma vez.
// A parte VISÍVEL entra inteira no primeiro passo; a folga (fileiras a mais acima e abaixo) cresce uma fileira por passo (um passo por quadro).

export type JanelaDaGrade = { primeiroVisivel: number; ultimoVisivel: number; primeiro: number; ultimo: number }
export type Faixa = { primeiro: number; ultimo: number }

/** os índices de ITEM visíveis e os da janela com folga (fileiras inteiras), limitados a [0, total-1]. Sem altura de cartão: só a 1a fileira */
export function janelaDaGrade(o: { scrollTop: number; alturaVista: number; alturaCartao: number; colunas: number; folga: number; total: number }): JanelaDaGrade {
    const colunas = Math.max(1, Math.floor(o.colunas) || 1)
    const total = Math.max(0, Math.floor(o.total) || 0)
    const fim = total - 1
    if (!total) return { primeiroVisivel: 0, ultimoVisivel: -1, primeiro: 0, ultimo: -1 }
    if (!(o.alturaCartao > 0)) {
        const u = Math.min(fim, colunas - 1)
        return { primeiroVisivel: 0, ultimoVisivel: u, primeiro: 0, ultimo: u }
    }
    const folga = Math.max(0, Math.floor(o.folga) || 0)
    const fileiras = Math.ceil(total / colunas)
    const ultimaFileira = fileiras - 1
    const fileiraTopo = Math.min(ultimaFileira, Math.max(0, Math.floor(Math.max(0, o.scrollTop) / o.alturaCartao)))
    const fileiraBaixo = Math.min(ultimaFileira, Math.max(fileiraTopo, Math.floor((Math.max(0, o.scrollTop) + Math.max(0, o.alturaVista)) / o.alturaCartao)))
    const deFileira = (f: number) => f * colunas
    const ateFileira = (f: number) => Math.min(fim, (f + 1) * colunas - 1)
    return {
        primeiroVisivel: deFileira(fileiraTopo),
        ultimoVisivel: ateFileira(fileiraBaixo),
        primeiro: deFileira(Math.max(0, fileiraTopo - folga)),
        ultimo: ateFileira(Math.min(ultimaFileira, fileiraBaixo + folga))
    }
}

/**
 * Um passo de `atual` rumo a `alvo`: a parte visível entra inteira; a folga de cada lado cresce no máximo uma fileira por chamada; o que
 * passou da janela sai na hora. Igual a `alvo` (primeiro/ultimo) = chegou.
 */
export function proximoPasso(atual: Faixa, alvo: JanelaDaGrade, colunas: number): Faixa {
    const c = Math.max(1, Math.floor(colunas) || 1)
    if (alvo.ultimo < alvo.primeiro) return { primeiro: alvo.primeiro, ultimo: alvo.ultimo }
    const cobreCima = atual.ultimo >= atual.primeiro && atual.primeiro <= alvo.primeiroVisivel && atual.ultimo >= alvo.primeiroVisivel
    const cobreBaixo = atual.ultimo >= atual.primeiro && atual.ultimo >= alvo.ultimoVisivel && atual.primeiro <= alvo.ultimoVisivel
    const folgaCimaAtual = cobreCima ? Math.floor((alvo.primeiroVisivel - atual.primeiro) / c) : -1
    const folgaBaixoAtual = cobreBaixo ? Math.ceil((atual.ultimo - alvo.ultimoVisivel) / c) : -1
    const folgaCimaAlvo = Math.round((alvo.primeiroVisivel - alvo.primeiro) / c)
    const folgaBaixoAlvo = Math.ceil((alvo.ultimo - alvo.ultimoVisivel) / c)
    const cima = Math.min(folgaCimaAlvo, folgaCimaAtual + 1)
    const baixo = Math.min(folgaBaixoAlvo, folgaBaixoAtual + 1)
    return {
        primeiro: Math.max(alvo.primeiro, alvo.primeiroVisivel - cima * c),
        ultimo: Math.min(alvo.ultimo, alvo.ultimoVisivel + baixo * c)
    }
}

export const chegou = (atual: Faixa, alvo: JanelaDaGrade) => atual.primeiro === alvo.primeiro && atual.ultimo === alvo.ultimo
