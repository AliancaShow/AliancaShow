// O portao do instalador tambem morde: arvore suja, Biblia faltando e selo de outro commit recusam; fim de linha e a linha de script do
// index.html (que o npm run build reescreve) nao recusam.
//   node --test scripts/prova-culto/portao-instalador.test.mjs
import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { arvoreSuja, bibliasEmbutidas, buildDepoisDoSelo, caminhoDoSelo, conferirSelo } from "./portao-instalador.mjs"

const INDEX = `<html><head>\n<link rel="stylesheet" href="./global.css" />\n<script type="module" src="/src/frontend/main.ts"></script>\n</head></html>\n`
function repo() {
    const dir = mkdtempSync(join(tmpdir(), "portao-"))
    const g = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    const escrever = (c, v) => {
        mkdirSync(join(dir, dirname(c)), { recursive: true })
        writeFileSync(join(dir, c), v)
    }
    escrever("public/index.html", INDEX)
    escrever("public/assets/pdf.worker.min.mjs", "linha1\nlinha2\n")
    escrever("src/a.ts", "export const a = 1\n")
    escrever(".gitignore", "bundled-bibles/*.fsb\n/build/\n")
    escrever("package.json", `{"version":"1.0.0"}`)
    g("init", "-q")
    g("config", "core.autocrlf", "false")
    g("add", "-A")
    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "base")
    return { dir, g, escrever, fim: () => rmSync(dir, { recursive: true, force: true }) }
}

test("fim de linha (pdf.worker com CRLF) e a linha de producao do index.html NAO sujam; ignorado (build/) nao conta", () => {
    const r = repo()
    try {
        r.escrever("public/assets/pdf.worker.min.mjs", "linha1\r\nlinha2\r\n")
        r.escrever("public/index.html", INDEX.replace('<script type="module" src="/src/frontend/main.ts"></script>', '<script type="module" crossorigin src="./build/bundle.js"></script><link rel="stylesheet" href="./build/bundle.css">'))
        r.escrever("build/bundle.js", "x")
        assert.deepEqual(arvoreSuja(r.dir), [])
    } finally {
        r.fim()
    }
})
test("MUTACAO conteudo mudado, arquivo nao rastreado e arquivo apagado sujam", () => {
    const r = repo()
    try {
        r.escrever("src/a.ts", "export const a = 2\n")
        r.escrever("src/novo.ts", "")
        rmSync(join(r.dir, "package.json"))
        const s = arvoreSuja(r.dir)
            .map((x) => x.caminho)
            .sort()
        assert.deepEqual(s, ["package.json", "src/a.ts", "src/novo.ts"])
    } finally {
        r.fim()
    }
})
test("MUTACAO Biblia faltando recusa; ARA e NVI presentes passam", () => {
    const r = repo()
    try {
        assert.equal(bibliasEmbutidas(r.dir).erros.length, 2)
        r.escrever("bundled-bibles/Almeida Revista e Atualizada 1993 (ARA).fsb", "ara")
        assert.equal(bibliasEmbutidas(r.dir).erros.length, 1)
        r.escrever("bundled-bibles/Nova Versao Internacional (NVI).fsb", "nvi")
        assert.deepEqual(bibliasEmbutidas(r.dir).erros, [])
        assert.deepEqual(arvoreSuja(r.dir), []) // .fsb e ignorado pelo git
    } finally {
        r.fim()
    }
})
test("MUTACAO selo: ausente, de outro commit, Biblia trocada ou arvore mexida depois recusam; o selo certo passa", () => {
    const r = repo()
    try {
        r.escrever("bundled-bibles/X (ARA).fsb", "ara")
        r.escrever("bundled-bibles/X (NVI).fsb", "nvi")
        assert.ok(conferirSelo(r.dir).some((e) => /sem selo/.test(e)))
        const head = r.g("rev-parse", "HEAD").trim()
        const b = bibliasEmbutidas(r.dir).biblias
        writeFileSync(caminhoDoSelo(r.dir), JSON.stringify({ head, biblias: b }))
        assert.deepEqual(conferirSelo(r.dir), [])
        writeFileSync(caminhoDoSelo(r.dir), JSON.stringify({ head: "0".repeat(40), biblias: b }))
        assert.ok(conferirSelo(r.dir).some((e) => /o selo e do commit/.test(e)))
        writeFileSync(caminhoDoSelo(r.dir), JSON.stringify({ head, biblias: b }))
        r.escrever("bundled-bibles/X (NVI).fsb", "outra")
        assert.ok(conferirSelo(r.dir).some((e) => /nao sao as que o portao conferiu/.test(e)))
        r.escrever("bundled-bibles/X (NVI).fsb", "nvi")
        r.escrever("src/a.ts", "mexido depois do portao\n")
        assert.ok(conferirSelo(r.dir).some((e) => /a arvore mudou depois do portao/.test(e)))
    } finally {
        r.fim()
    }
})

test("revisao do Fable (28/nov): o beforePack recusa build velho ou ausente (o selo nao cobre build/ nem public/build/)", () => {
    const selo = "2026-11-28T12:00:00.000Z"
    const t = Date.parse(selo)
    assert.deepEqual(buildDepoisDoSelo("R", selo, () => t + 1000), [])
    assert.equal(buildDepoisDoSelo("R", selo, () => t - 1000).length, 2)
    assert.equal(buildDepoisDoSelo("R", selo, () => { throw new Error("ENOENT") }).filter((e) => /nao existe/.test(e)).length, 2)
    assert.equal(buildDepoisDoSelo("R", "", () => t).length, 1)
})
