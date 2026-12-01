// leva B (configuracoes perdidas): a gravacao no processo principal. Loja, arquivos e IPC mockados (como backup.test.ts).
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ToMain } from "../../types/IPC/ToMain"

const m = vi.hoisted(() => {
    const falharCom: Record<string, string[]> = {} // chave -> erros a lancar, um por tentativa
    const lojas: Record<string, { path: string; _v: any; store: any }> = {}
    const criar = (key: string, arquivo: string) => {
        const o: any = { path: "/mock/data/" + arquivo, _v: {} }
        Object.defineProperty(o, "store", {
            get: () => o._v,
            set: (v) => {
                const e = falharCom[key]?.shift()
                if (e) throw Object.assign(new Error(e + ": arquivo preso"), { code: e })
                o._v = v
            }
        })
        lojas[key] = o
    }
    return { falharCom, lojas, criar }
})

vi.mock("../IPC/main", () => ({ sendMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("../cloud/drive", () => ({ currentlyDeletedShows: [] }))
vi.mock("../cloud/syncManager", () => ({ setLocalFileModified: vi.fn(async () => {}) }))
vi.mock("./backup", () => ({ startBackup: vi.fn(async () => {}) }))
vi.mock("./defaults", () => ({ defaultSettings: {}, defaultSyncedSettings: {} }))
vi.mock("../utils/shows", () => ({ marcarGravacaoPropria: vi.fn(), renameShows: vi.fn(async () => {}) }))
vi.mock("../utils/files", () => ({
    deleteFile: vi.fn(),
    doesPathExist: vi.fn(() => false),
    fileContentMatches: vi.fn(() => false),
    getDataFolderPath: vi.fn((t: string) => "/mock/data/" + t),
    parseShow: vi.fn(),
    readFile: vi.fn(),
    writeFile: vi.fn(() => true)
}))
vi.mock("./store", () => ({
    _store: m.lojas,
    // como o safeStoreSet real, sem as esperas: 3 tentativas so para arquivo preso
    safeStoreSet: vi.fn(async (store: any, v: any, _key: string) => {
        let erro = ""
        for (let i = 0; i < 3; i++) {
            try {
                store.store = v
                return { ok: true, ms: 1 }
            } catch (e: any) {
                erro = String(e.code)
                if (!/EPERM|EBUSY|EACCES/.test(erro)) break
            }
        }
        return { ok: false, arquivo: store.path, erro }
    })
}))

import { sendToMain } from "../IPC/main"
import { fileContentMatches, writeFile } from "../utils/files"
import { marcarGravacaoPropria } from "../utils/shows"
import { _zerarGravacao, save } from "./save"
import { _store } from "./store"

const respostas = () => (sendToMain as any).mock.calls.filter((c: any[]) => c[0] === ToMain.SAVE2).map((c: any[]) => c[1])
const dados = (extra: any = {}) => ({ closeWhenFinished: false, customTriggers: {}, ...extra }) as any

beforeEach(() => {
    vi.clearAllMocks()
    _zerarGravacao()
    for (const k of Object.keys(m.lojas)) delete m.lojas[k]
    for (const k of Object.keys(m.falharCom)) delete m.falharCom[k]
    m.criar("SETTINGS", "settings.json")
    m.criar("SYNCED_SETTINGS", "settings_synced.json")
    m.criar("TEMPLATES", "templates.json")
    m.criar("THEMES", "themes.json")
    m.criar("MEDIA", "media.json")
    ;(fileContentMatches as any).mockReturnValue(false)
    ;(writeFile as any).mockReturnValue(true)
})

describe("save completo", () => {
    it("loja presa (EBUSY 3 vezes): o SAVE2 traz a falha com chave, arquivo e erro; as outras lojas continuam sendo gravadas", async () => {
        m.falharCom.TEMPLATES = ["EBUSY", "EBUSY", "EBUSY"]
        await save(dados({ TEMPLATES: { a: 1 }, THEMES: { t: 1 } }))
        const r = respostas()
        expect(r).toHaveLength(1)
        expect(r[0].customTriggers.aliancaFalhas).toEqual([{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }])
        expect(_store.THEMES!.store).toEqual({ t: 1 })
    })
    it("EBUSY uma vez e depois ok: sem falha", async () => {
        m.falharCom.TEMPLATES = ["EBUSY"]
        await save(dados({ TEMPLATES: { a: 1 } }))
        expect(respostas()[0].customTriggers.aliancaFalhas).toEqual([])
        expect(_store.TEMPLATES!.store).toEqual({ a: 1 })
    })
    it("Biblia: writeFile false (igual ao disco ou erro) nunca entra em aliancaFalhas (o erro de verdade vem por SHOW2)", async () => {
        ;(writeFile as any).mockReturnValue(false)
        await save(dados({ scripturesCache: { b1: { name: "ARA" } } }))
        expect(writeFile).toHaveBeenCalledTimes(1)
        expect(respostas()[0].customTriggers.aliancaFalhas).toEqual([])
    })
    it("musica igual ao disco: nao chama writeFile; diferente com writeFile false: falha SHOW", async () => {
        ;(fileContentMatches as any).mockReturnValueOnce(true).mockReturnValueOnce(false)
        ;(writeFile as any).mockReturnValue(false)
        await save(dados({ showsCache: { s1: { name: "Igual" }, s2: { name: "Diferente" } } }))
        expect(writeFile).toHaveBeenCalledTimes(1)
        expect(respostas()[0].customTriggers.aliancaFalhas).toEqual([{ chave: "SHOW", arquivo: "Diferente.show", erro: "no_write" }])
    })
    it("save durante save entra na fila e roda depois (antes sumia)", async () => {
        const a = save(dados({ TEMPLATES: { a: 1 } }))
        const b = save(dados({ TEMPLATES: { a: 2 } }))
        await a
        await b
        await vi.waitFor(() => expect(respostas()).toHaveLength(2))
        expect(_store.TEMPLATES!.store).toEqual({ a: 2 })
    })
    it("excecao no meio solta a trava e responde SAVE2 com a falha geral", async () => {
        ;(marcarGravacaoPropria as any).mockImplementationOnce(() => {
            throw new Error("quebrou")
        })
        await save(dados({ closeWhenFinished: true }))
        const r = respostas()
        expect(r[0].closeWhenFinished).toBe(true)
        expect(r[0].customTriggers.aliancaFalhas[0].chave).toBe("geral")
        await save(dados({ TEMPLATES: { b: 1 } }))
        expect(respostas()).toHaveLength(2)
    })
    it("backup automatico so do SETTINGS: falha entra no SAVE2", async () => {
        m.falharCom.SETTINGS = ["EACCES", "EACCES", "EACCES"]
        await save(dados({ SETTINGS: { a: 1 }, customTriggers: { backup: true, isAutoBackup: true } }))
        expect(respostas()[0].customTriggers.aliancaFalhas[0].chave).toBe("SETTINGS")
    })
})

describe("gravacao leve", () => {
    it("grava so as CHAVES_LEVES (MEDIA mandado e ignorado), sem shows nem Biblias, sem marcarGravacaoPropria, e devolve os tempos", async () => {
        await save({ TEMPLATES: { a: 1 }, MEDIA: { x: 1 }, showsCache: { s: { name: "S" } }, scripturesCache: { b: { name: "B" } }, customTriggers: { aliancaLeve: true } } as any)
        expect(_store.TEMPLATES!.store).toEqual({ a: 1 })
        expect(_store.MEDIA!.store).toEqual({})
        expect(writeFile).not.toHaveBeenCalled()
        expect(marcarGravacaoPropria).not.toHaveBeenCalled()
        const r = respostas()[0]
        expect(r.closeWhenFinished).toBe(false)
        expect(r.customTriggers.aliancaLeve).toBe(true)
        expect(r.customTriggers.aliancaChaves).toEqual(["TEMPLATES"])
        expect(Object.keys(r.customTriggers.aliancaTempos)).toEqual(["TEMPLATES"])
    })
    it("igual ao disco: nao grava de novo", async () => {
        ;(_store.TEMPLATES as any)._v = { a: 1 }
        const { safeStoreSet } = await import("./store")
        await save({ TEMPLATES: { a: 1 }, customTriggers: { aliancaLeve: true } } as any)
        expect(safeStoreSet).not.toHaveBeenCalled()
        expect(respostas()[0].customTriggers.aliancaFalhas).toEqual([])
    })
    it("falha na leve volta no SAVE2 leve", async () => {
        m.falharCom.THEMES = ["EPERM", "EPERM", "EPERM"]
        await save({ THEMES: { t: 1 }, customTriggers: { aliancaLeve: true } } as any)
        expect(respostas()[0].customTriggers.aliancaFalhas).toEqual([{ chave: "THEMES", arquivo: "themes.json", erro: "EPERM" }])
    })
})
