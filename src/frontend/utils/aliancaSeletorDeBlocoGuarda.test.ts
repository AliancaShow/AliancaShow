import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { andarNaLista, passaPeloSeletor } from "./aliancaRoteiroBlocosLogica"

// Leva J, revisão G1/M2/M5/G2: as regras do seletor de bloco e do arrasto do cabeçalho do Sirvo, conferidas no fonte.
const FRONT = join(__dirname, "..")
const ler = (rel: string) => readFileSync(join(FRONT, rel), "utf8").replace(/\r\n/g, "\n")

describe("seletor aberto: só F1–F6 e . passam (revisão M2)", () => {
    it("Delete, Backspace, Espaço, setas laterais, PageUp/Down, Ctrl+Z e letras são engolidos", () => {
        for (const k of ["Delete", "Backspace", " ", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "z", "Tab", "Home"]) expect(passaPeloSeletor(k), k).toBe(false)
    })
    it("a emergência da cabine passa", () => {
        for (const k of ["F1", "F2", "F3", "F4", "F5", "F6", "."]) expect(passaPeloSeletor(k), k).toBe(true)
    })
    it("↑ ↓ Home End andam", () => {
        expect(andarNaLista(null, "ArrowDown", 3)).toBe(0)
        expect(andarNaLista(2, "Home", 3)).toBe(0)
    })
})

describe("fonte", () => {
    it("G1: a Bíblia no ar não anda com o seletor aberto (estado único)", () => {
        const t = ler("components/drawer/bible/Scripture.svelte")
        const corpo = t.slice(t.indexOf("function teclaComBibliaNoAr"), t.indexOf("function teclaComBibliaNoAr") + 600)
        expect(corpo).toMatch(/if \(\$seletorAberto\) return/)
        const e = ler("utils/aliancaEscolherBloco.ts")
        expect(e).toMatch(/seletorAberto\.set\(true\)/)
        expect(e).toMatch(/seletorAberto\.set\(false\)/)
    })
    it("M2/M5: a lista engole pelo passaPeloSeletor nos dois modos", () => {
        const t = ler("components/main/AliancaListaDeBlocos.svelte")
        expect(t).toMatch(/if \(!passaPeloSeletor\(e\.key\)\) engolir\(e\)/)
        expect(t).not.toMatch(/if \(teclado !== "janela"\) return/)
    })
    it("G2: o arrasto do cabeçalho zera na janela e só vale com o selected bloco_sirvo", () => {
        const t = ler("components/main/AliancaRoteiro.svelte")
        expect(t).toMatch(/<svelte:window on:dragstart\|capture=\{arrastoNaJanela\} on:dragend\|capture=\{arrastoNaJanela\} on:drop\|capture=\{arrastoNaJanela\} \/>/)
        expect(t).toMatch(/onDestroy\(fimDoArrasto\)/)
        expect(t).toMatch(/\(\$selected as any\)\?\.id === "bloco_sirvo"\) return \$arrastandoBloco/)
        expect(t).toMatch(/function sobreNoArrasto\(e: DragEvent\) \{\n\s+if \(!blocoArrastado\(\)\) return/)
        expect(t).toMatch(/function soltarNoArrasto\(e: DragEvent\) \{\n\s+const bloco = blocoArrastado\(\)\n\s+if \(!bloco\)/)
    })
    it("B5: as promessas de mover no Sirvo têm dono", () => {
        for (const rel of ["components/main/AliancaRoteiro.svelte", "components/show/SirvoBlocoConduzir.svelte", "components/context/aliancaMenuRoteiro.ts"]) {
            const t = ler(rel)
            const chamadas = t.match(/(mover|arrastar)BlocoNoSirvo\([^)]*\)[^\n]*/g) || []
            expect(chamadas.length, rel).toBeGreaterThan(0)
            for (const c of chamadas) expect(c, rel).toMatch(/\.catch\(/)
        }
    })
})
