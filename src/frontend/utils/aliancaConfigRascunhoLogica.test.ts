import { describe, expect, it } from "vitest"
import { aindaDiferentes, caminhosMudados, CHAVES_DE_SAIDA, eDaPagina, LISTA, naLista, porNoCaminho, restaurarSaidas, trocaDePapel, vistaDasSaidas, visuaisDeVolta } from "./aliancaConfigRascunhoLogica"

describe("a lista e fechada", () => {
    it("nada do Sirvo, nada vivo, nada de estilo", () => {
        for (const l of ["variables", "timers", "styles", "audioRouting", "dataPath", "cloudSyncData", "driveData", "groups"]) expect(LISTA[l], l).toBeUndefined()
        for (const k of ["enabled", "ndi", "rtmp", "webrtc", "blackmagic", "style", "bounds", "screen", "transparent", "out", "active"]) {
            expect(CHAVES_DE_SAIDA as readonly string[]).not.toContain(k)
            expect(naLista(["outputs", "a", k])).toBe(false)
        }
        expect(naLista(["special", "aliancaSirvoLista"])).toBe(false)
        expect(naLista(["special"])).toBe(false)
        expect(naLista(["special", "hideCursor"])).toBe(true)
        expect(naLista(["transitionData", "text"])).toBe(false)
    })
})
describe("caminhosMudados", () => {
    it("valor simples, chave de objeto e chave de saida", () => {
        const a = {
            language: "pt",
            ports: { remote: 1 },
            outputs: { a: { name: "A" } },
            special: {}
        }
        const d = {
            language: "en",
            ports: { remote: 2 },
            outputs: { a: { name: "B" } },
            special: { hideCursor: true, outra: 1 }
        }
        expect(caminhosMudados(a, d)).toEqual([["language"], ["ports", "remote"], ["special", "hideCursor"], ["outputs", "a", "name"]])
    })
    it("saida ou perfil criado ou apagado nao conta", () => {
        expect(caminhosMudados({ outputs: { a: {} }, profiles: { p: { name: "1" } } }, { outputs: { b: {} }, profiles: { p: { name: "2" }, q: {} } })).toEqual([["profiles", "p"]])
    })
    it("tocado que voltou ao valor da foto some", () => {
        expect(aindaDiferentes({ language: "pt" }, { language: "pt" }, [["language"]])).toEqual([])
        expect(aindaDiferentes({ language: "pt" }, { language: "en" }, [["language"], ["timeFormat"]])).toEqual([["language"]])
    })
})
describe("saidas", () => {
    it("a vista e copia (mudar no lugar nao muda a foto) e nao leva o streaming", () => {
        const o: any = {
            a: {
                name: "A",
                enabled: true,
                ndiData: { name: "x" },
                rtmpData: { streaming: true, fps: 30 }
            }
        }
        const v = vistaDasSaidas(o)
        o.a.ndiData.name = "y"
        expect(v).toEqual({
            a: { name: "A", ndiData: { name: "x" }, rtmpData: { fps: 30 } }
        })
    })
    it("restaura so o pedido, apaga o que a foto nao tinha e mantem o streaming", () => {
        const o: any = {
            a: {
                name: "B",
                color: "red",
                rtmpData: { fps: 60, streaming: true },
                alwaysOnTop: false
            }
        }
        const e = restaurarSaidas(o, { a: { name: "A" } }, [
            ["outputs", "a", "color"],
            ["outputs", "a", "rtmpData"],
            ["outputs", "a", "alwaysOnTop"],
            ["outputs", "sumiu", "name"]
        ])
        expect(o).toEqual({ a: { name: "B", rtmpData: { streaming: true } } })
        expect(e).toEqual({ porCima: [{ id: "a", valor: true }], ndi: [] })
    })
    it("virar retorno e troca de papel; trocar o modelo do palco nao", () => {
        const f = (s?: string) => ({ outputs: { a: { stageOutput: s } } })
        const c = ["outputs", "a", "stageOutput"]
        expect(trocaDePapel(c, f(), f("m"))).toBe(true)
        expect(trocaDePapel(c, f("m"), f())).toBe(true)
        expect(trocaDePapel(c, f("m"), f("n"))).toBe(false)
    })
    it("porNoCaminho nao cria saida que nao existe", () => {
        const f: any = { outputs: {} }
        porNoCaminho(f, ["outputs", "a", "name"], "x")
        expect(f).toEqual({ outputs: {} })
    })
})
it("eDaPagina: ate 400 ms depois do gesto", () => {
    expect([eDaPagina(1000, 1000), eDaPagina(1400, 1000), eDaPagina(1401, 1000), eDaPagina(999, 1000), eDaPagina(undefined, 1000)]).toEqual([true, true, false, false, false])
})

describe("Visuais no Voltar como estava", () => {
    const a = { id: "a", nome: "Culto" }
    it("volta o conteudo dos que existiam; o criado fica; o apagado nao ressuscita", () => {
        const agora = [
            { id: "a", nome: "Mudou" },
            { id: "n", nome: "Natal" }
        ]
        expect(visuaisDeVolta([a, { id: "b", nome: "Fora" }], agora, "a", "n")).toEqual({ lista: [a, { id: "n", nome: "Natal" }], ativo: "a" })
    })
    it("o ativo de antes foi apagado: fica o de agora", () => {
        expect(visuaisDeVolta([a], [{ id: "n", nome: "Natal" }], "a", "n").ativo).toBe("n")
    })
})
