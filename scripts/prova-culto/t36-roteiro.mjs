// Leva J, frente 1 (ROTEIRO): blocos e itens num projeto ligado ao Sirvo. Fumaça contra o Show de dev (CDP, FS_CDP_PORTA) no perfil de prova
// (FS_PERFIL_DIR), 1920x1080. O SIRVO É SIMULADO no processo principal (o mesmo jeito do t36-ordem-sirvo da leva I2): o Electron de dev precisa
// estar aberto com `--inspect=<FS_INSPECT_PORTA>` (padrão 9339); esta fumaça troca o `fetch` do main por um que responde show_cultos / show_rev /
// show_roteiro / show_mover_bloco. Nada sai para a rede. A chave de teste vai para o cofre do PERFIL DE PROVA (salvarChaveSirvo).
// O Sirvo simulado: responde `{ rev }` nas escritas, aplica a ordem nova 500 ms depois (o Sirvo de verdade leva um tempo), e tem o modo RECUSA
// (`__t36r.recusar = true`: 42501 nas escritas).
// NUNCA rodar com o AliançaShow instalado aberto, nem nos dados reais (Documentos\AliancaShow, %APPDATA%\aliancashow).
//   FS_PERFIL_DIR=C:/prova-perfil-j FS_CDP_PORTA=9232 FS_INSPECT_PORTA=9339 node scripts/prova-culto/t36-roteiro.mjs
//   A  o culto do Sirvo vira projeto (blocos A B C D + rodapé)
//   B  botão direito numa música da biblioteca → Adicionar ao roteiro → "Palavra": entra no FIM de Palavra
//   C  Ctrl+K, Enter numa música: o seletor "Adicionar em qual bloco?" abre; ↓ anda; Esc fecha sem mudar nada; Enter põe; Espaço/←/→ não chegam
//      ao telão com o seletor aberto
//   D  arrasto REAL da linha da biblioteca: no cabeçalho do Sirvo (trancado) entra no TOPO; num bloco comum ("Novo bloco") entra no FIM; no
//      espaço vazio recusa com "Solte em cima de um bloco ou de um item."
//   E  Subir/Descer do Sirvo pelo menu: "pedindo ao Sirvo…" até a ordem nova chegar (500 ms depois); no modo recusa, aviso e nada muda
//   F  Copiar bloco / Colar bloco num bloco comum: o bloco e os itens entram de novo, "só no Show"
//   G  o ▶ da biblioteca só toca: o roteiro não muda
//   H  rodada sem falha alta
import { esperar, localizar, clicarEm, abrir, perfilDaProva, tecla } from "./lib.mjs"
import { PORTA } from "./cdp.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const INSPECT = process.env.FS_INSPECT_PORTA || "9339"

async function wsDe(url) {
    const ws = new WebSocket(url)
    await new Promise((r, rej) => (ws.addEventListener("open", r), ws.addEventListener("error", rej)))
    let n = 0
    const pend = new Map()
    const ouvintes = []
    ws.addEventListener("message", (m) => {
        const d = JSON.parse(m.data)
        if (d.id && pend.has(d.id)) (pend.get(d.id)(d), pend.delete(d.id))
        else if (d.method) ouvintes.forEach((f) => f(d))
    })
    const enviar = (method, params = {}) =>
        new Promise((r, rej) => {
            const id = ++n
            const t = setTimeout(() => (pend.delete(id), rej(new Error("CDP sem resposta: " + method))), 30000)
            pend.set(id, (d) => (clearTimeout(t), d.error ? rej(new Error(method + ": " + JSON.stringify(d.error))) : r(d.result)))
            ws.send(JSON.stringify({ id, method, params }))
        })
    return { enviar, ouvir: (f) => ouvintes.push(f), fechar: () => ws.close() }
}

