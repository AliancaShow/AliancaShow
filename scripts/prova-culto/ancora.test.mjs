// A ancora tambem MORDE (testes de mutacao): cada regra da ancora corrigida (Onda 3) tem um teste que a quebra e ve reprovar.
//   node --test scripts/prova-culto/ancora.test.mjs
import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { APP, DADOS_TRAVADOS, EXCECOES, NOVOS_NO_FECHO, SHA_EXCECOES, SHA_NOVOS, SHA_RAIZES, SHA_TRAVADOS, TOPO_FORA_DO_FECHO, calcularVigiado, diagnosticar, fecho, fechoDoRef, guardasDe, guardasDoIndex, importsDe, lerLoteBuf, normalizarIndexHtml, pacotesDe, podasSemEfeito, rodarAncora, shaDasExcecoes, shaDasRaizes, shaDasTravas, shaDoConteudo, shaDoTexto, shaDosNovos, sobrasDoApp, verificar } from "./ancora.mjs"

const AQUI = dirname(fileURLToPath(import.meta.url))
const arquivos = {
    "src/frontend/MainOutput.svelte": `<script>import A from "./components/A.svelte"; import { x } from "./utils/u"</script>`,
    "src/frontend/components/A.svelte": `<script>import { y } from "../stores"; const m = await import("./B.svelte")</script>`,
    "src/frontend/components/B.svelte": "",
    "src/frontend/utils/u.ts": `export * from "./v"`,
    "src/frontend/utils/v.ts": "",
    "src/frontend/stores.ts": "",
    "src/frontend/fora.ts": ""
}
const leitorDe = (arqs) => (c) => (c in arqs ? arqs[c] : null)
const f0 = () => fecho("src/frontend/MainOutput.svelte", leitorDe(arquivos))
// listas vazias e travas desligadas: cada teste passa so o que interessa
const base = { excecoes: {}, novos: {}, topo: {}, dados: {} }

// ---------------------------------------------------------------- parser

test("fecho segue import estatico, dinamico, re-export e resolve .ts/.svelte (compatibilidade: fecho(entrada, leitor))", () => {
    const f = f0()
    for (const k of ["components/A.svelte", "components/B.svelte", "utils/u.ts", "utils/v.ts", "stores.ts"]) assert.ok(f.has("src/frontend/" + k), k)
    assert.ok(!f.has("src/frontend/fora.ts"))
})
test("MUTACAO `import type` e `export type` nao contam; `{ type A, b }` conta (conservador)", () => {
    assert.deepEqual(importsDe(`import type { A } from "./a"\nexport type { B } from "./b"\nexport type * from "./c"`), [])
    assert.deepEqual(importsDe(`import { type A, b } from "./a"`), ["./a"])
    assert.deepEqual(importsDe(`import { type A } from "./a"`), ["./a"])
    assert.deepEqual(importsDe(`import type from "./default-chamado-type"`), ["./default-chamado-type"])
    const arqs = { "e.ts": `import type { T } from "./tipos"\nimport { v } from "./valor"`, "tipos.ts": "", "valor.ts": "" }
    const f = fecho("e.ts", leitorDe(arqs))
    assert.ok(f.has("valor.ts") && !f.has("tipos.ts"))
})
test("MUTACAO um `export type A = {...}` sem ; antes de um re-export nao engole o re-export", () => {
    assert.deepEqual(importsDe(`export type A = { a: number }\nexport { b } from "./b"`), ["./b"])
    assert.deepEqual(importsDe(`import type { A } from "./a"\nimport { b } from "./b"`), ["./b"])
})
test("MUTACAO require( e seguido", () => {
    const arqs = { "e.js": `const x = require("./dep")`, "dep.js": "" }
    assert.ok(fecho("e.js", leitorDe(arqs)).has("dep.js"))
})
test("so blobs: import de pasta resolve para o index.ts; o git devolve null para pasta (tree)", () => {
    const arqs = { "e.ts": `import { a } from "./pasta"`, "pasta/index.ts": "" }
    assert.ok(fecho("e.ts", leitorDe(arqs)).has("pasta/index.ts"))
    const b = lerLoteBuf("HEAD", ["src/frontend", "src/frontend/App.svelte", "nao/existe.ts"])
    assert.equal(b["src/frontend"], null)
    assert.ok(b["src/frontend/App.svelte"]?.length > 0)
    assert.equal(b["nao/existe.ts"], null)
})

