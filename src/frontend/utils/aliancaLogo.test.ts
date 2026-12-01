// Fluxo do "Limpar para logo" (aliancaLogo.ts) com os vizinhos simulados: A1 (F6 nunca espera a carga; emCurso; assinatura antes do
// await), A4 (foto so com algo no ar), A10 (decodifica no F6), a ordem do porNoAr e a escolha. Entra no test:layout (FORA_DO_PADRAO).
import { get, writable } from "svelte/store"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
    ordem: [] as string[],
    requestMain: null as any,
    decidirAntesDoAr: null as any,
    decodeImpl: null as any,
    avisos: [] as { texto: string; nivel: string; chave: string }[],
    falhas: [] as string[],
    resolvidos: [] as string[],
    stores: null as any
}))

vi.mock("svelte/store", async (orig) => {
    const m: any = await orig()
    if (!h.stores) h.stores = { outLocked: m.writable(false), outputCache: m.writable(null), outputs: m.writable({}), overlays: m.writable({}), styles: m.writable({}) }
    return m
})
vi.mock("../../types/IPC/Main", () => ({ Main: { ALIANCA_LOGO: "ALIANCA_LOGO" } }))
vi.mock("../IPC/main", () => ({ requestMain: (...a: any[]) => h.requestMain(...a) }))
vi.mock("../stores", () => h.stores)
vi.mock("../components/output/clear", () => ({
    clearOverlays: () => h.ordem.push("clearOverlays"),
    clearSlide: (todos: boolean) => {
        h.ordem.push("clearSlide:" + todos)
        h.stores.outputs.update((o: any) => {
            for (const id of Object.keys(o)) if (o[id].out) o[id].out.slide = null
            return o
        })
    },
    clearTimers: () => h.ordem.push("clearTimers"),
    storeCache: () => {
        h.ordem.push("storeCache")
        h.stores.outputCache.set({ a: { slide: "x" }, playingAudioData: [{ path: "musica.mp3" }], playingMetronome: true })
    }
}))
vi.mock("../components/helpers/output", () => ({
    getAllActiveOutputIds: () => ["a"],
    isOutCleared: () => {
        const out = get(h.stores.outputs as any)?.a?.out || {}
        return !out.slide && !out.background && !(out.overlays || []).length
    },
    setOutput: (tipo: string, dado: any) => {
        h.ordem.push("setOutput:" + tipo)
        h.stores.outputs.update((o: any) => {
            o.a.out = { ...(o.a.out || {}), [tipo]: dado }
            return o
        })
    }
}))
vi.mock("../components/helpers/media", () => ({ encodeFilePath: (c: string) => c }))
vi.mock("../components/timeline/TimelinePlayback", () => ({ getActiveTimelinePlayback: () => ({ stop: () => h.ordem.push("timelineStop") }) }))
vi.mock("./aliancaModo", () => ({ destinoRecusaTecla: () => false }))
vi.mock("./aliancaSoRetorno", () => ({
    suspenderDesvio: () => {
        h.ordem.push("suspenderDesvio")
        return () => h.ordem.push("volta")
    }
}))
vi.mock("./aliancaMidiaSumida", () => ({ decidirAntesDoAr: (...a: any[]) => h.decidirAntesDoAr(...a) }))
vi.mock("./aliancaAvisos", () => ({
    avisar: (texto: string, nivel: string, chave: string) => h.avisos.push({ texto, nivel, chave }),
    resolverAviso: (chave: string) => h.resolvidos.push(chave)
}))
vi.mock("./aliancaFalha", () => ({ falhaAlta: (o: string) => h.falhas.push(o) }))

class ImagemFalsa {
    src = ""
    naturalWidth = 64
    naturalHeight = 32
    decode() {
        return h.decodeImpl ? h.decodeImpl(this) : Promise.resolve()
    }
}
;(globalThis as any).Image = ImagemFalsa

const LOGO = { caminho: "C:/teste/Logo/logo-1.png", nome: "igreja.png" }
const esperarMicro = () => new Promise((r) => setTimeout(r, 0))

