// Visual (V1): o aplicador falando com as lojas de verdade e com o rascunho de Configuracoes (a logica pura esta em aliancaVisualLogica.test.ts).
import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const efeitos = vi.hoisted(() => ({ refreshOut: vi.fn() }))
vi.mock("./language", () => ({ setLanguage: vi.fn() }))
vi.mock("../components/helpers/output", () => ({
    refreshOut: efeitos.refreshOut
}))
vi.mock("../IPC/main", () => ({ sendMain: vi.fn() }))
vi.mock("./request", () => ({ send: vi.fn() }))
vi.mock("./updateSettings", () => ({ updateThemeValues: vi.fn() }))
vi.mock("./save", async () => {
    const s = await import("../stores")
    return { getSyncedSettings: () => ({ styles: s.styles }) }
})

import { loaded, loadedState, outputs, special, stageShows, styles, templates } from "../stores"
import { alteracoesNaoSalvas, iniciarRascunho, marcarGestoNaPagina, pararRascunho, voltarComoEstava } from "./aliancaConfigRascunho"
import { aplicarVisualAtivo, ativarVisual, cancelarPendenciasDoVisual, darEstiloProprio, gravarVisuais, iniciarVisual, mudarCasa, mudarLinha, mudarTelaFisica, mudarVisual, problemasDoVisual, visualPendente } from "./aliancaVisualAplicador"
import { lerVisuais, type Visual } from "./aliancaVisualLogica"
import { segundaLingua } from "./aliancaLinguaEstado"

const padrao: Visual = {
    id: "pad",
    nome: "Culto padrão",
    saidas: {
        tel: { musica: "slide", biblia: "slide" },
        led: { musica: "letraLed", biblia: "slide" }
    },
    retorno: { ret: "palco1" }
}
const impulso: Visual = {
    id: "imp",
    nome: "Impulso",
    saidas: {
        tel: { musica: "slide", biblia: "slide" },
        led: { musica: "letraImp", biblia: "versImp" }
    },
    retorno: { ret: "palco2" }
}

beforeEach(() => {
    vi.useRealTimers()
    segundaLingua.set(null)
    pararRascunho()
    cancelarPendenciasDoVisual()
    templates.set({
        letraLed: { name: "Letra LED" },
        letraImp: { name: "Letra Impulso" },
        versImp: { name: "Versículo Impulso" }
    } as any)
    stageShows.set({
        palco1: { name: "Só texto" },
        palco2: { name: "Espelho" }
    } as any)
    styles.set({
        s1: { name: "Telão" },
        s2: { name: "LED", template: "letraLed" }
    } as any)
    outputs.set({
        tel: { name: "Telão", style: "s1", enabled: true },
        led: { name: "Telão LED", style: "s2", enabled: true },
        ret: { name: "Retorno", stageOutput: "palco1", enabled: true }
    } as any)
    special.set({
        outra: 1,
        aliancaVisuais: [padrao, impulso],
        aliancaVisualAtivo: "pad"
    })
})

