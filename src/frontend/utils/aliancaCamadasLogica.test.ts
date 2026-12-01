import { describe, expect, it } from "vitest"
import { camadasDoNoAr, type EntradaCamadas } from "./aliancaCamadasLogica"

const limpo: EntradaCamadas = { fundoLimpo: true, textoLimpo: true, sobreposicaoLimpa: true, efeitosLimpos: true, audioLimpo: true, travada: false }

describe("camadasDoNoAr", () => {
    it("tudo limpo: nenhuma camada no ar, todas desabilitadas, na ordem do prototipo", () => {
        const c = camadasDoNoAr(limpo)
        expect(c.map((x) => x.id)).toEqual(["sobre", "texto", "fundo", "audio"])
        expect(c.every((x) => !x.noAr && x.desabilitada)).toBe(true)
    })
    it("fundo e texto no ar", () => {
        const c = camadasDoNoAr({ ...limpo, fundoLimpo: false, textoLimpo: false })
        expect(c.filter((x) => x.noAr).map((x) => x.id)).toEqual(["texto", "fundo"])
    })
    it("efeito sem sobreposicao conta como sobreposicao no ar (F3 limpa os dois)", () => {
        expect(camadasDoNoAr({ ...limpo, efeitosLimpos: false })[0].noAr).toBe(true)
    })
    it("saida travada desabilita tudo", () => {
        const c = camadasDoNoAr({ ...limpo, fundoLimpo: false, travada: true })
        expect(c.every((x) => x.desabilitada)).toBe(true)
    })
    it("D9: Spotify tocando acende a camada Audio e habilita F4, mesmo com o resto limpo", () => {
        const e = { ...limpo, spotifyTocando: true }
        const audio = camadasDoNoAr(e).find((x) => x.id === "audio")!
        expect(audio.noAr).toBe(true)
        expect(audio.desabilitada).toBe(false)
        expect(
            camadasDoNoAr(e)
                .filter((x) => x.noAr)
                .map((x) => x.id)
        ).toEqual(["audio"])
    })
    it("D9: Spotify tocando com a saida travada continua desabilitado", () => {
        const e = { ...limpo, spotifyTocando: true, travada: true }
        expect(camadasDoNoAr(e).find((x) => x.id === "audio")!.desabilitada).toBe(true)
    })
})

import { proporcaoDaSaida } from "./aliancaCamadasLogica"
describe("proporcaoDaSaida", () => {
    it("reduz", () => {
        expect(proporcaoDaSaida(1920, 1080)).toBe("16:9")
        expect(proporcaoDaSaida(3840, 1280)).toBe("3:1")
        expect(proporcaoDaSaida(0, 0)).toBe("16:9")
    })
})

import { limparTudoInerte } from "./aliancaCamadasLogica"
describe("limparTudoInerte (Limpar tudo no menu da pilula)", () => {
    const base = { telaoLimpo: true, audioSemMicrofoneLimpo: true, travada: false, spotifyTocando: false }
    it("telao limpo e sem audio: inerte", () => expect(limparTudoInerte(base)).toBe(true))
    it("algo no telao: clicavel", () => expect(limparTudoInerte({ ...base, telaoLimpo: false })).toBe(false))
    it("audio (nao microfone) tocando: clicavel", () => expect(limparTudoInerte({ ...base, audioSemMicrofoneLimpo: false })).toBe(false))
    it("Spotify tocando com o telao limpo: clicavel (o clique para o Spotify)", () => expect(limparTudoInerte({ ...base, spotifyTocando: true })).toBe(false))
    it("congelado: inerte mesmo com algo no ar", () => expect(limparTudoInerte({ ...base, telaoLimpo: false, travada: true })).toBe(true))
})
