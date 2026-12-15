import { describe, expect, it } from "vitest"
import { ehNossa, filtrarJanelas, fontesDaGaveta, guardarPorUmTempo, hwndDoId, resolverJanela } from "./aliancaJanelaLogica"

const salvo = { fonteId: "window:100:0", name: "Bloco de notas", icone: "sha-np" }

describe("resolverJanela", () => {
    it("regra 1: o mesmo id com o mesmo icone, mesmo com o titulo mudado (aba do navegador)", () => {
        const r = resolverJanela(salvo, [{ fonteId: "window:100:0", name: "Outra aba", icone: "sha-np" }], [], new Set(["window:100:0"]))
        expect(r).toEqual({ fonteId: "window:100:0", motivo: "regra1" })
    })
    it("hwnd reaproveitado por outro programa (icone diferente): recusa", () => {
        const r = resolverJanela(salvo, [{ fonteId: "window:100:0", name: "WhatsApp", icone: "sha-wa" }], [])
        expect(r).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
    it("regra 2: o programa foi reaberto (id novo, titulo e icone iguais)", () => {
        const r = resolverJanela(salvo, [{ fonteId: "window:555:0", name: "Bloco de notas", icone: "sha-np" }], [])
        // G1: a reaberta NAO volta sozinha; vem como candidata para o operador confirmar
        expect(r).toEqual({ fonteId: null, motivo: "reabriu", candidato: { fonteId: "window:555:0", icone: salvo.icone } })
    })
    it("dois titulos iguais: ambigua", () => {
        const l = [
            { fonteId: "window:1:0", name: "Bloco de notas", icone: "sha-np" },
            { fonteId: "window:2:0", name: "Bloco de notas", icone: "sha-np" }
        ]
        expect(resolverJanela(salvo, l, [])).toEqual({ fonteId: null, motivo: "ambigua" })
    })
    it("nenhuma: nao_encontrada (titulo igual com icone diferente nao vale)", () => {
        expect(resolverJanela(salvo, [], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
        expect(resolverJanela(salvo, [{ fonteId: "window:9:0", name: "Bloco de notas", icone: "outro" }], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
    it("janela nossa: recusa, mesmo pelo titulo", () => {
        expect(resolverJanela({ ...salvo, fonteId: "window:77:0" }, [], ["window:77:1"])).toEqual({ fonteId: null, motivo: "nossa" })
        const l = [{ fonteId: "window:88:0", name: "Bloco de notas", icone: "sha-np" }]
        expect(resolverJanela(salvo, l, ["window:88:1"])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
})

describe("ajudantes", () => {
    it("hwnd e nossas pelo hwnd (getMediaSourceId termina em :1)", () => {
        expect(hwndDoId("window:198880:1")).toBe("198880")
        expect(hwndDoId("screen:0:0")).toBe("")
        expect(ehNossa("window:198880:0", ["window:198880:1"])).toBe(true)
        expect(ehNossa(undefined, ["window:1:1"])).toBe(false)
    })
    it("filtra sem titulo e as nossas", () => {
        const l = [
            { fonteId: "window:1:0", name: "  " },
            { fonteId: "window:2:0", name: "AliancaShow" },
            { fonteId: "window:3:0", name: "Bloco" },
            { fonteId: "window:4:0", name: "Developer Tools - http://localhost:3000/" }
        ]
        expect(filtrarJanelas(l, ["window:2:1"])).toEqual([{ fonteId: "window:3:0", name: "Bloco" }])
    })
})

describe("programa sem icone (B6)", () => {
    const semIcone = { fonteId: "window:100:0", name: "Janela X", icone: "" }
    it("regra 1 exige o titulo igual", () => {
        expect(resolverJanela(semIcone, [{ fonteId: "window:100:0", name: "Janela X", icone: "" }], [])).toEqual({ fonteId: "window:100:0", motivo: "regra1" })
        expect(resolverJanela(semIcone, [{ fonteId: "window:100:0", name: "Outra coisa", icone: "" }], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
    it("regra 2 nao vale", () => {
        expect(resolverJanela(semIcone, [{ fonteId: "window:7:0", name: "Janela X", icone: "" }], [])).toEqual({ fonteId: null, motivo: "nao_encontrada" })
    })
})

describe("revisao B: MEDIO-1 hwnd herdado", () => {
    const s = { fonteId: "window:200000:0", name: "Avisos.txt - Bloco de notas", icone: "sha" }
    const l = [{ fonteId: "window:200000:0", name: "senhas.txt - Bloco de notas", icone: "sha" }]
    it("mesmo hwnd e icone, titulo diferente, hwnd nunca confirmado: reabriu (pede clique)", () => {
        expect(resolverJanela(s, l, [])).toEqual({ fonteId: null, motivo: "reabriu", candidato: { fonteId: "window:200000:0", icone: "sha" } })
    })
    it("o mesmo, com o hwnd confirmado nesta execucao: regra 1 (troca de aba continua no ar)", () => {
        expect(resolverJanela(s, l, [], new Set(["window:200000:0"]))).toEqual({ fonteId: "window:200000:0", motivo: "regra1" })
    })
    it("titulo igual nao precisa de confirmacao", () => {
        expect(resolverJanela(s, [{ ...l[0], name: s.name }], [])).toEqual({ fonteId: "window:200000:0", motivo: "regra1" })
    })
})

describe("guardarPorUmTempo (MEDIO-2)", () => {
    it("divide a chamada em voo e o resultado por ms", async () => {
        let t = 0
        let n = 0
        const f = guardarPorUmTempo(
            async () => ++n,
            1500,
            () => t
        )
        const [a, b] = await Promise.all([f(), f()])
        expect([a, b, n]).toEqual([1, 1, 1])
        t = 1400
        expect(await f()).toBe(1)
        t = 1600
        expect(await f()).toBe(2)
    })
    it("erro nao fica guardado", async () => {
        let n = 0
        const f = guardarPorUmTempo(
            async () => {
                n++
                throw new Error("x")
            },
            1500,
            () => 0
        )
        await expect(f()).rejects.toThrow()
        await expect(f()).rejects.toThrow()
        expect(n).toBe(2)
    })
})

describe("leva J: fontesDaGaveta (Midia > Entradas > Telas e Janelas)", () => {
    it("telas: display_id e a marca da cabine", () => {
        const r = fontesDaGaveta(
            "screen",
            [
                { id: "screen:0:0", name: "Tela 1", display_id: "111" },
                { id: "screen:1:0", name: "Tela 2", display_id: "222" }
            ],
            [],
            "111"
        )
        expect(r).toEqual([
            { id: "screen:0:0", name: "Tela 1", display_id: "111", cabine: true },
            { id: "screen:1:0", name: "Tela 2", display_id: "222", cabine: false }
        ])
    })
    it("telas sem cabine conhecida: nenhuma marcada", () => {
        expect(fontesDaGaveta("screen", [{ id: "screen:0:0", name: "Tela 1", display_id: "111" }], [], null)[0].cabine).toBe(false)
    })
    it("janelas: sem as nossas (a principal e as saidas, comparadas pelo hwnd) e sem o DevTools", () => {
        const fontes = [
            { id: "window:100:0", name: "AliançaShow" },
            { id: "window:200:0", name: "Bloco de notas" },
            { id: "window:300:0", name: "Developer Tools - x" }
        ]
        expect(fontesDaGaveta("window", fontes, ["window:100:1"], null)).toEqual([{ id: "window:200:0", name: "Bloco de notas" }])
    })
})
