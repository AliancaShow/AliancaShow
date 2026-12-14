import { describe, expect, it } from "vitest"
import { acaoDoEstado, chaveDoAviso, nomeAmigavel, textoDeVolta, textoDoEstado } from "./aliancaFontesAoVivoLogica"

const nomes: Record<string, string> = { led: "Painel LED", fs: "NDI-FullScreen" }
const nomeDaSaida = (id: string) => nomes[id] || id
const OBS = "nome:MIDIASALIANCA01 (OBS)"

describe("nomeAmigavel", () => {
    it("'PC (fonte)' vira 'fonte em PC'; sem parenteses fica cru", () => {
        expect(nomeAmigavel("MIDIASALIANCA01 (OBS)")).toBe("OBS em MIDIASALIANCA01")
        expect(nomeAmigavel("MIDIASALIANCA01 (CAM (1 CAM))")).toBe("CAM (1 CAM) em MIDIASALIANCA01")
        expect(nomeAmigavel("camera solta")).toBe("camera solta")
    })
})

describe("textos", () => {
    it("NDI pelo nome", () => {
        expect(textoDoEstado(OBS, "nao_encontrada", { onde: [], devagar: [] })).toBe("Câmera OBS em MIDIASALIANCA01 não aparece na rede. Confira se o OBS está aberto e o NDI ligado.")
        expect(textoDoEstado(OBS, "sem_imagem", { onde: ["Painel LED", "NDI-FullScreen"], devagar: [] })).toBe("Câmera OBS em MIDIASALIANCA01 está sem imagem há 5 s (Painel LED, NDI-FullScreen).")
        expect(textoDoEstado(OBS, "devagar", { onde: ["Painel LED"], devagar: ["Painel LED"] })).toBe("O Painel LED está recebendo a câmera OBS em MIDIASALIANCA01 devagar.")
        expect(textoDoEstado(OBS, "propria", { onde: [], devagar: [] })).toBe("Esta é uma saída do próprio AliançaShow. Escolha outra câmera.")
        expect(textoDoEstado(OBS, "sem_ndi", { onde: [], devagar: [] })).toBe("O NDI não está instalado neste computador.")
        expect(textoDeVolta(OBS)).toBe("Câmera OBS em MIDIASALIANCA01 voltou.")
    })
    it("fundo pelo endereco", () => {
        expect(textoDoEstado("end:10.147.20.56:5965", "nao_encontrada", { onde: [], devagar: [] })).toBe("Câmera da rede 10.147.20.56:5965 não aparece. Se o computador do OBS mudou de endereço, arraste a câmera de novo.")
    })
    it("janela", () => {
        const j = "janela:Bloco de Notas"
        expect(textoDoEstado(j, "fechada", { onde: [], devagar: [] })).toBe("A janela «Bloco de Notas» foi fechada. Abra o programa de novo.")
        expect(textoDoEstado(j, "minimizada", { onde: [], devagar: [] })).toBe("A janela «Bloco de Notas» está minimizada.")
        expect(textoDoEstado(j, "nao_encontrada", { onde: [], devagar: [] })).toBe("Não achei a janela «Bloco de Notas». Escolha de novo no item.")
        expect(textoDoEstado(j, "ambigua", { onde: [], devagar: [] })).toBe("Há duas janelas «Bloco de Notas» abertas. Feche uma ou escolha de novo.")
    })
})

describe("acaoDoEstado", () => {
    it("chave estavel do aviso", () => {
        expect(chaveDoAviso(OBS)).toBe("fonte:" + OBS)
        expect(acaoDoEstado(undefined, { chave: OBS, estado: "sem_imagem", onde: ["led"] }, nomeDaSaida).chave).toBe("fonte:" + OBS)
    })
    it("estado ruim numa saida: avisar com o nome da saida", () => {
        const a = acaoDoEstado("ok", { chave: OBS, estado: "sem_imagem", onde: ["led", "fs"] }, nomeDaSaida)
        expect(a).toEqual({ tipo: "avisar", chave: "fonte:" + OBS, texto: "Câmera OBS em MIDIASALIANCA01 está sem imagem há 5 s (Painel LED, NDI-FullScreen)." })
    })
    it("so a principal mostrando: sem aviso", () => {
        expect(acaoDoEstado(undefined, { chave: OBS, estado: "nao_encontrada", onde: [] }, nomeDaSaida).tipo).toBe("resolver")
    })
    it("voltou depois de ruim; ok sem ruim antes so resolve", () => {
        expect(acaoDoEstado("sem_imagem", { chave: OBS, estado: "ok", onde: ["led"] }, nomeDaSaida)).toEqual({ tipo: "voltou", chave: "fonte:" + OBS, texto: "Câmera OBS em MIDIASALIANCA01 voltou." })
        expect(acaoDoEstado("procurando", { chave: OBS, estado: "ok", onde: ["led"] }, nomeDaSaida).tipo).toBe("resolver")
        expect(acaoDoEstado("sem_imagem", { chave: OBS, estado: "solta", onde: [] }, nomeDaSaida).tipo).toBe("resolver")
    })
})
