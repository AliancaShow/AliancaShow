// Leva 33 (miniaturas sem piscar). Fumaca contra o Show de dev (CDP), perfil de teste, 1920x1080. Sem cliques forcados.
//   node scripts/prova-culto/t28-miniaturas.mjs
// Prepara 200 PNG e 20 MP4 (copias do v1.mp4 do perfil) numa pasta do perfil, importa numa categoria nova e abre a grade (zoom 5).
//   M1  rolagem continua (roda a cada 16 ms por 1 s, sem pausa). A cada quadro pintado conta, dentro da grade: reservas vazias (filhos da grade
//       que nao sao .card), .card .loader e img.loading. Descida pelo que NAO foi visto: 0 reservas (loader so anotado). Subida pelo que JA foi
//       visto: 0 em tudo. (Com o codigo antigo, o debounce de 32 ms sem maxWait reprova aqui: e a prova de que o teste pega o problema.)
//   M2  sem o mouse na grade nao ha <video> na grade (zoom 5 e zoom 2)
//   M3  rolar com a roda por cima dos videos nao cria <video>
//   M4  custo no culto: Mostrar, video no ar, gaveta aberta na pasta de 200; quadros durante 10 setas (anotado, comparar com o codigo antigo)
import { copyFileSync, existsSync, mkdirSync } from "node:fs"
import { deflateSync } from "node:zlib"
import { abrir, clicarEm, esperar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const so = process.argv.includes("--so-m1")

// ---------------------------------------------------------------- arquivos de teste (pasta do perfil de teste)
const crc = (b) => {
    let c = ~0
    for (const x of b) {
        c ^= x
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
    return ~c >>> 0
}
function png(w, h, [r, g, b]) {
    const linha = Buffer.alloc(1 + w * 3)
    for (let x = 0; x < w; x++) linha.set([(r + x) & 255, g, (b + x * 2) & 255], 1 + x * 3)
    const raw = Buffer.concat(Array.from({ length: h }, () => linha))
    const bloco = (t, d) => {
        const len = Buffer.alloc(4)
        len.writeUInt32BE(d.length)
        const td = Buffer.concat([Buffer.from(t, "ascii"), d])
        const c = Buffer.alloc(4)
        c.writeUInt32BE(crc(td))
        return Buffer.concat([len, td, c])
    }
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(w, 0)
    ihdr.writeUInt32BE(h, 4)
    ihdr.set([8, 2, 0, 0, 0], 8)
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(raw)), bloco("IEND", Buffer.alloc(0))])
}

const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const midia = await j.ev(`return Object.values(get(S.mediaFolders))[0]?.path || ""`)
if (!midia || /[\\/](documents|documentos|appdata)[\\/]/i.test(midia)) throw new Error("recusado: pasta de midia fora do perfil de teste: " + midia)
const pasta = midia.replace(/[\\/]+$/, "") + "/t28"
if (!existsSync(pasta)) mkdirSync(pasta, { recursive: true })
const arquivos = []
const { writeFileSync } = await import("node:fs")
for (let i = 0; i < 200; i++) {
    const c = `${pasta}/i_t28_${String(i).padStart(3, "0")}.png`
    if (!existsSync(c)) writeFileSync(c, png(320, 180, [(i * 37) & 255, (i * 91) & 255, (i * 53) & 255]))
    arquivos.push(c)
}
for (let i = 0; i < 20; i++) {
    const c = `${pasta}/v_t28_${String(i).padStart(2, "0")}.mp4`
    if (!existsSync(c)) copyFileSync(`${midia}/v1.mp4`, c)
    arquivos.push(c)
}
console.log(`     ${arquivos.length} arquivos em ${pasta}`)

// ---------------------------------------------------------------- categoria e grade
const cat = await j.ev(`
  MODO("preparar"); await esp(500)
  const P=await import(U("utils/aliancaPastasMidia")); const B=await import(U("utils/aliancaBibliotecaMidia"))
  const ja=Object.entries(get(S.mediaTags)).find(([,t])=>t.aliancaPasta && t.name==="T28")
  const id=ja?ja[0]:P.criarPasta("T28")
  // a categoria nova abriria o nome em edicao (e, no codigo antigo, o painel ⚙ empurrando a grade): a fumaca mede so a grade
  P.pastaParaConfigurar.set(null); S.activeRename.set(null)
  B.importarCaminhos(${JSON.stringify(arquivos)}, id); await esp(500)
  S.mediaOptions.update(a=>({...a, mode:"grid", columns:5}))
  S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:"pasta:"+id};return a}); await esp(2500)
  return id`)
const GRADE = `[...document.querySelectorAll('.grid')].find(g=>getComputedStyle(g).overflowY==="auto" && g.querySelector(':scope > .card'))`
// o centro da parte da grade que esta DENTRO da janela (a roda tem de cair nela)
const CENTRO = `const g=${GRADE}; if(!g) return null; const r=g.getBoundingClientRect(); const t=Math.max(0,r.top), b=Math.min(innerHeight,r.bottom); return {x:r.x+r.width/2, y:(t+b)/2, w:r.width, h:Math.round(b-t), cartoes:g.querySelectorAll(':scope > *').length}`
const centro = await j.ev(CENTRO)
ok("grade da categoria T28 aberta e visivel", !!centro && centro.cartoes >= 200 && centro.h > 50, JSON.stringify({ cat, centro }))
if (!centro) process.exit(1)

