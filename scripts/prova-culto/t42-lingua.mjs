// Leva K (segunda lingua): fumaca contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR). Nada vai a internet: a busca e a traducao
// de maquina sao trocadas por respostas fixas (internetDaLingua). Os shows e o projeto vivem so no cache do app; no fim tudo sai.
//   node scripts/prova-culto/t42-lingua.mjs
//   C1  PRIMEIRO: musica com a chave DESLIGADA = pixel a pixel igual a mesma musica sem nenhum dado de lingua (o caminho de hoje),
//       com e sem o modelo irmao criado; e igual depois de ligar e desligar
//   C2  ligar o EN com o slide no ar: o telao NAO pula (D15, pendencia "aliancaLingua"); o proximo slide sai intercalado (PT + EN ambar)
//   C3  slide sem EN na mesma musica: so PT, no modelo de sempre
//   C4  pilula: on (ambar) / falta (vermelha com alerta) por musica sem EN DEPOIS da no ar; a que ja passou nao conta; dica no hover
//   C5  ES: a musica nao tem ES: so PT
//   C6  desligar: o proximo slide volta a ser identico ao C1
//   C7  roteiro: "Ver cobertura" mostra o selo EN / sem; desligado, nada
//   C8  editor: busca (falsa) + pegar + encaixar pelas secoes, Alt+Seta move a linha, rascunho de maquina (falso) so nas vazias, Gravar
//       (uma entrada de historico, slide.aliancaLinguas gravado)
//   Prints em Dev_AliancaShow\leva-k-lingua-*.png (FS_PRINTS muda a pasta)
import { mkdirSync, rmSync, copyFileSync } from "node:fs"
import { join } from "node:path"
import { janela } from "./cdp.mjs"
import { abrir, esperar, perfilDaProva, mover, clicarEm, tecla } from "./lib.mjs"
import { difPng } from "./png.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const PASTA = join(PERFIL, "t42").split(String.fromCharCode(92)).join("/")
const PRINTS = process.env.FS_PRINTS || "C:/Users/midias alianca/Documents/Dev_AliancaShow"
rmSync(PASTA, { recursive: true, force: true })
mkdirSync(PASTA, { recursive: true })

const j = await abrir("principal", { buffer: true })
const MUS = "t42musica"
const SEM = "t42semen"
const PASSOU = "t42passou"
const COMP = "t42completa"
const PROJ = "t42projeto"
const TL = "t42letras"

// ------------------------------------------------------------- montagem
const PT = [
    ["Eu me rendo a Ti", "Tudo que sou"],
    ["Toma o meu coração", "Faz morada em mim"],
    ["Santo, santo é o Senhor", "Digno de louvor"]
]
const EN = [["I surrender to You", "All that I am"], ["Take my heart", "Make Your home in me"], null]
const EN_TODO = [EN[0], EN[1], ["Holy, holy is the Lord", "Worthy of praise"]]
const caixa = (linhas) => ({ type: "text", style: "top:132px;left:100px;width:1720px;height:343px;", lines: linhas.map((t) => ({ align: "", text: [{ value: t, style: "" }] })) })
const slidesDe = (comEN) => {
    const en = comEN === "todo" ? EN_TODO : EN
    return Object.fromEntries(PT.map((l, i) => [`s${i}`, { group: i === 2 ? "Refrão" : "Verso", globalGroup: i === 2 ? "chorus" : "verse", color: null, settings: {}, notes: "", items: [caixa(l)], ...(comEN && en[i] ? { aliancaLinguas: { en: { linhas: en[i], base: l, origem: "original", revisado: true } } } : {}) }]))
}
const showDe = (nome, comEN) => ({ name: nome, category: "song", settings: { activeLayout: "L", template: null }, timestamps: { created: Date.now(), modified: null, used: null }, meta: {}, quickAccess: {}, slides: slidesDe(comEN), layouts: { L: { name: "L", notes: "", slides: PT.map((_, i) => ({ id: `s${i}` })) } }, media: {} })
const MODELO = {
    name: "T42 Letras",
    color: null,
    category: null,
    settings: {},
    items: [{ type: "text", style: "top:132px;left:100px;width:1720px;height:343px;align-items:flex-start;", align: "", lines: [{ align: "text-align:center;", text: [{ value: "", style: "font-family:'Archivo Condensed';font-weight:700;font-size:84px;line-height:1.1em;color:#FFFFFF;text-transform:uppercase;text-shadow:2px 2px 8px rgb(0 0 0 / 0.8);" }] }] }]
}