// ---------------------------------------------------------------- o Sirvo simulado no processo principal
const main = await wsDe((await (await fetch(`http://127.0.0.1:${INSPECT}/json/list`)).json())[0].webSocketDebuggerUrl)
const noMain = async (expr) => {
    const r = await main.enviar("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error("main: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text))
    return r.result.value
}
const EV = "t36r-ev"
const agoraIso = (deltaMin = 0) => new Date(Date.now() + deltaMin * 60000).toISOString()
const NOMES = { a: "Abertura", b: "Louvor", c: "Palavra", d: "Avisos" }
await noMain(`(()=>{
  if (globalThis.__t36r) return 1
  const T = globalThis.__t36r = { real: globalThis.fetch, pedidos: [], escritas: [], recusar: false, ultimaEscrita: 0, ordem: ["a","b","c","d"], rev: 1, roteiro: null,
    cultos: [${JSON.stringify({ event_id: EV, titulo: "Culto T36R", comeca_em: agoraIso(30), no_ar: false, encerrado: false, rev: 1 })}] }
  const iso = (min) => new Date(Date.now() + min * 60000).toISOString()
  const NOMES = ${JSON.stringify(NOMES)}
  T.bloco = (k, i) => ({ id: "t36r" + k, ordem: i, titulo: NOMES[k], tipo: "louvor", cor: "#3366ff", estado: "planejado", duracao_min: 10, inicio_previsto: iso(30), fim_previsto: iso(40), concluido_em: null, responsavel: null, nota: null, link: null })
  T.montar = () => {
    T.roteiro = { event_id: "${EV}", titulo: "Culto T36R", rev: T.rev, comeca_em: iso(30), iniciado_em: null, encerrado_em: null, bloco_no_ar: null, fim_previsto: iso(90), fim_planejado: iso(90), blocos: T.ordem.map(T.bloco), mensagem_palco: null, mudancas: [], pode_conduzir: true }
    T.cultos[0].rev = T.rev
  }
  T.montar()
  globalThis.fetch = async (url, op) => {
    const u = String(url)
    if (!/supabase\\.co/.test(u)) return T.real(url, op)
    const f = u.split("/").pop()
    T.pedidos.push(f)
    const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } })
    if (f === "show_cultos") return json(T.cultos)
    if (f === "show_rev") return json({ rev: T.rev, msg_id: null, pode_conduzir: true, agora_servidor: new Date().toISOString() })
    if (f === "show_roteiro") return json({ ...T.roteiro, agora_servidor: new Date().toISOString() })
    if (f === "show_mover_bloco") {
      const agora = Date.now()
      if (agora - T.ultimaEscrita < 500) return json({ code: "XX000", message: "simulado: duas escritas em menos de 500 ms" }, 400)
      T.ultimaEscrita = agora
      const corpo = JSON.parse(op?.body || "{}")
      T.escritas.push(corpo)
      if (T.recusar) return json({ code: "42501", message: "Esta chave não conduz" }, 403)
      const id = String(corpo.p_bloco || "").replace("t36r", "")
      const depois = corpo.p_depois_de ? String(corpo.p_depois_de).replace("t36r", "") : null
      const nova = T.ordem.filter((k) => k !== id)
      nova.splice(depois ? nova.indexOf(depois) + 1 : 0, 0, id)
      // o Sirvo responde já com o rev novo; a ordem nova aparece no show_roteiro 500 ms depois
      const rev = T.rev + 1
      setTimeout(() => { T.ordem = nova; T.rev = rev; T.montar() }, 500)
      return json({ rev })
    }
    if (f === "show_publicar_catalogo") return json({ code: "42501", message: "Esta chave não publica" }, 403)
    if (f.startsWith("show_material")) return json({ code: "42501", message: "Esta chave não baixa" }, 403)
    return json({ code: "XX000", message: "simulado: " + f }, 400)
  }
  return 1 })()`)

// ---------------------------------------------------------------- a janela principal
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados) && !dados.toLowerCase().startsWith(PERFIL.toLowerCase())) throw new Error("recusado: o app não está no perfil de prova: " + dados)
const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((t) => t.type === "page" && t.url.startsWith("http://localhost:3000"))
let p2 = null
for (const t of alvos) {
    const c = await wsDe(t.webSocketDebuggerUrl)
    const r = await c.enviar("Runtime.evaluate", { expression: "!!document.querySelector('[data-regiao=\"topo\"]')", returnByValue: true })
    if (r.result.value) {
        p2 = c
        break
    }
    c.fechar()
}
if (!p2) throw new Error("sessão de arrasto: janela principal não achada")
let arrastoDados = null
p2.ouvir((d) => {
    if (d.method === "Input.dragIntercepted") arrastoDados = d.params.data
})
await p2.enviar("Input.setInterceptDrags", { enabled: true })

