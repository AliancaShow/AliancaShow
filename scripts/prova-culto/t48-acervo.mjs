// Leva 46 (André, 27/dez): midia do Sirvo que entra numa categoria ganha copia na pasta dela no acervo; e a categoria avisa os arquivos novos
// da pasta. Fumaca contra o Show de dev (CDP, FS_CDP_PORTA) no perfil de prova (FS_PERFIL_DIR). Arquivos e pastas SO dentro do perfil de prova.
//   A  mover do Sirvo para a categoria (a mesma funcao do arrastar e do "Mover para"): copia com nome limpo, a categoria usa a copia, o original fica
//   B  Ctrl+Z desfaz a troca sem copiar de novo e sem apagar nada
//   C  arquivos novos: a linha conta, "Trazer" poe na categoria e a linha some (cliques reais)
//   D  "Dispensar" some com a linha e ela nao volta ao reabrir a categoria; tirar da biblioteca tambem nao vira novidade
//   E  sem acervo: nada e copiado, a midia fica na categoria e o aviso diz
//   F  nenhuma falha alta
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const P = perfilDaProva()
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados)) throw new Error("recusado: o app não está no perfil de prova: " + dados)
const dom = (e) => j.ev(`return ${e}`)
const J = JSON.stringify

const acervo = join(P, "acervo-t48")
rmSync(acervo, { recursive: true, force: true })
const eventos = join(acervo, "04 EVENTOS")
for (const p of [join(acervo, "01 FUNDOS"), eventos]) mkdirSync(p, { recursive: true })
const doSirvo = (n) => {
    const p = join(P, "data", "Online", "Sirvo", n + "__a7b9a33a")
    mkdirSync(p, { recursive: true })
    const c = join(p, n + "__9a7affed.png")
    copyFileSync(join(P, "midia", "f1.png"), c)
    return c
}
const S1 = doSirvo("Avisos T48")
const S2 = doSirvo("Outro T48")
const CAT = "t48ev"
const antes = await j.ev(`return { f: get(S.mediaFolders), t: get(S.mediaTags) }`)
await j.ev(`S.mediaFolders.update(a=>({...a, t48a:{name:"Fundos",path:${J(join(acervo, "01 FUNDOS"))}}, t48e:{name:"Eventos",path:${J(eventos)}}}));
S.mediaTags.update(a=>({...a, ${CAT}:{name:"Eventos T48",color:"",aliancaPasta:{fim:"parar",camada:"frente"},aliancaDeDisco:["t48e","t48a"]}})); return 1`)

const abrirCat = async (id) => {
    await j.ev(`S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),enabled:true,activeSubTab:${J(id)}}; return a}); return 1`)
    await esperar(1200)
}
const moverPara = (c) => j.ev(`const M=await import(U("utils/aliancaPastasMidia")); return M.moverArrastados([{path:${J(c)}}], "pasta:${CAT}")`)
const naCat = () => j.ev(`return Object.entries(get(S.media)).filter(([,m])=>m.tags?.includes("${CAT}")).map(([c])=>c.split(/[\\\\/]/).pop()).sort()`)
const avisos = () => j.ev(`const A=await import(U("utils/aliancaAvisos")); return get(A.historicoDeAvisos).map(a=>a.texto)`)
const ate = async (f, ms = 8000) => {
    for (let t = 0; t < ms; t += 200) {
        if (await f()) return true
        await esperar(200)
    }
    return false
}
const linha = () => dom(`document.querySelector('[data-acao=novos-na-pasta]')?.innerText.replace(/\\s+/g," ").trim() || ""`)
const clicar = async (acao) => {
    const a = await localizar(j, `document.querySelector('[data-acao=${acao}]')`)
    if (!a.ok) throw new Error(acao + ": " + a.motivo)
    await clicarEm(j, a.x, a.y)
}

