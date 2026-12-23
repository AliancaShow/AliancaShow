// Leva 44: as duas cores da luz ambiente, tiradas do fundo que esta no ar (pontos RGBA de uma miniatura minuscula). Pura.
type Cor = { r: number; g: number; b: number }

const soma = (v: Cor[]) => v.reduce((a, c) => ({ r: a.r + c.r, g: a.g + c.g, b: a.b + c.b }), { r: 0, g: 0, b: 0 })
const media = (v: Cor[]): Cor => {
    const s = soma(v)
    return { r: s.r / v.length, g: s.g / v.length, b: s.b / v.length }
}
const vivacidade = (c: Cor) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)
const brilho = (c: Cor) => Math.max(c.r, c.g, c.b)

/** saturacao maxima da luz: cor pura (um fundo azul chapado) virava neon em volta dos paineis */
const SATURACAO = 0.62

/** brilho e saturacao presos ao teto (a luz nunca compete com o texto), sem mudar o tom */
function prender(c: Cor, teto: number): string {
    const max = brilho(c)
    const sat = max ? vivacidade(c) / max : 0
    const m = sat > SATURACAO ? SATURACAO / sat : 1
    const k = max > teto ? teto / max : 1
    const canal = (v: number) => Math.round((max - (max - v) * m) * k)
    return `rgb(${canal(c.r)}, ${canal(c.g)}, ${canal(c.b)})`
}

/** [cor viva, cor de base]; null = fundo preto ou transparente (sem luz) */
export function coresDaLuz(pontos: ArrayLike<number>): [string, string] | null {
    const cores: Cor[] = []
    for (let i = 0; i + 3 < pontos.length; i += 4) if (pontos[i + 3] > 40) cores.push({ r: pontos[i], g: pontos[i + 1], b: pontos[i + 2] })
    if (!cores.length) return null
    const base = media(cores)
    if (brilho(base) < 10) return null
    const vivas = [...cores].sort((a, b) => vivacidade(b) - vivacidade(a)).slice(0, Math.max(1, Math.ceil(cores.length / 6)))
    return [prender(media(vivas), 176), prender(base, 112)]
}
