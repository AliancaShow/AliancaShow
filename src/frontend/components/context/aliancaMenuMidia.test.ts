import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ tirar: vi.fn(() => 1), apagar: vi.fn(async () => 1), confirmar: vi.fn(async () => true), aviso: vi.fn() }))
vi.mock("../../utils/aliancaBibliotecaMidia", () => ({ tirarDaBiblioteca: m.tirar, apagarDoComputador: m.apagar }))
vi.mock("../../utils/popup", () => ({ confirmCustom: m.confirmar }))
vi.mock("../../utils/common", () => ({ newToast: m.aviso }))
vi.mock("../../utils/aliancaFalha", () => ({ falhaAlta: vi.fn() }))
import { acaoDaMidia, criarItensDaMidia } from "./aliancaMenuMidia"

const sel = { id: "media", data: [{ path: "C:/a.mp4" }, { path: "C:/b.jpg" }] }
const passar = () => new Promise((r) => setTimeout(r, 0))
beforeEach(() => vi.clearAllMocks())

describe("leva 45: o menu da midia (tambem em Mostrar)", () => {
    it("Tirar e Apagar sem condicao de tela; o nome do que mostra o arquivo", () => {
        const itens = criarItensDaMidia()
        expect(itens.alianca_tirar_bib.style).toBeUndefined()
        expect(itens.alianca_apagar_pc.style).toBeUndefined()
        expect(itens.system_open.label).toBe("Mostrar local do arquivo")
    })
    it("Tirar pergunta antes; com nao, nada sai", async () => {
        m.confirmar.mockResolvedValueOnce(false)
        expect(acaoDaMidia({ id: "alianca_tirar_bib", sel })).toBe(true)
        await passar()
        expect(m.tirar).not.toHaveBeenCalled()
        acaoDaMidia({ id: "alianca_tirar_bib", sel })
        await passar()
        expect(m.tirar).toHaveBeenCalledWith(["C:/a.mp4", "C:/b.jpg"])
    })
    it("Apagar vai direto para a caixa unica do Windows", async () => {
        acaoDaMidia({ id: "alianca_apagar_pc", sel })
        await passar()
        expect(m.confirmar).not.toHaveBeenCalled()
        expect(m.apagar).toHaveBeenCalledWith(["C:/a.mp4", "C:/b.jpg"])
    })
    it("sem selecao avisa; outro item nao e daqui", () => {
        expect(acaoDaMidia({ id: "alianca_tirar_bib", sel: { data: [] } })).toBe(true)
        expect(m.aviso).toHaveBeenCalled()
        expect(acaoDaMidia({ id: "system_open", sel })).toBe(false)
    })
})
