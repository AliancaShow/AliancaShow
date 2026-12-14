import { describe, expect, it } from "vitest"
import { chaveDaFonte, ehFontePropria, estadoDaFonte, filtrarProprias, origemDaChave, ordemDaPagina, TabelaDeFontes } from "./aliancaFontesLogica"

const P1 = "1000.5-aaa"
const P2 = "2000.5-bbb"
const PRINCIPAL = 1
const LED = 2
const NDI_FS = 3

describe("chaves e origens", () => {
    it("item pelo nome, fundo pelo endereco, janela pelo titulo", () => {
        expect(chaveDaFonte({ tipo: "ndi", nome: "PC (OBS)" })).toBe("nome:PC (OBS)")
        expect(chaveDaFonte({ endereco: "10.147.20.56:5965" })).toBe("end:10.147.20.56:5965")
        expect(chaveDaFonte({ tipo: "janela", janela: "Bloco de notas" })).toBe("janela:Bloco de notas")
        expect(chaveDaFonte({})).toBeNull()
        expect(chaveDaFonte(null)).toBeNull()
        expect(origemDaChave("nome:PC (OBS)")).toEqual({ name: "PC (OBS)" })
        expect(origemDaChave("end:10.1.1.1:5961")).toEqual({ name: "", urlAddress: "10.1.1.1:5961" })
        expect(origemDaChave("janela:x")).toBeNull()
    })
    it("ordem da pagina pelo timeOrigin", () => {
        expect(ordemDaPagina(P2)).toBeGreaterThan(ordemDaPagina(P1))
        expect(ordemDaPagina("lixo")).toBe(0)
    })
})

describe("B1: a principal assina e solta o mesmo endereco, as saidas nao perdem nada", () => {
    it("soltar na principal nao tira o Painel LED", () => {
        const t = new TabelaDeFontes()
        const ch = "end:10.147.20.56:5965"
        t.assinar(LED, P1, "led-fundo", ch, 0, 0)
        t.assinar(PRINCIPAL, P1, "miniatura", ch, 2, 0)
        t.soltar(PRINCIPAL, P1, "miniatura", 10)
        expect(t.janelasDaChave(ch)).toEqual([LED])
        expect(t.deveParar(ch, 10_000)).toBe(false)
        expect(t.destinos(ch, 20).map((d) => d.wc)).toEqual([LED])
    })
    it("soltar com o token de OUTRA janela nao faz nada", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "x", "nome:A", 0, 0)
        expect(t.soltar(PRINCIPAL, P1, "x", 1)).toBe(false)
        expect(t.janelasDaChave("nome:A")).toEqual([LED])
    })
})

describe("duas saidas, mesma fonte", () => {
    it("uma chave, entrega as 2", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        t.assinar(NDI_FS, P1, "b", "nome:A", 0, 0)
        expect(t.chavesAtivas()).toEqual(["nome:A"])
        expect(
            t
                .destinos("nome:A", 0)
                .map((d) => d.wc)
                .sort()
        ).toEqual([LED, NDI_FS])
    })
    it("token desconhecido nao mexe em nada", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        expect(t.soltar(LED, P1, "nao-existe", 1)).toBe(false)
        expect(t.temTokens("nome:A")).toBe(true)
    })
})

describe("carencia de 2 s", () => {
    it("o laco para so 2 s depois do ultimo token", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        t.soltar(LED, P1, "a", 1000)
        expect(t.deveParar("nome:A", 2999)).toBe(false)
        expect(t.deveParar("nome:A", 3000)).toBe(true)
    })
    it("reassinar dentro da carencia segura o laco e nao reinicia o 'procurando'", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        t.soltar(LED, P1, "a", 1000)
        t.assinar(LED, P1, "b", "nome:A", 0, 1500)
        expect(t.deveParar("nome:A", 10_000)).toBe(false)
        expect(t.assinadaEm("nome:A")).toBe(0)
    })
    it("reassinar depois da carencia reinicia o relogio", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        t.soltar(LED, P1, "a", 1000)
        t.assinar(LED, P1, "b", "nome:A", 0, 5000)
        expect(t.assinadaEm("nome:A")).toBe(5000)
    })
    it("chave nunca assinada: parada", () => {
        expect(new TabelaDeFontes().deveParar("nome:X", 0)).toBe(true)
    })
})

