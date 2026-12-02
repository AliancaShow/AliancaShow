import { describe, expect, it } from "vitest"
import { caixaDaLixeira, separarParaLixeira } from "./aliancaLixeiraLogica"

const existe = (lista: string[]) => (abs: string) => lista.map((c) => c.replace(/\\/g, "/").toLowerCase()).includes(abs.replace(/\\/g, "/").toLowerCase())
const mesmo = (c: string) => c

describe("leva 33: Apagar do computador com UMA caixa (processo principal)", () => {
    it("separarParaLixeira: o mesmo arquivo com barra/maiusculas diferentes vira um so e devolve o PRIMEIRO texto", () => {
        const r = separarParaLixeira(["C:\\a\\X.mp4", "c:/a/x.mp4"], existe(["C:/a/X.mp4"]), mesmo)
        expect(r.validos).toEqual(["C:\\a\\X.mp4"])
        expect(r.recusados).toEqual([])
    })
    it("separarParaLixeira: .txt e inexistente sao recusados com o texto de sempre", () => {
        const r = separarParaLixeira(["C:/a/nota.txt", "C:/a/sumiu.mp4", "C:/a/ok.jpg"], existe(["C:/a/nota.txt", "C:/a/ok.jpg"]), mesmo)
        expect(r.validos).toEqual(["C:/a/ok.jpg"])
        expect(r.recusados.map((x) => x.caminho)).toEqual(["C:/a/nota.txt", "C:/a/sumiu.mp4"])
        for (const x of r.recusados) expect(x.mensagem).toBe("Recusado: não é um vídeo ou imagem que exista: " + x.caminho)
    })
    it("caixaDaLixeira: um arquivo da o texto de hoje (nome e pasta)", () => {
        const c = caixaDaLixeira(["C:\\Midia\\culto.mp4"], [], { noRoteiroOuShows: 0 })
        expect(c.message).toBe('Mandar "culto.mp4" para a Lixeira?')
        expect(c.detail).toBe("C:\\Midia")
        expect(c.buttons).toEqual(["Apagar (vai para a Lixeira)", "Cancelar"])
        expect(c.defaultId).toBe(1)
        expect(c.cancelId).toBe(1)
        expect(caixaDaLixeira(["C:/Midia/culto.mp4"], [], { noRoteiroOuShows: 1 }).detail).toContain("OFFLINE")
    })
    it("caixaDaLixeira: com 12 aparecem 8 nomes e '… e mais 4'; nomes iguais ganham a pasta", () => {
        const lista = ["C:/Videos 2024/intro.mp4", "C:\\Videos 2025\\intro.mp4", ...Array.from({ length: 10 }, (_, i) => `C:/m/v${i}.mp4`)]
        const c = caixaDaLixeira(lista, [], { noRoteiroOuShows: 0 })
        expect(c.message).toBe("Mandar 12 arquivos para a Lixeira?")
        const linhas = c.detail.split("\n\n")[0].split("\n")
        expect(linhas.length).toBe(9)
        expect(linhas[8]).toBe("… e mais 4")
        expect(linhas[0]).toBe("intro.mp4 (Videos 2024)")
        expect(linhas[1]).toBe("intro.mp4 (Videos 2025)")
        expect(c.buttons).toEqual(["Mandar os 12 para a Lixeira", "Cancelar"])
        expect(c.defaultId).toBe(1)
        expect(c.cancelId).toBe(1)
        expect(c.detail).toContain("Vão para a Lixeira do Windows (dá para restaurar de lá).")
    })
    it("caixaDaLixeira: linha de uso so com usos > 0; linha de recusados so com recusados", () => {
        const dois = ["C:/a/1.mp4", "C:/a/2.mp4"]
        expect(caixaDaLixeira(dois, [], { noRoteiroOuShows: 0 }).detail).not.toContain("OFFLINE")
        expect(caixaDaLixeira(dois, [], { noRoteiroOuShows: 3 }).detail).toContain("3 estão no roteiro ou em shows e vão ficar OFFLINE lá.")
        expect(caixaDaLixeira(dois, [], { noRoteiroOuShows: 0 }).detail).not.toContain("não podem ser apagados")
        const rec = [
            { caminho: "x", mensagem: "m" },
            { caminho: "y", mensagem: "m" }
        ]
        expect(caixaDaLixeira(dois, rec, { noRoteiroOuShows: 0 }).detail).toContain("2 não podem ser apagados (não existem ou não são vídeo/imagem) e ficam onde estão.")
    })
    it("caixaDaLixeira: diz quantos ficaram de fora por estarem no ar (um e varios)", () => {
        expect(caixaDaLixeira(["C:/a/1.mp4", "C:/a/2.mp4"], [], { noRoteiroOuShows: 0, noAr: 2 }).detail).toContain("2 estão no ar e ficaram de fora (não vão para a Lixeira).")
        expect(caixaDaLixeira(["C:/a/1.mp4"], [], { noRoteiroOuShows: 0, noAr: 1 }).detail).toContain("1 está no ar e ficou de fora")
        expect(caixaDaLixeira(["C:/a/1.mp4", "C:/a/2.mp4"], [], { noRoteiroOuShows: 0 }).detail).not.toContain("no ar")
    })
})
