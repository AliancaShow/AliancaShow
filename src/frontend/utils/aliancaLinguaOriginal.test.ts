import { describe, expect, it } from "vitest"
import { escolherResultado, lerOriginal, pareceOutraLingua, primeiroArtista } from "./aliancaLinguaOriginal"

describe("lerOriginal: o artista e o ultimo par de parenteses", () => {
    it.each([
        ["Champion (Bethel Music)", "Champion", "Bethel Music"],
        ["Open Heaven (River Wild) (Hillsong Worship)", "Open Heaven (River Wild)", "Hillsong Worship"],
        ["Raise a Hallelujah (Bethel Music (Jonathan David & Melissa Helser))", "Raise a Hallelujah", "Bethel Music (Jonathan David & Melissa Helser)"],
        ["You Are Alpha and Omega", "You Are Alpha and Omega", ""]
    ])("%s", (o, titulo, artista) => expect(lerOriginal(o)).toEqual({ titulo, artista }))
    it("vazio ou estranho nao quebra", () => {
        expect(lerOriginal("")).toBeNull()
        expect(lerOriginal(undefined)).toBeNull()
        expect(lerOriginal("(so isto)")).toEqual({ titulo: "(so isto)", artista: "" })
    })
    it("primeiroArtista", () => {
        expect(primeiroArtista("Jesus Culture / Will Reagan & United Pursuit")).toBe("Jesus Culture")
        expect(primeiroArtista("Elevation Worship (feat. Chris Brown)")).toBe("Elevation Worship")
        expect(primeiroArtista("Kari Jobe & Cody Carnes / Elevation Worship")).toBe("Kari Jobe & Cody Carnes")
    })
})

describe("escolherResultado: so com titulo e artista batendo", () => {
    const r = (title: string, artist: string) => ({ title, artist })
    it("acha o certo, ignora acento, caixa e parenteses", () => {
        const certo = r("Oceans", "Hillsong UNITED")
        expect(escolherResultado([r("Oceans", "Seafret"), certo], "Oceans (Where Feet May Fail)", "Hillsong UNITED")).toBe(certo)
    })
    it("titulo igual de outro artista, pagina de traducao, artista so com palavra comum e sem artista: null", () => {
        expect(escolherResultado([r("Champion", "Queen")], "Champion", "Bethel Music")).toBeNull()
        expect(escolherResultado([r("Champion", "Genius Traduções Bethel")], "Champion", "Bethel Music")).toBeNull()
        expect(escolherResultado([r("Lion", "Vertical Worship")], "Lion", "Elevation Worship")).toBeNull()
        expect(escolherResultado([r("Lion", "Elevation Worship")], "Lion", "")).toBeNull()
    })
})

describe("escolherResultado: versoes (revisao)", () => {
    it("titulo exato antes; outra lingua ou remix nunca; palavra comum do artista nao basta", () => {
        const certo = { title: "The Blessing", artist: "Kari Jobe" }
        expect(escolherResultado([{ title: "The Blessing (Spanish)", artist: "Kari Jobe" }, { title: "The Blessing (Live)", artist: "Kari Jobe" }, certo], "The Blessing", "Kari Jobe")).toBe(certo)
        expect(escolherResultado([{ title: "Alive", artist: "City Slickers" }], "Alive", "Maverick City Music")).toBeNull()
    })
})

describe("pareceOutraLingua", () => {
    it("ingles passa; portugues e espanhol avisam; curto nao opina", () => {
        expect(pareceOutraLingua("the river is wide and the boat is ready for you and we will go to my home in the morning")).toBeNull()
        expect(pareceOutraLingua("o barco que está no rio é meu e eu não sei o que fazer com a minha vela em um dia de sol")).toBe("português")
        expect(pareceOutraLingua("el barco que está en el río es mi casa y yo no sé con quien ir a los campos del sur")).toBe("espanhol")
        expect(pareceOutraLingua("que o meu")).toBeNull()
    })
})
