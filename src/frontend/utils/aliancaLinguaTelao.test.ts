// Leva 42: o caminho REAL da saida (components/helpers/output.ts) com a saida em "Sem modelo". So as bordas (IPC, janela, audio) sao trocadas.
import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
    const g: any = globalThis
    const no = () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, setAttribute() {}, addEventListener() {} })
    g.window ??= Object.assign(g, { addEventListener() {}, removeEventListener() {}, location: { href: "" }, matchMedia: () => ({ matches: false, addEventListener() {} }) })
    g.document ??= { ...no(), createElement: no, querySelector: () => null, querySelectorAll: () => [], body: no(), documentElement: no() }
    g.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} }
})
vi.mock("../components/actions/actions", () => ({ customActionActivation: vi.fn(), runAction: vi.fn() }))
vi.mock("../components/output/clear", () => ({ clearBackground: vi.fn(), clearSlide: vi.fn() }))
vi.mock("../components/media/video/videoPlayer", () => ({ VideoPlayer: {} }))
vi.mock("../audio/audioAnalyser", () => ({ AudioAnalyser: {} }))
vi.mock("pdfjs-dist", () => ({ getDocument: vi.fn(), GlobalWorkerOptions: {} }))
vi.mock("../components/helpers/historyActions", () => ({ historyActions: vi.fn() }))
vi.mock("../components/helpers/historyHelpers", () => ({ _updaters: {} }))
vi.mock("../components/helpers/history", () => ({ history: vi.fn(), historyAwait: vi.fn() }))
vi.mock("../components/edit/scripts/itemHelpers", () => ({ addItem: vi.fn(), getEditItems: () => [], rearrangeItems: vi.fn(), getItemsWithConditions: () => [], DEFAULT_ITEM_STYLE: "" }))
vi.mock("../components/edit/values/boxes", () => ({ boxes: {}, itemBoxes: {}, setBoxInputValue: vi.fn() }))
vi.mock("./popup", () => ({ confirmCustom: vi.fn() }))
vi.mock("./stageTalk", () => ({ hasStageStreamViewers: () => false, sendBackgroundToStage: vi.fn() }))

import { getStyleTemplate, setTemplateStyle } from "../components/helpers/output"
import { outputs, showsCache, templates } from "../stores"
import { irmaoDoModelo } from "./aliancaLinguaLogica"

const ESTILO = "font-size: 84px;"
const modelo = (settings: any = {}, top = 132) => ({ name: "Letras", color: null, category: null, settings, items: [{ type: "text", style: `top:${top}px;height:343px;`, align: "", lines: [{ align: "", text: [{ value: "", style: ESTILO }] }] }] })
const caixa = (l: string[]) => ({ type: "text", style: "top:132px;height:343px;", align: "", lines: l.map((t) => ({ align: "", text: [{ value: t, style: ESTILO }] })) })
const show = (template: string | null, en: boolean) => ({
    name: "M",
    category: "song",
    settings: { activeLayout: "L", template },
    timestamps: {},
    meta: {},
    media: {},
    layouts: { L: { name: "", notes: "", slides: [{ id: "a" }, { id: "b" }] } },
    slides: {
        a: { group: "V", items: [caixa(["Um", "Dois"])], ...(en ? { aliancaLinguas: { en: { linhas: ["One", "Two"] } } } : {}) },
        b: { group: "C", items: [caixa(["Tres"])] }
    }
})
const out = (id: string, index = 0): any => ({ id, layout: "L", index })
const itens = (id: string, s: string) => JSON.parse(JSON.stringify((get(showsCache) as any)[id].slides[s].items))
const textos = (i: any[]) => i.flatMap((x) => x.lines.map((l: any) => l.text.map((t: any) => t.value).join("|")))
const LIGADA: any = { name: "LED", aliancaLingua: "en" }
const DESLIGADA: any = { name: "LED" }

beforeEach(() => {
    const m: any = modelo({ backgroundColor: "#f00", backgroundPath: "x.png" })
    const capa: any = modelo({}, 300)
    const irmao = irmaoDoModelo(m, "Letras + 2ª língua")
    const irmaoCapa = irmaoDoModelo(capa, "Capa + 2ª língua")
    m.settings.aliancaLingua = "irmao"
    capa.settings.aliancaLingua = "irmaoCapa"
    templates.set({ m, irmao, capa, irmaoCapa } as any)
    outputs.set({ tel: { name: "LED", enabled: true } } as any)
    showsCache.set({ com: show("m", true), sem: show("m", false), solta: show(null, true) } as any)
})

describe("saida Sem modelo", () => {
    it("ligada: PT e EN intercalados, PT a 76, sem fundo nem cor do modelo", () => {
        const r = setTemplateStyle(out("com"), LIGADA, itens("com", "a"), "tel")
        expect(textos(r)).toEqual(["Um|One", "Dois|Two"])
        expect((r[0] as any).lines[0].text[0].style).toContain("76px")
        const s: any = getStyleTemplate(out("com"), LIGADA)!.settings
        expect(s.backgroundColor).toBeUndefined()
        expect(s.backgroundPath).toBeUndefined()
    })
    it("reaplicar sobre os itens prontos (so o estilo mudou) nao duplica e da o mesmo resultado", () => {
        const um = setTemplateStyle(out("com"), LIGADA, itens("com", "a"), "tel")
        const dois = setTemplateStyle(out("com"), { ...LIGADA, transition: {} }, JSON.parse(JSON.stringify(um)), "tel")
        expect(dois).toEqual(um)
        expect(textos(setTemplateStyle(out("com"), DESLIGADA, JSON.parse(JSON.stringify(um)), "tel"))).toEqual(["Um", "Dois"])
    })
    it("desligada, musica sem a lingua ou sem modelo: os itens saem como entraram", () => {
        for (const [id, estilo] of [
            ["com", DESLIGADA],
            ["sem", LIGADA],
            ["solta", LIGADA]
        ] as const) {
            expect(setTemplateStyle(out(id), estilo, itens(id, "a"), "tel"), id).toEqual(itens(id, "a"))
            expect(getStyleTemplate(out(id), estilo)).toEqual({})
        }
    })
    it("slide sem traducao da musica traduzida: so PT, no mesmo tamanho; slide com modelo proprio usa o irmao dele", () => {
        const r = setTemplateStyle(out("com", 1), LIGADA, itens("com", "b"), "tel")
        expect(textos(r)).toEqual(["Tres"])
        expect((r[0] as any).lines[0].text[0].style).toContain("76px")
        showsCache.update((a: any) => ((a.com.slides.a.settings = { template: "capa" }), a))
        expect((setTemplateStyle(out("com"), LIGADA, itens("com", "a"), "tel")[0] as any).style).toContain("top:300px")
    })
})

describe("saida COM modelo: como antes", () => {
    it("usa o irmao da saida, inteiro, e tambem nao duplica", () => {
        const estilo: any = { ...LIGADA, template: "m" }
        expect(getStyleTemplate(out("com"), estilo)).toBe((get(templates) as any).irmao)
        const um = setTemplateStyle(out("com"), estilo, itens("com", "a"), "tel")
        expect(textos(um)).toEqual(["Um|One", "Dois|Two"])
        expect(setTemplateStyle(out("com"), estilo, JSON.parse(JSON.stringify(um)), "tel")).toEqual(um)
    })
})
