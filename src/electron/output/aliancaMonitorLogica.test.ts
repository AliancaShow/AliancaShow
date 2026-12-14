import { describe, expect, it } from "vitest"
import { acharMonitor, alvoDoDestino, carimboDoMonitorInteiro, decidirExibicao, destinoDaSaida, estaNaCabine, monitorDaCabine, monitorDaJanela, monitorDosBounds, nomeValido, planoDaCabine, planoDoReavaliar, planoDoSoltar, type Monitor } from "./aliancaMonitorLogica"

// a cabine de 23/nov: cabine | retorno | LED (e a ordem trocada que o Windows fez)
const CABINE: Monitor = { id: 3717067799, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
const RETORNO: Monitor = { id: 662987242, label: "T27C310", bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
const LED: Monitor = { id: 2307139946, label: "NOVA HD CARD", bounds: { x: 3840, y: 0, width: 1024, height: 768 }, scaleFactor: 1 }
const ORDEM_A = [CABINE, RETORNO, LED]
// LED no meio, retorno a direita: mesmos ids, outras coordenadas
const ORDEM_B: Monitor[] = [CABINE, { ...LED, bounds: { ...LED.bounds, x: 1920 } }, { ...RETORNO, bounds: { ...RETORNO.bounds, x: 2944 } }]
// retorno desconectado: o Windows puxa o LED para o lugar dele
const SEM_RETORNO: Monitor[] = [CABINE, { ...LED, bounds: { ...LED.bounds, x: 1920 } }]

const ledComMonitor = { screen: null, bounds: { x: 3840, y: 0, width: 896, height: 320 }, aliancaMonitor: { id: "2307139946", nome: "NOVA HD CARD", dx: 0, dy: 0, escala: 1 } }

describe("destinoDaSaida", () => {
    it("screen salvo e ligado: o monitor inteiro, onde quer que ele esteja", () => {
        expect(destinoDaSaida({ screen: "662987242", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }, ORDEM_A)).toMatchObject({ tipo: "monitor-inteiro", bounds: RETORNO.bounds })
        expect(destinoDaSaida({ screen: "662987242", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }, ORDEM_B)).toMatchObject({ tipo: "monitor-inteiro", bounds: { x: 2944, y: 0, width: 1920, height: 1080 } })
    })

    it("screen salvo e ausente (o 3010161637 do Retorno): DESCONECTADO, nunca as coordenadas soltas", () => {
        expect(destinoDaSaida({ screen: "3010161637", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }, ORDEM_A)).toEqual({ tipo: "desconectado", monitor: "3010161637" })
    })

    it("screen ausente com o carimbo do mesmo monitor: o aviso diz o NOME", () => {
        const s = { screen: "662987242", aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(s, SEM_RETORNO)).toEqual({ tipo: "desconectado", monitor: "T27C310" })
    })

    it("tamanho proprio: segue o monitor quando o Windows troca a ordem", () => {
        expect(destinoDaSaida(ledComMonitor, ORDEM_A)).toMatchObject({ tipo: "dentro-do-monitor", bounds: { x: 3840, y: 0, width: 896, height: 320 } })
        expect(destinoDaSaida(ledComMonitor, ORDEM_B)).toMatchObject({ tipo: "dentro-do-monitor", bounds: { x: 1920, y: 0, width: 896, height: 320 } })
    })

    it("tamanho proprio com deslocamento dentro do monitor", () => {
        const s = { ...ledComMonitor, aliancaMonitor: { ...ledComMonitor.aliancaMonitor, dx: 64, dy: 10 } }
        expect(destinoDaSaida(s, ORDEM_B)).toMatchObject({ bounds: { x: 1984, y: 10, width: 896, height: 320 } })
    })

    it("tamanho proprio e o monitor desconectado: DESCONECTADO (nao vai para quem ficou no lugar)", () => {
        const retornoProprio = { screen: null, bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(retornoProprio, SEM_RETORNO)).toEqual({ tipo: "desconectado", monitor: "T27C310" })
    })

    it("o monitor volta com o mesmo id: volta para ele", () => {
        expect(destinoDaSaida(ledComMonitor, SEM_RETORNO)).toMatchObject({ tipo: "dentro-do-monitor", bounds: { x: 1920 } })
    })

    it("outro monitor no mesmo lugar (id diferente): DESCONECTADO", () => {
        const outro: Monitor = { id: 999, label: "OUTRO", bounds: { x: 3840, y: 0, width: 1024, height: 768 } }
        expect(destinoDaSaida(ledComMonitor, [CABINE, RETORNO, outro])).toEqual({ tipo: "desconectado", monitor: "NOVA HD CARD" })
    })

    it("screen manda sobre o carimbo (mapa grava screen; o carimbo pode estar velho)", () => {
        const s = { screen: "662987242", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, aliancaMonitor: { id: "2307139946", nome: "NOVA HD CARD", dx: 0, dy: 0 } }
        expect(destinoDaSaida(s, ORDEM_A)).toMatchObject({ tipo: "monitor-inteiro", bounds: RETORNO.bounds })
    })

    it("config antiga (sem screen e sem carimbo): 'antigo'", () => {
        expect(destinoDaSaida({ screen: null, bounds: { x: 1920, y: 0, width: 896, height: 320 } }, ORDEM_A)).toEqual({ tipo: "antigo" })
        expect(destinoDaSaida({ bounds: { x: 0, y: 0, width: 1, height: 1 }, aliancaMonitor: null }, ORDEM_A)).toEqual({ tipo: "antigo" })
        expect(destinoDaSaida({ screen: "", bounds: null }, ORDEM_A)).toEqual({ tipo: "antigo" })
    })

    it("escala diferente da gravada: marca escalaMudou", () => {
        const s = { ...ledComMonitor, aliancaMonitor: { ...ledComMonitor.aliancaMonitor, escala: 1.25 } }
        expect(destinoDaSaida(s, ORDEM_A)).toMatchObject({ escalaMudou: true })
        expect(destinoDaSaida(ledComMonitor, ORDEM_A)).toMatchObject({ escalaMudou: false })
    })

    it("coordenadas negativas (monitor a esquerda da cabine)", () => {
        const esq: Monitor = { id: 5, label: "ESQ", bounds: { x: -1920, y: -200, width: 1920, height: 1080 } }
        const s = { bounds: { x: 0, y: 0, width: 800, height: 600 }, aliancaMonitor: { id: "5", nome: "ESQ", dx: 100, dy: 50 } }
        expect(destinoDaSaida(s, [CABINE, esq])).toMatchObject({ bounds: { x: -1820, y: -150, width: 800, height: 600 } })
    })
})

describe("monitorDaJanela", () => {
    it("pelo CENTRO, a mesma regra da recusa da cabine (leva J, revisao M2)", () => {
        expect(monitorDaJanela({ x: 3840, y: 0, width: 896, height: 320 }, ORDEM_A)).toEqual({ id: "2307139946", nome: "NOVA HD CARD", dx: 0, dy: 0, escala: 1 })
        // uma janela larga que comeca no LED e vaza: o centro (2880) ainda esta no LED (1920..2944)
        expect(monitorDaJanela({ x: 1920, y: 0, width: 1920, height: 1080 }, ORDEM_B)).toMatchObject({ id: "2307139946", dx: 0 })
        expect(monitorDaJanela({ x: 1984, y: 10, width: 896, height: 320 }, ORDEM_B)).toMatchObject({ id: "2307139946", dx: 64, dy: 10 })
    })

    it("fora de qualquer monitor: null (nao carimba)", () => {
        expect(monitorDaJanela({ x: 5000, y: 0, width: 100, height: 100 }, ORDEM_A)).toBeNull()
        expect(monitorDaJanela({ x: -100, y: 0, width: 100, height: 100 }, ORDEM_A)).toBeNull()
        // o canto fora, o centro dentro: e do monitor do centro, dx negativo
        expect(monitorDaJanela({ x: -10, y: 0, width: 100, height: 100 }, ORDEM_A)).toMatchObject({ id: "3717067799", dx: -10 })
    })

    it("x = 1900 com o projetor em 1920: e do PROJETOR (o centro), igual a recusa; volta ao mesmo lugar pelo destino", () => {
        const c = monitorDaJanela({ x: 1900, y: 0, width: 1920, height: 1080 }, ORDEM_A)!
        expect(c).toMatchObject({ id: "662987242", dx: -20, dy: 0 })
        expect(estaNaCabine({ bounds: { x: 1900, y: 0, width: 1920, height: 1080 } }, ORDEM_A, String(CABINE.id))).toBe(false)
        expect(estaNaCabine({ monitorId: c.id }, ORDEM_A, String(CABINE.id))).toBe(false)
        expect(destinoDaSaida({ screen: null, bounds: { x: 1900, y: 0, width: 1920, height: 1080 }, aliancaMonitor: c }, ORDEM_A)).toMatchObject({ tipo: "dentro-do-monitor", bounds: { x: 1900, y: 0 } })
    })

    it("o carimbo e a recusa nunca discordam (varredura de x)", () => {
        for (let x = -200; x <= 4000; x += 50) {
            const b = { x, y: 100, width: 1280, height: 720 }
            const c = monitorDaJanela(b, ORDEM_A)
            const recusa = estaNaCabine({ bounds: b }, ORDEM_A, String(CABINE.id))
            expect(!!c && c.id === String(CABINE.id)).toBe(recusa)
        }
    })

    it("borda direita do monitor e exclusiva", () => {
        expect(monitorDaJanela({ x: 1920, y: 0, width: 10, height: 10 }, ORDEM_A)).toMatchObject({ id: "662987242" })
    })
})

describe("carimboDoMonitorInteiro", () => {
    it("dx/dy 0, com nome e escala", () => {
        expect(carimboDoMonitorInteiro(RETORNO)).toEqual({ id: "662987242", nome: "T27C310", dx: 0, dy: 0, escala: 1 })
    })
})

// leva G (G9): o Windows trocou os numeros depois de reiniciar (8/dez); os nomes ficaram. LED 1024x768 em x=1920, retorno em x=2944
const CABINE_8DEZ: Monitor = { id: 45356701, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
const LED_8DEZ: Monitor = { id: 2080013517, label: "NOVA HD CARD", bounds: { x: 1920, y: 0, width: 1024, height: 768 }, scaleFactor: 1 }
const RETORNO_8DEZ: Monitor = { id: 513407706, label: "T27C310", bounds: { x: 2944, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
const DEZ_8 = [CABINE_8DEZ, LED_8DEZ, RETORNO_8DEZ]
const retorno23nov = { screen: "662987242", bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0, escala: 1 } }
const led23nov = { screen: null, bounds: { x: 3840, y: 0, width: 896, height: 320 }, aliancaMonitor: { id: "2307139946", nome: "NOVA HD CARD", dx: 64, dy: 10, escala: 1 } }

describe("acharMonitor / destinoDaSaida depois de reiniciar o Windows (G9)", () => {
    it("monitor inteiro com o numero de 23/nov: acha o T27C310 de 8/dez pelo nome", () => {
        expect(destinoDaSaida(retorno23nov, DEZ_8)).toMatchObject({ tipo: "monitor-inteiro", bounds: RETORNO_8DEZ.bounds, monitor: { id: 513407706 }, peloNome: true })
    })

    it("LED de tamanho proprio: dentro do NOVA HD CARD de 8/dez, com o mesmo deslocamento", () => {
        expect(destinoDaSaida(led23nov, DEZ_8)).toMatchObject({ tipo: "dentro-do-monitor", bounds: { x: 1984, y: 10, width: 896, height: 320 }, monitor: { id: 2080013517 }, peloNome: true, escalaMudou: false })
    })

    it("pelo numero nao marca peloNome", () => {
        expect(destinoDaSaida(ledComMonitor, ORDEM_A)).not.toHaveProperty("peloNome")
        expect(acharMonitor("662987242", "T27C310", ORDEM_A)).toEqual({ monitor: RETORNO, peloNome: false })
    })

    it("dois monitores ligados com o mesmo nome: nao adivinha (DESCONECTADO)", () => {
        const outroT27: Monitor = { ...RETORNO_8DEZ, id: 77, bounds: { ...RETORNO_8DEZ.bounds, x: 4864 } }
        expect(destinoDaSaida(retorno23nov, [...DEZ_8, outroT27])).toEqual({ tipo: "desconectado", monitor: "T27C310" })
    })

    it("outra saida com janela carimbada com o mesmo nome num numero que EXISTE (outro monitor): nao adivinha", () => {
        const outra = { screen: "45356701", aliancaMonitor: { id: "45356701", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(retorno23nov, DEZ_8, { salvas: [retorno23nov, outra] })).toEqual({ tipo: "desconectado", monitor: "T27C310" })
        // so de rede ou desabilitada nao conta
        expect(destinoDaSaida(retorno23nov, DEZ_8, { salvas: [{ ...outra, invisible: true }] })).toMatchObject({ tipo: "monitor-inteiro", peloNome: true })
        expect(destinoDaSaida(retorno23nov, DEZ_8, { salvas: [{ ...outra, enabled: false }] })).toMatchObject({ tipo: "monitor-inteiro", peloNome: true })
    })

    it("outra saida ja com o numero novo do mesmo monitor: nao e outro aparelho", () => {
        const espelho = { screen: "513407706", aliancaMonitor: { id: "513407706", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(retorno23nov, DEZ_8, { salvas: [retorno23nov, espelho] })).toMatchObject({ tipo: "monitor-inteiro", peloNome: true })
    })

    it("dois reinicios seguidos (X -> Y -> Z): numeros velhos misturados no disco nao travam", () => {
        const Z: Monitor[] = [CABINE_8DEZ, LED_8DEZ, { ...RETORNO_8DEZ, id: 999001 }]
        const telaoY = { screen: "513407706", aliancaMonitor: { id: "513407706", nome: "T27C310", dx: 0, dy: 0 } }
        const ndiX = { invisible: true, screen: "662987242", aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(telaoY, Z, { salvas: [telaoY, ndiX] })).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 999001 }, peloNome: true })
        // duas saidas do mesmo monitor carimbadas em sessoes diferentes (X e Y): as duas acham o monitor de agora
        const palcoX = { screen: "662987242", aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(telaoY, Z, { salvas: [telaoY, palcoX] })).toMatchObject({ monitor: { id: 999001 }, peloNome: true })
        expect(destinoDaSaida(palcoX, Z, { salvas: [telaoY, palcoX] })).toMatchObject({ monitor: { id: 999001 }, peloNome: true })
    })

    it("nunca acha pelo nome o monitor da cabine (janela principal)", () => {
        const cab23 = { screen: "3717067799", aliancaMonitor: { id: "3717067799", nome: "E2241", dx: 0, dy: 0 } }
        expect(destinoDaSaida(cab23, DEZ_8, { cabine: "45356701" })).toEqual({ tipo: "desconectado", monitor: "E2241" })
        expect(destinoDaSaida(retorno23nov, DEZ_8, { cabine: "45356701" })).toMatchObject({ tipo: "monitor-inteiro", peloNome: true })
        // pelo numero continua valendo (o operador escolheu)
        expect(destinoDaSaida({ ...cab23, screen: "45356701" }, DEZ_8, { cabine: "45356701" })).toMatchObject({ tipo: "monitor-inteiro" })
    })

    it("avaliacao de display-removed (semNome): sem o numero e DESCONECTADO, nao vai para o vizinho igual", () => {
        expect(destinoDaSaida(retorno23nov, DEZ_8, { semNome: true })).toEqual({ tipo: "desconectado", monitor: "T27C310" })
        expect(destinoDaSaida({ ...retorno23nov, screen: "513407706", aliancaMonitor: { ...retorno23nov.aliancaMonitor, id: "513407706" } }, DEZ_8, { semNome: true })).toMatchObject({ tipo: "monitor-inteiro" })
    })

    it("nome vazio ou generico: nao acha pelo nome", () => {
        const semNome: Monitor[] = [CABINE_8DEZ, { ...LED_8DEZ, label: "" }]
        expect(destinoDaSaida({ ...led23nov, aliancaMonitor: { ...led23nov.aliancaMonitor, nome: "" } }, semNome)).toEqual({ tipo: "desconectado", monitor: "2307139946" })
        const generico: Monitor[] = [CABINE_8DEZ, { ...LED_8DEZ, label: "Generic PnP Monitor" }]
        expect(destinoDaSaida({ ...led23nov, aliancaMonitor: { ...led23nov.aliancaMonitor, nome: "Generic PnP Monitor" } }, generico)).toEqual({ tipo: "desconectado", monitor: "Generic PnP Monitor" })
    })

    it("screen sem carimbo, ou carimbo de outro numero: nao usa o nome", () => {
        expect(destinoDaSaida({ screen: "662987242" }, DEZ_8)).toEqual({ tipo: "desconectado", monitor: "662987242" })
        expect(destinoDaSaida({ screen: "662987242", aliancaMonitor: { id: "999", nome: "T27C310", dx: 0, dy: 0 } }, DEZ_8)).toEqual({ tipo: "desconectado", monitor: "662987242" })
    })

    it("nao exige a mesma resolucao", () => {
        const maior: Monitor[] = [CABINE_8DEZ, { ...RETORNO_8DEZ, bounds: { ...RETORNO_8DEZ.bounds, width: 2560, height: 1440 } }]
        expect(destinoDaSaida(retorno23nov, maior)).toMatchObject({ tipo: "monitor-inteiro", peloNome: true })
    })
})

// ---------------------------------------------------------------------------------------------------------------------------------------
// leva J (14/dez), TELAS: a regra da cabine (gesto recusa; toggle, partida e principal no telao mostram com aviso). Monitores FALSOS: nenhuma
// janela real e movida.
describe("leva J: o numero salvo que virou o da cabine (B4 + B3 da 2a critica)", () => {
    // reinicio: o Windows deu ao monitor da CABINE o numero que o telao (EPSON) tinha; o EPSON ganhou outro numero
    const cab: Monitor = { id: 111, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
    const epson: Monitor = { id: 222, label: "EPSON PJ", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
    const telao = { screen: "111", aliancaMonitor: { id: "111", nome: "EPSON PJ", dx: 0, dy: 0 } }

    it("nome do carimbo prova outro aparelho e ACHA o EPSON: vai para ele, peloNome (renumeracoes recarimba)", () => {
        expect(destinoDaSaida(telao, [cab, epson], { cabine: "111" })).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 222 }, peloNome: true })
    })
    it("sem a cabine informada: o numero manda (como antes)", () => {
        expect(destinoDaSaida(telao, [cab, epson])).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 111 } })
    })
    it("label atual generico (extensor HDMI): fica no NUMERO, nunca desconectado", () => {
        const generico = { ...cab, label: "Generic PnP Monitor" }
        const d = destinoDaSaida(telao, [generico, epson], { cabine: "111" })
        expect(d).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 111 } })
        expect(d).not.toHaveProperty("peloNome")
    })
    it("display-removed (semNome): fica no numero", () => {
        expect(destinoDaSaida(telao, [cab, epson], { cabine: "111", semNome: true })).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 111 } })
    })
    it("nenhum monitor com o nome do carimbo (Win+P Duplicar, so a cabine): fica no numero", () => {
        expect(destinoDaSaida(telao, [cab], { cabine: "111" })).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 111 } })
    })
    it("carimbo com o nome da PROPRIA cabine (escolha salva la, ou a principal foi para o telao): fica no numero", () => {
        const s = { screen: "111", aliancaMonitor: { id: "111", nome: "E2241", dx: 0, dy: 0 } }
        expect(destinoDaSaida(s, [cab, epson], { cabine: "111" })).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 111 } })
    })
    it("dois monitores do mesmo modelo (cabine e retorno DELL): fica no numero (o retorno abre na cabine COM aviso, decisao M5)", () => {
        const dell1: Monitor = { id: 111, label: "DELL U2415", bounds: cab.bounds }
        const dell2: Monitor = { id: 333, label: "DELL U2415", bounds: epson.bounds }
        const s = { screen: "111", aliancaMonitor: { id: "111", nome: "DELL U2415", dx: 0, dy: 0 } }
        expect(destinoDaSaida(s, [dell1, dell2], { cabine: "111" })).toMatchObject({ tipo: "monitor-inteiro", monitor: { id: 111 } })
    })
    it("tamanho proprio (LED) com o numero da cabine e o nome do LED ligado noutro numero: segue o LED", () => {
        const led: Monitor = { id: 444, label: "NOVA HD CARD", bounds: { x: 3840, y: 0, width: 1024, height: 768 } }
        const s = { screen: null, bounds: { x: 0, y: 0, width: 896, height: 320 }, aliancaMonitor: { id: "111", nome: "NOVA HD CARD", dx: 0, dy: 0 } }
        expect(destinoDaSaida(s, [cab, epson, led], { cabine: "111" })).toMatchObject({ tipo: "dentro-do-monitor", bounds: { x: 3840, y: 0, width: 896, height: 320 }, peloNome: true })
    })
    it("nomeValido", () => {
        expect([nomeValido("EPSON"), nomeValido(""), nomeValido("  "), nomeValido(undefined), nomeValido("Generic PnP Monitor"), nomeValido("Monitor")]).toEqual([true, false, false, false, false, false])
    })
})

