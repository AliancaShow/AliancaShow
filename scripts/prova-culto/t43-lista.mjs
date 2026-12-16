// Leva K (LISTA): a Lista do Sirvo vira Apresentação. Fumaça contra o Show de dev (CDP, FS_CDP_PORTA) no perfil de prova (FS_PERFIL_DIR),
// 1920x1080. Dois modos:
//
// SIMULADO (padrão). O Sirvo é simulado no processo principal (molde da t36): o Electron de dev precisa estar aberto com
// `--inspect=<FS_INSPECT_PORTA>`; esta fumaça troca o `fetch` do main por um que responde show_cultos / show_rev / show_roteiro /
// show_material_* e SERVE as fotos do "R2" (https://<32hex>.r2.cloudflarestorage.com/sirvo-material-staging/igrejas/<uuid>/arquivos/<arq>/
// <versao>.<ext>, Content-Length e ETag MD5 certos). Nada sai para a rede. Roteiro no formato do contrato: Louvor · Batismo (com a Lista) ·
// Avisos; 6 entradas (uma com nome null, uma com a foto ainda não pronta, uma com o campo novo `turma`, extra em quase todas); fotos feitas
// por código (@napi-rs/canvas): JPEG 4000×3000, JPEG retrato 2448×3264, PNG 1200×1200. A chave de teste vai para o cofre do PERFIL DE PROVA.
//   FS_PERFIL_DIR=C:/prova-perfil-k5 FS_CDP_PORTA=9245 FS_INSPECT_PORTA=9345 FS_PRINTS=<pasta> node scripts/prova-culto/t43-lista.mjs
//   A  a Apresentação nasce em "Apresentações" (id fixo, category presentation), entra no bloco Batismo, e nada mostra "null"
//   B  as fotos baixam e recompõem; a que não estava pronta fica ⏳ e entra quando fica pronta
//   C  troca de versão: a foto antiga fica (⏳) até a nova baixar
//   D  a foto muda de entrada sem lista.rev e sem 2º download
//   E  NO AR: entra uma entrada → UMA linha "<titulo> atualizou", nada muda e o pixel da saída é o mesmo; limpar o telão → aplica sozinha
//   F  Visual ativo: o nome sai no telão com a fonte do modelo da Lista (104px CMGSans), não a do Visual
//   G  trocar para "Arte em tela cheia"; a ordem do operador; o Sirvo acrescenta → entra depois do antecessor; "Voltar à ordem do Sirvo"
//   H  {lista_turma} num modelo aparece sem mudança de código
//   I  rodada sem falha alta
//
// REAL (FS_T43_REAL=1): contra um culto de verdade do Sirvo, SÓ LEITURA do lado do Sirvo (nenhuma escrita no roteiro; o app relata o
// download como sempre). Pré-requisitos, feitos à mão por quem roda: um perfil de prova (nunca Documentos\AliancaShow nem %APPDATA%), o
// app de dev aberto nele, a chave do Sirvo colada pela tela de configurações desse perfil e o culto com a Lista escolhido no Show.
//   FS_T43_REAL=1 FS_T43_BLOCO=Batismo FS_PERFIL_DIR=... FS_CDP_PORTA=... node scripts/prova-culto/t43-lista.mjs
// Roda A (nasce, sem "null", no bloco), B (as fotos baixam; espera até 3 min; diz quem ficou ⏳/⚠), E1 (vai para o ar), F (Visual
// ativo), o editor de modelo e I. Os passos que mudam o Sirvo (C, D, E2–E6, G, H) só existem no simulado.
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createCanvas } from "@napi-rs/canvas"
import { abrir, clicarEm, esperar, localizar, perfilDaProva } from "./lib.mjs"
import { difPng } from "./png.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const INSPECT = process.env.FS_INSPECT_PORTA || "9339"
const PRINTS = process.env.FS_PRINTS || join(PERFIL, "t43")
const REAL = process.env.FS_T43_REAL === "1"
mkdirSync(PRINTS, { recursive: true })

// ---------------------------------------------------------------- fotos de prova (feitas por código: céu, chão e uma pessoa, com grão)
function foto(w, h, [r, g, b], tipo) {
    const c = createCanvas(w, h)
    const x = c.getContext("2d")
    const ceu = x.createLinearGradient(0, 0, 0, h)
    ceu.addColorStop(0, `rgb(${r},${g},${b})`)
    ceu.addColorStop(1, `rgb(${r >> 2},${g >> 2},${b >> 2})`)
    x.fillStyle = ceu
    x.fillRect(0, 0, w, h)
    x.fillStyle = "rgba(20,30,40,0.55)"
    x.fillRect(0, h * 0.72, w, h * 0.28)
    const u = Math.min(w, h)
    x.fillStyle = "rgba(245,230,210,0.92)"
    x.beginPath()
    x.arc(w / 2, h * 0.38, u * 0.12, 0, Math.PI * 2)
    x.fill()
    x.beginPath()
    x.ellipse(w / 2, h * 0.78, u * 0.26, u * 0.24, 0, Math.PI, 0)
    x.fill()
    const img = x.getImageData(0, 0, w, h)
    const d = img.data
    let semente = w * 7 + h
    for (let i = 0; i < d.length; i += 4) {
        semente = (semente * 1103515245 + 12345) & 0x7fffffff
        const n = (semente % 15) - 7
        d[i] += n
        d[i + 1] += n
        d[i + 2] += n
    }
    x.putImageData(img, 0, 0)
    return tipo === "png" ? c.toBuffer("image/png") : c.toBuffer("image/jpeg", 88)
}
const V = (n) => `e43a000${n}-0000-4000-8000-000000000000`
const ARQ = (n) => `a43a000${n}-0000-4000-8000-000000000000`
const ARQUIVOS = {}
const FOTOS = {
    1: { w: 4000, h: 3000, cor: [70, 120, 170], ext: "jpg", nome: "IMG_4021.jpg" },
    2: { w: 2448, h: 3264, cor: [150, 110, 80], ext: "jpg", nome: "WhatsApp Image 2026-12-10 at 19.02.11.jpeg" },
    3: { w: 1200, h: 1200, cor: [90, 150, 110], ext: "png", nome: "ana beatriz.png" },
    4: { w: 3000, h: 4000, cor: [170, 90, 120], ext: "jpg", nome: "IMG_4188.jpg" },
    6: { w: 2448, h: 3264, cor: [110, 100, 170], ext: "jpg", nome: "pedro.jpg" }
}
if (!REAL)
    for (const [n, f] of Object.entries(FOTOS)) {
        const b = foto(f.w, f.h, f.cor, f.ext === "png" ? "png" : "jpg")
        ARQUIVOS[V(n)] = { b64: b.toString("base64"), tamanho: b.length, md5: createHash("md5").update(b).digest("hex"), arquivo_id: ARQ(n), nome: f.nome, ext: f.ext }
        console.log(`(foto ${n}: ${f.w}×${f.h} ${f.ext}, ${Math.round(b.length / 1024)} KB)`)
    }

