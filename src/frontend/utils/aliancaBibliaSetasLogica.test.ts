import { describe, expect, it } from "vitest"
import { somarPasso, tirarPasso } from "./aliancaBibliaSetasLogica"

describe("passos da Biblia pedidos enquanto a aba abre", () => {
    it("soma proximos e anteriores", () => {
        let p = 0
        p = somarPasso(p, false)
        p = somarPasso(p, false)
        p = somarPasso(p, true)
        expect(p).toBe(1)
    })
    it("tira um passo por vez, na direcao certa", () => {
        expect(tirarPasso(2)).toEqual({ anterior: false, resto: 1 })
        expect(tirarPasso(-2)).toEqual({ anterior: true, resto: -1 })
        expect(tirarPasso(-1)).toEqual({ anterior: true, resto: 0 })
    })
})
