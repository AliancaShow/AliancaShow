// Cabine-5 (19/nov, PC da igreja). Fumaca contra o Show de dev (CDP). Sem cliques forcados.
//   node scripts/prova-culto/t15-cabine5.mjs
//   A  Configuracoes com fundo no ar e fade longo: enquanto o fade de saida da previa do No ar roda, so UM corpo aparece e ele tem a altura toda
//   B  arvore da Biblia sem "Colecoes"/"Nova colecao"; "＋ biblia" no fim
//   C  biblioteca de midia: a pasta do disco virou categoria; nenhuma pasta do disco na arvore; tirar da biblioteca + Ctrl+Z; offline aparece
//   D  Configuracoes > Geral: "Troca de fundo" (Fade / Corte seco) grava a transicao global de midia
//   C9-C16 (leva 33): Lixeira em lote (recusa sem caixa); apagar categoria vinda do disco nao renasce; Ctrl+Z; nada destrutivo no Mostrar;
//          o que esta no ar sai do lote
import { abrir, clicarEm, esperar, localizar } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })

// ---------------------------------------------------------------- A
await j.ev(`MODO("culto"); return 1`)
await esperar(800)
const fundo = await j.ev(`
  const cfg=get(S.dataPath); const out=Object.keys(get(S.outputs))[0]
  S.transitionData.update(a=>({...a, media:{type:"fade",duration:3000,easing:"linear"}}))
  const midia=Object.values(get(S.mediaFolders))[0]?.path
  const path=midia+"/f1.png"
  S.outputs.update(o=>{o[out].out={...(o[out].out||{}), background:{path, type:"image"}}; return o})
  await esp(3500)
  return path`)
ok("A0 fundo no ar", !!fundo, fundo)
const corpos = await j.ev(`
  T.trocarTela("settings","segmentado"); await esp(250)
  const tela=document.querySelector(".tela"); const th=tela.getBoundingClientRect().height
  const cs=[...tela.querySelectorAll(":scope > .corpo")].map(c=>({pag:c.dataset.pagina||"mostrar", h:Math.round(c.getBoundingClientRect().height), vis:getComputedStyle(c).display!=="none"}))
  return {th:Math.round(th), cs}`)
const visiveis = corpos.cs.filter((c) => c.vis)
ok("A1 so um corpo visivel durante o fade", visiveis.length === 1, JSON.stringify(corpos))
ok("A2 o visivel e Configuracoes", visiveis[0]?.pag === "settings", visiveis[0]?.pag)
ok("A3 Configuracoes com a altura toda (nao a metade)", visiveis[0] && visiveis[0].h > corpos.th * 0.8, `${visiveis[0]?.h} de ${corpos.th}`)
console.log("     (corpos no DOM nesse instante: " + corpos.cs.length + (corpos.cs.length > 1 ? " — o cenario do defeito se reproduziu" : " — o fade ja tinha acabado") + ")")
// Svelte 3: o grupo de saida do corpo antigo as vezes NAO termina (fica no DOM, escondido, enquanto se esta na pagina). Relatado, nao reprovado:
// o conserto da cabine-5 e ele nao aparecer; ele sai quando se volta ao Mostrar (A4).
await esperar(3500)
const preso = await j.ev(`return [...document.querySelectorAll(".tela > .corpo")].length`)
console.log("     corpos no DOM 3,5 s depois do fade (ainda em Configuracoes): " + preso)
await j.ev(`S.transitionData.update(a=>({...a, media:{type:"fade",duration:800,easing:"sine"}})); const out=Object.keys(get(S.outputs))[0]; S.outputs.update(o=>{o[out].out={}; return o}); MODO("culto"); return 1`)
await esperar(2500)
const depois = await j.ev(`return [...document.querySelectorAll(".tela > .corpo")].map(c=>c.dataset.pagina||"mostrar").join(",")`)
ok("A4 voltando ao Mostrar sobra um corpo so", depois === "mostrar", depois)

// ---------------------------------------------------------------- B
const biblia = await j.ev(`
  const {default:_x}=await import(U("utils/aliancaArvoreLogica")).catch(()=>({}))
  S.activeDrawerTab?.set?.("scripture"); S.drawerTabsData.update(d=>({...d, scripture:{...(d.scripture||{}), activeSubTab:d.scripture?.activeSubTab||""}}))
  await esp(800)
  const txt=document.body.innerText
  return {colecoes:/Cole[cç][oõ]es/.test(txt), nova:/Nova cole[cç][aã]o/i.test(txt), add:[...document.querySelectorAll('[data-acao="arvore-add"]')].map(b=>b.textContent.trim())}`)
