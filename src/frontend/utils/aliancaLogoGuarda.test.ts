// "Limpar para logo" (leva 31): guardas de texto.
//  22 nada do logo entra no fecho da janela de saida (nenhum arquivo vigiado importa aliancaLogo*)
//  23 helpers/output.ts: o slide novo tira o logo SO das saidas `outs`, escrevendo direto no `a` (A2: sem clearBackground)
//  24 a lista de extensoes do frontend e a do Electron sao iguais
//  25 Preview.svelte: o F6 vem depois do `const functionKey` e antes de `actionKeyActivate(`
//  26 AliancaCamadas.svelte: sem "Limpar tudo", com o Logo
//  27 aliancaLogo.ts: porNoAr suspende o desvio, tira o slide antes do fundo e nao para audio/Spotify
//  28 aliancaLogo.ts nao depende de special/save (a escolha mora em logo.json)
//  29 CSS novo (.logo*) so com tokens: sem #hex, rgb(, rgba( nem raio em px
//  +  A3: o dialogo do Visual pede UM arquivo, em canal proprio, e usa files[0]
import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
// @ts-ignore modulo .mjs sem tipos
import { calcularVigiado, leitorDaArvore } from "../../../scripts/prova-culto/ancora.mjs"
import { EXTENSOES_DO_LOGO } from "./aliancaLogoLogica"

const RAIZ = join(__dirname, "..", "..", "..")
const ler = (rel: string) => readFileSync(join(RAIZ, rel), "utf8").replace(/\r\n/g, "\n")
const semComentarios = (t: string) =>
    t
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/^\s*\/\/.*$/gm, "")

describe("22: o logo fica fora do fecho da janela de saida", () => {
    const vig = calcularVigiado(leitorDaArvore(RAIZ))
    const arquivos: string[] = [...vig.arquivos]
    it("o fecho foi calculado", () => expect(arquivos.length).toBeGreaterThan(300))
    for (const f of ["src/frontend/utils/aliancaLogo.ts", "src/frontend/utils/aliancaLogoLogica.ts", "src/electron/data/aliancaLogoArquivo.ts", "src/electron/data/aliancaLogoArquivoLogica.ts"]) it(`${f} nao e vigiado`, () => expect(arquivos.includes(f)).toBe(false))
    it("nenhum arquivo vigiado importa aliancaLogo*", () => {
        const quem = arquivos.filter((f) => /\.(ts|svelte|js|mjs)$/.test(f)).filter((f) => /from\s+["'][^"']*aliancaLogo[^"']*["']|import\(\s*["'][^"']*aliancaLogo/.test(ler(f)))
        expect(quem).toEqual([])
    })
})

describe("23: helpers/output.ts tira o logo so das saidas que recebem o slide", () => {
    const t = ler("src/frontend/components/helpers/output.ts")
    it("bloco dentro de !modo, laco em outs, escrita direta no a", () => {
        const i = t.indexOf("else if (!modo) {")
        expect(i).toBeGreaterThan(0)
        const bloco = t.slice(i, i + 600)
        expect(bloco).toContain("for (const id of outs)")
        expect(bloco).toContain("aliancaLogo === true")
        expect(bloco).toContain("a[id].out!.background = null")
        expect(semComentarios(bloco)).not.toMatch(/clearBackground\(id\)/)
    })
})

describe("24: extensoes iguais no frontend e no Electron", () => {
    it("mesma lista, mesma ordem", () => {
        const e = ler("src/electron/data/aliancaLogoArquivoLogica.ts").match(/export const EXTENSOES_DO_LOGO = (\[[^\]]*\])/)
        expect(e).toBeTruthy()
        expect(JSON.parse(e![1])).toEqual([...EXTENSOES_DO_LOGO])
    })
})

describe("25: Preview.svelte, posicao do F6", () => {
    const t = ler("src/frontend/components/output/preview/Preview.svelte")
    it("depois do functionKey, antes do actionKeyActivate", () => {
        const f6 = t.indexOf('if (e.key === "F6"')
        expect(f6).toBeGreaterThan(t.indexOf("const functionKey"))
        expect(f6).toBeLessThan(t.indexOf("actionKeyActivate("))
        expect(t.indexOf("teclaIgnorada(e)")).toBeLessThan(f6)
        expect(t.slice(f6, f6 + 300)).toContain("limparParaLogo()")
    })
})

