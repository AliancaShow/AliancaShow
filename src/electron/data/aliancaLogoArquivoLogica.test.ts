import fs from "fs"
import os from "os"
import path from "path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { DIA_MS, LIMITE_BYTES, lerRegistro, limiteDoTirado, numeroDaCopia, renomearComInsistencia, tmpsAbandonados, tratarLogo, velhasParaApagar } from "./aliancaLogoArquivoLogica"

// so pasta temporaria do sistema: NUNCA a pasta de dados da igreja
const base = fs.mkdtempSync(path.join(os.tmpdir(), "alianca-logo-"))
let raiz = ""
let origens = ""
let n = 0
beforeEach(() => {
    raiz = path.join(base, "dados" + ++n)
    origens = path.join(base, "origem" + n)
    fs.mkdirSync(raiz, { recursive: true })
    fs.mkdirSync(origens, { recursive: true })
})
afterAll(() => fs.rmSync(base, { recursive: true, force: true }))

const pasta = () => path.join(raiz, "Logo")
const reg = () => path.join(pasta(), "logo.json")
const criar = (nome: string, bytes = 100) => {
    const p = path.join(origens, nome)
    fs.writeFileSync(p, Buffer.alloc(bytes, 7))
    return p
}
let relogio = 1000
const agora = () => relogio

describe("lerRegistro (30)", () => {
    it("JSON torto -> erro", () => expect(typeof lerRegistro("{")).toBe("string"))
    it("arquivo com .., barra, outro prefixo ou extensao fora da lista -> erro", () => {
        for (const a of ["../logo-1.png", "x/logo-1.png", "x\\logo-1.png", "foto-1.png", "logo-1.heic", "logo-a.png", "logo-1.png.tmp", 5]) expect(typeof lerRegistro(JSON.stringify({ arquivo: a, nome: "n" })), String(a)).toBe("string")
        expect(typeof lerRegistro("[]")).toBe("string")
        expect(typeof lerRegistro("null")).toBe("string")
    })
    it("{arquivo:null} -> null", () => expect(lerRegistro(JSON.stringify({ arquivo: null }))).toBeNull())
    it("certo -> objeto", () => expect(lerRegistro(JSON.stringify({ arquivo: "logo-12.png", nome: "a.png", escolhidoEm: "x" }))).toEqual({ arquivo: "logo-12.png", nome: "a.png", escolhidoEm: "x" }))
})

describe("velhasParaApagar (31, A9)", () => {
    const nomes = ["logo.json", "logo.json.tmp", "logo-5.png", "logo-5.png.tmp", "logo-10.png", "logo-20.jpg", "logo-20.jpg.tmp", "outra.png", "logo-x.png"]
    it("apaga so copias e .tmp MAIS VELHAS que a registrada; nunca logo.json nem outros arquivos", () => {
        expect(velhasParaApagar(nomes, 10).sort()).toEqual(["logo-5.png", "logo-5.png.tmp"])
    })
    it("copia mais nova (de outro PC, antes do logo.json dele) fica", () => expect(velhasParaApagar(nomes, 10)).not.toContain("logo-20.jpg"))
    it("sem limite, nada", () => expect(velhasParaApagar(nomes, null)).toEqual([]))
    it("numeroDaCopia", () => {
        expect(numeroDaCopia("logo-33.webp.tmp")).toBe(33)
        expect(numeroDaCopia("logo.json")).toBeNull()
    })
})

describe("tratarLogo ler (32)", () => {
    it("pasta vazia -> logo null", async () => expect(await tratarLogo({ acao: "ler" }, raiz)).toEqual({ ok: true, logo: null }))
    it("logo.json sumido com logo-* na pasta -> ok:false (sumiu)", async () => {
        fs.mkdirSync(pasta())
        fs.writeFileSync(path.join(pasta(), "logo-3.png"), "x")
        const r = await tratarLogo({ acao: "ler" }, raiz)
        expect(r.ok).toBe(false)
        expect(!r.ok && r.erro).toContain("sumiu")
    })
    it("so .tmp de copia na pasta (escolha caiu no meio da copia) nao acusa sumiu", async () => {
        fs.mkdirSync(pasta())
        fs.writeFileSync(path.join(pasta(), "logo-3.png.tmp"), "x")
        expect(await tratarLogo({ acao: "ler" }, raiz)).toEqual({ ok: true, logo: null })
    })
    it("A8: sem logo.json mas com logo.json.tmp valido e a copia presente -> promove o .tmp", async () => {
        fs.mkdirSync(pasta())
        fs.writeFileSync(path.join(pasta(), "logo-3.png"), "x")
        fs.writeFileSync(reg() + ".tmp", JSON.stringify({ arquivo: "logo-3.png", nome: "a.png" }))
        const r = await tratarLogo({ acao: "ler" }, raiz)
        expect(r).toEqual({ ok: true, logo: { caminho: path.join(pasta(), "logo-3.png"), nome: "a.png" } })
        expect(fs.existsSync(reg())).toBe(true)
        expect(fs.existsSync(reg() + ".tmp")).toBe(false)
    })
    it("logo.json torto -> ok:false", async () => {
        fs.mkdirSync(pasta())
        fs.writeFileSync(reg(), "lixo")
        expect((await tratarLogo({ acao: "ler" }, raiz)).ok).toBe(false)
    })
})