// ---------------------------------------------------------------- guardas

const pacotes = pacotesDe(JSON.stringify({ dependencies: { svelte: "1", "@scope/pkg": "1" } }))
test("guardas passam em import relativo, pacote do package.json, node: e electron", () => {
    assert.deepEqual(guardasDe("a.ts", `import "svelte/store"\nimport "@scope/pkg/x"\nimport "node:fs"\nimport "electron"\nimport "fs"\nimport "./b"`, pacotes), [])
})
for (const [nome, txt] of [
    ["alias", `import x from "$lib/x"`],
    ["alias @/", `import x from "@/utils/x"`],
    ["caminho absoluto", `import x from "/src/frontend/x"`],
    ["?url", `import u from "./w.js?url"`],
    ["?worker", `import W from "./w.js?worker"`],
    ["?raw", `import t from "./t.txt?raw"`],
    ["import.meta.glob", `const m = import.meta.glob("./*.ts")`],
    ["new URL(import.meta.url)", `const u = new URL("./w.js", import.meta.url)`],
    ["new Worker(", `const w = new Worker(u)`],
    ["import() calculado", "const m = await import(`./lang/${x}.json`)"],
    ["require() calculado", "const m = require(nome)"]
])
    test(`MUTACAO guarda reprova: ${nome}`, () => assert.ok(guardasDe("a.ts", txt, pacotes).length > 0, txt))
test("guarda: import() calculado DENTRO de comentario nao reprova (Clock.svelte tem um)", () => {
    assert.deepEqual(guardasDe("a.svelte", "// ;(await import(`dayjs/locale/${lang}`)).default\n/* new Worker(x) */", pacotes), [])
})
test("MUTACAO guarda reprova @import de CSS (arquivo .css ou <style> de .svelte)", () => {
    assert.ok(guardasDe("x.css", `@import "./luz.css";`, pacotes).length > 0)
    assert.ok(guardasDe("x.svelte", `<style>@import "./luz.css";</style>`, pacotes).length > 0)
})

// ---------------------------------------------------------------- raizes reais