async function carregarModulo() {
    vi.resetModules()
    return await import("./aliancaLogo")
}

beforeEach(() => {
    h.ordem.length = 0
    h.avisos.length = 0
    h.falhas.length = 0
    h.resolvidos.length = 0
    h.decodeImpl = null
    h.requestMain = vi.fn(async () => ({ ok: true, logo: LOGO }))
    h.decidirAntesDoAr = vi.fn(async () => "ao-ar")
    h.stores.outLocked.set(false)
    h.stores.outputCache.set(null)
    h.stores.overlays.set({ trav: { locked: true }, solta: {} })
    h.stores.styles.set({})
    h.stores.outputs.set({ a: { enabled: true, active: true, out: { slide: { id: "s", layout: "l", index: 1 }, overlays: ["trav", "solta"] } } })
})
afterEach(() => vi.useRealTimers())

describe("A1: o F6 nunca espera a carga", () => {
    it("carga pendurada: F6 avisa 'carregando' e nada muda; quando a carga termina, nada entra sozinho", async () => {
        let soltar: (v: any) => void = () => {}
        h.requestMain = vi.fn(() => new Promise((r) => (soltar = r)))
        const m = await carregarModulo()
        void m.carregarLogo()
        const antes = JSON.stringify(get(h.stores.outputs))
        await m.limparParaLogo()
        expect(h.avisos.map((a) => a.chave)).toEqual(["logo-carregando"])
        expect(JSON.stringify(get(h.stores.outputs))).toBe(antes)
        soltar({ ok: true, logo: LOGO })
        for (let i = 0; i < 5; i++) await esperarMicro()
        expect(get(m.logoDaIgreja).fase).toBe("pronto")
        expect(h.ordem.filter((o) => o.startsWith("setOutput"))).toEqual([])
        expect(JSON.stringify(get(h.stores.outputs))).toBe(antes)
    })
    it("F6 sem carga comecada: dispara a carga e avisa, sem esperar", async () => {
        h.requestMain = vi.fn(() => new Promise(() => {}))
        const m = await carregarModulo()
        await m.limparParaLogo()
        expect(h.requestMain).toHaveBeenCalledTimes(1)
        expect(h.avisos[0].chave).toBe("logo-carregando")
    })
})

describe("porNoAr", () => {
    it("ordem: desvio suspenso, foto, timeline, timers, sobreposicoes, slide(false) e por ultimo o fundo do logo; volta o desvio", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        await m.limparParaLogo()
        expect(h.ordem).toEqual(["suspenderDesvio", "storeCache", "timelineStop", "clearTimers", "clearOverlays", "clearSlide:false", "setOutput:background", "volta"])
        const out = get(h.stores.outputs as any).a.out
        expect(out.background).toMatchObject({ path: LOGO.caminho, aliancaLogo: true, fit: "contain" })
        expect(h.avisos).toEqual([])
    })
    it("a foto do 'Voltar o que foi limpo' nao leva audio (o logo nao para o audio)", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        await m.limparParaLogo()
        const c = get(h.stores.outputCache as any)
        expect(c.a).toBeTruthy()
        expect(c.playingAudioData).toEqual([])
        expect(c.playingMetronome).toBe(false)
    })
    it("A4: tela ja limpa nao sobrescreve a foto", async () => {
        h.stores.outputs.set({ a: { enabled: true, active: true, out: {} } })
        h.stores.outputCache.set({ a: { slide: "do-esc" } })
        const m = await carregarModulo()
        await m.carregarLogo()
        await m.limparParaLogo()
        expect(h.ordem).not.toContain("storeCache")
        expect(get(h.stores.outputCache as any)).toEqual({ a: { slide: "do-esc" } })
        expect(h.ordem).toContain("setOutput:background")
    })
})