describe("N tokens numa janela", () => {
    it("1 copia por quadro e o teto e o maior da janela", () => {
        const t = new TabelaDeFontes()
        t.assinar(PRINCIPAL, P1, "a", "nome:A", 2, 0)
        t.assinar(PRINCIPAL, P1, "b", "nome:A", 10, 0)
        t.assinar(PRINCIPAL, P1, "c", "nome:A", 2, 0)
        expect(t.tetoDaJanela(PRINCIPAL, "nome:A")).toBe(10)
        expect(t.destinos("nome:A", 0)).toHaveLength(1)
    })
    it("teto 0 (sem teto) vence qualquer numero", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 10, 0)
        t.assinar(LED, P1, "b", "nome:A", 0, 0)
        expect(t.tetoDaJanela(LED, "nome:A")).toBe(0)
    })
    it("o teto espaca os envios", () => {
        const t = new TabelaDeFontes()
        t.assinar(PRINCIPAL, P1, "a", "nome:A", 10, 0)
        const [d] = t.destinos("nome:A", 0)
        t.confirmar(PRINCIPAL, P1, "nome:A", d.seq, 5)
        expect(t.destinos("nome:A", 33)).toHaveLength(0)
        expect(t.destinos("nome:A", 100)).toHaveLength(1)
    })
})

describe("seq e credito", () => {
    it("sem confirmacao nao manda o proximo", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        expect(t.destinos("nome:A", 0)).toHaveLength(1)
        expect(t.destinos("nome:A", 33)).toHaveLength(0)
    })
    it("confirmacao do seq em voo libera; seq velho atrasado nao libera nada", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        const [d1] = t.destinos("nome:A", 0)
        // o prazo vence: libera e conta
        const [d2] = t.destinos("nome:A", 1000)
        expect(d2.seq).not.toBe(d1.seq)
        expect(t.prazosVencidos(LED, "nome:A")).toBe(1)
        // a confirmacao atrasada do 1o chega agora: nao libera
        expect(t.confirmar(LED, P1, "nome:A", d1.seq, 1010)).toBe(false)
        expect(t.destinos("nome:A", 1020)).toHaveLength(0)
        expect(t.confirmar(LED, P1, "nome:A", d2.seq, 1030)).toBe(true)
        expect(t.destinos("nome:A", 1040)).toHaveLength(1)
    })
    it("credito 2 deixa 2 em voo", () => {
        const t = new TabelaDeFontes({ credito: 2 })
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        expect(t.destinos("nome:A", 0)).toHaveLength(1)
        expect(t.destinos("nome:A", 33)).toHaveLength(1)
        expect(t.destinos("nome:A", 66)).toHaveLength(0)
    })
    it("devagar: abaixo de 5 qps por 5 s com a fonte a 30 qps", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        for (let ms = 0; ms <= 6000; ms += 33) {
            t.quadroDaFonte("nome:A", ms)
            const ds = t.destinos("nome:A", ms)
            // a janela so confirma 1 a cada 500 ms (2 qps)
            ds.forEach((d) => ms % 500 < 33 && t.confirmar(LED, P1, "nome:A", d.seq, ms))
        }
        expect(t.devagar(LED, "nome:A", 6000)).toBe(true)
    })
    it("nao e devagar: confirma tudo", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        for (let ms = 0; ms <= 6000; ms += 33) {
            t.quadroDaFonte("nome:A", ms)
            t.destinos("nome:A", ms).forEach((d) => t.confirmar(LED, P1, "nome:A", d.seq, ms + 5))
        }
        expect(t.devagar(LED, "nome:A", 6000)).toBe(false)
    })
    it("miniatura a 2 qps nunca e devagar", () => {
        const t = new TabelaDeFontes()
        t.assinar(PRINCIPAL, P1, "a", "nome:A", 2, 0)
        for (let ms = 0; ms <= 6000; ms += 33) {
            t.quadroDaFonte("nome:A", ms)
            t.destinos("nome:A", ms).forEach((d) => t.confirmar(PRINCIPAL, P1, "nome:A", d.seq, ms + 5))
        }
        expect(t.devagar(PRINCIPAL, "nome:A", 6000)).toBe(false)
    })
    it("antes de 5 s assinada nao julga", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        for (let ms = 0; ms <= 4900; ms += 33) t.quadroDaFonte("nome:A", ms)
        expect(t.devagar(LED, "nome:A", 4900)).toBe(false)
    })
})

