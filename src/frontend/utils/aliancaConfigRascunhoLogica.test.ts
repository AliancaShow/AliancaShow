// Configuracoes (C4): "N alteracoes nao salvas" e Descartar. Parte pura.
import { describe, expect, it } from "vitest"
import { aceitarCaminho, caminhosMudados, contarMudancas, contarTocados, eDaPagina, filtroDeSaidas, juntarCaminhos, lojaDescartada, lojasMudadas, mudancasDaLoja, renovarForaDosTocados, restaurarSaidas, textoDeAlteracoes, valorNoCaminho, vistaDasSaidas } from "./aliancaConfigRascunhoLogica"

describe("aceitarCaminho (cabine 6, Visual)", () => {
    it("so o caminho entra na foto; o resto da loja continua contando", () => {
        const foto: any = { special: { a: 1, aliancaVisualAtivo: "x" }, styles: { s1: { template: "m1", name: "S" } }, outputs: { o: { stageOutput: "p1", name: "O" } } }
        const agora: any = { special: { a: 2, aliancaVisualAtivo: "y" }, styles: { s1: { name: "S2" }, s2: { name: "novo" } }, outputs: { o: { stageOutput: "p2", name: "O2" } } }
        aceitarCaminho(foto, agora, ["special", "aliancaVisualAtivo"])
        aceitarCaminho(foto, agora, ["styles", "s1", "template"])
        aceitarCaminho(foto, agora, ["styles", "s2"])
        aceitarCaminho(foto, agora, ["outputs", "o", "stageOutput"])
        expect(foto.special).toEqual({ a: 1, aliancaVisualAtivo: "y" })
        expect(foto.styles.s1).toEqual({ name: "S" }) // template limpo entrou; o nome mexido a mao nao
        expect(foto.styles.s2).toEqual({ name: "novo" })
        expect(foto.outputs.o).toEqual({ stageOutput: "p2", name: "O" })
        expect(contarMudancas(foto, agora)).toBe(3) // special.a, styles.s1 (nome), outputs.o (nome)
    })
    it("saida que nao esta na foto fica de fora; loja sem foto e ignorada", () => {
        const foto: any = { outputs: {} }
        aceitarCaminho(foto, { outputs: { n: { style: "s" } } }, ["outputs", "n", "style"])
        expect(foto.outputs).toEqual({})
        aceitarCaminho(foto, { special: { a: 1 } }, ["special", "a"])
        expect(foto.special).toBeUndefined()
    })
})

describe("mudancasDaLoja", () => {
    it("igual = nada mudou", () => {
        expect(mudancasDaLoja({ a: 1 }, { a: 1 })).toEqual([])
        expect(mudancasDaLoja("pt", "pt")).toEqual([])
    })
    it("objeto simples conta chave por chave, inclusive entrada nova e apagada", () => {
        expect(mudancasDaLoja({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }).sort()).toEqual(["b", "c"])
        expect(mudancasDaLoja({ a: 1, b: 2 }, { a: 1 })).toEqual(["b"])
    })
    it("valor solto ou lista conta 1", () => {
        expect(mudancasDaLoja("pt", "en")).toHaveLength(1)
        expect(mudancasDaLoja([1, 2], [1, 2, 3])).toHaveLength(1)
    })
    it("undefined e null sao a mesma coisa (nao e alteracao)", () => {
        expect(mudancasDaLoja({ a: undefined }, { a: null })).toEqual([])
    })
})

describe("contagem", () => {
    it("soma as lojas e so as lojas da foto", () => {
        const foto = { language: "pt", styles: { x: { n: 1 }, y: { n: 1 } }, ports: { remote: 1 } }
        const agora = { language: "en", styles: { x: { n: 2 }, y: { n: 1 }, z: { n: 9 } }, ports: { remote: 1 }, outraLoja: 1 }
        expect(contarMudancas(foto, agora)).toBe(3) // language, styles.x, styles.z
        expect(lojasMudadas(foto, agora).sort()).toEqual(["language", "styles"])
    })
    it("sem diferenca = zero", () => {
        const f = { a: { b: 1 } }
        expect(contarMudancas(f, JSON.parse(JSON.stringify(f)))).toBe(0)
    })
})

describe("texto do cabecalho", () => {
    it("some com zero, singular e plural", () => {
        expect(textoDeAlteracoes(0)).toBe("")
        expect(textoDeAlteracoes(1)).toBe("1 alteração nesta página")
        expect(textoDeAlteracoes(2)).toBe("2 alterações nesta página")
    })
})