describe("26: AliancaCamadas.svelte", () => {
    const t = semComentarios(ler("src/frontend/components/main/AliancaCamadas.svelte"))
    it('sem data-camada="tudo" nem clearAll; com data-camada="logo" e limparParaLogo', () => {
        expect(t).not.toContain('data-camada="tudo"')
        expect(t).not.toMatch(/\bclearAll\b/)
        expect(t).toContain('data-camada="logo"')
        expect(t).toContain("limparParaLogo")
    })
    it("A13: o `$:` do botao nao chama getAllActiveOutputIds (efeito colateral)", () => expect(t).not.toContain("getAllActiveOutputIds"))
})

describe("27/28: aliancaLogo.ts", () => {
    const t = ler("src/frontend/utils/aliancaLogo.ts")
    const codigo = semComentarios(t)
    const corpo = codigo.slice(codigo.indexOf("function porNoAr"))
    it('porNoAr: suspenderDesvio, clearSlide(false) antes do setOutput("background"', () => {
        expect(corpo).toContain("suspenderDesvio()")
        expect(corpo.indexOf("clearSlide(false)")).toBeGreaterThan(0)
        expect(corpo.indexOf("clearSlide(false)")).toBeLessThan(corpo.indexOf('setOutput("background"'))
    })
    it("nao para audio nem Spotify", () => {
        expect(codigo).not.toMatch(/clearAudio|pararSpotify/)
    })
    it("A1: emCurso na primeira linha do limparParaLogo e a assinatura antes de qualquer await", () => {
        const f = codigo.slice(codigo.indexOf("export async function limparParaLogo"))
        const linhas = f
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
        expect(linhas[1]).toMatch(/^if \(emCurso\) return/)
        expect(linhas[2]).toBe("emCurso = true")
        expect(f.indexOf("assinaturaDoAr")).toBeLessThan(f.indexOf("await "))
        expect(f.slice(0, f.indexOf("conferirNoDisco"))).not.toMatch(/await carregarLogo/)
    })
    it("28: nao usa special, save nem aceitarCaminhosNaFoto", () => {
        expect(codigo).not.toMatch(/\bspecial\b|aceitarCaminhosNaFoto|utils\/save|from "\.\/save"/)
    })
    it("sem efeito de topo: nada assina store no nivel do modulo", () => {
        const soltas = t.split("\n").filter((l) => /\.subscribe\(/.test(l) && !/^\s{4,}/.test(l))
        expect(soltas).toEqual([])
    })
})

describe("29: CSS novo so com tokens --luz-*", () => {
    const blocosLogo = (rel: string) => {
        const t = ler(rel)
        const css = t.slice(t.indexOf("<style>"))
        return [...css.matchAll(/(^|\n)\s*([^{}\n]*\.logo[^{}\n]*)\{([^}]*)\}/g)].map((m) => m[2] + "{" + m[3] + "}")
    }
    for (const rel of ["src/frontend/components/main/AliancaCamadas.svelte", "src/frontend/components/settings/AliancaCfgLogo.svelte"]) {
        it(rel, () => {
            const blocos = blocosLogo(rel)
            expect(blocos.length).toBeGreaterThan(1)
            for (const b of blocos) {
                expect(b, b).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
                expect(b, b).not.toMatch(/border-radius:\s*[\d.]+px/)
            }
        })
    }
})

describe("A3: o dialogo do logo (Configuracoes > Preferencias)", () => {
    const t = semComentarios(ler("src/frontend/components/settings/AliancaCfgLogo.svelte"))
    it("multiple:false, canal proprio, files[0]", () => {
        const i = t.indexOf("sendMain(Main.OPEN_FILE")
        expect(i).toBeGreaterThan(0)
        const chamada = t.slice(i, t.indexOf("\n", i))
        expect(chamada).toContain("multiple: false")
        expect(chamada).toContain("channel: LOGO_CANAL")
        expect(t).toContain('const LOGO_CANAL = "ALIANCA_LOGO"')
        expect(t).toContain("data.files?.[0]")
    })
})
