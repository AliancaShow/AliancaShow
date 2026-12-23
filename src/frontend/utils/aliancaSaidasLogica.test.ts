// Configuracoes > Telas e saidas (C4): mapa das telas e lista "Todas as saidas". Parte pura.
import { describe, expect, it } from "vitest"
import { estadoDaSaida, monitorDesconectado, numeroDaTela, ocupaATela, ordenarTelas, podeMover, resumoDaSaida, resumoDeRede, rotuloDaTela, tamanhoProprio, recusaDaCabine, TEXTO_CABINE_DESCONHECIDA, telaTrava } from "./aliancaSaidasLogica"
import { monitorDaCabine, monitorDaJanela } from "../../electron/output/aliancaMonitorLogica"

const T = (id: number, x: number, internal = false) => ({ id, internal, bounds: { x, y: 0, width: 1920, height: 1080 } })
const telas = [T(30, 3840), T(10, 0, true), T(20, 1920)]

describe("telas", () => {
    it("a interna primeiro, depois da esquerda para a direita", () => {
        expect(ordenarTelas(telas).map((t) => t.id)).toEqual([10, 20, 30])
    })
    it("a saida e dona da tela pelo id; sem id salvo, pelos limites iguais", () => {
        expect(ocupaATela({ screen: "20" }, telas[2])).toBe(true)
        expect(ocupaATela({ screen: "99" }, telas[2])).toBe(false)
        expect(ocupaATela({ screen: null, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }, telas[2])).toBe(true)
        expect(ocupaATela({ screen: null }, telas[2])).toBe(false)
    })
    it("numero da tela na ordem do mapa (0 = nenhuma)", () => {
        expect(numeroDaTela(telas, { screen: "30" })).toBe(3)
        expect(numeroDaTela(telas, { screen: "99" })).toBe(0)
    })
})

describe("rotulo da tela no mapa", () => {
    const saidas = { a: { name: "Telão", screen: "20" }, b: { name: "Retorno", screen: "30" }, c: { name: "Fora", screen: "30", enabled: false }, d: { name: "NDI", invisible: true, screen: "20" } }
    it("a tela da saida escolhida vem marcada", () => {
        expect(rotuloDaTela(telas[2], saidas, "a")).toEqual({ nome: "Telão", ocupadaPelaEscolhida: true })
    })
    it("tela de outra saida mostra o nome dela, sem marca", () => {
        expect(rotuloDaTela(telas[0], saidas, "a")).toEqual({ nome: "Retorno", ocupadaPelaEscolhida: false })
    })
    it("saida desligada ou so de rede nao ocupa tela; sem dona e Cabine (interna) ou Livre", () => {
        expect(rotuloDaTela(telas[1], saidas, "a").nome).toBe("Cabine")
        expect(rotuloDaTela(T(40, 5760), saidas, "a").nome).toBe("Livre")
    })
})

describe("resumo da saida", () => {
    it("monitor + redes", () => {
        expect(resumoDaSaida({ screen: "20", ndi: true }, telas)).toBe("Monitor 2 + NDI")
    })
    it("so rede: so NDI com resolucao e quadros", () => {
        expect(resumoDaSaida({ invisible: true, ndi: true, bounds: { height: 1080 }, ndiData: { framerate: "30" } }, telas)).toBe("só NDI · 1080p30")
    })
    it("retorno: monitor + palco", () => {
        expect(resumoDaSaida({ screen: "30", stageOutput: "x" }, telas, "Palavra")).toBe("Monitor 3 · palco “Palavra”")
    })
    it("sem nada = desligada", () => {
        expect(resumoDaSaida({ invisible: true }, telas)).toBe("desligada")
    })
})

describe("resumo das secoes raras", () => {
    it("blackmagic sem placa", () => expect(resumoDeRede("blackmagic", {}, 0)).toBe("nenhuma placa encontrada"))
    it("blackmagic com placas", () => expect(resumoDeRede("blackmagic", {}, 2)).toBe("2 placas encontradas"))
    it("rtmp desligado e com destinos", () => {
        expect(resumoDeRede("rtmp", {})).toBe("desligado")
        expect(resumoDeRede("rtmp", { rtmp: true, rtmpData: { destinations: [{ url: "a" }, { url: "" }, { url: "b" }] } })).toBe("2 destinos")
    })
    it("webrtc", () => {
        expect(resumoDeRede("webrtc", {})).toBe("desligado")
        expect(resumoDeRede("webrtc", { webrtc: true })).toBe("sem endereço")
    })
})

