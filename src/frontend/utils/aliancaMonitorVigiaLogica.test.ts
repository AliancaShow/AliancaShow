import { describe, expect, it } from "vitest"
import { gestosDoOperador, precisaEscolherMonitor, registroDaSaida, registrosMudados, renumeracoes, textoDoMonitor, trocaDoStoreInteiro } from "./aliancaMonitorVigiaLogica"

const led = { name: "Painel LED", screen: null, bounds: { x: 1920, y: 0, width: 896, height: 320 }, alwaysOnTop: true }
const retorno = { name: "Retorno", screen: "3010161637", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
const ndi = { name: "NDI", invisible: true, screen: null, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }

describe("gestosDoOperador", () => {
    it("carga inicial: nunca carimba (o LED antigo estava em cima do retorno)", () => {
        expect(gestosDoOperador(null, { led, retorno })).toEqual({ peloScreen: [], pelaJanela: [] })
    })

    it("escolheu a tela no mapa (screen mudou): carimba pelo screen", () => {
        expect(gestosDoOperador({ retorno }, { retorno: { ...retorno, screen: "662987242" } })).toEqual({ peloScreen: ["retorno"], pelaJanela: [] })
    })

    it("valores a mao (screen apagado, bounds mudou): carimba pela janela", () => {
        expect(gestosDoOperador({ led }, { led: { ...led, bounds: { ...led.bounds, x: 3840 } } })).toEqual({ peloScreen: [], pelaJanela: ["led"] })
        expect(gestosDoOperador({ retorno }, { retorno: { ...retorno, screen: null } })).toEqual({ peloScreen: [], pelaJanela: ["retorno"] })
    })

    it("so o carimbo mudou (o proprio vigia escreveu): nada", () => {
        expect(gestosDoOperador({ led }, { led: { ...led, aliancaMonitor: { id: "1", nome: "X", dx: 0, dy: 0 } } })).toEqual({ peloScreen: [], pelaJanela: [] })
    })

    it("saida so de rede e saida nova: nada", () => {
        expect(gestosDoOperador({ ndi }, { ndi: { ...ndi, bounds: { ...ndi.bounds, width: 1280 } } })).toEqual({ peloScreen: [], pelaJanela: [] })
        expect(gestosDoOperador({}, { led })).toEqual({ peloScreen: [], pelaJanela: [] })
    })

    it("nome ou outro campo mudou: nada", () => {
        expect(gestosDoOperador({ led }, { led: { ...led, name: "LED" } })).toEqual({ peloScreen: [], pelaJanela: [] })
    })
})

describe("trocaDoStoreInteiro", () => {
    it("outro perfil (ids quase todos outros): sim; uma saida nova ou apagada: nao", () => {
        expect(trocaDoStoreInteiro({ a: 1, b: 1, c: 1 }, { x: 1, y: 1, z: 1 })).toBe(true)
        expect(trocaDoStoreInteiro({ a: 1, b: 1, c: 1 }, { a: 1, b: 1, c: 1, d: 1 })).toBe(false)
        expect(trocaDoStoreInteiro({ a: 1, b: 1 }, { a: 1 })).toBe(false)
    })
})

describe("precisaEscolherMonitor", () => {
    it("so janela habilitada sem screen e sem carimbo", () => {
        expect(precisaEscolherMonitor(led)).toBe(true)
        expect(precisaEscolherMonitor({ ...led, aliancaMonitor: { id: "1", nome: "", dx: 0, dy: 0 } })).toBe(false)
        expect(precisaEscolherMonitor(retorno)).toBe(false)
        expect(precisaEscolherMonitor(ndi)).toBe(false)
        expect(precisaEscolherMonitor({ ...led, enabled: false })).toBe(false)
    })
})

describe("registro", () => {
    it("leva so o que o processo principal usa", () => {
        expect(registroDaSaida("led", led)).toEqual({ outputId: "led", nome: "Painel LED", screen: null, aliancaMonitor: null, bounds: { x: 1920, y: 0, width: 896, height: 320 }, invisible: false, enabled: true, alwaysOnTop: true })
    })
    it("mudados: so quem mudou campo relevante; tudo na carga inicial", () => {
        expect(registrosMudados(null, { led, retorno })).toEqual(["led", "retorno"])
        expect(registrosMudados({ led, retorno }, { led: { ...led, name: "LED" }, retorno })).toEqual(["led"])
        expect(registrosMudados({ led, retorno }, { led: { ...led, out: { slide: 1 } } as any, retorno })).toEqual([])
    })
})

describe("textoDoMonitor", () => {
    it("desconectado e erro fixo; voltou e info; desconhecido e null", () => {
        expect(textoDoMonitor("desconectado", "Retorno", "T27C310")).toMatchObject({ nivel: "erro", fixo: true })
        expect(textoDoMonitor("voltou", "Retorno", "T27C310")).toMatchObject({ nivel: "info", fixo: false })
        expect(textoDoMonitor("xyz", "Retorno", "T27C310")).toBeNull()
    })
})

// leva G (G9): o numero novo do monitor (o Windows troca ao reiniciar) vai para a config; o nome e o resto ficam como estavam
describe("renumeracoes", () => {
    const telas = [
        { id: 45356701, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 },
        { id: 2080013517, label: "NOVA HD CARD", bounds: { x: 1920, y: 0, width: 1024, height: 768 }, scaleFactor: 1.25 },
        { id: 513407706, label: "T27C310", bounds: { x: 2944, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
    ]
    const ret = { name: "Retorno", screen: "662987242", bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0, escala: 1 } }
    const ledC = { name: "Painel LED", screen: null, bounds: { x: 3904, y: 10, width: 896, height: 320 }, aliancaMonitor: { id: "2307139946", nome: "NOVA HD CARD", dx: 64, dy: 10, escala: 1 } }
    const cab = { name: "Cabine", screen: "45356701", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, aliancaMonitor: { id: "45356701", nome: "E2241", dx: 0, dy: 0, escala: 1 } }

    it("so muda screen e aliancaMonitor.id; dx, dy, escala e bounds iguais", () => {
        const r = renumeracoes({ ret, led: ledC, cab }, telas)
        expect(r).toEqual({
            ret: { screen: "513407706", aliancaMonitor: { id: "513407706", nome: "T27C310", dx: 0, dy: 0, escala: 1 } },
            led: { aliancaMonitor: { id: "2080013517", nome: "NOVA HD CARD", dx: 64, dy: 10, escala: 1 } }
        })
    })

    it("segunda passada nao muda nada", () => {
        const r = renumeracoes({ ret, led: ledC, cab }, telas)
        const depois = { ret: { ...ret, ...r.ret }, led: { ...ledC, ...r.led }, cab }
        expect(depois.led.bounds).toEqual(ledC.bounds)
        expect(renumeracoes(depois, telas)).toEqual({})
    })

    it("sem nome, so de rede, sem carimbo, ambigua ou sem telas: nada", () => {
        expect(renumeracoes({ s: { ...ret, aliancaMonitor: { ...ret.aliancaMonitor, nome: "" } } }, telas)).toEqual({})
        expect(renumeracoes({ s: { ...ret, invisible: true } }, telas)).toEqual({})
        expect(renumeracoes({ s: { ...ret, aliancaMonitor: null }, led }, telas)).toEqual({})
        const outra = { ...ret, name: "Outra", screen: "45356701", aliancaMonitor: { ...ret.aliancaMonitor, id: "45356701" } }
        expect(renumeracoes({ ret, outra }, telas)).toEqual({})
        expect(renumeracoes({ ret }, telas, "513407706")).toEqual({}) // o T27C310 e a cabine: nunca pelo nome
        expect(renumeracoes({ ret }, [])).toEqual({})
    })

    it("dois reinicios (X -> Y -> Z): saida so de rede com X fica; duas saidas com X e Y vao para Z", () => {
        const Z = [telas[0], telas[1], { ...telas[2], id: 999001 }]
        const telaoY = { ...ret, screen: "513407706", aliancaMonitor: { ...ret.aliancaMonitor, id: "513407706" } }
        const ndiX = { ...ret, name: "NDI", invisible: true }
        expect(renumeracoes({ telaoY, ndiX }, Z)).toEqual({ telaoY: { screen: "999001", aliancaMonitor: { ...ret.aliancaMonitor, id: "999001" } } })
        expect(Object.keys(renumeracoes({ telaoY, palcoX: ret }, Z))).toEqual(["telaoY", "palcoX"])
    })

    it("o aviso 'renumerado' nao tem texto (o vigia o trata antes de textoDoMonitor)", () => {
        expect(textoDoMonitor("renumerado", "Retorno", "T27C310")).toBeNull()
    })
})

describe("leva J: textos da cabine e do monitor so", () => {
    it("cada estado novo do processo principal tem texto (senao viraria falha alta 'monitor-aviso-torto')", () => {
        const estados = ["desconectado-um-monitor", "na-cabine-forcada", "na-cabine-partida", "na-cabine-principal", "na-cabine-ligada", "na-cabine-voltou", "na-cabine-fim", "arrasto-recusado", "alinhar-recusado"]
        for (const e of estados) expect(textoDoMonitor(e, "Telão", "EPSON"), e).not.toBeNull()
    })
    it("principal no telao: fixo, diz que o telao continua no ar e ensina Win+Shift+seta", () => {
        const t = textoDoMonitor("na-cabine-principal", "Telão", "EPSON")!
        expect(t).toMatchObject({ nivel: "aviso", fixo: true })
        expect(t.texto).toMatch(/telão continua no ar/)
        expect(t.texto).toMatch(/Win\+Shift\+seta/)
    })
    it("forcada: vermelho fixo; partida: aviso fixo; volta: some sozinho", () => {
        expect(textoDoMonitor("na-cabine-forcada", "Telão", "")).toMatchObject({ nivel: "erro", fixo: true })
        expect(textoDoMonitor("na-cabine-partida", "Telão", "")).toMatchObject({ nivel: "aviso", fixo: true })
        expect(textoDoMonitor("na-cabine-voltou", "Telão", "")).toMatchObject({ nivel: "info", fixo: false })
    })
    it("um monitor so (Win+P Duplicar): diz Win+P Estender e que Forcar nao resolve", () => {
        const t = textoDoMonitor("desconectado-um-monitor", "Telão", "EPSON")!
        expect(t).toMatchObject({ nivel: "erro", fixo: true })
        expect(t.texto).toMatch(/Win\+P › Estender/)
        expect(t.texto).toMatch(/Forçar saída não resolve/)
        // revisao M6: o caminho de volta, na ordem
        expect(t.texto).toMatch(/Ctrl\+O desliga as saídas, depois Win\+P › Estender/)
    })
    it("revisao M1: 'ligada' fala da SAIDA no lugar errado, nunca manda mover a janela do AliançaShow", () => {
        const t = textoDoMonitor("na-cabine-ligada", "Retorno", "E2241")!
        expect(t).toMatchObject({ nivel: "aviso", fixo: true })
        expect(t.texto).not.toMatch(/Arraste esta janela/)
        expect(t.texto).not.toMatch(/Win\+Shift\+seta/)
        expect(t.texto).toMatch(/“Retorno” está ligado no monitor onde está o AliançaShow/)
        expect(t.texto).toMatch(/Ctrl\+O/)
    })
    it("partida e forcada ensinam Ctrl+O (revisao M6)", () => {
        expect(textoDoMonitor("na-cabine-partida", "Telão", "")!.texto).toMatch(/Ctrl\+O desliga as saídas/)
        expect(textoDoMonitor("na-cabine-forcada", "Telão", "")!.texto).toMatch(/Ctrl\+O desliga as saídas/)
    })
    it("revisao B7: 'voltou' nao diz quem mudou de monitor", () => {
        expect(textoDoMonitor("na-cabine-voltou", "Telão", "")!.texto).toBe("Telão: não está mais no mesmo monitor do AliançaShow.")
    })
})
