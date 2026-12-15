import { readFileSync } from "fs"
import { join } from "path"
import { afterEach, describe, expect, it } from "vitest"
import { falhas } from "./aliancaFalha"
import { _zerarGanchos, gancho, ganchosRegistrados, registrarGanchos } from "./aliancaGanchos"

const lista = () => {
    let l: any[] = []
    falhas.subscribe((x) => (l = x))()
    return l
}

afterEach(() => _zerarGanchos())

describe("ganchos (Onda 3, cortes C3-C6)", () => {
    it("registrado: chama a implementacao real, sem falha", () => {
        registrarGanchos({ cabecalhoTrancado: () => true })
        expect(gancho("cabecalhoTrancado", () => false)(null, null)).toBe(true)
        expect(lista().some((f) => f.origem === "gancho-sem-registro:cabecalhoTrancado")).toBe(false)
    })
    it("sem registro: roda a reserva (FreeShow) com os mesmos argumentos e avisa alto", () => {
        const copia = { shows: [] }
        expect(gancho("copiaSemSirvo", (c) => c)(copia, () => "x")).toBe(copia)
        expect(lista().some((f) => f.origem === "gancho-sem-registro:copiaSemSirvo")).toBe(true)
    })
    it("leva K (A2): resolverReferenciaBiblica sem registro recusa (nada ao ar) e grita", () => {
        const r = gancho("resolverReferenciaBiblica", () => ({ ok: false, motivo: "naoEReferencia", texto: "a busca de livros não está ligada nesta janela", opcoes: [] }))("jo 3 16", [])
        expect(r).toMatchObject({ ok: false, motivo: "naoEReferencia" })
        expect(lista().some((f) => f.origem === "gancho-sem-registro:resolverReferenciaBiblica")).toBe(true)
    })
    it("registrar duas vezes: fica o primeiro e avisa alto", () => {
        registrarGanchos({ naoSaiDoProjeto: () => true })
        registrarGanchos({ naoSaiDoProjeto: () => false })
        expect(gancho("naoSaiDoProjeto", () => false)(null, null)).toBe(true)
        expect(lista().some((f) => f.origem === "gancho-duplo:naoSaiDoProjeto")).toBe(true)
        expect(ganchosRegistrados()).toEqual(["naoSaiDoProjeto"])
    })
})

// Guarda: todo gancho declarado em `Ganchos` e registrado pela janela principal (aliancaPrincipal.registrarGanchosDaPrincipal), e o
// aliancaGanchos.ts so importa TIPO de modulo do AliancaShow (senao a aresta volta para o fecho da saida).
const ler = (n: string) => readFileSync(join(__dirname, n), "utf8").replace(/\r\n/g, "\n")
export function nomesDoTipo(texto: string): string[] {
    const i = texto.indexOf("export type Ganchos = {")
    const bloco = texto.slice(i, texto.indexOf("\n}", i))
    return [...bloco.matchAll(/^\s+(\w+): typeof /gm)].map((m) => m[1])
}
export function nomesRegistrados(texto: string): string[] {
    const i = texto.indexOf("const todos: Ganchos = {")
    const bloco = texto.slice(i, texto.indexOf("\n    }", i))
    return [...bloco.matchAll(/^\s+(\w+),?\s*$/gm)].map((m) => m[1])
}
describe("guarda dos ganchos", () => {
    it("todo gancho declarado e registrado pela principal (e so eles)", () => {
        const decl = nomesDoTipo(ler("aliancaGanchos.ts")).sort()
        expect(decl.length).toBeGreaterThan(5)
        expect(nomesRegistrados(ler("aliancaPrincipal.ts")).sort()).toEqual(decl)
    })
    it("aliancaGanchos.ts so importa tipo dos modulos do AliancaShow (o valor e so o aliancaFalha)", () => {
        const valores = [...ler("aliancaGanchos.ts").matchAll(/^import (?!type )[^\n]*from "([^"]+)"/gm)].map((m) => m[1])
        expect(valores).toEqual(["./aliancaFalha"])
    })
    it("as acoes dos menus nossos so tem ids alianca_* (o ContextItem so chama o gancho para eles; o 'fechar' da saida nunca passa)", () => {
        for (const arq of ["../components/context/aliancaMenusEditar.ts", "../components/context/aliancaMenusBiblioteca.ts"]) {
            const t = ler(arq)
            const i = t.indexOf("const ACOES")
            const bloco = t.slice(i, t.indexOf("\n}", i))
            const ids = [...bloco.matchAll(/^ {4}"?(\w+)"?:/gm)].map((m) => m[1])
            expect(ids.length).toBeGreaterThan(2)
            expect(ids.filter((id) => !id.startsWith("alianca_"))).toEqual([])
        }
    })
    it("mutacao: um gancho declarado sem registro e acusado", () => {
        expect(nomesDoTipo("export type Ganchos = {\n    a: typeof x\n    b: typeof y\n}")).toEqual(["a", "b"])
        expect(nomesRegistrados("const todos: Ganchos = {\n        a,\n        // c\n    }")).toEqual(["a"])
    })
})
