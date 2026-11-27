import { describe, expect, it } from "vitest"
import { motivoParaNaoColar, pedacoParaColar, perguntaDaCategoria, semModeloMudaAlgo, separarParaColar, showSemModelo } from "./aliancaAplicarModeloLogica"

describe("aplicar modelo: quem pode (05#8)", () => {
    it("musica trancada nao recebe modelo", () => {
        expect(motivoParaNaoColar({ locked: true, category: "louvor" }, {})).toBe("show.locked")
    })
    it("perfil so leitura (global ou da categoria) nao aplica", () => {
        expect(motivoParaNaoColar({ category: "louvor" }, { global: "read" })).toBe("profile.locked")
        expect(motivoParaNaoColar({ category: "louvor" }, { louvor: "read" })).toBe("profile.locked")
        expect(motivoParaNaoColar({ category: "louvor" }, { hinos: "read" })).toBeNull()
    })
    it("sem perfil e destrancada: pode", () => {
        expect(motivoParaNaoColar({ category: null }, null)).toBeNull()
    })
})

describe("Sem modelo: tira o modelo e as caixas que ele colou", () => {
    const show = {
        name: "Musica",
        settings: { template: "m1", aliancaModeloColado: "m1", activeLayout: "l" },
        slides: {
            a: {
                group: "Verso",
                items: [
                    { type: "media", src: "fundo.png", fromTemplate: true },
                    { lines: [{ text: [{ value: "Letra" }] }], style: "top:10px;" }
                ],
                settings: { template: "m2" }
            },
            b: { group: null, items: [{ lines: [{ text: [{ value: "Mais" }] }] }], settings: { template: "m2", color: "#000" } }
        }
    }
    it("modelo da musica e dos slides some; caixa do modelo sai; letra fica", () => {
        const r: any = showSemModelo(show)
        expect(r.settings).toEqual({ template: null, aliancaModeloColado: "", activeLayout: "l" })
        expect(r.slides.a.items).toEqual([{ lines: [{ text: [{ value: "Letra" }] }], style: "top:10px;" }])
        expect(r.slides.a.settings).toBeUndefined()
        expect(r.slides.b.settings).toEqual({ color: "#000" })
    })
    it("nao mexe no original", () => {
        showSemModelo(show)
        expect(show.settings.template).toBe("m1")
        expect(show.slides.a.items.length).toBe(2)
    })
    it("sabe quando nao ha nada a tirar", () => {
        expect(semModeloMudaAlgo(show)).toBe(true)
        expect(semModeloMudaAlgo(showSemModelo(show))).toBe(false)
        expect(semModeloMudaAlgo({ settings: {}, slides: { a: { items: [{ fromTemplate: true }] } } })).toBe(true)
        expect(semModeloMudaAlgo(null)).toBe(false)
    })
})

describe("colar modelo na categoria (05#7)", () => {
    const cache: any = { a: { category: "c" }, b: { category: "c", locked: true }, d: { category: "ro" } }
    it("separa as que recebem das trancadas/so leitura e das que nao carregaram", () => {
        expect(separarParaColar(["a", "b", "d", "x"], cache, { ro: "read" })).toEqual({ aplicar: ["a"], puladas: ["b", "d"], faltando: ["x"] })
    })
    it("o pedaco gravado leva o modelo, zera o ja colado e preserva as marcas do indice", () => {
        expect(pedacoParaColar({ settings: { activeLayout: "l", template: "velho" }, origin: "sirvo", private: true } as any, "m1")).toEqual({
            settings: { activeLayout: "l", template: "m1", aliancaModeloColado: "" },
            origin: "sirvo",
            private: true
        })
        expect(pedacoParaColar({} as any, "m1")).toEqual({ settings: { template: "m1", aliancaModeloColado: "" } })
    })
    it("a pergunta conta so as aplicadas e escapa os nomes", () => {
        const p = perguntaDaCategoria("<b>X</b>", "Louvor", 3, 1)
        expect(p).toContain("em 3 músicas de Louvor")
        expect(p).toContain("1 música trancada")
        expect(p).toContain("&lt;b&gt;X&lt;/b&gt;")
        expect(perguntaDaCategoria("M", "C", 1, 0)).not.toContain("trancada")
        expect(perguntaDaCategoria("M", "C", 1, 0)).toContain("em 1 música de C")
    })
})
