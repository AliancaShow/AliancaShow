// Leva K (menus): o acabamento do menu do botao direito e so CSS, em public/luz.css (MENUS-BIBLIA-desenho.md, rodada 1 secao 3 e rodada 2 opcao A).
// ContextMenu/ContextItem/ContextChild.svelte e Icon.svelte estao no fecho e nao mudam; o bloco depende do inline deles. Esta guarda prova que
//   1) o bloco existe, dentro do LUZ, e todo seletor dele comeca por body[data-tema="luz"] .contextMenu (a janela de saida nunca o ve);
//   2) !important so nas propriedades que hoje vem em style= inline (color, opacity, min-width, font-weight, display, fill);
//   3) os seletores da opcao A (sem icone nas linhas, o check no fim, GROUP_* como linhas comuns) continuam e o inline de que dependem nao mudou sem aviso;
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
    it('todo seletor comeca por body[data-tema="luz"] (com no maximo o [data-tela] da tela) e mora em .contextMenu', () => {
        const sel = seletoresDe(bloco)
        expect(sel.length).toBeGreaterThan(20)
        for (const s of sel) expect(/^body\[data-tema="luz"\](\[data-tela="[a-z]+"\])? \.contextMenu\b/.test(s), s).toBe(true)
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
        for (const [p, v] of declaracoes(semComentario)) if (p === "border-radius") expect(v === "0" || /^var\(--luz-/.test(v), `${p}: ${v}`).toBe(true)
        const usados = new Set([...bloco.matchAll(/var\((--luz-[a-z0-9-]+)/g)].map((m) => m[1]))
        for (const t of usados) expect(css.includes(t + ":"), t).toBe(true)
    })
    it("as medidas da rodada 1: linha de 28 px, padding 0 8, raio de item, hover --luz-hover, chevron de 14", () => {
        const linha = semComentario.slice(semComentario.indexOf('.contextMenu div[role="menuitem"] {'))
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
        expect(semComentario).toMatch(/div\[role="menuitem"\] > span\.item > svg:not\(\[style\*="min-width: 0\.7rem"\]\) \{\s*display: none;/)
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

describe("leva K, revisao do Andre (15/dez): os botoes GROUP_* viram linhas comuns", () => {
    it("a caixa do grupo deixa de ser fila de botoes e as linhas valem para os itens do grupo (sem :not(.group))", () => {
        expect(semComentario).toMatch(/\.contextMenu > \.group:not\(\[role\]\) \{\s*display: block;\s*padding: 0;\s*margin: 0;\s*border: 0;/)
        expect(semComentario).not.toContain(':not(.group)')
        expect(semComentario).toMatch(/div\.group\[role="menuitem"\] > span\.item \{\s*flex-direction: row;\s*padding: 0;/)
    })
    it("nenhum icone do grupo fica de pe (nada de svg com tamanho proprio no grupo)", () => {
        expect(semComentario).not.toMatch(/div\.group\[role="menuitem"\] > span\.item > svg \{/)
    })
    it("o atalho do grupo vem do data-title do span.item, a direita; o Del do Remover grupo so no Mostrar", () => {
        expect(semComentario).toMatch(/div\.group\[role="menuitem"\] > span\.item::after \{\s*content: attr\(data-title\);[^}]*margin-inline-start: auto;/)
        expect(semComentario).toContain('body[data-tema="luz"][data-tela="mostrar"] .contextMenu div.group[role="menuitem"][data-title="Remover grupo do layout"] > span.item::after {')
    })
    it("o inline de que o atalho depende: o ContextItem poe o atalho no data-title do span.item do grupo", () => {
        const item = ler("src/frontend/components/context/ContextItem.svelte")
        expect(item).toContain('<span class="item" data-title={group && !menu?.tooltip ? `${shortcut}` : customTitle || ""}>')
        expect(item).toContain("data-title={translateText(menu?.tooltip || \"\")}")
        expect(ler("public/lang/pt_BR.json")).toContain('"remove_group": "Remover grupo do layout"')
        expect(ler("src/frontend/utils/shortcuts.ts")).toMatch(/Delete: \(\) => \(get\(contextActive\) \|\| \(naoEMostrar\(\) && get\(selected\)\.id === "slide"\) \? null : deleteAction\(get\(selected\), "remove"\)\)/)
    })
})