// ---------------------------------------------------------------- CDP
async function wsDe(url) {
    const ws = new WebSocket(url)
    await new Promise((r, rej) => (ws.addEventListener("open", r), ws.addEventListener("error", rej)))
    let n = 0
    const pend = new Map()
    ws.addEventListener("message", (m) => {
        const d = JSON.parse(m.data)
        if (d.id && pend.has(d.id)) (pend.get(d.id)(d), pend.delete(d.id))
    })
    const enviar = (method, params = {}) =>
        new Promise((r, rej) => {
            const id = ++n
            const t = setTimeout(() => (pend.delete(id), rej(new Error("CDP sem resposta: " + method))), 30000)
            pend.set(id, (d) => (clearTimeout(t), d.error ? rej(new Error(method + ": " + JSON.stringify(d.error))) : r(d.result)))
            ws.send(JSON.stringify({ id, method, params }))
        })
    return { enviar, fechar: () => ws.close() }
}

// ---------------------------------------------------------------- o Sirvo simulado (e o R2)
// ids no formato do contrato (uuid); a fumaça fala das entradas por letra (K)
const K = Object.fromEntries(["a", "b", "c", "d", "e", "f", "g", "h"].map((l, i) => [l, `b43a000${i + 1}-1a2b-4c3d-8e4f-5a6b7c8d9e0f`]))
const LETRA = Object.fromEntries(Object.entries(K).map(([l, id]) => [id, l]))
const LISTA = "d43a0000-77aa-4b1c-9d2e-3f4a5b6c7d8e"
const BL = { louvor: "f43a0001-0000-4000-8000-00000000b001", batismo: "f43a0002-0000-4000-8000-00000000b002", avisos: "f43a0003-0000-4000-8000-00000000b003" }
const TITULO_MOCK = "Batizandos de dezembro"
const EV = "e43a0000-cccc-4000-8000-000000000e00"
const agoraIso = (deltaMin = 0) => new Date(Date.now() + deltaMin * 60000).toISOString()
const entrada = (l, ordem, nome, extra, n, outros = {}) => ({ id: K[l], ordem, nome, extra, arquivo_id: n ? ARQ(n) : null, foto: n ? { versao_id: V(n) } : null, chamado_em: null, ...outros })
const itensIniciais = [entrada("a", 1, "Lucas Andrade", "Batizado pelo Pr. Marcos", 1), entrada("b", 2, null, "Batizanda", 2), entrada("c", 3, "Ana Beatriz Lima", "Testemunho na ceia", 3), entrada("d", 4, "Rebeca Nunes", "Ministério infantil", null, { turma: "Turma de novembro" }), entrada("e", 5, "Pedro Henrique Souza", null, 6), entrada("f", 6, "Júlia Martins", "Batizada com a família", null)]
let ITENS = JSON.parse(JSON.stringify(itensIniciais))
let main = null
let noMain = null
let sirvoMuda = null
if (!REAL) {
    main = await wsDe((await (await fetch(`http://127.0.0.1:${INSPECT}/json/list`)).json())[0].webSocketDebuggerUrl)
    noMain = async (expr) => {
        const r = await main.enviar("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })
        if (r.exceptionDetails) throw new Error("main: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text))
        return r.result.value
    }
    await noMain(`(()=>{
  if (globalThis.__t43) return 1
  const T = globalThis.__t43 = { real: globalThis.fetch, pedidos: [], gets: [], rev: 1, roteiro: null, prontas: new Set(), material: [], arquivos: ${JSON.stringify(ARQUIVOS)},
    cultos: [${JSON.stringify({ event_id: EV, titulo: "Culto de Domingo · Noite", comeca_em: agoraIso(30), no_ar: false, encerrado: false, rev: 1 })}] }
  const iso = (min) => new Date(Date.now() + min * 60000).toISOString()
  const bloco = (id, i, titulo, tipo, ini, dur, lista) => ({ id, ordem: i, titulo, tipo, cor: "#3366ff", estado: "planejado", duracao_min: dur, inicio_previsto: iso(30 + ini), fim_previsto: iso(30 + ini + dur), concluido_em: null, responsavel: null, nota: null, link: null, ...(lista ? { lista } : {}) })
  T.itens = []
  T.listaRev = 1
  T.montar = () => {
    T.roteiro = { event_id: "${EV}", titulo: "Culto de Domingo · Noite", rev: T.rev, comeca_em: iso(30), iniciado_em: null, encerrado_em: null, bloco_no_ar: null, fim_previsto: iso(120), fim_planejado: iso(120),
      blocos: [bloco("${BL.louvor}", 0, "Louvor", "louvor", 0, 25), bloco("${BL.batismo}", 1, "Batismo", "outro", 25, 30, { id: "${LISTA}", titulo: "${TITULO_MOCK}", rev: T.listaRev, itens: JSON.parse(JSON.stringify(T.itens)) }), bloco("${BL.avisos}", 2, "Avisos", "avisos", 55, 10)],
      mensagem_palco: null, mudancas: [], pode_conduzir: true }
    T.cultos[0].rev = T.rev
  }
  T.mudar = (itens, subirListaRev = true) => { T.itens = itens; T.rev++; if (subirListaRev) T.listaRev++; T.montar() }
  T.montar()
  const HOST = "0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com"
  const IGREJA = "c43a0000-0000-4000-8000-000000000000"
  globalThis.fetch = async (url, op) => {
    const u = String(url)
    const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } })
    if (u.includes(HOST)) {
      const versao = u.split("?")[0].split("/").pop().split(".")[0]
      T.gets.push(versao)
      const a = T.arquivos[versao]
      if (!a) return new Response("nao", { status: 404 })
      return new Response(Buffer.from(a.b64, "base64"), { status: 200, headers: { "Content-Type": a.ext === "png" ? "image/png" : "image/jpeg", "Content-Length": String(a.tamanho), ETag: '"' + a.md5 + '"' } })
    }
    if (!/supabase\\.co/.test(u)) return T.real(url, op)
    const f = u.split("/").pop()
    T.pedidos.push(f)
    if (f === "show_cultos") return json(T.cultos)
    if (f === "show_rev") return json({ rev: T.rev, msg_id: null, pode_conduzir: true, agora_servidor: new Date().toISOString() })
    if (f === "show_roteiro") return json({ ...T.roteiro, agora_servidor: new Date().toISOString() })
    if (f === "show_material_pendente") return json(T.material.map((id) => ({ id, arquivo_id: T.arquivos[id].arquivo_id, nome: T.arquivos[id].nome, ext: T.arquivos[id].ext, tipo: "imagem", tamanho: T.arquivos[id].tamanho, etag: T.arquivos[id].md5, codec: null, baixa_status: null, lista: true })))
    if (f === "show_material_url") {
      const id = JSON.parse(op?.body || "{}").p_id
      if (!T.prontas.has(id)) return json({ ok: false, codigo: "url_indisponivel", tentar_em_s: 3 })
      return json({ ok: true, url: "https://" + HOST + "/sirvo-material-staging/igrejas/" + IGREJA + "/arquivos/" + T.arquivos[id].arquivo_id + "/" + id + "." + T.arquivos[id].ext + "?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=t43" })
    }
    if (f === "show_material_status" || f === "show_material_retencao") return json(f === "show_material_retencao" ? [] : { ok: true })
    if (f === "show_publicar_catalogo") return json({ code: "42501", message: "Esta chave não publica" }, 403)
    return json({ code: "XX000", message: "simulado: " + f }, 400)
  }
  return 1 })()`)
    sirvoMuda = (itens, subirListaRev = true) => ((ITENS = itens), noMain(`(()=>{ globalThis.__t43.mudar(${JSON.stringify(itens)}, ${subirListaRev}); return 1 })()`))
    await noMain(`(()=>{ const T=globalThis.__t43; T.prontas = new Set(${JSON.stringify([V(1), V(2), V(6)])}); T.material = ${JSON.stringify([V(1), V(2), V(3), V(6)])}; T.mudar(${JSON.stringify(itensIniciais)}); return 1 })()`)
}

// ---------------------------------------------------------------- a janela principal
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados) && !dados.toLowerCase().startsWith(PERFIL.toLowerCase())) throw new Error("recusado: o app não está no perfil de prova: " + dados)

