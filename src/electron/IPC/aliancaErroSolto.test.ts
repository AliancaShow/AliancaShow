// Leva K (revisao M5): o handler de erro solto do main nunca lanca (o codigo 7 calado), filtra e nao repete rejeicoes no error_log
import { afterEach, describe, expect, it, vi } from "vitest"
import { criarTratarErroSolto, ligarErrosSoltos } from "./aliancaErroSolto"

afterEach(() => vi.restoreAllMocks())

describe("tratarErroSolto", () => {
    it("throw de nao-Error ('x', null, undefined, objeto) e gravado sem lancar", () => {
        const gravados: unknown[] = []
        const tratar = criarTratarErroSolto({ gravar: (e) => gravados.push(e) })
        for (const v of ["x", null, undefined, { code: 1 }, 42]) expect(tratar(v)).toBe("gravado")
        expect(gravados).toEqual(["x", null, undefined, { code: 1 }, 42])
    })
    it("mensagem do ERROR_FILTER: nao vai ao error_log", () => {
        const gravar = vi.fn()
        const tratar = criarTratarErroSolto({ gravar })
        expect(tratar(new Error("ENOENT: no such file or directory, open 'C:/x'"))).toBe("filtrado")
        expect(tratar("crash_reporter::DumpWithoutCrashing")).toBe("filtrado")
        expect(gravar).not.toHaveBeenCalled()
    })
    it("o gravar (logError) que lanca nao escapa (antes: codigo 7)", () => {
        const queixa = vi.fn()
        const tratar = criarTratarErroSolto({
            gravar: () => {
                throw new Error("EPERM ao gravar error_log.json")
            },
            queixa
        })
        expect(() => tratar(new Error("boom"))).not.toThrow()
        expect(tratar(new Error("boom"))).toBe("falhou")
        expect(queixa).toHaveBeenCalled()
    })
    it("nem a queixa que lanca escapa", () => {
        const tratar = criarTratarErroSolto({
            gravar: () => {
                throw "a"
            },
            queixa: () => {
                throw "b"
            }
        })
        expect(() => tratar(null)).not.toThrow()
    })
    it("M1: rejeicoes repetidas so a primeira vai ao error_log; excecoes seguem uma a uma", () => {
        const gravar = vi.fn()
        const tratar = criarTratarErroSolto({ gravar })
        expect(tratar(new Error("ERR_NAME_NOT_RESOLVED"), "Unhandled Rejection")).toBe("gravado")
        expect(tratar(new Error("ERR_NAME_NOT_RESOLVED"), "Unhandled Rejection")).toBe("repetida")
        expect(tratar(new Error("outra"), "Unhandled Rejection")).toBe("gravado")
        tratar(new Error("e"))
        tratar(new Error("e"))
        expect(gravar).toHaveBeenCalledTimes(4)
    })
})

describe("catchErrors (ligarErrosSoltos)", () => {
    it("liga uncaughtException e unhandledRejection; os ouvintes nunca lancam com throw 'x', null e mensagem filtrada", () => {
        const ouvintes: Record<string, (...a: any[]) => void> = {}
        vi.spyOn(process, "on").mockImplementation(((ev: string, fn: any) => {
            ouvintes[ev] = fn
            return process
        }) as any)
        const gravar = vi.fn(() => {
            throw new Error("store quebrado")
        })
        ligarErrosSoltos(criarTratarErroSolto({ gravar, queixa: () => {} }))
        expect(Object.keys(ouvintes).sort()).toEqual(["uncaughtException", "unhandledRejection"])
        expect(() => ouvintes.uncaughtException("x")).not.toThrow()
        expect(() => ouvintes.uncaughtException(null)).not.toThrow()
        expect(() => ouvintes.uncaughtException(new Error("x ::internal:: y"))).not.toThrow()
        expect(() => ouvintes.unhandledRejection(undefined)).not.toThrow()
        expect(gravar).toHaveBeenCalledTimes(3) // o filtrado nao chega a gravar
    })
})
