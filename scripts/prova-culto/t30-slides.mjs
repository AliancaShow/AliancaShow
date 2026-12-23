// Leva F (tela dos slides). Fumaca contra o Show de dev (CDP), perfil de teste (FS_PERFIL_DIR=C:/prova-perfil), 1920x1080. Sem cliques forcados.
//   node scripts/prova-culto/t30-slides.mjs
// Cria uma musica de teste SO no cache do app (nao grava: tira no fim) com 13 slides: V1 C V2 C V3 C P C C V1 C V2 C.
//   F1  cabecalho sem a linha de pilulas e sem a dica fixa; o "?" abre a folha dos atalhos; o ⋮ tem "Saídas e modelos" e "Notas do show…"
//   F2  slides menores/maiores mudam as colunas da grade; os 2 modos (Grade, So texto) aparecem e o clique num paragrafo poe no ar
//   G5  o "Por partes" saiu: so Grade e So texto no seletor; "partes" guardado abre no So texto
//   G4  So texto com uma Biblia longa (26): o 1o paragrafo na area visivel; 20 + Enter e 1 + Enter trazem cada um a vista; o centro nao rola
//   G3  So texto: o paragrafo usa >= 90% da largura do centro; + / − mudam a letra de 2 em 2 px; o valor fica no localStorage
//   F3  1, 2, Enter vai ao 12; o 5 sozinho nao escreve em outputs; Q/W/E vao as partes; Z ao proximo refrao; o Esc continua limpando
//       (com numero pendente); selos Q/W/Z nas miniaturas
// Nao mede a Biblia na saida 16:9 (precisa de saida NDI real): fica para a prova na cabine.
import { abrir, clicarEm, esperar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))

const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const dados = await j.ev(`return get(S.showsPath) || ""`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados)) throw new Error("recusado: pasta de shows real: " + dados)