ok("B1 sem titulo Colecoes", !biblia.colecoes)
ok("B2 sem botao Nova colecao", !biblia.nova)
console.log("     linhas ＋ na arvore: " + JSON.stringify(biblia.add))

// ---------------------------------------------------------------- C
const raizMidia = await localizar(j, `[...document.querySelectorAll("button.no")].find(b=>b.querySelector(".nome")?.textContent.trim()==="Mídia")`)
if (raizMidia.ok) await clicarEm(j, raizMidia.x, raizMidia.y)
else await j.ev(`MODO("culto"); await esp(300); S.activeDrawerTab.set("media"); await esp(600); return 1`) // leva 44: a Midia e uma aba da biblioteca
await esperar(900)
// a migracao roda ao abrir a Midia (o perfil tem `media` cheio: nao espera os 15 s)
let mig = null
for (let i = 0; i < 20 && !mig?.cat; i++) {
    await esperar(1000)
    mig = await j.ev(`const t=get(S.mediaTags); const cat=Object.entries(t).find(([,x])=>x.aliancaPasta && (x.aliancaDeDisco||[]).length); const m=get(S.media); const f1=Object.keys(m).find(k=>/f1\\.png$/i.test(k)); return {cat:cat?cat[0]:null, nome:cat?cat[1].name:null, f1, tagsF1:f1?m[f1].tags:null}`)
}
ok("C1 a pasta do disco do perfil virou categoria", !!mig?.cat, JSON.stringify(mig))
ok("C2 f1 entrou na biblioteca, na categoria", !!mig?.tagsF1?.includes("alianca:bib") && mig.tagsF1.includes(mig.cat), JSON.stringify(mig?.tagsF1))
ok("C3 nenhuma pasta do disco na arvore", (await j.ev(`return document.querySelectorAll('[class*="#category_media_button"]').length`)) === 0)
ok("C4 (26/nov) 'importar mídia' saiu da arvore: mora no ＋ do cabecalho", (await j.ev(`return ![...document.querySelectorAll('[data-acao="arvore-add"]')].some(b=>/importar m/.test(b.textContent))`)) === true)
// tirar da biblioteca e Ctrl+Z
const tirar = await j.ev(`
  MODO("preparar"); await esp(500)
  const B=await import(U("utils/aliancaBibliotecaMidia")); const H=await import(U("components/helpers/history"))
  const f1=${JSON.stringify(mig?.f1 || "")}
  const n=B.tirarDaBiblioteca([f1]); await esp(300); const depois=get(S.media)[f1]?.tags||[]
  H.undo(); await esp(500); const desfeito=get(S.media)[f1]?.tags||[]
  return {n, depois, desfeito}`)
ok("C5 tirar da biblioteca: sai a marca e a categoria", tirar.n === 1 && !tirar.depois.includes("alianca:bib") && !tirar.depois.includes(mig?.cat), JSON.stringify(tirar))
ok("C6 Ctrl+Z repoe na categoria", tirar.desfeito.includes("alianca:bib") && tirar.desfeito.includes(mig?.cat), JSON.stringify(tirar.desfeito))
// offline: um arquivo que nao existe importado na raiz aparece como OFFLINE (nao some)
const off = await j.ev(`
  const B=await import(U("utils/aliancaBibliotecaMidia")); const r=Object.values(get(S.mediaFolders))[0].path
  B.importarCaminhos([r+"/sumiu-de-proposito.mp4"], null)
  S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:"all"};return a}); await esp(4000)
  const c=[...document.querySelectorAll('[data-acao=midia-cartao]')].find(x=>x.innerText.includes("sumiu-de-proposito"))
  return {existe:!!c, estado:c?.dataset.estado||null, texto:c?.innerText||""}`)
ok("C7 offline aparece na raiz (nao some)", off.existe, JSON.stringify(off))
ok("C8 offline marcado como OFFLINE", off.estado === "falta" && /OFFLINE/.test(off.texto), JSON.stringify(off))
// Lixeira: o processo principal recusa o que nao existe (sem abrir a caixa nativa); o menu da midia tem os dois itens no Preparar
const lix = await j.ev(`
  const {requestMain}=await import(U("IPC/main")); const {Main}=await import(BASE.replace("/src/frontend/","/src/types/IPC/Main.ts"))
  const r=Object.values(get(S.mediaFolders))[0].path
  const recusa=await requestMain(Main.ALIANCA_LIXEIRA,{caminhos:[r+"/sumiu-de-proposito.mp4", r+"/nao-midia.txt"], usos:{noRoteiroOuShows:0}})
  const L=await import(U("components/context/contextMenus"))
  return {recusa, menu:L.contextMenuLayouts.media_card}`)
