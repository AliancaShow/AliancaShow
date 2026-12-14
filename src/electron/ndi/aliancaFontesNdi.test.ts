import { describe, expect, it } from "vitest"
import { FontesAoVivo, type GrandioseNdi } from "./aliancaFontesNdi"

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

function falso(opcoes: { falhar?: () => boolean } = {}) {
    const g = {
        receives: 0,
        COLOR_FORMAT_RGBX_RGBA: 2,
        fontes: [
            { name: "MIDIASALIANCA02 (AliancaShow NDI - Painel LED)", urlAddress: "10.0.0.2:5961" },
            { name: "MIDIASALIANCA01 (OBS)", urlAddress: "10.0.0.1:5965" }
        ],
        async find() {
            return { sources: () => g.fontes }
        },
        receive() {
            g.receives++
            return Promise.resolve({
                video: async () => {
                    await esperar(5)
                    if (opcoes.falhar?.()) throw new Error("No video data received in the requested time interval.")
                    return { type: "video", xres: 2, yres: 1, data: new Uint8Array(8) }
                }
            })
        }
    }
    return g
}

function montar(g: ReturnType<typeof falso>) {
    const enviados: { wc: number; msg: any }[] = []
    const estados: any[] = []
    const f = new FontesAoVivo({
        carregar: async () => g as unknown as GrandioseNdi,
        enviar: (wc, msg) => enviados.push({ wc, msg }),
        avisarPrincipal: (m) => estados.push(m),
        saidaDoWc: (wc) => (wc === 1 ? null : "saida" + wc),
        pc: "MIDIASALIANCA02",
        emissores: () => ["AliancaShow NDI - Painel LED"],
        log: () => {}
    })
    return { f, enviados, estados }
}

describe("FontesAoVivo (grandiose falso)", () => {
    it("erro de video() nunca recria um receptor que existe", async () => {
        let n = 0
        const g = falso({ falhar: () => n++ % 2 === 0 })
        const { f } = montar(g)
        f.assinar(2, "1-a", "t", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(400)
        f.soltar(2, "1-a", "t")
        expect(g.receives).toBe(1)
        expect(f.contagem.receptoresCriados).toBe(1)
        f.parar()
    })
    it("uma copia por janela, com credito: sem confirmacao, so 1 quadro", async () => {
        const g = falso()
        const { f, enviados } = montar(g)
        f.assinar(2, "1-a", "t1", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        f.assinar(2, "1-a", "t2", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(350)
        expect(enviados.length).toBe(1)
        f.confirmar(2, "1-a", enviados[0].msg.data.chave, enviados[0].msg.data.seq)
        await esperar(50)
        expect(enviados.length).toBe(2)
        f.soltar(2, "1-a", "t1")
        f.soltar(2, "1-a", "t2")
        f.parar()
    })
    it("soltar e reassinar reusa o MESMO receptor", async () => {
        const g = falso()
        const { f } = montar(g)
        f.assinar(2, "1-a", "t", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(300)
        f.soltar(2, "1-a", "t")
        await esperar(2300) // passa a carencia: o laco para
        f.assinar(2, "1-a", "t2", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(300)
        expect(g.receives).toBe(1)
        f.soltar(2, "1-a", "t2")
        f.parar()
    }, 10_000)
    it("saida do proprio app: recusada com estado 'propria', sem receptor", async () => {
        const g = falso()
        const { f, estados } = montar(g)
        f.assinar(2, "1-a", "t", { tipo: "ndi", nome: "MIDIASALIANCA02 (AliancaShow NDI - Painel LED)" }, 0)
        await esperar(300)
        expect(g.receives).toBe(0)
        expect(estados.some((e) => e.estado === "propria" && e.onde.includes("saida2"))).toBe(true)
        f.soltar(2, "1-a", "t")
        f.parar()
    })
    it("a lista do popup tira as saidas proprias", async () => {
        const g = falso()
        const { f } = montar(g)
        expect(await f.lista()).toEqual([{ name: "MIDIASALIANCA01 (OBS)", endereco: "10.0.0.1:5965" }])
        f.parar()
    })
})