const ID = "t30_slides_teste"
const ID_B = "t30_biblia_longa"
const criar = `
const txt=(t)=>[{type:"text",style:"",lines:t.split("|").map(l=>({align:"",text:[{value:l,style:""}]}))}]
const sl=(g,gg,t)=>({group:g,globalGroup:gg,color:null,settings:{},notes:"",items:txt(t)})
const slides={v1:sl("Verso","verse","Quando eu me levanto|Tua graça está lá"),c:sl("Refrão","chorus","Santo santo é o Senhor|Digno de louvor"),v2:sl("Verso","verse","Nos vales escuros|Tua mão me segura"),v3:sl("Verso","verse","Na manhã da vitória|Cantaremos juntos"),p:sl("Ponte","bridge","Nada vai nos separar|Do amor de Deus")}
const ordem=["v1","c","v2","c","v3","c","p","c","c","v1","c","v2","c"]
const show={name:"T30 Santo é o Senhor",category:null,settings:{activeLayout:"L",template:null},timestamps:{created:Date.now(),modified:null,used:null},meta:{},quickAccess:{},slides,layouts:{L:{name:"Padrão",notes:"",slides:ordem.map(id=>({id}))}},media:{}}
S.shows.update(a=>({...a,[${JSON.stringify(ID)}]:{name:show.name,category:null,timestamps:show.timestamps}}))
S.showsCache.update(a=>({...a,[${JSON.stringify(ID)}]:show}))
MODO("culto"); await esp(300)
S.activeShow.set({id:${JSON.stringify(ID)},type:"show"}); await esp(1500)
localStorage.removeItem("aliancaShow.mostrar.vista")
return 1`
await j.ev(criar)
// tudo dentro de try/finally: a musica de teste sai e a vista volta a Grade + tamanho automatico mesmo se algo quebrar no meio
try {
// a vista volta ao padrao (o modulo le o localStorage na carga): forca pelo store
await j.ev(`const V=await import(U("utils/aliancaMostrarVista")); V.vistaMostrar.set({colunas:null,modo:"grade",letra:null}); await esp(500); document.activeElement?.blur?.(); return 1`)

const slideNoAr = () => j.ev(`const o=Object.values(get(S.outputs)).find(o=>!o.stageOutput && o.out?.slide); return o?JSON.stringify({id:o.out.slide.id,i:o.out.slide.index}):"null"`)
const limpar = async () => (await tecla(j, "Escape"), await esperar(500))

// ---------------------------------------------------------------- F1
const cab = await j.ev(`const c=document.querySelector('[data-acao="centro-cabecalho"]'); return JSON.stringify({texto:c?.innerText||"", origemFora:!!document.querySelector('.centro [data-acao="origem-modelo"]:not(.emMenu)'), notasEmbaixo:!!document.querySelector('[data-acao="grade-slides"] ~ * .notes, #showArea ~ .notes')})`)
const abrirMais = () => j.ev(`if(!document.querySelector('[data-acao="centro-mais-pop"]')){document.querySelector('[data-acao="centro-mais"] .mais').click(); await esp(300)} return 1`)
const fecharMais = () => j.ev(`if(document.querySelector('[data-acao="centro-mais-pop"]')){document.querySelector('[data-acao="centro-mais"] .mais').click(); await esp(250)} return 1`)
const c1 = JSON.parse(cab)
ok("F1 cabecalho sem a dica fixa", !/clique num slide/.test(c1.texto), c1.texto)
ok("F1 linha de pilulas fora da tela", !c1.origemFora)
await abrirMais()
await j.ev(`document.querySelector('[data-acao="centro-atalhos"]').click(); await esp(300); return 1`)
const folha = await j.ev(`return document.querySelector('[data-acao="folha-atalhos"]')?.innerText || ""`)
ok("F1 Atalhos (no ⋯) abre a folha com numero + Enter, Q W E e Z", /Enter/.test(folha) && /Q W E/.test(folha) && /\bZ\b/.test(folha), folha.slice(0, 120))
await tecla(j, "Escape")
await esperar(300)
await j.ev(`document.querySelector('[data-acao="centro-mais"] .mais').click(); await esp(300); return 1`)
const menu = await j.ev(`return document.querySelector('[data-acao="centro-mais-pop"]')?.innerText || ""`)
ok("F1 o ⋮ tem Saídas e modelos, Notas do show e Organizar partes", /Saídas e modelos/i.test(menu) && /Notas do show/i.test(menu) && /Organizar partes/i.test(menu), menu.replace(/\s+/g, " ").slice(0, 160))
await j.ev(`document.querySelector('[data-acao="centro-mais"] .mais').click(); await esp(200); return 1`)

// ---------------------------------------------------------------- F2
const largura = () => j.ev(`return Math.round(document.querySelector('[data-acao="grade-slides"] .grid > *')?.getBoundingClientRect().width || 0)`)
const w0 = await largura()
await abrirMais()
await j.ev(`document.querySelector('[data-acao="slides-menores"]').click(); await esp(400); return 1`)
const w1 = await largura()
await j.ev(`document.querySelector('[data-acao="slides-maiores"]').click(); document.querySelector('[data-acao="slides-maiores"]').click(); await esp(400); return 1`)
const w2 = await largura()
ok("F2 slides menores e maiores mudam a largura da miniatura", w1 < w0 && w2 > w0, `${w0} -> ${w1} -> ${w2}`)
const guardado = await j.ev(`return localStorage.getItem("aliancaShow.mostrar.vista") + (JSON.stringify(get(S.special)).includes("mostrar.vista") ? " [special]" : "")`)
ok("F2 o tamanho fica no armazenamento da maquina (nao em special)", /"colunas":\d/.test(guardado || "") && !(guardado || "").includes("[special]"), guardado)

const modos = await j.ev(`return JSON.stringify([...document.querySelectorAll('[data-acao="centro-vista"] .modos [data-acao^="modo-"]')].map(b=>b.dataset.acao))`)
ok("G5 o seletor tem so Grade e So texto (sem Por partes)", modos === JSON.stringify(["modo-grade", "modo-texto"]), modos)
const partesGuardado = await j.ev(`const L=await import(U("utils/aliancaMostrarLogica")); return L.lerVista('{"colunas":null,"modo":"partes"}').modo`)
ok("G5 quem tinha 'partes' guardado abre no So texto", partesGuardado === "texto", partesGuardado)
await j.ev(`document.querySelector('[data-acao="modo-texto"]').click(); await esp(500); return 1`)
await fecharMais()
const pars = await j.ev(`return document.querySelectorAll('[data-acao="modo-texto"] .par').length`)
ok("F2 So texto: um paragrafo por slide (13)", pars === 13, String(pars))
const r5 = JSON.parse(await j.ev(`const b=document.querySelectorAll('[data-acao="modo-texto"] .par')[4].getBoundingClientRect(); return JSON.stringify({x:b.left+40,y:b.top+b.height/2})`))
await clicarEm(j, r5.x, r5.y)
await esperar(700)
ok("F2 So texto: o clique no 5o poe o slide 5 no ar", (await slideNoAr()) === JSON.stringify({ id: ID, i: 4 }), await slideNoAr())
ok("F2 So texto: o slide no ar fica marcado", (await j.ev(`return document.querySelectorAll('[data-acao="modo-texto"] .par.noar').length`)) >= 1)
await abrirMais()
await j.ev(`document.querySelector('[data-acao="modo-grade"]').click(); await esp(600); document.querySelector('[data-acao="centro-mais"] .mais').click(); await esp(250); document.activeElement?.blur?.(); return 1`)
await limpar()

// ---------------------------------------------------------------- F3
const selos = await j.ev(`return JSON.stringify([...document.querySelectorAll('[data-acao="grade-slides"] [data-acao="selo-tecla"]')].map(s=>s.innerText))`)
ok("F3 selos Q, W Z, E, R, T nas miniaturas", selos === JSON.stringify(["Q", "W Z", "E", "R", "T"]), selos)
await j.ev(`document.activeElement?.blur?.(); return 1`)
await tecla(j, "1")
await tecla(j, "2")
await esperar(300)
const selo12 = await j.ev(`return document.querySelector('[data-acao="numero-digitado"]')?.innerText || ""`)
ok("F3 o selo mostra o numero digitado", /12/.test(selo12), selo12)
await tecla(j, "Enter")
await esperar(700)
ok("F3 1, 2, Enter vai ao slide 12", (await slideNoAr()) === JSON.stringify({ id: ID, i: 11 }), await slideNoAr())
await limpar()
await tecla(j, "5")
await esperar(700)
ok("F3 o 5 sozinho nao poe nada no ar", (await slideNoAr()) === "null", await slideNoAr())
await tecla(j, "Escape")
await esperar(500)
ok("F3 Esc com numero pendente continua limpando", (await slideNoAr()) === "null")
await tecla(j, "Enter")
await esperar(600)
ok("F3 Esc zera o numero escondido: Enter logo depois nao faz nada", (await slideNoAr()) === "null", await slideNoAr())
// digito, clique num slide, digito + Enter: vai ao slide do digito sozinho (3), nao ao 13
await tecla(j, "1")
await esperar(200)
const r5g = JSON.parse(await j.ev(`const b=document.querySelectorAll('[data-acao="grade-slides"] .grid > *')[4].getBoundingClientRect(); return JSON.stringify({x:b.left+b.width/2,y:b.top+b.height/2})`))
await clicarEm(j, r5g.x, r5g.y)
await esperar(600)
ok("F3 clique num slide poe ele no ar (slide 5)", (await slideNoAr()) === JSON.stringify({ id: ID, i: 4 }), await slideNoAr())
await j.ev(`document.activeElement?.blur?.(); return 1`)
await tecla(j, "3")
await tecla(j, "Enter")
await esperar(600)
ok("F3 depois do clique o numero recomeca: 3 + Enter vai ao slide 3 (nao ao 13)", (await slideNoAr()) === JSON.stringify({ id: ID, i: 2 }), await slideNoAr())
await limpar()
await esperar(2100)
await tecla(j, "q")
await esperar(600)
ok("F3 Q vai a 1a parte (slide 1)", (await slideNoAr()) === JSON.stringify({ id: ID, i: 0 }), await slideNoAr())
await tecla(j, "e")
await esperar(600)
ok("F3 E vai a 3a parte (V2 = slide 3)", (await slideNoAr()) === JSON.stringify({ id: ID, i: 2 }), await slideNoAr())
await tecla(j, "z")
await esperar(600)
ok("F3 Z vai ao proximo refrao (slide 4)", (await slideNoAr()) === JSON.stringify({ id: ID, i: 3 }), await slideNoAr())
await tecla(j, "z")
await esperar(600)
ok("F3 Z de novo: o refrao seguinte (slide 6)", (await slideNoAr()) === JSON.stringify({ id: ID, i: 5 }), await slideNoAr())
await tecla(j, "w", { shift: true })
await esperar(600)
ok("F3 Shift+W e inerte", (await slideNoAr()) === JSON.stringify({ id: ID, i: 5 }), await slideNoAr())
await limpar()

// ---------------------------------------------------------------- G4: a lista do So texto comeca no topo e chega ao 1o slide
// Uma "Biblia longa" (26 versiculos de 4 linhas) so no cache. Mede contra a AREA VISIVEL do centro (o .corpo), nao contra a lista.
await j.ev(`const txt=(t)=>[{type:"text",style:"",lines:t.split("|").map(l=>({align:"",text:[{value:l,style:""}]}))}]
const slides={}; const ordem=[]
for(let i=1;i<=26;i++){ const id="b"+i; ordem.push(id); slides[id]={group:"Verso "+i,globalGroup:"verse",color:null,settings:{},notes:"",items:txt(i+" No principio era o Verbo|e o Verbo estava com Deus|e o Verbo era Deus|Ele estava no principio com Deus")} }
const show={name:"T30 Biblia longa",category:null,settings:{activeLayout:"L",template:null},timestamps:{created:Date.now(),modified:null,used:null},meta:{},quickAccess:{},slides,layouts:{L:{name:"Padrão",notes:"",slides:ordem.map(id=>({id}))}},media:{}}
S.shows.update(a=>({...a,[${JSON.stringify(ID_B)}]:{name:show.name,category:null,timestamps:show.timestamps}}))
S.showsCache.update(a=>({...a,[${JSON.stringify(ID_B)}]:show}))
S.activeShow.set({id:${JSON.stringify(ID_B)},type:"show"}); await esp(1200)
const V=await import(U("utils/aliancaMostrarVista")); V.vistaMostrar.update(v=>({...v,modo:"texto"})); await esp(800)
document.querySelectorAll('section[data-regiao="centro"], section[data-regiao="centro"] *').forEach(e=>{ if(e.scrollTop) e.scrollTop=0 }); await esp(400)
document.activeElement?.blur?.(); return 1`)
const visivel = (n) => j.ev(`const area=document.querySelector('section[data-regiao="centro"] [data-acao="grade-slides"]').getBoundingClientRect(); const p=document.querySelectorAll('[data-acao="modo-texto"] .par')[${n}]?.getBoundingClientRect(); const c=document.querySelector('section[data-regiao="centro"]'); return JSON.stringify({ok: !!p && p.top >= area.top - 1 && p.bottom <= area.bottom + 1, topo: p ? Math.round(p.top) : null, area: [Math.round(area.top), Math.round(area.bottom)], centro: c.scrollTop})`)
const g0 = JSON.parse(await visivel(0))
ok("G4 Biblia longa no So texto: o 1o paragrafo esta na area visivel (nao comeca no Verso 3)", g0.ok, JSON.stringify(g0))
ok("G4 o centro nao rola (scrollTop 0)", g0.centro === 0, String(g0.centro))
await tecla(j, "2")
await tecla(j, "0")
await tecla(j, "Enter")
await esperar(1200)
ok("G4 2, 0, Enter poe o 20 no ar", (await slideNoAr()) === JSON.stringify({ id: ID_B, i: 19 }), await slideNoAr())
const g20 = JSON.parse(await visivel(19))
ok("G4 o 20o vem a vista", g20.ok, JSON.stringify(g20))
ok("G4 o centro continua sem rolar", g20.centro === 0, String(g20.centro))
await tecla(j, "1")
await tecla(j, "Enter")
await esperar(1200)
const g1 = JSON.parse(await visivel(0))
ok("G4 1, Enter: o 1o volta a vista (sobe ate o topo)", g1.ok, JSON.stringify(g1))
ok("G4 o centro continua sem rolar (depois de subir)", g1.centro === 0, String(g1.centro))
await limpar()

// ---------------------------------------------------------------- G3: no So texto a letra usa a largura e o − / + muda o tamanho dela
const medida = () => j.ev(`const area=document.querySelector('section[data-regiao="centro"] [data-acao="grade-slides"]'); const p=document.querySelector('[data-acao="modo-texto"] .par'); const l=p?.querySelector('.letra'); return JSON.stringify({fonte: l ? parseFloat(getComputedStyle(l).fontSize) : 0, par: p ? Math.round(p.getBoundingClientRect().width) : 0, area: Math.round(area.clientWidth), botao: document.querySelector('[data-acao="letra"]')?.innerText.replace(/\\s+/g," ") || ""})`)
await abrirMais()
const m0 = JSON.parse(await medida())
ok("G3 o paragrafo usa a largura do centro (>= 90%)", m0.par >= 0.9 * m0.area, JSON.stringify(m0))
ok("G3 no So texto o cabecalho mostra o tamanho da letra (Aa)", /Aa\s*\d+/.test(m0.botao) && !(await j.ev(`return !!document.querySelector('[data-acao="colunas"]')`)), m0.botao)
await j.ev(`document.querySelector('[data-acao="letra-maior"]').click(); await esp(400); return 1`)
const m1 = JSON.parse(await medida())
ok("G3 o + aumenta a letra (2 px)", m1.fonte === m0.fonte + 2, `${m0.fonte} -> ${m1.fonte}`)
await j.ev(`document.querySelector('[data-acao="letra-menor"]').click(); document.querySelector('[data-acao="letra-menor"]').click(); await esp(400); return 1`)
const m2 = JSON.parse(await medida())
ok("G3 o − diminui a letra", m2.fonte === m0.fonte - 2, `${m0.fonte} -> ${m2.fonte}`)
const guardadoLetra = await j.ev(`return localStorage.getItem("aliancaShow.mostrar.vista") + (JSON.stringify(get(S.special)).includes("mostrar.vista") ? " [special]" : "")`)
ok("G3 a letra fica no armazenamento da maquina (nao em special)", new RegExp('"letra":' + m2.fonte).test(guardadoLetra || "") && !(guardadoLetra || "").includes("[special]"), guardadoLetra)
await j.ev(`document.querySelector('[data-acao="letra"]').click(); await esp(400); return 1`)
const m3 = JSON.parse(await medida())
ok("G3 o botao do meio volta ao automatico", m3.fonte === m0.fonte && /auto/.test(m3.botao), JSON.stringify(m3))
} finally {
// ---------------------------------------------------------------- fim: tira a musica de teste e volta a vista (Grade, tamanho automatico)
await tecla(j, "Escape").catch(() => {})
await j.ev(`S.activeShow.set(null); S.showsCache.update(a=>{delete a[${JSON.stringify(ID)}];delete a[${JSON.stringify(ID_B)}];return a}); S.shows.update(a=>{delete a[${JSON.stringify(ID)}];delete a[${JSON.stringify(ID_B)}];return a}); const V=await import(U("utils/aliancaMostrarVista")); V.vistaMostrar.set({colunas:null,modo:"grade",letra:null}); await esp(300); localStorage.removeItem("aliancaShow.mostrar.vista"); return 1`)
}
console.log(falhas.length ? `\nt30: ${falhas.length} falha(s): ${falhas.join("; ")}` : "\nt30: ok")
process.exit(falhas.length ? 1 : 0)