const OUT = `const O=await import(U("components/helpers/output")); const L=await import(U("utils/aliancaLingua")); const LE=await import(U("utils/aliancaLinguaEstado")); const VA=await import(U("utils/aliancaVisualAplicador"));`
const r0 = await j.ev(`${OUT}
S.templates.update(a=>({...a,${JSON.stringify(TL)}:${JSON.stringify(MODELO)}}))
const add=(id,show)=>{S.shows.update(a=>({...a,[id]:{name:show.name,category:"song",timestamps:show.timestamps}})); S.showsCache.update(a=>({...a,[id]:show}))}
add(${JSON.stringify(MUS)}, ${JSON.stringify(showDe("T42 Eu me rendo", true))})
add(${JSON.stringify(SEM)}, ${JSON.stringify(showDe("T42 Sem ingles", false))})
add(${JSON.stringify(PASSOU)}, ${JSON.stringify(showDe("T42 Ja passou", false))})
add(${JSON.stringify(COMP)}, ${JSON.stringify(showDe("T42 Completa", "todo"))})
S.projects.update(a=>({...a,${JSON.stringify(PROJ)}:{name:"T42 culto",created:Date.now(),parent:"/",shows:[{id:${JSON.stringify(PASSOU)}},{id:${JSON.stringify(MUS)}},{id:${JSON.stringify(SEM)}}]}}))
S.activeProject.set(${JSON.stringify(PROJ)})
S.activePopup.set(null); S.outLocked.set(false); MODO("culto")
S.transitionData.update(a=>{a.text={type:"none",duration:0,easing:"linear"}; a.media={type:"none",duration:0,easing:"linear"}; return a})
S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}}); const d=a.default; d.boundsLocked=true; d.screen=null; d.bounds={x:0,y:0,width:960,height:540}; return a})
const vid=get(S.special).aliancaVisualAtivo
VA.mudarCasa(vid,"default","musica",${JSON.stringify(TL)})
await esp(400); S.outputDisplay.set(true); await esp(3000)
const st=get(S.styles)[get(S.outputs).default.style]
return JSON.stringify({vid, template: st?.template, lingua: get(LE.segundaLingua)})`)
console.log("montagem", r0)

let saida = await janela("saida")
async function noAr(id, index) {
    await j.ev(`${OUT} const _it=(get(S.projects)[${JSON.stringify(PROJ)}].shows||[]).findIndex(x=>x.id===${JSON.stringify(id)}); S.activeShow.set({id:${JSON.stringify(id)},type:"show",index:_it}); O.setOutput("slide",{id:${JSON.stringify(id)},layout:"L",index:${index}}); await esp(900); return 1`)
    await esperar(600)
}
async function foto(nome) {
    const arq = join(PASTA, nome + ".png").split(String.fromCharCode(92)).join("/")
    for (let t = 0; t < 3; t++) {
        try {
            await saida.foto(arq)
            return arq
        } catch (e) {
            saida = await janela("saida")
        }
    }
    throw new Error("sem foto da saida")
}
const textoSaida = () => saida.avaliar("return document.body.innerText")
const igual = (a, b) => difPng(a, b, 2)