describe("pagina velha e navegacao", () => {
    it("pagina mais nova leva os tokens da velha; a velha e recusada depois", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        expect(t.assinar(LED, P2, "b", "nome:B", 0, 10)).toBe("ok")
        expect(t.chavesAtivas()).toEqual(["nome:B"])
        expect(t.assinar(LED, P1, "c", "nome:A", 0, 20)).toBe("pagina_velha")
        expect(t.chavesAtivas()).toEqual(["nome:B"])
    })
    it("confirmar e soltar de pagina velha nao fazem nada", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P2, "a", "nome:A", 0, 0)
        const [d] = t.destinos("nome:A", 0)
        expect(t.confirmar(LED, P1, "nome:A", d.seq, 1)).toBe(false)
        expect(t.soltar(LED, P1, "a", 1)).toBe(false)
        expect(t.temTokens("nome:A")).toBe(true)
    })
    it("soltarJanela (destroyed, gone, navegacao do quadro principal) solta tudo da janela e so dela", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "nome:A", 0, 0)
        t.assinar(NDI_FS, P1, "b", "nome:A", 0, 0)
        t.soltarJanela(LED, 5)
        expect(t.janelasDaChave("nome:A")).toEqual([NDI_FS])
        // depois de soltar, a pagina velha da janela nao e mais "atual", e a pagina nova entra
        expect(t.assinar(LED, P1, "c", "nome:A", 0, 10)).toBe("ok")
    })
})

describe("filtro das fontes proprias (B3)", () => {
    const emissores = ["AliancaShow NDI - NDI-FullScreen", "AliancaShow NDI - Painel LED"]
    it("este PC com o nome de um emissor nosso: propria (sem diferenca de maiusculas)", () => {
        expect(ehFontePropria("MIDIASALIANCA02 (AliancaShow NDI - NDI-FullScreen)", "midiasalianca02", emissores)).toBe(true)
        expect(ehFontePropria("midiasalianca02 (aliancashow ndi - painel led)", "MIDIASALIANCA02", emissores)).toBe(true)
    })
    it("outro PC com AliancaShow: fonte legitima", () => {
        expect(ehFontePropria("MIDIASALIANCA01 (AliancaShow NDI - NDI-FullScreen)", "MIDIASALIANCA02", emissores)).toBe(false)
    })
    it("este PC com outra fonte (OBS local): legitima", () => {
        expect(ehFontePropria("MIDIASALIANCA02 (OBS)", "MIDIASALIANCA02", emissores)).toBe(false)
        expect(ehFontePropria("sem parenteses", "MIDIASALIANCA02", emissores)).toBe(false)
    })
    it("filtra a lista", () => {
        const l = [{ name: "MIDIASALIANCA02 (AliancaShow NDI - Painel LED)" }, { name: "MIDIASALIANCA01 (OBS)" }]
        expect(filtrarProprias(l, "MIDIASALIANCA02", emissores)).toEqual([{ name: "MIDIASALIANCA01 (OBS)" }])
    })
})

