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

import { activeProject, categories, outputs, projects, shows, showsCache, special, styles, templates } from "../stores"
import { criarIrmaosQueFaltam, gravarLingua, irmaoDoProjetor, ligarLingua, problemaDoModeloNasSaidas, refazerIndice, refazerIrmaosVelhos, criarModeloIrmao, tirarLingua } from "./aliancaLingua"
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

describe("leva 42: saida em Sem modelo usa o modelo da musica", () => {
    const comModelo = (template: string | null, m: any = musica()) => ({ ...m, settings: { ...m.settings, template } })
    beforeEach(() => {
        styles.set({ s1: { name: "Telão" } } as any)
        categories.set({ song: { name: "Músicas", icon: "song" } } as any)
        shows.set({ x: { name: "M", category: "song" } } as any)
        projects.set({ p: { name: "Culto", shows: [{ id: "x" }] } } as any)
        activeProject.set("p")
        showsCache.set({ x: comModelo("m") } as any)
        ligarLingua(null)
    })
    it("ligar cria o irmao sozinho, uma vez so, e a pilula fica sem problema", () => {
        expect(problemaDoModeloNasSaidas("en")).toBe(`M: ${TEXTO_DO_PROBLEMA.semIrmao}`)
        ligarLingua("en")
        const t: any = get(templates)
        const id = t.m.settings.aliancaLingua
        expect(t[id].settings.aliancaLinguaIrmao).toBe(true)
        expect(irmaoDoProjetor("x")).toBe(t[id])
        expect(problemaDoModeloNasSaidas("en")).toBeNull()
        expect(criarIrmaosQueFaltam(true, "en")).toBe(0)
        expect(criarIrmaosQueFaltam(false, "en")).toBe(0)
    })
    it("musica com a lingua e sem modelo: problema com o nome dela; sem a lingua: nenhum irmao nasce", () => {
        showsCache.set({ x: comModelo(null) } as any)
        expect(problemaDoModeloNasSaidas("en")).toBe(`M: ${TEXTO_DO_PROBLEMA.semModelo}`)
        const limpa: any = comModelo("m")
        delete limpa.slides.a.aliancaLinguas
        showsCache.set({ x: limpa } as any)
        expect(problemaDoModeloNasSaidas("en")).toBeNull()
        expect(criarIrmaosQueFaltam(true, "en")).toBe(0)
    })
    it("slide com modelo proprio tambem ganha o irmao dele; musica que ja usa um irmao nao gera outro", () => {
        templates.update((a: any) => ({ ...a, capa: { ...JSON.parse(JSON.stringify(MODELO)), name: "Capa" } }))
        const m: any = comModelo("m")
        m.slides.a.settings = { template: "capa" }
        showsCache.set({ x: m } as any)
        expect(criarIrmaosQueFaltam(true, "en")).toBe(2)
        const id = (get(templates) as any).m.settings.aliancaLingua
        showsCache.set({ x: comModelo(id) } as any)
        expect(criarIrmaosQueFaltam(true, "en")).toBe(0)
        expect(irmaoDoProjetor("x")).toBe((get(templates) as any)[id])
    })
    it("modelo duplicado (mesmo ponteiro) ganha irmao proprio: refazer termina, sem laco", () => {
        const dono = criarModeloIrmao("m")!
        templates.update((a: any) => {
            const copia = JSON.parse(JSON.stringify(a.m))
            copia.items[0].style = "top:500px;height:343px;"
            return { ...a, copia }
        })
        expect(refazerIrmaosVelhos()).toBe(1)
        expect(refazerIrmaosVelhos()).toBe(0)
        const t: any = get(templates)
        expect(t.m.settings.aliancaLingua).toBe(dono)
        expect(t.copia.settings.aliancaLingua).not.toBe(dono)
        expect(t[dono].items[0].style).toContain("top:132px")
    })
    it("musica bloqueada nao e gravada", () => {
        showsCache.set({ x: { ...comModelo("m"), locked: true } } as any)
        expect(gravarLingua("x", "en", [], null, 0)).toBe(false)
        expect(efeitos.history).not.toHaveBeenCalled()
    })
})