const M = `const M=await import(U("utils/aliancaSirvoMontar")); const A=await import(U("utils/aliancaSirvo")); const MM=await import(U("utils/aliancaSirvoMaterial"));`
let SID = "sl_" + LISTA
let TITULO = TITULO_MOCK
let BLOCO = BL.batismo
const show = () => j.ev(`return get(S.showsCache)[${JSON.stringify(SID)}] || null`).then((x) => x)
const chave = (id) => LETRA[id] || id
const ordem = (s) => (s?.layouts?.[s?.settings?.activeLayout]?.slides || []).map((r) => chave(r.id.replace(/^li_/, "")))
const slideDe = (s, it) => s?.slides?.["li_" + (K[it] || it)]
const srcDe = (s, it) => slideDe(s, it)?.items?.find((i) => i.type === "media")?.src || null
const textosDe = (s, it) => (slideDe(s, it)?.items || []).map((i) => (i.lines || []).map((l) => (l.text || []).map((t) => t.value).join("")).join(" ")).filter((t) => t.trim())
async function aguardar(nome, cond, ms = 25000) {
    const t0 = Date.now()
    let ultimo
    while (Date.now() - t0 < ms) {
        ultimo = await cond()
        if (ultimo) return ultimo
        await esperar(500)
    }
    return ultimo
}
const baixarAgora = () => j.ev(`${M} await MM.sincronizarMaterial(); return 1`)
const print = async (nome) => {
    const d = await j.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } })
    writeFileSync(join(PRINTS, nome + ".png"), Buffer.from(d.result.data, "base64"))
}
let saida = null
// o telão: a janela de saída quando ela desenha (escondida, o Chromium pode não entregar o print); senão a prévia do telão na
// principal (a região "no-ar", que desenha o MESMO estado de saída), capturada em alta resolução
let saidaDesenha = true
const printSaida = async (nome) => {
    const arq = join(PRINTS, nome + ".png")
    if (saida && saidaDesenha) {
        const d = await Promise.race([saida.enviar("Page.captureScreenshot", { format: "png" }), esperar(8000).then(() => null)])
        if (d?.result?.data) {
            writeFileSync(arq, Buffer.from(d.result.data, "base64"))
            return arq
        }
        saidaDesenha = false
        console.log("(a janela de saída não entrega print escondida: usando a prévia do telão na principal)")
    }
    const r = await j.ev(`const e=document.querySelector('[data-regiao=no-ar] .slide') || document.querySelector('[data-regiao=no-ar]'); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x,y:b.y,w:b.width,h:b.height}`)
    if (!r) return null
    const d = await j.enviar("Page.captureScreenshot", { format: "png", clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: Math.min(6, 1920 / r.w) } })
    writeFileSync(arq, Buffer.from(d.result.data, "base64"))
    return arq
}
async function clicar(expr, nome) {
    const a = await localizar(j, expr)
    if (!a.ok) throw new Error(nome + ": " + a.motivo)
    await clicarEm(j, a.x, a.y)
    await esperar(500)
}
const limparTelao = () => j.ev(`const C=await import(U("components/output/clear")); C.clearAll(true); await esp(800); return 1`)
const nomeNoTelao = async (nome) => (saida ? saida.avaliar(`const e=[...document.querySelectorAll("span,div")].find(x=>x.childElementCount===0 && x.textContent.trim()===${JSON.stringify(nome)}); return e ? (e.getAttribute("style")||"") + " || " + (e.closest("[style*=font]")?.getAttribute("style")||"") : null`) : null)

