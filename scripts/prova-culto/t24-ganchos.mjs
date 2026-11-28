// Onda 3 (cortes C3-C6): a janela principal registra TODOS os ganchos na partida; nenhuma janela chamou gancho sem registro.
// Rode depois de usar o app (ex.: depois da prova do Culto ou da t21). Contra o Show de dev (CDP).
//   FS_PERFIL_DIR=<perfil de teste> node scripts/prova-culto/t24-ganchos.mjs
import { readFileSync } from "node:fs"
import { janela } from "./cdp.mjs"
import { abrir, perfilDaProva, PRE } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
perfilDaProva()
// o numero exato de ganchos declarados (o tipo Ganchos em aliancaGanchos.ts): todos tem de estar registrados
const fonte = readFileSync(new URL("../../src/frontend/utils/aliancaGanchos.ts", import.meta.url), "utf8")
const declarados = fonte.slice(fonte.indexOf("export type Ganchos = {"), fonte.indexOf("export type NomeDoGancho")).split(": typeof ").length - 1
const j = await abrir("principal")
const p = await j.ev(`const G=await import(U("utils/aliancaGanchos")); const F=await import(U("utils/aliancaFalha"));
    return { reg: G.ganchosRegistrados(), falhas: get(F.falhas).map(f=>f.origem).filter(o=>o.startsWith("gancho")) }`)
ok("principal: todos os " + declarados + " ganchos declarados registrados na partida", declarados > 20 && p.reg.length === declarados, p.reg.length + ": " + p.reg.join(", "))
ok("principal: nenhum gancho sem registro ou duplo", p.falhas.length === 0, p.falhas.join(", "))
try {
    const s = await janela("saida")
    const o = await s.avaliar(PRE + `const F=await import(U("utils/aliancaFalha")); return get(F.falhas).map(f=>f.origem).filter(o=>o.startsWith("gancho"))`)
    ok("saida: nenhum gancho chamado (sem registro)", o.length === 0, o.join(", "))
} catch (e) {
    ok("saida: janela achada", false, String(e?.message || e))
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\ntudo ok")
process.exit(falhas.length ? 1 : 0)