describe("tratarLogo guardar (33, 34, A8)", () => {
    it("33: copia com o mesmo tamanho, grava logo.json, nao sobra .tmp, origem intacta", async () => {
        const o = criar("Minha Igreja.PNG", 321)
        relogio = 5000
        const r = await tratarLogo({ acao: "guardar", origem: o }, raiz, agora)
        expect(r).toEqual({ ok: true, logo: { caminho: path.join(pasta(), "logo-5000.png"), nome: "Minha Igreja.PNG" } })
        expect(fs.statSync(path.join(pasta(), "logo-5000.png")).size).toBe(321)
        const j = JSON.parse(fs.readFileSync(reg(), "utf8"))
        expect(j.arquivo).toBe("logo-5000.png")
        expect(j.nome).toBe("Minha Igreja.PNG")
        expect(typeof j.escolhidoEm).toBe("string")
        expect(fs.readdirSync(pasta()).filter((f) => f.endsWith(".tmp"))).toEqual([])
        expect(fs.statSync(o).size).toBe(321)
        expect(await tratarLogo({ acao: "ler" }, raiz)).toEqual(r)
    })
    it("34: formato fora, caminho relativo, inexistente, vazio e maior que 50 MB -> ok:false e nada gravado", async () => {
        const heic = criar("a.heic")
        const vazio = criar("v.png", 0)
        const grande = path.join(origens, "g.png")
        const fd = fs.openSync(grande, "w")
        fs.ftruncateSync(fd, LIMITE_BYTES + 1) // arquivo esparso: nao ocupa 50 MB de verdade
        fs.closeSync(fd)
        for (const origem of [heic, "relativo/a.png", path.join(origens, "nao-existe.png"), vazio, grande]) {
            const r = await tratarLogo({ acao: "guardar", origem }, raiz, agora)
            expect(r.ok, origem).toBe(false)
        }
        expect(fs.existsSync(pasta()) ? fs.readdirSync(pasta()) : []).toEqual([])
    })
    it("A8: COPYFILE_EXCL na mesma hora -> a 2a falha sem apagar a 1a", async () => {
        const o = criar("a.png")
        relogio = 7000
        expect((await tratarLogo({ acao: "guardar", origem: o }, raiz, agora)).ok).toBe(true)
        // um .tmp alheio com o mesmo nome (outra escolha no mesmo ms): o EXCL recusa e o .tmp alheio fica
        fs.writeFileSync(path.join(pasta(), "logo-7001.png.tmp"), "alheio")
        relogio = 7001
        const r = await tratarLogo({ acao: "guardar", origem: o }, raiz, agora)
        expect(r.ok).toBe(false)
        expect(fs.readFileSync(path.join(pasta(), "logo-7001.png.tmp"), "utf8")).toBe("alheio")
        expect(JSON.parse(fs.readFileSync(reg(), "utf8")).arquivo).toBe("logo-7000.png")
        expect(fs.existsSync(path.join(pasta(), "logo-7000.png"))).toBe(true)
    })
    it("A8: erro depois da copia (registro nao grava) -> a copia nao fica orfa", async () => {
        const o = criar("a.png")
        fs.mkdirSync(pasta())
        // logo.json.tmp como PASTA: o writeFile do registro falha depois da copia
        fs.mkdirSync(reg() + ".tmp")
        relogio = 8000
        const r = await tratarLogo({ acao: "guardar", origem: o }, raiz, agora)
        expect(r.ok).toBe(false)
        expect(fs.readdirSync(pasta()).filter((f) => f.startsWith("logo-"))).toEqual([])
        fs.rmdirSync(reg() + ".tmp")
        // e a proxima partida nao acusa "registro sumiu"
        expect(await tratarLogo({ acao: "ler" }, raiz)).toEqual({ ok: true, logo: null })
    })
})

describe("tratarLogo duas escolhas e limparVelhas (35)", () => {
    it("duas escolhas -> dois arquivos; ler {limparVelhas} apaga a 1a e devolve a 2a", async () => {
        const o1 = criar("um.png")
        const o2 = criar("dois.jpg")
        relogio = 100
        await tratarLogo({ acao: "guardar", origem: o1 }, raiz, agora)
        relogio = 200
        await tratarLogo({ acao: "guardar", origem: o2 }, raiz, agora)
        expect(fs.readdirSync(pasta()).sort()).toEqual(["logo-100.png", "logo-200.jpg", "logo.json"])
        // uma copia MAIS NOVA vinda de outro PC (antes do logo.json dele) fica
        fs.writeFileSync(path.join(pasta(), "logo-900.png"), "x")
        const r = await tratarLogo({ acao: "ler", limparVelhas: true }, raiz)
        expect(r).toEqual({ ok: true, logo: { caminho: path.join(pasta(), "logo-200.jpg"), nome: "dois.jpg" } })
        expect(fs.readdirSync(pasta()).sort()).toEqual(["logo-200.jpg", "logo-900.png", "logo.json"])
    })
    it("ler sem limparVelhas nao apaga nada", async () => {
        relogio = 100
        await tratarLogo({ acao: "guardar", origem: criar("um.png") }, raiz, agora)
        relogio = 200
        await tratarLogo({ acao: "guardar", origem: criar("dois.png") }, raiz, agora)
        await tratarLogo({ acao: "ler" }, raiz)
        expect(fs.readdirSync(pasta()).length).toBe(3)
    })
})

