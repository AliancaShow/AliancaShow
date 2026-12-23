// Leva K (segunda lingua): fumaca contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR). Nada vai a internet: a busca e a traducao
// de maquina sao trocadas por respostas fixas (internetDaLingua). Os shows e o projeto vivem so no cache do app; no fim tudo sai.
//   node scripts/prova-culto/t42-lingua.mjs
//   C1  PRIMEIRO: musica com a chave DESLIGADA = pixel a pixel igual a mesma musica sem nenhum dado de lingua (o caminho de hoje),
//       com e sem o modelo irmao criado; e igual depois de ligar e desligar
//   C2  ligar o EN com o slide no ar: o telao NAO pula (D15, pendencia "aliancaLingua"); o proximo slide sai intercalado (PT + EN ambar)
//   C3  slide sem EN na mesma musica: so PT, mas com o PT a 76 (15/dez: a musica traduzida inteira no irmao); musica sem traducao
//       nenhuma: modelo de sempre (84). Desligada (C6): o mesmo slide volta a 84
//   C4  pilula: on (ambar) / falta (vermelha com alerta) por musica sem EN DEPOIS da no ar; a que ja passou nao conta; dica no hover
//   C5  ES: a musica nao tem ES: so PT
//   C6  desligar: o proximo slide volta a ser identico ao C1
//   C7  roteiro: "Ver cobertura" mostra o selo EN / sem; desligado, nada
//   C8  editor: busca (falsa) + pegar + encaixar pelas secoes, clique poe uma linha, trecho, Ctrl+Z, estrofe, rascunho de maquina (falso) so nas vazias, Gravar
//       (uma entrada de historico, slide.aliancaLinguas gravado)
// Revisao (16/dez):
//   C8b rascunho de maquina com uma linha falhando: a falha e dita no editor (nao calada); Gravar sobe timestamps.modified (B1)
//   C8c resposta da maquina que chega depois de trocar de musica no editor nao cai na outra musica
//   C9  desligada: trocar de slide (sobe modified/used) NAO regrava o indice em special nem zera o "nao cabe" (B2)
//   C10 coluna "não" no Visual (nenhuma saida mostra): pilula vermelha, nunca ambar calada
//   C11 modelo com firstSlideTemplate: o irmao do 1o slide e criado e o slide 1 sai com a lingua no modelo do 1o slide
//   C12 ligar a lingua mede de novo o "nao cabe" das musicas que vem (musica longa = nao cabe, pilula vermelha)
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
// a janela coberta por outra nao recebe o mouse nem sai na foto: vem para a frente antes de cada trecho que usa as duas coisas
await j.enviar("Emulation.setFocusEmulationEnabled", { enabled: true })
const praFrente = async () => (await j.enviar("Page.bringToFront"), await esperar(300))
await praFrente()
const MUS = "t42musica"
const SEM = "t42semen"
const PASSOU = "t42passou"
const COMP = "t42completa"
const LONGA = "t42longa"
const CAPA = "t42capa"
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
/** o font-size (px do modelo) do PT visivel que casa com `re` na janela de saida */
const tamanhoPT = (re) => saida.avaliar(`const t=[...document.querySelectorAll(".textContainer")].filter(x=>${re}.test(x.textContent) && x.getBoundingClientRect().height>0).map(x=>parseFloat(getComputedStyle(x).fontSize)); return t.length ? Math.round(Math.max(...t)) : null`)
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
const tamMus2 = await tamanhoPT(/santo, santo/i)
copyFileSync(await foto("c3-mus-s2"), join(PRINTS, "leva-k-lingua-saida-slide-sem-en-76.png"))
await noAr(SEM, 2)
const tamSem2 = await tamanhoPT(/santo, santo/i)
const sem2 = await foto("c3-sem-s2-ligada")
ok("C3 15/dez: ligada, slide SEM EN de musica traduzida usa o PT do irmao (76/84 do normal)", tamMus2 && tamSem2 && Math.abs(tamMus2 / tamSem2 - 76 / 84) < 0.02, `musica traduzida ${tamMus2}px, sem traducao ${tamSem2}px`)
await noAr(MUS, 2)

