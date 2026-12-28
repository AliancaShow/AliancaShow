import fs from "fs"
import os from "os"
import path from "path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { copiarParaAcervo, nomeNoAcervo } from "./aliancaAcervoCopia"

let raiz = ""
let origem = ""
beforeEach(() => {
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), "acervo-"))
    const p = path.join(raiz, "Online", "Sirvo", "Avisos__a7b9a33a")
    fs.mkdirSync(p, { recursive: true })
    origem = path.join(p, "Avisos__9a7affed.png")
    fs.writeFileSync(origem, "conteudo 1")
})
afterEach(() => fs.rmSync(raiz, { recursive: true, force: true }))

describe("leva 46: copia para o acervo", () => {
    it("copia com o nome limpo, cria a pasta da categoria e nao mexe no original", async () => {
        const pasta = path.join(raiz, "04 EVENTOS")
        expect(await copiarParaAcervo({ origem, pasta })).toEqual({ ok: true, caminho: path.join(pasta, "Avisos.png"), reaproveitado: false })
        expect(fs.readFileSync(path.join(pasta, "Avisos.png"), "utf8")).toBe("conteudo 1")
        expect(fs.existsSync(origem)).toBe(true)
        expect(fs.readdirSync(pasta)).toEqual(["Avisos.png"])
    })
    it("o mesmo conteudo e reaproveitado; outro de mesmo nome (ate do mesmo tamanho) nunca e sobrescrito", async () => {
        const pasta = path.join(raiz, "EV")
        await copiarParaAcervo({ origem, pasta })
        expect(await copiarParaAcervo({ origem, pasta })).toMatchObject({ ok: true, reaproveitado: true })
        fs.writeFileSync(origem, "conteudo 2")
        expect(await copiarParaAcervo({ origem, pasta })).toMatchObject({ ok: true, caminho: path.join(pasta, "Avisos (2).png") })
        expect(fs.readFileSync(path.join(pasta, "Avisos.png"), "utf8")).toBe("conteudo 1")
    })
    it("acervo fora do ar, arquivo sumido, tipo estranho: diz o erro e nao cria nada", async () => {
        const longe = path.join(raiz, "nao-existe", "EV")
        expect((await copiarParaAcervo({ origem, pasta: longe })).ok).toBe(false)
        expect(fs.existsSync(path.dirname(longe))).toBe(false)
        expect((await copiarParaAcervo({ origem: origem + "x.png", pasta: raiz })).ok).toBe(false)
        fs.writeFileSync(path.join(raiz, "a.exe"), "x")
        expect((await copiarParaAcervo({ origem: path.join(raiz, "a.exe"), pasta: raiz })).ok).toBe(false)
        expect((await copiarParaAcervo({ origem, pasta: "relativa" })).ok).toBe(false)
    })
    it("so o nome que vem do Sirvo perde o codigo do fim", () => {
        expect(nomeNoAcervo(origem)).toBe("Avisos.png")
        expect(nomeNoAcervo("C:\\Users\\a\\Downloads\\foto__9a7affed.png".split("\\").join(path.sep))).toBe("foto__9a7affed.png")
    })
})
