// salvar logo ampliado (leva 32): a parte pura nova (assinaturas, musicas, renomear, agenda das pesadas)
import { describe, expect, it } from "vitest"
import { assinaturaDosAjustes, CHAVES_DE_CACHE } from "./aliancaMidiaSalva"
import {
    AgendaDeGravacao,
    assinaturaDaListaDeMusicas,
    assinaturaDaMusica,
    assinaturaDeEstrutura,
    devolverRenomeados,
    ESPERA_MS,
    musicasParaGravar,
    NOVA_TENTATIVA_MS,
    QUIETO_AO_VIVO_MS,
    QUIETO_PESADO_MS,
    semConectado,
    SETTINGS_FORA_DOS_GATILHOS,
    TETO_PESADO_MS
} from "./aliancaSalvarLogoLogica"

const livre = { salvandoTudo: false, popupBloqueia: false, leveEmVoo: false }
const musica = (letra: string, modified: number, used = modified) => ({ name: "Hino", slides: { a: { items: [{ lines: [{ text: [{ value: letra }] }] }] } }, timestamps: { created: 1, modified, used } })

describe("assinaturaDaMusica", () => {
    it("so `timestamps` mudando: igual; letra mudando: diferente", () => {
        expect(assinaturaDaMusica(musica("a", 1))).toBe(assinaturaDaMusica(musica("a", 999, 1234)))
        expect(assinaturaDaMusica(musica("a", 1))).not.toBe(assinaturaDaMusica(musica("b", 1)))
        expect(assinaturaDaMusica(null)).toBeNull()
    })
})

describe("musicasParaGravar", () => {
    const base = () => ({ s1: { modified: 1, assinatura: assinaturaDaMusica(musica("a", 1)) } })
    it("`modified` sobe com o conteudo igual (ir ao ar): so atualiza a base, nao manda", () => {
        const r = musicasParaGravar({ s1: musica("a", 50) }, base())
        expect(r.mandar).toEqual([])
        expect(r.soAtualizarBase).toEqual([["s1", 50]])
    })
    it("conteudo mudou: manda, com a assinatura", () => {
        const r = musicasParaGravar({ s1: musica("b", 50) }, base())
        expect(r.mandar).toEqual(["s1"])
        expect(r.assinaturas.s1).toBe(assinaturaDaMusica(musica("b", 50)))
    })
    it("`modified` igual a base: nem olha; musica sem base: fica de fora", () => {
        expect(musicasParaGravar({ s1: musica("b", 1) }, base()).mandar).toEqual([])
        expect(musicasParaGravar({ s9: musica("b", 5) }, base()).mandar).toEqual([])
    })
    it("Ctrl+Z de musica apagada pela leve: vai a forca, mesmo igual a base", () => {
        const r = musicasParaGravar({ s1: musica("a", 1) }, base(), new Set(["s1"]))
        expect(r.mandar).toEqual(["s1"])
    })
})

describe("assinaturaDaListaDeMusicas", () => {
    it("`used`/`modified` mudando: igual; nome mudando: diferente", () => {
        const a = { s1: { name: "Hino", category: "c", timestamps: { modified: 1, used: 1 } } }
        const b = { s1: { name: "Hino", category: "c", timestamps: { modified: 9, used: 9 } } }
        const c = { s1: { name: "Outro", category: "c", timestamps: { modified: 1, used: 1 } } }
        expect(assinaturaDaListaDeMusicas(a)).toBe(assinaturaDaListaDeMusicas(b))
        expect(assinaturaDaListaDeMusicas(a)).not.toBe(assinaturaDaListaDeMusicas(c))
    })
})

describe("assinaturaDeEstrutura", () => {
    const vars = { v1: { name: "Contagem", type: "number", number: 1 }, sirvo_fim: { name: "fim", type: "text", text: "10:00" } }
    const tims = { t1: { name: "T", type: "counter", start: 0, end: 10 }, sl: { name: "Sirvo", type: "sirvo_live" } }
    it("start/end, sirvo_*, text, number e timer sirvo_live mudando: igual", () => {
        const a = assinaturaDeEstrutura(vars, tims)
        const b = assinaturaDeEstrutura(
            { v1: { ...vars.v1, number: 7 }, sirvo_fim: { name: "fim2", type: "text", text: "11:00" } },
            { t1: { ...tims.t1, start: 5, end: 99 }, sl: { name: "Sirvo", type: "sirvo_live", x: 1 } }
        )
        expect(a).toBe(b)
        expect(assinaturaDeEstrutura(vars, {})).toBe(assinaturaDeEstrutura(vars, { sl: tims.sl }))
    })
    it("variavel nova, renomear ou timer novo: muda", () => {
        const a = assinaturaDeEstrutura(vars, tims)
        expect(assinaturaDeEstrutura({ ...vars, v2: { name: "Nova", type: "text" } }, tims)).not.toBe(a)
        expect(assinaturaDeEstrutura({ ...vars, v1: { ...vars.v1, name: "Outra" } }, tims)).not.toBe(a)
        expect(assinaturaDeEstrutura(vars, { ...tims, t2: { name: "T2", type: "clock" } })).not.toBe(a)
    })
})

