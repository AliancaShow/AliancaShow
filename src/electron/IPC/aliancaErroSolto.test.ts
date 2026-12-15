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

describe("ponte da partida (isProd, antes do catchErrors)", () => {
    it("liga um ouvinte que nunca lanca e chama aoErro com a mensagem; o catchErrors tira a ponte e liga os dele (uma ponte so)", async () => {
        vi.resetModules()
        const mod = await import("./aliancaErroSolto")
        const on = vi.spyOn(process, "on").mockImplementation((() => process) as any)
        const off = vi.spyOn(process, "removeListener").mockImplementation((() => process) as any)
        const aoErro = vi.fn()
        mod.ligarPonteDeErro(aoErro)
        mod.ligarPonteDeErro(aoErro)
        expect(on.mock.calls.filter((c) => c[0] === "uncaughtException")).toHaveLength(1)
        const ponte = on.mock.calls[0][1] as (e: unknown) => void
        expect(() => ponte(null)).not.toThrow()
        const erro = new Error("antes do LOADED")
        expect(() => ponte(erro)).not.toThrow()
        expect(aoErro).toHaveBeenLastCalledWith("antes do LOADED", erro)
        expect(mod.ponteDeErroLigada()).toBe(true)
        mod.ligarErrosSoltos(() => {})
        expect(off).toHaveBeenCalledWith("uncaughtException", ponte)
        expect(mod.ponteDeErroLigada()).toBe(false)
        expect(on.mock.calls.map((c) => c[0])).toEqual(["uncaughtException", "uncaughtException", "unhandledRejection"])
    })
    it("o LOADED solta a ponte mesmo sem catchErrors (dev ou isProd falso); soltar duas vezes nao quebra", async () => {
        vi.resetModules()
        const mod = await import("./aliancaErroSolto")
        vi.spyOn(process, "on").mockImplementation((() => process) as any)
        const off = vi.spyOn(process, "removeListener").mockImplementation((() => process) as any)
        mod.ligarPonteDeErro(() => {})
        mod.soltarPonteDeErro()
        mod.soltarPonteDeErro()
        expect(off).toHaveBeenCalledTimes(1)
        expect(mod.ponteDeErroLigada()).toBe(false)
    })
    it("um aoErro que lanca nao escapa", async () => {
        vi.resetModules()
        const mod = await import("./aliancaErroSolto")
        const on = vi.spyOn(process, "on").mockImplementation((() => process) as any)
        mod.ligarPonteDeErro(() => {
            throw new Error("console quebrado")
        })
        expect(() => (on.mock.calls[0][1] as any)("x")).not.toThrow()
    })
})