// ------------------------------------------------------------- C4: pilula
await noAr(MUS, 1)
const pil = async () => j.avaliar(`const b=document.querySelector('[data-acao="lingua-pilula"]'); return b ? JSON.stringify({tom:b.dataset.tom, cod:b.dataset.codigo, alerta:!!document.querySelector('[data-acao="lingua-alerta"]'), txt:b.innerText}) : null`)
let p = await pil()
ok("C4 pilula vermelha: musica sem EN depois da no ar", /"tom":"falta"/.test(p || "") && /"alerta":true/.test(p || ""), p)
const caixaPil = await j.avaliar(`const b=document.querySelector('[data-acao="lingua-alerta"]')||document.querySelector('[data-acao="lingua-pilula"]'); const r=b.getBoundingClientRect(); return JSON.stringify([r.x+r.width/2,r.y+r.height/2])`)
const [px, py] = JSON.parse(caixaPil)
await praFrente()
await mover(j, px, py)
await esperar(900)
const dica = await j.avaliar(`const d=document.querySelector('[data-acao="lingua-dica"]'); return d ? d.innerText : null`)
ok("C4 dica no hover: SEM INGLES e o nome da musica (e nao a que ja passou)", /SEM INGL/i.test(dica || "") && /T42 Sem ingles/.test(dica || "") && !/T42 Ja passou/.test(dica || ""), (dica || "").replace(/\n/g, " | "))
await praFrente()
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
await praFrente()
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
await noAr(MUS, 2)
const tamOff2 = await tamanhoPT(/santo, santo/i)
ok("C6 15/dez: desligada, o slide sem EN da musica traduzida volta ao tamanho normal", !!tamOff2 && tamOff2 === tamSem2, `${tamOff2}px (normal ${tamSem2}px)`)
await noAr(SEM, 2)
d = igual(sem2, await foto("c6-sem-s2-desligada"))
ok("C6 musica sem traducao: ligada = desligada, pixel a pixel", d.n === 0, JSON.stringify(d))
p = await pil()
ok("C6 pilula desligada, sem alerta", /"tom":"off"/.test(p || "") && /"alerta":false/.test(p || ""), p)
await fotoRegiao(j, join(PRINTS, "leva-k-lingua-pilula-off.png"))
const estiloOff2 = await j.ev(`return JSON.stringify(get(S.styles)[get(S.outputs).default.style])`)
ok("C6 estilo sem aliancaLingua", !/aliancaLingua/.test(estiloOff2))

// ------------------------------------------------------------- C9: desligada, ir ao ar nao grava o indice (B2)
const b2 = await j.ev(`${OUT}
L.refazerIndice(); await esp(100)
S.special.update(s=>{const i={...s.aliancaLinguasIndice}; if(i[${JSON.stringify(MUS)}]?.en) i[${JSON.stringify(MUS)}]={...i[${JSON.stringify(MUS)}], en:{...i[${JSON.stringify(MUS)}].en, naoCabe:1}}; return {...s, aliancaLinguasIndice:i}})
const ref=get(S.special).aliancaLinguasIndice; const m0=get(S.showsCache)[${JSON.stringify(MUS)}].timestamps
const {setOutput}=O
for (const k of [0,1,2,0]) { setOutput("slide",{id:${JSON.stringify(MUS)},layout:"L",index:k}); await esp(400) }
await esp(1500)
const depois=get(S.special).aliancaLinguasIndice
return JSON.stringify({mesmo: depois===ref, naoCabe: depois[${JSON.stringify(MUS)}]?.en?.naoCabe, modAntes:m0?.modified, modDepois:get(S.showsCache)[${JSON.stringify(MUS)}].timestamps?.modified})`)
const B2 = JSON.parse(b2)
ok("C9 desligada: trocar de slide nao regrava o indice (special intocado) e o nao cabe fica", B2.mesmo === true && B2.naoCabe === 1, b2)
await j.ev(`S.special.update(s=>{const i={...s.aliancaLinguasIndice}; if(i[${JSON.stringify(MUS)}]?.en) i[${JSON.stringify(MUS)}]={...i[${JSON.stringify(MUS)}], en:{...i[${JSON.stringify(MUS)}].en, naoCabe:0}}; return {...s, aliancaLinguasIndice:i}}); return 1`)

