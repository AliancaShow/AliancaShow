// Portao do instalador (Onda 3, "aprovo âncora", André 28/nov): nenhum instalador sai de uma arvore que a ancora nao conferiu.
//
//   npm run instalador                                        portao + selo + npm run build + electron-builder (Windows x64 NSIS) + restaura o index.html
//   node scripts/prova-culto/portao-instalador.mjs            so o portao e o selo (para quem roda o build e o electron-builder na mao)
//   node scripts/prova-culto/portao-instalador.mjs --conferir-selo    o que o gancho beforePack do electron-builder roda
//
// O PORTAO recusa: arvore suja (arquivo rastreado com conteudo diferente do HEAD, apagado, renomeado, ou arquivo nao rastreado e nao
// ignorado), falha da ancora (modo arvore), ou falta das Biblias embutidas (bundled-bibles/ com a ARA e a NVI). Passando, grava o SELO:
// o HEAD conferido, a linha da ancora e o sha de cada .fsb, num arquivo DENTRO da pasta do git (nunca suja a arvore).
//
// O `npm run build` reescreve a linha de script do public/index.html (scripts/preBuild.js/postBuild.js). Por isso o gancho beforePack nao
// exige arvore limpa no sentido do git: confere que o selo e do HEAD atual, que as Biblias sao as do selo, e que nenhum arquivo rastreado
// mudou alem da linha de script do index.html (a mesma normalizacao da ancora).
//
// Fim de linha: "sujo" e conteudo diferente do HEAD com CRLF trocado por LF (o mesmo sha da ancora), nao o que o `git status` diz. O
// public/assets/pdf.worker.min.mjs que o preBuild copia do pdfjs-dist sai com LF e o checkout do Windows (autocrlf) o deixa com CRLF: o
// git as vezes o lista como modificado, mas o conteudo e o mesmo e o portao nao recusa. Nenhum .gitattributes foi mexido.
import { createHash } from "node:crypto"
import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, isAbsolute, join } from "node:path"
import { fileURLToPath } from "node:url"
import { lerLoteBuf, shaDoConteudo } from "./ancora.mjs"

const AQUI = dirname(fileURLToPath(import.meta.url))
const git = (args, cwd) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] })
export const raizDoRepo = (cwd = AQUI) => git(["rev-parse", "--show-toplevel"], cwd).trim()
export const NOME_SELO = "aliancashow-selo-instalador.json"
export const caminhoDoSelo = (raiz) => {
    const p = git(["rev-parse", "--git-path", NOME_SELO], raiz).trim()
    return isAbsolute(p) ? p : join(raiz, p)
}

/** o que esta sujo de verdade: [{ caminho, porque }]. Rastreado so conta se o conteudo normalizado (CRLF->LF; linha do index.html) mudou */
export function arvoreSuja(raiz) {
    const saida = git(["status", "--porcelain=v1", "-z", "-uall", "--no-renames"], raiz)
    const itens = saida.split("\0").filter(Boolean)
    const sujos = []
    const modificados = []
    for (const it of itens) {
        const xy = it.slice(0, 2)
        const caminho = it.slice(3)
        if (xy === "??") sujos.push({ caminho, porque: "nao rastreado" })
        else if (xy.includes("D")) sujos.push({ caminho, porque: "apagado" })
        else if (/[AU]/.test(xy)) sujos.push({ caminho, porque: `estado ${xy.trim()}` })
        else modificados.push(caminho)
    }
    const head = lerLoteBuf("HEAD", modificados, raiz)
    for (const c of modificados) {
        let disco = null
        try {
            disco = readFileSync(join(raiz, c))
        } catch {}
        if (shaDoConteudo(c, disco) !== shaDoConteudo(c, head[c])) sujos.push({ caminho: c, porque: "conteudo diferente do HEAD" })
    }
    return sujos
}

