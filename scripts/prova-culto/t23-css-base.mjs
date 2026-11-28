// Revisao 27/nov ("aprovo css-base"): a pele Luz saiu do global.css para public/luz.css. Prova em execucao, contra o Show de dev (CDP):
//   - a janela PRINCIPAL carrega luz.css uma vez, logo depois do global.css, com regras lidas, data-tema=luz e os tokens resolvidos;
//   - a janela de SAIDA carrega so o global.css: sem luz.css, sem data-tema, sem token --luz-, e nenhuma regra da pele nas folhas dela.
//   FS_PERFIL_DIR=C:/perfil-teste-igreja node scripts/prova-culto/t23-css-base.mjs
import { janela } from "./cdp.mjs"
import { abrir, esperar, perfilDaProva } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
perfilDaProva()
const j = await abrir("principal")

const folhas = `return [...document.styleSheets].map(s=>{let n=0; try{n=s.cssRules.length}catch(e){n=-1} return {href:(s.href||"").split("/").pop(), n, luz: (()=>{try{return [...s.cssRules].some(r=>/data-tema="luz"/.test(r.cssText))}catch(e){return false}})()}})`
const p = await j.ev(`
    const links=[...document.head.querySelectorAll('link[rel=stylesheet]')].map(l=>(l.getAttribute("href")||"")+(l.id?"#"+l.id:""))
    const cs=getComputedStyle(document.body)
    ${folhas.replace("return ", "const fs=")}
    return { links, tema: document.body.dataset.tema||"", token: cs.getPropertyValue("--luz-trava").trim(), fonte: cs.fontFamily, fs }`)
const iG = p.links.findIndex((l) => l.startsWith("./global.css"))
const iL = p.links.findIndex((l) => l.startsWith("./luz.css"))
ok("principal: luz.css entra logo depois do global.css", iG >= 0 && iL === iG + 1, p.links.join(" , "))
ok("principal: luz.css uma vez so", p.links.filter((l) => l.startsWith("./luz.css")).length === 1)
ok("principal: as regras do luz.css foram lidas", (p.fs.find((f) => f.href === "luz.css")?.n || 0) > 100, JSON.stringify(p.fs.find((f) => f.href === "luz.css")))
ok("principal: data-tema=luz e token da pele resolvido", p.tema === "luz" && !!p.token, `${p.tema} ${p.token}`)
ok("principal: global.css sem regra da pele", p.fs.find((f) => f.href === "global.css")?.luz === false)

let s = null
try {
    s = await janela("saida")
} catch {
    await j.ev(`S.outputDisplay.set(true); await esp(2500); return 1`)
    await esperar(1500)
    s = await janela("saida")
}
const o = await s.avaliar(`
    const links=[...document.head.querySelectorAll('link[rel=stylesheet]')].map(l=>l.getAttribute("href")||"")
    const cs=getComputedStyle(document.body)
    ${folhas.replace("return ", "const fs=")}
    return { links, tema: document.body.dataset.tema||"", token: cs.getPropertyValue("--luz-trava").trim(), fs }`)
ok("saida: so o global.css, sem luz.css", o.links.includes("./global.css") && !o.links.some((l) => l.includes("luz.css")), o.links.join(" , "))
ok("saida: sem data-tema e sem token da pele", !o.tema && !o.token, `${o.tema}|${o.token}`)
ok("saida: nenhuma folha com regra da pele", !o.fs.some((f) => f.luz), JSON.stringify(o.fs.filter((f) => f.luz)))

console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\ntudo ok")
process.exit(falhas.length ? 1 : 0)