describe("vista das saidas", () => {
    it("so guarda as chaves que o Descartar sabe desfazer; estado vivo e janela ficam de fora", () => {
        const v = vistaDasSaidas({ default: { name: "Telão", color: "#f00", style: "s1", enabled: true, out: { slide: 1 }, bounds: { x: 0 }, ndi: true } })
        expect(v).toEqual({ default: { name: "Telão", color: "#f00", style: "s1" } })
    })
    it("mudar o estado vivo nao conta como alteracao", () => {
        const antes = vistaDasSaidas({ a: { name: "A", out: { slide: 1 } } })
        const depois = vistaDasSaidas({ a: { name: "A", out: { slide: 2 } } })
        expect(contarMudancas({ outputs: antes }, { outputs: depois })).toBe(0)
    })
    it("renomear conta 1", () => {
        const antes = vistaDasSaidas({ a: { name: "A" } })
        const depois = vistaDasSaidas({ a: { name: "B" } })
        expect(contarMudancas({ outputs: antes }, { outputs: depois })).toBe(1)
    })
})

describe("vista das saidas (C4, correcao da revisao)", () => {
    it("cobre alwaysOnTop, ndiData, rtmpData e webrtcData; o estado vivo `streaming` fica fora", () => {
        const v = vistaDasSaidas({ a: { name: "A", alwaysOnTop: false, ndiData: { name: "X" }, rtmpData: { fps: 30, destinations: [{ url: "u" }], streaming: true }, webrtcData: { url: "w", streaming: true } } })
        expect(v.a.alwaysOnTop).toBe(false)
        expect(v.a.ndiData).toEqual({ name: "X" })
        expect(v.a.rtmpData).toEqual({ fps: 30, destinations: [{ url: "u" }] })
        expect(v.a.webrtcData).toEqual({ url: "w" })
    })
    it("ligar/desligar (enabled, ndi, rtmp, blackmagic, invisible, transparent) e tela/limites nao entram", () => {
        const base = { a: { name: "A", enabled: true, ndi: false, invisible: false, bounds: { x: 0 }, screen: "1" } }
        const depois = { a: { name: "A", enabled: false, ndi: true, invisible: true, transparent: true, blackmagic: true, bounds: { x: 1920 }, screen: "2" } }
        expect(contarMudancas({ outputs: vistaDasSaidas(base) }, { outputs: vistaDasSaidas(depois) })).toBe(0)
    })
    it("saida criada ou apagada depois da foto NAO conta (vale na hora)", () => {
        const foto = { outputs: vistaDasSaidas({ a: { name: "A" } }) }
        expect(contarMudancas(foto, { outputs: vistaDasSaidas({ a: { name: "A" }, b: { name: "B" } }) })).toBe(0)
        expect(contarMudancas(foto, { outputs: vistaDasSaidas({}) })).toBe(0)
        expect(lojasMudadas(foto, { outputs: vistaDasSaidas({ a: { name: "A" }, b: { name: "B" } }) })).toEqual([])
    })
    it("mudar so a saida que existe nos dois lados conta, mesmo com outra criada", () => {
        const foto = { outputs: vistaDasSaidas({ a: { name: "A" } }) }
        expect(contarMudancas(foto, { outputs: vistaDasSaidas({ a: { name: "A2" }, b: { name: "B" } }) })).toBe(1)
    })
})

describe("restaurarSaidas", () => {
    it("devolve varias chaves, preserva `streaming` vivo, apaga chave que a foto nao tinha e ignora saida nova/apagada", () => {
        const foto = vistaDasSaidas({ a: { name: "A", alwaysOnTop: true, style: "s1", rtmpData: { fps: 30, destinations: [] } }, apagada: { name: "Velha" } })
        const vivo: any = { a: { name: "Z", alwaysOnTop: false, style: "s2", ndiData: { name: "novo" }, rtmpData: { fps: 60, destinations: [{ url: "x" }], streaming: true }, enabled: true }, nova: { name: "Nova" } }
        const ef = restaurarSaidas(vivo, foto)
        expect(vivo.a.name).toBe("A")
        expect(vivo.a.alwaysOnTop).toBe(true)
        expect(vivo.a.style).toBe("s1")
        expect(vivo.a.ndiData).toBeUndefined()
        expect(vivo.a.rtmpData).toEqual({ fps: 30, destinations: [], streaming: true })
        expect(vivo.a.enabled).toBe(true) // vale na hora: nao e tocado
        expect(vivo.nova).toEqual({ name: "Nova" }) // saida criada depois: segue existindo
        expect(vivo.apagada).toBeUndefined() // saida apagada depois: nao volta
        expect(ef.estilo).toBe(true)
        expect(ef.sempreNoTopo).toEqual([{ id: "a", valor: true }])
        // e depois de restaurar a contagem e zero
        expect(contarMudancas({ outputs: foto }, { outputs: vistaDasSaidas(vivo) })).toBe(0)
    })
})

