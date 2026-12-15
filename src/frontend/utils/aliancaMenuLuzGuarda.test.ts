// Leva K (menus): o acabamento do menu do botao direito e so CSS, em public/luz.css (MENUS-BIBLIA-desenho.md, rodada 1 secao 3 e rodada 2 opcao A).
// ContextMenu/ContextItem/ContextChild.svelte e Icon.svelte estao no fecho e nao mudam; o bloco depende do inline deles. Esta guarda prova que
//   1) o bloco existe, dentro do LUZ, e todo seletor dele comeca por body[data-tema="luz"] .contextMenu (a janela de saida nunca o ve);
//   2) !important so nas propriedades que hoje vem em style= inline (color, opacity, min-width, font-weight, display, fill);
//   3) os seletores da opcao A (sem icone nas linhas, o check no fim) continuam e o inline de que dependem nao mudou sem aviso;
//   4) so tokens: nenhuma cor solta nem raio em px.
import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
import { seletoresDe } from "./aliancaTemaNaoVazaGuarda.test"

const RAIZ = join(__dirname, "..", "..", "..")
const ler = (rel: string) => readFileSync(join(RAIZ, rel), "utf8").replace(/\r\n/g, "\n")
const css = ler("public/luz.css")
const INI = "/* ===== MENU DO BOTAO DIREITO"
const FIM = "/* ===== /MENU DO BOTAO DIREITO ===== */"
const bloco = css.slice(css.indexOf(INI), css.indexOf(FIM))
const semComentario = bloco.replace(/\/\*[\s\S]*?\*\//g, "")

/** pares [propriedade, valor] de todas as declaracoes do bloco */
function declaracoes(texto: string): [string, string][] {
    return [...texto.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)].map((m) => [m[1], m[2].trim()])
}

describe("leva K: o bloco do menu no luz.css", () => {
    it("existe uma vez, dentro do bloco LUZ", () => {
        expect(css.split(INI).length).toBe(2)
        expect(css.indexOf(INI)).toBeGreaterThan(css.indexOf("/* LUZ:INICIO */"))
        expect(css.indexOf(FIM)).toBeGreaterThan(css.indexOf(INI))
        expect(css.indexOf(FIM)).toBeLessThan(css.indexOf("/* LUZ:FIM */"))
        expect(bloco.length).toBeGreaterThan(2000)
    })
    it('todo seletor comeca por body[data-tema="luz"] .contextMenu', () => {
        const sel = seletoresDe(bloco)
        expect(sel.length).toBeGreaterThan(20)
        for (const s of sel) expect(s.startsWith('body[data-tema="luz"] .contextMenu'), s).toBe(true)
    })
    it("!important so nas propriedades que vem em style= inline", () => {
        const PERMITIDAS = ["color", "opacity", "min-width", "font-weight", "display", "fill"]
        const comImportant = declaracoes(semComentario).filter(([, v]) => v.includes("!important"))
        expect(comImportant.length).toBeGreaterThan(0)
        for (const [p, v] of comImportant) expect(PERMITIDAS, `${p}: ${v}`).toContain(p)
    })
    it("so tokens: nenhuma cor (hex, rgb, hsl) nem raio em px", () => {
        expect(semComentario.match(/#[0-9a-fA-F]{3,8}\b/g) || []).toEqual([])
        expect(semComentario.match(/\b(rgba?|hsla?)\(/g) || []).toEqual([])
        for (const [p, v] of declaracoes(semComentario)) if (p === "border-radius") expect(v, p).toMatch(/^var\(--luz-/)
        const usados = new Set([...bloco.matchAll(/var\((--luz-[a-z0-9-]+)/g)].map((m) => m[1]))
        for (const t of usados) expect(css.includes(t + ":"), t).toBe(true)
    })
    it("as medidas da rodada 1: linha de 28 px, padding 0 8, raio de item, hover --luz-hover, chevron de 14", () => {
        const linha = semComentario.slice(semComentario.indexOf('.contextMenu div[role="menuitem"]:not(.group) {'))
        const corpo = linha.slice(0, linha.indexOf("}"))
        expect(corpo).toContain("height: 28px;")
        expect(corpo).toContain("padding: 0 8px;")
        expect(corpo).toContain("border-radius: var(--luz-raio-item);")
        expect(semComentario).toMatch(/:hover,\s*body\[data-tema="luz"\] \.contextMenu div\.item\[role="menuitem"\]\.open \{\s*background-color: var\(--luz-hover\);/)
        expect(semComentario).toMatch(/> \.right > svg \{[^}]*width: 14px;/)
    })
    it("nada de vermelho no marcado nem no foco (o --secondary do FreeShow)", () => {
        expect(semComentario).not.toContain("--secondary")
        expect(semComentario).toMatch(/\.highlighted,\s*body\[data-tema="luz"\] \.contextMenu div\[role="menuitem"\]:focus-visible \{[^}]*box-shadow: inset 0 0 0 1px var\(--luz-borda-forte\);[^}]*outline: none;/)
    })
})

describe("leva K, opcao A: sem icone nas linhas (o inline de que depende)", () => {
    it("os dois seletores que escondem o icone continuam", () => {
        expect(semComentario).toMatch(/div\[role="menuitem"\]:not\(\.group\) > span\.item > svg:not\(\[style\*="min-width: 0\.7rem"\]\) \{\s*display: none;/)
        expect(semComentario).toMatch(/div\.item\[role="menuitem"\] > span > \.left > svg \{\s*display: none;/)
    })
    it("o check vai para o fim da linha", () => {
        expect(semComentario).toMatch(/span\.item > svg\[style\*="min-width: 0\.7rem"\] \{\s*order: 2;\s*margin-inline-start: auto;/)
    })
    it("o Icon ainda escreve min-width no style (e o check e o Icon de 0.7)", () => {
        expect(ler("src/frontend/components/helpers/Icon.svelte")).toContain("min-width: {width};")
        expect(ler("src/frontend/components/helpers/Icon.svelte")).toContain('$: width = size * (boxed ? 1.2 : 1) + "rem"')
        expect(ler("src/frontend/components/context/ContextItem.svelte")).toContain('{#if enabled === true}<Icon id="check" style="fill: var(--text);" size={0.7} white />{/if}')
    })
    it("o ContextChild ainda tem .left/.right e o submenu abre com {side}: 0 no inicio do style", () => {
        const filho = ler("src/frontend/components/context/ContextChild.svelte")
        expect(filho).toContain('<div class="left"')
        expect(filho).toContain('<div class="right"')
        expect(filho).toContain('<div class="submenu" style="{side}: 0;')
        expect(filho).toContain('class="item" class:open class:highlighted')
    })
    it("o ContextItem ainda e div[role=menuitem] com span.item e o grupo com class:group", () => {
        const item = ler("src/frontend/components/context/ContextItem.svelte")
        expect(item).toMatch(/<div on:click=\{contextItemClick\}[^>]*class:group[^>]*role="menuitem">/)
        expect(item).toContain('<span class="item"')
    })
})