describe("guardas do F6", () => {
    it("emCurso: dois F6 seguidos -> o logo entra uma vez, sem aviso 'a tela mudou'", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        await Promise.all([m.limparParaLogo(), m.limparParaLogo()])
        expect(h.ordem.filter((o) => o === "setOutput:background").length).toBe(1)
        expect(h.avisos).toEqual([])
    })
    it("a tela mudou durante a espera (A7: so a linha) -> aviso e nada muda", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.decidirAntesDoAr = vi.fn(async () => {
            h.stores.outputs.update((o: any) => {
                o.a.out.slide = { ...o.a.out.slide, line: 1 }
                return o
            })
            return "ao-ar"
        })
        await m.limparParaLogo()
        expect(h.avisos.map((a) => a.texto).join()).toContain("a tela mudou")
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("disco lento (> 1,5 s) -> aviso 'o disco demorou' e nada muda; a resposta atrasada e ignorada", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        vi.useFakeTimers()
        let soltar: (v: any) => void = () => {}
        h.decidirAntesDoAr = vi.fn(() => new Promise((r) => (soltar = r)))
        const p = m.limparParaLogo()
        await vi.advanceTimersByTimeAsync(1600)
        await p
        expect(h.avisos.map((a) => a.texto).join()).toContain("o disco demorou")
        soltar("ao-ar")
        await vi.advanceTimersByTimeAsync(10)
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("arquivo sumido -> estado sumido, nada muda", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.decidirAntesDoAr = vi.fn(async () => "offline")
        await m.limparParaLogo()
        expect(get(m.logoDaIgreja).fase).toBe("sumido")
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("A10: a copia nao decodifica mais na hora do F6 -> aviso, nada muda", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.decodeImpl = () => Promise.reject(new Error("x"))
        await m.limparParaLogo()
        expect(get(m.logoDaIgreja).fase).toBe("ilegivel")
        expect(h.avisos[0].chave).toBe("logo-ilegivel:" + LOGO.caminho)
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("sem logo -> aviso 'Nenhum logo escolhido', nada muda", async () => {
        h.requestMain = vi.fn(async () => ({ ok: true, logo: null }))
        const m = await carregarModulo()
        await m.carregarLogo()
        await m.limparParaLogo()
        expect(h.avisos[0].texto).toContain("Nenhum logo escolhido")
        expect(h.ordem).toEqual([])
    })
    it("so o logo no ar -> nada (sem aviso)", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.stores.outputs.set({ a: { enabled: true, active: true, out: { background: { path: LOGO.caminho, aliancaLogo: true }, overlays: ["trav"] } } })
        await m.limparParaLogo()
        expect(h.ordem).toEqual([])
        expect(h.avisos).toEqual([])
    })
    it("saida travada -> nada", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.stores.outLocked.set(true)
        await m.limparParaLogo()
        expect(h.ordem).toEqual([])
    })
    it("registro torto -> estado invalido com aviso vermelho; F6 nao mexe", async () => {
        h.requestMain = vi.fn(async () => ({ ok: false, erro: "torto" }))
        const m = await carregarModulo()
        await m.carregarLogo()
        expect(get(m.logoDaIgreja).fase).toBe("invalido")
        expect(h.avisos[0]).toMatchObject({ nivel: "erro", chave: "logo-invalido" })
        await m.limparParaLogo()
        expect(h.ordem).toEqual([])
    })
})

describe("escolherLogo", () => {
    it("formato fora da lista e imagem que nao decodifica: recusados, nada e gravado", async () => {
        const m = await carregarModulo()
        expect(await m.escolherLogo("C:/x/foto.heic")).toBe(false)
        h.decodeImpl = () => Promise.reject(new Error("x"))
        expect(await m.escolherLogo("C:/x/ruim.png")).toBe(false)
        expect(h.requestMain).not.toHaveBeenCalled()
    })
    it("imagem boa: guarda pelo processo principal e fica pronto", async () => {
        const m = await carregarModulo()
        expect(await m.escolherLogo("C:/x/bom.png")).toBe(true)
        expect(h.requestMain).toHaveBeenCalledWith("ALIANCA_LOGO", { acao: "guardar", origem: "C:/x/bom.png" })
        expect(get(m.logoDaIgreja)).toEqual({ fase: "pronto", logo: LOGO })
    })
    it("uma carga velha que termina depois nao sobrescreve a escolha nova", async () => {
        let soltar: (v: any) => void = () => {}
        h.requestMain = vi.fn((_id: string, v: any) => (v.acao === "ler" ? new Promise((r) => (soltar = r)) : Promise.resolve({ ok: true, logo: { caminho: "C:/teste/Logo/logo-2.png", nome: "nova.png" } })))
        const m = await carregarModulo()
        void m.carregarLogo()
        await m.escolherLogo("C:/x/nova.png")
        soltar({ ok: true, logo: LOGO })
        for (let i = 0; i < 5; i++) await esperarMicro()
        expect(get(m.logoDaIgreja)).toEqual({ fase: "pronto", logo: { caminho: "C:/teste/Logo/logo-2.png", nome: "nova.png" } })
    })
    it("SVG so com viewBox (tamanho natural 0) e aceito (A11)", async () => {
        h.decodeImpl = (img: any) => {
            img.naturalWidth = 0
            img.naturalHeight = 0
            return Promise.resolve()
        }
        h.requestMain = vi.fn(async () => ({ ok: true, logo: { caminho: "C:/teste/Logo/logo-3.svg", nome: "l.svg" } }))
        const m = await carregarModulo()
        expect(await m.escolherLogo("C:/x/l.svg")).toBe(true)
    })
    it("tirar: estado sem", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.requestMain = vi.fn(async () => ({ ok: true, logo: null }))
        expect(await m.tirarLogo()).toBe(true)
        expect(get(m.logoDaIgreja).fase).toBe("sem")
    })
    it("tirar um logo que estava 'nao encontrado': o aviso de midia offline dele e o do F6 saem", async () => {
        h.decidirAntesDoAr = vi.fn(async () => "offline")
        const m = await carregarModulo()
        await m.carregarLogo()
        expect(get(m.logoDaIgreja).fase).toBe("sumido")
        h.requestMain = vi.fn(async () => ({ ok: true, logo: null }))
        expect(await m.tirarLogo()).toBe(true)
        expect(h.resolvidos).toContain("midia-offline:" + LOGO.caminho)
        expect(h.resolvidos).toContain("logo-f6")
        expect(get(m.logoDaIgreja).fase).toBe("sem")
    })
    it("tirar falhou no disco: nenhum aviso e resolvido", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        h.resolvidos.length = 0
        h.requestMain = vi.fn(async () => ({ ok: false, erro: "sem permissao" }))
        expect(await m.tirarLogo()).toBe(false)
        expect(h.resolvidos).toEqual([])
    })
})

