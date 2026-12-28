// Leva 46 (André, 27/dez: "um botao de confirmacao antes de editar esses pontos delicados, ao inves de simplesmente impedir").
// Fumaca contra o Show de dev (CDP, FS_CDP_PORTA) no perfil de prova (FS_PERFIL_DIR). Tudo na tela MOSTRAR, com cliques reais.
//   A  arrastar um cartao para a categoria (eventos de arraste do navegador) e "Mover para" no botao direito
//   B  Ao terminar da categoria: pergunta com o numero de midias; Nao deixa como esta; Sim muda; Ctrl+Z desfaz
//   C  apagar a categoria pergunta; Nao deixa como esta
//   D  com um VIDEO no ar, trocar a midia de categoria e mudar a categoria inteira nao mexe no que esta no ar
//   E  perfil so-leitura: mover e ajuste proprio recusados
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const P = perfilDaProva()
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados)) throw new Error("recusado: o app não está no perfil de prova: " + dados)
const J = JSON.stringify
const FOTO = join(P, "midia", "f1.png")
const VIDEO = join(P, "midia", "v1.mp4")
const antes = await j.ev(`return { t: get(S.mediaTags), f: get(S.media)[${J(FOTO)}] || null, v: get(S.media)[${J(VIDEO)}] || null }`)

const cat = (id) => j.ev(`return get(S.mediaTags)[${J(id)}]?.aliancaPasta || null`)
const tags = (c) => j.ev(`return get(S.media)[${J(c)}]?.tags || []`)
const mouse = (type, x, y, button = "none", mais = {}) => j.enviar("Input.dispatchMouseEvent", { type, x, y, button, clickCount: type === "mouseMoved" ? 0 : 1, ...mais })
const direito = async (expr) => {
    const p = await localizar(j, expr)
    if (!p.ok) throw new Error(expr + ": " + p.motivo)
    await mouse("mouseMoved", p.x, p.y)
    await mouse("mousePressed", p.x, p.y, "right")
    await mouse("mouseReleased", p.x, p.y, "right")
    await esperar(500)
}
const item = (t) => j.ev(`const e=[...document.querySelectorAll('.contextMenu [role=menuitem]')].filter(e=>e.innerText.trim().startsWith(${J(t)})).sort((a,b)=>(b.innerText.trim()===${J(t)})-(a.innerText.trim()===${J(t)}))[0]; if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+Math.min(40,r.width/2),y:r.y+r.height/2}`)
const passar = async (t) => {
    const p = await item(t)
    if (!p) throw new Error("menu sem " + t)
    await mouse("mouseMoved", p.x - 15, p.y)
    await mouse("mouseMoved", p.x, p.y)
    await esperar(500)
}
const clicar = async (t) => {
    const p = await item(t)
    if (!p) throw new Error("menu sem " + t)
    await clicarEm(j, p.x, p.y)
    await esperar(600)
}
const pergunta = () => j.ev(`return document.querySelector('.popup')?.innerText.replace(/\\s+/g," ").trim() || ""`)
const responder = async (r) => {
    const b = await localizar(j, `[...document.querySelectorAll('.popup button')].find(b=>${r}.test(b.innerText.trim()))`)
    if (!b.ok) throw new Error("sem botao " + r + ": " + b.motivo)
    await clicarEm(j, b.x, b.y)
    await esperar(700)
}
const linha = (id) => `document.querySelector('[data-aba="pasta:${id}"]')`
const cartao = `[...document.querySelectorAll('.grid [id], .grid .main, .grid .selectElem')].find(e=>e.innerText?.trim().startsWith("f1")||e.querySelector?.('[data-title*="f1.png"]'))`