// medidor: a cada quadro pintado (rAF + mensagem, que roda depois da pintura) conta o que a tela mostra dentro da grade
const MEDIDOR = `
  const g=${GRADE}; let R=g.getBoundingClientRect()
  const dentro=(e)=>{const r=e.getBoundingClientRect(); return r.height>0 && r.bottom>Math.max(0,R.top)+1 && r.top<Math.min(innerHeight,R.bottom)-1}
  window.__t28={on:true, q:[]}
  const medir=()=>{ R=g.getBoundingClientRect(); const res=[...g.children].filter(e=>!e.classList.contains("card") && dentro(e)).length
    const load=[...g.querySelectorAll('.card .loader')].filter(dentro).length
    const imgl=[...g.querySelectorAll('img.loading')].filter(dentro).length
    const vid=g.querySelectorAll('video').length
    window.__t28.q.push({res,load,imgl,vid,st:Math.round(g.scrollTop)}) }
  const ciclo=()=>{ if(!window.__t28.on) return; requestAnimationFrame(()=>{ const ch=new MessageChannel(); ch.port1.onmessage=()=>{ medir(); ciclo() }; ch.port2.postMessage(0) }) }
  ciclo(); return 1`
const PARAR = `window.__t28.on=false; await esp(50); const q=window.__t28.q; return {quadros:q.length, res:Math.max(0,...q.map(x=>x.res)), quadrosComRes:q.filter(x=>x.res).length, load:Math.max(0,...q.map(x=>x.load)), quadrosComLoad:q.filter(x=>x.load).length, imgl:Math.max(0,...q.map(x=>x.imgl)), quadrosComImgl:q.filter(x=>x.imgl).length, vid:Math.max(0,...q.map(x=>x.vid)), de:q[0]?.st, ate:q[q.length-1]?.st}`
async function roda(dy, ms = 1000, x = centro.x, y = centro.y) {
    const fim = Date.now() + ms
    while (Date.now() < fim) {
        await j.enviar("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy })
        await esperar(16)
    }
}
const longe = () => j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 })

// ---------------------------------------------------------------- M1
await longe()
await j.ev(`const g=${GRADE}; g.scrollTop=0; await esp(800); return 1`)
await j.ev(MEDIDOR)
await roda(100)
const desce = await j.ev(PARAR)
console.log("     M1 descida (nao visto):", JSON.stringify(desce))
ok("M1 descida pelo que nao foi visto: 0 reservas vazias na tela", desce.quadros > 20 && desce.res === 0, `max ${desce.res} em ${desce.quadrosComRes}/${desce.quadros} quadros`)
// aquece: passa devagar por tudo (as miniaturas ficam prontas no disco e na memoria) e espera assentar
const alturas = await j.ev(`const g=${GRADE}; return {sh:g.scrollHeight, ch:g.clientHeight}`)
const passoAq = Math.max(60, Math.floor(alturas.ch / 2))
for (let t = 0; t <= alturas.sh; t += passoAq) await j.ev(`const g=${GRADE}; g.scrollTop=${t}; await esp(300); return 1`)
for (let t = alturas.sh; t >= 0; t -= passoAq) await j.ev(`const g=${GRADE}; g.scrollTop=${t}; await esp(150); return 1`)
await j.ev(`const g=${GRADE}; g.scrollTop=g.scrollHeight; await esp(2500); return 1`)
await j.ev(MEDIDOR)
await roda(-100)
const sobe = await j.ev(PARAR)
console.log("     M1 subida (ja visto):", JSON.stringify(sobe))
ok("M1 subida pelo que ja foi visto: 0 reservas vazias", sobe.quadros > 20 && sobe.res === 0, `max ${sobe.res} em ${sobe.quadrosComRes}/${sobe.quadros} quadros`)
ok("M1 subida pelo que ja foi visto: 0 spinners (.card .loader)", sobe.load === 0, `max ${sobe.load} em ${sobe.quadrosComLoad}/${sobe.quadros} quadros`)
ok("M1 subida pelo que ja foi visto: 0 img.loading", sobe.imgl === 0, `max ${sobe.imgl} em ${sobe.quadrosComImgl}/${sobe.quadros} quadros`)

// ---------------------------------------------------------------- M1b (revisao I2): a area da biblioteca cresce SEM rolar
const area = await j.ev(`
  const E=await import(U("utils/aliancaTelaEstado")); const antes=get(E.aliancaTela)
  { const g0=${GRADE}; g0.scrollTop=Math.floor(g0.scrollHeight/2) } await esp(1500)
  window.__t28area={antes}; return {bib:antes.bib}`)
