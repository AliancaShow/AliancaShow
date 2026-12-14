import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Leva J (4): guardas do soltar arquivo do Explorer (o componente nao roda em teste de logica; o texto do codigo sim).
const RAIZ = join(__dirname, "..", "..", "..")
const ler = (p: string) => readFileSync(join(RAIZ, p), "utf8").replace(/\r\n/g, "\n")
const corpo = (txt: string, inicio: string) => {
    const i = txt.indexOf(inicio)
    expect(i, inicio).toBeGreaterThanOrEqual(0)
    return txt.slice(i, txt.indexOf("\n    }\n", i))
}

describe("DropArea desliga `fileOver` (os alvos de soltar nao ficam presos)", () => {
    const t = ler("src/frontend/components/system/DropArea.svelte")
    it("no drop desta area: DEPOIS do ondrop (finally), nunca antes (M1)", () => {
        const d = corpo(t, "async function dropEvent(")
        expect(d).toMatch(/try \{\s*await soltar\(e\)\s*\} finally \{[^}]*desligarArquivo\(\)/)
        // o caminho de arquivo nao zera `fileOver` antes de chamar o ondrop
        const s = corpo(t, "async function soltar(")
        const antesDoOndrop = s.slice(0, s.indexOf("ondrop("))
        expect(antesDoOndrop).not.toMatch(/fileOver\s*=\s*false/)
    })
    it("no drop em qualquer lugar da janela, em captura e adiado (M2)", () => {
        expect(t).toMatch(/<svelte:window[^\n]*on:drop\|capture=\{dropNaJanela\}/)
        const d = corpo(t, "function dropNaJanela(")
        expect(d).toMatch(/setTimeout\(/)
        expect(d).toMatch(/if \(!soltando\) desligarArquivo\(\)/)
    })
    it("drop RECUSADO (alguem para a propagacao antes do DropArea, ex.: espaco vazio do roteiro): a janela em captura desliga mesmo assim", () => {
        // em captura, a janela ve o drop ANTES de qualquer stopPropagation da arvore; sem `|capture` o fileOver ficaria preso
        expect(t).not.toMatch(/<svelte:window[^\n]*on:drop=\{dropNaJanela\}/)
        const d = corpo(t, "function dropNaJanela(")
        // nao depende de o drop ter caido nesta area nem de o DropArea ter tratado
        expect(d).not.toMatch(/target|defaultPrevented|closest/)
    })
    it("ao sair da area, antes do retorno de `active` (M2)", () => {
        const l = corpo(t, "function leave(")
        expect(l.indexOf("desligarArquivoAoSair(e)")).toBeGreaterThanOrEqual(0)
        expect(l.indexOf("desligarArquivoAoSair(e)")).toBeLessThan(l.indexOf("if (!active || !selectChildren) return"))
        expect(t).toMatch(/on:dragleave=\{leave\}/)
    })
})

describe("o soltar do Audio", () => {
    it("a lista nao pega o drop que a playlist ja tratou (M5.1)", () => {
        const t = ler("src/frontend/components/drawer/audio/Audio.svelte")
        expect(t).toMatch(/jaTratado: e\.defaultPrevented, playlist: !!playlist/)
        expect(t).toMatch(/on:dragover=\{arrastandoDoComputador\} on:drop=\{soltarDoComputador\}/)
    })
    it("a arvore so para o drop de ARQUIVO (o arrasto interno segue para o DropArea)", () => {
        const t = ler("src/frontend/components/drawer/navigation/AudioTabs.svelte")
        const s = corpo(t, "function soltar(")
        expect(s.indexOf("if (!e.dataTransfer?.files?.length) return")).toBeGreaterThanOrEqual(0)
        expect(s.indexOf("if (!e.dataTransfer?.files?.length) return")).toBeLessThan(s.indexOf("e.stopPropagation()"))
    })
})