// leva J: a cabine vem do processo principal (monitorDaCabine, maior area da janela). Os casos de 7e7dd1b continuam, com uma janela 2x2 no centro.
const telaDaCabine = (ts: any[], centro: { x: number; y: number } | null) => (centro ? (monitorDaCabine({ x: centro.x - 1, y: centro.y - 1, width: 2, height: 2 }, ts)?.id ?? null) : null)

describe("podeMover e a tela da cabine (revisao do PR #41, achado 1)", () => {
    const T2 = (id: number, x: number, internal = false) => ({ id, internal, bounds: { x, y: 0, width: 1920, height: 1080 } })
    const ts = [T2(10, 0, true), T2(20, 1920), T2(30, 3840)]
    const saidas: any = { tel: { name: "Telão", screen: "20" }, ret: { name: "Retorno", screen: "30" }, ndi: { name: "NDI", invisible: true, ndi: true }, trav: { name: "Travada", screen: "20", boundsLocked: true }, off: { name: "Desligada", enabled: false, screen: "30" } }
    it("leva J: a cabine e a do processo principal (monitorDaCabine): o centro da janela; sem janela, nenhuma (o gesto e recusado)", () => {
        expect(telaDaCabine(ts, { x: 2500, y: 400 })).toBe("20")
        expect(telaDaCabine(ts, null)).toBeNull()
    })
    it("1, 2 e 3 monitores, com x negativo e escala diferente: a cabine e a tela que tem o centro da janela", () => {
        const M = (id: number, x: number, y: number, w: number, h: number) => ({ id, internal: false, bounds: { x, y, width: w, height: h } })
        expect(telaDaCabine([M(1, 0, 0, 1920, 1080)], { x: 960, y: 516 })).toBe("1")
        const dois = [M(1, -1920, 0, 1920, 1080), M(2, 0, 0, 1920, 1080)]
        expect(telaDaCabine(dois, { x: -960, y: 500 })).toBe("1")
        expect(telaDaCabine(dois, { x: 960, y: 500 })).toBe("2")
        // 3 monitores como na cabine real: retrato a esquerda (x -1080), principal no meio, retrato a direita; a tela [0] NAO e a da cabine
        const tres = [M(7, -1080, -581, 1080, 1920), M(8, 0, 0, 1920, 1080), M(9, 1920, -581, 1080, 1920)]
        expect(telaDaCabine(tres, { x: 960, y: 516 })).toBe("8")
        expect(telaDaCabine(tres, { x: -540, y: 300 })).toBe("7")
        expect(telaDaCabine(tres, { x: 2400, y: 300 })).toBe("9")
        // escala 150%: bounds em pixels logicos (DIP), o centro da janela tambem
        expect(telaDaCabine([M(1, 0, 0, 1280, 720), M(2, 1280, 0, 1920, 1080)], { x: 640, y: 360 })).toBe("1")
    })
    it("centro fora de todas as telas: vale a mais perto (nunca nenhuma, em silencio)", () => {
        const tres = [
            { id: 7, internal: false, bounds: { x: -1080, y: 0, width: 1080, height: 1920 } },
            { id: 8, internal: false, bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
        ]
        expect(telaDaCabine(tres, { x: 960, y: 516 })).toBe("7")
        expect(telaDaCabine(tres, { x: 1500, y: 516 })).toBe("8")
    })
    it("recusa a tela da cabine, dizendo por que", () => {
        const r: any = podeMover("tel", saidas, ts[0], ts, "10")
        expect(r.ok).toBe(false)
        expect(r.motivo).toMatch(/cabine/)
    })
    it("recusa a tela ja ocupada por outra saida ligada; saida desligada nao ocupa", () => {
        expect((podeMover("tel", saidas, ts[2], ts, "10") as any).motivo).toMatch(/Retorno/)
        expect(podeMover("tel", { ...saidas, ret: saidas.off }, ts[2], ts, "10")).toEqual({ ok: true })
    })
    it("recusa saida so de rede e saida com posicao travada", () => {
        expect((podeMover("ndi", saidas, ts[2], ts, "10") as any).motivo).toMatch(/só de rede/)
        expect((podeMover("trav", saidas, ts[2], ts, "10") as any).motivo).toMatch(/travada/)
    })
    it("recusa mover para onde ja esta; aceita tela livre", () => {
        expect(podeMover("tel", saidas, ts[1], ts, "10").ok).toBe(false)
        expect(podeMover("tel", { tel: saidas.tel }, ts[2], ts, "10")).toEqual({ ok: true })
    })
})

describe("estado da saida (vermelho so com conteudo no ar)", () => {
    it("desligada = sem ponto; habilitada vazia = verde mesmo com a janela ligada; so conteudo + janela = vermelho", () => {
        expect(estadoDaSaida({ enabled: false }, true)).toBe("")
        expect(estadoDaSaida({ enabled: true, out: {} }, true)).toBe("ligada")
        expect(estadoDaSaida({ enabled: true, out: { slide: null, background: null, overlays: [] } }, true)).toBe("ligada")
        expect(estadoDaSaida({ enabled: true, out: { slide: { id: "x" } } }, false)).toBe("ligada")
        expect(estadoDaSaida({ enabled: true, out: { slide: { id: "x" } } }, true)).toBe("ar")
        expect(estadoDaSaida({ enabled: true, out: { overlays: ["o"] } }, true)).toBe("ar")
    })
})

// cabine 6 ("aprovo monitor-desconectado", 23/nov): o monitor carimbado e o monitor que sumiu
describe("monitor carimbado (aprovo monitor-desconectado)", () => {
    const L = { id: 2307139946, label: "NOVA HD CARD", bounds: { x: 3840, y: 0, width: 1024, height: 768 } }
    const R = { id: 662987242, label: "T27C310", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } }
    const C = { id: 3717067799, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
    const led = { name: "Painel LED", screen: null, bounds: { x: 3840, y: 0, width: 896, height: 320 }, aliancaMonitor: { id: "2307139946", nome: "NOVA HD CARD", dx: 0, dy: 0 } }
    it("o LED 896x320 ocupa o monitor dele (antes: '2 Livre')", () => {
        expect(ocupaATela(led, L)).toBe(true)
        expect(ocupaATela(led, R)).toBe(false)
        expect(rotuloDaTela(L, { led }, "led")).toEqual({ nome: "Painel LED", ocupadaPelaEscolhida: true })
    })
    it("resumo diz o monitor e o tamanho proprio", () => {
        expect(resumoDaSaida(led, [C, R, L])).toBe("Monitor 3 (896×320)")
    })
    it("monitor desconectado: pelo carimbo diz o nome; screen velho diz 'salvo'; lista vazia nao acusa", () => {
        expect(monitorDesconectado(led, [C, R])).toBe("NOVA HD CARD")
        expect(resumoDaSaida(led, [C, R])).toBe("monitor NOVA HD CARD desconectado")
        expect(monitorDesconectado({ screen: "3010161637" }, [C, R, L])).toBe("salvo")
        expect(resumoDaSaida({ screen: "3010161637" }, [C, R, L])).toBe("monitor salvo desconectado")
        expect(monitorDesconectado(led, [])).toBeNull()
        expect(monitorDesconectado({ screen: null, bounds: { x: 0, y: 0, width: 1, height: 1 } }, [C])).toBeNull()
    })
    it("o LED ocupa o monitor: o Retorno nao pode ir para la", () => {
        const saidas = { led, ret: { name: "Retorno", screen: "662987242" } }
        expect(podeMover("ret", saidas, L, [C, R, L], String(C.id))).toEqual({ ok: false, motivo: "O Monitor 3 já é de “Painel LED”. Mova aquela saída primeiro." })
    })
    it("tamanho proprio: so sem screen e menor que a tela", () => {
        expect(tamanhoProprio(led, L)).toBe(true)
        expect(tamanhoProprio({ ...led, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }, R)).toBe(false)
        expect(tamanhoProprio({ screen: "1", bounds: { x: 0, y: 0, width: 896, height: 320 } }, L)).toBe(false)
        expect(tamanhoProprio({ ...led, bounds: { x: 0, y: 0, width: 1920, height: 320 } }, L)).toBe(false)
    })
})

// leva G (G9): depois de reiniciar o Windows os numeros mudam (8/dez) e os nomes ficam: o mapa acha pelo nome, como o processo principal
describe("monitor com numero novo depois de reiniciar (G9)", () => {
    const C = { id: 45356701, label: "E2241", bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
    const L = { id: 2080013517, label: "NOVA HD CARD", bounds: { x: 1920, y: 0, width: 1024, height: 768 } }
    const R = { id: 513407706, label: "T27C310", bounds: { x: 2944, y: 0, width: 1920, height: 1080 } }
    const DEZ_8 = [C, L, R]
    const ret = { name: "Retorno", screen: "662987242", aliancaMonitor: { id: "662987242", nome: "T27C310", dx: 0, dy: 0 } }
    const led = { name: "Painel LED", screen: null, bounds: { x: 3840, y: 0, width: 896, height: 320 }, aliancaMonitor: { id: "2307139946", nome: "NOVA HD CARD", dx: 0, dy: 0 } }
    const saidas = { ret, led }
    it("nao diz desconectado: acha o monitor pelo nome", () => {
        expect(monitorDesconectado(ret, DEZ_8, saidas)).toBeNull()
        expect(monitorDesconectado(led, DEZ_8, saidas)).toBeNull()
    })
    it("o mapa mostra a tela certa ocupada", () => {
        expect(numeroDaTela(DEZ_8, ret, saidas)).toBe(3)
        expect(numeroDaTela(DEZ_8, led, saidas)).toBe(2)
        expect(rotuloDaTela(R, saidas, "ret", DEZ_8)).toEqual({ nome: "Retorno", ocupadaPelaEscolhida: true })
        expect(rotuloDaTela(L, saidas, "ret", DEZ_8)).toEqual({ nome: "Painel LED", ocupadaPelaEscolhida: false })
        expect(resumoDaSaida(ret, DEZ_8, "", saidas)).toBe("Monitor 3")
        expect(resumoDaSaida(led, DEZ_8, "", saidas)).toBe("Monitor 2 (896×320)")
    })
    it("podeMover ve a tela ocupada pelo nome", () => {
        expect(podeMover("ret", saidas, L, DEZ_8, String(C.id))).toEqual({ ok: false, motivo: "O Monitor 2 já é de “Painel LED”. Mova aquela saída primeiro." })
        expect(podeMover("ret", saidas, R, DEZ_8, String(C.id))).toEqual({ ok: false, motivo: "“Retorno” já está no Monitor 3." })
    })
    it("a cabine nunca e achada pelo nome; carimbo de outro monitor existente com o mesmo nome trava", () => {
        const cab = { name: "Cabine", screen: "3717067799", aliancaMonitor: { id: "3717067799", nome: "E2241", dx: 0, dy: 0 } }
        expect(monitorDesconectado(cab, DEZ_8, { cab }, String(C.id))).toBe("E2241")
        expect(numeroDaTela(DEZ_8, cab, { cab }, String(C.id))).toBe(0)
        const outra = { name: "Outra", screen: "45356701", aliancaMonitor: { id: "45356701", nome: "T27C310", dx: 0, dy: 0 } }
        expect(monitorDesconectado(ret, DEZ_8, { ret, outra })).toBe("T27C310")
    })
})

describe("leva J: recusaDaCabine (o gesto que escolhe/move a saida)", () => {
    const ts = [T(10, 0, true), T(20, 1920), T(30, 3840)]
    const tel = { name: "Telão", screen: "20" }
    it("monitor escolhido = cabine: recusa com o numero e o motivo", () => {
        expect(recusaDaCabine(tel, { monitorId: 10 }, ts, "10")).toMatch(/Monitor 1 é a tela da cabine.*Telão/)
        expect(recusaDaCabine(tel, { monitorId: 20 }, ts, "10")).toBeNull()
    })
    it("valores manuais (bounds soltos): pelo centro", () => {
        expect(recusaDaCabine(tel, { bounds: { x: 0, y: 0, width: 1920, height: 1080 } }, ts, "10")).toMatch(/cabine/)
        expect(recusaDaCabine(tel, { bounds: { x: 1900, y: 0, width: 1920, height: 1080 } }, ts, "10")).toBeNull()
    })
    it("nao sei a cabine (sem resposta / sem janela principal): RECUSA, nunca libera", () => {
        expect(recusaDaCabine(tel, { monitorId: 20 }, ts, null)).toBe(TEXTO_CABINE_DESCONHECIDA)
        expect(recusaDaCabine(tel, { monitorId: 20 }, ts, undefined)).toBe(TEXTO_CABINE_DESCONHECIDA)
    })
    it("saida so de rede (NDI, bounds 0,0 = cabine): nunca recusa (trocar a resolucao do NDI grava)", () => {
        const ndi = { name: "NDI", invisible: true, bounds: { x: 0, y: 0, width: 1280, height: 720 } }
        expect(recusaDaCabine(ndi, { bounds: { x: 0, y: 0, width: 1920, height: 1080 } }, ts, "10")).toBeNull()
        expect(recusaDaCabine(ndi, { monitorId: 10 }, ts, null)).toBeNull()
    })
    it("um monitor so (notebook, Win+P Duplicar): texto proprio", () => {
        expect(recusaDaCabine(tel, { monitorId: 10 }, [T(10, 0, true)], "10")).toMatch(/Só há um monitor.*Win\+P/)
    })
    it("revisao M3: janela que nao fica por cima: so o mapa recusa (f70b32a)", () => {
        const retorno = { name: "Retorno", alwaysOnTop: false }
        expect(recusaDaCabine(retorno, { monitorId: 10 }, ts, "10")).toBeNull()
        expect(recusaDaCabine(retorno, { bounds: { x: 0, y: 0, width: 640, height: 360 } }, ts, "10")).toBeNull()
        expect(recusaDaCabine(retorno, { monitorId: 10 }, ts, "10", { mapa: true })).toMatch(/cabine/)
        expect(podeMover("r", { r: retorno } as any, ts[0], ts, "10").ok).toBe(false)
    })
    it("revisao M2: x = 1900 e aceito pela recusa e carimbado no projetor (mesma regra)", () => {
        const b = { x: 1900, y: 0, width: 1920, height: 1080 }
        expect(recusaDaCabine(tel, { bounds: b }, ts, "10")).toBeNull()
        expect(monitorDaJanela(b, ts as any)!.id).toBe("20")
    })
    it("podeMover usa a mesma recusa", () => {
        expect((podeMover("tel", { tel } as any, ts[0], ts, "10") as any).motivo).toBe(recusaDaCabine(tel, { monitorId: 10 }, ts, "10"))
    })
    it("o mapa chama de Cabine a tela da cabine (nao so a interna)", () => {
        expect(rotuloDaTela(T(20, 1920), {}, "", ts, "20").nome).toBe("Cabine")
        expect(rotuloDaTela(T(10, 0, true), {}, "", ts, "20").nome).toBe("Livre")
    })
})

describe("leva 44: a trava da saida", () => {
    const t = (s: any, janelas = true) => telaTrava(s, janelas)
    const slide = { slide: { id: "x" } }
    it("tela de slides trava so com conteudo e janelas ligadas", () => {
        expect(t({ out: slide })).toBe(true)
        expect(t({ out: {} })).toBe(false)
        expect(t({ out: slide }, false)).toBe(false)
        expect(t({ out: slide, enabled: false })).toBe(false)
    })
    it("retorno ligado trava mesmo sem `out`", () => {
        expect(t({ stageOutput: "p", out: {} })).toBe(true)
        expect(t({ stageOutput: "p" }, false)).toBe(false)
    })
    it("NDI sem janela trava com as janelas desligadas; transmissao trava sempre", () => {
        expect(t({ invisible: true, out: slide }, false)).toBe(true)
        expect(t({ rtmpData: { streaming: true }, out: {} }, false)).toBe(true)
    })
})
