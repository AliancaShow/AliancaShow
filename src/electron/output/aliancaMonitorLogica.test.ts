import { describe, expect, it } from "vitest"
import { acharMonitor, carimboDoMonitorInteiro, destinoDaSaida, monitorDaJanela, type Monitor } from "./aliancaMonitorLogica"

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
    it("pelo canto superior esquerdo", () => {
        expect(monitorDaJanela({ x: 3840, y: 0, width: 896, height: 320 }, ORDEM_A)).toEqual({ id: "2307139946", nome: "NOVA HD CARD", dx: 0, dy: 0, escala: 1 })
        // uma janela larga que comeca no LED e vaza: e do LED (o canto), nao do centro
        expect(monitorDaJanela({ x: 1920, y: 0, width: 1920, height: 1080 }, ORDEM_B)).toMatchObject({ id: "2307139946", dx: 0 })
        expect(monitorDaJanela({ x: 1984, y: 10, width: 896, height: 320 }, ORDEM_B)).toMatchObject({ id: "2307139946", dx: 64, dy: 10 })
    })

    it("fora de qualquer monitor: null (nao carimba)", () => {
        expect(monitorDaJanela({ x: 5000, y: 0, width: 100, height: 100 }, ORDEM_A)).toBeNull()
        expect(monitorDaJanela({ x: -10, y: 0, width: 100, height: 100 }, ORDEM_A)).toBeNull()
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

    it("dois aparelhos iguais na config e so um ligado: nao junta as duas saidas no mesmo monitor", () => {
        const palco = { screen: "111", aliancaMonitor: { id: "111", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(retorno23nov, DEZ_8, [retorno23nov, palco])).toEqual({ tipo: "desconectado", monitor: "T27C310" })
        expect(destinoDaSaida(palco, DEZ_8, [retorno23nov, palco])).toEqual({ tipo: "desconectado", monitor: "T27C310" })
    })

    it("outra saida ja com o numero novo do mesmo monitor: nao e outro aparelho", () => {
        const espelho = { screen: "513407706", aliancaMonitor: { id: "513407706", nome: "T27C310", dx: 0, dy: 0 } }
        expect(destinoDaSaida(retorno23nov, DEZ_8, [retorno23nov, espelho])).toMatchObject({ tipo: "monitor-inteiro", peloNome: true })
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