const M = `const M=await import(U("utils/aliancaSirvoMontar")); const A=await import(U("utils/aliancaSirvo"));`
const dom = (e) => j.ev(`return ${e}`)
let PID = null
const projetoId = () => j.ev(`${M} return get(M.sirvoMontagem).projetoId || null`)
const nomeDe = `(s)=>s.id.startsWith("sirvo_t36r")?"["+s.id.slice(10)+"]":s.id==="sirvo_fim"?"[fim]":s.type==="section"?"<"+(s.name||"")+">":s.id`
const lista = () => j.ev(`return (get(S.projects)[${JSON.stringify(PID)}]?.shows||[]).map(${nomeDe}).join(" ")`)
const toast = async () => {
    const t = await dom(`get(S.toastMessages).slice(-1)[0]||""`)
    await j.ev(`S.toastMessages.set([]); return 1`)
    return t
}
const cab = (k) => `document.querySelector('[data-acao=lista-roteiro] button.bloco[data-id="${k === "fim" ? "sirvo_fim" : k.startsWith("sec:") ? k.slice(4) : "sirvo_t36r" + k}"]')`
const linhaDoShow = (id) => `document.querySelector('.linha[data-show="${id}"]')`
const seletorAberto = () => dom(`!!document.querySelector('[data-acao=lista-de-blocos]')`)
async function direito(x, y) {
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
    await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 })
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 })
    await esperar(400)
}
const itemDoMenuExpr = (texto) => `[...document.querySelectorAll('.contextMenu div')].reverse().find(d=>d.children.length<4 && d.innerText.trim().startsWith(${JSON.stringify(texto)}))`
async function itemDoMenu(texto, { passar = false } = {}) {
    const a = await localizar(j, itemDoMenuExpr(texto))
    if (!a.ok) throw new Error("item do menu não achado: " + texto + " :: " + a.motivo)
    if (passar) {
        await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y })
        await esperar(500)
    } else {
        await clicarEm(j, a.x, a.y)
        await esperar(600)
    }
}
async function menuEm(expr, ...textos) {
    const a = await localizar(j, expr)
    if (!a.ok) throw new Error("alvo do menu: " + a.motivo)
    await direito(a.x, a.y)
    for (let i = 0; i < textos.length; i++) await itemDoMenu(textos[i], { passar: i < textos.length - 1 })
}
async function arrastar(origem, destino, { fracao = 0.5 } = {}) {
    const a = await localizar(j, origem)
    if (!a.ok) throw new Error("origem do arrasto: " + a.motivo)
    const b = await j.ev(`const e=(${destino}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height*${fracao}}`)
    if (!b) throw new Error("destino do arrasto não existe")
    arrastoDados = null
    await p2.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y })
    await p2.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x: a.x, y: a.y, button: "left", clickCount: 1 })
    for (let i = 1; i <= 8 && !arrastoDados; i++) {
        await p2.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y + i * 4, button: "left", buttons: 1 })
        await esperar(60)
    }
    if (!arrastoDados) {
        await p2.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: a.x, y: a.y + 32, button: "left", clickCount: 1 })
        return false
    }
    await p2.enviar("Input.dispatchDragEvent", { type: "dragEnter", x: b.x, y: b.y, data: arrastoDados })
    for (let i = 0; i < 4; i++) {
        await p2.enviar("Input.dispatchDragEvent", { type: "dragOver", x: b.x, y: b.y, data: arrastoDados })
        await esperar(120)
    }
    await p2.enviar("Input.dispatchDragEvent", { type: "drop", x: b.x, y: b.y, data: arrastoDados })
    await p2.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: 1 })
    await esperar(900)
    return true
}
const passada = () => esperar(3500)

