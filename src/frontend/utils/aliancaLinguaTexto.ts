// Leva 43: a segunda lingua no modo "So texto" do Mostrar. Puro; fica fora do aliancaLinguaSaida porque aquele e do telao (fecho).
import { linguaDoSlide, linhasDaLetra, oQueMostrar } from "./aliancaLinguaSaida"

type SlideComLingua = Parameters<typeof linhasDaLetra>[0]
const cheio = (t: unknown) => typeof t === "string" && t.trim().length > 0

/** modo "So texto" do Mostrar: as linhas do slide, cada uma com a traducao embaixo (o bloco vai sob a ultima linha da letra). Sem a lingua: so as linhas */
export function linhasComLingua(linhas: string[], slide: SlideComLingua, codigo: string | null | undefined): { pt: string; trad: string[] }[] {
    const r = linhas.map((pt) => ({ pt, trad: [] as string[] }))
    const letra = linhasDaLetra(slide)
    const o = oQueMostrar(linguaDoSlide(slide, codigo), letra.length)
    if (!o || !r.length) return r
    let k = 0
    let ultima = -1
    letra.forEach((t, j) => {
        if (!cheio(t)) return
        const i = linhas.findIndex((l, x) => x >= k && l.trim() === t.trim())
        if (i < 0) return
        k = i + 1
        ultima = i
        if (o.pares && cheio(o.pares[j])) r[i].trad = [o.pares[j]]
    })
    if (o.bloco) r[ultima < 0 ? r.length - 1 : ultima].trad = o.bloco
    return r
}
