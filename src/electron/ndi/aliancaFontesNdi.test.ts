import { describe, expect, it } from "vitest"
import { candidatoDe, FontesAoVivo, type GrandioseNdi } from "./aliancaFontesNdi"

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

describe("revisao I1", () => {
    it("G1: 'reabriu' leva o candidato a principal", () => {
        const estados: any[] = []
        const f = new FontesAoVivo({ carregar: async () => null, enviar: () => {}, avisarPrincipal: (m) => estados.push(m), saidaDoWc: () => "s", pc: "X", emissores: () => [], log: () => {} })
        f.assinar(2, "1-a", "a", { tipo: "janela", janela: "Bloco de notas" }, 0)
        f.estadoLocal(2, "1-a", "a", "reabriu", JSON.stringify({ fonteId: "window:555:0", icone: "sha" }))
        const m = f.estadoDe("janela:Bloco de notas")
        expect(m.estado).toBe("reabriu")
        expect(m.candidato).toEqual({ fonteId: "window:555:0", icone: "sha" })
        expect(candidatoDe("lixo")).toBeNull()
        f.parar()
    })
    function comFinderAtrasado(descobreEm: number) {
        const t0 = Date.now()
        const g = falso()
        const todas = g.fontes
        ;(g as any).find = async () => ({ sources: () => (Date.now() - t0 >= descobreEm ? todas : []) })
        return g
    }
    it("M4: fundo (end:) da propria saida com o finder recem-nascido: recusado, sem receptor", async () => {
        const g = comFinderAtrasado(1000)
        const { f, estados } = montar(g)
        f.assinar(2, "1-a", "t", { endereco: "10.0.0.2:5961" }, 0)
        await esperar(1800)
        expect(g.receives).toBe(0)
        expect(estados.some((e) => e.estado === "propria")).toBe(true)
        f.soltar(2, "1-a", "t")
        f.parar()
    })
    it("M4: a gaveta tambem tira as saidas proprias", () => {
        const { f } = montar(falso())
        expect(f.semProprias(falso().fontes).map((s) => s.name)).toEqual(["MIDIASALIANCA01 (OBS)"])
        f.parar()
    })
    it("M1: receptor ocioso sai do mapa depois do prazo; reassinar cria outro", async () => {
        const g = falso()
        const enviados: any[] = []
        const f = new FontesAoVivo({
            carregar: async () => g as unknown as GrandioseNdi,
            enviar: (_wc, m) => enviados.push(m),
            avisarPrincipal: () => {},
            saidaDoWc: () => "s",
            pc: "X",
            emissores: () => [],
            ociosoMs: 1000,
            log: () => {}
        })
        f.assinar(2, "1-a", "t", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(300)
        expect(f.receptoresVivos()).toBe(1)
        f.soltar(2, "1-a", "t")
        await esperar(2000 + 1000 + 1200) // carencia + ocioso + folga do relogio
        expect(f.receptoresVivos()).toBe(0)
        expect(f.contagem.receptoresSoltos).toBe(1)
        f.assinar(2, "1-a", "t2", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(300)
        expect(g.receives).toBe(2)
        f.soltar(2, "1-a", "t2")
        f.parar()
    }, 10_000)
    it("B1: o motivo de 'negada' e o da propria janela", () => {
        const { f } = montar(falso())
        f.assinar(2, "1-a", "a", { tipo: "janela", janela: "A" }, 0)
        f.assinar(2, "1-a", "b", { tipo: "janela", janela: "B" }, 0)
        f.estadoLocal(2, "1-a", "a", "negada", "motivo de A")
        f.estadoLocal(2, "1-a", "b", "negada", "motivo de B")
        expect(f.estadoDe("janela:A").motivo).toBe("motivo de A")
        f.parar()
    })
})

describe("revisao B", () => {
    const montarComGc = (g: any) => {
        let gcs = 0
        const f = new FontesAoVivo({ carregar: async () => g as GrandioseNdi, enviar: () => {}, avisarPrincipal: () => {}, saidaDoWc: () => "s", pc: "X", emissores: () => [], ociosoMs: 500, coletar: () => gcs++, log: () => {} })
        return { f, gcs: () => gcs }
    }
    it("MEDIO-3: 3 fontes soltas juntas = UM gc", async () => {
        const { f, gcs } = montarComGc(falso())
        for (const n of ["A", "B", "C"]) f.assinar(2, "1-a", n, { tipo: "ndi", nome: "MIDIASALIANCA01 (" + n + ")" }, 0)
        await esperar(300)
        for (const n of ["A", "B", "C"]) f.soltar(2, "1-a", n)
        await esperar(2000 + 500 + 1200)
        expect(f.contagem.receptoresSoltos).toBe(3)
        expect(gcs()).toBe(1)
        f.parar()
    }, 10_000)
    it("MEDIO-3: registro sem receptor (receive falhou, rx null) sai sem gc", async () => {
        const g: any = falso()
        g.receive = () => Promise.reject(new Error("receive falhou"))
        const { f, gcs } = montarComGc(g)
        f.assinar(2, "1-a", "t", { tipo: "ndi", nome: "MIDIASALIANCA01 (OBS)" }, 0)
        await esperar(300)
        f.soltar(2, "1-a", "t")
        await esperar(2000 + 500 + 1200)
        expect(f.contagem.receptoresSoltos).toBe(1)
        expect(gcs()).toBe(0)
        f.parar()
    }, 10_000)
})