const INDEX = `<!doctype html>\n<html><head>\n<link rel="stylesheet" href="./global.css" />\n<script type="module" src="/src/frontend/main.ts"></script>\n</head><body></body></html>\n`
const pagina = (extra = {}) => ({
    "package.json": JSON.stringify({ dependencies: { svelte: "1" } }),
    "public/index.html": INDEX,
    "public/global.css": `@font-face { src: url("./fonts/F.woff2") }\nbody { color: red }`,
    "public/fonts/F.woff2": Buffer.from([0, 1, 2, 255]),
    "src/frontend/main.ts": `import "svelte"\nimport App from "./App.svelte"`,
    "src/frontend/App.svelte": `<script>import MainOutput from "./MainOutput.svelte"\nimport Popup from "./components/main/Popup.svelte"\nimport { startup } from "./utils/startup"</script>`,
    "src/frontend/MainOutput.svelte": `<script>import { o } from "./stores"</script>`,
    "src/frontend/stores.ts": "",
    "src/frontend/utils/startup.ts": `import "./aliancaPrincipal"`,
    "src/frontend/utils/aliancaPrincipal.ts": "",
    "src/frontend/components/main/Popup.svelte": `import "../../soNaPrincipal"`,
    "src/frontend/soNaPrincipal.ts": "",
    "src/electron/preload.ts": "",
    "src/electron/output/Output.ts": "",
    "src/electron/output/Output.test.ts": "",
    "src/electron/output/helpers/H.ts": "",
    ...extra
})
const leitorFalso = (arqs) => ({
    lerVarios: (cs) => Object.fromEntries(cs.map((c) => [c, c in arqs && arqs[c] !== null ? arqs[c] : null])),
    listar: (pasta) => Object.keys(arqs).filter((c) => c.startsWith(pasta + "/") && arqs[c] !== null)
})
test("raizes reais: index.html -> global.css (+ fontes do url()) -> main.ts -> App (APP_ENTRA segue, PODAS poda) + raizes travadas (sem *.test)", () => {
    const v = calcularVigiado(leitorFalso(pagina()))
    assert.deepEqual(v.erros, [])
    for (const c of ["public/index.html", "public/global.css", "public/fonts/F.woff2", "src/frontend/main.ts", APP, "src/frontend/MainOutput.svelte", "src/frontend/stores.ts", "src/frontend/utils/startup.ts", "src/frontend/utils/aliancaPrincipal.ts", "src/electron/preload.ts", "src/electron/output/Output.ts", "src/electron/output/helpers/H.ts"]) assert.ok(v.arquivos.has(c), c)
    // Popup esta em PODAS: o arquivo fica vigiado, o que ele importa nao
    assert.ok(v.arquivos.has("src/frontend/components/main/Popup.svelte"))
    for (const c of ["src/frontend/soNaPrincipal.ts", "src/electron/output/Output.test.ts"]) assert.ok(!v.arquivos.has(c), c)
})
test("MUTACAO PODAS em qualquer ponto do fecho: o modulo podado fica vigiado (conteudo travado), os filhos saem; poda que nao existe e so aviso", () => {
    const arqs = pagina({ "src/frontend/utils/aliancaPrincipal.ts": `import "./soStartupMain"`, "src/frontend/utils/soStartupMain.ts": "" })
    const sem = calcularVigiado(leitorFalso(arqs), { podas: {} })
    assert.ok(sem.arquivos.has("src/frontend/utils/soStartupMain.ts"))
    const podas = { "src/frontend/components/main/Popup.svelte": "x", "src/frontend/utils/aliancaPrincipal.ts": "C1: so startupMain chama", "src/frontend/utils/aliancaGanchos.ts": "ainda nao existe" }
    const com = calcularVigiado(leitorFalso(arqs), { podas })
    assert.deepEqual(com.erros, [])
    assert.ok(com.arquivos.has("src/frontend/utils/aliancaPrincipal.ts") && !com.arquivos.has("src/frontend/utils/soStartupMain.ts"))
    assert.deepEqual(podasSemEfeito([com.podados], podas), ["src/frontend/utils/aliancaGanchos.ts"])
    // o conteudo do podado continua travado: mudou fora de EXCECOES reprova
    const atual = (c) => (c === "src/frontend/utils/aliancaPrincipal.ts" ? "mexido" : "igual")
    assert.ok(verificar({ ...base, vigiadoAncora: com.arquivos, vigiadoAtual: com.arquivos, shaAncora: () => "igual", shaAtual: atual }).some((e) => /aliancaPrincipal\.ts: arquivo vigiado mudou/.test(e)))
})
test("MUTACAO import do App sem classificacao (nem APP_ENTRA nem PODAS) reprova; na ancora so poda", () => {
    const arqs = pagina({ [APP]: `<script>import MainOutput from "./MainOutput.svelte"\nimport Novo from "./components/Novo.svelte"</script>`, "src/frontend/components/Novo.svelte": "" })
    assert.ok(calcularVigiado(leitorFalso(arqs)).erros.some((e) => /Novo\.svelte.*sem classificacao/.test(e)))
    const naAncora = calcularVigiado(leitorFalso(arqs), { cobrarApp: false })
    assert.ok(!naAncora.erros.some((e) => /sem classificacao/.test(e)) && !naAncora.arquivos.has("src/frontend/components/Novo.svelte"))
})
test("MUTACAO entrada de APP_ENTRA que o App (ancora e atual) nao importa mais reprova (lista sobra)", () => {
    assert.ok(sobrasDoApp([["src/a.ts"]], ["src/a.ts", "src/sumiu.ts"]).some((e) => /sumiu/.test(e)))
    assert.deepEqual(sobrasDoApp([["src/a.ts"], ["src/b.ts"]], ["src/a.ts", "src/b.ts"]), [])
})
test("MUTACAO global.css com @import reprova (a luz.css nunca pode entrar pela folha da saida)", () => {
    const v = calcularVigiado(leitorFalso(pagina({ "public/global.css": `@import "./luz.css";\nbody {}` })))
    assert.ok(v.erros.some((e) => /global\.css: @import/.test(e)))
})
test("MUTACAO index.html carregando outra folha ou outro script reprova; a linha do build e equivalente a do dev", () => {
    assert.deepEqual(guardasDoIndex(INDEX), [])
    assert.ok(guardasDoIndex(INDEX.replace("</head>", `<link rel="stylesheet" href="./luz.css" />\n</head>`)).length > 0)
    assert.ok(guardasDoIndex(INDEX.replace("</head>", `<script src="./x.js"></script>\n</head>`)).length > 0)
    const prod = INDEX.replace('<script type="module" src="/src/frontend/main.ts"></script>', '<script type="module" crossorigin src="./build/bundle.js"></script><link rel="stylesheet" href="./build/bundle.css">')
    assert.deepEqual(guardasDoIndex(prod), [])
    assert.equal(shaDoConteudo("public/index.html", prod), shaDoConteudo("public/index.html", INDEX))
    assert.equal(shaDoConteudo("public/index.html", prod.replace(/\n/g, "\r\n")), shaDoConteudo("public/index.html", INDEX))
    assert.notEqual(shaDoConteudo("public/index.html", INDEX.replace("<html>", "<html lang=x>")), shaDoConteudo("public/index.html", INDEX))
    assert.ok(normalizarIndexHtml(prod).includes("ANCORA"))
})
test("sha: texto ignora CRLF; binario (fonte) e o byte cru", () => {
    assert.equal(shaDoConteudo("a.ts", "x\r\ny"), shaDoTexto("x\ny"))
    assert.notEqual(shaDoConteudo("f.woff2", Buffer.from("x\r\ny")), shaDoConteudo("f.woff2", Buffer.from("x\ny")))
})