describe("tratarLogo tirar (36)", () => {
    it("grava {arquivo:null}; ler -> logo null sem erro, mesmo com copias na pasta", async () => {
        relogio = 300
        await tratarLogo({ acao: "guardar", origem: criar("a.png") }, raiz, agora)
        expect(await tratarLogo({ acao: "tirar" }, raiz, agora)).toEqual({ ok: true, logo: null })
        expect(JSON.parse(fs.readFileSync(reg(), "utf8")).arquivo).toBeNull()
        expect(await tratarLogo({ acao: "ler" }, raiz)).toEqual({ ok: true, logo: null })
    })
    it("acao desconhecida -> ok:false", async () => expect((await tratarLogo({ acao: "x" }, raiz)).ok).toBe(false))
})

describe("renomearComInsistencia (A8)", () => {
    it("repete em EPERM/EBUSY e acaba dando certo", async () => {
        let vezes = 0
        await renomearComInsistencia("a", "b", 3, 1, async () => {
            vezes++
            if (vezes < 3) throw Object.assign(new Error("ocupado"), { code: vezes === 1 ? "EPERM" : "EBUSY" })
        })
        expect(vezes).toBe(3)
    })
    it("desiste depois de 3 tentativas extras e nao repete outro erro", async () => {
        let vezes = 0
        await expect(
            renomearComInsistencia("a", "b", 3, 1, async () => {
                vezes++
                throw Object.assign(new Error("x"), { code: "EPERM" })
            })
        ).rejects.toThrow()
        expect(vezes).toBe(4)
        let outro = 0
        await expect(
            renomearComInsistencia("a", "b", 3, 1, async () => {
                outro++
                throw Object.assign(new Error("x"), { code: "ENOENT" })
            })
        ).rejects.toThrow()
        expect(outro).toBe(1)
    })
})

describe("correcoes da revisao (M1/M2)", () => {
    it("M2: mensagens do registro com acento", () => {
        expect(lerRegistro("{")).toBe("o logo.json não é um JSON válido")
        expect(lerRegistro("[]")).toBe("o logo.json não tem o formato esperado")
        expect(lerRegistro(JSON.stringify({ arquivo: "x.png" }))).toBe("o logo.json aponta para um arquivo que não é uma cópia do logo")
    })
    it("M1: tmpsAbandonados so pega .tmp de copia com mais de 1 dia", () => {
        const agora = 10 * DIA_MS
        const nomes = [`logo-${agora - 2 * DIA_MS}.png.tmp`, `logo-${agora - 1000}.png.tmp`, `logo-${agora - 2 * DIA_MS}.png`, "logo.json.tmp", "outro.tmp"]
        expect(tmpsAbandonados(nomes, agora)).toEqual([`logo-${agora - 2 * DIA_MS}.png.tmp`])
    })
    it("M1: limiteDoTirado le o escolhidoEm; torto -> null", () => {
        expect(limiteDoTirado(JSON.stringify({ arquivo: null, escolhidoEm: new Date(400).toISOString() }))).toBe(400)
        expect(limiteDoTirado("{")).toBeNull()
        expect(limiteDoTirado(JSON.stringify({ arquivo: null }))).toBeNull()
    })
    it("M1: depois do [Tirar], ler {limparVelhas} apaga as copias anteriores ao tirar e mantem a mais nova (outro PC)", async () => {
        relogio = 300
        await tratarLogo({ acao: "guardar", origem: criar("a.png") }, raiz, agora)
        relogio = 400
        await tratarLogo({ acao: "tirar" }, raiz, agora)
        fs.writeFileSync(path.join(pasta(), "logo-900.png"), "x")
        expect(await tratarLogo({ acao: "ler", limparVelhas: true }, raiz, agora)).toEqual({ ok: true, logo: null })
        expect(fs.readdirSync(pasta()).sort()).toEqual(["logo-900.png", "logo.json"])
    })
    it("M1: .tmp de copia abandonado (mais novo que a registrada, mais de 1 dia) sai na 1a leitura; a registrada fica", async () => {
        relogio = 5 * DIA_MS
        await tratarLogo({ acao: "guardar", origem: criar("a.png") }, raiz, agora)
        const tmp = `logo-${5 * DIA_MS + 10}.png.tmp`
        fs.writeFileSync(path.join(pasta(), tmp), "x")
        relogio = 7 * DIA_MS
        const r = await tratarLogo({ acao: "ler", limparVelhas: true }, raiz, agora)
        expect(r.ok && r.logo?.nome).toBe("a.png")
        expect(fs.readdirSync(pasta()).sort()).toEqual([`logo-${5 * DIA_MS}.png`, "logo.json"])
    })
})
