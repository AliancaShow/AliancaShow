import { beforeEach, describe, expect, it, vi } from "vitest"

const gravado = vi.hoisted(() => ({ slides: [] as any[], layouts: [] as any[], falhas: [] as any[], historia: [] as any[] }))
const dados = vi.hoisted(() => ({ shows: {} as any }))
vi.mock("../components/helpers/shows", () => ({
    _show: (id: string) => ({
        slides: (ids: string[]) => ({ set: (v: any) => gravado.slides.push([id, ids, v]) }),
        layouts: (l: string) => ({ set: (v: any) => gravado.layouts.push([id, l, v]) })
    })
}))
vi.mock("../components/helpers/history", () => ({ history: (h: any) => gravado.historia.push(h) }))
vi.mock("../components/helpers/array", () => ({ clone: (v: any) => JSON.parse(JSON.stringify(v)) }))
vi.mock("../stores", () => ({ showsCache: { subscribe: (f: any) => (f(dados.shows), () => {}) } }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: (...a: any[]) => gravado.falhas.push(a) }))

import { fecharNota, gravarNotaDoShow, gravarNotaDoSlide } from "./aliancaNotas"

beforeEach(() => {
    gravado.slides.length = gravado.layouts.length = gravado.falhas.length = gravado.historia.length = 0
    dados.shows = { s: { settings: { activeLayout: "l1" }, slides: { sl1: { notes: "novo", items: [] } }, layouts: { l1: { notes: "novo", slides: [] } } } }
})

describe("notas pelas propriedades de Editar (achado 8)", () => {
    it("nota do slide: grava `notes` no slide do show certo", () => {
        expect(gravarNotaDoSlide("s", "sl1", "", "tocar baixo")).toBe(true)
        expect(gravado.slides).toEqual([["s", ["sl1"], { key: "notes", value: "tocar baixo" }]])
    })
    it("nota do show: grava `notes` no layout ativo", () => {
        expect(gravarNotaDoShow("s", "", "entra no 2o refrao")).toBe(true)
        expect(gravado.layouts).toEqual([["s", "active", { key: "notes", value: "entra no 2o refrao" }]])
    })
    it("texto igual ao atual nao regrava (nao suja o show)", () => {
        gravarNotaDoSlide("s", "sl1", "x", "x")
        gravarNotaDoShow("s", "y", "y")
        expect(gravado.slides.length + gravado.layouts.length).toBe(0)
    })
    it("sem slide ou sem show: falha alta, nada gravado", () => {
        expect(gravarNotaDoSlide("s", "", "", "a")).toBe(false)
        expect(gravarNotaDoShow("", "", "a")).toBe(false)
        expect(gravado.falhas.length).toBe(2)
        expect(gravado.slides.length + gravado.layouts.length).toBe(0)
    })
    it("ao sair do campo a nota entra no desfazer como UM passo, do texto antigo para o novo", () => {
        fecharNota("s", "sl1", "velho", "novo")
        expect(gravado.slides).toEqual([["s", ["sl1"], { key: "notes", value: "velho" }]])
        expect(gravado.historia.length).toBe(1)
        expect(gravado.historia[0].newData.key).toBe("slides")
        expect(gravado.historia[0].newData.data.sl1.notes).toBe("novo")
        fecharNota("s", null, "velho", "novo")
        expect(gravado.historia[1].newData.key).toBe("layouts")
        expect(gravado.historia[1].newData.data.l1.notes).toBe("novo")
    })
    it("sem mudanca, ou com o slide ja apagado: nenhum passo no desfazer", () => {
        fecharNota("s", "sl1", "novo", "novo")
        fecharNota("s", "sumiu", "velho", "novo")
        expect(gravado.historia.length + gravado.slides.length).toBe(0)
    })
})
