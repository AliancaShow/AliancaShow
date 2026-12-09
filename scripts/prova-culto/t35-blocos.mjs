// Leva H: "Organizar partes" em BLOCOS (pais seguidos da mesma secao viram pai + filhos), repetidos com confirmacao, H3 e o Desfazer.
// Fumaca contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR=C:/prova-perfil), 1920x1080. A INTERNET E SIMULADA no proprio renderizador
// (`internetDoLote.perguntar`): nada vai a sites de verdade. Diferente da t31, esta GRAVA (aplica, com o backup do app no perfil de prova). No fim
// tira as musicas T35 do app e apaga os .show delas na pasta de shows DO PERFIL DE PROVA (conferida de novo), e limpa as chaves do lote.
//   FS_PERFIL_DIR=C:/prova-perfil node scripts/prova-culto/t35-blocos.mjs
//   A  rodada: Referencia (refrao por referencia) e Linhas (refrao copiado) aplicadas sozinhas em blocos, com a ordem achatada igual; os
//      repetidos ficam em "Para revisar" (nunca saem sozinhos); a copia com fundo proprio nem e oferecida; o nextTimer de um membro vai para
//      os filhos da cabeca; "Ja aplicada" (rotulo por linha, memoria "achou" de antes) consultada UMA vez e reorganizada; "A mao" intocada;
//      o Ctrl+Z da "Ja aplicada" foi esquecido (o resto fica)
//   B  "Tirar 1 repetido" na Linhas tira so a copia; na Referencia, desmarcar e "Deixar": o refrao fica
//   C  teclas no Mostrar: Q/W/E caem na cabeca de cada bloco, Z no proximo refrao, a seta anda pelos filhos
//   D  "Desfazer este lote": a musica que acabou de sair do telao fica (aviso); depois de limpar o cache do telao, tudo volta IDENTICO
//   E  mexido depois (fundo numa entrada): "Desfazer esta musica" nao mexe e avisa; F: outra rodada nao consulta a "Ja aplicada" de novo
//   G  musica no ar: o ⋮ "Organizar so esta" recusa
import { readdirSync, unlinkSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const dados = await j.ev(`return get(S.showsPath) || ((get(S.dataPath) || "") + "/Shows")`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados) || !/prova-perfil/i.test(dados)) throw new Error("recusado: a pasta de shows nao e a do perfil de prova: " + dados)

const L = `const L=await import(U("utils/aliancaPartesLote"));`
const IDS = { ref: "t35_ref", lin: "t35_lin", ja: "t35_ja", mao: "t35_mao" }
const NOMES = { ref: "000 T35 Referencia", lin: "000 T35 Linhas", ja: "000 T35 Ja aplicada", mao: "000 T35 A mao" }

const clicar = async (rotulo, expr) => {
    const l = await localizar(j, expr)
    ok("clique: " + rotulo, l.ok, l.motivo)
    if (l.ok) await clicarEm(j, l.x, l.y)
    await esperar(300)
}
const fimDaRodada = async () => {
    for (let t = 0; t < 600; t++) {
        if ((await j.ev(`${L} return get(L.lotePartes).fase`)) === "fim") return true
        await esperar(500)
    }
    return false
}
/** slides e leiautes da musica, como estao no cache */
// sem o ruido do Textbox (autoFontSize), com as chaves em ordem e a cor vazia igual a null (revisao: falha intermitente)
const foto = (k) =>
    j
        .ev(
            `const s=get(S.showsCache)[${JSON.stringify(IDS[k])}]; if(!s) return "null"
const limpo=(v,k)=>{ if(Array.isArray(v)) return v.map(x=>limpo(x)); if(v&&typeof v==="object"){ const o={}; Object.keys(v).sort().forEach(c=>{ if(c==="autoFontSize"||c==="previewAutoFontSize") return; o[c]=limpo(v[c],c) }); return o } return k==="color"&&!v?null:v }
return JSON.stringify(limpo({slides:s.slides,layouts:s.layouts}))`
        )
        .then(JSON.parse)
