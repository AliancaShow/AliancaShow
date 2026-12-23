// Rodada da cabine, 18/nov, fase 3 (C4): Configuracoes e propriedades do Editar no tema Luz. Cliques e teclas REAIS (nunca force) contra o Show de dev.
//   node scripts/prova-culto/t13-cabine3.mjs <pasta-de-prints>
//   (A casca, B pele, C e G rascunho, D blocos e J abas sairam na leva 44: a pagina e outra e quem prova e o t45-configuracoes.mjs)
//   E  propriedades do Editar: secoes com fio, Mais/Avancado recolhidos com resumo, grupo de botoes em pastilha, campos na mesma pele
//   H  mapa das telas: clicar NAO move (confirmacao inline, Mover em outro pixel e inerte ~1 s), recusas altas (cabine, ocupada, so-rede, travada), Desfazer 10 s
//   I  interruptores de NDI/RTMP/WebRTC/Blackmagic: desligar no ar pede confirmacao; Blackmagic desligado limpa a resolucao forcada
//   F  a janela de SAIDA nao recebeu a pele (sem data-tema, sem tokens, sem .luz-pele) e EXISTE uma janela de saida (senao a prova falha: nao provou)
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const saida = process.argv[2] || "prints-cabine3"
mkdirSync(saida, { recursive: true })
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal")
const dom = (expr) => j.ev(`return ${expr}`)
async function print(nome) {
    await esperar(600)
    try {
        const d = await j.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } })
        writeFileSync(join(saida, nome + ".png"), Buffer.from(d.result.data, "base64"))
        console.log("print", nome)
    } catch (e) {
        console.log("print", nome, "(sem captura)")
    }
}
/** clique REAL no elemento (acha, rola, confere que ele e o que esta sob o cursor) */
async function clique(expr) {
    const a = await localizar(j, expr)
    if (!a.ok) throw new Error("alvo nao clicavel: " + a.motivo + " :: " + expr)
    await clicarEm(j, a.x, a.y)
}
// o valor que um token Luz resolve no navegador (a prova compara com isto, nunca com um numero escrito aqui)
const token = (css) => dom(`(()=>{const p=document.createElement("div"); p.className="luz-pele"; p.style.cssText=${JSON.stringify(css)}; document.body.appendChild(p); const s=getComputedStyle(p); const r={bg:s.backgroundColor,bd:s.borderTopColor,c:s.color,rad:s.borderTopLeftRadius}; p.remove(); return r})()`)
const cs = (expr, props) => dom(`(()=>{const e=${expr}; if(!e) return null; const s=getComputedStyle(e); const o={}; for(const p of ${JSON.stringify(props)}) o[p]=s[p]; return o})()`)
const aba = (id) => j.ev(`S.settingsTab.set(${JSON.stringify(id)}); await esp(900); return 1`)
const cabine = () => dom(`document.querySelector('[data-acao=pagina-cabecalho]').innerText.replace(/\\s+/g," ").trim()`)