try {
    await j.ev(`MODO("culto"); await esp(500)
S.mediaTags.update(a=>({...a, t49a:{name:"T49 A",color:"",aliancaPasta:{fim:"repetir",camada:"fundo"}}, t49b:{name:"T49 B",color:"",aliancaPasta:{fim:"parar",camada:"frente",ajuste:"fill"}}}))
S.media.update(m=>{m[${J(FOTO)}]={tags:["t49a","alianca:bib"]}; m[${J(VIDEO)}]={tags:["t49a","alianca:bib"]}; return m})
S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),enabled:true,activeSubTab:"pasta:t49a"}; return a}); return 1`)
    await esperar(1800)
    ok("A0 a tela é a Mostrar", (await j.ev(`return get(T.tela)`)) === "mostrar")

    // A
    const de = await localizar(j, cartao)
    const para = await localizar(j, linha("t49b"))
    if (de.ok && para.ok) {
        // o arraste do cartao com os eventos do navegador (dragstart, dragenter, dragover, drop, dragend), nos elementos sob o cursor
        await j.ev(`const dt=new DataTransfer(); const ev=(el,t,p)=>el.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:dt,clientX:p.x,clientY:p.y}))
const a={x:${de.x},y:${de.y}}, b={x:${para.x},y:${para.y}}; const o=document.elementFromPoint(a.x,a.y).closest('[draggable=true]')||document.elementFromPoint(a.x,a.y)
o.dispatchEvent(new MouseEvent("mousedown",{bubbles:true,cancelable:true,button:0,buttons:1,clientX:a.x,clientY:a.y})); await esp(60); ev(o,"dragstart",a); await esp(150)
const d=()=>document.elementFromPoint(b.x,b.y); ev(d(),"dragenter",b); await esp(80); ev(d(),"dragover",b); await esp(80); ev(d(),"drop",b); ev(o,"dragend",b); await esp(700); return 1`)
    }
    ok("A1 soltar o cartão na categoria move a mídia no Mostrar", (await tags(FOTO)).includes("t49b"), J([de.ok, para.ok, await tags(FOTO)]))
    await j.ev(`S.selected.set({id:null,data:[]}); S.drawerTabsData.update(a=>{a.media={...a.media,activeSubTab:"pasta:t49b"}; return a}); await esp(1200); return 1`)
    await direito(cartao)
    ok("A2 o menu da foto tem Mover para e Ajuste na tela", !!(await item("Mover para")) && !!(await item("Ajuste na tela")))
    await passar("Mover para")
    await clicar("T49 A")
    ok("A3 Mover para: a mídia volta para a outra categoria", (await tags(FOTO)).includes("t49a"), J(await tags(FOTO)))

    // D: video no ar
    const saida = await abrir("saida")
    const noAr = async () => ({
        o: await j.ev(`return Object.values(get(S.outputs)).filter(o=>o.enabled&&!o.stageOutput).map(o=>o.out?.background||null)`),
        v: await saida.avaliar(`return [...document.querySelectorAll('video')].map(e=>({src:e.currentSrc||e.src,loop:e.loop,parado:e.paused,fit:getComputedStyle(e).objectFit,mudo:e.muted,t:e.currentTime}))`)
    })
    await j.ev(`const O=await import(U("components/helpers/output")); const M=await import(U("components/helpers/media")); O.setOutput("background",{path:${J(VIDEO)},name:"v1",type:"video",loop:true,muted:true,...M.getMediaStyle(get(S.media)[${J(VIDEO)}],undefined)}); return 1`)
    await esperar(3000)
    const d0 = await noAr()
    ok("D0 há um vídeo tocando na janela de saída", d0.v.some((v) => v.src && !v.parado && v.t > 0) && d0.o.some(Boolean), J(d0.v))
    await j.ev(`const M=await import(U("utils/aliancaPastasMidia")); return M.moverArrastados([{path:${J(VIDEO)}}],"pasta:t49b")`)
    await esperar(1500)
    const d1 = await noAr()
    const igual = (a, b) => J(a.o) === J(b.o) && J(a.v.map(({ t, ...r }) => r)) === J(b.v.map(({ t, ...r }) => r))
    ok("D1 trocar a mídia no ar de categoria não muda nada no ar", igual(d0, d1), J(d1.v))

    // B: a categoria inteira
    await direito(linha("t49b"))
    await passar("Ao terminar")
    await clicar("Repetir")
    const p1 = await pergunta()
    ok("B1 pergunta antes, com o alcance e o que está no ar", /T49 B/.test(p1) && /repete/.test(p1) && /Vale para a mídia dela/.test(p1) && /O que está no ar agora não muda/.test(p1), p1)
    await responder("/^(Não|No)$/i")
    ok("B2 Não: nada muda", (await cat("t49b")).fim === "parar")
    await direito(linha("t49b"))
    await passar("Ao terminar")
    await clicar("Repetir")
    await responder("/^(Sim|Yes)$/i")
    ok("B3 Sim: muda", (await cat("t49b")).fim === "repetir")
    await esperar(800)
    ok("D2 mudar a categoria inteira não mexe no vídeo no ar", igual(d0, await noAr()), J((await noAr()).v))
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "z", { ctrl: true })
    await esperar(700)
    ok("B4 Ctrl+Z desfaz", (await cat("t49b")).fim === "parar")

    // C
    await direito(linha("t49b"))
    await clicar("Apagar categoria")
    ok("C1 apagar pergunta", /Apagar a categoria/.test(await pergunta()), await pergunta())
    await responder("/^(Não|No)$/i")
    ok("C2 Não: a categoria continua", !!(await cat("t49b")))

    // E
    const e = await j.ev(`const PR=await import(U("utils/profile")); const M=await import(U("utils/aliancaPastasMidia")); const pa=get(S.profiles), ap=get(S.activeProfile)
S.profiles.set({...pa,t49:{name:"L",color:null,image:"",access:{media:{global:"read"}}}}); S.activeProfile.set("t49"); await esp(200)
const leitura=PR.getAccess("media").global; const r=M.moverArrastados([{path:${J(FOTO)}}],"pasta:t49b"); M.ajusteProprio([${J(FOTO)}],{fit:"cover"}); const depois=get(S.media)[${J(FOTO)}]; S.activeProfile.set(ap); S.profiles.set(pa); return {leitura,r,depois}`)
    ok("E perfil só-leitura: mover e ajuste próprio recusados", e.leitura === "read" && e.r === false && e.depois.tags.includes("t49a") && !e.depois.fit, J(e))
} finally {
    await j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("background",null); S.activePopup.set(null); S.mediaTags.set(${J(antes.t)}); S.media.update(m=>{for(const [c,v] of [[${J(FOTO)},${J(antes.f)}],[${J(VIDEO)},${J(antes.v)}]]) if(v) m[c]=v; else delete m[c]; return m}); return 1`)
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join("; ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
