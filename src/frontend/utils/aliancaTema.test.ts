import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Os stores reais puxam o app inteiro; aqui entram stores de verdade (svelte/store) no lugar (vi.doMock).
const stores = vi.hoisted(() => ({ current: null as any }))

type No = { id?: string; rel?: string; href?: string; onerror?: () => void; parentNode?: any }
let doc: any
let cabeca: No[]

function documentoFalso() {
    cabeca = []
    const head: any = {
        appendChild: (n: No) => (cabeca.push(n), (n.parentNode = head)),
        insertBefore: (n: No, ref: No | undefined) => {
            const i = ref ? cabeca.indexOf(ref) : -1
            if (i < 0) cabeca.push(n)
            else cabeca.splice(i, 0, n)
            n.parentNode = head
        }
    }
    const global: No = { rel: "stylesheet", href: "./global.css", parentNode: head }
    const depois: No = { rel: "icon", href: "./icon.png", parentNode: head }
    cabeca.push(global, depois)
    // o insertBefore(link, global.nextSibling): nextSibling do global e o no seguinte
    Object.defineProperty(global, "nextSibling", { get: () => cabeca[cabeca.indexOf(global) + 1] })
    return {
        head,
        body: { dataset: {} as Record<string, string> },
        getElementById: (id: string) => cabeca.find((n) => n.id === id) || null,
        createElement: () => ({}) as No,
        querySelector: (sel: string) => (sel.includes("global.css") ? global : null)
    }
}

async function carregar() {
    vi.resetModules()
    const { writable: w } = await import("svelte/store")
    stores.current = { currentWindow: w<string | null>(null) }
    vi.doMock("../stores", () => stores.current)
    return await import("./aliancaTema")
}

beforeEach(() => {
    doc = documentoFalso()
    ;(globalThis as any).document = doc
})
afterEach(() => {
    delete (globalThis as any).document
    vi.doUnmock("../stores")
})

describe("tema Luz de Projecao (uma aparencia so)", () => {
    it("a janela principal recebe data-tema=luz, sempre", async () => {
        const m = await carregar()
        m.iniciarTemaAlianca()
        expect(doc.body.dataset.tema).toBe("luz")
    })
    it("a saida (currentWindow definido) nunca recebe o atributo nem a pele", async () => {
        const m = await carregar()
        stores.current.currentWindow.set("output")
        m.iniciarTemaAlianca()
        expect(doc.body.dataset.tema).toBeUndefined()
        expect(cabeca.some((n) => n.href === "./luz.css")).toBe(false)
    })
    it("nao existe fonte do Preparar nem tema padrao: so o atributo tema", async () => {
        const m = await carregar()
        m.iniciarTemaAlianca()
        expect(Object.keys(doc.body.dataset)).toEqual(["tema"])
    })
    it("idempotente e sem lancar", async () => {
        const m = await carregar()
        m.iniciarTemaAlianca()
        expect(() => m.iniciarTemaAlianca()).not.toThrow()
        expect(() => m.aplicarTemaAlianca()).not.toThrow()
    })
})

describe("css-base (revisao 27/nov): a pele mora em public/luz.css, carregada so pela principal", () => {
    it("o link entra uma vez, logo depois do global.css", async () => {
        const m = await carregar()
        m.iniciarTemaAlianca()
        m.aplicarTemaAlianca()
        const hrefs = cabeca.map((n) => n.href)
        expect(hrefs).toEqual(["./global.css", "./luz.css", "./icon.png"])
    })
    it("arquivo que nao carrega = falha alta (nunca calado)", async () => {
        const m = await carregar()
        const F = await import("./aliancaFalha")
        m.iniciarTemaAlianca()
        cabeca.find((n) => n.href === "./luz.css")!.onerror!()
        let lista: any[] = []
        F.falhas.subscribe((l: any) => (lista = l))()
        expect(lista.some((f: any) => f.origem === "pele-luz")).toBe(true)
    })
})
