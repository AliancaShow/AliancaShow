// leva B (configuracoes perdidas): a gravacao no processo principal. Loja, arquivos e IPC mockados (como backup.test.ts).
import { beforeEach, describe, expect, it, vi } from "vitest"
import path from "path"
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
// disco falso para a leve (assincrona): caminho -> conteudo
const disco = vi.hoisted(() => ({ arq: {} as Record<string, string> }))
vi.mock("../utils/files", () => ({
    deleteFileAsync: vi.fn(async (p: string) => {
        if (!(p in disco.arq)) return false
        delete disco.arq[p]
        return true
    }),
    doesPathExistAsync: vi.fn(async (p: string) => p in disco.arq),
    readFileAsync: vi.fn(async (p: string) => disco.arq[p] ?? ""),
    writeFileAsync: vi.fn(async (p: string, c: string) => {
        if (disco.arq[p] === c) return false
        disco.arq[p] = c
        return true
    }),
    moveFileAsync: vi.fn(async (de: string, para: string) => {
        if (!(de in disco.arq)) return false
        disco.arq[para] = disco.arq[de]
        if (para !== de) delete disco.arq[de]
        return true
    }),
    deleteFile: vi.fn(),
    doesPathExist: vi.fn(() => false),
    fileContentMatches: vi.fn(() => false),
    getDataFolderPath: vi.fn((t: string) => "/mock/data/" + t),
    parseShow: vi.fn((j: string) => {
        try {
            return JSON.parse(j)
        } catch {
            return null
        }
    }),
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
import { fileContentMatches, moveFileAsync, writeFile, writeFileAsync } from "../utils/files"
import { marcarGravacaoPropria } from "../utils/shows"
import { _zerarGravacao, gravacaoEmAndamento, save } from "./save"
import { _store } from "./store"

const respostas = () => (sendToMain as any).mock.calls.filter((c: any[]) => c[0] === ToMain.SAVE2).map((c: any[]) => c[1])
const dados = (extra: any = {}) => ({ closeWhenFinished: false, customTriggers: {}, ...extra }) as any

beforeEach(() => {
    vi.clearAllMocks()
    _zerarGravacao()
    for (const k of Object.keys(disco.arq)) delete disco.arq[k]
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
    it("grava so as CHAVES_LEVES (MEDIA e SHOWS entram; HISTORY e Biblias ficam fora) e devolve os tempos", async () => {
        await save({ TEMPLATES: { a: 1 }, MEDIA: { x: 1 }, HISTORY: { undo: [] }, scripturesCache: { b: { name: "B" } }, customTriggers: { aliancaLeve: true } } as any)
        expect(_store.TEMPLATES!.store).toEqual({ a: 1 })
        expect(_store.MEDIA!.store).toEqual({ x: 1 })
        expect(writeFile).not.toHaveBeenCalled()
        expect(marcarGravacaoPropria).not.toHaveBeenCalled()
        const r = respostas()[0]
        expect(r.closeWhenFinished).toBe(false)
        expect(r.customTriggers.aliancaLeve).toBe(true)
        expect(r.customTriggers.aliancaChaves).toEqual(["TEMPLATES", "MEDIA"])
        expect(Object.keys(r.customTriggers.aliancaTempos)).toEqual(["TEMPLATES", "MEDIA"])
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

const SP = (nome: string) => path.join("/mock/data/shows", nome + ".show")
const leve = (extra: any) => ({ customTriggers: { aliancaLeve: true }, ...extra }) as any
describe("gravacao leve: musicas (salvar logo ampliado)", () => {
    it("grava so as musicas mandadas, assincrono (writeFileAsync), com marcarGravacaoPropria; devolve os ids gravados", async () => {
        await save(leve({ showsCache: { s1: { name: "Hino" } } }))
        expect(disco.arq[SP("Hino")]).toBe(JSON.stringify(["s1", { name: "Hino" }]))
        expect(writeFile).not.toHaveBeenCalled()
        expect(marcarGravacaoPropria).toHaveBeenCalledTimes(1)
        const ct = respostas()[0].customTriggers
        expect(ct.aliancaShowsGravados).toEqual(["s1"])
        expect(ct.aliancaFalhas).toEqual([])
        expect(Object.keys(ct.aliancaTempos)).toContain("SHOW:Hino.show")
    })
    it("musica igual ao disco: nao regrava (e conta como gravada)", async () => {
        disco.arq[SP("Hino")] = JSON.stringify(["s1", { name: "Hino" }])
        await save(leve({ showsCache: { s1: { name: "Hino" } } }))
        expect(writeFileAsync).not.toHaveBeenCalled()
        expect(respostas()[0].customTriggers.aliancaShowsGravados).toEqual(["s1"])
    })
    it("arquivo com o mesmo nome e OUTRO id: recusa (outro_id), nao grava e manda SHOW2", async () => {
        disco.arq[SP("Hino")] = JSON.stringify(["outra", { name: "Hino" }])
        await save(leve({ showsCache: { s1: { name: "Hino", x: 1 } } }))
        expect(disco.arq[SP("Hino")]).toBe(JSON.stringify(["outra", { name: "Hino" }]))
        const ct = respostas()[0].customTriggers
        expect(ct.aliancaShowsGravados).toEqual([])
        expect(ct.aliancaFalhas).toEqual([{ chave: "SHOW", id: "s1", arquivo: "Hino.show", erro: "outro_id" }])
        expect((sendToMain as any).mock.calls.some((c: any[]) => c[0] === ToMain.SHOW2 && c[1].error === "outro_id")).toBe(true)
    })
    it("renomear SEQUENCIAL: destino com outro id recusa e nada some; origem ausente e ignorada; o resto renomeia", async () => {
        disco.arq[SP("A")] = JSON.stringify(["a", { name: "A" }])
        disco.arq[SP("Saudade")] = JSON.stringify(["outra", { name: "Saudade" }])
        disco.arq[SP("C")] = JSON.stringify(["c", { name: "C" }])
        await save(
            leve({
                renamedShows: [
                    { id: "a", name: "Saudade", oldName: "A" },
                    { id: "z", name: "Z2", oldName: "NaoExiste" },
                    { id: "c", name: "D", oldName: "C" }
                ]
            })
        )
        expect(disco.arq[SP("A")]).toBeDefined()
        expect(JSON.parse(disco.arq[SP("Saudade")])[0]).toBe("outra")
        expect(disco.arq[SP("D")]).toBeDefined()
        expect(disco.arq[SP("C")]).toBeUndefined()
        const ct = respostas()[0].customTriggers
        expect(ct.aliancaRenomearFalhou).toEqual([{ id: "a", name: "Saudade", oldName: "A" }])
        expect(ct.aliancaFalhas).toEqual([{ chave: "SHOW", id: "a", arquivo: "Saudade.show", erro: "outro_id" }])
    })
    it("renomear antes de gravar: a musica renomeada e editada vai para o arquivo novo, sem duplicata", async () => {
        disco.arq[SP("Velho")] = JSON.stringify(["s1", { name: "Velho" }])
        await save(leve({ renamedShows: [{ id: "s1", name: "Novo", oldName: "Velho" }], showsCache: { s1: { name: "Novo", v: 2 } } }))
        expect(disco.arq[SP("Velho")]).toBeUndefined()
        expect(disco.arq[SP("Novo")]).toBe(JSON.stringify(["s1", { name: "Novo", v: 2 }]))
    })
    it("apagar confere o id no arquivo; musica que voltou ao cache nao e apagada", async () => {
        disco.arq[SP("X")] = JSON.stringify(["x", { name: "X" }])
        disco.arq[SP("Y")] = JSON.stringify(["outro", { name: "Y" }])
        disco.arq[SP("W")] = JSON.stringify(["w", { name: "W" }])
        await save(leve({ deletedShows: [{ id: "x", name: "X" }, { id: "y", name: "Y" }, { id: "w", name: "W" }], showsCache: { w: { name: "W" } } }))
        expect(disco.arq[SP("X")]).toBeUndefined()
        expect(disco.arq[SP("Y")]).toBeDefined()
        expect(disco.arq[SP("W")]).toBeDefined()
        expect(respostas()[0].customTriggers.aliancaApagarFalhou).toEqual([])
    })
    it("so lojas: nao chama marcarGravacaoPropria nem mexe na pasta", async () => {
        await save(leve({ SETTINGS: { a: 1 } }))
        expect(marcarGravacaoPropria).not.toHaveBeenCalled()
        expect(respostas()[0].customTriggers.aliancaShowsGravados).toEqual([])
    })
})

describe("revisao da leva 32 (B1, B3, B4)", () => {
    it("B1: musica cujo renomear falhou nao e gravada com o nome novo (conta como falha; nada de dois arquivos com o mesmo id)", async () => {
        disco.arq[SP("A")] = JSON.stringify(["a", { name: "A" }])
        disco.arq[SP("B")] = JSON.stringify(["outra", { name: "B" }])
        await save(leve({ renamedShows: [{ id: "a", name: "B", oldName: "A" }], showsCache: { a: { name: "B", v: 2 } } }))
        expect(JSON.parse(disco.arq[SP("B")])[0]).toBe("outra")
        expect(disco.arq[SP("A")]).toBe(JSON.stringify(["a", { name: "A" }]))
        const ct = respostas()[0].customTriggers
        expect(ct.aliancaShowsGravados).toEqual([])
        expect(ct.aliancaFalhas.map((f: any) => f.erro)).toEqual(["outro_id", "rename_pendente"])
    })
    it("B1: destino ja e a mesma musica: nao move; apaga a origem (que tambem e ela)", async () => {
        disco.arq[SP("Velho")] = JSON.stringify(["s1", { name: "Velho" }])
        disco.arq[SP("Novo")] = JSON.stringify(["s1", { name: "Novo" }])
        await save(leve({ renamedShows: [{ id: "s1", name: "Novo", oldName: "Velho" }] }))
        expect(moveFileAsync).not.toHaveBeenCalled()
        expect(disco.arq[SP("Velho")]).toBeUndefined()
        expect(disco.arq[SP("Novo")]).toBe(JSON.stringify(["s1", { name: "Novo" }]))
        expect(respostas()[0].customTriggers.aliancaRenomearFalhou).toEqual([])
    })
    it("B1: destino e a mesma musica, mas a origem e de OUTRA: nao apaga a origem", async () => {
        disco.arq[SP("Velho")] = JSON.stringify(["outra", { name: "Velho" }])
        disco.arq[SP("Novo")] = JSON.stringify(["s1", { name: "Novo" }])
        await save(leve({ renamedShows: [{ id: "s1", name: "Novo", oldName: "Velho" }] }))
        expect(disco.arq[SP("Velho")]).toBeDefined()
    })
    it("B3: o SAVE2 leve devolve o numero da leve (tambem na falha geral)", async () => {
        await save(leve({ customTriggers: { aliancaLeve: true, aliancaLeveN: 7 }, TEMPLATES: { a: 1 } }))
        expect(respostas()[0].customTriggers.aliancaLeveN).toBe(7)
        ;(marcarGravacaoPropria as any).mockImplementationOnce(() => {
            throw new Error("quebrou")
        })
        await save(leve({ customTriggers: { aliancaLeve: true, aliancaLeveN: 8 }, showsCache: { s: { name: "S" } } }))
        const r = respostas()[1].customTriggers
        expect(r.aliancaLeveN).toBe(8)
        expect(r.aliancaFalhas[0].chave).toBe("geral")
    })
    it("B4: marcarGravacaoPropria antes de CADA operacao de arquivo (renomear, gravar, apagar)", async () => {
        disco.arq[SP("A")] = JSON.stringify(["a", { name: "A" }])
        disco.arq[SP("X")] = JSON.stringify(["x", { name: "X" }])
        await save(leve({ renamedShows: [{ id: "a", name: "A2", oldName: "A" }], showsCache: { a: { name: "A2", v: 1 }, b: { name: "B" } }, deletedShows: [{ id: "x", name: "X" }] }))
        expect(marcarGravacaoPropria).toHaveBeenCalledTimes(4)
    })
})

describe("gravacaoEmAndamento (o exitApp espera)", () => {
    it("true enquanto grava ou ha fila; false depois", async () => {
        expect(gravacaoEmAndamento()).toBe(false)
        let soltar: () => void = () => {}
        ;(writeFileAsync as any).mockImplementationOnce(() => new Promise<boolean>((r) => (soltar = () => r(true))))
        const a = save(leve({ showsCache: { s1: { name: "Hino" } } }))
        await vi.waitFor(() => expect(writeFileAsync).toHaveBeenCalled())
        expect(gravacaoEmAndamento()).toBe(true)
        const b = save(leve({ TEMPLATES: { a: 1 } }))
        expect(gravacaoEmAndamento()).toBe(true)
        soltar()
        await a
        await b
        expect(gravacaoEmAndamento()).toBe(false)
    })
})