// ---------------------------------------------------------------- juiz

const A = new Set(["a.ts", "b.ts", "c.ts"])
const shaA = (c) => (A.has(c) ? "s-" + c : null)
test("passa: vigiado igual a ancora", () => assert.deepEqual(verificar({ ...base, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: shaA }), []))
test("MUTACAO arquivo vigiado mudado fora de EXCECOES reprova; com a excecao e o sha certo passa; sha errado reprova", () => {
    const atual = (c) => (c === "b.ts" ? "novo" : shaA(c))
    assert.ok(verificar({ ...base, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: atual }).some((e) => /b\.ts: arquivo vigiado mudou/.test(e)))
    assert.deepEqual(verificar({ ...base, excecoes: { "b.ts": { motivo: "x", sha: "novo" } }, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: atual }), [])
    assert.ok(verificar({ ...base, excecoes: { "b.ts": { motivo: "x", sha: "velho" } }, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: atual }).some((e) => /b\.ts: o conteudo mudou/.test(e)))
})
test('MUTACAO arquivo vigiado APAGADO exige sha "APAGADO"', () => {
    const atual = (c) => (c === "c.ts" ? null : shaA(c))
    const sem = new Set(["a.ts", "b.ts"])
    assert.ok(verificar({ ...base, vigiadoAncora: A, vigiadoAtual: sem, shaAncora: shaA, shaAtual: atual }).some((e) => /c\.ts: arquivo vigiado foi APAGADO/.test(e)))
    assert.ok(verificar({ ...base, excecoes: { "c.ts": { motivo: "x", sha: "s-c.ts" } }, vigiadoAncora: A, vigiadoAtual: sem, shaAncora: shaA, shaAtual: atual }).length > 0)
    assert.deepEqual(verificar({ ...base, excecoes: { "c.ts": { motivo: "x", sha: "APAGADO" } }, vigiadoAncora: A, vigiadoAtual: sem, shaAncora: shaA, shaAtual: atual }), [])
})
test("MUTACAO excecao que SOBRA reprova (conteudo voltou ao da ancora, ou arquivo nao vigiado) e vai para o relatorio de tirar", () => {
    const d = diagnosticar({ ...base, excecoes: { "a.ts": { motivo: "x", sha: "s-a.ts" }, "z.ts": { motivo: "x", sha: "q" } }, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: shaA })
    assert.ok(d.erros.some((e) => /a\.ts: esta em EXCECOES.*SOBRA/.test(e)))
    assert.ok(d.erros.some((e) => /z\.ts: esta em EXCECOES.*SOBRA/.test(e)))
    assert.deepEqual(Object.keys(d.tirar.EXCECOES).sort(), ["a.ts", "z.ts"])
})
test("MUTACAO arquivo NOVO no vigiado fora de NOVOS_NO_FECHO reprova; listado passa; novo que sobra reprova; o relatorio traz o sha", () => {
    const H = new Set([...A, "n.ts"])
    const atual = (c) => (c === "n.ts" ? "sn" : shaA(c))
    const d = diagnosticar({ ...base, vigiadoAncora: A, vigiadoAtual: H, shaAncora: shaA, shaAtual: atual })
    assert.ok(d.erros.some((e) => /n\.ts: arquivo NOVO/.test(e)))
    assert.deepEqual(d.por.NOVOS_NO_FECHO, { "n.ts": "sn" })
    assert.deepEqual(verificar({ ...base, novos: { "n.ts": { motivo: "x", sha: "sn" } }, vigiadoAncora: A, vigiadoAtual: H, shaAncora: shaA, shaAtual: atual }), [])
    assert.ok(verificar({ ...base, novos: { "n.ts": { motivo: "x", sha: "outro" } }, vigiadoAncora: A, vigiadoAtual: H, shaAncora: shaA, shaAtual: atual }).some((e) => /n\.ts: o conteudo mudou/.test(e)))
    assert.ok(verificar({ ...base, novos: { "n.ts": { motivo: "x", sha: "sn" } }, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: shaA }).some((e) => /n\.ts: esta em NOVOS_NO_FECHO.*SOBRA/.test(e)))
})
test("MUTACAO DADOS_TRAVADOS e TOPO_FORA_DO_FECHO: conteudo diferente do sha reprova, mesmo fora do vigiado", () => {
    const atual = (c) => (c === "files.ts" ? "mexido" : c === "topo.ts" ? "t2" : shaA(c))
    const erros = verificar({ ...base, dados: { "files.ts": { motivo: "x", sha: "original" } }, topo: { "topo.ts": { motivo: "x", sha: "t1" } }, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: atual })
    assert.ok(erros.some((e) => /files\.ts: esta em DADOS_TRAVADOS/.test(e)))
    assert.ok(erros.some((e) => /topo\.ts: esta em TOPO_FORA_DO_FECHO/.test(e)))
    assert.deepEqual(verificar({ ...base, dados: { "files.ts": { motivo: "x", sha: "mexido" } }, vigiadoAncora: A, vigiadoAtual: A, shaAncora: shaA, shaAtual: atual }), [])
})
test("MUTACAO vigiado vazio reprova", () => assert.ok(verificar({ ...base, vigiadoAncora: new Set() }).length > 0))
test("MUTACAO as listas crescidas sem o SHA delas reprovam (EXCECOES, NOVOS_NO_FECHO, DADOS_TRAVADOS)", () => {
    for (const [lista, re] of [
        [EXCECOES, /lista de excecoes mudou/],
        [NOVOS_NO_FECHO, /NOVOS_NO_FECHO mudou/],
        [DADOS_TRAVADOS, /DADOS_TRAVADOS mudaram/]
    ]) {
        lista["x/y.ts"] = { motivo: "x", sha: "s" }
        try {
            assert.ok(
                verificar({ vigiadoAncora: new Set(["a"]) }).some((e) => re.test(e)),
                String(re)
            )
        } finally {
            delete lista["x/y.ts"]
        }
    }
})

