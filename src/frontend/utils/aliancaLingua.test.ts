// Leva K, revisao: os efeitos da segunda lingua com as lojas de verdade (historico, setShow e a internet do lote trocados).
import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const efeitos = vi.hoisted(() => ({ history: vi.fn() }))
vi.mock("../components/helpers/history", () => ({ history: efeitos.history }))
vi.mock("../components/helpers/setShow", () => ({ loadShows: vi.fn(async () => {}) }))
vi.mock("./aliancaPartesLote", () => ({ internetDoLote: { perguntar: vi.fn() } }))
vi.mock("./aliancaAvisos", () => ({ avisar: vi.fn() }))
vi.mock("./aliancaModo", () => ({ noAr: () => ({ ids: new Set() }) }))
vi.mock("./aliancaCultoAtual", () => ({ cultoAtualDe: () => null }))
vi.mock("../components/helpers/showActions", () => ({}))

import { outputs, showsCache, special, styles, templates } from "../stores"
import { gravarLingua, problemaDoModeloNasSaidas, refazerIndice, refazerIrmaosVelhos, criarModeloIrmao, tirarLingua } from "./aliancaLingua"
import { cartoesDoShow } from "./aliancaLinguaAlinhar"
import { TEXTO_DO_PROBLEMA, assinaturaDoModelo } from "./aliancaLinguaLogica"

const MODELO = { name: "Letras", settings: {}, items: [{ type: "text", style: "top:132px;height:343px;", lines: [{ align: "", text: [{ value: "", style: "font-size: 84px;" }] }] }] }
const caixa = (l: string[]) => ({ type: "text", lines: l.map((t) => ({ text: [{ value: t }] })) })
const musica = () => ({
    name: "M",
    category: "song",
    settings: { activeLayout: "l" },
    timestamps: { created: 1, modified: 1, used: 1 },
    layouts: { l: { slides: [{ id: "a" }, { id: "b" }] } },
    slides: { a: { group: "V", items: [caixa(["A1", "A2"])], aliancaLinguas: { en: { linhas: ["a1", "a2"] } } }, b: { group: "C", items: [caixa(["B1", "B2"])] } }
})

beforeEach(() => {
    efeitos.history.mockReset()
    templates.set({ m: JSON.parse(JSON.stringify(MODELO)) } as any)
    styles.set({ s1: { name: "Telão", template: "m" } } as any)
    outputs.set({ tel: { name: "Telão", style: "s1", enabled: true } } as any)
    special.set({})
    showsCache.set({ x: musica() } as any)
})

describe("pilula: nunca ambar calada (revisao 4)", () => {
    it("modelo sem irmao, irmao criado, NDI em todas, saida desligada, musica sem modelo", () => {
        expect(problemaDoModeloNasSaidas()).toBe(`Telão: ${TEXTO_DO_PROBLEMA.semIrmao}`)
        criarModeloIrmao("m")
        expect(problemaDoModeloNasSaidas()).toBeNull()
        outputs.update((a: any) => ({ ...a, tel: { ...a.tel, ndi: true } }))
        expect(problemaDoModeloNasSaidas()).toBe(TEXTO_DO_PROBLEMA.nenhumaSaida)
        outputs.update((a: any) => ({ ...a, tel: { ...a.tel, ndi: false, enabled: false } }))
        expect(problemaDoModeloNasSaidas()).toBe(TEXTO_DO_PROBLEMA.nenhumaSaida)
        outputs.update((a: any) => ({ ...a, tel: { ...a.tel, enabled: true } }))
        styles.set({ s1: { name: "Telão" } } as any)
        expect(problemaDoModeloNasSaidas()).toBe(`Telão: ${TEXTO_DO_PROBLEMA.semModelo}`)
    })
})