describe("estadoDaFonte: limiares", () => {
    const base = { assinadaEm: 0, listada: true, ultimoQuadro: null as number | null }
    it("procurando ate 4,9 s; depois nao_encontrada ou sem_imagem", () => {
        expect(estadoDaFonte({ ...base, agora: 4999, listada: false })).toBe("procurando")
        expect(estadoDaFonte({ ...base, agora: 5000, listada: false })).toBe("nao_encontrada")
        expect(estadoDaFonte({ ...base, agora: 5000, listada: true })).toBe("sem_imagem")
    })
    it("quadro nos ultimos 5 s: ok (ou devagar); 5 s sem quadro: sem_imagem", () => {
        expect(estadoDaFonte({ ...base, agora: 10_000, ultimoQuadro: 5001 })).toBe("ok")
        expect(estadoDaFonte({ ...base, agora: 10_000, ultimoQuadro: 5001, devagar: true })).toBe("devagar")
        expect(estadoDaFonte({ ...base, agora: 10_000, ultimoQuadro: 5000 })).toBe("sem_imagem")
        // recebendo mesmo fora da lista do finder: ok
        expect(estadoDaFonte({ ...base, agora: 10_000, ultimoQuadro: 9000, listada: false })).toBe("ok")
    })
    it("erro manda sobre tudo", () => {
        expect(estadoDaFonte({ ...base, agora: 10, ultimoQuadro: 9, erro: "propria" })).toBe("propria")
        expect(estadoDaFonte({ ...base, agora: 10, erro: "sem_ndi" })).toBe("sem_ndi")
    })
    it("janela: o pior estado local", () => {
        expect(estadoDaFonte({ ...base, agora: 0, janela: true, local: [] })).toBe("procurando")
        expect(estadoDaFonte({ ...base, agora: 0, janela: true, local: ["ok", "fechada"] })).toBe("fechada")
        expect(estadoDaFonte({ ...base, agora: 0, janela: true, local: ["minimizada", "ok"] })).toBe("minimizada")
        expect(estadoDaFonte({ ...base, agora: 0, janela: true, local: ["ok", "ok"] })).toBe("ok")
    })
})

describe("estado local da janela", () => {
    it("so o token conhecido da pagina atual muda", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P2, "a", "janela:X", 30, 0)
        expect(t.estadoLocal(LED, P2, "a", "fechada")).toBe(true)
        expect(t.estadoLocal(LED, P1, "a", "ok")).toBe(false)
        expect(t.estadoLocal(LED, P2, "zz", "ok")).toBe(false)
        expect(t.locais("janela:X")).toEqual(["fechada"])
        expect(t.janelasComLocal("janela:X", "fechada")).toEqual([LED])
    })
})

describe("revisao I1", () => {
    it("B5: ASSINAR atrasado da pagina velha depois da navegacao e recusado", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, "1000-velha", "a", "nome:A", 0, 1500)
        t.soltarJanela(LED, 5000, true)
        expect(t.assinar(LED, "1000-velha", "b", "nome:A", 0, 5100)).toBe("pagina_velha")
        // a pagina nova: timeOrigin pouco antes do evento (margem)
        expect(t.assinar(LED, "4800-nova", "c", "nome:A", 0, 5200)).toBe("ok")
    })
    it("B1: o motivo vem do token da propria chave", () => {
        const t = new TabelaDeFontes()
        t.assinar(LED, P1, "a", "janela:A", 0, 0)
        t.assinar(LED, P1, "b", "janela:B", 0, 0)
        t.estadoLocal(LED, P1, "a", "negada", "motivo de A")
        t.estadoLocal(LED, P1, "b", "negada", "motivo de B")
        expect(t.motivoDe("janela:A", "negada")).toBe("motivo de A")
    })
    it("B3: estado local so das janelas pedidas", () => {
        const t = new TabelaDeFontes()
        t.assinar(PRINCIPAL, P1, "ed", "janela:A", 10, 0)
        t.assinar(LED, P1, "led", "janela:A", 0, 0)
        t.estadoLocal(PRINCIPAL, P1, "ed", "minimizada")
        t.estadoLocal(LED, P1, "led", "ok")
        expect(t.locais("janela:A", [LED])).toEqual(["ok"])
        expect(t.locais("janela:A")).toEqual(["minimizada", "ok"])
    })
})