// ---------------------------------------------------------------- listas reais

test("as listas reais batem com os SHA travados", () => {
    assert.equal(shaDasExcecoes(), SHA_EXCECOES)
    assert.equal(shaDosNovos(), SHA_NOVOS)
    assert.equal(shaDasTravas(), SHA_TRAVADOS)
    assert.equal(shaDasRaizes(), SHA_RAIZES)
})
test("os sha das listas batem com o conteudo real do HEAD (CRLF -> LF; APAGADO = nao existe no HEAD)", () => {
    for (const lista of [EXCECOES, NOVOS_NO_FECHO, TOPO_FORA_DO_FECHO, DADOS_TRAVADOS])
        for (const [caminho, e] of Object.entries(lista)) {
            const buf = lerLoteBuf("HEAD", [caminho])[caminho]
            if (e.sha === "APAGADO") {
                assert.equal(buf, null, caminho + " devia estar apagado")
                continue
            }
            assert.equal(shaDoConteudo(caminho, buf), e.sha, caminho)
            if (!/\.(woff2?|ttf)$/.test(caminho)) assert.equal(shaDoConteudo(caminho, buf.toString("utf8").replace(/\n/g, "\r\n")), e.sha, caminho + " com CRLF")
        }
})
test("o historico existe e guarda o que saiu (files/shows/backup seguem em DADOS_TRAVADOS)", () => {
    const h = JSON.parse(readFileSync(join(AQUI, "ancora-historico.json"), "utf8"))
    assert.ok(Array.isArray(h.saidas) && h.saidas.length >= 8)
    for (const s of h.saidas) {
        assert.ok(s.lista && s.caminho && s.motivo && s.sha && s.saiu, JSON.stringify(s))
        assert.ok(!(s.caminho in (s.lista === "EXCECOES" ? EXCECOES : NOVOS_NO_FECHO)), s.caminho + " saiu mas continua na lista")
    }
    for (const c of ["src/electron/utils/files.ts", "src/electron/utils/shows.ts", "src/electron/data/backup.ts"]) assert.ok(c in DADOS_TRAVADOS, c)
})
test("fechoDoRef (git cat-file --batch) acha MainOutput e o fecho tem tamanho plausivel", () => {
    const f = fechoDoRef("src/frontend/MainOutput.svelte", "HEAD")
    assert.ok(f.has("src/frontend/MainOutput.svelte") && f.has("src/frontend/stores.ts") && f.size > 300)
})

