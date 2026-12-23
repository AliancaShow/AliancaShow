// "Buscar ajuste": o indice bate com as linhas da pagina (nem item que nao leva a lugar nenhum, nem linha que a busca nao acha)
import { readdirSync, readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
import { AJUSTES, buscarAjustes } from "./aliancaConfigBusca"
import { secaoDaAba, secoesDoPerfil, SECOES } from "./aliancaConfigSecao"

const DIR = join(__dirname, "..", "components", "settings")
const arquivos = [DIR, join(DIR, "tabs")].flatMap((d) =>
    readdirSync(d)
        .filter((f) => f.endsWith(".svelte"))
        .map((f) => join(d, f))
)
const codigo = arquivos.map((f) => readFileSync(f, "utf8")).join("\n")
// ajuste="x" e data-ajuste="x"; as listas (camadas, modelos, listas de Preferencias, servidores) dao o nome por dado
const escritos = new Set([...codigo.matchAll(/\bajuste(?:="|: ")([\w-]+)"/g)].map((m) => m[1]))
const servidores = [...codigo.matchAll(/\{ id: "(\w+)", nome: "[^"]+", original:/g)].map((m) => m[1])
servidores.forEach((s) => escritos.add(s))

describe("indice", () => {
    it("todo item tem linha e toda linha tem item", () => {
        expect(servidores).toHaveLength(4)
        const ids = AJUSTES.map((a) => a.ajuste)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids.filter((i) => !escritos.has(i))).toEqual([])
        expect([...escritos].filter((i) => !ids.includes(i))).toEqual([])
    })
    it("a chave de cada item mora na secao dele", () => {
        for (const a of AJUSTES) expect(secaoDaAba(a.chave), a.ajuste).toBe(a.secao)
    })
})
describe("buscar", () => {
    const achar = (t: string) => buscarAjustes(t).map((a) => a.ajuste)
    it("sem acento, pelo comeco da palavra, o nome antes das outras palavras", () => {
        expect(achar("biblia")[0]).toBe("modelo-biblia")
        expect(achar("PLACA")).toEqual(expect.arrayContaining(["blackmagic", "placa-video"]))
        expect(achar("youtube")).toEqual(["transmissao"])
        expect(achar("tamanho letra")[0]).toBe("tamanho-letra")
        expect(achar("  ")).toEqual([])
        expect(achar("xyz")).toEqual([])
    })
    it("o que o perfil esconde nao aparece", () => expect(buscarAjustes("ndi", (a) => a.chave !== "display_settings").map((a) => a.ajuste)).not.toContain("ndi"))
})
describe("secoes", () => {
    it("toda aba antiga tem secao", () => {
        const abas = ["general", "display_settings", "styles", "audio", "connection", "files", "profiles", "theme", "other"]
        expect(abas.map(secaoDaAba)).toEqual(["preferencias", "telas", "telas", "audio", "conexoes", "sistema", "sistema", "preferencias", "sistema"])
        expect(SECOES).toHaveLength(5)
    })
    it("o perfil esconde a secao so quando esconde tudo o que mora nela", () => {
        expect(secoesDoPerfil(undefined)).toHaveLength(5)
        expect(secoesDoPerfil({ display_settings: "none" }).map((s) => s.id)).toContain("telas")
        expect(secoesDoPerfil({ display_settings: "none", styles: "none", general: "none" }).map((s) => s.id)).toEqual(["audio", "conexoes", "sistema"])
    })
})
