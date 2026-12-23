import { describe, expect, it } from "vitest"
import type { AudioRoutingConfig } from "../../types/AudioRouting"
import { desfazerDiferenca, destinosDoSom, lerCasa, mudarCasa, ORIGENS, semDiferenca, somarDiferenca, telaDasCaixas, temPersonalizado, vaziaADiferenca } from "./aliancaConfigSomLogica"

const SAIDAS: any = {
    led: { name: "Painel LED", enabled: true },
    ret: { name: "Retorno", enabled: true, stageOutput: "m" },
    fs: { name: "NDI-FullScreen", enabled: true, ndi: true, invisible: true },
    al: { name: "NDI-Alpha", enabled: false, ndi: true, invisible: true }
}
// o que initAudioRouting cria
const padrao = (): AudioRoutingConfig => ({
    channels: [
        { id: "main", name: "Main" },
        { id: "channel_metronome", name: "M" },
        { id: "channel_fs", name: "NDI-FullScreen" },
        { id: "channel_al", name: "NDI-Alpha" }
    ],
    connections: [
        ...["drawer_audio", "playlists_default", "mic_default", "output_win_sub_led"].map((from) => ({ from, to: "main" })),
        { from: "metronome", to: "channel_metronome" },
        { from: "main", to: "speaker_default" },
        { from: "channel_metronome", to: "speaker_default" },
        ...["fs", "al"].flatMap((s) => [
            { from: "drawer_audio", to: `channel_${s}` },
            { from: "playlists_default", to: `channel_${s}` },
            { from: `output_win_sub_${s}`, to: `channel_${s}` },
            { from: `channel_${s}`, to: `network_sub_${s}` }
        ])
    ]
})
const D = destinosDoSom(SAIDAS)
const grade = (c: AudioRoutingConfig) => ORIGENS.map((o) => D.map((d) => Number(lerCasa(o.id, d, c, SAIDAS).ligada)).join("")).join(" ")

describe("ler", () => {
    it("colunas: caixas e as telas de rede por nome; a desligada fica marcada", () => {
        expect(D.map((d) => [d.nome, d.ligada])).toEqual([
            ["Caixas de som", true],
            ["NDI-Alpha", false],
            ["NDI-FullScreen", true]
        ])
        expect(telaDasCaixas(padrao(), SAIDAS)).toBe("led")
    })
    it("o padrao do programa e a grade do desenho, sem nada personalizado", () => {
        expect(grade(padrao())).toBe("111 111 111 100 100 000")
        expect(temPersonalizado(padrao(), SAIDAS)).toBe(false)
    })
})
describe("mudar", () => {
    it("toda casa liga e desliga sem mexer nas outras, e ida e volta deixa a grade igual", () => {
        for (const o of ORIGENS)
            for (const d of D) {
                const c = padrao()
                const antes = lerCasa(o.id, d, c, SAIDAS).ligada
                const m = mudarCasa(o.id, d, !antes, c, SAIDAS)!
                expect(lerCasa(o.id, d, m, SAIDAS), `${o.id} ${d.nome}`).toEqual({
                    ligada: !antes,
                    personalizada: false
                })
                const g = (x: AudioRoutingConfig) => ORIGENS.flatMap((oo) => D.filter((dd) => oo !== o || dd !== d).map((dd) => lerCasa(oo.id, dd, x, SAIDAS).ligada))
                expect(g(m), `${o.id} ${d.nome}`).toEqual(g(c))
                expect(c).toEqual(padrao())
                expect(grade(mudarCasa(o.id, d, antes, m, SAIDAS)!)).toBe(grade(c))
            }
    })
    it("som do computador liga a chave geral e a apaga so na ultima casa", () => {
        const um = mudarCasa("desktop_default", D[0], true, padrao(), SAIDAS)!
        const dois = mudarCasa("desktop_default", D[2], true, um, SAIDAS)!
        expect([um.desktopAudioEnabled, dois.desktopAudioEnabled]).toEqual([true, true])
        const menos = mudarCasa("desktop_default", D[0], false, dois, SAIDAS)!
        expect(menos.desktopAudioEnabled).toBe(true)
        expect(mudarCasa("desktop_default", D[2], false, menos, SAIDAS)!.desktopAudioEnabled).toBe(false)
    })
    it("tela de rede sem canal ganha o seu", () => {
        const c = padrao()
        c.channels = c.channels.filter((x) => x.id !== "channel_fs")
        c.connections = c.connections.filter((x) => x.from !== "channel_fs" && x.to !== "channel_fs")
        const m = mudarCasa("mic_default", D[2], true, c, SAIDAS)!
        expect(m.channels.find((x) => x.id === "channel_fs")).toMatchObject({
            outputLink: "fs",
            name: "NDI-FullScreen"
        })
        expect(lerCasa("mic_default", D[2], m, SAIDAS).ligada).toBe(true)
    })
})
describe("personalizado: mostra e nao mexe", () => {
    const com = (...c: { from: string; to: string }[]) => ({
        ...padrao(),
        connections: [...padrao().connections, ...c]
    })
    it("canal para dois destinos, playlist avulsa, dois caminhos, caixa separada", () => {
        for (const c of [com({ from: "main", to: "network_sub_fs" }), com({ from: "drawer_audio", to: "channel_metronome" }), com({ from: "main", to: "speaker_sub_x" })]) {
            expect(lerCasa("drawer_audio", D[0], c, SAIDAS)).toEqual({
                ligada: true,
                personalizada: true
            })
            expect(mudarCasa("drawer_audio", D[0], false, c, SAIDAS)).toBeNull()
            expect(temPersonalizado(c, SAIDAS)).toBe(true)
        }
        expect(lerCasa("playlists_default", D[0], com({ from: "playlist_sub_1", to: "main" }), SAIDAS).personalizada).toBe(true)
        expect(temPersonalizado(com({ from: "main", to: "icecast" }), SAIDAS)).toBe(true)
    })
    it("ligar por um canal que ja leva a outro lugar e recusado", () => {
        const c = com({ from: "main", to: "network_sub_fs" })
        expect(mudarCasa("desktop_default", D[0], true, c, SAIDAS)).toBeNull()
    })
    it("ligacao de tela apagada nao vira personalizado", () => expect(temPersonalizado(com({ from: "output_win_sub_velha", to: "main" }), SAIDAS)).toBe(false))
})
describe("diferenca", () => {
    it("ligar e desligar se anulam; desfazer devolve a ligacao tirada", () => {
        const a = padrao()
        const b = mudarCasa("drawer_audio", D[0], false, a, SAIDAS)!
        const c = mudarCasa("desktop_default", D[0], true, b, SAIDAS)!
        const d = somarDiferenca(somarDiferenca(semDiferenca(), a, b), b, c)
        expect(grade(desfazerDiferenca(c, d))).toBe(grade(a))
        expect(desfazerDiferenca(c, d).desktopAudioEnabled).toBe(false)
        const volta = mudarCasa("drawer_audio", D[0], true, mudarCasa("desktop_default", D[0], false, c, SAIDAS)!, SAIDAS)!
        expect(vaziaADiferenca(somarDiferenca(d, c, volta))).toBe(true)
    })
})