// ---------------------------------------------------------------- modo arvore x --ref (repositorio de verdade, temporario)

test("MUTACAO modo arvore pega mudanca NAO commitada e arquivo NAO rastreado; --ref HEAD nao ve", () => {
    const dir = mkdtempSync(join(tmpdir(), "ancora-"))
    const g = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    try {
        for (const [c, v] of Object.entries(pagina())) {
            mkdirSync(join(dir, dirname(c)), { recursive: true })
            writeFileSync(join(dir, c), v)
        }
        g("init", "-q")
        g("add", "-A")
        g("-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", "commit", "-q", "-m", "ancora")
        const ancora = g("rev-parse", "HEAD").trim()
        writeFileSync(join(dir, "src/frontend/stores.ts"), "export const mexido = 1") // sem commit
        writeFileSync(join(dir, "src/frontend/MainOutput.svelte"), `<script>import { o } from "./stores"; import "./naoRastreado"</script>`)
        writeFileSync(join(dir, "src/frontend/naoRastreado.ts"), "")
        const arvore = rodarAncora({ ancora, raiz: dir })
        assert.ok(
            arvore.erros.some((e) => /src\/frontend\/stores\.ts: arquivo vigiado mudou/.test(e)),
            arvore.erros.join("\n")
        )
        assert.ok(arvore.erros.some((e) => /naoRastreado\.ts: arquivo NOVO/.test(e)))
        const ref = rodarAncora({ ancora, ref: "HEAD", raiz: dir })
        assert.ok(!ref.erros.some((e) => /src\/frontend\/stores\.ts: arquivo vigiado mudou|naoRastreado/.test(e)))
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
})