try {
    // ---------- A
    await j.ev(`S.toastMessages.set([]); T.trocarTela("show","segmentado"); ${M} const e=await A.salvarChaveSirvo("sirvo_show_t36rFumacaSimuladaSemRede01"); if(e) throw new Error(e); return 1`)
    for (let t = 0; t < 40 && !PID; t++) {
        await esperar(500)
        PID = await projetoId()
    }
    ok("A1 o Show criou o projeto do culto do Sirvo (simulado)", !!PID, String(PID))
    if (!PID) throw new Error("sem projeto do culto")
    await j.ev(`S.activeProject.set(${JSON.stringify(PID)}); S.activeDrawerTab.set("shows"); await esp(900); return 1`)
    await passada()
    const L0 = "[a] [b] [c] [d] [fim]"
    ok("A2 montado na ordem do Sirvo", (await lista()) === L0, await lista())
    const [X1, X2, X3] = await j.ev(`return Object.keys(get(S.shows)).filter(id=>!get(S.shows)[id].private).slice(0,3)`)
    ok("A3 a biblioteca de prova tem 3 músicas", !!X3, `${X1} ${X2} ${X3}`)

    // ---------- B: submenu
    await j.ev(`S.toastMessages.set([]); return 1`)
    await menuEm(linhaDoShow(X1), "Adicionar ao roteiro", "Palavra")
    ok("B1 Adicionar ao roteiro → Palavra: entra no FIM de Palavra", (await lista()) === `[a] [b] [c] ${X1} [d] [fim]`, await lista())
    ok("B2 o aviso diz o bloco", /entrou em “Palavra”/.test(await toast()))

    // ---------- C: Ctrl+K + seletor
    const L1 = await lista()
    const nomeX2 = await dom(`get(S.shows)[${JSON.stringify(X2)}].name`)
    await tecla(j, "k", { ctrl: true })
    await esperar(400)
    await j.ev(`const c=document.querySelector('.quicksearch input'); c.focus(); return 1`)
    await j.enviar("Input.insertText", { text: nomeX2 })
    await esperar(900)
    await tecla(j, "Enter")
    await esperar(500)
    ok("C1 Enter numa música do Ctrl+K: o Ctrl+K fecha e o seletor abre", (await seletorAberto()) && !(await dom(`!!document.querySelector('.quicksearch')`)))
    const noArAntes = await dom(`JSON.stringify(Object.values(get(S.outputs)).map(o=>o.out?.slide?.index ?? null))`)
    for (const k of [" ", "ArrowRight", "ArrowLeft", "PageDown"]) await tecla(j, k)
    await esperar(300)
    ok("C2 Espaço, → ← PageDown com o seletor aberto não mexem no telão", (await dom(`JSON.stringify(Object.values(get(S.outputs)).map(o=>o.out?.slide?.index ?? null))`)) === noArAntes && (await seletorAberto()))
    await tecla(j, "Escape")
    await esperar(400)
    ok("C3 Esc fecha o seletor na 1ª vez e nada muda", !(await seletorAberto()) && (await lista()) === L1, await lista())
    await tecla(j, "k", { ctrl: true })
    await esperar(400)
    await j.ev(`const c=document.querySelector('.quicksearch input'); c.focus(); return 1`)
    await j.enviar("Input.insertText", { text: nomeX2 })
    await esperar(900)
    await tecla(j, "Enter")
    await esperar(500)
    // nada marcado (culto sem bloco no ar, e mais de um bloco): ↓ marca o primeiro (Abertura)
    await tecla(j, "ArrowDown")
    await tecla(j, "Enter")
    await esperar(600)
    ok("C4 ↓ e Enter: entra no fim de Abertura", (await lista()) === `[a] ${X2} [b] [c] ${X1} [d] [fim]`, await lista())

    // ---------- D: arrasto real da linha da biblioteca
    const foiD1 = await arrastar(linhaDoShow(X3), cab("b"))
    ok("D1 arrasto da música no cabeçalho do Sirvo (trancado): entra no TOPO de Louvor", foiD1 && (await lista()) === `[a] ${X2} [b] ${X3} [c] ${X1} [d] [fim]`, `arrastou=${foiD1} ${await lista()}`)
    // um bloco comum (do operador): Novo bloco pelo botão direito no cabeçalho Avisos (entra depois do bloco Avisos)
    await menuEm(cab("d"), "Novo bloco")
    await esperar(500)
    const SEC = await j.ev(`const l=get(S.projects)[${JSON.stringify(PID)}].shows; return l.find(s=>s.type==="section" && !s.id.startsWith("sirvo_"))?.id || null`)
    ok("D2 Novo bloco criado (comum, do operador)", !!SEC, await lista())
    await j.ev(`S.projects.update(a=>{const l=a[${JSON.stringify(PID)}].shows; const i=l.findIndex(s=>s.id===${JSON.stringify(SEC)}); l.splice(i+1,0,{id:${JSON.stringify(X1)},type:"show"}); return a}); await esp(400); return 1`)
    const antesD3 = await lista()
    const foiD3 = await arrastar(linhaDoShow(X2), cab("sec:" + SEC))
    const depoisD3 = await lista()
    ok("D3 arrasto no cabeçalho COMUM: entra no FIM do bloco (depois do item que já estava)", foiD3 && depoisD3 === antesD3.replace(`${X1} [fim]`, `${X1} ${X2} [fim]`), `arrastou=${foiD3} ${depoisD3}`)
    await j.ev(`S.toastMessages.set([]); return 1`)
    const foiD4 = await arrastar(linhaDoShow(X3), `document.querySelector('[data-acao=lista-roteiro] .dropArea, [data-acao=lista-roteiro]')`, { fracao: 0.97 })
    const tD4 = await toast()
    ok('D4 arrasto no espaço vazio: recusa com "Solte em cima de um bloco ou de um item."', foiD4 && (await lista()) === depoisD3 && tD4 === "Solte em cima de um bloco ou de um item.", `arrastou=${foiD4} aviso=${tD4}`)
    ok("D5 nenhum .cobre/.TriggerBlock preso depois dos arrastos", !(await dom(`!!document.querySelector('[data-acao=lista-roteiro] .TriggerBlock.cobre')`)))

    // ---------- E: Subir/Descer do Sirvo com o Sirvo simulado
    const LE = await lista()
    await menuEm(cab("c"), "Subir no roteiro")
    const pedindo = await dom(`(${cab("c")})?.innerText.includes("pedindo ao Sirvo…")`)
    ok('E1 logo depois do pedido: "pedindo ao Sirvo…" no cabeçalho, e a ordem ainda não mudou', pedindo && (await lista()) === LE, await lista())
    for (let t = 0; t < 20 && (await dom(`(${cab("c")})?.innerText.includes("pedindo ao Sirvo…")`)); t++) await esperar(300)
    const LE2 = await lista()
    ok("E2 a ordem nova chegou: Palavra (com os itens) subiu acima de Louvor; o pedindo acabou", LE2.indexOf("[c]") < LE2.indexOf("[b]") && LE2.indexOf(X1) > LE2.indexOf("[c]") && LE2.indexOf(X1) < LE2.indexOf("[b]"), LE2)
    ok("E3 o Sirvo recebeu UMA escrita (p_bloco t36rc depois de t36ra)", (await noMain(`JSON.stringify(globalThis.__t36r.escritas)`)) === JSON.stringify([{ p_event: EV, p_bloco: "t36rc", p_depois_de: "t36ra" }]) || (await noMain(`globalThis.__t36r.escritas.length`)) === 1, await noMain(`JSON.stringify(globalThis.__t36r.escritas)`))
    await esperar(600)
    await noMain(`globalThis.__t36r.recusar = true; 1`)
    await j.ev(`S.toastMessages.set([]); return 1`)
    await menuEm(cab("c"), "Descer no roteiro")
    await esperar(800)
    const tE4 = await toast()
    ok("E4 modo recusa: aviso do Sirvo e nada muda", (await lista()) === LE2 && /não conduz|não aceitou/i.test(tE4) && !(await dom(`(${cab("c")})?.innerText.includes("pedindo ao Sirvo…")`)), `aviso=${tE4} ${await lista()}`)
    await noMain(`globalThis.__t36r.recusar = false; 1`)

    // ---------- F: copiar e colar bloco
    const antesF = await lista()
    await menuEm(cab("sec:" + SEC), "Copiar bloco")
    await menuEm(cab("sec:" + SEC), "Colar bloco")
    await esperar(800)
    const depoisF = await lista()
    const secs = await j.ev(`return get(S.projects)[${JSON.stringify(PID)}].shows.filter(s=>s.type==="section" && !s.id.startsWith("sirvo_")).length`)
    ok("F1 Colar bloco: o bloco comum e os itens entram de novo (dois blocos do operador)", secs === 2 && depoisF.length > antesF.length, depoisF)
    ok('F2 o bloco colado mostra "só no Show"', (await dom(`document.querySelectorAll('[data-acao=so-no-show]').length`)) >= 2)

    // ---------- G: ▶ da biblioteca só toca
    const antesG = await lista()
    const tocar = await localizar(j, `(${linhaDoShow(X3)}).querySelector('[data-acao=biblioteca-tocar]')`)
    if (tocar.ok) {
        await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: tocar.x, y: tocar.y })
        await esperar(200)
        await clicarEm(j, tocar.x, tocar.y)
        await esperar(900)
    }
    ok("G1 o ▶ da biblioteca não põe no roteiro", tocar.ok && (await lista()) === antesG, `${tocar.ok ? "" : tocar.motivo} ${await lista()}`)
    await j.ev(`S.outputs.update(o=>{Object.values(o).forEach(x=>{ if(x.out) x.out.slide=null }); return o}); return 1`)

    const f = await j.ev(`const F=await import(U("utils/aliancaFalha")); return JSON.stringify(get(F.falhas).map(x=>x.onde||x.id||x))`)
    ok("H rodada sem falha alta", f === "[]", f)
} catch (e) {
    console.log("ERRO", e.stack || e.message)
    falhas.push("erro: " + e.message)
} finally {
    try {
        await p2.enviar("Input.setInterceptDrags", { enabled: false })
        await j.ev(`${M} await A.desconectarSirvo(); return 1`)
    } catch {}
    p2?.fechar()
    main.fechar()
    j.fechar()
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