ok("C9 Lixeira recusa o que nao existe e o que nao e midia (sem caixa)", !!lix.recusa && lix.recusa.apagados.length === 0 && lix.recusa.falhas.length === 2 && lix.recusa.falhas.every((f) => /Recusado/.test(f.mensagem)) && lix.recusa.cancelado === false, JSON.stringify(lix.recusa))
ok("C10 menu da midia tem Tirar da biblioteca e Apagar do computador", lix.menu.includes("alianca_tirar_bib") && lix.menu.includes("alianca_apagar_pc"), JSON.stringify(lix.menu))

// ---------------------------------------------------------------- C11-C14 (leva 33): apagar categoria que veio do disco nao renasce
const catId = mig?.cat || "cat_f7"
const c11 = await j.ev(`
  MODO("preparar"); await esp(400)
  const B=await import(U("utils/aliancaBibliotecaMidia"))
  const membros=Object.entries(get(S.media)).filter(([,m])=>(m.tags||[]).includes(${JSON.stringify(catId)})).map(([c])=>c)
  const r=B.apagarCategoria(${JSON.stringify(catId)}); await esp(400)
  return {r, reg:(get(S.special).aliancaCategoriaApagada||{})[${JSON.stringify(catId)}]||null, existe:!!get(S.mediaTags)[${JSON.stringify(catId)}], membros}`)
ok("C11 apagar registra a pasta do disco em special.aliancaCategoriaApagada", c11.r === true && !c11.existe && Array.isArray(c11.reg) && c11.reg.includes("f7"), JSON.stringify(c11))
const c12 = await j.ev(`
  S.activeDrawerTab.set("shows"); await esp(600); S.activeDrawerTab.set("media"); await esp(900)
  const B=await import(U("utils/aliancaBibliotecaMidia")); await B.migrarPastasDoDisco(); await esp(500)
  const L=await import(U("utils/aliancaBibliotecaMidiaLogica"))
  const raiz=L.caminhosDaRaiz(get(S.media), get(S.mediaTags))
  return {existe:!!get(S.mediaTags)[${JSON.stringify(catId)}], outra:Object.entries(get(S.mediaTags)).filter(([,t])=>t.aliancaPasta && (t.aliancaDeDisco||[]).includes("f7")).map(([id])=>id), naRaiz:${JSON.stringify(c11.membros)}.every(c=>raiz.includes(c))}`)
ok("C12 trocar de aba e voltar: a migracao nao recria a categoria", !c12.existe && !c12.outra.length, JSON.stringify(c12))
ok("C12 as midias da categoria apagada estao na raiz", c12.naRaiz, JSON.stringify(c12))
const c13 = await j.ev(`
  const H=await import(U("components/helpers/history")); H.undo(); await esp(600)
  const membros=Object.entries(get(S.media)).filter(([,m])=>(m.tags||[]).includes(${JSON.stringify(catId)})).map(([c])=>c)
  return {existe:!!get(S.mediaTags)[${JSON.stringify(catId)}], n:membros.length}`)
ok("C13 Ctrl+Z repoe a categoria com as midias", c13.existe && c13.n === c11.membros.length, JSON.stringify(c13) + " antes=" + c11.membros.length)
const c14 = await j.ev(`
  T.trocarTela("settings","segmentado"); await esp(500)
  const B=await import(U("utils/aliancaBibliotecaMidia")); const r=B.apagarCategoria(${JSON.stringify(catId)}); await esp(200)
  const existe=!!get(S.mediaTags)[${JSON.stringify(catId)}]
  MODO("preparar"); await esp(400)
  return {r, existe}`)
ok("C14 com Configuracoes aberta apagarCategoria recusa", c14.r === false && c14.existe, JSON.stringify(c14))

// ---------------------------------------------------------------- C15-C16 (leva 33): nada destrutivo no Mostrar; o que esta no ar sai do lote
const v1 = await j.ev(`return Object.keys(get(S.media)).find(k=>/v1\.mp4$/i.test(k)) || (Object.values(get(S.mediaFolders))[0].path+"/v1.mp4")`)
const f1c = mig?.f1 || (await j.ev(`return Object.keys(get(S.media)).find(k=>/f1\.png$/i.test(k)) || ""`))
const c15menu = await j.ev(`
  MODO("culto"); await esp(500)
  S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:"pasta:${catId}"};return a}); await esp(1500)
  const card=[...document.querySelectorAll('[data-acao=midia-cartao]')][0]
  if(!card) return {sem:true}
  card.scrollIntoView({block:"center"}); await esp(300)
  const r=card.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}`)
