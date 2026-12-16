// Leva K (Lista do Sirvo): guardas de texto.
//  - nada da Lista entra no fecho da janela de saída (nenhum arquivo vigiado importa aliancaLista* / aliancaSirvoLista)
//  - helpers/output.ts: a exceção do Visual (D3) em getStyleTemplate, logo depois de `if (!currentStyle)`
import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
// @ts-ignore modulo .mjs sem tipos
import { calcularVigiado, leitorDaArvore } from "../../../scripts/prova-culto/ancora.mjs"

const RAIZ = join(__dirname, "..", "..", "..")
const ler = (rel: string) => readFileSync(join(RAIZ, rel), "utf8").replace(/\r\n/g, "\n")

describe("a Lista fica fora do fecho da janela de saída", () => {
    const vig = calcularVigiado(leitorDaArvore(RAIZ))
    const arquivos: string[] = [...vig.arquivos]
    it("o fecho foi calculado", () => expect(arquivos.length).toBeGreaterThan(300))
    for (const f of ["src/frontend/utils/aliancaListaLogica.ts", "src/frontend/utils/aliancaSirvoLista.ts", "src/frontend/components/show/ListaFaixa.svelte", "src/frontend/components/edit/tools/AliancaListaCampos.svelte"]) it(`${f} não é vigiado`, () => expect(arquivos.includes(f)).toBe(false))
    it("nenhum arquivo vigiado importa os módulos da Lista", () => {
        const quem = arquivos.filter((f) => /\.(ts|svelte|js|mjs)$/.test(f)).filter((f) => /from\s+["'][^"']*(aliancaListaLogica|aliancaSirvoLista|ListaFaixa|AliancaListaCampos)[^"']*["']|import\(\s*["'][^"']*(aliancaListaLogica|aliancaSirvoLista)/.test(ler(f)))
        expect(quem).toEqual([])
    })
})

describe("D3: o Visual não restiliza a Apresentação da Lista", () => {
    const t = ler("src/frontend/components/helpers/output.ts")
    it("a exceção vem logo depois de `if (!currentStyle)` e lê settings.aliancaLista do show do slide", () => {
        const i = t.indexOf("export function getStyleTemplate(")
        expect(i).toBeGreaterThan(0)
        const bloco = t.slice(i, i + 500)
        expect(bloco).toMatch(/if \(!currentStyle\) return \{\} as Template\n\s*\/\/[^\n]*\n\s*if \(outSlide\?\.id && \(_show\(outSlide\.id\)\.get\("settings"\) as any\)\?\.aliancaLista\) return \{\} as Template/)
    })
})
