import { describe, expect, it } from "vitest"
import { midiasNoAr, textoDeEstragada } from "./aliancaMidiaEstragadaLogica"

const tipo = (c: string) => (/\.mp4$/.test(c) ? "video" : /\.png$/.test(c) ? "image" : "audio")
const local = (c: string) => !c.startsWith("http")
const saida = (background: any, resto: any = {}) => ({ enabled: true, out: { background }, ...resto })

describe("leva 47: mídia estragada no ar", () => {
    it("cada arquivo uma vez, com nome e tipo", () => {
        const fundo = { path: "C:\\m\\a.mp4", type: "video" }
        expect(midiasNoAr({ a: saida(fundo), b: saida(fundo), c: saida({ id: "C:/m/f.png" }) }, tipo, local)).toEqual([
            { caminho: "C:\\m\\a.mp4", nome: "a.mp4", tipo: "video" },
            { caminho: "C:/m/f.png", nome: "f.png", tipo: "image" }
        ])
    })
    it("ignora retorno, saída desligada, internet, câmera e vazio", () => {
        const p = { path: "C:/a.mp4" }
        expect(midiasNoAr({ a: saida(p, { stageOutput: "x" }), b: saida(p, { enabled: false }), c: saida({ path: "https://x/a.mp4" }), d: saida({ id: "cam", type: "camera" }), e: saida(null), f: {} }, tipo, local)).toEqual([])
    })
    it("o texto diz o nome e o que fazer", () => expect(textoDeEstragada("a.mp4")).toMatch(/^"a\.mp4" foi ao ar, mas não abre.*Troque a mídia\.$/))
})
