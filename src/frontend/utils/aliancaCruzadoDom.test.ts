// Leva K, revisão M7: a caixa da vaga (aliancaCruzado.ts) num DOM de mentira (o projeto não tem jsdom nem happy-dom): criação depois da
// âncora, saída quando esvazia, a soma só durante a troca (B1), âncora recriada e desmontagem no meio da troca (saída fechada, limpar, outro show)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ancoraDaVaga, avisarUmaVez, avisosParaORegistro, caixaDaVaga, levarParaAVaga, somarNaCaixa, TETO_DE_AVISOS } from "./aliancaCruzado"
import type { VagaComCaixa } from "./aliancaCruzado"

class No {
    parentNode: No | null = null
    children: No[] = []
    style: Record<string, string> = {}
    className = ""
    ownerDocument: any = doc
    constructor(public tagName = "DIV") {}
    get parentElement() {
        return this.parentNode
    }
    get firstChild() {
        return this.children[0] || null
    }
    get previousSibling() {
        const p = this.parentNode
        if (!p) return null
        return p.children[p.children.indexOf(this) - 1] || null
    }
    get isConnected(): boolean {
        return this === raiz || !!this.parentNode?.isConnected
    }
    get classList() {
        return { contains: (c: string) => this.className.split(" ").includes(c) }
    }
    insertBefore(n: No, ref: No | null) {
        n.parentNode?.removeChild(n)
        const i = ref ? this.children.indexOf(ref) : -1
        if (i < 0) this.children.push(n)
        else this.children.splice(i, 0, n)
        n.parentNode = this
        mudou(this)
        return n
    }
    appendChild(n: No) {
        return this.insertBefore(n, null)
    }
    removeChild(n: No) {
        this.children = this.children.filter((c) => c !== n)
        n.parentNode = null
        mudou(this)
        return n
    }
    remove() {
        this.parentNode?.removeChild(this)
    }
    after(n: No) {
        const p = this.parentNode!
        p.insertBefore(n, p.children[p.children.indexOf(this) + 1] || null)
    }
    querySelector(sel: string): No | null {
        for (const c of this.children) {
            if (sel.split(",").some((s) => s.trim().toUpperCase() === c.tagName)) return c
            const f = c.querySelector(sel)
            if (f) return f
        }
        return null
    }
}
const doc = { createElement: (t: string) => new No(t.toUpperCase()) }
let raiz: No
// MutationObserver de mentira: avisa depois (microtarefa), como o de verdade
const observados = new Map<No, Set<() => void>>()
function mudou(alvo: No) {
    const lista = observados.get(alvo)
    if (lista) lista.forEach((f) => queueMicrotask(f))
}
class Observador {
    alvos: No[] = []
    constructor(private f: () => void) {}
    observe(n: No) {
        this.alvos.push(n)
        if (!observados.has(n)) observados.set(n, new Set())
        observados.get(n)!.add(this.f)
    }
    disconnect() {
        this.alvos.forEach((n) => observados.get(n)?.delete(this.f))
    }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

let avisos: string[]
beforeEach(() => {
    raiz = new No("BODY")
    observados.clear()
    ;(globalThis as any).MutationObserver = Observador
    avisos = []
    vi.spyOn(console, "warn").mockImplementation((m: string) => void avisos.push(m))
})
afterEach(() => {
    vi.restoreAllMocks()
    delete (globalThis as any).MutationObserver
})

/** o slide: <div saida><span ancora/>[caixa]...</div> */
function montar(isolar = true) {
    const saida = raiz.appendChild(new No())
    const ancora = saida.appendChild(new No("SPAN"))
    const vaga: VagaComCaixa = {}
    const acao = ancoraDaVaga(ancora as any, { vaga, isolar })
    return { saida, ancora, vaga, acao }
}
const camada = () => {
    const c = new No()
    c.className = "transitioner"
    return c
}

describe("caixa da vaga", () => {
    it("nasce logo depois da âncora, com a camada que entra; a que sai fica por baixo", () => {
        const { ancora, vaga } = montar()
        const nova = camada()
        const velha = camada()
        expect(levarParaAVaga(nova as any, vaga)).toBe(true)
        expect(levarParaAVaga(velha as any, vaga, true)).toBe(true)
        const caixa = vaga.caixa as any as No
        expect(caixa.previousSibling).toBe(ancora)
        expect(caixa.className).toBe("cruzado")
        expect(caixa.children).toEqual([velha, nova])
        expect(levarParaAVaga(nova as any, vaga)).toBe(true) // já está: não mexe
        expect(caixa.children).toEqual([velha, nova])
    })

    it("B1: soma (plus-lighter + isolamento) só enquanto há duas camadas; com uma, tudo volta ao normal", async () => {
        const { vaga } = montar()
        const velha = camada()
        const nova = camada()
        levarParaAVaga(velha as any, vaga, true)
        levarParaAVaga(nova as any, vaga)
        expect(somarNaCaixa(nova as any, vaga, velha as any)).toBe(true)
        const caixa = vaga.caixa as any as No
        expect(caixa.style.isolation).toBe("isolate")
        expect(nova.style.mixBlendMode).toBe("plus-lighter")
        velha.remove() // o Svelte tira a velha no fim da saída
        await tick()
        expect(nova.style.mixBlendMode).toBe("")
        expect(caixa.style.isolation).toBe("")
        expect(caixa.isConnected).toBe(true)
    })

    it("M1: ao somar, nunca mais de duas camadas visíveis na caixa", () => {
        const { vaga } = montar()
        const [a, b, c] = [camada(), camada(), camada()]
        levarParaAVaga(a as any, vaga, true)
        levarParaAVaga(b as any, vaga, true)
        levarParaAVaga(c as any, vaga)
        somarNaCaixa(c as any, vaga, a as any)
        expect(b.style.visibility).toBe("hidden")
        expect(a.style.visibility).toBeUndefined()
    })

    it("M4: nunca soma fora da caixa nem com a vaga sem isolar (e avisa uma vez)", () => {
        const { vaga } = montar(false)
        const solta = raiz.appendChild(camada())
        expect(somarNaCaixa(solta as any, vaga, null)).toBe(false)
        expect(solta.style.mixBlendMode).toBe("")
        levarParaAVaga(solta as any, vaga)
        expect(somarNaCaixa(solta as any, vaga, null)).toBe(false)
        expect(solta.style.mixBlendMode).toBe("")
        expect(avisos.filter((m) => m.includes("somar pedido")).length).toBeLessThanOrEqual(1)
    })

    it("sai sozinha quando esvazia", async () => {
        const { saida, vaga } = montar()
        const a = camada()
        levarParaAVaga(a as any, vaga)
        const caixa = vaga.caixa as any as No
        a.remove()
        await tick()
        expect(caixa.isConnected).toBe(false)
        expect(vaga.caixa).toBeNull()
        expect(saida.children.length).toBe(1) // só a âncora
    })

    it("D4: camada com iframe ou webview nunca é movida (e avisa)", () => {
        const { saida, vaga } = montar()
        const site = saida.appendChild(camada())
        site.appendChild(new No("WEBVIEW"))
        expect(levarParaAVaga(site as any, vaga)).toBe(false)
        expect(site.parentNode).toBe(saida)
        expect(vaga.caixa).toBeFalsy()
        expect(avisos.some((m) => m.includes("iframe"))).toBe(true)
    })

    it("D1: mudar o `isolar` da âncora não mexe na caixa com troca em curso", () => {
        const { vaga, acao } = montar()
        const [a, b] = [camada(), camada()]
        levarParaAVaga(a as any, vaga, true)
        levarParaAVaga(b as any, vaga)
        somarNaCaixa(b as any, vaga, a as any)
        acao.update({ vaga, isolar: false })
        expect((vaga.caixa as any).style.isolation).toBe("isolate")
        expect(vaga.isolar).toBe(false)
    })
})

describe("2ª revisão", () => {
    it("D3: a que sai fora da caixa (caixa deixada para trás) não deixa a nova somar", async () => {
        const { saida, vaga, acao } = montar()
        const velha = camada()
        levarParaAVaga(velha as any, vaga, true)
        acao.destroy()
        saida.children[0].remove()
        const ancora2 = saida.appendChild(new No("SPAN"))
        ancoraDaVaga(ancora2 as any, { vaga, isolar: true })
        const nova = camada()
        levarParaAVaga(nova as any, vaga)
        expect(somarNaCaixa(nova as any, vaga, velha as any)).toBe(false)
        expect(nova.style.mixBlendMode).toBe("")
        expect((vaga.caixa as any).style.isolation).toBeUndefined()
    })

    it("D4: item com blend (isolar false) não entra na caixa", () => {
        const { saida, vaga } = montar(false)
        const c = saida.appendChild(camada())
        expect(levarParaAVaga(c as any, vaga)).toBe(false)
        expect(c.parentNode).toBe(saida)
    })

    it("M-A: os avisos vão ao registro, uma vez por motivo e com teto", () => {
        const linhas: string[] = []
        avisosParaORegistro((l) => linhas.push(l))
        avisarUmaVez("teste-a", "um")
        avisarUmaVez("teste-a", "um de novo")
        expect(linhas).toEqual(["[cruzado] um"])
        for (let k = 0; k < TETO_DE_AVISOS + 10; k++) avisarUmaVez("teste-" + k, "n" + k)
        expect(linhas.length).toBe(TETO_DE_AVISOS + 1)
        expect(linhas[linhas.length - 1]).toMatch(/teto/)
        avisosParaORegistro(null)
    })
})

describe("desmontagem no meio da troca", () => {
    it("outro show: a âncora é recriada; a caixa velha fica para trás saindo e some quando esvazia", async () => {
        const { saida, vaga, acao } = montar()
        const velha = camada()
        levarParaAVaga(velha as any, vaga, true)
        const caixaVelha = vaga.caixa as any as No
        // o Svelte remonta o item: a âncora velha sai, outra nasce no fim
        acao.destroy()
        saida.children[0].remove()
        expect(vaga.ancora).toBeNull()
        const ancora2 = saida.appendChild(new No("SPAN"))
        ancoraDaVaga(ancora2 as any, { vaga, isolar: true })
        const nova = camada()
        levarParaAVaga(nova as any, vaga)
        expect(vaga.caixa).not.toBe(caixaVelha)
        expect((vaga.caixa as any).previousSibling).toBe(ancora2)
        expect(caixaVelha.children).toEqual([velha])
        velha.remove()
        await tick()
        expect(caixaVelha.isConnected).toBe(false)
        expect((vaga.caixa as any).isConnected).toBe(true)
    })

    it("limpar: a âncora sai, a camada que sai continua na caixa até o fim e a caixa some", async () => {
        const { saida, vaga, acao } = montar()
        const velha = camada()
        levarParaAVaga(velha as any, vaga, true)
        acao.destroy()
        saida.children[0].remove()
        const caixa = vaga.caixa as any as No
        expect(velha.isConnected).toBe(true) // continua saindo
        expect(levarParaAVaga(camada() as any, vaga)).toBe(false) // sem âncora: avisa e não move
        expect(avisos.some((m) => m.includes("sem âncora"))).toBe(true)
        velha.remove()
        await tick()
        expect(caixa.isConnected).toBe(false)
    })

    it("saída fechada: tudo sai do DOM de uma vez; a vaga não cria caixa nova fora do documento", async () => {
        const { saida, vaga, acao } = montar()
        const [a, b] = [camada(), camada()]
        levarParaAVaga(a as any, vaga, true)
        levarParaAVaga(b as any, vaga)
        somarNaCaixa(b as any, vaga, a as any)
        saida.remove()
        acao.destroy()
        await tick()
        expect(caixaDaVaga(vaga)).toBeNull()
        expect(levarParaAVaga(camada() as any, vaga)).toBe(false)
    })
})