/** a ordem achatada (o que as setas percorrem), pelo proprio FreeShow (_show().layouts().ref()) */
const achatado = (k) => j.ev(`const H=await import(U("components/helpers/shows")); const s=get(S.showsCache)[${JSON.stringify(IDS[k])}]; const ref=H._show(${JSON.stringify(IDS[k])}).layouts("active").ref()[0]||[]; return JSON.stringify(ref.map(r=>r.id+"="+(s.slides[r.id].items[0].lines.map(l=>l.text[0].value).join("/"))))`).then(JSON.parse)
const entradas = (k) => j.ev(`const s=get(S.showsCache)[${JSON.stringify(IDS[k])}]; return JSON.stringify(s.layouts.L.slides)`).then(JSON.parse)
const itemDe = (nome) => `[...document.querySelectorAll('[data-acao="lista-revisar"] .it')].find(x=>x.querySelector(".nome")?.innerText===${JSON.stringify(nome)})`
const buscas = () => j.ev(`return window.__t35.filter(p=>p.acao==="buscar").map(p=>p.titulo)`)

const SITE = `[Verse 1]\\nQuando eu me levanto pela manhã\\nTua graça já está lá\\n[Chorus]\\nSanto santo santo\\nDeus poderoso\\nSanto santo santo\\nDigno de louvor\\n[Verse 2]\\nNos vales escuros eu não temo\\nTua mão me segura agora\\n[Chorus]\\nSanto santo santo\\nDeus poderoso\\nSanto santo santo\\nDigno de louvor`