describe("ativar um Visual", () => {
    it("escreve template/templateScripture do estilo e stageOutput do retorno, sem slide no ar = na hora", () => {
        ativarVisual("imp")
        expect(get(special).aliancaVisualAtivo).toBe("imp")
        expect((get(styles) as any).s2).toMatchObject({
            template: "letraImp",
            templateScripture: "versImp"
        })
        expect((get(styles) as any).s1.template).toBeUndefined()
        expect((get(outputs) as any).ret.stageOutput).toBe("palco2")
        // voltar ao padrão: "slide" limpa o campo
        ativarVisual("pad")
        expect((get(styles) as any).s2.templateScripture).toBeUndefined()
        expect((get(styles) as any).s2.template).toBe("letraLed")
    })
    // leva 44: sem Descartar. O que veio da pagina volta com "Voltar como estava" (pelo aplicador); o que veio de fora (a pilula) fica
    const voltar = () =>
        voltarComoEstava({
            visual: (lista, ativo) => {
                cancelarPendenciasDoVisual()
                if (lista) gravarVisuais(lista, ativo)
                aplicarVisualAtivo()
            },
            travada: () => false,
            relogioDeSalvar: () => {},
            clicker: () => {}
        })
    it("trocado na página de Configurações: Voltar como estava traz o Visual, o estilo e o retorno; o resto do special não é tocado", async () => {
        iniciarRascunho()
        special.update((s) => ({ ...s, outra: 2 })) // fora da lista da pagina
        marcarGestoNaPagina()
        ativarVisual("imp")
        await new Promise((r) => setTimeout(r, 200))
        expect(get(alteracoesNaoSalvas)).toBeGreaterThan(0)
        voltar()
        expect(get(special).aliancaVisualAtivo).toBe("pad")
        expect(get(special).outra).toBe(2)
        expect((get(styles) as any).s2.template).toBe("letraLed")
        expect((get(outputs) as any).ret.stageOutput).toBe("palco1")
        expect(get(alteracoesNaoSalvas)).toBe(0)
    })
    it("trocado por fora com Configurações aberta (sem gesto na página): não conta e Voltar não desfaz", async () => {
        iniciarRascunho()
        ativarVisual("imp")
        await new Promise((r) => setTimeout(r, 200))
        expect(get(alteracoesNaoSalvas)).toBe(0)
        voltar()
        expect(get(special).aliancaVisualAtivo).toBe("imp")
        expect((get(styles) as any).s2.template).toBe("letraImp")
        expect((get(outputs) as any).ret.stageOutput).toBe("palco2")
    })
    it("Visual que não existe quebra alto e não muda nada", () => {
        ativarVisual("nao-existe")
        expect(get(special).aliancaVisualAtivo).toBe("pad")
    })
})

describe("leva 44: tirar um campo tira do estilo", () => {
    it("Tirar a imagem de fundo e Linhas 'Todas' chegam ao estilo; o que a outra tela pede fica", () => {
        mudarLinha("pad", "led", (l) => (l.aparencia = { backgroundImage: "C:/x.jpg", layers: ["slide"] }))
        mudarTelaFisica("led", { lines: 2 })
        expect((get(styles) as any).s2).toMatchObject({ backgroundImage: "C:/x.jpg", lines: 2, layers: ["slide"] })
        mudarLinha("pad", "led", (l) => (l.aparencia = { layers: ["slide"] }))
        mudarTelaFisica("led", { lines: undefined })
        const s2 = (get(styles) as any).s2
        expect(s2.backgroundImage).toBeUndefined()
        expect(s2.lines).toBeUndefined()
        expect(s2).toMatchObject({ layers: ["slide"], template: "letraLed" })
    })
    it("um campo que o Visual nunca pediu não é tocado", () => {
        styles.update((s: any) => ({ ...s, s2: { ...s.s2, volume: 40 } }))
        mudarTelaFisica("led", { lines: 2 })
        mudarTelaFisica("led", { lines: undefined })
        expect((get(styles) as any).s2.volume).toBe(40)
    })
})

describe("D15: vale no próximo slide", () => {
    const noAr = (slide: any) => outputs.update((a: any) => ({ ...a, led: { ...a.led, out: { slide } } }))
    it("slide no ar: espera; a troca do slide escreve no mesmo instante (dentro do assinante)", () => {
        const parar = iniciarVisualPronto()
        noAr({ id: "show", layout: "l", index: 0 })
        ativarVisual("imp")
        expect((get(styles) as any).s2.template).toBe("letraLed")
        expect(get(visualPendente).saidas).toEqual(new Set(["led"]))
        // Telão não tinha slide: entrou na hora (nada a escrever) e o retorno também
        expect((get(outputs) as any).ret.stageOutput).toBe("palco2")
        noAr({ id: "show", layout: "l", index: 1 })
        expect((get(styles) as any).s2.template).toBe("letraImp")
        expect(get(visualPendente).saidas.size).toBe(0)
        parar()
    })
    it("Descartar cancela a pendência", () => {
        const parar = iniciarVisualPronto()
        noAr({ id: "show", index: 0 })
        ativarVisual("imp")
        expect(cancelarPendenciasDoVisual()).toBeGreaterThan(0)
        noAr({ id: "show", index: 1 })
        expect((get(styles) as any).s2.template).toBe("letraLed")
        parar()
    })
})

