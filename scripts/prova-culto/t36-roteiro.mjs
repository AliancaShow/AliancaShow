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
//   F  Copiar bloco → "Colar depois deste bloco" num bloco comum e "Colar bloco no fim do roteiro" no rodapé: o bloco e os itens entram de novo
//   G  o ▶ da biblioteca só toca: o roteiro não muda
//   I  (revisão M6) Delete/Backspace e Enter segurado com o seletor aberto; Ctrl+V/Ctrl+D com e sem seleção e com seleção velha (NB2);
//      arrasto REAL do cabeçalho do Sirvo; arrasto do cabeçalho cancelado e depois uma música (G2: nenhuma escrita); "Adicionar no culto
//      atual" (E4) pergunta o bloco; Várias mostra os blocos; Juntar fotos cancelado não cria nada; culto AO VIVO: o seletor marca o bloco no ar
//   H  rodada sem falha alta
// (revisão M6) Ainda fora daqui: a Bíblia NO AR com o seletor aberto (coberta pela guarda de fonte aliancaSeletorGuarda.test.ts) e a Bíblia
// colada em outro culto com 2× Ctrl+Z (precisa de um segundo culto do Sirvo simulado).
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
    const r = await main.enviar("Runtime.evaluate", {
        expression: expr,
        returnByValue: true,
        awaitPromise: true
    })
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
await j.enviar("Emulation.setDeviceMetricsOverride", {
    width: 1920,
    height: 1080,
    deviceScaleFactor: 1,
    mobile: false
})
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados) && !dados.toLowerCase().startsWith(PERFIL.toLowerCase())) throw new Error("recusado: o app não está no perfil de prova: " + dados)
const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((t) => t.type === "page" && t.url.startsWith("http://localhost:3000"))
let p2 = null
for (const t of alvos) {
    const c = await wsDe(t.webSocketDebuggerUrl)
    const r = await c.enviar("Runtime.evaluate", {
        expression: "!!document.querySelector('[data-regiao=\"topo\"]')",
        returnByValue: true
    })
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
// desde 23/nov o Toast.svelte esvazia o toastMessages na hora e passa cada mensagem para a linha de avisos (aliancaAvisos): o aviso mais novo e o
// primeiro do historico
const toast = async () => {
    await esperar(300)
    return j.ev(`const A=await import(U("utils/aliancaAvisos")); const t=get(A.historicoDeAvisos)[0]?.texto||""; A._zerarAvisos(); return t`)
}
const cab = (k) => `document.querySelector('[data-acao=lista-roteiro] button.bloco[data-id="${k === "fim" ? "sirvo_fim" : k.startsWith("sec:") ? k.slice(4) : "sirvo_t36r" + k}"]')`
const linhaDoShow = (id) => `document.querySelector('.linha[data-show="${id}"]')`
const seletorAberto = () => dom(`!!document.querySelector('[data-acao=lista-de-blocos]')`)
async function direito(x, y) {
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
    await j.enviar("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x,
        y,
        button: "right",
        clickCount: 1
    })
    await j.enviar("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x,
        y,
        button: "right",
        clickCount: 1
    })
    await esperar(400)
}
const itemDoMenuExpr = (texto) => `[...document.querySelectorAll('.contextMenu div')].reverse().find(d=>d.children.length<4 && d.innerText.trim().startsWith(${JSON.stringify(texto)}))`
async function itemDoMenu(texto, { passar = false } = {}) {
    const a = await localizar(j, itemDoMenuExpr(texto))
    if (!a.ok) throw new Error("item do menu não achado: " + texto + " :: " + a.motivo)
    if (passar) {
        await j.enviar("Input.dispatchMouseEvent", {
            type: "mouseMoved",
            x: a.x,
            y: a.y
        })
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
    await p2.enviar("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: a.x,
        y: a.y
    })
    await p2.enviar("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: a.x,
        y: a.y,
        button: "left",
        clickCount: 1
    })
    for (let i = 1; i <= 8 && !arrastoDados; i++) {
        await p2.enviar("Input.dispatchMouseEvent", {
            type: "mouseMoved",
            x: a.x,
            y: a.y + i * 4,
            button: "left",
            buttons: 1
        })
        await esperar(60)
    }
    if (!arrastoDados) {
        await p2.enviar("Input.dispatchMouseEvent", {
            type: "mouseReleased",
            x: a.x,
            y: a.y + 32,
            button: "left",
            clickCount: 1
        })
        return false
    }
    await p2.enviar("Input.dispatchDragEvent", {
        type: "dragEnter",
        x: b.x,
        y: b.y,
        data: arrastoDados
    })
    for (let i = 0; i < 4; i++) {
        await p2.enviar("Input.dispatchDragEvent", {
            type: "dragOver",
            x: b.x,
            y: b.y,
            data: arrastoDados
        })
        await esperar(120)
    }
    await p2.enviar("Input.dispatchDragEvent", {
        type: "drop",
        x: b.x,
        y: b.y,
        data: arrastoDados
    })
    await p2.enviar("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: b.x,
        y: b.y,
        button: "left",
        clickCount: 1
    })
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
    // revisão M6: C2 só prova algo com o telão MOSTRANDO um slide (antes comparava null com null)
    await j.ev(`const SS=await import(U("components/helpers/setShow")); await SS.loadShows([${JSON.stringify(X1)}]); const sc=get(S.showsCache)[${JSON.stringify(X1)}]; S.outputs.update(o=>{Object.values(o).forEach(x=>{ if(x.stageOutput) return; x.out=x.out||{}; x.out.slide={id:${JSON.stringify(X1)}, layout: sc?.settings?.activeLayout, index:1} }); return o}); await esp(300); return 1`)
    const noArAntes = await dom(`JSON.stringify(Object.values(get(S.outputs)).map(o=>o.out?.slide?.index ?? null))`)
    ok("C2a há um slide no ar antes das teclas", /1/.test(noArAntes), noArAntes)
    for (const k of [" ", "ArrowRight", "ArrowLeft", "PageDown"]) await tecla(j, k)
    await esperar(300)
    ok("C2 Espaço, → ← PageDown com o seletor aberto não mexem no slide no ar", (await dom(`JSON.stringify(Object.values(get(S.outputs)).map(o=>o.out?.slide?.index ?? null))`)) === noArAntes && (await seletorAberto()))
    await j.ev(`S.outputs.update(o=>{Object.values(o).forEach(x=>{ if(x.out) x.out.slide=null }); return o}); return 1`)
    await tecla(j, "Escape")
    await esperar(400)
    ok("C3 Esc fecha o seletor na 1ª vez e nada muda", !(await seletorAberto()) && (await lista()) === L1, await lista())
    await tecla(j, "k", { ctrl: true })
    await esperar(400)
    await j.ev(`const c=document.querySelector('.quicksearch input'); c.focus(); return 1`)
    await j.enviar("Input.insertText", { text: nomeX2 })
    await esperar(900)
    await tecla(j, "Enter")
    // o Ctrl+K segura qualquer Enter por 600 ms depois de executar (ESPERA_POS_FECHAR_MS, aliancaSpotlightLogica.ts): o Enter da escolha vem depois
    await esperar(800)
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
    // revisão M6: o primeiro item do bloco comum entra por gesto real (arrasto), não por S.projects.update
    const antesD2b = await lista()
    const foiD2b = await arrastar(linhaDoShow(X1), cab("sec:" + SEC))
    ok("D2b arrasto no bloco comum vazio: o item entra nele", foiD2b && (await lista()) === antesD2b.replace(" [fim]", ` ${X1} [fim]`), `arrastou=${foiD2b} ${await lista()}`)
    const antesD3 = await lista()
    const foiD3 = await arrastar(linhaDoShow(X2), cab("sec:" + SEC))
    const depoisD3 = await lista()
    ok("D3 arrasto no cabeçalho COMUM: entra no FIM do bloco (depois do item que já estava)", foiD3 && depoisD3 === antesD3.replace(`${X1} [fim]`, `${X1} ${X2} [fim]`), `arrastou=${foiD3} ${depoisD3}`)
    await j.ev(`S.toastMessages.set([]); return 1`)
    const foiD4 = await arrastar(linhaDoShow(X3), `document.querySelector('[data-acao=lista-roteiro] .dropArea, [data-acao=lista-roteiro]')`, { fracao: 0.97 })
    const tD4 = await toast()
    ok('D4 arrasto no espaço vazio: recusa com "Solte em cima de um bloco ou de um item."', foiD4 && (await lista()) === depoisD3 && tD4 === "Solte em cima de um bloco ou de um item.", `arrastou=${foiD4} aviso=${tD4}`)
    ok("D5 nenhum .cobre/.TriggerBlock preso depois dos arrastos", !(await dom(`!!document.querySelector('[data-acao=lista-roteiro] .TriggerBlock.cobre')`)))

    // ---------- K (leva 45): o bloco criado à mão se arrasta inteiro; o conteúdo dos outros blocos não troca de dono; nada vai ao Sirvo
    const antesK = await lista()
    const escritasK = await noMain(`globalThis.__t36r.escritas.length`)
    const doBloco = antesK.slice(antesK.indexOf("[d]") + 3, antesK.indexOf("[fim]")).trim()
    const foiK1 = await arrastar(cab("sec:" + SEC), cab("a"))
    ok("K1 solto em cima do primeiro bloco: vai para o começo, com os itens dele, e o resto fica como estava", foiK1 && (await lista()) === `${doBloco} ${antesK.replace(" " + doBloco, "")}`, `arrastou=${foiK1} ${await lista()}`)
    const linhaNoRoteiro = (id) => `[...document.querySelectorAll('[data-acao=lista-roteiro] button.item[data-id="${id}"]')].pop()`
    const foiK2 = await arrastar(cab("sec:" + SEC), linhaNoRoteiro(X3))
    ok("K2 solto em cima de uma música do Louvor: vai para depois do Louvor, nunca para dentro", foiK2 && (await lista()).includes(`${X3} ${doBloco} [c]`), `arrastou=${foiK2} ${await lista()}`)
    const foiK3 = await arrastar(cab("sec:" + SEC), cab("fim"))
    ok("K3 solto em Fora do roteiro: fica logo antes dele (de volta ao lugar)", foiK3 && (await lista()) === antesK, `arrastou=${foiK3} ${await lista()}`)
    ok("K4 o Sirvo não recebeu escrita nenhuma", (await noMain(`globalThis.__t36r.escritas.length`)) === escritasK)

    // ---------- E: Subir/Descer do Sirvo com o Sirvo simulado
    const LE = await lista()
    await menuEm(cab("c"), "Subir no roteiro")
    const pedindo = await dom(`(${cab("c")})?.innerText.includes("pedindo ao Sirvo…")`)
    ok('E1 logo depois do pedido: "pedindo ao Sirvo…" no cabeçalho, e a ordem ainda não mudou', pedindo && (await lista()) === LE, await lista())
    for (let t = 0; t < 20 && (await dom(`(${cab("c")})?.innerText.includes("pedindo ao Sirvo…")`)); t++) await esperar(300)
    const LE2 = await lista()
    ok("E2 a ordem nova chegou: Palavra (com os itens) subiu acima de Louvor; o pedindo acabou", LE2.indexOf("[c]") < LE2.indexOf("[b]") && LE2.indexOf(X1) > LE2.indexOf("[c]") && LE2.indexOf(X1) < LE2.indexOf("[b]"), LE2)
    // o contrato do show_mover_bloco (o do painel Conduzir, anterior a leva J) e { p_bloco, p_depois_de }; o main junta a p_chave. Sem p_event.
    ok("E3 o Sirvo recebeu UMA escrita (p_bloco t36rc depois de t36ra)", (await noMain(`JSON.stringify(globalThis.__t36r.escritas.map(e=>({p_bloco:e.p_bloco, p_depois_de:e.p_depois_de})))`)) === JSON.stringify([{ p_bloco: "t36rc", p_depois_de: "t36ra" }]), await noMain(`JSON.stringify(globalThis.__t36r.escritas)`))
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
    const secsDe = () => j.ev(`return get(S.projects)[${JSON.stringify(PID)}].shows.filter(s=>s.type==="section" && !s.id.startsWith("sirvo_")).length`)
    const itensDoSec = antesF.slice(antesF.indexOf("<"), antesF.indexOf("[fim]")).trim()
    await menuEm(cab("sec:" + SEC), "Copiar bloco")
    await menuEm(cab("sec:" + SEC), "Colar depois deste bloco")
    await esperar(800)
    const depoisF = await lista()
    ok("F1 Colar depois deste bloco: o bloco comum e os itens entram logo depois dele", (await secsDe()) === 2 && depoisF === antesF.replace("[fim]", itensDoSec + " [fim]"), depoisF)
    ok('F2 o bloco colado mostra "só no Show"', (await dom(`document.querySelectorAll('[data-acao=so-no-show]').length`)) >= 2)
    await menuEm(cab("fim"), "Colar bloco no fim do roteiro")
    await esperar(800)
    const depoisF3 = await lista()
    ok("F3 Colar bloco no fim do roteiro (rodapé): entra antes do rodapé", (await secsDe()) === 3 && depoisF3 === depoisF.replace("[fim]", itensDoSec + " [fim]"), depoisF3)

    // ---------- G: ▶ da biblioteca só toca
    const antesG = await lista()
    // o ▶ so fica visivel com o mouse em cima da linha (.linha:hover .tocar, AliancaShowsLista.svelte): passa o mouse na linha antes de procurar
    {
        const l = await localizar(j, linhaDoShow(X3))
        if (l.ok) await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: l.x, y: l.y })
        await esperar(250)
    }
    const tocar = await localizar(j, `(${linhaDoShow(X3)}).querySelector('[data-acao=biblioteca-tocar]')`)
    if (tocar.ok) {
        await j.enviar("Input.dispatchMouseEvent", {
            type: "mouseMoved",
            x: tocar.x,
            y: tocar.y
        })
        await esperar(200)
        await clicarEm(j, tocar.x, tocar.y)
        await esperar(900)
    }
    ok("G1 o ▶ da biblioteca não põe no roteiro", tocar.ok && (await lista()) === antesG, `${tocar.ok ? "" : tocar.motivo} ${await lista()}`)
    await j.ev(`S.outputs.update(o=>{Object.values(o).forEach(x=>{ if(x.out) x.out.slide=null }); return o}); return 1`)

    // ---------- I: revisão M6
    const abrirSeletorCom = async (nome) => {
        await tecla(j, "k", { ctrl: true })
        await esperar(400)
        await j.ev(`const c=document.querySelector('.quicksearch input'); c.focus(); return 1`)
        await j.enviar("Input.insertText", { text: nome })
        await esperar(900)
        await tecla(j, "Enter")
        // o Ctrl+K segura qualquer Enter por 600 ms depois de executar (ESPERA_POS_FECHAR_MS): o Enter seguinte so conta depois disso
        await esperar(800)
        return seletorAberto()
    }
    const sel = (id) => j.ev(`const l=get(S.projects)[${JSON.stringify(PID)}].shows; const i=l.findIndex(s=>s.id===${JSON.stringify(id)}); S.selected.set({id:"show", data:[{...l[i], index:i}]}); return i`)
    // I1 Delete/Backspace com o seletor aberto e um item selecionado no roteiro: nada sai
    const LI = await lista()
    await sel(X1)
    const abriuI1 = await abrirSeletorCom(nomeX2)
    await sel(X1)
    await tecla(j, "Delete")
    await tecla(j, "Backspace")
    await esperar(400)
    ok("I1 Delete/Backspace com o seletor aberto não tiram o item selecionado", abriuI1 && (await seletorAberto()) && (await lista()) === LI, await lista())
    // I2 Enter segurado (autoRepeat) não escolhe; o Enter solto escolhe
    const ent = {
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13
    }
    await tecla(j, "ArrowDown")
    await j.enviar("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        ...ent,
        autoRepeat: true
    })
    await j.enviar("Input.dispatchKeyEvent", { type: "keyUp", ...ent })
    await esperar(400)
    ok("I2 Enter repetido (tecla segurada) não escolhe o bloco", (await seletorAberto()) && (await lista()) === LI, await lista())
    await tecla(j, "Escape")
    await esperar(400)
    // I3 Ctrl+D com seleção: duplica logo depois; sem seleção: nada; com seleção velha (o índice aponta outro item): recusa (NB2)
    await j.ev(`S.toastMessages.set([]); return 1`)
    const iX3 = await sel(X3)
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "d", { ctrl: true })
    await esperar(800)
    const LI3 = await lista()
    ok("I3 Ctrl+D com um item selecionado: a cópia entra logo depois dele", LI3 === LI.replace(X3, `${X3} ${X3}`), LI3)
    await j.ev(`S.selected.set({id:null, data:[]}); S.toastMessages.set([]); return 1`)
    await tecla(j, "d", { ctrl: true })
    await esperar(600)
    ok("I4 Ctrl+D sem seleção não muda o roteiro", (await lista()) === LI3, await lista())
    await sel(X1)
    await tecla(j, "c", { ctrl: true })
    await esperar(300)
    await j.ev(`S.selected.set({id:"show", data:[{id:${JSON.stringify(X3)}, type:"show", index:${iX3 + 4}}]}); S.toastMessages.set([]); return 1`)
    await tecla(j, "v", { ctrl: true })
    await esperar(800)
    ok("I5 Ctrl+V com seleção velha (o índice não é mais o item): recusa e avisa", (await lista()) === LI3 && (await toast()) === "O roteiro mudou. Selecione de novo.", await lista())
    await sel(X3)
    await tecla(j, "v", { ctrl: true })
    await esperar(800)
    const LI6 = await lista()
    ok("I6 Ctrl+V com seleção conferida: o copiado entra logo depois do item", LI6.split(" ").length === LI3.split(" ").length + 1, LI6)
    // I7 arrasto REAL do cabeçalho do Sirvo (Abertura para depois de Avisos): uma escrita show_mover_bloco
    await esperar(700)
    const escritasAntes = await noMain(`globalThis.__t36r.escritas.length`)
    const foiI7 = await arrastar(cab("a"), cab("d"), { fracao: 0.9 })
    await esperar(800)
    const escritasI7 = await noMain(`globalThis.__t36r.escritas.length`)
    ok("I7 arrasto real do cabeçalho do Sirvo: pede ao Sirvo (uma escrita)", foiI7 && escritasI7 === escritasAntes + 1, `arrastou=${foiI7} escritas ${escritasAntes}→${escritasI7}`)
    for (let t = 0; t < 20 && (await dom(`!!document.querySelector('[data-acao=lista-roteiro]')?.innerText.includes("pedindo ao Sirvo…")`)); t++) await esperar(300)
    await esperar(700)
    // I8 (G2) arrasto do cabeçalho CANCELADO; depois uma música no cabeçalho: entra como música, nenhuma escrita
    {
        const a = await localizar(j, cab("b"))
        arrastoDados = null
        await p2.enviar("Input.dispatchMouseEvent", {
            type: "mouseMoved",
            x: a.x,
            y: a.y
        })
        await p2.enviar("Input.dispatchMouseEvent", {
            type: "mousePressed",
            x: a.x,
            y: a.y,
            button: "left",
            clickCount: 1
        })
        for (let i = 1; i <= 8 && !arrastoDados; i++) {
            await p2.enviar("Input.dispatchMouseEvent", {
                type: "mouseMoved",
                x: a.x,
                y: a.y + i * 4,
                button: "left",
                buttons: 1
            })
            await esperar(60)
        }
        if (arrastoDados)
            await p2.enviar("Input.dispatchDragEvent", {
                type: "dragCancel",
                x: a.x,
                y: a.y + 32,
                data: arrastoDados
            })
        await p2.enviar("Input.dispatchMouseEvent", {
            type: "mouseReleased",
            x: a.x,
            y: a.y + 32,
            button: "left",
            clickCount: 1
        })
        await esperar(500)
    }
    const escritasI8 = await noMain(`globalThis.__t36r.escritas.length`)
    const LI8 = await lista()
    const foiI8 = await arrastar(linhaDoShow(X2), cab("c"))
    ok("I8 depois de um arrasto de cabeçalho cancelado, a música solta no cabeçalho entra no bloco e o Sirvo não recebe escrita", foiI8 && (await noMain(`globalThis.__t36r.escritas.length`)) === escritasI8 && (await lista()) !== LI8 && !(await dom(`!!document.querySelector('[data-acao=lista-roteiro] [data-arrastando]')`)), `arrastou=${foiI8} ${await lista()}`)
    // I9 (E4) "Adicionar no culto atual" pergunta o bloco; Esc não muda nada. O item mora no menu de um item do ROTEIRO de um culto que NÃO é o
    // atual (aliancaMenuCulto.ts: some quando o aberto já é o atual), nunca na linha da biblioteca: abre o culto f3 do perfil, usa o 1º item dele e volta
    const LI9 = await lista()
    const atualI9 = await j.ev(`const C=await import(U("utils/aliancaCultoAtual")); return C.cultoAtualDe()`)
    await j.ev(`S.activeProject.set("f3"); await esp(900); return 1`)
    let abriuI9 = false
    try {
        await menuEm(`document.querySelector('[data-acao=lista-roteiro] button.item[data-show]')`, "Adicionar no culto atual")
        await esperar(500)
        abriuI9 = await seletorAberto()
        await tecla(j, "Escape")
        await esperar(400)
    } catch (e) {
        console.log("     I9:", e.message)
    }
    await j.ev(`S.activeProject.set(${JSON.stringify(PID)}); await esp(900); return 1`)
    ok("I9 Adicionar no culto atual abre o seletor de bloco; Esc não muda nada", abriuI9 && (await lista()) === LI9, `atual=${atualI9} ${await lista()}`)
    // I10 Várias: a janela mostra a lista de blocos do culto
    await j.ev(`S.activePopup.set("alianca_varias"); await esp(700); return 1`)
    const blocosI10 = await dom(`document.querySelectorAll('[data-acao=lista-de-blocos] [data-bloco], [data-acao=lista-de-blocos] li, [data-acao=lista-de-blocos] button').length`)
    await j.ev(`S.activePopup.set(null); await esp(300); return 1`)
    ok("I10 Várias mostra os blocos do culto para escolher", blocosI10 >= 4, String(blocosI10))
    // I11 Juntar fotos: o seletor abre antes de criar; Esc não cria apresentação nem mexe no roteiro
    const showsAntes = await dom(`Object.keys(get(S.shows)).length`)
    await j.ev(`const G=await import(U("utils/aliancaGanchos")); G.gancho("juntarFotos", () => null)([{path:"C:/prova/a.jpg", name:"a.jpg"},{path:"C:/prova/b.jpg", name:"b.jpg"}]); await esp(600); return 1`)
    const abriuI11 = await seletorAberto()
    await tecla(j, "Escape")
    await esperar(600)
    ok("I11 Juntar fotos pergunta o bloco; Esc não cria nada", abriuI11 && (await dom(`Object.keys(get(S.shows)).length`)) === showsAntes && (await lista()) === LI9, `abriu=${abriuI11}`)
    // I12 culto AO VIVO: o Sirvo diz que Palavra está no ar; o seletor já vem marcado nela e Enter põe lá
    await noMain(`const T=globalThis.__t36r; T.roteiro.iniciado_em=new Date(Date.now()-300000).toISOString(); T.roteiro.bloco_no_ar="t36rc"; T.rev++; T.roteiro.rev=T.rev; 1`)
    await passada()
    const LI12 = await lista()
    await abrirSeletorCom(nomeX2)
    const marcada = await dom(`document.querySelector('[data-acao=lista-de-blocos] [aria-selected=true], [data-acao=lista-de-blocos] .marcada')?.innerText || ""`)
    await tecla(j, "Enter")
    await esperar(700)
    const LI12b = await lista()
    ok("I12 culto ao vivo: o seletor vem marcado no bloco no ar e Enter põe no fim dele", /Palavra/.test(marcada) && LI12b.split(" ").length === LI12.split(" ").length + 1 && LI12b.indexOf(X2, LI12b.indexOf("[c]")) < LI12b.indexOf("[", LI12b.indexOf("[c]") + 1), `marcada=${marcada} ${LI12b}`)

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