const guardado = await j.ev(`return {estilos:Object.keys(get(S.styles)), visuais:get(S.special).aliancaVisuais}`)
try {
    await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    await j.ev(`S.activePopup.set(null); T.trocarTela("show","segmentado"); await esp(700); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(1500); return 1`)

    // ---------- H: mapa das telas (telas FALSAS pelo gancho de dev: esta maquina tem um monitor so)
    // monitores REAIS (1, 2 ou 3, com x negativo) + 3 falsas a direita de todos; a cabine e a real que contem o centro da janela
    const X0 = await j.ev(`const M=await import(U("IPC/main")); const reais=await M.requestMain("GET_DISPLAYS"); const X0=Math.max(...reais.map(r=>r.bounds.x+r.bounds.width))
const F=(id,x)=>({id,internal:false,bounds:{x,y:0,width:1920,height:1080}})
globalThis.__telasDoSistemaFalsas=[...reais,F(900002,X0),F(900003,X0+1920),F(900004,X0+3840)]
globalThis.__nReais=reais.length
const base={enabled:false,out:{},style:Object.keys(get(S.styles))[0]||""}
const b=(x)=>({x,y:0,width:1920,height:1080})
S.outputs.update(a=>{a.c4_mapa={...base,name:"Telão C4",screen:"900002",bounds:b(X0)}; a.c4_outra={...base,enabled:true,name:"Retorno C4",screen:"900003",bounds:b(X0+1920)}; a.c4_ndi={...base,name:"NDI C4",invisible:true,ndi:true}; a.c4_trav={...base,name:"Travada C4",screen:"900002",bounds:b(X0),boundsLocked:true}; return a})
S.currentOutputSettings.set("c4_mapa"); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(700); return X0`)
    await aba("display_settings")
    // leva 44: o mapa abre dentro da linha Monitor da tela escolhida
    const abrirMapa = async () => (await dom(`!!document.querySelector('[data-acao=saidas-mapa-telas]')`)) || (await clique(`document.querySelector('[data-acao=saida-monitor]')`), await esperar(700))
    await abrirMapa()
    const tela = (id) => `document.querySelector('[data-acao=saidas-mapa-telas] .tela[data-tela="${id}"]')`
    const st = () => dom(`(()=>{const o=get(S.outputs).c4_mapa; return {screen:o.screen,x:o.bounds.x,enabled:o.enabled}})()`)
    const recusa = () => dom(`document.querySelector('[data-acao=saidas-mapa-recusa]')?.innerText||""`)
    const nReais = await dom(`globalThis.__nReais`)
    const h0 = await dom(`({n:document.querySelectorAll('[data-acao=saidas-mapa-telas] .tela').length, minha:document.querySelector('[data-acao=saidas-mapa-telas] .tela.minha')?.dataset.tela})`)
    ok("H0 o mapa mostra as telas reais + 3 falsas", h0.n === nReais + 3, JSON.stringify(h0))
    const realId = await dom(`(()=>{const cx=window.screenX+window.outerWidth/2, cy=window.screenY+window.outerHeight/2; const d=globalThis.__telasDoSistemaFalsas.find(x=>cx>=x.bounds.x&&cx<x.bounds.x+x.bounds.width&&cy>=x.bounds.y&&cy<x.bounds.y+x.bounds.height); return String(d.id)})()`)
    await clique(tela(realId))
    await esperar(500)
    ok("H1 clicar na tela da CABINE recusa em voz alta e nao move", /cabine/.test(await recusa()) && (await st()).screen === "900002", await recusa())
    await print("c4-9-mapa-recusa")
    await clique(tela(900003))
    await esperar(500)
    ok("H2 clicar em tela ocupada por outra saida recusa dizendo qual", /Retorno C4/.test(await recusa()) && (await st()).screen === "900002", await recusa())
    await clique(tela(900004))
    await esperar(400)
    const pedido = await dom(`(()=>{const b=document.querySelector('[data-acao=saidas-mapa-confirma]'); const m=document.querySelector('[data-acao=saidas-mapa-mover]'); const t=${tela(900004)}.getBoundingClientRect(); const r=m?.getBoundingClientRect(); return b?{t:b.innerText.replace(/\\s+/g," ").trim(), inerte:m.disabled, cancelar:!!document.querySelector('[data-acao=saidas-mapa-cancelar]'), sobre:r? (r.left<t.right&&r.right>t.left&&r.top<t.bottom&&r.bottom>t.top):null}:null})()`)
    ok("H3 clicar numa tela livre ABRE a confirmacao no mapa, sem mover, com o botao Mover inerte", !!pedido && new RegExp(`Mover Telão C4 para Monitor ${nReais + 3}\?`).test(pedido.t) && pedido.inerte && pedido.cancelar && (await st()).screen === "900002", JSON.stringify(pedido))
    ok("H4 o botao Mover fica em outro pixel que a tela clicada", pedido && pedido.sobre === false, JSON.stringify(pedido))
    await print("c4-10-mapa-confirma")
    await esperar(1300)
    ok("H5 depois de ~1 s o Mover acorda", await dom(`!document.querySelector('[data-acao=saidas-mapa-mover]').disabled`))
    await clique(`document.querySelector('[data-acao=saidas-mapa-cancelar]')`)
    await esperar(300)
    ok("H6 Cancelar fecha a confirmacao e nada mexeu", (await dom(`!document.querySelector('[data-acao=saidas-mapa-confirma]')`)) && (await st()).screen === "900002")
    await clique(tela(900004))
    await esperar(1400)
    await clique(`document.querySelector('[data-acao=saidas-mapa-mover]')`)
    await esperar(500)
    let e1 = await st()
    ok("H7 Mover move: tela e limites novos, sem ligar a janela (enabled segue false)", e1.screen === "900004" && e1.x === X0 + 3840 && e1.enabled === false, JSON.stringify(e1))
    ok('H8 aparece "Desfazer" logo depois de mover', await dom(`!!document.querySelector('[data-acao=saidas-mapa-desfazer]')`))
    await print("c4-11-mapa-desfazer")
    await clique(`document.querySelector('[data-acao=saidas-mapa-desfazer]')`)
    await esperar(500)
    e1 = await st()
    ok("H9 Desfazer restaura a tela e os limites anteriores", e1.screen === "900002" && e1.x === X0 && (await dom(`!document.querySelector('[data-acao=saidas-mapa-desfazer]')`)), JSON.stringify(e1))
    await clique(tela(900004))
    await esperar(1400)
    await clique(`document.querySelector('[data-acao=saidas-mapa-mover]')`)
    await esperar(10600)
    ok("H10 o Desfazer some sozinho em 10 s e a troca fica", (await dom(`!document.querySelector('[data-acao=saidas-mapa-desfazer]')`)) && (await st()).screen === "900004")
    await j.ev(`S.outputs.update(a=>{a.c4_mapa.screen="900002"; a.c4_mapa.bounds.x=${X0}; return a}); S.currentOutputSettings.set("c4_ndi"); await esp(600); return 1`)
    ok("H11 saida so de rede (NDI) nem mostra a linha Monitor: nao tem janela para mover", await dom(`!document.querySelector('[data-acao=saida-monitor]') && !document.querySelector('[data-acao=saidas-mapa-telas]')`))
    await j.ev(`S.currentOutputSettings.set("c4_trav"); await esp(600); return 1`)
    await abrirMapa()
    await clique(tela(900004))
    await esperar(500)
    ok("H12 saida com posicao travada (boundsLocked) recusa", /travada/.test(await recusa()) && (await dom(`!document.querySelector('[data-acao=saidas-mapa-confirma]')`)), await recusa())
    ok("H13 a dica do mapa diz a cor que de fato marca (vermelho)", await dom(`/^Vermelho/.test(document.querySelector('[data-acao=saidas-mapa] .cota').innerText)`))
    await j.ev(`delete globalThis.__telasDoSistemaFalsas; S.outputs.update(a=>{for(const k of Object.keys(a)) if(k.startsWith("c4_")) delete a[k]; return a}); S.currentOutputSettings.set("default"); await esp(500); return 1`)

    // ---------- I: interruptores de rede
    await aba("general")
    await j.ev(`const b={enabled:false,out:{},style:Object.keys(get(S.styles))[0]||"",invisible:true}
S.outputs.update(a=>{a.c4_rede={...b,name:"Rede C4",ndi:true}; return a}); S.currentOutputSettings.set("c4_rede"); return 1`)
    await aba("display_settings")
    const sw = (acao) => `document.querySelector('[data-acao=${acao}] [role=switch]')`
    const so = () => dom(`(()=>{const o=get(S.outputs).c4_rede; return {ndi:!!o.ndi,rtmp:!!o.rtmp,webrtc:!!o.webrtc,bm:!!o.blackmagic,fr:o.forcedResolution||null}})()`)
    await clique(sw("saida-ndi"))
    await esperar(400)
    ok("I1 desligar NDI de uma saida que NAO esta no ar vale direto (sem confirmacao)", !(await so()).ndi && !(await dom(`!!document.querySelector('[data-acao=saida-desligar-confirma]')`)))
    await clique(sw("saida-ndi"))
    await esperar(400)
    ok("I2 ligar NDI de novo vale direto", (await so()).ndi)
    // no ar: transmitindo por RTMP
    await j.ev(`S.outputs.update(a=>{a.c4_rede.rtmp=true; a.c4_rede.rtmpData={streaming:true,destinations:[{id:"d1",url:"rtmp://exemplo/live",key:"k",enabled:true}]}; return a}); await esp(600); return 1`)
    // transmitindo = no ar: o bloco Saida trava; destrava so para esta visita
    if (await dom(`!!document.querySelector('[data-acao=saida-destravar]')`)) await clique(`document.querySelector('[data-acao=saida-destravar]')`)
    await esperar(400)
    if (!(await dom(`!!document.querySelector('[data-acao=saida-rtmp]')`))) await clique(`document.querySelector('[data-acao=saida-rede-mais]')`)
    await esperar(400)
    await clique(sw("saida-rtmp"))
    await esperar(500)
    const cf = await dom(`(()=>{const b=document.querySelector('[data-acao=saida-desligar-confirma]'); return b?b.innerText.replace(/\\s+/g," ").trim():null})()`)
    ok("I3 desligar RTMP TRANSMITINDO pede confirmacao e nao desliga ainda", !!cf && /Desligar a transmissão/.test(cf) && (await so()).rtmp === true, String(cf))
    ok("I4 o interruptor volta ao valor real enquanto espera (continua ligado)", await dom(`document.querySelector('[data-acao=saida-rtmp] [role=switch]').getAttribute('aria-checked')==='true'`))
    await print("c4-12-desligar-no-ar")
    await clique(`document.querySelector('[data-acao=saida-desligar-nao]')`)
    await esperar(300)
    ok("I5 Cancelar mantem o RTMP ligado", (await so()).rtmp === true && (await dom(`!document.querySelector('[data-acao=saida-desligar-confirma]')`)))
    await clique(sw("saida-rtmp"))
    await esperar(400)
    await clique(`document.querySelector('[data-acao=saida-desligar-sim]')`)
    await esperar(500)
    ok("I6 confirmar desliga o RTMP", (await so()).rtmp === false)
    // WebRTC e NDI com a saida transmitindo (a trava e da saida, como a do Habilitada)
    await j.ev(`S.outputs.update(a=>{a.c4_rede.webrtc=true; a.c4_rede.webrtcData={streaming:true,url:"https://x"}; return a}); await esp(600); return 1`)
    await clique(sw("saida-webrtc"))
    await esperar(400)
    ok("I7 WebRTC transmitindo tambem pede confirmacao", (await so()).webrtc === true && (await dom(`/Desligar a transmissão/.test(document.querySelector('[data-acao=saida-desligar-confirma]')?.innerText||"")`)))
    await clique(`document.querySelector('[data-acao=saida-desligar-nao]')`)
    await esperar(300)
    await clique(sw("saida-ndi"))
    await esperar(400)
    ok("I8 NDI com a saida transmitindo pede confirmacao (derrubaria a fonte na rede)", (await so()).ndi === true && (await dom(`/Desligar .*NDI/.test(document.querySelector('[data-acao=saida-desligar-confirma]')?.innerText||"")`)))
    await clique(`document.querySelector('[data-acao=saida-desligar-nao]')`)
    // Blackmagic desligado limpa forcedResolution
    await j.ev(`S.outputs.update(a=>{a.c4_rede.webrtc=false; a.c4_rede.webrtcData={}; a.c4_rede.rtmpData={}; a.c4_rede.blackmagic=true; a.c4_rede.forcedResolution={width:1280,height:720}; return a}); await esp(700); return 1`)
    await esperar(400)
    await clique(sw("saida-blackmagic"))
    await esperar(500)
    const b1 = await so()
    ok("I9 desligar o Blackmagic limpa a resolucao forcada (como o fluxo original)", b1.bm === false && b1.fr === null, JSON.stringify(b1))
    await j.ev(`S.outputs.update(a=>{delete a.c4_rede; return a}); S.currentOutputSettings.set("default"); await esp(400); return 1`)

    // ---------- F: a saida nao recebeu a pele
    let s = null
    try {
        s = await abrir("saida")
    } catch (e) {
        s = null
    }
    ok("F0 existe uma janela de saida aberta para provar (sem ela a prova nao provou nada)", !!s)
    if (s) {
        const r = await s.avaliar(`return {tema: document.body.dataset.tema || null, campoH: getComputedStyle(document.body).getPropertyValue('--luz-campo-h').trim(), pele: document.querySelectorAll('.luz-pele').length}`)
        ok("F1 a janela de saida nao tem data-tema, nao define o token novo e nao tem .luz-pele", r.tema === null && r.campoH === "" && r.pele === 0, JSON.stringify(r))
        s.fechar()
    }

    // ---------- E: propriedades do Editar
    const campo = await token("background: var(--luz-campo); border: 1px solid var(--luz-borda); color: var(--luz-texto)")
    await j.ev(`S.activePopup.set(null); const p=get(S.projects); const alvo=Object.entries(p).find(([k,v])=>(v.shows||[]).some(s=>(s.type===undefined||s.type==="show")))
S.activeProject.set(alvo[0]); const i=alvo[1].shows.findIndex(s=>(s.type===undefined||s.type==="show"))
const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([alvo[1].shows[i].id])
S.activeShow.set({id:alvo[1].shows[i].id,index:i,type:"show"}); S.activeDrawerTab.set("shows"); await esp(900)
T.trocarTela("edit","segmentado"); await esp(1200)
S.activeEdit.set({type:"show",slide:0,items:[0],showId:get(S.activeShow).id}); await esp(1500); return 1`)
    const painel = `document.querySelector('[data-acao=editar-ferramentas]')`
    // leva 44: o painel tem abas (Ficha, Slide, Texto); as abas ficam fora da pele dos campos
    await clique(`${painel}.querySelector('[data-aba=texto]')`)
    await esperar(700)
    ok("E1 os campos de propriedades adotaram a pele (classe de escopo)", await dom(`!!${painel}.querySelector('.luz-pele .textfield')`))
    // leva 44: no Editar o campo e o poco escuro (--luz-entrada), nao o campo claro das Configuracoes
    const entrada = await token("background: var(--luz-entrada)")
    const ef = await cs(`${painel}.querySelector('.textfield')`, ["height", "borderTopWidth", "borderTopLeftRadius", "backgroundColor"])
    ok("E2 campos do Editar = mesma regua do board (44 px, borda 1 px, raio 6, fundo entrada)", ef && ef.height === "44px" && ef.borderTopWidth === "1px" && ef.borderTopLeftRadius === "6px" && ef.backgroundColor === entrada.bg, JSON.stringify(ef))
    ok("E3 so os ajustes em uso aparecem: nada de grupos Mais/Avancado, e ha o botao Adicionar ajuste", await dom(`!${painel}.querySelector('[data-acao=editar-grupo]') && !!${painel}.querySelector('[data-acao=ajuste-adicionar]')`))
    const pastilha = await dom(`(()=>{const b=[...${painel}.querySelectorAll('.highlight')][0]?.closest('button'); if(!b) return null; const g=b.parentElement; const c=getComputedStyle(g); return {h:c.height, gap:c.columnGap, ovf:c.overflow, hl:getComputedStyle(b.querySelector('.highlight')).display}})()`)
    ok("E5 B I U S: pastilha so (36 px, sem espaco entre botoes) e o .highlight antigo some", pastilha && pastilha.h === "36px" && (pastilha.gap === "0px" || pastilha.gap === "normal") && pastilha.hl === "none", JSON.stringify(pastilha))
    await print("c4-6-editar")
    await clique(`${painel}.querySelector('[data-acao=ajuste-adicionar]')`)
    await esperar(500)
    const lista = await dom(`[...document.querySelectorAll('[data-acao=ajuste-lista] [data-ajuste]')].map(b=>b.innerText.trim())`)
    const emUso = await dom(`[...${painel}.querySelectorAll('.uso')].map(b=>b.innerText.trim())`)
    ok(
        "E6 todo ajuste esta num lugar so: ou em uso, ou na lista (Contorno e Sombra do texto)",
        ["Contorno", "Sombra do texto"].every((n) => lista.includes(n) !== emUso.some((t) => t.startsWith(n))),
        JSON.stringify({ lista, emUso })
    )
    await print("c4-7-editar-ajustes")
    await tecla(j, "Escape")
} catch (e) {
    ok("a fumaca nao quebrou", false, String((e && e.stack) || e).slice(0, 400))
}
// as telas de teste ganham estilo proprio sozinhas: devolve telas, estilos e visuais como estavam
await j.ev(`const g=${JSON.stringify(guardado)}; S.outputs.update(o=>{for(const k of Object.keys(o)) if(k.startsWith("c4_")) delete o[k]; return o}); S.special.update(s=>({...s, aliancaVisuais:g.visuais})); await esp(300); S.styles.update(e=>{for(const k of Object.keys(e)) if(!g.estilos.includes(k)) delete e[k]; return e}); return 1`).catch(() => {})
await j.ev(`S.activePopup.set(null); S.currentOutputSettings.set("default"); T.trocarTela("show","segmentado"); return 1`).catch(() => {})
j.fechar()
console.log(falhas.length ? `\nFALHAS: ${falhas.length}\n - ${falhas.join("\n - ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
