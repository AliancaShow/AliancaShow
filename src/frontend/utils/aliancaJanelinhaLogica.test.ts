import { describe, expect, it } from "vitest"
import { posicionarJanelinha } from "./aliancaJanelinhaLogica"

describe("posicao da janelinha presa ao campo", () => {
    const janela = { w: 1920, h: 1080 }
    const janelinha = { w: 200, h: 320 }

    it("abre abaixo do campo, alinhada a direita", () => {
        const campo = { left: 1700, top: 200, right: 1880, bottom: 244 }
        expect(posicionarJanelinha(campo, janelinha, janela)).toEqual({ left: 1680, top: 250, acima: false, alturaMax: 822 })
    })

    it("sem espaco embaixo, abre em cima", () => {
        const campo = { left: 1700, top: 900, right: 1880, bottom: 944 }
        expect(posicionarJanelinha(campo, janelinha, janela)).toEqual({ left: 1680, top: 574, acima: true, alturaMax: 886 })
    })

    it("sem espaco a esquerda, alinha pela esquerda do campo", () => {
        const campo = { left: 20, top: 200, right: 120, bottom: 244 }
        expect(posicionarJanelinha(campo, janelinha, janela).left).toBe(20)
    })

    it("alinhada a esquerda (menus de escolha)", () => {
        const campo = { left: 300, top: 200, right: 500, bottom: 230 }
        expect(posicionarJanelinha(campo, { w: 240, h: 100 }, janela, { alinhar: "esquerda", vao: 4 })).toEqual({ left: 300, top: 234, acima: false, alturaMax: 838 })
    })

    it("mais alta que o espaco: fica no lado com mais espaco e informa a altura maxima", () => {
        const r = posicionarJanelinha({ left: 100, top: 500, right: 300, bottom: 530 }, { w: 200, h: 900 }, janela)
        expect(r.acima).toBe(false)
        expect(r.alturaMax).toBe(536)
    })

    it("nunca sai da janela", () => {
        const r = posicionarJanelinha({ left: 0, top: 0, right: 50, bottom: 40 }, { w: 400, h: 2000 }, { w: 300, h: 500 })
        expect(r.left).toBeGreaterThanOrEqual(8)
        expect(r.top).toBeGreaterThanOrEqual(8)
    })
})
