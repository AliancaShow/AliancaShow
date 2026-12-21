import { describe, expect, it } from "vitest"
import { cartoesDoShow, secoesDoOriginal } from "./aliancaLinguaAlinhar"
import { alinharPorSequencia, slidesCheios, sugerir } from "./aliancaLinguaSequencia"

// letras inventadas para o teste. Como nas musicas importadas: cada slide e um grupo proprio, todos "Verso"
const show = (slides: string[][], grupo: (i: number) => string = () => "verse"): any => ({
    settings: { activeLayout: "L" },
    layouts: { L: { slides: slides.map((_, i) => ({ id: `s${i}` })) } },
    slides: Object.fromEntries(slides.map((l, i) => [`s${i}`, { group: "Verso", globalGroup: grupo(i), items: [{ type: "text", lines: l.map((t) => ({ align: "", text: [{ value: t, style: "" }] })) }] }]))
})
const PT = [["Santo é o Senhor"], ["A Tua luz brilha na noite"], ["Meu coração canta"], ["Tu és o meu Rei"], ["Santo é o Senhor"], ["No deserto", "abres um caminho"], ["Tu és o meu Rei"]]
const EN = "[Verse 1]\nHoly is the Lord\nYour light is shining in the night\nMy heart will sing\n\n[Chorus]\nYou are my King\n(You are my King)\nOh, oh-oh\n\n[Verse 2]\nIn the desert\nYou make a way\n\n[Chorus]\nYou are my King"
const trad = (r: any) => r.cartoes.map((c: any) => c.trad.join("|"))

describe("encaixe pela ordem (tudo marcado Verso)", () => {
    it("cada slide com a sua linha; o repetido recebe a mesma; segunda voz e oh-oh ficam fora", () => {
        const r = sugerir(cartoesDoShow(show(PT), "en"), secoesDoOriginal(EN))
        expect(r.pelaOrdem).toBe(true)
        expect(trad(r)).toEqual(["Holy is the Lord", "Your light is shining in the night", "My heart will sing", "You are my King", "Holy is the Lord", "In the desert|You make a way", "You are my King"])
        expect(r.sobrando).toEqual([])
    })
    it("linha longa em ingles cobre dois slides curtos (corta na virgula)", () => {
        const r = alinharPorSequencia(cartoesDoShow(show([["Todos os dias"], ["estou em Tuas mãos"]]), "en"), secoesDoOriginal("All of the days, I am in Your hands"))
        expect(trad(r)).toEqual(["All of the days,", "I am in Your hands"])
    })
    it("slide sem par fica vazio, e nada quebra com lista vazia", () => {
        const c = cartoesDoShow(show([["Santo é o Senhor"], ["Uma ponte que só existe na versão em português"], ["Tu és o meu Rei"]]), "en")
        const r = alinharPorSequencia(c, secoesDoOriginal("Holy is the Lord\nYou are my King"))
        expect(trad(r)).toEqual(["Holy is the Lord", "", "You are my King"])
        expect(slidesCheios(r.cartoes)).toBe(2)
        expect(slidesCheios(alinharPorSequencia(c, []).cartoes)).toBe(0)
        expect(alinharPorSequencia([], secoesDoOriginal(EN)).cartoes).toEqual([])
    })
    it("musica com as partes certas continua pelo encaixe das partes; os cartoes de entrada nao mudam", () => {
        const c = cartoesDoShow(
            show([["Santo é o Senhor"], ["Tu és o meu Rei"]], (i) => (i ? "chorus" : "verse")),
            "en"
        )
        const antes = JSON.stringify(c)
        const r = sugerir(c, secoesDoOriginal("[Chorus]\nYou are my King\n\n[Verse]\nHoly is the Lord"))
        expect(r.pelaOrdem).toBe(false)
        expect(trad(r)).toEqual(["Holy is the Lord", "You are my King"])
        expect(JSON.stringify(c)).toBe(antes)
    })
})

describe("texto do site nao vai ao telao", () => {
    it("cabecalho colado na 1a linha, cabecalho sozinho e rodape saem", () => {
        expect(secoesDoOriginal("8 ContributorsUma Musica LyricsHoly is the Lord\nYou are my King12Embed").flatMap((s) => s.linhas)).toEqual(["Holy is the Lord", "You are my King"])
        expect(secoesDoOriginal("1 ContributorUma Musica Lyrics\n[Verse 1]\nHoly is the Lord").map((s) => [s.cabecalho, s.linhas])).toEqual([["Verse 1", ["Holy is the Lord"]]])
        expect(secoesDoOriginal("Holy is the Lord\nYou are my King").flatMap((s) => s.linhas)).toHaveLength(2)
    })
})