describe("semConectado", () => {
    it("tira so o `connected`", () => {
        expect(semConectado({ enabled: true, connected: true, ip: "1" })).toEqual({ enabled: true, ip: "1" })
        expect(semConectado(undefined)).toBeUndefined()
    })
})

describe("devolverRenomeados", () => {
    it("A->B falhou + B->C na loja = A->C (uma entrada por id)", () => {
        expect(devolverRenomeados([{ id: "s1", name: "C", oldName: "B" }], [{ id: "s1", name: "B", oldName: "A" }])).toEqual([{ id: "s1", name: "C", oldName: "A" }])
    })
    it("sem entrada do mesmo id: entra a que falhou; as outras ficam", () => {
        expect(devolverRenomeados([{ id: "x", name: "Y", oldName: "X" }], [{ id: "s1", name: "B", oldName: "A" }])).toEqual([
            { id: "x", name: "Y", oldName: "X" },
            { id: "s1", name: "B", oldName: "A" }
        ])
        expect(devolverRenomeados(null, [])).toEqual([])
    })
})

describe("agenda das pesadas", () => {
    it("10 s sem slide: grava logo depois dos 3 s da mudanca", () => {
        const a = new AgendaDeGravacao()
        a.aoVivo(0)
        a.mudouPesada(20000)
        expect(a.decidirPesadas(20000, livre)).toBe(ESPERA_MS)
        expect(a.decidirPesadas(23000, livre)).toBe("gravar")
    })
    it("slide recente: espera ate 10 s depois dele", () => {
        const a = new AgendaDeGravacao()
        a.mudouPesada(0)
        a.aoVivo(2000)
        expect(a.decidirPesadas(3000, livre)).toBe(QUIETO_PESADO_MS - 1000)
        expect(a.decidirPesadas(12000, livre)).toBe("gravar")
    })
    it("slide a cada 5 s: nada antes de 2 min; depois grava numa folga de 1,5 s (nunca no instante do slide)", () => {
        const a = new AgendaDeGravacao()
        a.mudouPesada(0)
        let gravou = -1
        for (let t = 0; t <= 200000; t += 100) {
            if (t % 5000 === 0) a.aoVivo(t)
            if (a.decidirPesadas(t, livre) === "gravar") {
                gravou = t
                break
            }
        }
        expect(gravou).toBeGreaterThanOrEqual(TETO_PESADO_MS)
        expect(gravou % 5000).toBeGreaterThanOrEqual(QUIETO_AO_VIVO_MS)
        expect(gravou).toBeLessThan(TETO_PESADO_MS + 5000)
    })
    it("bloqueios seguram; leves e pesadas tem pendencias separadas; falha tenta de novo em 30 s", () => {
        const a = new AgendaDeGravacao()
        a.mudouPesada(0)
        expect(a.decidir(0, livre)).toBeNull()
        expect(a.decidirPesadas(5000, { ...livre, leveEmVoo: true })).toBe(500)
        a.falhouPesada(10000)
        expect(a.decidirPesadas(10000 + NOVA_TENTATIVA_MS - 1, livre)).toBe(1)
        expect(a.decidirPesadas(10000 + NOVA_TENTATIVA_MS, livre)).toBe("gravar")
        a.gravouPesada()
        expect(a.pesadaPendente()).toBe(false)
    })
})

describe("gatilhos e midia", () => {
    it("eqPresets, effectsLibrary, audioEffects, timecode e obsData agora disparam (sairam da lista de fora)", () => {
        for (const k of ["eqPresets", "effectsLibrary", "audioEffects", "timecode", "obsData"]) expect(SETTINGS_FORA_DOS_GATILHOS as readonly string[]).not.toContain(k)
        expect(SETTINGS_FORA_DOS_GATILHOS as readonly string[]).toContain("metronome")
    })
    it("assinaturaDosAjustes com `tracks` fora: faixa nova nao muda; volume muda; o padrao continua ignorando so o cache", () => {
        const fora = [...CHAVES_DE_CACHE, "tracks"]
        const a = { "C:/v.mp4": { volume: 1 } }
        expect(assinaturaDosAjustes({ "C:/v.mp4": { volume: 1, tracks: [{ l: "pt" }] } }, fora)).toBe(assinaturaDosAjustes(a, fora))
        expect(assinaturaDosAjustes({ "C:/v.mp4": { volume: 2 } }, fora)).not.toBe(assinaturaDosAjustes(a, fora))
        expect(assinaturaDosAjustes({ "C:/v.mp4": { volume: 1, tracks: [] } })).not.toBe(assinaturaDosAjustes(a))
    })
})