if (!c15menu.sem) {
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: c15menu.x, y: c15menu.y })
    await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x: c15menu.x, y: c15menu.y, button: "right", clickCount: 1 })
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: c15menu.x, y: c15menu.y, button: "right", clickCount: 1 })
    await esperar(500)
}
const c15 = await j.ev(`
  const m=document.querySelector(".contextMenu")
  const vis=m?[...m.querySelectorAll('[role=menuitem]')].filter(e=>getComputedStyle(e).display!=="none").map(e=>e.innerText.trim()):null
  document.body.click(); await esp(300)
  const I=await import(U("components/context/aliancaMenusItens")); const f1=${JSON.stringify(f1c)}
  const antes=JSON.stringify(get(S.media)[f1]?.tags||[])
  I.acaoDoMenuAlianca({ id:"alianca_tirar_bib", menu:{}, contextElem:null, sel:{ id:"media", data:[{ path:f1 }] } }); await esp(400)
  const depois=JSON.stringify(get(S.media)[f1]?.tags||[])
  const B=await import(U("utils/aliancaBibliotecaMidia")); const t0=performance.now(); const n=await B.apagarDoComputador([f1]); const ms=performance.now()-t0
  return {vis, antes, depois, n, ms:Math.round(ms), toasts:await (async()=>{ const A=await import(U("utils/aliancaAvisos")); await esp(200); return get(A.historicoDeAvisos).slice(0, 6).map(a=>a.texto) })()}`)
ok("C15 no Mostrar o menu do cartao nao mostra Tirar/Apagar", !!c15.vis && c15.vis.length > 0 && !c15.vis.some((t) => /Tirar da biblioteca|Apagar do computador/.test(t)), JSON.stringify(c15.vis))
ok("C15 no Mostrar a acao Tirar da biblioteca nao muda as tags", c15.antes === c15.depois, c15.antes + " -> " + c15.depois)
ok("C15 no Mostrar apagarDoComputador devolve 0 sem IPC (sem caixa)", c15.n === 0 && c15.ms < 1000 && c15.toasts.some((t) => /Em Mostrar a biblioteca não muda/.test(t)), JSON.stringify(c15))
const c16 = await j.ev(`
  MODO("preparar"); await esp(400)
  const out=Object.keys(get(S.outputs)).find(id=>!get(S.outputs)[id].stageOutput) || Object.keys(get(S.outputs))[0]
  const v1=${JSON.stringify(v1)}
  S.outputs.update(o=>{o[out].out={...(o[out].out||{}), background:{path:v1, type:"video"}}; return o}); await esp(500)
  const B=await import(U("utils/aliancaBibliotecaMidia")); const t0=performance.now(); const n=await B.apagarDoComputador([v1]); const ms=performance.now()-t0
  const A=await import(U("utils/aliancaAvisos")); await esp(200); const toasts=get(A.historicoDeAvisos).slice(0, 6).map(a=>a.texto)
  S.outputs.update(o=>{o[out].out={}; return o}); await esp(300)
  return {n, ms:Math.round(ms), toasts}`)
ok("C16 o que esta no ar sai do lote: nada apagado, sem caixa, toast 'tudo isso está no ar'", c16.n === 0 && c16.ms < 1000 && c16.toasts.some((t) => /tudo isso está no ar/.test(t)), JSON.stringify(c16))
await j.ev(`MODO("culto"); return 1`)

// ---------------------------------------------------------------- D
const d = await j.ev(`
  const R=await import(U("utils/aliancaTrocaFundo"))
  const antes=R.modoTrocaFundo(get(S.transitionData).media)
  S.transitionData.update(a=>({...a, media:R.trocaFundo(a.media,"corte")})); const corte=get(S.transitionData).media
  S.transitionData.update(a=>({...a, media:R.trocaFundo(a.media,"fade")})); const fade=get(S.transitionData).media
  T.trocarTela("settings","segmentado"); await esp(900)
  const tem=/Troca de fundo/.test(document.body.innerText)
  MODO("culto")
  return {antes, corte, fade, tem}`)
ok("D1 campo Troca de fundo nas Configuracoes", d.tem)
ok("D2 corte seco = none / 0 ms", d.corte.type === "none" && d.corte.duration === 0, JSON.stringify(d.corte))
ok("D3 volta ao fade 800 ms", d.fade.type === "fade" && d.fade.duration === 800, JSON.stringify(d.fade))

console.log(falhas.length ? `\nt15: ${falhas.length} FALHA(S): ${falhas.join(", ")}` : "\nt15: tudo ok")
process.exit(falhas.length ? 1 : 0)