describe("leva K, revisao 3: NDI ligada depois tira a segunda lingua na hora (D2)", () => {
    const noAr = (slide: any) => outputs.update((a: any) => ({ ...a, led: { ...a.led, out: { slide } } }))
    const lingua = (saida: string) => (get(styles) as any)[(get(outputs) as any)[saida].style]?.aliancaLingua
    it("sem slide no ar: liga em todas; NDI ligada numa saida tira dela ja, a outra continua", () => {
        const parar = iniciarVisualPronto()
        segundaLingua.set("en")
        expect(lingua("led")).toBe("en")
        expect(lingua("tel")).toBe("en")
        outputs.update((a: any) => ({ ...a, led: { ...a.led, ndi: true } }))
        expect(lingua("led")).toBeUndefined()
        expect(lingua("tel")).toBe("en")
        parar()
    })
    it("com slide no ar: a lingua esperando o proximo slide e cancelada se a NDI liga antes; a troca de slide nao a poe", () => {
        const parar = iniciarVisualPronto()
        noAr({ id: "show", layout: "l", index: 0 })
        segundaLingua.set("en")
        expect(lingua("led")).toBeUndefined()
        expect(get(visualPendente).saidas.has("led")).toBe(true)
        outputs.update((a: any) => ({ ...a, led: { ...a.led, ndi: true } }))
        expect(get(visualPendente).saidas.has("led")).toBe(false)
        noAr({ id: "show", layout: "l", index: 1 })
        expect(lingua("led")).toBeUndefined()
        parar()
    })
})

describe("estilo dividido: separa sozinho, sem pergunta (o operador nunca pensa em estilo)", () => {
    it("ativar um Visual com pedidos diferentes no mesmo estilo: a segunda saída ganha uma cópia exata com o nome dela e o modelo vale", () => {
        outputs.update((a: any) => ({ ...a, tel: { ...a.tel, style: "s2" } }))
        const s2Antes = JSON.parse(JSON.stringify((get(styles) as any).s2))
        ativarVisual("imp")
        const o: any = get(outputs)
        expect(o.tel.style).toBe("s2") // a primeira fica com o original
        const novo = o.led.style
        expect(novo).not.toBe("s2")
        // cópia exata (desenha igual) + nome da saída + o modelo do Visual
        expect((get(styles) as any)[novo]).toEqual({
            ...s2Antes,
            name: "Telão LED",
            template: "letraImp",
            templateScripture: "versImp"
        })
        expect((get(styles) as any).s2.template).toBeUndefined()
        expect(get(problemasDoVisual)).toEqual([])
    })
    it("mudar a casa da saída que divide: ELA ganha o estilo próprio (cópia) e a outra fica intacta", () => {
        outputs.update((a: any) => ({ ...a, tel: { ...a.tel, style: "s2" } }))
        special.set({
            outra: 1,
            aliancaVisuais: [
                {
                    ...padrao,
                    saidas: {
                        tel: { musica: "letraLed", biblia: "slide" },
                        led: { musica: "letraLed", biblia: "slide" }
                    }
                },
                impulso
            ],
            aliancaVisualAtivo: "pad"
        })
        mudarCasa("pad", "tel", "musica", "letraImp")
        const o: any = get(outputs)
        expect(o.led.style).toBe("s2")
        expect(o.tel.style).not.toBe("s2")
        expect((get(styles) as any)[o.tel.style]).toMatchObject({
            name: "Telão 2",
            template: "letraImp"
        })
        expect((get(styles) as any).s2.template).toBe("letraLed")
        expect(lerVisuais(get(special)).find((v) => v.id === "pad")!.saidas.tel.musica).toBe("letraImp")
    })
    it("saída sem estilo que recebe modelo: ganha um estilo com o nome dela", () => {
        outputs.update((a: any) => ({
            ...a,
            tel: { name: "Telão", enabled: true }
        }))
        mudarCasa("pad", "tel", "musica", "letraImp")
        const id = (get(outputs) as any).tel.style
        expect((get(styles) as any)[id]).toEqual({
            name: "Telão 2",
            template: "letraImp"
        })
    })
    it("Visual que não é o ativo: a casa muda, mas nenhum estilo é criado", () => {
        outputs.update((a: any) => ({ ...a, tel: { ...a.tel, style: "s2" } }))
        const antes = Object.keys(get(styles))
        mudarCasa("imp", "tel", "musica", "letraLed")
        expect(Object.keys(get(styles))).toEqual(antes)
        expect((get(outputs) as any).tel.style).toBe("s2")
    })
    it("darEstiloProprio de saída que não existe quebra alto e devolve null", () => {
        expect(darEstiloProprio("nada")).toBeNull()
    })
})

