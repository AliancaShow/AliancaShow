// Configuracoes (leva 44): o "Voltar como estava" falando com as lojas do app (a parte pura: aliancaConfigRascunhoLogica.test.ts).
import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const efeitos = vi.hoisted(() => ({
    setLanguage: vi.fn(),
    sendMain: vi.fn(),
    send: vi.fn()
}))
vi.mock("./language", () => ({ setLanguage: efeitos.setLanguage }))
vi.mock("../IPC/main", () => ({ sendMain: efeitos.sendMain }))
vi.mock("./request", () => ({ send: efeitos.send }))

import { audioRouting, companion, disabledServers, labelsDisabled, language, outputs, special, styles, timers, transitionData, variables } from "../stores"
import { aceitarCaminhosNaFoto, alteracoesNaoSalvas, iniciarRascunho, marcarGestoNaPagina, pararRascunho, voltarComoEstava } from "./aliancaConfigRascunho"

const visual = vi.fn()
const relogioDeSalvar = vi.fn()
const clicker = vi.fn()
const voltar = (travada: (id: string) => boolean = () => false) => voltarComoEstava({ visual, travada, relogioDeSalvar, clicker })
const n = () => get(alteracoesNaoSalvas)
const espera = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const pelaPagina = (f: () => void) => {
    marcarGestoNaPagina()
    f()
}

beforeEach(() => {
    pararRascunho()
    vi.clearAllMocks()
    efeitos.setLanguage.mockImplementation((l: string) => language.set(l))
    labelsDisabled.set(false)
    language.set("pt")
    disabledServers.set({})
    companion.set({ enabled: false } as any)
    transitionData.set({
        text: { type: "fade" },
        media: { type: "fade", duration: 800 }
    } as any)
    styles.set({ s1: { name: "S1" } as any })
    variables.set({} as any)
    timers.set({} as any)
    special.set({
        aliancaVisuais: [{ id: "v1", nome: "Culto", saidas: {}, retorno: {} }],
        aliancaVisualAtivo: "v1",
        sirvoChave: 1
    })
    outputs.set({
        a: {
            name: "Telão",
            style: "s1",
            enabled: true,
            alwaysOnTop: true,
            ndiData: { name: "X" },
            rtmpData: { fps: "30", streaming: true }
        },
        r: { name: "Retorno", stageOutput: "m1", enabled: true }
    } as any)
    audioRouting.set({
        channels: [{ id: "main", name: "Main" }],
        connections: [
            { from: "drawer_audio", to: "main" },
            { from: "main", to: "speaker_default" }
        ]
    })
    iniciarRascunho()
})

describe("so conta o que a pagina mudou", () => {
    it("abrir nao escreve nem conta", async () => {
        await espera()
        expect(n()).toBe(0)
        expect(efeitos.send).not.toHaveBeenCalled()
    })
    it("com gesto conta; sem gesto entra na foto e nao volta", async () => {
        pelaPagina(() => labelsDisabled.set(true))
        await espera()
        expect(n()).toBe(1)
        await espera(300)
        disabledServers.set({ remote: true })
        await espera()
        expect(n()).toBe(1)
        expect(voltar()).toEqual({ voltaram: 1, presos: 0 })
        expect(get(labelsDisabled)).toBe(false)
        expect(get(disabledServers)).toEqual({ remote: true })
        expect(n()).toBe(0)
    })
    it("mexer e voltar a mao nao conta", async () => {
        pelaPagina(() => labelsDisabled.set(true))
        await espera()
        pelaPagina(() => labelsDisabled.set(false))
        await espera()
        expect(n()).toBe(0)
    })
    it("fechar e abrir comeca de novo", async () => {
        pelaPagina(() => labelsDisabled.set(true))
        await espera()
        pararRascunho()
        iniciarRascunho()
        await espera()
        expect(n()).toBe(0)
        voltar()
        expect(get(labelsDisabled)).toBe(true)
    })
    it("chave de special fora da lista (a do Sirvo), variables e timers nunca voltam, nem logo depois de um gesto", async () => {
        pelaPagina(() => {
            special.update((s) => ({ ...s, sirvoChave: 2, hideCursor: true }))
            variables.set({ sirvo_bloco: { text: "novo" } } as any)
            timers.set({ sirvo_live: { time: 1 } } as any)
        })
        await espera()
        expect(n()).toBe(1)
        voltar()
        expect(get(special).sirvoChave).toBe(2)
        expect(get(special).hideCursor).toBeUndefined()
        expect(get(variables)).toEqual({ sirvo_bloco: { text: "novo" } })
        expect(get(timers)).toEqual({ sirvo_live: { time: 1 } })
    })
})