/** as Biblias embutidas: { biblias: [{ nome, bytes, sha256 }], erros } */
export function bibliasEmbutidas(raiz) {
    const pasta = join(raiz, "bundled-bibles")
    const nomes = existsSync(pasta) ? readdirSync(pasta).filter((n) => n.toLowerCase().endsWith(".fsb")) : []
    const biblias = nomes.map((nome) => {
        const b = readFileSync(join(pasta, nome))
        return { nome, bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") }
    })
    const erros = []
    for (const sigla of ["ARA", "NVI"]) if (!biblias.some((b) => new RegExp(`\\b${sigla}\\b`).test(b.nome) && b.bytes > 0)) erros.push(`bundled-bibles/ sem a Biblia ${sigla} (.fsb): copie-a antes de gerar o instalador`)
    return { biblias, erros }
}

/** o portao: { erros, selo } (selo so quando passa) */
export function portao(raiz) {
    const erros = []
    const sujos = arvoreSuja(raiz)
    if (sujos.length) erros.push(`arvore suja (${sujos.length}): commite ou descarte antes do instalador:\n${sujos.map((s) => `      ${s.caminho} (${s.porque})`).join("\n")}`)
    const a = spawnSync(process.execPath, [join(AQUI, "ancora.mjs")], { cwd: raiz, encoding: "utf8" })
    const linhaAncora = (a.stdout || "").trim().split("\n").pop() || ""
    if (a.status !== 0) erros.push(`a ancora reprovou:\n${(a.stderr || a.stdout || "").trim()}`)
    const b = bibliasEmbutidas(raiz)
    erros.push(...b.erros)
    if (erros.length) return { erros }
    const pkg = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"))
    const selo = { head: git(["rev-parse", "HEAD"], raiz).trim(), versao: pkg.version, data: new Date().toISOString(), arvore: "limpa", ancora: linhaAncora, biblias: b.biblias }
    return { erros, selo }
}

/** o que o beforePack confere: o selo existe, e do HEAD atual, as Biblias sao as dele e nada rastreado mudou (fora a linha do index.html) */
export function conferirSelo(raiz) {
    const p = caminhoDoSelo(raiz)
    if (!existsSync(p)) return [`sem selo do portao (${p}): gere o instalador com "npm run instalador" (ou rode scripts/prova-culto/portao-instalador.mjs antes do build)`]
    let selo
    try {
        selo = JSON.parse(readFileSync(p, "utf8"))
    } catch {
        return [`selo ilegivel: ${p}`]
    }
    const erros = []
    const head = git(["rev-parse", "HEAD"], raiz).trim()
    if (selo.head !== head) erros.push(`o selo e do commit ${selo.head} e o HEAD agora e ${head}: rode o portao de novo`)
    const sujos = arvoreSuja(raiz)
    if (sujos.length) erros.push(`a arvore mudou depois do portao (${sujos.length}):\n${sujos.map((s) => `      ${s.caminho} (${s.porque})`).join("\n")}`)
    const b = bibliasEmbutidas(raiz)
    erros.push(...b.erros)
    const chave = (l) => JSON.stringify((l || []).map((x) => [x.nome, x.sha256]).sort())
    if (chave(b.biblias) !== chave(selo.biblias)) erros.push("as Biblias de bundled-bibles/ nao sao as que o portao conferiu: rode o portao de novo")
    return erros
}

/**
 * Revisao do Fable (28/nov): o selo amarra HEAD + arvore, mas `build/` e `public/build/` sao ignorados pelo git. Sem isto, portao ok +
 * esquecer o `npm run build` empacotaria um build VELHO. Os artefatos do build tem de existir e ser mais novos que o selo.
 */
export const ARTEFATOS_DO_BUILD = ["public/build/bundle.js", "build/electron/index.js"]
export function buildDepoisDoSelo(raiz, dataDoSelo, mtime = (p) => statSync(p).mtimeMs) {
    const desde = Date.parse(dataDoSelo || "")
    if (!Number.isFinite(desde)) return ["selo sem data: rode o portao de novo"]
    const erros = []
    for (const a of ARTEFATOS_DO_BUILD) {
        let m
        try {
            m = mtime(join(raiz, a))
        } catch {
            erros.push(`${a} nao existe: rode o "npm run build" depois do portao`)
            continue
        }
        if (m < desde) erros.push(`${a} e anterior ao selo (build velho): rode o "npm run build" depois do portao`)
    }
    return erros
}

const sh = (cmd, raiz) => spawnSync(cmd, { cwd: raiz, stdio: "inherit", shell: true }).status

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const raiz = raizDoRepo()
    const args = process.argv.slice(2)
    if (args.includes("--conferir-selo")) {
        const erros = conferirSelo(raiz)
        if (!erros.length) erros.push(...buildDepoisDoSelo(raiz, JSON.parse(readFileSync(caminhoDoSelo(raiz), "utf8")).data))
        if (erros.length) {
            console.error(`PORTAO (beforePack): instalador RECUSADO\n${erros.map((e) => "  - " + e).join("\n")}`)
            process.exit(1)
        }
        console.log("PORTAO (beforePack): selo confere com o HEAD, a arvore e as Biblias")
        process.exit(0)
    }
    const { erros, selo } = portao(raiz)
    if (erros.length) {
        console.error(`PORTAO: instalador RECUSADO\n${erros.map((e) => "  - " + e).join("\n")}`)
        process.exit(1)
    }
    writeFileSync(caminhoDoSelo(raiz), JSON.stringify(selo, null, 4) + "\n")
    console.log(`PORTAO: ok, selo gravado (HEAD ${selo.head.slice(0, 7)}, versao ${selo.versao}; ${selo.ancora}; Biblias: ${selo.biblias.map((b) => b.nome).join(", ")})`)
    if (!args.includes("--instalador")) {
        console.log("  proximo: npm run build && npx electron-builder --config config/building/electron-builder.yaml --win nsis --x64 --publish never && git checkout -- public/index.html")
        process.exit(0)
    }
    let status = sh("npm run build", raiz)
    if (status === 0) status = sh("npx electron-builder --config config/building/electron-builder.yaml --win nsis --x64 --publish never", raiz)
    // o build deixou a linha de producao no index.html; volta a de desenvolvimento (so se a unica diferenca for essa linha)
    const idx = "public/index.html"
    const disco = existsSync(join(raiz, idx)) ? readFileSync(join(raiz, idx)) : null
    const head = lerLoteBuf("HEAD", [idx], raiz)[idx]
    if (disco && head && !disco.equals(head) && shaDoConteudo(idx, disco) === shaDoConteudo(idx, head)) git(["checkout", "--", idx], raiz)
    if (status !== 0) {
        console.error(`PORTAO: o build ou o electron-builder falhou (saida ${status})`)
        process.exit(status || 1)
    }
    console.log("PORTAO: instalador pronto (dist/)")
}
