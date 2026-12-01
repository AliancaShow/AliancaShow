// leva B (configuracoes perdidas): a agenda e o texto do "salvar logo". Parte pura.
import { describe, expect, it } from "vitest"
import { AgendaDeGravacao, atualizarFalhas, chavesParaGravar, EsperaDoSaveCompleto, ESPERA_MS, NOVA_TENTATIVA_MS, SYNCED_FORA_DOS_GATILHOS, textoDaFalhaDeGravacao, TETO_ESPERA_SAVE_MS, TETO_MS, VigiaDoSaveTravado } from "./aliancaSalvarLogoLogica"

const livre = { salvandoTudo: false, popupBloqueia: false, leveEmVoo: false }

describe("AgendaDeGravacao", () => {
    it("nada pendente: null", () => {
        expect(new AgendaDeGravacao().decidir(1000, livre)).toBeNull()
    })
    it("grava 3 s depois da ultima mudanca; mudancas seguidas empurram, mas nunca passam de 30 s", () => {
        const a = new AgendaDeGravacao()
        a.mudou(0)
        expect(a.decidir(1000, livre)).toBe(2000)
        expect(a.decidir(ESPERA_MS, livre)).toBe("gravar")
        const b = new AgendaDeGravacao()
        for (let t = 0; t < TETO_MS; t += 2000) b.mudou(t)
        expect(b.decidir(TETO_MS - 1, livre)).toBeGreaterThan(0)
        expect(b.decidir(TETO_MS, livre)).toBe("gravar")
    })
    it("slide no ar ha menos de 1,5 s adia; passado o teto grava assim mesmo", () => {
        const a = new AgendaDeGravacao()
        a.mudou(0)
        a.aoVivo(2500)
        expect(a.decidir(3000, livre)).toBe(1000)
        a.aoVivo(TETO_MS - 100)
        expect(a.decidir(TETO_MS, livre)).toBe("gravar")
    })
    it("save completo em voo, popup initialize/cloud_method ou leve em voo devolvem 500 ms", () => {
        const a = new AgendaDeGravacao()
        a.mudou(0)
        expect(a.decidir(5000, { ...livre, salvandoTudo: true })).toBe(500)
        expect(a.decidir(5000, { ...livre, popupBloqueia: true })).toBe(500)
        expect(a.decidir(5000, { ...livre, leveEmVoo: true })).toBe(500)
    })
    it("gravou(): nada pendente; falhou(): continua pendente e tenta de novo em 30 s", () => {
        const a = new AgendaDeGravacao()
        a.mudou(0)
        a.gravou()
        expect(a.pendente()).toBe(false)
        a.mudou(10)
        a.falhou(5000)
        expect(a.pendente()).toBe(true)
        expect(a.decidir(5000 + NOVA_TENTATIVA_MS - 1, livre)).toBe(1)
        expect(a.decidir(5000 + NOVA_TENTATIVA_MS, livre)).toBe("gravar")
    })
})

describe("chavesParaGravar", () => {
    it("so as diferentes; null nunca grava; base vazia grava a chave", () => {
        expect(chavesParaGravar({ A: "1", B: "2", C: null }, { A: "1", B: "x", C: "y" })).toEqual(["B"])
        expect(chavesParaGravar({ A: "1" }, {})).toEqual(["A"])
    })
})

describe("EsperaDoSaveCompleto e VigiaDoSaveTravado", () => {
    it("o save completo segura a leve so ate 15 s", () => {
        const e = new EsperaDoSaveCompleto()
        expect(e.bloqueia(true, 0)).toBe(true)
        expect(e.bloqueia(true, TETO_ESPERA_SAVE_MS - 1)).toBe(true)
        expect(e.bloqueia(true, TETO_ESPERA_SAVE_MS)).toBe(false)
        expect(e.bloqueia(false, TETO_ESPERA_SAVE_MS + 1)).toBe(false)
        expect(e.bloqueia(true, 100000)).toBe(true) // novo save: conta de novo
    })
    it("save travado mais de 60 s: avisa uma vez por trava", () => {
        const v = new VigiaDoSaveTravado()
        expect(v.passo(true, 0)).toBe("nada")
        expect(v.passo(true, 60000)).toBe("nada")
        expect(v.passo(true, 60001)).toBe("travou")
        expect(v.passo(true, 90000)).toBe("nada")
        expect(v.passo(false, 91000)).toBe("nada")
        expect(v.passo(true, 100000)).toBe("nada")
        expect(v.passo(true, 160001)).toBe("travou")
    })
})

describe("falhas", () => {
    it("chave mandada sem falha sai; outra chave com falha fica; falha nova troca o texto", () => {
        let f = atualizarFalhas({}, ["TEMPLATES", "SETTINGS"], [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }])
        expect(Object.keys(f)).toEqual(["TEMPLATES"])
        f = atualizarFalhas(f, ["SETTINGS"], [])
        expect(Object.keys(f)).toEqual(["TEMPLATES"])
        f = atualizarFalhas(f, ["PROJECTS"], [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EPERM" }])
        expect(f.TEMPLATES.erro).toBe("EPERM")
        f = atualizarFalhas(f, ["TEMPLATES"], [])
        expect(f).toEqual({})
    })
    it("texto: nome amigavel e arquivo; duas falhas numa frase; geral", () => {
        expect(textoDaFalhaDeGravacao([])).toBe("")
        const um = textoDaFalhaDeGravacao([{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }])
        expect(um).toBe("Não consegui gravar os modelos (templates.json). O arquivo pode estar preso pelo OneDrive ou pelo antivírus. As mudanças estão só na memória: não feche o programa e tente Salvar (Ctrl+S) de novo.")
        const dois = textoDaFalhaDeGravacao([
            { chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" },
            { chave: "PROJECTS", arquivo: "projects.json", erro: "EBUSY" }
        ])
        expect(dois).toContain("os modelos (templates.json) e os roteiros (projects.json).")
        expect(textoDaFalhaDeGravacao([{ chave: "geral", arquivo: "", erro: "x" }])).toMatch(/^Não consegui gravar os dados \(erro inesperado\)\./)
    })
})

describe("A1: variaveis e timers nao disparam", () => {
    it("a lista de fora tem as duas", () => {
        expect([...SYNCED_FORA_DOS_GATILHOS].sort()).toEqual(["timers", "variables"])
    })
})
