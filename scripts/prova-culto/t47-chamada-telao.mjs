// 23/dez/2026: a chamada (Kids, Estacionamento) tem de aparecer NO TELAO com o que foi digitado AGORA. Antes, o telao mostrava o numero da
// chamada anterior (ou "[número]" na primeira): a ordem de mostrar chegava a janela de saida antes do texto novo. O t17 so olhava a tela
// principal e nao pegava. Aqui se le o texto da JANELA DE SAIDA, a cada 40 ms, desde o clique: o texto velho nao pode aparecer nem um quadro.
//   FS_CDP_PORTA=9241 FS_PERFIL_DIR=C:/prova-perfil-f1 node scripts/prova-culto/t47-chamada-telao.mjs
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const t = await abrir("saida")
const sel = (s) => `document.querySelector(${JSON.stringify(s)})`
const chip = (nome) => `[...document.querySelectorAll('[data-acao="chip-chamada"]')].find(b=>b.textContent.trim()===${JSON.stringify(nome)})`
const clicar = async (expr) => {
    const l = await localizar(j, expr)
    if (!l.ok) throw new Error(expr + " :: " + l.motivo)
    await clicarEm(j, l.x, l.y)
    await esperar(300)
}
const RE = "/(Pais da criança|Dono do)[^\\n]*/g"
/** liga o observador da saida: guarda cada texto de chamada que passou pelo telao */
const observar = () => t.avaliar(`clearInterval(window.__t47i); window.__t47=[]; window.__t47i=setInterval(()=>{ for (const x of document.body.innerText.match(${RE})||[]) { const s=x.trim(); if (!window.__t47.includes(s)) window.__t47.push(s) } }, 40); return 1`)
const vistos = () => t.avaliar(`return window.__t47`)
const agora = () => t.avaliar(`return (document.body.innerText.match(${RE})||[]).map(x=>x.trim())`)
const tirar = async () => {
    await clicar(sel('[data-acao="tirar-chamada"]')).catch(() => clicar(`[...document.querySelectorAll('button')].find(b=>/^Tirar/.test(b.innerText.trim())&&b.getClientRects().length)`))
    await esperar(1000)
}
async function chamar(nome, valores, esperado, { enter = false } = {}) {
    await clicar(sel('[data-acao="abrir-chamadas"]'))
    await clicar(chip(nome))
    for (const [i, v] of valores.entries()) {
        await clicar(`document.querySelectorAll('[data-acao="campo-chamada"]')[${i}]`)
        await tecla(j, "a", { ctrl: true })
        await j.enviar("Input.insertText", { text: v })
    }
    await esperar(150)
    await observar()
    if (enter) await tecla(j, "Enter")
    else await clicar(sel('[data-acao="chamar"]'))
    await esperar(1300)
    const v = await vistos()
    const a = await agora()
    ok(`${nome} ${valores.join(" ")}: o telão mostra o que foi digitado, e SÓ isso`, v.length === 1 && v[0].startsWith(esperado) && a.length === 1 && a[0].startsWith(esperado), JSON.stringify({ passou: v, agora: a }))
}

try {
    await j.ev(`S.activePopup.set(null); MODO("culto"); await esp(600); return 1`)
    ok("a janela de saída está aberta", !!(await t.avaliar("return !!document.body")))
    await chamar("Kids", ["41"], "Pais da criança 41,")
    await tirar()
    await chamar("Kids", ["57"], "Pais da criança 57,")
    await tirar()
    await chamar("Kids", ["88"], "Pais da criança 88,", { enter: true })
    await tirar()
    await chamar("Estacionamento", ["Gol prata", "ABC1D23"], "Dono do Gol prata placa ABC1D23,")
    await tirar()
    await chamar("Estacionamento", ["Uno branco", "XYZ9K87"], "Dono do Uno branco placa XYZ9K87,")
    await tirar()
    await chamar("Kids", ["12"], "Pais da criança 12,")
    await tirar()
    // o tempo acabou sozinho (a chamada sai pela propria saida) e chama outra em seguida
    await chamar("Kids", ["13"], "Pais da criança 13,")
    await j.ev(`const O=await import(U("components/helpers/output")); for (const [s,o] of Object.entries(get(S.outputs))) for (const id of o.out?.overlays||[]) O.setOutput("overlays", id, true, s); await esp(1000); return 1`)
    await chamar("Kids", ["14"], "Pais da criança 14,")
    await tirar()
    ok("no fim o telão está sem chamada", (await agora()).length === 0)
} catch (e) {
    ok("sem exceção", false, String(e?.stack || e))
} finally {
    await t.avaliar(`clearInterval(window.__t47i); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT47: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT47: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