try {
    // ---------- A
    await j.ev(`S.toastMessages.set([]); T.trocarTela("show","segmentado"); return 1`)
    if (!REAL) await j.ev(`${M} const e=await A.salvarChaveSirvo("sirvo_show_t43FumacaSimuladaSemRede0001"); if(e) throw new Error(e); return 1`)
    const PID = await aguardar("projeto", () => j.ev(`${M} return get(M.sirvoMontagem).projetoId || null`), REAL ? 90000 : 30000)
    ok("A1 o Show montou o projeto do culto do Sirvo" + (REAL ? "" : " (simulado)"), !!PID, String(PID))
    if (!PID) throw new Error("sem projeto do culto")
    if (REAL) {
        const quer = process.env.FS_T43_BLOCO || ""
        const achou = await j.ev(`${M} const r=get(A.sirvoRoteiro); const b=(r?.blocos||[]).find(b=>b.lista && b.lista.id && (!${JSON.stringify(quer)} || b.titulo===${JSON.stringify(quer)})); return b ? {bloco:b.id, lista:b.lista.id, titulo:(b.lista.titulo||"").trim()||"Lista do Sirvo", itens:(b.lista.itens||[]).slice().sort((x,y)=>(x.ordem??1e9)-(y.ordem??1e9)||String(x.id).localeCompare(String(y.id))).map(x=>x.id), semNome:(b.lista.itens||[]).filter(x=>!x.nome).map(x=>x.id)} : null`)
        if (!achou) throw new Error("o roteiro não tem bloco com Lista" + (quer ? ` chamado "${quer}"` : ""))
        SID = "sl_" + achou.lista
        TITULO = achou.titulo
        BLOCO = achou.bloco
        console.log(`(real: Lista "${TITULO}", ${achou.itens.length} entradas, ${achou.semNome.length} sem nome)`)
        ITENS = achou.itens.map((id, i) => ({ id, ordem: i }))
        globalThis.__semNome = achou.semNome
    }
    await j.ev(`S.activeProject.set(${JSON.stringify(PID)}); S.activeDrawerTab.set("shows"); await esp(900); return 1`)
    const s0 = await aguardar("show", show, REAL ? 60000 : 25000)
    ok("A2 a Apresentação nasceu com id fixo, em Apresentações, sem modelo de show", !!s0 && s0.category === "presentation" && s0.settings?.template === null && s0.name.startsWith(TITULO), JSON.stringify({ cat: s0?.category, nome: s0?.name }))
    const esperada = REAL ? ITENS.map((x) => x.id).join(" ") : "a b c d e f"
    ok("A3 as entradas na ordem do Sirvo", ordem(s0).join(" ") === esperada, ordem(s0).join(" "))
    const valores = JSON.stringify(Object.values(s0?.slides || {}).map((x) => x.items))
    const semNome = REAL ? globalThis.__semNome : [K.b]
    ok("A4 nada mostra 'null' (entrada sem nome: sem caixa de nome; grupo '(sem nome)')", !/"value":"[^"]*null/.test(valores) && semNome.every((id) => s0?.slides?.["li_" + id]?.group === "(sem nome)"), `${semNome.length} sem nome; ${textosDe(s0, semNome[0] || "").join(" | ")}`)
    const item = await aguardar("item no bloco", () => j.ev(`const l=(get(S.projects)[${JSON.stringify(PID)}]?.shows||[]); const i=l.findIndex(x=>x.id===${JSON.stringify(SID)}); const f=l.findIndex(x=>x.id==="sirvo_"+${JSON.stringify(BLOCO)}); let fim=f+1; while(fim<l.length && l[fim].type!=="section") fim++; return i>f && f>=0 && i<fim ? {i,f,data:l[i].data} : null`))
    ok("A5 o item da Lista entrou no bloco dela, com a marca", !!item && item.data?.sirvoLista === SID.slice(3), JSON.stringify(item))
    const naBib = await j.ev(`return get(S.shows)[${JSON.stringify(SID)}]?.category || null`)
    ok("A6 aparece na biblioteca em Apresentações", naBib === "presentation", String(naBib))
    await j.ev(`const l=(get(S.projects)[${JSON.stringify(PID)}]?.shows||[]); const i=l.findIndex(x=>x.id===${JSON.stringify(SID)}); S.activeShow.set({id:${JSON.stringify(SID)}, type:"show", index:i, project:${JSON.stringify(PID)}}); await esp(1200); return 1`)

    // ---------- B
    await baixarAgora()
    if (REAL) {
        const fim = await aguardar(
            "fotos reais",
            async () => {
                await baixarAgora()
                const s = await show()
                const sit = Object.values(s?.slides || {}).map((x) => x.aliancaLista?.situacao?.s)
                return sit.includes("esp") ? null : s
            },
            180000
        )
        const s = fim || (await show())
        const resto = Object.values(s?.slides || {})
            .filter((x) => x.aliancaLista && x.aliancaLista.situacao?.s !== "ok")
            .map((x) => `${x.aliancaLista.situacao.s === "esp" ? "⏳" : "⚠"} ${x.group}: ${x.aliancaLista.situacao.dica}`)
        ok("B1 (real) as fotos baixaram em até 3 min; o que não baixou está explicado", !!fim, resto.join(" · ") || "tudo ✓")
        await print("leva-k-lista-real-apresentacao")
    } else {
        const sB = await aguardar("fotos", async () => {
            const s = await show()
            return srcDe(s, "a") && srcDe(s, "b") && srcDe(s, "e") ? s : null
        })
        ok("B1 as fotos prontas baixaram (JPEG 4000×3000, JPEG retrato) e o slide virou imagem", !!sB && /Sirvo/.test(srcDe(sB, "a")) && /Sirvo/.test(srcDe(sB, "b")) && /\.jpe?g$/i.test(srcDe(sB, "a")), `${srcDe(sB, "a")} | ${srcDe(sB, "b")}`)
        ok("B2 a foto ainda não pronta fica ⏳ (e o slide usa o 'sem foto')", slideDe(sB, "c")?.aliancaLista?.situacao?.s === "esp" && !srcDe(sB, "c"), JSON.stringify(slideDe(sB, "c")?.aliancaLista?.situacao))
        const simb = await j.ev(`const e=document.querySelector('[data-acao=lista-simbolos]'); return e ? {t:e.innerText.replace(/\\s+/g," "), d:e.getAttribute("data-title")} : null`)
        ok("B3 no roteiro, só os símbolos (5✓ 1⏳) com o detalhe na dica", !!simb && /5✓/.test(simb.t) && /1⏳/.test(simb.t) && /Ana Beatriz Lima/.test(simb.d || ""), JSON.stringify(simb))
        await print("leva-k-lista-roteiro")
        await noMain(`(()=>{ globalThis.__t43.prontas.add(${JSON.stringify(V(3))}); return 1 })()`)
        await esperar(3500)
        const sB2 = await aguardar("foto c", async () => {
            await baixarAgora()
            const s = await show()
            return srcDe(s, "c") ? s : null
        })
        ok("B4 ficou pronta: o PNG baixa e recompõe (✓)", !!srcDe(sB2, "c") && /\.png$/i.test(srcDe(sB2, "c")) && slideDe(sB2, "c")?.aliancaLista?.situacao?.s === "ok")
        ok("B5 tudo ✓: o roteiro não mostra símbolo", await aguardar("sem símbolo", () => j.ev(`return !document.querySelector('[data-acao=lista-simbolos]')`), 8000))

        // ---------- C: troca de versão
        const srcA1 = srcDe(sB2, "a")
        await noMain(`(()=>{ const T=globalThis.__t43; T.material.push(${JSON.stringify(V(4))}); return 1 })()`)
        await sirvoMuda(ITENS.map((x) => (x.id === K.a ? { ...x, foto: { versao_id: V(4) }, arquivo_id: ARQ(4) } : x)))
        const sC = await aguardar("⏳ a", async () => {
            const s = await show()
            return slideDe(s, "a")?.aliancaLista?.arquivos?.foto?.versao_id === V(4) ? s : null
        })
        // revisão M1: não basta a 1ª passada; várias passadas depois (fila de download, roteiro, materiais) a anterior continua
        for (let i = 0; i < 4; i++) {
            await baixarAgora()
            await j.ev(`${M} const L=await import(U("utils/aliancaSirvoLista")); let r=null; A.sirvoRoteiro.subscribe((v)=>(r=v))(); L.sincronizarListas(r); return 1`)
            await esperar(700)
        }
        const sC1 = await show()
        ok("C1 versão nova ainda não baixada: o slide fica com a foto anterior e ⏳ (também depois de 4 passadas)", !!sC && srcDe(sC, "a") === srcA1 && srcDe(sC1, "a") === srcA1 && slideDe(sC1, "a")?.aliancaLista?.situacao?.s === "esp" && slideDe(sC1, "a")?.aliancaLista?.usado === slideDe(sC, "a")?.aliancaLista?.usado, JSON.stringify({ src: srcDe(sC1, "a"), sit: slideDe(sC1, "a")?.aliancaLista?.situacao, usado: slideDe(sC1, "a")?.aliancaLista?.usado }))
        await noMain(`(()=>{ globalThis.__t43.prontas.add(${JSON.stringify(V(4))}); return 1 })()`)
        const sC2 = await aguardar("a nova", async () => {
            await baixarAgora()
            const s = await show()
            return srcDe(s, "a") && srcDe(s, "a") !== srcA1 ? s : null
        })
        ok("C2 baixou: a foto nova entra", !!sC2 && /Sirvo/.test(srcDe(sC2, "a")))

        // ---------- D: a foto muda de entrada sem lista.rev e sem 2º download
        const getsAntes = await noMain(`globalThis.__t43.gets.length`)
        const [srcA, srcB] = [srcDe(sC2, "a"), srcDe(sC2, "b")]
        await sirvoMuda(
            ITENS.map((x) => (x.id === K.a ? { ...x, foto: { versao_id: V(2) }, arquivo_id: ARQ(2) } : x.id === K.b ? { ...x, foto: { versao_id: V(4) }, arquivo_id: ARQ(4) } : x)),
            false
        )
        const sD = await aguardar("troca", async () => {
            const s = await show()
            return srcDe(s, "a") === srcB && srcDe(s, "b") === srcA ? s : null
        })
        await baixarAgora()
        await esperar(1500)
        ok("D1 a foto mudou de entrada sem lista.rev: as duas recompõem", !!sD)
        ok("D2 sem 2º download", (await noMain(`globalThis.__t43.gets.length`)) === getsAntes, `${getsAntes} → ${await noMain(`globalThis.__t43.gets.length`)}`)
    }

    // ---------- E: no ar
    await j.ev(`S.outLocked.set(false); S.outputDisplay.set(true); await esp(1500); return 1`)
    try {
        const { janela } = await import("./cdp.mjs")
        saida = await janela("saida")
        await saida.enviar("Emulation.setFocusEmulationEnabled", { enabled: true })
        await saida.enviar("Page.enable", {})
        await saida.enviar("Page.setWebLifecycleState", { state: "active" })
    } catch (e) {
        saida = null
    }
    ok("E0 a janela do telão abriu (para a comparação de pixels)", !!saida)
    if (!REAL) await print("leva-k-lista-apresentacao")
    await clicar(`document.querySelector('[data-regiao=centro] .slide[data-indice="0"]')`, "slide 0")
    const noAr = await aguardar("no ar", () => j.ev(`const o=Object.values(get(S.outputs)).find(o=>o.enabled&&!o.stageOutput); return o?.out?.slide?.id===${JSON.stringify(SID)} ? o.out.slide.index : null`), 8000)
    ok("E1 o primeiro slide foi para o ar (clique real)", noAr === 0, String(noAr))
    await esperar(1500)
    const px1 = await printSaida(REAL ? "leva-k-lista-real-telao" : "leva-k-lista-telao-1-no-ar")
    if (!REAL) {
        await sirvoMuda([...ITENS, entrada("g", 0.5, "Ana Paula Ribeiro", "Batizada pelo Pr. Marcos", null)])
        const linha = await aguardar("linha", () => j.ev(`const e=document.querySelector('[data-acao=lista-atualizou]'); return e ? e.innerText.replace(/\\s+/g," ").trim() : null`))
        ok(`E2 uma linha '${TITULO} atualizou [Aplicar]' na faixa do Sirvo`, (linha || "").includes(`${TITULO} atualizou`) && (await j.ev(`return document.querySelectorAll('[data-acao=lista-atualizou]').length`)) === 1, String(linha))
        const sE = await show()
        ok("E3 no ar: a Apresentação não mudou", ordem(sE).join(" ") === "a b c d e f", ordem(sE).join(" "))
        await print("leva-k-lista-faixa-atualizou")
        const px2 = await printSaida("leva-k-lista-telao-2-depois-da-mudanca")
        const dif = px1 && px2 ? difPng(px1, px2, 2) : null
        ok("E4 o telão não pulou: o pixel da saída é o mesmo", !!dif && dif.n === 0, JSON.stringify(dif))
        await limparTelao()
        const sE2 = await aguardar("aplicou", async () => {
            const s = await show()
            return ordem(s).join(" ") === "g a b c d e f" ? s : null
        })
        ok("E5 saiu do ar: a mudança entra sozinha", !!sE2, ordem(await show()).join(" "))
        ok("E6 a linha some", await aguardar("sem linha", () => j.ev(`return !document.querySelector('[data-acao=lista-atualizou]')`), 8000))
    } else await limparTelao()

    // ---------- F: Visual ativo (o aplicador do Visual veste "Música e avisos" com um modelo de texto)
    const VA = `const VA=await import(U("utils/aliancaVisualAplicador")); const VL=await import(U("utils/aliancaVisualLogica"));`
    const vis = await j.ev(`${VA} const t=get(S.templates); const id=Object.keys(t).find(k=>!t[k].settings?.aliancaLista && (t[k].items||[]).some(i=>(i.lines||[]).length)); if(!id) return null
      const v=VL.visualAtivo(get(S.special)); if(!v) return null
      const o=get(S.outputs); const saidas=Object.keys(o).filter(k=>o[k].enabled && !o[k].stageOutput)
      window.__t43antes = saidas.map(k=>[k, VL.casaDe(v,k,"musica")])
      for (const k of saidas) VA.mudarCasa(v.id, k, "musica", id)
      await esp(2500)
      const o2=get(S.outputs); const est=get(S.styles)
      return saidas.every(k=>est[o2[k].style]?.template===id) ? id : null`)
    ok("F0 o Visual ativo veste Música e avisos com um modelo de texto", !!vis, String(vis))
    // um slide com nome (o primeiro que tiver)
    const comNome = await j.ev(`const s=get(S.showsCache)[${JSON.stringify(SID)}]; const L=s.layouts[s.settings.activeLayout].slides; const i=L.findIndex(r=>s.slides[r.id]?.aliancaLista?.campos?.nome && (s.slides[r.id].items||[]).some(x=>(x.lines||[]).some(l=>(l.text||[]).some(t=>/104px/.test(t.style||""))))); return i<0?null:{i, nome:s.slides[L[i].id].group}`)
    if (comNome) {
        await clicar(`document.querySelector('[data-regiao=centro] .slide[data-indice="${comNome.i}"]')`, "slide com nome")
        await esperar(2000)
    }
    const fonte = comNome ? await nomeNoTelao(comNome.nome) : null
    ok("F1 Visual ativo: o nome sai com a fonte do modelo da Lista (104px CMGSans)", !!fonte && /104px/.test(fonte) && /CMGSans/i.test(fonte), `${comNome?.nome}: ${String(fonte).slice(0, 160)}`)
    await printSaida(REAL ? "leva-k-lista-real-telao-visual" : "leva-k-lista-telao-3-visual-ativo")
    const contra = await j.ev(`const O=await import(U("components/helpers/output")); const o=Object.values(get(S.outputs)).find(o=>o.enabled&&!o.stageOutput); const st=get(S.styles)[o.style]; const outro=Object.keys(get(S.shows)).find(id=>!id.startsWith("sl_") && !get(S.shows)[id].private)
      return { lista: Object.keys(O.getStyleTemplate(o.out.slide, st)).length, musica: (O.getStyleTemplate({id:outro, layout:"", index:0}, st).items||[]).length }`)
    ok("F2 a exceção do Visual vale só para a Lista (a mesma saída ainda veste uma música)", contra.lista === 0 && contra.musica > 0, JSON.stringify(contra))
    await j.ev(`${VA} const v=VL.visualAtivo(get(S.special)); for (const [k,c] of (window.__t43antes||[])) VA.mudarCasa(v.id, k, "musica", c); await esp(1500); return 1`)
    await limparTelao()

    if (!REAL) {
        // ---------- G: modelo, ordem do operador, voltar à ordem do Sirvo
        await j.ev(`const e=document.querySelector('[data-acao=lista-modelo]'); e.value="alianca_lista_arte"; e.dispatchEvent(new Event("change")); await esp(1200); return 1`)
        const sG = await show()
        // quem tem foto vira UMA imagem caber; quem não tem (g) usa o "se faltar" do Arte (o "sem foto")
        const arte = ["a", "b", "c", "e"].every((it) => (slideDe(sG, it)?.items || []).length === 1 && slideDe(sG, it).items[0].type === "media" && slideDe(sG, it).items[0].fit === "contain") && slideDe(sG, "g")?.aliancaLista?.usado === "alianca_lista_sem_foto"
        ok("G1 'Arte em tela cheia' recompõe todos os slides", arte && sG.settings.aliancaLista.modelo === "alianca_lista_arte", JSON.stringify(slideDe(sG, "a")?.items?.map((i) => i.type)))
        await clicar(`document.querySelector('[data-regiao=centro] .slide[data-indice="1"]')`, "slide 1 (telão com a arte 4000×3000)")
        await esperar(1500)
        await printSaida("leva-k-lista-telao-4-arte")
        await limparTelao()
        // a ordem do operador: o resultado de um arrasto na grade (a camada de arrastar do FreeShow move as refs do layout)
        await j.ev(`const H=await import(U("components/helpers/setShow")); const G=await import(U("utils/aliancaGravarShow")); const s=JSON.parse(JSON.stringify(get(S.showsCache)[${JSON.stringify(SID)}])); const L=s.layouts[s.settings.activeLayout]; L.slides=[...L.slides].reverse(); H.setShow(${JSON.stringify(SID)}, s); G.gravarNoDisco(${JSON.stringify(SID)}); await esp(500); return 1`)
        await sirvoMuda([...ITENS, entrada("h", 1.5, "Mateus Carvalho", "Batizado pelo Pr. Marcos", null)])
        const sG2 = await aguardar("h entrou", async () => {
            const s = await show()
            return slideDe(s, "h") ? s : null
        })
        ok("G2 ordem do operador valendo; a entrada nova entra depois da que a antecede no Sirvo", ordem(sG2).join(" ") === "f e d c b a h g", ordem(sG2).join(" "))
        const temVoltar = await aguardar("botão", () => j.ev(`return !!document.querySelector('[data-acao=lista-voltar-ordem]')`), 6000)
        ok("G3 a faixa diz 'Ordem sua · Voltar à ordem do Sirvo'", !!temVoltar)
        await print("leva-k-lista-apresentacao-ordem-sua")
        if (temVoltar) await clicar(`document.querySelector('[data-acao=lista-voltar-ordem]')`, "voltar à ordem do Sirvo")
        const sG3 = await show()
        ok("G4 'Voltar à ordem do Sirvo' (clique real)", ordem(sG3).join(" ") === "g a h b c d e f", ordem(sG3).join(" "))
        const desfez = await j
            .ev(`const H=await import(U("components/helpers/history")); H.undo(); await esp(800); return 1`)
            .then(async () => ordem(await show()).join(" "))
            .catch((e) => "erro " + e.message)
        ok("G5 Ctrl+Z desfaz o 'Voltar à ordem do Sirvo'", desfez === "f e d c b a h g", String(desfez))

        // ---------- H: {lista_turma} num modelo, sem código novo (a Rebeca não tem foto: o slide dela usa o "sem foto")
        await j.ev(`const e=document.querySelector('[data-acao=lista-modelo]'); e.value="alianca_lista_foto_textos"; e.dispatchEvent(new Event("change")); await esp(1200); return 1`)
        await j.ev(`S.templates.update(t=>{ t["alianca_lista_sem_foto"].items.push({ style:"top:700px;left:160px;width:1600px;height:70px;", align:"", lines:[{ align:"text-align: center;", text:[{ value:"{lista_turma}", style:"font-family: CMGSans;font-size: 44px;color: #f1d278;" }] }] }); return t }); return 1`)
        const sH = await aguardar("turma", async () => {
            const s = await show()
            return textosDe(s, "d").includes("Turma de novembro") ? s : null
        })
        ok("H1 {lista_turma} aparece no slide de quem tem o campo", !!sH, textosDe(await show(), "d").join(" | "))
        ok("H2 nenhum {lista_…} sobra", !/\{lista_/.test(JSON.stringify((await show())?.slides || {})))
        await print("leva-k-lista-apresentacao-final")
    }
    // o editor de modelo com as fichas "Campos desta Lista"
    await j.ev(`const L=await import(U("utils/aliancaSirvoLista")); L.editarModeloDaLista("alianca_lista_foto_textos", ()=>T.trocarTela("edit","botao-de-pagina")); await esp(1800); return 1`)
    // o editor pode demorar a desenhar na 1ª visita (Vite frio): espera as fichas em vez de um tempo fixo
    const lerFichas = () => j.ev(`return [...document.querySelectorAll('[data-acao=lista-ficha]')].map(e=>e.innerText.replace(/\\s+/g," ").trim())`)
    const fichas = (await aguardar("fichas", async () => ((await lerFichas()).length ? lerFichas() : null), 15000)) || []
    ok("H3 o editor do modelo mostra 'Campos desta Lista'" + (REAL ? "" : " com Turma nova"), fichas.length >= 2 && (REAL || fichas.some((f) => /Turma/.test(f) && /novo/.test(f))), JSON.stringify(fichas))
    await print(REAL ? "leva-k-lista-real-editor-modelo" : "leva-k-lista-editor-modelo")
    await j.ev(`T.trocarTela("show","segmentado"); await esp(600); return 1`)

    // ---------- J (revisão M4): o slide que o operador apaga não volta na passada seguinte; "Restaurar" traz de volta
    if (!REAL) {
        const sid = JSON.stringify(SID)
        const fId = JSON.stringify("li_" + K.f)
        const rot = `let r=null; A.sirvoRoteiro.subscribe((v)=>(r=v))();`
        await j.ev(`const H=await import(U("components/helpers/setShow")); const G=await import(U("utils/aliancaGravarShow")); const s=JSON.parse(JSON.stringify(get(S.showsCache)[${sid}])); const L=s.layouts[s.settings.activeLayout]; L.slides=L.slides.filter(x=>x.id!==${fId}); delete s.slides[${fId}]; H.setShow(${sid}, s); G.gravarNoDisco(${sid}); await esp(300); return 1`)
        for (let i = 0; i < 3; i++) {
            await j.ev(`${M} const L=await import(U("utils/aliancaSirvoLista")); ${rot} L.aplicarListaSirvo(${sid}, r); return 1`)
            await esperar(500)
        }
        const sJ = await show()
        ok("J1 entrada apagada pelo operador não volta (3 passadas, mesmo com Aplicar)", !slideDe(sJ, "f") && (sJ?.settings?.aliancaLista?.tiradas || []).includes(K.f), JSON.stringify(sJ?.settings?.aliancaLista?.tiradas))
        await j.ev(`${M} const L=await import(U("utils/aliancaSirvoLista")); const e=L.restaurarEntradasTiradas(${sid}); await esp(300); ${rot} L.aplicarListaSirvo(${sid}, r); return e`)
        const sJ2 = await aguardar("f volta", async () => {
            const s = await show()
            return slideDe(s, "f") ? s : null
        })
        ok("J2 'Restaurar entradas tiradas' traz a entrada de volta", !!sJ2 && !sJ2.settings.aliancaLista.tiradas)
    }

    // ---------- I
    const f = await j.ev(`const F=await import(U("utils/aliancaFalha")); return JSON.stringify(get(F.falhas).map(x=>x.onde||x.id||x))`)
    ok("I rodada sem falha alta", f === "[]", f)
} catch (erro) {
    ok("ERRO " + (erro?.message || erro), false)
}

j.fechar()
saida?.fechar()
main?.fechar()
if (falhas.length) {
    console.error(`\nt43-lista: ${falhas.length} passo(s) falharam:\n  - ${falhas.join("\n  - ")}`)
    process.exit(1)
}
console.log("\nt43-lista: tudo ok")
process.exit(0)