// ------------------------------------------------------------- C7: roteiro
const selosDe = () => j.avaliar(`return JSON.stringify([...document.querySelectorAll('[data-acao="lingua-selo"]')].map(s=>s.dataset.tipo+":"+s.innerText))`)
ok("C7 desligada e sem cobertura: nenhum selo no roteiro", (await selosDe()) === "[]", await selosDe())
await j.ev(`${OUT} S.projects.update(a=>{a[${JSON.stringify(PROJ)}].shows=[{id:${JSON.stringify(PASSOU)}},{id:${JSON.stringify(MUS)}},{id:${JSON.stringify(COMP)}}]; return a}); L.ligarLingua("en"); L.ligarLingua(null); L.alternarCobertura(); await esp(1200); return 1`)
const selos = await selosDe()
ok("C7 Ver cobertura: selos no roteiro (sem / EN 2/3 / EN)", selos === JSON.stringify(["sem:EN", "parcial:EN 2/3", "tem:EN"]), selos)
const resumo = await j.avaliar(`const r=document.querySelector('[data-acao="lingua-resumo-roteiro"]'); return r ? r.innerText : null`)
ok("C7 resumo no topo do roteiro", /EN/.test(resumo || ""), resumo)
await praFrente()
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
await praFrente()
await j.foto(join(PRINTS, "leva-k-lingua-editor.png"))
// clique numa linha do original: so ela, na linha marcada (o vizinho nao muda), e a marca anda
await clicarSel('[data-linha-trad="0:0"]')
await clicarSel('[data-linha-original="1:1"]')
v = JSON.parse(await vals())
ok("C8 clicar numa linha do original poe so ela na linha marcada", JSON.stringify(v) === JSON.stringify(["Make Your home in me", "All that I am", "Take my heart", "Make Your home in me", "Holy, holy is the Lord", "Worthy of praise"]), JSON.stringify(v))
await tecla(j, "z", { ctrl: true })
await esperar(300)
v = JSON.parse(await vals())
ok("C8 Ctrl+Z desfaz dentro do editor", v[0] === "I surrender to You", JSON.stringify(v))
// trecho de duas linhas selecionado com o mouse + clique no destino: desce a partir dali
const pontas = await j.ev(`const r=(s)=>{const g=document.createRange();g.selectNodeContents(document.querySelector(s));const x=g.getBoundingClientRect();return [x.left,x.right,x.top+x.height/2]}; return [r('[data-linha-original="2:0"]'),r('[data-linha-original="2:1"]')]`)
const rato = (type, x, y) => j.enviar("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 })
await rato("mousePressed", pontas[0][0] + 1, pontas[0][2])
await rato("mouseMoved", pontas[0][0] + 30, pontas[0][2])
await rato("mouseMoved", pontas[1][1] - 1, pontas[1][2])
await rato("mouseReleased", pontas[1][1] - 1, pontas[1][2])
await esperar(300)
await clicarSel('[data-linha-trad="0:0"]')
v = JSON.parse(await vals())
ok("C8 trecho selecionado + clique no destino: vai so para as duas linhas", JSON.stringify(v.slice(0, 3)) === JSON.stringify(["Holy, holy is the Lord", "Worthy of praise", "Take my heart"]), JSON.stringify(v))
// a seta da estrofe poe a estrofe a partir da linha marcada
await clicarSel('[data-linha-trad="0:0"]')
await clicarSel('[data-acao="lingua-estrofe"]')
v = JSON.parse(await vals())
ok("C8 a seta da estrofe volta o slide 1 e nao mexe no resto", JSON.stringify(v.slice(0, 4)) === JSON.stringify(["I surrender to You", "All that I am", "Take my heart", "Make Your home in me"]), JSON.stringify(v))
// apaga duas linhas e pede o rascunho: so elas; a maquina falha numa (C8b: a falha e dita)
await j.ev(`${OUT} L.internetDaLingua.traduzir = async (t, c) => { window.__t42.traduziu++; if (/Faz morada/.test(t)) throw new Error("rede caiu (teste)"); return "MT: " + t }; return 1`)
await j.avaliar(`for (const k of ["2:1","1:1"]) { const i=document.querySelector('[data-linha-trad="'+k+'"]'); i.value=""; i.dispatchEvent(new Event("input",{bubbles:true})) } return 1`)
await clicarSel('[data-acao="lingua-maquina"]')
await esperar(1800)
v = await vals()
ok("C8 rascunho de maquina so nas linhas vazias", JSON.parse(v)[5] === "MT: Digno de louvor" && JSON.parse(v)[4] === "Holy, holy is the Lord" && JSON.parse(v)[3] === "", v)
const erroMaq = await j.avaliar(`const e=document.querySelector('[data-acao="lingua-erro"]'); return e ? e.innerText : null`)
ok("C8b falha parcial da maquina dita no editor", /1 linha ficou sem rascunho/.test(erroMaq || "") && /rede caiu/.test(erroMaq || ""), erroMaq)
await j.avaliar(`const i=document.querySelector('[data-linha-trad="1:1"]'); i.value="Make Your home in me"; i.dispatchEvent(new Event("input",{bubbles:true})); return 1`)
const maq = await j.avaliar(`return document.querySelectorAll('input.e.maq').length`)
ok("C8 linha de maquina marcada (cinza, máq)", maq === 1, String(maq))
await praFrente()
await j.foto(join(PRINTS, "leva-k-lingua-editor-maquina.png"))
const hist0 = await j.ev(`return get(S.undoHistory).length`)
const mod0 = await j.ev(`return get(S.showsCache)[${JSON.stringify(SEM)}].timestamps?.modified ?? null`)
await clicarSel('[data-acao="lingua-gravar"]')
await esperar(900)
const gravado = await j.ev(`const s=get(S.showsCache)[${JSON.stringify(SEM)}]; return JSON.stringify({s0:s.slides.s0.aliancaLinguas, s2:s.slides.s2.aliancaLinguas, meta:s.meta.aliancaLinguas, h:get(S.undoHistory).length})`)
ok("C8 Gravar: slide.aliancaLinguas.en nos 3 slides, maquina marcada, titulo original guardado", /I surrender to You/.test(gravado) && /"maquina":\[false,true\]/.test(gravado) && /I Surrender/.test(gravado), gravado)
ok("C8 Gravar = uma entrada de historico", JSON.parse(gravado).h === hist0 + 1, `${hist0} -> ${JSON.parse(gravado).h}`)
const mod1 = await j.ev(`return get(S.showsCache)[${JSON.stringify(SEM)}].timestamps?.modified ?? null`)
ok("C8b Gravar sobe timestamps.modified (B1)", typeof mod1 === "number" && mod1 !== mod0 && mod1 > Date.now() - 60000, `${mod0} -> ${mod1}`)
await clicarSel('[data-acao="lingua-fechar"]')
ok("C8 fechar", !(await ed()))

// C8c: rascunho lento na musica A; troca para B no meio: nada de A cai em B
await j.ev(`${OUT} L.internetDaLingua.traduzir = async (t) => { await esp(700); return "MT-A: " + t }; L.abrirEditorDaLingua(${JSON.stringify(MUS)}, "en"); await esp(1200); return 1`)
await clicarSel('[data-acao="lingua-maquina"]')
await j.ev(`${OUT} L.abrirEditorDaLingua(${JSON.stringify(COMP)}, "en"); await esp(3000); return 1`)
const outra = await vals()
ok("C8c resposta atrasada da musica A nao cai na musica B", !/MT-A/.test(outra) && /Holy, holy is the Lord/.test(outra), outra)
await j.ev(`${OUT} L.fecharEditorDaLingua(); await esp(300); return 1`)

// ------------------------------------------------------------- C10: nenhuma saida mostra = vermelho
const c10 = await j.ev(`${OUT} L.ligarLingua("en"); await esp(500); const vid=get(S.special).aliancaVisualAtivo
VA.mudarLinha(vid,"default",(l)=>{l.lingua="nao"}); await esp(800)
let e={}; const p=L.estadoDaPilula.subscribe(x=>e=x); p()
const r=JSON.stringify({problema:e.problema, vermelho:e.vermelho, estilo:get(S.styles)[get(S.outputs).default.style].aliancaLingua||null})
VA.mudarLinha(vid,"default",(l)=>{l.lingua="sim"}); await esp(500); return r`)
ok("C10 coluna \"não\": pilula vermelha (nenhuma saida mostra)", /nenhuma saída/.test(c10) && /"vermelho":true/.test(c10), c10)

// ------------------------------------------------------------- C11: firstSlideTemplate
const c11 = await j.ev(`${OUT}
const capa=JSON.parse(JSON.stringify(get(S.templates)[${JSON.stringify(TL)}])); delete capa.settings.aliancaLingua; capa.name="T42 Capa"; capa.items[0].style=capa.items[0].style.replace("top:132px","top:300px")
S.templates.update(a=>({...a,${JSON.stringify(CAPA)}:capa, ${JSON.stringify(TL)}:{...a[${JSON.stringify(TL)}], settings:{...a[${JSON.stringify(TL)}].settings, firstSlideTemplate:${JSON.stringify(CAPA)}}}}))
await esp(300)
const antes=L.problemaDoModeloNasSaidas()
const n=L.criarIrmaosQueFaltam(); await esp(300)
return JSON.stringify({antes, n, depois:L.problemaDoModeloNasSaidas(), irmaoCapa:get(S.templates)[${JSON.stringify(CAPA)}].settings.aliancaLingua||null})`)
ok("C11 1o slide sem irmao acusa; criar faz o irmao do modelo do 1o slide", /1º slide/.test(c11) && /"n":1/.test(c11) && /"depois":null/.test(c11) && !/"irmaoCapa":null/.test(c11), c11)
await noAr(MUS, 1)
await noAr(MUS, 0)
const t11 = await textoSaida()
// a caixa do modelo do 1o slide esta em top 300 (o de musica, 132): o PT do slide 1 comeca em >= 280 (em px de 1080)
const topo11 = await saida.avaliar(`const t=[...document.querySelectorAll(".textContainer")].filter(x=>/EU ME RENDO/i.test(x.textContent)).map(x=>x.getBoundingClientRect()).filter(r=>r.height>0).map(r=>r.top); return t.length ? Math.round(Math.max(...t) / (innerHeight/1080)) : null`)
ok("C11 slide 1 com firstSlideTemplate sai com a lingua, no modelo do 1o slide", /I surrender to You/.test(t11) && topo11 !== null, `${t11.replace(/\n/g, " | ")} :: topo ${topo11}`)
await noAr(MUS, 1)
const topo11b = await saida.avaliar(`const t=[...document.querySelectorAll(".textContainer")].filter(x=>/TOMA O MEU/i.test(x.textContent)).map(x=>x.getBoundingClientRect()).filter(r=>r.height>0).map(r=>r.top); return t.length ? Math.round(Math.max(...t) / (innerHeight/1080)) : null`)
// o modelo do 1o slide tem a caixa 168 px (300 - 132) mais abaixo
ok("C11 slide 1 no modelo do 1o slide (caixa mais abaixo); slide 2 no de musica", topo11b !== null && topo11 - topo11b >= 120, `topo slide 1 ${topo11}, slide 2 ${topo11b}`)
await noAr(MUS, 0)
copyFileSync(await foto("c11-capa"), join(PRINTS, "leva-k-lingua-saida-primeiro-slide.png"))
await j.ev(`S.templates.update(a=>{const s={...a[${JSON.stringify(TL)}].settings}; delete s.firstSlideTemplate; a[${JSON.stringify(TL)}]={...a[${JSON.stringify(TL)}], settings:s}; return a}); return 1`)

// ------------------------------------------------------------- C12: ligar mede de novo o "nao cabe"
const longo = (n) => `This is a very long translated line number ${n} that keeps going and going so that it wraps across the projector box more than once`
const ptL = ["Primeira linha", "Segunda linha", "Terceira linha", "Quarta linha"]
const showLonga = { name: "T42 Longa", category: "song", settings: { activeLayout: "L", template: null }, timestamps: { created: Date.now(), modified: null, used: null }, meta: {}, quickAccess: {}, slides: { s0: { group: "Verso", globalGroup: "verse", color: null, settings: {}, notes: "", items: [caixa(ptL)], aliancaLinguas: { en: { linhas: ptL.map((_, i) => longo(i)) } } } }, layouts: { L: { name: "L", notes: "", slides: [{ id: "s0" }] } }, media: {} }
const c12 = await j.ev(`${OUT} L.ligarLingua(null); await esp(300)
S.shows.update(a=>({...a,${JSON.stringify(LONGA)}:{name:"T42 Longa",category:"song",timestamps:{}}})); S.showsCache.update(a=>({...a,${JSON.stringify(LONGA)}:${JSON.stringify(showLonga)}}))
S.projects.update(a=>{a[${JSON.stringify(PROJ)}].shows=[...a[${JSON.stringify(PROJ)}].shows,{id:${JSON.stringify(LONGA)}}]; return a})
S.special.update(sp=>{const i={...(sp.aliancaLinguasIndice||{})}; delete i[${JSON.stringify(LONGA)}]; return {...sp, aliancaLinguasIndice:i}})
L.refazerIndice([${JSON.stringify(LONGA)}]); await esp(200)
const antes=get(S.special).aliancaLinguasIndice[${JSON.stringify(LONGA)}]?.en?.naoCabe
L.ligarLingua("en"); await esp(2500)
let e={}; const p=L.estadoDaPilula.subscribe(x=>e=x); p()
return JSON.stringify({antes, depois:get(S.special).aliancaLinguasIndice[${JSON.stringify(LONGA)}]?.en?.naoCabe, linhas:(e.linhas||[]).map(l=>l.nome+":"+l.motivo)})`)
ok("C12 ligar mede de novo: a musica longa passa a 'nao cabe' e acende a pilula", /"antes":0/.test(c12) && /"depois":1/.test(c12) && /T42 Longa/.test(c12), c12)

// ------------------------------------------------------------- C13 (leva 42): saida em "Sem modelo" (o Visual da igreja): vale o modelo da musica
const M42 = "t42sm"
const A42 = "t42aviso"
const modeloLimpo = JSON.parse(JSON.stringify(MODELO))
modeloLimpo.settings = { backgroundColor: "#000000" }
const smShow = showDe("T42 Sem modelo na saida", true)
smShow.settings.template = "t42letras2"
for (const s of Object.values(smShow.slides)) for (const l of s.items[0].lines) l.text[0].style = MODELO.items[0].lines[0].text[0].style
const aviso = showDe("T42 Aviso", false)
aviso.category = "presentation"
aviso.settings.template = "t42letras2"
await j.ev(`${OUT} L.ligarLingua(null); O.setOutput("slide",null); await esp(400)
S.templates.update(a=>({...a, t42letras2:${JSON.stringify(modeloLimpo)}}))
S.shows.update(a=>({...a,${M42}:{name:"T42 Sem modelo na saida",category:"song",timestamps:{}},${A42}:{name:"T42 Aviso",category:"presentation",timestamps:{}}}))
S.showsCache.update(a=>({...a,${M42}:${JSON.stringify(smShow)},${A42}:${JSON.stringify(aviso)}}))
S.projects.update(a=>{a[${JSON.stringify(PROJ)}].shows=[{id:"${M42}"},{id:"${A42}"}]; return a})
VA.mudarCasa(get(S.special).aliancaVisualAtivo,"default","musica","slide"); await esp(900); return 1`)
// abrir na tela grava o modelo no slide (de sempre, com ou sem lingua): os dois lados da comparacao tem de vir DEPOIS disso
await j.ev(`S.activeShow.set({id:"${A42}",type:"show"}); await esp(1500); return 1`)
await noAr(SEM, 0)
await noAr(A42, 1)
const avisoOff = await foto("c13-aviso-off")
await noAr(M42, 0)
const c13 = await j.ev(`${OUT} L.ligarLingua("en"); await esp(900); const t=get(S.templates); const i=t.t42letras2.settings.aliancaLingua; return JSON.stringify({saida:get(S.styles)[get(S.outputs).default.style].template||null, irmao:!!(i&&t[i]), problema:L.problemaDoModeloNasSaidas("en")})`)
ok("C13 saida Sem modelo: ligar cria o irmao do modelo da musica sozinho, sem problema", c13 === JSON.stringify({ saida: null, irmao: true, problema: null }), c13)
await noAr(M42, 1)
const vezes = (t, re) => (t.match(re) || []).length
let t13 = await textoSaida()
ok("C13 PT e EN no telao, uma vez cada", vezes(t13, /Take my heart/g) === 1 && /TOMA O MEU/i.test(t13), t13.replace(/\n/g, " | "))
// so o estilo muda com o slide no ar (operador mexe na transicao): a saida reaplica o modelo sobre os itens prontos
await j.ev(`const id=get(S.outputs).default.style; S.styles.update(a=>({...a,[id]:{...a[id],transition:{text:{type:"fade",duration:123,easing:"sine"}}}})); await esp(1200); return 1`)
t13 = await textoSaida()
ok("C13 mudar so o estilo com EN no ar nao duplica a traducao", vezes(t13, /Take my heart/g) === 1, t13.replace(/\n/g, " | "))
await j.ev(`const id=get(S.outputs).default.style; S.styles.update(a=>{const s={...a[id]}; delete s.transition; return {...a,[id]:s}}); await esp(500); return 1`)
copyFileSync(await foto("c13-sem-modelo"), join(PRINTS, "leva-42-saida-sem-modelo-pt-en.png"))
await noAr(A42, 1)
d = igual(avisoOff, await foto("c13-aviso-on"))
ok("C13 apresentacao (aviso) com EN ligado = desligado, pixel a pixel", d.n === 0, JSON.stringify(d))

await j.ev(`${OUT} L.ligarLingua(null); await esp(900); return 1`)
await noAr(M42, 1)
t13 = await textoSaida()
const tam13 = await tamanhoPT(/toma o meu/i)
ok("C13 desligar em Sem modelo: o proximo slide volta a so PT, no tamanho normal", !/Take my heart/.test(t13) && !!tam13 && tam13 === tamSem2, `${tam13}px (normal ${tamSem2}px)`)

// ------------------------------------------------------------- C14 (leva 42): a fila, com internet falsa
await j.ev(`${OUT} L.ligarLingua(null); const F=await import(U("utils/aliancaLinguaEstado"))
S.showsCache.update(a=>{for (const [id,nome] of [["${SEM}","I Surrender (Hillsong)"],["${PASSOU}","Outra (Alguem)"]]) { a[id].meta={...(a[id].meta||{}),original:nome}; for (const s of Object.values(a[id].slides)) delete s.aliancaLinguas; if (a[id].meta.aliancaLinguas) delete a[id].meta.aliancaLinguas } return a})
F.filaDaLingua.set({codigo:"en",i:0,itens:[{showId:"${SEM}",nome:"T42 Sem ingles"},{showId:"${PASSOU}",nome:"T42 Ja passou"}]})
L.abrirEditorDaLingua("${SEM}","en"); await esp(4500); return 1`)
v = JSON.parse(await vals())
ok("C14 fila: abre preenchida, busca e encaixa sozinha", v[0] === "I surrender to You", JSON.stringify(v))
const antesDeGravar = await j.ev(`return JSON.stringify(Object.values(get(S.showsCache)["${SEM}"].slides).map(s=>!!s.aliancaLinguas))`)
ok("C14 fila: nada gravado sem clique", antesDeGravar === "[false,false,false]", antesDeGravar)
await praFrente()
await j.foto(join(PRINTS, "leva-42-fila.png"))
await noAr(SEM, 0)
await clicarSel('[data-acao="lingua-gravar"]')
const recusa = await j.avaliar(`return document.querySelector('[data-acao="lingua-erro"]')?.innerText || ""`)
const aindaNao = await j.ev(`return JSON.stringify(Object.values(get(S.showsCache)["${SEM}"].slides).map(s=>!!s.aliancaLinguas))`)
ok("C14 fila: musica no ar nao e gravada, nem pelo Gravar de cima", /no ar/.test(recusa) && aindaNao === "[false,false,false]", recusa)
await j.ev(`${OUT} O.setOutput("slide",null); await esp(900); return 1`)
await clicarSel('[data-acao="lingua-fila-gravar"]')
await esperar(4500)
const c14 = await j.avaliar(`return JSON.stringify({nome:document.querySelector('[data-acao="lingua-editor"] .tt')?.innerText, titulo:document.querySelector('[data-acao="lingua-titulo"]')?.value, n:document.querySelectorAll('[data-acao="lingua-resultados"] button').length})`)
ok("C14 fila: gravou e foi a proxima; resultado que nao bate fica para a pessoa escolher", c14 === JSON.stringify({ nome: "T42 Ja passou", titulo: "Outra", n: 1 }), c14)
const gravou = await j.ev(`return JSON.stringify(Object.values(get(S.showsCache)["${SEM}"].slides).map(s=>!!s.aliancaLinguas))`)
ok("C14 fila: a primeira ficou gravada", gravou === "[true,true,true]", gravou)
await clicarSel('[data-acao="lingua-fila-pular"]')
ok("C14 fila: pular a ultima fecha o editor", !(await ed()))
await j.ev(`S.showsCache.update(a=>{delete a["${M42}"]; delete a["${A42}"]; return a}); S.shows.update(a=>{delete a["${M42}"]; delete a["${A42}"]; return a}); S.templates.update(a=>{delete a[a.t42letras2?.settings?.aliancaLingua]; delete a.t42letras2; return a}); return 1`)

// ------------------------------------------------------------- limpeza
await j.ev(`${OUT} L.ligarLingua(null); O.setOutput("slide",null); await esp(300)
S.projects.update(a=>{delete a[${JSON.stringify(PROJ)}]; return a})
S.templates.update(a=>{delete a[${JSON.stringify(CAPA)}]; return a})
S.special.update(sp=>{const i={...(sp.aliancaLinguasIndice||{})}; for (const id of ${JSON.stringify([MUS, SEM, PASSOU, COMP, LONGA])}) delete i[id]; return {...sp, aliancaLinguasIndice:i}})
for (const id of ${JSON.stringify([MUS, SEM, PASSOU, COMP, LONGA])}) { S.showsCache.update(a=>{delete a[id]; return a}); S.shows.update(a=>{delete a[id]; return a}) }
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