describe("irmao acompanha o modelo (revisao 8)", () => {
    it("modelo mudou: o irmao e refeito no MESMO id, com a cara nova", () => {
        const id = criarModeloIrmao("m")!
        expect(refazerIrmaosVelhos()).toBe(0)
        templates.update((a: any) => {
            a.m.items[0].style = "top:200px;height:343px;"
            return a
        })
        expect(problemaDoModeloNasSaidas()).toBe(`Telão: ${TEXTO_DO_PROBLEMA.irmaoVelho}`)
        expect(refazerIrmaosVelhos()).toBe(1)
        const t: any = get(templates)
        expect(t.m.settings.aliancaLingua).toBe(id)
        expect(t[id].settings.aliancaLinguaBase).toBe(assinaturaDoModelo(t.m))
        expect(t[id].items[0].style).toContain("top:200px")
        expect(problemaDoModeloNasSaidas()).toBeNull()
    })
})

describe("gravar e tirar (revisao B1)", () => {
    it("gravarLingua e tirarLingua mandam ao historico o show com timestamps.modified novo", () => {
        const cs = cartoesDoShow((get(showsCache) as any).x, "en")
        cs[1].trad = ["b1", "b2"]
        const antes = Date.now()
        expect(gravarLingua("x", "en", [cs[1]], null, 0)).toBe(true)
        const novo = efeitos.history.mock.calls[0][0].newData.data
        expect(novo.timestamps.modified).toBeGreaterThanOrEqual(antes)
        expect(novo.slides.b.aliancaLinguas.en.linhas).toEqual(["b1", "b2"])
        // so o cartao mexido foi regravado: o slide "a" ficou como estava
        expect(novo.slides.a.aliancaLinguas).toEqual({ en: { linhas: ["a1", "a2"] } })
        expect(tirarLingua("x", "en")).toBe(true)
        expect(efeitos.history.mock.calls[1][0].newData.data.timestamps.modified).toBeGreaterThanOrEqual(antes)
    })
})

describe("indice de cobertura (revisao B2)", () => {
    it("ir ao ar (modified/used sobem) nao regrava special nem zera o nao cabe; mudar a traducao refaz; desfazer refaz de novo", () => {
        refazerIndice()
        const i0 = (get(special) as any).aliancaLinguasIndice
        expect(i0.x.en.com).toBe(1)
        special.update((s: any) => ({ ...s, aliancaLinguasIndice: { x: { ...i0.x, en: { ...i0.x.en, naoCabe: 1 } } } }))
        let escritas = 0
        const parar = special.subscribe(() => escritas++)
        escritas = 0
        // a troca de slide: so timestamps
        showsCache.update((a: any) => ({ ...a, x: { ...a.x, timestamps: { created: 1, modified: 999, used: 999 } } }))
        refazerIndice()
        expect(escritas).toBe(0)
        expect((get(special) as any).aliancaLinguasIndice.x.en.naoCabe).toBe(1)
        // a traducao mudou (gravar do editor): refaz
        const antes = JSON.parse(JSON.stringify((get(showsCache) as any).x))
        showsCache.update((a: any) => {
            a.x.slides.b.aliancaLinguas = { en: { linhas: ["b1", "b2"] } }
            return a
        })
        refazerIndice()
        expect((get(special) as any).aliancaLinguasIndice.x.en.com).toBe(2)
        // Ctrl+Z devolve o show de antes (com o mesmo modified!): o indice volta tambem
        showsCache.update((a: any) => ({ ...a, x: antes }))
        refazerIndice()
        expect((get(special) as any).aliancaLinguasIndice.x.en.com).toBe(1)
        parar()
    })
})

describe("musica sem lingua no ar (bateria 1.9.21)", () => {
    it("musica que nunca teve lingua: ir ao ar nao regrava special (o perfil nao vira 'nao salvo' a cada slide)", () => {
        const semLingua = () => ({ ...musica(), slides: { a: { group: "V", items: [caixa(["A1"])] } }, layouts: { l: { slides: [{ id: "a" }] } } })
        showsCache.set({ y: semLingua() } as any)
        refazerIndice()
        let escritas = 0
        const parar = special.subscribe(() => escritas++)
        escritas = 0
        for (const t of [2, 3, 4]) {
            showsCache.update((a: any) => ({ ...a, y: { ...a.y, timestamps: { created: 1, modified: t, used: t } } }))
            refazerIndice()
        }
        expect(escritas).toBe(0)
        expect((get(special) as any).aliancaLinguasIndice?.y).toBeUndefined()
        parar()
    })
})