describe("leva B (I3): caminhos tocados", () => {
    it("caminhosMudados: loja simples, objeto por chave, outputs por id+chave, chave nova e apagada; saida so de um lado fica fora", () => {
        const antes = { language: "pt", special: { a: 1, b: 2 }, outputs: { o: { name: "A", style: "s" }, velha: { name: "V" } } }
        const depois = { language: "en", special: { a: 1, c: 3 }, outputs: { o: { name: "B", style: "s" }, nova: { name: "N" } } }
        expect(caminhosMudados(antes, depois)).toEqual([["language"], ["special", "b"], ["special", "c"], ["outputs", "o", "name"]])
        expect(caminhosMudados(antes, depois, ["language"])).toEqual([["language"]])
    })
    it("valorNoCaminho e juntarCaminhos (sem repetir)", () => {
        expect(valorNoCaminho({ s: { a: { b: 2 } } }, ["s", "a", "b"])).toBe(2)
        expect(valorNoCaminho({ s: 1 }, ["s", "a"])).toBeUndefined()
        expect(juntarCaminhos([["a"], ["b", "c"]], [["b", "c"], ["d"]])).toEqual([["a"], ["b", "c"], ["d"]])
    })
    it("renovarForaDosTocados aceita o de fora e guarda o tocado; contarTocados conta so tocado diferente", () => {
        const foto: any = { language: "pt", special: { a: 1, b: 1 } }
        const agora = { language: "en", special: { a: 2, b: 2 } }
        const tocados = [["special", "a"]]
        renovarForaDosTocados(foto, agora, tocados)
        expect(foto).toEqual({ language: "en", special: { a: 1, b: 2 } })
        expect(contarTocados(foto, agora, tocados)).toBe(1)
        expect(contarTocados(foto, agora, [["language"]])).toBe(0)
    })
    it("lojaDescartada devolve so os tocados (apaga a chave que a foto nao tinha)", () => {
        const foto = { special: { a: 1, b: 1 } }
        const agora = { special: { a: 2, b: 2, novo: 9, auto: 5 } }
        expect(
            lojaDescartada(foto, agora, "special", [
                ["special", "a"],
                ["special", "novo"]
            ])
        ).toEqual({ a: 1, b: 2, auto: 5 })
        expect(lojaDescartada({ language: "pt" }, { language: "en" }, "language", [["language"]])).toBe("pt")
    })
    it("filtroDeSaidas: por id e chave; a saida inteira vira null; outputs inteiro tira o filtro", () => {
        expect(
            filtroDeSaidas([
                ["outputs", "o", "name"],
                ["outputs", "o", "style"],
                ["outputs", "p"],
                ["special", "a"]
            ])
        ).toEqual({ o: ["name", "style"], p: null })
        expect(filtroDeSaidas([["outputs"]])).toBeUndefined()
    })
    it("restaurarSaidas com filtro so mexe no que foi pedido", () => {
        const foto = vistaDasSaidas({ a: { name: "A", style: "s1" }, b: { name: "B" } })
        const vivo: any = { a: { name: "Z", style: "s2" }, b: { name: "Y" } }
        restaurarSaidas(vivo, foto, { a: ["name"] })
        expect(vivo).toEqual({ a: { name: "A", style: "s2" }, b: { name: "Y" } })
    })
    it("eDaPagina: 0..400 ms sim, 401 ms nao, notificacao antes do gesto nao, sem notificacao nao", () => {
        expect(eDaPagina(1000, 1000)).toBe(true)
        expect(eDaPagina(1400, 1000)).toBe(true)
        expect(eDaPagina(1401, 1000)).toBe(false)
        expect(eDaPagina(999, 1000)).toBe(false)
        expect(eDaPagina(undefined, 1000)).toBe(false)
    })
})