describe("cada efeito e refeito", () => {
    it("idioma pelo setLanguage; so `media` da transicao; servidores e Companion", () => {
        pelaPagina(() => {
            language.set("en")
            transitionData.update((t: any) => ({
                ...t,
                media: { type: "none", duration: 0 },
                text: { type: "none" }
            }))
            disabledServers.set({ stage: true })
            companion.set({ enabled: true } as any)
            special.update((s) => ({ ...s, remoteController: true }))
        })
        voltar()
        expect(efeitos.setLanguage).toHaveBeenCalledWith("pt")
        expect((get(transitionData) as any).media).toEqual({
            type: "fade",
            duration: 800
        })
        expect((get(transitionData) as any).text).toEqual({ type: "none" })
        expect(efeitos.sendMain.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(["START", "WEBSOCKET_STOP"]))
        expect(clicker).toHaveBeenCalledWith(false)
    })
})

describe("telas", () => {
    it("NDI mudado NO LUGAR (como a pagina faz) conta e volta, com aviso ao Electron; o streaming vivo fica", () => {
        pelaPagina(() =>
            outputs.update((a: any) => {
                a.a.ndiData.name = "Y"
                a.a.rtmpData.fps = "60"
                a.a.name = "LED"
                return a
            })
        )
        expect(voltar()).toEqual({ voltaram: 3, presos: 0 })
        const o: any = get(outputs).a
        expect([o.ndiData.name, o.rtmpData, o.name]).toEqual(["X", { fps: "30", streaming: true }, "Telão"])
        expect(efeitos.send).toHaveBeenCalledWith("NDI", ["NDI_DATA"], {
            id: "a",
            name: "X"
        })
    })
    it("tela no ar e travada: o bloco Saida fica, o resto volta, e o botao continua", () => {
        pelaPagina(() =>
            outputs.update((a: any) => {
                a.a.ndiData = { name: "Y" }
                a.a.alwaysOnTop = false
                return a
            })
        )
        expect(voltar((id) => id === "a")).toEqual({ voltaram: 1, presos: 1 })
        expect((get(outputs) as any).a.ndiData.name).toBe("Y")
        expect(efeitos.send).toHaveBeenCalledWith("OUTPUT", ["SET_VALUE"], {
            id: "a",
            key: "alwaysOnTop",
            value: true
        })
        expect(n()).toBe(1)
    })
    it("ligar/desligar, estilo e virar retorno valem na hora: nao contam nem voltam", async () => {
        pelaPagina(() =>
            outputs.update((a: any) => {
                a.a.enabled = false
                a.a.style = "s2"
                a.a.stageOutput = "m1"
                delete a.r.stageOutput
                return a
            })
        )
        await espera()
        expect(n()).toBe(0)
        voltar()
        const o: any = get(outputs)
        expect([o.a.enabled, o.a.style, o.a.stageOutput, o.r.stageOutput]).toEqual([false, "s2", "m1", undefined])
    })
    it("tela criada com a pagina aberta nao e apagada", () => {
        pelaPagina(() =>
            outputs.update((a: any) => ({
                ...a,
                nova: { name: "Nova", enabled: true }
            }))
        )
        voltar()
        expect(Object.keys(get(outputs))).toContain("nova")
    })
})

describe("Visual", () => {
    const mudar = () => {
        special.update((s) => ({
            ...s,
            aliancaVisuais: [{ id: "v1", nome: "Outro", saidas: {}, retorno: {} }]
        }))
        aceitarCaminhosNaFoto([
            ["special", "aliancaVisuais"],
            ["special", "aliancaVisualAtivo"],
            ["styles", "s1", "template"]
        ])
    }
    it("mudado na pagina volta pelo aplicador, nunca escrevendo `styles` nem `special` direto", () => {
        pelaPagina(mudar)
        expect(n()).toBe(1)
        voltar()
        expect(visual).toHaveBeenCalledWith([{ id: "v1", nome: "Culto", saidas: {}, retorno: {} }], "v1")
        expect(get(styles)).toEqual({ s1: { name: "S1" } })
    })
    it("mudado de fora (a pilula do topo) entra na foto", async () => {
        mudar()
        await espera()
        expect(n()).toBe(0)
        expect(voltar()).toEqual({ voltaram: 0, presos: 0 })
        expect(visual).not.toHaveBeenCalled()
    })
})

describe("som, ligacao por ligacao", () => {
    it("volta o que a pagina tirou e deixa a ligacao da tela NDI criada no meio", async () => {
        pelaPagina(() =>
            audioRouting.update((a: any) => ({
                ...a,
                connections: a.connections.filter((c: any) => c.from !== "drawer_audio")
            }))
        )
        await espera()
        expect(n()).toBe(1)
        pelaPagina(() => {
            outputs.update((a: any) => ({ ...a, nova: { name: "NDI", ndi: true } }))
            audioRouting.update((a: any) => ({
                ...a,
                channels: [...a.channels, { id: "channel_nova", name: "NDI" }],
                connections: [...a.connections, { from: "drawer_audio", to: "channel_nova" }, { from: "channel_nova", to: "network_sub_nova" }]
            }))
        })
        voltar()
        const s = get(audioRouting)!
        expect(s.channels.map((c) => c.id)).toEqual(["main", "channel_nova"])
        expect(s.connections.map((c) => `${c.from}>${c.to}`).sort()).toEqual(["channel_nova>network_sub_nova", "drawer_audio>channel_nova", "drawer_audio>main", "main>speaker_default"])
    })
})
