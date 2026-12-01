// leva B (configuracoes perdidas): safeStoreSet devolve ok/falha e checkStores nunca apaga configuracao ilegivel.
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ToMain } from "../../types/IPC/ToMain"

vi.mock("electron-store", () => ({
    default: class {
        path = "/mock/app/config.json"
        store: any = {}
        get() {
            return undefined
        }
        set() {}
    }
}))
vi.mock("./contentProviders", () => ({}))
vi.mock("./defaults", () => ({ defaultConfig: {}, defaultSettings: {}, defaultSyncedSettings: {} }))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("fs", () => {
    const f = { mkdirSync: vi.fn(), statSync: vi.fn(() => ({ size: 10 })), renameSync: vi.fn(), copyFileSync: vi.fn() }
    return { ...f, default: f }
})
vi.mock("../utils/files", () => ({
    dataFolderNames: { userData: "Config" },
    deleteFile: vi.fn(() => true),
    doesPathExist: vi.fn(() => false),
    getDataFolderPath: vi.fn(() => "/mock/data"),
    getDefaultDataFolderRoot: vi.fn(() => "/mock"),
    isWritable: vi.fn(() => true),
    moveFileAsync: vi.fn(),
    readFile: vi.fn(() => ""),
    readFolder: vi.fn(() => []),
    specialCaseFixer: vi.fn()
}))

import { copyFileSync, renameSync } from "fs"
import { sendToMain } from "../IPC/main"
import { deleteFile, doesPathExist, readFile } from "../utils/files"
import { carimboDoArquivo, checkStores, safeStoreSet } from "./store"

function lojaQueFalha(erros: string[]) {
    const o: any = { path: "C:/dados/templates.json", tentativas: 0 }
    Object.defineProperty(o, "store", {
        set: (v) => {
            o.tentativas++
            const e = erros.shift()
            if (e) throw Object.assign(new Error(e), { code: e })
            o.valor = v
        }
    })
    return o
}

beforeEach(() => vi.clearAllMocks())

describe("safeStoreSet", () => {
    it("EACCES: 3 tentativas e devolve a falha com arquivo e erro; avisar=false nao manda ALERT", async () => {
        const loja = lojaQueFalha(["EACCES", "EACCES", "EACCES"])
        const r = await safeStoreSet(loja, { a: 1 }, "TEMPLATES", false)
        expect(loja.tentativas).toBe(3)
        expect(r).toEqual({ ok: false, arquivo: "C:/dados/templates.json", erro: "EACCES" })
        expect(sendToMain).not.toHaveBeenCalled()
    })
    it("avisar=true (padrao, a nuvem) manda o ALERT em pt-BR", async () => {
        const r = await safeStoreSet(lojaQueFalha(["EBUSY", "EBUSY", "EBUSY"]), { a: 1 }, "TEMPLATES")
        expect(r.ok).toBe(false)
        expect(sendToMain).toHaveBeenCalledWith(ToMain.ALERT, expect.stringContaining("Não consegui gravar templates.json"))
    })
    it("erro que nao e arquivo preso: nao tenta de novo", async () => {
        const loja = lojaQueFalha(["ENOSPC"])
        const r = await safeStoreSet(loja, { a: 1 }, "TEMPLATES", false)
        expect(loja.tentativas).toBe(1)
        expect(r.ok).toBe(false)
    })
    it("preso uma vez e depois ok: ok com o tempo", async () => {
        const loja = lojaQueFalha(["EBUSY"])
        const r = await safeStoreSet(loja, { a: 1 }, "TEMPLATES", false)
        expect(r.ok).toBe(true)
        expect(loja.valor).toEqual({ a: 1 })
    })
})

describe("checkStores: JSON ilegivel", () => {
    it("templates.json truncado vira templates.corrompido-<carimbo>.json e nunca e apagado", () => {
        ;(doesPathExist as any).mockImplementation((p: string) => p.endsWith("templates.json") || p === "/pasta")
        ;(readFile as any).mockImplementation((p: string) => (p.endsWith("templates.json") ? '{"a": ' : "{}"))
        checkStores("/pasta")
        expect(renameSync).toHaveBeenCalledTimes(1)
        const [de, para] = (renameSync as any).mock.calls[0]
        expect(de).toMatch(/templates\.json$/)
        expect(para).toMatch(/templates\.corrompido-\d{8}-\d{4}\.json$/)
        expect(deleteFile).not.toHaveBeenCalled()
    })
    it("sem rename: copia e so entao apaga; se nem copiar der, o arquivo fica", () => {
        ;(doesPathExist as any).mockImplementation((p: string) => p.endsWith("templates.json") || p === "/pasta")
        ;(readFile as any).mockImplementation((p: string) => (p.endsWith("templates.json") ? "{" : "{}"))
        ;(renameSync as any).mockImplementation(() => {
            throw new Error("EBUSY")
        })
        checkStores("/pasta")
        expect(copyFileSync).toHaveBeenCalledTimes(1)
        expect(deleteFile).toHaveBeenCalledTimes(1)
        vi.clearAllMocks()
        ;(copyFileSync as any).mockImplementation(() => {
            throw new Error("EBUSY")
        })
        checkStores("/pasta")
        expect(deleteFile).not.toHaveBeenCalled()
    })
    it("carimbo AAAAMMDD-HHMM", () => {
        expect(carimboDoArquivo(new Date(2026, 10, 30, 9, 5))).toBe("20261130-0905")
    })
})
