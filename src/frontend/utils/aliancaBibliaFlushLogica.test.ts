import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import { compile } from "svelte/compiler"
import { get, writable } from "svelte/store"
import { describe, expect, it } from "vitest"

// Leva J (fumaca t38, 14/dez): "jo 3 16" DIGITADO marcava o 16 na tela mas o activeScripture ficava com o capitulo inteiro; colado de uma vez funcionava.
// Causa: no Svelte 3, uma atribuicao feita DURANTE a rodada dos `$:` a uma variavel de que um `$:` ANTERIOR depende nao refaz esse `$:` (os bits
// sujos sao zerados no fim da rodada; o template ve, o `$:` nao). No Scripture.svelte o `$: recalcular(searchValue)` chama referenceSearch, e no
// mesmo capitulo (a tecla "6" de "jo 3 16") o openVerse grava activeReference.verses SEM nenhum await antes: o `$:` que copia activeReference
// para o activeScripture (declarado antes) ja tinha rodado. O que ia ao roteiro/ar era o "selecionar tudo" do "jo 3".
// Este teste prova o mecanismo num componente minimo com o mesmo desenho, e guarda que o Scripture.svelte espera o tick antes de abrir.

const require = createRequire(import.meta.url)
function montar(corpoDoAbrir: string) {
    const fonte = `<script>
    import { tick } from "svelte"
    export let texto = ""
    export let saida
    let ref = { verses: [] }
    $: if (ref.verses.length) saida.set(ref.verses.join(","))
    $: recalcular(texto)
    function recalcular(t) { if (t) abrir(t) }
    async function abrir(t) { ${corpoDoAbrir} ref.verses = [t] }
</script>`
    const { js } = compile(fonte, { format: "cjs", generate: "dom", dev: false })
    const modulo: any = { exports: {} }
    new Function("module", "exports", "require", js.code)(modulo, modulo.exports, require)
    return modulo.exports.default
}
const esperar = () => new Promise((r) => setTimeout(r, 20))

describe("leva J: a selecao digitada chega ao activeScripture (rodada dos `$:` do Svelte 3)", () => {
    it("o defeito: atribuir sem await, de dentro de um `$:` posterior, nao refaz o `$:` anterior (o store fica velho)", async () => {
        // no app o "1-36" (selecionar tudo do "jo 3") chegou por um setTimeout, numa rodada propria; aqui o store ja nasce com ele
        const saida = writable("1-36")
        const Comp = montar("")
        const c = new Comp({ target: {} as any, props: { saida } })
        c.$set({ texto: "16" })
        await esperar()
        expect(get(saida)).toBe("1-36") // o "16" se perdeu: e o que a fumaca viu
        c.$destroy()
    })
    it("a correcao: esperar o tick antes de abrir faz a atribuicao cair numa rodada nova", async () => {
        const saida = writable("1-36")
        const Comp = montar("await tick();")
        const c = new Comp({ target: {} as any, props: { saida } })
        c.$set({ texto: "16" })
        await esperar()
        expect(get(saida)).toBe("16")
        c.$destroy()
    })
    it("o Scripture.svelte espera o tick no comeco do abrirDaBusca, antes de qualquer abrir", () => {
        const fonte = readFileSync(join(__dirname, "../components/drawer/bible/Scripture.svelte"), "utf8")
        const corpo = fonte.slice(fonte.indexOf("async function abrirDaBusca"))
        const tick = corpo.indexOf("await tick()")
        expect(tick).toBeGreaterThan(-1)
        for (const abrir of ["openBook(", "openChapter(", "openVerse(", "parseMultiChapterReference("]) expect(tick, abrir).toBeLessThan(corpo.indexOf(abrir))
    })
    it("o Enter confere o que vai ser mandado (o activeScripture), nao so a tela", () => {
        const fonte = readFileSync(join(__dirname, "../components/drawer/bible/Scripture.svelte"), "utf8")
        const recusa = fonte.slice(fonte.indexOf("function recusaDoEnter"), fonte.indexOf("let selectAllTimeout"))
        expect(recusa).toMatch(/podeUsarOEnter\(busca, selecaoQueVai\(\)/)
        expect(fonte).toMatch(/function selecaoQueVai\(\)[\s\S]{0,300}\$activeScripture/)
    })
})