await j.ev(MEDIDOR)
await j.ev(`const E=await import(U("utils/aliancaTelaEstado")); E.aliancaTela.update(a=>({...a, bib:(a.bib||300)+400})); await esp(1200); return 1`)
const cresce = await j.ev(PARAR)
const depoisArea = await j.ev(`const g=${GRADE}; return Math.round(g.getBoundingClientRect().height)`)
console.log("     M1b area maior:", JSON.stringify({ bibAntes: area.bib, alturaDaGrade: depoisArea, ...cresce }))
ok("M1b a biblioteca cresce sem rolar: 0 reservas vazias na vista", cresce.quadros > 10 && cresce.res === 0 && depoisArea > centro.h + 100, `max ${cresce.res} em ${cresce.quadrosComRes}/${cresce.quadros} quadros; grade ${centro.h} -> ${depoisArea} px`)
await j.ev(`const E=await import(U("utils/aliancaTelaEstado")); E.aliancaTela.set(window.__t28area.antes); await esp(800); return 1`)

if (!so) {
    // ---------------------------------------------------------------- M2
    await longe()
    await esperar(800)
    const m2a = await j.ev(`return document.querySelectorAll('.grid video').length`)
    ok("M2 sem o mouse na grade, zoom 5: nenhum <video>", m2a === 0, String(m2a))
    await j.ev(`S.mediaOptions.update(a=>({...a, columns:2})); await esp(2500); return 1`)
    const m2b = await j.ev(`const g=${GRADE}; g.scrollTop=g.scrollHeight; await esp(2500); return document.querySelectorAll('.grid video').length`)
    ok("M2 sem o mouse na grade, zoom 2 (cartao grande): nenhum <video>", m2b === 0, String(m2b))
    await j.ev(`S.mediaOptions.update(a=>({...a, columns:5})); await esp(2000); return 1`)

    // ---------------------------------------------------------------- M3
    const c3 = await j.ev(`{ const g0=${GRADE}; g0.scrollTop=g0.scrollHeight } await esp(1200); ${CENTRO}`)
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: c3.x, y: c3.y })
    await j.ev(MEDIDOR)
    await roda(-60, 800, c3.x, c3.y)
    const m3 = await j.ev(PARAR)
    ok("M3 rolar com a roda por cima dos videos nao cria <video>", m3.vid === 0, JSON.stringify({ vid: m3.vid, quadros: m3.quadros }))
    await longe()

    // ---------------------------------------------------------------- M4 (anotado)
    const prep = await j.ev(`
      const p=get(S.projects); const alvo=Object.entries(p).find(([k,v])=>(v.shows||[]).some(s=>(s.type===undefined||s.type==="show")))
      if(!alvo) return {sem:"projeto com show"}
      MODO("culto"); S.activeProject.set(alvo[0]); await esp(700)
      const out=Object.keys(get(S.outputs)).find(id=>!get(S.outputs)[id].stageOutput)
      const v=${JSON.stringify(pasta + "/v_t28_00.mp4")}
      S.outputs.update(o=>{o[out].out={...(o[out].out||{}), background:{path:v, type:"video", loop:true}}; return o}); await esp(800)
      S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:"pasta:"+${JSON.stringify(cat)}};return a}); await esp(1500)
      document.querySelector('[data-acao="lista-roteiro"] button.item')?.click(); await esp(900)
      const s=document.querySelector('[data-acao="grade-slides"] .grid > *'); if(!s) return {sem:"slide"}
      const r=s.getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2, cartoes:document.querySelectorAll('[data-acao=midia-cartao]').length}`)
    if (prep.sem) console.log("     M4 pulado: sem " + prep.sem)
    else {
        await clicarEm(j, prep.x, prep.y)
        await esperar(600)
        await j.ev(`document.activeElement?.blur?.(); window.__m4={on:true,q:[],t:performance.now()}; const c=()=>{ if(!window.__m4.on) return; requestAnimationFrame((t)=>{ window.__m4.q.push(t-window.__m4.t); window.__m4.t=t; c() }) }; c(); return 1`)
        const t0 = Date.now()
        for (let i = 0; i < 10; i++) {
            await tecla(j, "ArrowRight")
            await esperar(250)
        }
        const m4 = await j.ev(`window.__m4.on=false; const q=window.__m4.q.slice(1).sort((a,b)=>a-b); const soma=q.reduce((a,b)=>a+b,0); return {quadros:q.length, medio:+(soma/q.length).toFixed(1), p95:+q[Math.floor(q.length*0.95)].toFixed(1), max:+q[q.length-1].toFixed(1), acima33:q.filter(x=>x>33.4).length}`)
        console.log(`     M4 (anotar no PR) 10 setas em ${Date.now() - t0} ms, gaveta com ${prep.cartoes} cartoes, video no ar: ${JSON.stringify(m4)}`)
        await j.ev(`S.outputs.update(o=>{Object.values(o).forEach(x=>x.out={}); return o}); await esp(300); return 1`)
    }
}

await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
console.log(falhas.length ? `\nt28: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nt28: tudo ok")
process.exit(falhas.length ? 1 : 0)