describe("leva J: monitorDaCabine (uma fonte so)", () => {
    const A: Monitor = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
    const B: Monitor = { id: 2, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
    const C: Monitor = { id: 3, bounds: { x: -1080, y: -420, width: 1080, height: 1920 } }
    it("maximizada com a sobra de -8 px do Windows: o monitor dela", () => {
        expect(monitorDaCabine({ x: -8, y: -8, width: 1936, height: 1056 }, [C, A, B])).toEqual({ id: "1", dentro: true })
    })
    it("esticada entre dois: o de maior area", () => {
        expect(monitorDaCabine({ x: 1500, y: 0, width: 1000, height: 800 }, [A, B])).toEqual({ id: "2", dentro: true })
    })
    it("x negativo (retrato a esquerda)", () => {
        expect(monitorDaCabine({ x: -1000, y: 0, width: 800, height: 800 }, [A, B, C])).toEqual({ id: "3", dentro: true })
    })
    it("os -32000 da minimizada caem fora de todos: o mais perto, marcado dentro=false (quem chama usa getNormalBounds)", () => {
        expect(monitorDaCabine({ x: -32000, y: -32000, width: 160, height: 28 }, [A, B])?.dentro).toBe(false)
    })
    it("sem janela: null", () => {
        expect(monitorDaCabine(null, [A, B])).toBeNull()
    })
})

describe("leva J: estaNaCabine", () => {
    // escalas mistas: cabine a 150 % e projetor a 100 %; os retangulos DIP se sobrepoem 20 px
    const cab: Monitor = { id: 10, bounds: { x: 0, y: 0, width: 1280, height: 720 }, scaleFactor: 1.5 }
    const proj: Monitor = { id: 20, bounds: { x: 1260, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }
    it("monitor achado: pelo ID, nunca pela geometria (o telao inteiro no projetor sobreposto 20 px nao e cabine)", () => {
        expect(estaNaCabine({ monitorId: 20 }, [cab, proj], "10")).toBe(false)
        expect(estaNaCabine({ monitorId: 10 }, [cab, proj], "10")).toBe(true)
    })
    it("bounds soltos: o monitor do CENTRO", () => {
        expect(estaNaCabine({ bounds: { x: 1260, y: 0, width: 1920, height: 1080 } }, [cab, proj], "10")).toBe(false)
        expect(estaNaCabine({ bounds: { x: 0, y: 0, width: 896, height: 320 } }, [cab, proj], "10")).toBe(true)
    })
    it("monitorDosBounds: pelo centro; centro fora de todos = nenhum", () => {
        const M: Monitor = { id: 1, bounds: { x: 0, y: 0, width: 100, height: 100 } }
        expect(monitorDosBounds({ x: -10, y: 0, width: 200, height: 100 }, [M])?.id).toBe(1)
        expect(monitorDosBounds({ x: 500, y: 500, width: 10, height: 10 }, [M])).toBeNull()
    })
    it("cabine desconhecida: false (a recusa do gesto trata o 'nao sei' a parte)", () => {
        expect(estaNaCabine({ monitorId: 10 }, [cab], null)).toBe(false)
    })
    it("alvoDoDestino: monitor achado por id; antigo pelos bounds; desconectado = nenhum", () => {
        expect(alvoDoDestino({ tipo: "monitor-inteiro", bounds: cab.bounds, monitor: cab })).toEqual({ monitorId: 10 })
        expect(alvoDoDestino({ tipo: "antigo" }, { x: 0, y: 0, width: 1920, height: 1080 })).toEqual({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } })
        expect(alvoDoDestino({ tipo: "antigo" }, { x: 0, y: 0, width: 0, height: 0 })).toBeNull()
        expect(alvoDoDestino({ tipo: "desconectado", monitor: "X" })).toBeNull()
    })
})

describe("leva J: decidirExibicao (gesto recusa; o resto mostra com aviso)", () => {
    it("gesto na cabine: recusa; fora: mostra", () => {
        expect(decidirExibicao({ origem: "gesto", naCabine: true, ligada: true })).toEqual({ mostrar: false, aviso: null })
        expect(decidirExibicao({ origem: "gesto", naCabine: false, ligada: true })).toEqual({ mostrar: true, aviso: null })
    })
    it("B1: toggle (Ctrl+O, pilula, Companion, menu) na cabine MOSTRA com aviso", () => {
        expect(decidirExibicao({ origem: "toggle", naCabine: true, ligada: true })).toEqual({ mostrar: true, aviso: "ligada" })
    })
    it("partida e principal no telao: mostram, cada uma com o seu aviso", () => {
        expect(decidirExibicao({ origem: "partida", naCabine: true, ligada: true })).toEqual({ mostrar: true, aviso: "partida" })
        expect(decidirExibicao({ origem: "principal", naCabine: true, ligada: true })).toEqual({ mostrar: true, aviso: "principal" })
    })
    it("forcada pelo operador manda sobre partida e principal; o cadeado nao conta (quem chama passa so o force do operador)", () => {
        expect(decidirExibicao({ origem: "partida", naCabine: true, ligada: true, forcadaPeloOperador: true })).toEqual({ mostrar: true, aviso: "forcada" })
        expect(decidirExibicao({ origem: "principal", naCabine: true, ligada: true, forcadaPeloOperador: true }).aviso).toBe("forcada")
    })
    it("reavaliar mantem o motivo que ja vale (forcada nao vira 'principal')", () => {
        expect(decidirExibicao({ origem: "principal", naCabine: true, ligada: true, anterior: "partida" }).aviso).toBe("partida")
        expect(decidirExibicao({ origem: "reavaliar", naCabine: true, ligada: true }).aviso).toBe("ligada")
    })
    it("M7: NDI/invisible (bounds 0,0 = cabine) e saida desligada: nunca aviso nem recusa", () => {
        expect(decidirExibicao({ origem: "gesto", naCabine: true, invisible: true, ligada: true })).toEqual({ mostrar: true, aviso: null })
        expect(decidirExibicao({ origem: "toggle", naCabine: true, invisible: true, ligada: true })).toEqual({ mostrar: true, aviso: null })
        expect(decidirExibicao({ origem: "toggle", naCabine: true, ligada: false })).toEqual({ mostrar: true, aviso: null })
    })
    it("M8: janela que nao fica sempre por cima (janelinha de retorno de proposito): sem aviso", () => {
        expect(decidirExibicao({ origem: "toggle", naCabine: true, ligada: true, sempreNoTopo: false })).toEqual({ mostrar: true, aviso: null })
    })
})

describe("leva J: planoDoReavaliar (B3: so mostra o que ele mesmo escondeu)", () => {
    const base = { ligada: true, invisible: false, estavaDesconectada: false, visivel: true, mesmoLugar: true, temBoundsAntigos: true }
    it("desconectada que volta: posiciona e mostra (mesmo com a principal em cima: a cabine nao esconde)", () => {
        expect(planoDoReavaliar({ ...base, destino: "monitor-inteiro", estavaDesconectada: true, visivel: false, mesmoLugar: false })).toEqual({ posicionar: true, mostrar: true, esconder: false })
    })
    it("janela escondida por outro motivo (o toggle desligou): NAO mostra", () => {
        expect(planoDoReavaliar({ ...base, destino: "monitor-inteiro", visivel: false })).toEqual({ posicionar: false, mostrar: false, esconder: false })
    })
    it("desligada ou invisible: nada", () => {
        expect(planoDoReavaliar({ ...base, ligada: false, destino: "desconectado" })).toEqual({ posicionar: false, mostrar: false, esconder: false })
        expect(planoDoReavaliar({ ...base, invisible: true, destino: "monitor-inteiro", mesmoLugar: false })).toEqual({ posicionar: false, mostrar: false, esconder: false })
    })
    it("monitor sumiu: esconde (cabine 6, aprovado 23/nov)", () => {
        expect(planoDoReavaliar({ ...base, destino: "desconectado" }).esconder).toBe(true)
    })
    it("antigo: so volta (posiciona + mostra) se estava desconectada e tem bounds", () => {
        expect(planoDoReavaliar({ ...base, destino: "antigo", estavaDesconectada: true, visivel: false })).toEqual({ posicionar: true, mostrar: true, esconder: false })
        expect(planoDoReavaliar({ ...base, destino: "antigo" })).toEqual({ posicionar: false, mostrar: false, esconder: false })
    })
})

describe("leva J (revisao M3): janela que nao fica por cima segue f70b32a no gesto", () => {
    it("gesto na cabine com sempreNoTopo false: mostra, sem aviso", () => {
        expect(decidirExibicao({ origem: "gesto", naCabine: true, ligada: true, sempreNoTopo: false })).toEqual({ mostrar: true, aviso: null })
        expect(decidirExibicao({ origem: "gesto", naCabine: true, ligada: true, sempreNoTopo: true })).toEqual({ mostrar: false, aviso: null })
    })
})

describe("leva J (revisao M5): planoDaCabine (o avaliarCabine puro)", () => {
    const base = { origem: "toggle" as const, noAr: true, naCabine: true, forcada: false, invisible: false, sempreNoTopo: true, anterior: null }
    it("entra: motivo + mensagem; repetido: sem mensagem", () => {
        expect(planoDaCabine(base)).toEqual({ aviso: "ligada", mensagem: "na-cabine-ligada" })
        expect(planoDaCabine({ ...base, anterior: "ligada" })).toEqual({ aviso: "ligada", mensagem: null })
        expect(planoDaCabine({ ...base, origem: "partida" })).toEqual({ aviso: "partida", mensagem: "na-cabine-partida" })
        expect(planoDaCabine({ ...base, origem: "principal" })).toEqual({ aviso: "principal", mensagem: "na-cabine-principal" })
    })
    it("forcada vence e troca o motivo anterior", () => {
        expect(planoDaCabine({ ...base, forcada: true, anterior: "ligada" })).toEqual({ aviso: "forcada", mensagem: "na-cabine-forcada" })
    })
    it("sai da cabine no ar: voltou; desligada: fim; sem anterior: nada", () => {
        expect(planoDaCabine({ ...base, naCabine: false, anterior: "principal" })).toEqual({ aviso: null, mensagem: "na-cabine-voltou" })
        expect(planoDaCabine({ ...base, noAr: false, anterior: "ligada" })).toEqual({ aviso: null, mensagem: "na-cabine-fim" })
        expect(planoDaCabine({ ...base, naCabine: false })).toEqual({ aviso: null, mensagem: null })
    })
    it("invisible e nao-por-cima: nunca avisam", () => {
        expect(planoDaCabine({ ...base, invisible: true })).toEqual({ aviso: null, mensagem: null })
        expect(planoDaCabine({ ...base, sempreNoTopo: false })).toEqual({ aviso: null, mensagem: null })
    })
})

describe("leva J (revisao M5): planoDoSoltar (o aoSoltar puro)", () => {
    const fora = { x: 1920, y: 0, width: 1920, height: 1080 }
    const boa = { x: 2000, y: 10, width: 800, height: 600 }
    it("fora da cabine: aceita", () => {
        expect(planoDoSoltar({ naCabine: false, sempreNoTopo: true, destino: null, boa: null })).toEqual({ tipo: "aceita" })
    })
    it("na cabine: volta para o destino salvo; destino na cabine: para a posicao boa; sem nenhum: fica", () => {
        expect(planoDoSoltar({ naCabine: true, sempreNoTopo: true, destino: { bounds: fora, naCabine: false }, boa })).toEqual({ tipo: "volta", bounds: fora })
        expect(planoDoSoltar({ naCabine: true, sempreNoTopo: true, destino: { bounds: { ...fora, x: 0 }, naCabine: true }, boa })).toEqual({ tipo: "volta", bounds: boa })
        expect(planoDoSoltar({ naCabine: true, sempreNoTopo: true, destino: null, boa: null })).toEqual({ tipo: "fica" })
    })
    it("janela que nao fica por cima: aceita a cabine (M3)", () => {
        expect(planoDoSoltar({ naCabine: true, sempreNoTopo: false, destino: { bounds: fora, naCabine: false }, boa })).toEqual({ tipo: "aceita" })
    })
})
