import { describe, expect, it } from "vitest"
import { caminhosDaSelecao, escaparHtml, NOMES_NA_CONFIRMACAO, nomeDoArquivo, textoDaConfirmacao } from "./aliancaDestrutivoLogica"

describe("caminhosDaSelecao", () => {
    it("so a selecao: path ou id, sem repetir, sem vazios, na ordem", () => {
        expect(caminhosDaSelecao([{ path: "C:/a.mp4" }, { id: "C:/b.jpg" }, null, { path: "" }, { path: "C:/a.mp4" }, "C:/c.png"])).toEqual(["C:/a.mp4", "C:/b.jpg", "C:/c.png"])
        expect(caminhosDaSelecao(null)).toEqual([])
    })
})

describe("textoDaConfirmacao", () => {
    it("diz quantos e lista os nomes (sem a pasta)", () => {
        const t = textoDaConfirmacao("apagar", ["C:\\Midia\\culto.mp4", "D:/fotos/logo.png"])
        expect(t).toContain("estes 2 arquivos")
        expect(t).toContain("Lixeira do Windows")
        expect(t).toContain("• culto.mp4")
        expect(t).toContain("• logo.png")
        expect(t).not.toContain("C:\\Midia")
    })
    it("tirar diz que o arquivo fica e que Ctrl+Z desfaz; 1 arquivo fala no singular", () => {
        const t = textoDaConfirmacao("tirar", ["C:/a.mp4"])
        expect(t).toContain("Tirar este arquivo da biblioteca?")
        expect(t).toContain("Ctrl+Z desfaz")
    })
    it("lista no maximo 12 nomes e conta o resto", () => {
        const muitos = Array.from({ length: NOMES_NA_CONFIRMACAO + 3 }, (_, i) => `C:/m${i}.jpg`)
        const t = textoDaConfirmacao("tirar", muitos)
        expect(t).toContain(`estes ${muitos.length} arquivos`)
        expect(t).toContain("e mais 3")
        expect(t).not.toContain(`m${NOMES_NA_CONFIRMACAO}.jpg`)
    })
    it("nome de arquivo com HTML e escapado (a janela desenha HTML)", () => {
        const t = textoDaConfirmacao("apagar", ["C:/<img src=x onerror=alert(1)>.jpg"])
        expect(t).not.toContain("<img")
        expect(t).toContain("&lt;img")
        expect(escaparHtml(`a&"'`)).toBe("a&amp;&quot;&#39;")
        expect(nomeDoArquivo("C:\\x\\y.mp4")).toBe("y.mp4")
    })
})