describe("correcoes da revisao", () => {
    it("I1: Biblia no ar, outro versiculo mandado durante a espera -> aviso 'a tela mudou', nada muda", async () => {
        h.stores.outputs.set({ a: { enabled: true, active: true, out: { slide: { id: "temp", tempItems: [{ v: "Jo 3:16" }] } } } })
        const m = await carregarModulo()
        await m.carregarLogo()
        h.decidirAntesDoAr = vi.fn(async () => {
            h.stores.outputs.update((o: any) => {
                o.a.out.slide = { id: "temp", tempItems: [{ v: "Jo 3:17" }] }
                return o
            })
            return "ao-ar"
        })
        await m.limparParaLogo()
        expect(h.avisos.map((a) => a.texto).join()).toContain("a tela mudou")
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("I2: nenhuma saida ativa mostra a camada Fundo -> aviso e nada muda (nem pergunta ao disco)", async () => {
        h.stores.outputs.set({ a: { enabled: true, active: true, style: "so-letra", out: { slide: { id: "s", layout: "l", index: 1 } } } })
        h.stores.styles.set({ "so-letra": { layers: ["slide", "overlays"] } })
        const m = await carregarModulo()
        await m.carregarLogo()
        h.decidirAntesDoAr.mockClear()
        await m.limparParaLogo()
        expect(h.avisos.map((a) => a.texto).join()).toContain("nenhuma saída ativa mostra a camada Fundo")
        expect(h.ordem).toEqual([])
        expect(h.decidirAntesDoAr).not.toHaveBeenCalled()
    })
    it("I2: o Visual tirou o Fundo durante a espera -> aviso e nada muda", async () => {
        h.stores.outputs.set({ a: { enabled: true, active: true, style: "v", out: { slide: { id: "s", layout: "l", index: 1 } } } })
        h.stores.styles.set({ v: { layers: ["background", "slide"] } })
        const m = await carregarModulo()
        await m.carregarLogo()
        h.decidirAntesDoAr = vi.fn(async () => {
            h.stores.styles.set({ v: { layers: ["slide"] } })
            return "ao-ar"
        })
        await m.limparParaLogo()
        expect(h.avisos.map((a) => a.texto).join()).toContain("camada Fundo")
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("I3: o disco responde rapido mas a imagem demora a abrir -> mensagem propria (nao 'o disco demorou'), nada muda", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        vi.useFakeTimers()
        h.decodeImpl = () => new Promise(() => {})
        const p = m.limparParaLogo()
        await vi.advanceTimersByTimeAsync(1600)
        await p
        const textos = h.avisos.map((a) => a.texto).join()
        expect(textos).toContain("a imagem demorou para abrir")
        expect(textos).not.toContain("o disco demorou")
        expect(h.ordem).not.toContain("setOutput:background")
    })
    it("I3: a escolha recusa imagem acima de 16 megapixels, nada e gravado", async () => {
        h.decodeImpl = (img: any) => {
            img.naturalWidth = 7680
            img.naturalHeight = 4320
            return Promise.resolve()
        }
        const m = await carregarModulo()
        expect(await m.escolherLogo("C:/x/enorme.png")).toBe(false)
        expect(h.avisos[0].texto).toContain("grande demais")
        expect(h.requestMain).not.toHaveBeenCalled()
    })
    it("M7: a arte foi tirada durante a espera do F6 -> a velha nao entra", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        let soltar: (v: any) => void = () => {}
        h.decidirAntesDoAr = vi.fn(() => new Promise((r) => (soltar = r)))
        const p = m.limparParaLogo()
        await esperarMicro()
        h.requestMain = vi.fn(async () => ({ ok: true, logo: null }))
        expect(await m.tirarLogo()).toBe(true)
        soltar("ao-ar")
        await p
        expect(h.ordem).not.toContain("setOutput:background")
        expect(get(m.logoDaIgreja).fase).toBe("sem")
    })
    it("M7: a arte foi trocada durante a espera do F6 -> a velha nao entra", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        let soltar: (v: any) => void = () => {}
        h.decidirAntesDoAr = vi.fn(() => new Promise((r) => (soltar = r)))
        const p = m.limparParaLogo()
        await esperarMicro()
        const NOVA = { caminho: "C:/teste/Logo/logo-9.png", nome: "nova.png" }
        h.requestMain = vi.fn(async () => ({ ok: true, logo: NOVA }))
        h.decidirAntesDoAr = vi.fn(async () => "ao-ar")
        expect(await m.escolherLogo("C:/x/nova.png")).toBe(true)
        soltar("ao-ar")
        await p
        expect(h.ordem).not.toContain("setOutput:background")
        expect(get(m.logoDaIgreja)).toEqual({ fase: "pronto", logo: NOVA })
    })
    it("M7: carregarLogo(true) (Visual aberto) no meio de um F6 -> o F6 segue com a mesma arte", async () => {
        const m = await carregarModulo()
        await m.carregarLogo()
        let soltar: (v: any) => void = () => {}
        h.decidirAntesDoAr = vi.fn(() => new Promise((r) => (soltar = r)))
        const p = m.limparParaLogo()
        await esperarMicro()
        h.decidirAntesDoAr = vi.fn(async () => "ao-ar")
        await m.carregarLogo(true)
        soltar("ao-ar")
        await p
        expect(h.ordem).toContain("setOutput:background")
        expect(get(m.logoDaIgreja)).toEqual({ fase: "pronto", logo: LOGO })
    })
})
