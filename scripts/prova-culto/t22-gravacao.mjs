// Revisao 27/nov ("aprovo dados-atomicos"): a musica e gravada por temporario + rename (nao sobra temporario na pasta) e um arquivo que ja
// guarda OUTRA musica nunca e sobrescrito; a recusa vira ERRO na linha de avisos. Contra o Show de dev (CDP), perfil de teste.
//   FS_PERFIL_DIR=C:/perfil-teste-igreja node scripts/prova-culto/t22-gravacao.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, esperar, perfilDaProva } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
perfilDaProva()
const j = await abrir("principal", { buffer: true })

const pastaShows = String(await j.ev(`return get(S.dataPath) || ""`)) + "/Shows"
ok("pasta de shows do perfil de teste", existsSync(pastaShows) && /perfil-teste|prova-perfil/i.test(pastaShows), pastaShows)
const NOME = "T22 Gravacao Atomica"
const arquivo = join(pastaShows, NOME + ".show")
const idNoArquivo = () => (existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8"))[0] : null)
const temporarios = () => readdirSync(pastaShows).filter((n) => n.startsWith("~aliancashow-gravando-"))
const show = (nome, texto) => ({ name: nome, category: null, settings: {}, timestamps: { created: Date.now(), modified: Date.now(), used: null }, meta: {}, slides: { s1: { group: "Verso", color: null, settings: {}, notes: "", items: [{ type: "text", lines: [{ align: "", text: [{ value: texto, style: "" }] }] }] } }, layouts: { l1: { name: "", notes: "", slides: [{ id: "s1" }] } }, media: {} })
const gravar = (dados) => j.ev(`window.api.send("MAIN", { channel: "SAVE_SHOW_FILE", data: ${JSON.stringify(dados)} }); await esp(700); return 1`)

try {
    if (existsSync(arquivo)) await gravar({ id: idNoArquivo(), apagarNome: NOME })
    await gravar({ id: "t22-a", show: show(NOME, "primeira") })
    ok("grava a musica nova", idNoArquivo() === "t22-a")
    await gravar({ id: "t22-a", show: show(NOME, "segunda") })
    ok("regrava a mesma musica (mesmo id)", readFileSync(arquivo, "utf8").includes("segunda"))
    ok("nenhum temporario ficou na pasta", temporarios().length === 0, temporarios().join(", "))

    const antes = await j.ev(`const A=await import(U("utils/aliancaAvisos")); return get(A.historicoDeAvisos).length`)
    await gravar({ id: "t22-b", show: show(NOME.toLowerCase(), "de outra musica") })
    ok("NAO sobrescreve o arquivo de outra musica (mesmo nome, outra caixa)", idNoArquivo() === "t22-a" && readFileSync(arquivo, "utf8").includes("segunda"))
    await esperar(500)
    const aviso = await j.ev(`const A=await import(U("utils/aliancaAvisos")); const h=get(A.historicoDeAvisos); return h.slice(0,h.length-${antes}).map(a=>a.nivel+": "+a.texto).join(" | ")`)
    ok("a recusa vira ERRO na linha de avisos", /erro: .*Não salvei.*outra música/.test(aviso), aviso)
} finally {
    await gravar({ id: "t22-a", apagarNome: NOME })
    ok("limpeza: o arquivo de prova saiu", !existsSync(arquivo))
    console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\ntudo ok")
    process.exit(falhas.length ? 1 : 0)
}