try {
    await j.ev(`
${L}
for (const k of ["consultadas","revisar","diario"]) localStorage.removeItem("aliancaShow.partes."+k)
S.activeShow.set(null)
const txt=(t)=>[{type:"text",style:"top:0;",lines:t.split("|").map(l=>({align:"",text:[{value:l,style:""}]}))}]
const sl=(t,x={})=>({group:"Verso",color:null,settings:{},notes:"",items:txt(t),...x})
const V1={a1:"Quando eu me levanto pela manhã",a2:"Tua graça já está lá"}, V2={b1:"Nos vales escuros eu não temo",b2:"Tua mão me segura agora"}
const R=["Santo santo santo","Deus poderoso","Santo santo santo","Digno de louvor"]
const mk=(id,nome,slides,ordem)=>({name:nome,category:null,settings:{activeLayout:"L",template:null},timestamps:{created:Date.now(),modified:1000,used:null},meta:{},quickAccess:{},slides,layouts:{L:{name:"Padrão",notes:"",slides:ordem}},media:{}})
const base=(pre="c")=>{const s={}; Object.entries({...V1,...V2}).forEach(([k,v])=>s[k]=sl(v)); R.forEach((t,i)=>s[pre+(i+1)]=sl(t)); return s}
const ids=(a)=>a.map(id=>typeof id==="string"?{id}:id)
const C=["c1","c2","c3","c4"]
// Referencia: o refrao (com a linha repetida dentro) chamado de novo pelo arranjo
const ref=mk(${JSON.stringify(IDS.ref)},${JSON.stringify(NOMES.ref)},base(),ids(["a1","a2",...C,"b1","b2",...C]))
// Linhas: o refrao COPIADO em slides novos (d*) e de novo no fim (e*, com fundo na entrada: nem e oferecido); nextTimer num membro do Verso 1
const lsl=base(); R.forEach((t,i)=>{lsl["d"+(i+1)]=sl(t); lsl["e"+(i+1)]=sl(t)})
const lin=mk(${JSON.stringify(IDS.lin)},${JSON.stringify(NOMES.lin)},lsl,ids(["a1",{id:"a2",nextTimer:4},...C,"b1","b2","d1","d2","d3","d4",{id:"e1",background:"t35fundo"},"e2","e3","e4"]))
// Ja aplicada: um rotulo por linha (o que a 1.9.18 fazia); memoria "achou" de antes da leva H
const jsl=base(); Object.keys(jsl).forEach(k=>Object.assign(jsl[k], k.startsWith("c")?{group:"Refrão",globalGroup:"chorus"}:{group:"Verso",globalGroup:"verse"}))
const ja=mk(${JSON.stringify(IDS.ja)},${JSON.stringify(NOMES.ja)},jsl,ids(["a1","a2",...C,"b1","b2",...C]))
// A mao: organizada a mao (memoria "sem-precisar"), Verso 1 e Verso 2 de um slide cada, vizinhos
const mao=mk(${JSON.stringify(IDS.mao)},${JSON.stringify(NOMES.mao)},{v1:sl("Quando eu me levanto pela manhã|Tua graça já está lá",{globalGroup:"verse"}),v2:sl("Nos vales escuros eu não temo|Tua mão me segura agora",{globalGroup:"verse"}),c:sl(R.join("|"),{group:"Refrão",globalGroup:"chorus"})},ids(["v1","v2","c"]))
const cheios={${JSON.stringify(IDS.ref)}:ref,${JSON.stringify(IDS.lin)}:lin,${JSON.stringify(IDS.ja)}:ja,${JSON.stringify(IDS.mao)}:mao}
const leves={}; Object.entries(cheios).forEach(([id,s])=>leves[id]={name:s.name,category:null,timestamps:s.timestamps})
S.shows.update(a=>({...a,...leves})); S.showsCache.update(a=>({...a,...cheios}))
localStorage.setItem("aliancaShow.partes.consultadas", JSON.stringify({${JSON.stringify(IDS.ja)}:{em:1,resultado:"achou",modificado:1000},${JSON.stringify(IDS.mao)}:{em:1,resultado:"sem-precisar",modificado:1000}}))
// o Ctrl+Z de antes: um passo da "Ja aplicada" (sai) e um de outra coisa (fica)
S.undoHistory.update(a=>[...a,{id:"UPDATE",location:{page:"show",id:"show_key",show:{id:${JSON.stringify(IDS.ja)}}},oldData:{key:"slides"},newData:{key:"slides"}},{id:"UPDATE",location:{page:"show",id:"t35_outra_coisa"},oldData:{},newData:{}}])
window.__t35=[]; window.__t35original=L.internetDoLote.perguntar
L.internetDoLote.perguntar=async(p)=>{
  window.__t35.push(p); await esp(20)
  if (p.acao==="buscar") {
    if (/000 T35 /.test(p.titulo||"")) return {resultados:[{source:"Genius",key:"t35/"+p.titulo,title:p.titulo,artist:""}],respondeu:1,falhou:0,indisponivel:0,bloqueado:false,fontes:{Genius:"respondeu","Ultimate Guitar":"respondeu"}}
    return {resultados:[],respondeu:2,falhou:0,indisponivel:0,bloqueado:false,fontes:{Genius:"respondeu","Ultimate Guitar":"respondeu"}}
  }
  return {texto:${JSON.stringify(SITE)}.replace(/\\\\n/g,"\\n"),estado:"respondeu",bloqueado:false}
}
MODO("culto"); await esp(300); return 1`)
    const antes = { ref: await foto("ref"), lin: await foto("lin"), ja: await foto("ja"), mao: await foto("mao") }
    const achAntes = { ref: await achatado("ref"), lin: await achatado("lin"), ja: await achatado("ja") }
    ok("preparo: 4 musicas T35 no cache", !!(antes.ref && antes.lin && antes.ja && antes.mao) && achAntes.ref.length === 12)

    // ---------- A
    await j.ev(`${L} L.abrirOrganizarPartes(); await esp(500); return 1`)
    await clicar("Organizar", `document.querySelector('[data-acao="rodar-organizar"]')`)
    ok("A a rodada terminou", await fimDaRodada())
    const est = await j.ev(`${L} const e=get(L.lotePartes); return JSON.stringify({resumo:e.resumo, aviso:e.aviso, itens:e.itens.filter(i=>/T35/.test(i.nome)).map(i=>({n:i.nome,e:i.estado,so:!!i.soRepetidos,rep:(i.decisao.estrutura?.repetidos||[]).map(r=>r.tipo+":"+r.cabeca)}))})`).then(JSON.parse)
    const it = (n) => est.itens.find((i) => i.n === n) || {}
    const b1 = await buscas()
    ok("A consultou Referencia, Linhas e Ja aplicada uma vez cada; A mao nao", [NOMES.ref, NOMES.lin, NOMES.ja].every((n) => b1.filter((t) => t === n).length === 1) && !b1.includes(NOMES.mao), JSON.stringify(b1.filter((t) => /T35/.test(t))))
    ok("A resumo diz que 1 musica foi reorganizada em blocos", /1 música reorganizada em blocos/.test(est.resumo), est.resumo)
    ok("A Referencia aplicada sozinha; o refrao chamado de novo espera (referencia)", it(NOMES.ref).e === "aplicada" && it(NOMES.ref).so && JSON.stringify(it(NOMES.ref).rep) === JSON.stringify(["referencia:c1"]), JSON.stringify(it(NOMES.ref)))
    ok("A Linhas aplicada; so a copia sem fundo e oferecida", it(NOMES.lin).e === "aplicada" && JSON.stringify(it(NOMES.lin).rep) === JSON.stringify(["copia:d1"]), JSON.stringify(it(NOMES.lin)))
    ok("A Ja aplicada reorganizada (sem repetido de copia)", it(NOMES.ja).e === "aplicada", JSON.stringify(it(NOMES.ja)))
    const ref1 = await foto("ref")
    ok("A Referencia: so as cabecas no leiaute, refrao com 3 filhos", JSON.stringify((await entradas("ref")).map((e) => e.id)) === JSON.stringify(["a1", "c1", "b1", "c1"]) && JSON.stringify(ref1.slides.c1.children) === JSON.stringify(["c2", "c3", "c4"]) && ref1.slides.c1.globalGroup === "chorus" && ref1.slides.c3.group === null)
    ok("A Referencia: a ordem achatada (setas) e a mesma", JSON.stringify(await achatado("ref")) === JSON.stringify(achAntes.ref))
    const lin1 = await entradas("lin")
    ok("A Linhas: o nextTimer do membro foi para os filhos da cabeca do Verso 1", JSON.stringify(lin1[0]) === JSON.stringify({ id: "a1", children: { a2: { nextTimer: 4 } } }), JSON.stringify(lin1[0]))
    ok(
        "A Linhas: a copia com fundo continua, com o fundo na cabeca dela",
        lin1.some((e) => e.id === "e1" && e.background === "t35fundo")
    )
    ok("A Linhas: a ordem achatada e a mesma", JSON.stringify(await achatado("lin")) === JSON.stringify(achAntes.lin))
    ok("A Ja aplicada: refrao em bloco, rotulos iguais", JSON.stringify((await entradas("ja")).map((e) => e.id)) === JSON.stringify(["a1", "c1", "b1", "c1"]) && JSON.stringify(await achatado("ja")) === JSON.stringify(achAntes.ja))
    ok("A A mao intocada", JSON.stringify(await foto("mao")) === JSON.stringify(antes.mao))
    const hist = await j.ev(`return JSON.stringify(get(S.undoHistory).map(h=>JSON.stringify(h)))`).then(JSON.parse)
    ok("A o Ctrl+Z da Ja aplicada foi esquecido; o de outra coisa ficou", !hist.some((h) => h.includes(IDS.ja)) && hist.some((h) => h.includes("t35_outra_coisa")))
    const mem = await j.ev(`return localStorage.getItem("aliancaShow.partes.consultadas")`).then(JSON.parse)
    ok("A memoria: Ja aplicada 'achou' com juntou=1; A mao 'sem-precisar'", mem[IDS.ja]?.resultado === "achou" && mem[IDS.ja]?.juntou === 1 && mem[IDS.mao]?.resultado === "sem-precisar", JSON.stringify({ ja: mem[IDS.ja], mao: mem[IDS.mao] }))
    const diario = await j.ev(`return localStorage.getItem("aliancaShow.partes.diario")`).then(JSON.parse)
    const ultimo = diario[diario.length - 1]
    ok("A diario: uma entrada 'estrutura' por musica (3)", ultimo.entradas.filter((x) => x.tipo === "estrutura").length === 3, String(ultimo.entradas.length))
    const txtLin = await j.ev(`const it=${itemDe(NOMES.lin)}; return it?it.innerText:""`)
    ok("A janela: Linhas em 'Para revisar' com 'Refrão de novo', as linhas e 'Tirar 1 repetido'", /Refrão de novo, depois de Verso/.test(txtLin) && /Santo santo santo \/ Deus poderoso/.test(txtLin) && /Tirar 1 repetido/.test(txtLin), txtLin.replace(/\s+/g, " ").slice(0, 300))

    // ---------- B
    await clicar("Tirar 1 repetido (Linhas)", `${itemDe(NOMES.lin)}?.querySelector('[data-acao="aplicar-item"]')`)
    for (let t = 0; t < 60 && (await j.ev(`return !!${itemDe(NOMES.lin)}`)); t++) await esperar(500)
    const lin2 = await foto("lin")
    ok("B a copia saiu do show e do leiaute; o resto igual", !["d1", "d2", "d3", "d4"].some((k) => lin2.slides[k]) && JSON.stringify(await achatado("lin")) === JSON.stringify(achAntes.lin.filter((x) => !/^d\d=/.test(x))), JSON.stringify((await entradas("lin")).map((e) => e.id)))
    await clicar("desmarcar o repetido (Referencia)", `${itemDe(NOMES.ref)}?.querySelector('[data-acao="repetidos-item"] input')`)
    ok("B sem caixinha marcada o botao diz 'Tirar 0' e fica desligado", await j.ev(`const b=${itemDe(NOMES.ref)}?.querySelector('[data-acao="aplicar-item"]'); return !!b && b.disabled && /Tirar 0/.test(b.innerText)`))
    await clicar("Deixar (Referencia)", `${itemDe(NOMES.ref)}?.querySelector('[data-acao="pular-item"]')`)
    ok("B Referencia saiu de 'Para revisar' e o refrao continua 2 vezes", !(await j.ev(`return !!${itemDe(NOMES.ref)}`)) && JSON.stringify((await entradas("ref")).map((e) => e.id)) === JSON.stringify(["a1", "c1", "b1", "c1"]))
    await clicar("Fechar", `[...document.querySelectorAll('[data-acao="janela-organizar-partes"] button.primario')].find(b=>b.innerText==="Fechar")`)

    // ---------- C
    await j.ev(`S.activeShow.set({id:${JSON.stringify(IDS.ref)},type:"show"}); await esp(1500); document.activeElement?.blur?.(); return 1`)
    const noAr = () => j.ev(`const o=Object.values(get(S.outputs)).find(o=>!o.stageOutput && o.out?.slide); return o?JSON.stringify({id:o.out.slide.id,i:o.out.slide.index}):"null"`)
    const em = (i) => JSON.stringify({ id: IDS.ref, i })
    await tecla(j, "q")
    await esperar(600)
    ok("C Q vai a cabeca do Verso 1 (slide 1)", (await noAr()) === em(0), await noAr())
    await tecla(j, "w")
    await esperar(600)
    ok("C W vai a cabeca do Refrao (slide 3)", (await noAr()) === em(2), await noAr())
    await tecla(j, "ArrowRight")
    await esperar(600)
    ok("C a seta anda pelos filhos do bloco (slide 4)", (await noAr()) === em(3), await noAr())
    await tecla(j, "e")
    await esperar(600)
    ok("C E vai a cabeca do Verso 2 (slide 7)", (await noAr()) === em(6), await noAr())
    await tecla(j, "z")
    await esperar(600)
    ok("C Z vai a cabeca do proximo refrao (slide 9)", (await noAr()) === em(8), await noAr())
    await tecla(j, "Escape")
    await esperar(800)

    // ---------- G (ainda com o ultimo slide dela no cache do telao; poe no ar de novo)
    await tecla(j, "q")
    await esperar(600)
    await j.ev(`${L} L.abrirOrganizarPartes([${JSON.stringify(IDS.ref)}]); await esp(300); await L.rodarLote(); return 1`)
    ok("G no ar: o ⋮ recusa", /está no ar/.test(await j.ev(`${L} return get(L.lotePartes).aviso`)), await j.ev(`${L} return get(L.lotePartes).aviso`))
    await j.ev(`${L} L.fecharOrganizarPartes(); return 1`)
    await tecla(j, "Escape")
    await esperar(800)

    // ---------- D
    const loteId = ultimo.id
    await j.ev(`S.activeShow.set(null); ${L} L.abrirOrganizarPartes(); await esp(600); return 1`)
    // "Limpar só a letra" guarda o ultimo slide no cache do telao (clear.ts); o Esc do Mostrar limpa tudo. Simula o primeiro caso
    await j.ev(`S.outputSlideCache.set({t35saida:{id:${JSON.stringify(IDS.ref)},layout:"L",index:2}}); return 1`)
    await clicar("Desfazer o último lote", `document.querySelector('[data-acao="desfazer-anterior"]')`)
    for (let t = 0; t < 60 && !(await j.ev(`${L} return !!get(L.lotePartes).aviso || !document.querySelector('[data-acao="desfazer-anterior"]')`)); t++) await esperar(500)
    await esperar(1500)
    const avisoD = await j.ev(`${L} return get(L.lotePartes).aviso`)
    ok("D a que acabou de sair do telao fica, com o aviso", /acabou de sair do telão/.test(avisoD) && JSON.stringify((await entradas("ref")).map((e) => e.id)) === JSON.stringify(["a1", "c1", "b1", "c1"]), avisoD)
    const linD = await foto("lin")
    const difLin = [...Object.keys(antes.lin.slides).filter((k) => JSON.stringify(antes.lin.slides[k]) !== JSON.stringify(linD.slides[k])), JSON.stringify(antes.lin.layouts) === JSON.stringify(linD.layouts) ? "" : "layouts:" + JSON.stringify(linD.layouts.L.slides.map((e) => e.id))].filter(Boolean)
    ok("D Linhas volta IDENTICA (organizar + tirar a copia, uma entrada so)", !difLin.length, JSON.stringify(difLin).slice(0, 300) + " / " + JSON.stringify(linD.slides[difLin[0]] || "").slice(0, 300))
    ok("D Ja aplicada volta IDENTICA", JSON.stringify(await foto("ja")) === JSON.stringify(antes.ja))
    await j.ev(`S.outputSlideCache.set({}); ${L} await L.desfazer(${JSON.stringify(loteId)}); return 1`)
    ok("D limpo o cache do telao, Referencia volta IDENTICA", JSON.stringify(await foto("ref")) === JSON.stringify(antes.ref))
    // revisao 2: a desfeita sai do "Para revisar" guardado e o "Tirar" dela recusa (o item virou "desfeita")
    const guardado = await j.ev(`return localStorage.getItem("aliancaShow.partes.revisar")||""`)
    ok("D desfeita sai do Para revisar guardado", !guardado.includes(JSON.stringify(IDS.ref)) && !guardado.includes(JSON.stringify(IDS.lin)), guardado.slice(0, 200))
    const refAntesTirar = await foto("ref")
    await j.ev(`${L} await L.aplicarUm(${JSON.stringify(IDS.ref)}); return 1`)
    ok("D Tirar da desfeita recusa (nada muda)", JSON.stringify(await foto("ref")) === JSON.stringify(refAntesTirar))
    await j.ev(`${L} L.fecharOrganizarPartes(); return 1`)

    // ---------- E e F
    const marca = (await buscas()).length
    await j.ev(`${L} L.abrirOrganizarPartes(); await esp(300); await L.rodarLote(); return 1`)
    await fimDaRodada()
    const b2 = (await buscas()).slice(marca)
    ok("F outra rodada: nenhuma T35 consultada de novo (Ja aplicada com juntou=1, A mao sem-precisar)", !b2.some((t) => /T35/.test(t)), JSON.stringify(b2.filter((t) => /T35/.test(t))))
    await j.ev(`${L} L.fecharOrganizarPartes(); L.abrirOrganizarPartes([${JSON.stringify(IDS.lin)}]); await esp(300); await L.rodarLote(); return 1`)
    await fimDaRodada()
    const loteE = await j.ev(`${L} return get(L.lotePartes).loteId`)
    ok("E Linhas reorganizada de novo pelo ⋮", JSON.stringify((await entradas("lin")).map((e) => e.id)).startsWith(JSON.stringify(["a1", "c1"]).slice(0, -1)), JSON.stringify((await entradas("lin")).map((e) => e.id)))
    await j.ev(`S.showsCache.update(a=>{a[${JSON.stringify(IDS.lin)}].layouts.L.slides[1].background="mexido"; return a}); return 1`)
    const linMexida = await foto("lin")
    await j.ev(`${L} await L.desfazer(${JSON.stringify(loteE)}, ${JSON.stringify(IDS.lin)}); return 1`)
    const avisoE = await j.ev(`${L} return get(L.lotePartes).aviso`)
    ok("E mexida depois: o Desfazer nao mexe e avisa (com o backup)", /mudou depois de organizar/.test(avisoE) && /backup/.test(avisoE) && JSON.stringify(await foto("lin")) === JSON.stringify(linMexida), avisoE)
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await tecla(j, "Escape").catch(() => {})
    const pasta = dados
    await j
        .ev(
            `${L} L.pararLote(); if (window.__t35original) L.internetDoLote.perguntar=window.__t35original; L.fecharOrganizarPartes(); S.activeShow.set(null); S.outputSlideCache.set({})
for (const k of ["consultadas","revisar","diario"]) localStorage.removeItem("aliancaShow.partes."+k)
S.undoHistory.update(a=>a.filter(h=>!JSON.stringify(h).includes("t35_"))); S.redoHistory.update(a=>a.filter(h=>!JSON.stringify(h).includes("t35_")))
S.shows.update(a=>{Object.keys(a).filter(k=>k.startsWith("t35_")).forEach(k=>delete a[k]); return a}); S.showsCache.update(a=>{Object.keys(a).filter(k=>k.startsWith("t35_")).forEach(k=>delete a[k]); return a}); return 1`
        )
        .catch(() => {})
    // os .show gravados pela fumaca, so na pasta de shows do perfil de prova
    if (pasta && /prova-perfil/i.test(pasta) && !/[\\/](documents|documentos)[\\/]/i.test(pasta)) {
        try {
            for (const f of readdirSync(pasta)) if (/^000 T35 .*\.show$/.test(f)) unlinkSync(join(pasta, f))
        } catch (e) {
            console.log("aviso: nao deu para apagar os .show T35: " + e)
        }
    }
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT35: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT35: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