// ------------------------------------------------------------- C1: desligada = hoje
// referencia: a MESMA letra num show sem nenhum dado de lingua (o caminho de hoje: nada de lingua no estilo nem no slide)
await noAr(SEM, 0)
const ref0 = await foto("ref-sem-dados-s0")
await noAr(MUS, 0)
const off0 = await foto("off-s0")
let d = igual(ref0, off0)
ok("C1 desligada: musica com EN gravado = musica sem dados (slide 1)", d.n === 0, JSON.stringify(d))
await noAr(SEM, 1)
const ref1 = await foto("ref-sem-dados-s1")
await noAr(MUS, 1)
const off1 = await foto("off-s1")
d = igual(ref1, off1)
ok("C1 desligada: idem slide 2", d.n === 0, JSON.stringify(d))
copyFileSync(off1, join(PRINTS, "leva-k-lingua-saida-desligada.png"))
// o irmao criado nao muda nada com a chave desligada
const irmao = await j.ev(`${OUT} const id=L.criarModeloIrmao(${JSON.stringify(TL)}); await esp(500); return JSON.stringify({id, base:get(S.templates)[${JSON.stringify(TL)}].settings, irmao: id && get(S.templates)[id].settings})`)
console.log("irmao", irmao)
ok("C1 irmao criado e ligado ao modelo", /aliancaLinguaIrmao/.test(irmao) && /"aliancaLingua":"/.test(irmao))
await noAr(MUS, 0)
await noAr(MUS, 1)
d = igual(ref1, await foto("off-s1-com-irmao"))
ok("C1 desligada com o modelo irmao criado: igual", d.n === 0, JSON.stringify(d))
const estiloOff = await j.ev(`return JSON.stringify(get(S.styles)[get(S.outputs).default.style])`)
ok("C1 estilo sem aliancaLingua com a chave desligada", !/aliancaLingua/.test(estiloOff))

// ------------------------------------------------------------- C2: ligar com slide no ar
await noAr(MUS, 0)
const antes = await foto("on-antes")
const pend = await j.ev(`${OUT} L.ligarLingua("en"); await esp(900); const st=get(S.styles)[get(S.outputs).default.style]; return JSON.stringify({lingua:st.aliancaLingua, pend:Object.keys(get(S.special).aliancaVisualPendente||{})})`).catch((e) => String(e))
console.log("ligou", pend)
await esperar(600)
d = igual(antes, await foto("on-mesmo-slide"))
ok("C2 ligar com o slide no ar: o telao nao muda (D15)", d.n === 0, JSON.stringify(d))
const txt0 = await textoSaida()
ok("C2 slide no ar continua so PT", !/I SURRENDER|I surrender/.test(txt0), txt0.slice(0, 120))
await noAr(MUS, 1)
const on1 = await foto("on-s1")
const txt1 = await textoSaida()
ok("C2 proximo slide intercalado: PT e EN", /Toma o meu cora/i.test(txt1) && /Take my heart/.test(txt1) && /Make Your home in me/.test(txt1), txt1.replace(/\n/g, " | "))
const ordem = txt1.replace(/\s+/g, " ")
ok("C2 ordem PT1, EN1, PT2, EN2", /toma o meu cora..o.*take my heart.*faz morada em mim.*make your home in me/i.test(ordem), ordem)
const estiloEn = await saida.avaliar(`const s=[...document.querySelectorAll("span")].find(x=>x.innerText.trim()==="Take my heart"); if(!s) return null; const c=getComputedStyle(s); return JSON.stringify({cor:c.color, it:c.fontStyle, tam:c.fontSize, tt:c.textTransform, disp:c.display})`)
ok("C2 EN ambar, italico, 44 px, sem maiusculas", /255, 236, 179/.test(estiloEn || "") && /italic/.test(estiloEn || "") && /"tam":"44px"|"tam":"22px"/.test(estiloEn || "") && /none/.test(estiloEn || ""), estiloEn)
ok("C2 PT continua em maiusculas", /TOMA O MEU CORA/.test(txt1))
copyFileSync(on1, join(PRINTS, "leva-k-lingua-saida-pt-en.png"))
await noAr(MUS, 0)
ok("C2 voltar ao slide 1: agora intercalado", /I surrender to You/.test(await textoSaida()))
copyFileSync(await foto("on-s0"), join(PRINTS, "leva-k-lingua-saida-pt-en-2.png"))

// ------------------------------------------------------------- C3: slide sem EN
await noAr(MUS, 2)
const txt2 = await textoSaida()
ok("C3 slide sem EN: so PT", /SANTO, SANTO/.test(txt2) && !/Holy/.test(txt2), txt2.replace(/\n/g, " | "))
await noAr(SEM, 2)
d = igual(await foto("c3-sem"), await foto("c3-sem-b"))
const refSem2 = await foto("ref-sem-s2")
await noAr(MUS, 2)
d = igual(refSem2, await foto("c3-mus-s2"))
ok("C3 slide sem EN com a chave ligada = o mesmo slide sem dados (modelo de sempre)", d.n === 0, JSON.stringify(d))

// ------------------------------------------------------------- C4: pilula
await noAr(MUS, 1)
const pil = async () => j.avaliar(`const b=document.querySelector('[data-acao="lingua-pilula"]'); return b ? JSON.stringify({tom:b.dataset.tom, cod:b.dataset.codigo, alerta:!!document.querySelector('[data-acao="lingua-alerta"]'), txt:b.innerText}) : null`)
let p = await pil()
ok("C4 pilula vermelha: musica sem EN depois da no ar", /"tom":"falta"/.test(p || "") && /"alerta":true/.test(p || ""), p)
const caixaPil = await j.avaliar(`const b=document.querySelector('[data-acao="lingua-alerta"]')||document.querySelector('[data-acao="lingua-pilula"]'); const r=b.getBoundingClientRect(); return JSON.stringify([r.x+r.width/2,r.y+r.height/2])`)
const [px, py] = JSON.parse(caixaPil)
await mover(j, px, py)
await esperar(900)
const dica = await j.avaliar(`const d=document.querySelector('[data-acao="lingua-dica"]'); return d ? d.innerText : null`)
ok("C4 dica no hover: SEM INGLES e o nome da musica (e nao a que ja passou)", /SEM INGL/i.test(dica || "") && /T42 Sem ingles/.test(dica || "") && !/T42 Ja passou/.test(dica || ""), (dica || "").replace(/\n/g, " | "))
await j.foto(join(PASTA, "pilula-falta-full.png"))
await fotoRegiao(j, join(PRINTS, "leva-k-lingua-pilula-falta.png"))
await mover(j, 10, 600)
// a que ja passou nao conta: com a ultima no ar, nada vem depois
await noAr(SEM, 0)
p = await pil()
ok("C4 com a ultima musica no ar: so ela conta (ela nao tem EN = vermelha)", /"tom":"falta"/.test(p || ""), p)
await j.ev(`S.projects.update(a=>{a[${JSON.stringify(PROJ)}].shows=[{id:${JSON.stringify(SEM)}},{id:${JSON.stringify(PASSOU)}},{id:${JSON.stringify(COMP)}}]; return a}); return 1`)
await noAr(COMP, 1)
p = await pil()
ok("C4 musicas sem EN que ja passaram nao contam: ambar", /"tom":"on"/.test(p || "") && /"alerta":false/.test(p || ""), p)
await fotoRegiao(j, join(PRINTS, "leva-k-lingua-pilula-on.png"))
// o menu
await clicarEm(j, ...(JSON.parse(await j.avaliar(`const r=document.querySelector('[data-acao="lingua-pilula"]').getBoundingClientRect(); return JSON.stringify([r.x+r.width/2,r.y+r.height/2])`))))
await esperar(500)
const menu = await j.avaliar(`const m=document.querySelector('[data-acao="lingua-menu"]'); return m ? m.innerText : null`)
ok("C4 menu: Desligada / Ingles / Espanol / cobertura", /Desligad/.test(menu || "") && /Ingl/.test(menu || "") && /Espa/.test(menu || "") && /cobertura/i.test(menu || ""), (menu || "").replace(/\n/g, " | "))
await fotoRegiao(j, join(PRINTS, "leva-k-lingua-pilula-menu.png"), 520)
await tecla(j, "Escape")
await esperar(300)

// ------------------------------------------------------------- C5: ES
await j.ev(`${OUT} L.ligarLingua("es"); await esp(700); return 1`)
await noAr(MUS, 0)
await noAr(MUS, 1)
const txtEs = await textoSaida()
ok("C5 ES ligado, musica sem ES: so PT", /TOMA O MEU/.test(txtEs) && !/Take my heart/.test(txtEs), txtEs.replace(/\n/g, " | "))
p = await pil()
ok("C5 pilula ES vermelha (nenhuma musica tem ES)", /"cod":"es"/.test(p || "") && /"tom":"falta"/.test(p || ""), p)

// ------------------------------------------------------------- C6: desligar
await j.ev(`${OUT} L.ligarLingua(null); await esp(700); return 1`)
await noAr(MUS, 0)
await noAr(MUS, 1)
d = igual(ref1, await foto("off-de-novo-s1"))
ok("C6 desligar: o proximo slide = identico ao de hoje", d.n === 0, JSON.stringify(d))
p = await pil()
ok("C6 pilula desligada, sem alerta", /"tom":"off"/.test(p || "") && /"alerta":false/.test(p || ""), p)
await fotoRegiao(j, join(PRINTS, "leva-k-lingua-pilula-off.png"))
const estiloOff2 = await j.ev(`return JSON.stringify(get(S.styles)[get(S.outputs).default.style])`)
ok("C6 estilo sem aliancaLingua", !/aliancaLingua/.test(estiloOff2))

// ------------------------------------------------------------- C7: roteiro
const selosDe = () => j.avaliar(`return JSON.stringify([...document.querySelectorAll('[data-acao="lingua-selo"]')].map(s=>s.dataset.tipo+":"+s.innerText))`)
ok("C7 desligada e sem cobertura: nenhum selo no roteiro", (await selosDe()) === "[]", await selosDe())
await j.ev(`${OUT} S.projects.update(a=>{a[${JSON.stringify(PROJ)}].shows=[{id:${JSON.stringify(PASSOU)}},{id:${JSON.stringify(MUS)}},{id:${JSON.stringify(COMP)}}]; return a}); L.ligarLingua("en"); L.ligarLingua(null); L.alternarCobertura(); await esp(1200); return 1`)
const selos = await selosDe()
ok("C7 Ver cobertura: selos no roteiro (sem / EN 2/3 / EN)", selos === JSON.stringify(["sem:EN", "parcial:EN 2/3", "tem:EN"]), selos)
const resumo = await j.avaliar(`const r=document.querySelector('[data-acao="lingua-resumo-roteiro"]'); return r ? r.innerText : null`)
ok("C7 resumo no topo do roteiro", /EN/.test(resumo || ""), resumo)
await j.foto(join(PRINTS, "leva-k-lingua-roteiro-cobertura.png"))
await j.ev(`${OUT} L.alternarCobertura(); await esp(500); return 1`)

// ------------------------------------------------------------- C8: editor (internet falsa)
const ORIGINAL = "[Verse 1]\nI surrender to You\nAll that I am\n\n[Verse 2]\nTake my heart\nMake Your home in me\n\n[Chorus]\nHoly, holy is the Lord\nWorthy of praise"
await j.ev(`${OUT}
window.__t42 = {buscas:0, pegou:0, traduziu:0}
L.internetDaLingua.perguntar = async (p) => { if (p.acao==="buscar") { window.__t42.buscas++; return {respondeu:true, resultados:[{title:"I Surrender", artist:"Hillsong", source:"Falso", key:"x1"}]} } window.__t42.pegou++; return {texto:${JSON.stringify(ORIGINAL)}, estado:"ok"} }
L.internetDaLingua.traduzir = async (t, c) => { window.__t42.traduziu++; return "MT: " + t }
// tira o EN do slide 3 do original (para o rascunho ter linha vazia) e abre o editor do show SEM EN
L.abrirEditorDaLingua(${JSON.stringify(SEM)}, "en"); await esp(1200); return 1`)
const ed = () => j.avaliar(`const e=document.querySelector('[data-acao="lingua-editor"]'); return e ? e.innerText : null`)
ok("C8 editor abriu", !!(await ed()))
const clicarSel = async (sel) => {
    const c = await j.avaliar(`const b=document.querySelector(${JSON.stringify(sel)}); if(!b) return null; b.scrollIntoView({block:"center"}); const r=b.getBoundingClientRect(); return JSON.stringify([r.x+r.width/2,r.y+r.height/2])`)
    if (!c) throw new Error("nao achei " + sel)
    await clicarEm(j, ...JSON.parse(c))
    await esperar(400)
}
await clicarSel('[data-acao="lingua-buscar"]')
await clicarSel('[data-acao="lingua-titulo"]')
for (const ch of "I Surrender") await j.enviar("Input.insertText", { text: ch })
await clicarSel('[data-acao="lingua-buscar-ir"]')
await esperar(600)
await clicarSel('[data-acao="lingua-resultados"] button')
await esperar(800)
const vals = () => j.avaliar(`return JSON.stringify([...document.querySelectorAll('[data-linha-trad]')].map(i=>i.value))`)
let v = await vals()
ok("C8 buscar + pegar + encaixar pelas secoes (verso/verso/refrao)", v === JSON.stringify(["I surrender to You", "All that I am", "Take my heart", "Make Your home in me", "Holy, holy is the Lord", "Worthy of praise"]), v)
const cnt = await j.avaliar(`return JSON.stringify(window.__t42)`)
ok("C8 uma busca e um pegar (internet falsa)", /"buscas":1/.test(cnt) && /"pegou":1/.test(cnt), cnt)
await j.foto(join(PRINTS, "leva-k-lingua-editor.png"))
// Alt+Seta dentro do cartao: troca com a vizinha; e volta
await clicarSel('[data-linha-trad="0:0"]')
await tecla(j, "ArrowDown", { alt: true })
await esperar(400)
v = JSON.parse(await vals())
ok("C8 Alt+Seta para baixo troca com a linha de baixo", v[0] === "All that I am" && v[1] === "I surrender to You", JSON.stringify(v))
await tecla(j, "ArrowUp", { alt: true })
await esperar(400)
v = JSON.parse(await vals())
ok("C8 Alt+Seta para cima desfaz", v[0] === "I surrender to You" && v[1] === "All that I am", JSON.stringify(v))
// Alt+Seta na ultima linha: passa para o slide vizinho (o de cima fica com a vaga vazia; o de baixo, com 3, vira bloco)
await clicarSel('[data-linha-trad="0:1"]')
await tecla(j, "ArrowDown", { alt: true })
await esperar(400)
const cruz = await j.avaliar(`return JSON.stringify({a:[...document.querySelectorAll('[data-linha-trad^="0:"]')].map(i=>i.value), b:document.querySelector('[data-bloco="1"]')?.value || null})`)
ok("C8 Alt+Seta na beirada leva a linha ao slide vizinho", cruz === JSON.stringify({ a: ["I surrender to You", ""], b: "All that I am\nTake my heart\nMake Your home in me" }), cruz)
await j.foto(join(PRINTS, "leva-k-lingua-editor-bloco.png"))
// clicar na secao do original desfaz no cartao marcado (slide 2 <- [Verse 2]; slide 1 <- [Verse 1])
await clicarSel('[data-cartao$="s1"] .ch')
await clicarSel('[data-secao="1"]')
await clicarSel('[data-cartao$="s0"] .ch')
await clicarSel('[data-secao="0"]')
v = JSON.parse(await vals())
ok("C8 clicar na secao aplica no cartao marcado", JSON.stringify(v.slice(0, 4)) === JSON.stringify(["I surrender to You", "All that I am", "Take my heart", "Make Your home in me"]), JSON.stringify(v))
// apaga a ultima linha e pede o rascunho: so ela e preenchida
await j.avaliar(`const i=document.querySelector('[data-linha-trad="2:1"]'); i.value=""; i.dispatchEvent(new Event("input",{bubbles:true})); return 1`)
await clicarSel('[data-acao="lingua-maquina"]')
await esperar(800)
v = await vals()
ok("C8 rascunho de maquina so na linha vazia", JSON.parse(v)[5] === "MT: Digno de louvor" && JSON.parse(v)[4] === "Holy, holy is the Lord", v)
const maq = await j.avaliar(`return document.querySelectorAll('input.e.maq').length`)
ok("C8 linha de maquina marcada (cinza, máq)", maq === 1, String(maq))
await j.foto(join(PRINTS, "leva-k-lingua-editor-maquina.png"))
const hist0 = await j.ev(`return get(S.undoHistory).length`)
await clicarSel('[data-acao="lingua-gravar"]')
await esperar(900)
const gravado = await j.ev(`const s=get(S.showsCache)[${JSON.stringify(SEM)}]; return JSON.stringify({s0:s.slides.s0.aliancaLinguas, s2:s.slides.s2.aliancaLinguas, meta:s.meta.aliancaLinguas, h:get(S.undoHistory).length})`)
ok("C8 Gravar: slide.aliancaLinguas.en nos 3 slides, maquina marcada, titulo original guardado", /I surrender to You/.test(gravado) && /"maquina":\[false,true\]/.test(gravado) && /I Surrender/.test(gravado), gravado)
ok("C8 Gravar = uma entrada de historico", JSON.parse(gravado).h === hist0 + 1, `${hist0} -> ${JSON.parse(gravado).h}`)
await clicarSel('[data-acao="lingua-fechar"]')
ok("C8 fechar", !(await ed()))

// ------------------------------------------------------------- limpeza
await j.ev(`${OUT} L.ligarLingua(null); O.setOutput("slide",null); await esp(300)
S.projects.update(a=>{delete a[${JSON.stringify(PROJ)}]; return a})
for (const id of ${JSON.stringify([MUS, SEM, PASSOU, COMP])}) { S.showsCache.update(a=>{delete a[id]; return a}); S.shows.update(a=>{delete a[id]; return a}) }
return 1`)
console.log(falhas.length ? `\nt42: ${falhas.length} FALHA(S): ${falhas.join("; ")}` : "\nt42: tudo ok")
process.exit(falhas.length ? 1 : 0)

/** print do topo da janela principal (a faixa da pilula) */
async function fotoRegiao(jan, arq, altura = 60) {
    const x = JSON.parse(await jan.avaliar(`const r=document.querySelector('[data-acao="lingua-pilula"]').getBoundingClientRect(); return JSON.stringify(r.x)`))
    const r = await jan.enviar("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, x - 520), y: 0, width: 900, height: altura === 60 ? 260 : altura, scale: 1 } })
    const { writeFileSync } = await import("node:fs")
    writeFileSync(arq, Buffer.from(r.result.data, "base64"))
}