describe("mudar uma casa do Visual ativo", () => {
    it("grava a lista e aplica", () => {
        mudarVisual({
            ...padrao,
            saidas: {
                ...padrao.saidas,
                tel: { musica: "letraLed", biblia: "slide" }
            }
        })
        expect(lerVisuais(get(special)).find((v) => v.id === "pad")!.saidas.tel.musica).toBe("letraLed")
        expect((get(styles) as any).s1.template).toBe("letraLed")
    })
})

describe("migração na partida", () => {
    it("sem lista: cria o Culto padrão lendo os estilos; estilos intactos; a saída só ganha a Tela física lida do estilo", () => {
        special.set({})
        const antes = JSON.stringify(get(styles))
        const parar = iniciarVisualPronto()
        const l = lerVisuais(get(special))
        expect(l).toHaveLength(1)
        expect(l[0].nome).toBe("Culto padrão")
        expect(l[0].saidas.led.musica).toBe("letraLed")
        expect(get(special).aliancaVisualAtivo).toBe(l[0].id)
        expect(JSON.stringify(get(styles))).toBe(antes)
        expect(get(special).aliancaTelaVersao).toBe(1)
        expect((get(outputs) as any).led.aliancaTelaFisica).toEqual({})
        expect((get(outputs) as any).ret.aliancaTelaFisica).toBeUndefined()
        parar()
    })
    it("Tela + Visual: estilo dividido é separado (cópia exata) e a Tela é lida do estilo", () => {
        styles.set({
            s1: {
                name: "Telão",
                aspectRatio: { width: 16, height: 9, outputResolutionAsRatio: true },
                fit: "cover",
                template: "letraLed"
            }
        } as any)
        outputs.set({
            tel: { name: "Telão", style: "s1" },
            led: { name: "Telão LED", style: "s1" }
        } as any)
        special.set({ aliancaVisuais: [padrao], aliancaVisualAtivo: "pad" })
        const parar = iniciarVisualPronto()
        const o: any = get(outputs)
        expect(o.tel.style).not.toBe(o.led.style)
        const est: any = get(styles)
        expect(o.led.aliancaTelaFisica).toEqual({
            aspectRatio: { width: 16, height: 9, outputResolutionAsRatio: true },
            fit: "cover"
        })
        const { name: _a, ...semNome } = est[o.led.style]
        expect(semNome).toEqual({
            aspectRatio: { width: 16, height: 9, outputResolutionAsRatio: true },
            fit: "cover",
            template: "letraLed"
        })
        parar()
    })
})

describe("conferência (estilo mudado por fora)", () => {
    it("estilo do LED trocado por outro caminho volta ao que a Tela diz, com aviso; estilo apagado é refeito", async () => {
        vi.useFakeTimers()
        special.set({ aliancaVisuais: [padrao], aliancaVisualAtivo: "pad" })
        const parar = iniciarVisualPronto()
        mudarTelaFisica("led", {
            aspectRatio: { width: 16, height: 9, outputResolutionAsRatio: true }
        })
        const idLed = (get(outputs) as any).led.style
        expect((get(styles) as any)[idLed].aspectRatio).toEqual({
            width: 16,
            height: 9,
            outputResolutionAsRatio: true
        })
        // config vinda de outra maquina: o mesmo estilo com 16:9 comum
        styles.update((a: any) => ({
            ...a,
            [idLed]: { ...a[idLed], aspectRatio: { width: 16, height: 9 } }
        }))
        await vi.advanceTimersByTimeAsync(2000)
        expect((get(styles) as any)[idLed].aspectRatio).toEqual({
            width: 16,
            height: 9,
            outputResolutionAsRatio: true
        })
        // o estilo some: e refeito com a Tela e o modelo do Visual (nunca 16:9 calado)
        styles.update((a: any) => {
            delete a[idLed]
            return a
        })
        await vi.advanceTimersByTimeAsync(2000)
        const novo = (get(styles) as any)[(get(outputs) as any).led.style]
        expect(novo).toMatchObject({
            aspectRatio: { width: 16, height: 9, outputResolutionAsRatio: true },
            template: "letraLed"
        })
        parar()
        vi.useRealTimers()
    })
})

function iniciarVisualPronto() {
    loaded.set(true)
    loadedState.set(["synced_settings"])
    return iniciarVisual()
}