try {
    await abrirCat("pasta:" + CAT)
    // A
    await moverPara(S1)
    const a = await ate(async () => J(await naCat()) === J(["Avisos T48.png"]))
    ok("A1 a categoria usa a cópia, com o nome limpo", a, J(await naCat()))
    ok("A2 a cópia está na pasta da categoria, sem sobra de .part, e o original continua no lugar", J(readdirSync(eventos)) === J(["Avisos T48.png"]) && existsSync(S1), J(readdirSync(eventos)))
    ok(
        "A3 o aviso diz onde guardou",
        (await avisos()).some((t) => /1 cópia guardada no acervo: 04 EVENTOS/.test(t))
    )
    // B
    await j.ev(`const H=await import(U("components/helpers/history")); document.activeElement?.blur?.(); H.undo(); return 1`)
    await esperar(1500)
    ok("B1 Ctrl+Z: o original volta à categoria, nada é copiado de novo nem apagado", J(await naCat()) === J(["Avisos T48__9a7affed.png"]) && J(readdirSync(eventos)) === J(["Avisos T48.png"]), J(await naCat()))
    await j.ev(`const H=await import(U("components/helpers/history")); H.redo(); return 1`)
    await esperar(1000)
    ok("B2 refazer: volta à cópia, sem copiar de novo", J(await naCat()) === J(["Avisos T48.png"]) && readdirSync(eventos).length === 1, J(await naCat()))
    // C
    for (const n of ["novo 1.png", "novo 2.png"]) copyFileSync(join(P, "midia", "f1.png"), join(eventos, n))
    await abrirCat("all")
    await abrirCat("pasta:" + CAT)
    ok("C1 a linha conta os 2 novos (a cópia guardada não é novidade)", await ate(async () => (await linha()).startsWith("2 arquivos novos")), await linha())
    await clicar("novos-trazer")
    ok("C2 Trazer: entram na categoria e a linha some", (await ate(async () => (await linha()) === "")) && (await naCat()).length === 3, J(await naCat()))
    // D
    copyFileSync(join(P, "midia", "f1.png"), join(eventos, "novo 3.png"))
    await j.ev(`const B=await import(U("utils/aliancaBibliotecaMidia")); return B.tirarDaBiblioteca(Object.keys(get(S.media)).filter(c=>/novo 1\\.png$/.test(c)))`)
    await abrirCat("all")
    await abrirCat("pasta:" + CAT)
    ok("D1 só o que chegou agora é novo; o tirado da biblioteca não", await ate(async () => (await linha()).startsWith("1 arquivo novo ")), await linha())
    await clicar("novos-dispensar")
    await esperar(400)
    await abrirCat("all")
    await abrirCat("pasta:" + CAT)
    ok("D2 Dispensar: a linha some e não volta; o arquivo fica na pasta", (await linha()) === "" && existsSync(join(eventos, "novo 3.png")), await linha())
    // E
    await j.ev(`S.mediaFolders.update(a=>{delete a.t48a; delete a.t48e; return a}); return 1`)
    const outros = await j.ev(`return Object.values(get(S.mediaFolders)).filter(f=>f.path&&!f.default).length`)
    const copiasAntes = readdirSync(eventos).length
    await moverPara(S2)
    await esperar(1500)
    if (outros < 2) ok("E sem acervo: nada copiado, a mídia fica na categoria e o aviso diz", readdirSync(eventos).length === copiasAntes && (await naCat()).includes("Outro T48__9a7affed.png") && (await avisos()).some((t) => /Não achei a pasta do acervo/.test(t)), J(await naCat()))
    // F
    const altas = await j.ev(`const F=await import(U("utils/aliancaFalha")); return get(F.falhas).map(f=>f.origem)`)
    ok("F nenhuma falha alta do acervo nem da biblioteca", !altas.some((o) => /acervo|biblioteca/.test(o)), J(altas))
} finally {
    await j.ev(`S.mediaFolders.set(${J(antes.f)}); S.mediaTags.set(${J(antes.t)}); S.media.update(m=>{for(const c of Object.keys(m)) if(/T48|acervo-t48/.test(c)) delete m[c]; return m}); return 1`)
    rmSync(acervo, { recursive: true, force: true })
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join("; ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
