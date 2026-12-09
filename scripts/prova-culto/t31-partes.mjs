// Leva G (G1/G8): "Organizar partes" com a internet em rodadas de 20 que continuam de onde pararam.
// Fumaca contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR=C:/prova-perfil), 1920x1080. A INTERNET E SIMULADA no proprio renderizador
// (`internetDoLote.perguntar` do aliancaPartesLote): nada vai a sites de verdade. 45 musicas de teste so no cache do app (nada e gravado:
// nenhuma resposta simulada da confianca ALTA, entao nao ha backup nem gravacao).
//   node scripts/prova-culto/t31-partes.mjs
//   A  rodada 1 consulta 20; a "Musica 07" falha (rede) e mostra "não respondeu"; as outras "a internet não achou"; o resumo tem os numeros
//   B  rodada 2 ("Consultar as próximas 20"): as 20 seguintes (a 07, que falhou, vai para o fim da fila); nenhuma "nao achou" repetida
//   C  rodada 3: as ultimas e depois a 07 de novo; o "Para revisar" da rodada 1 continua la
//   D  as rodadas seguintes acabam o acervo e o botao "próximas" some; nenhuma musica consultada 2 vezes (fora a 07)
//   E  fechar e abrir a janela: o "Para revisar" volta (marcado "de antes")
import { abrir, clicarEm, esperar, localizar } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const dados = await j.ev(`return get(S.showsPath) || ""`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados)) throw new Error("recusado: pasta de shows real: " + dados)

const N = 45
const nome = (i) => `000 T31 Musica ${String(i).padStart(2, "0")}`
const clicar = async (rotulo, expr) => {
    const l = await localizar(j, expr)
    ok("clique: " + rotulo, l.ok, l.motivo)
    if (l.ok) await clicarEm(j, l.x, l.y)
    await esperar(300)
}
const fimDaRodada = async () => {
    for (let t = 0; t < 400; t++) {
        if ((await j.ev(`const L=await import(U("utils/aliancaPartesLote")); return get(L.lotePartes).fase`)) === "fim") return true
        await esperar(500)
    }
    return false
}
// os titulos que a internet simulada recebeu numa rodada. So as musicas T31: o perfil de teste tem musicas reais sem partes (ex.: "ousado
// amor (ao vivo)") que tambem entram na fila e vao para a internet simulada (que responde "nao achou"); a fumaca nao supoe o acervo so dela
const buscasDesde = (n) => j.ev(`return window.__t31.slice(${n}).filter(p=>p.acao==="buscar" && /^000 T31 Musica /.test(p.titulo||"")).map(p=>p.titulo)`)
const totalBuscas = () => j.ev(`return window.__t31.length`)
const estado = () => j.ev(`const L=await import(U("utils/aliancaPartesLote")); const e=get(L.lotePartes); return JSON.stringify({fase:e.fase, rodada:e.rodada, faltam:e.faltam, resumo:e.resumo, aviso:e.aviso, revisar:e.itens.filter(i=>i.estado==="revisar").map(i=>i.nome)})`).then(JSON.parse)
const seloDe = (n) => j.ev(`const it=[...document.querySelectorAll('[data-acao="lista-revisar"] .it')].find(x=>x.querySelector(".nome")?.innerText===${JSON.stringify(n)}); return it ? it.querySelector('[data-acao="selo-consulta"]').innerText+" | "+it.querySelector(".rod").innerText : ""`)

try {
    await j.ev(`
const L=await import(U("utils/aliancaPartesLote"))
localStorage.removeItem("aliancaShow.partes.consultadas"); localStorage.removeItem("aliancaShow.partes.revisar")
const txt=(t)=>[{type:"text",style:"",lines:t.split("|").map(l=>({align:"",text:[{value:l,style:""}]}))}]
const sl=(t)=>({group:"Verso",globalGroup:"verse",color:null,settings:{},notes:"",items:txt(t)})
const leves={}, cheios={}
for (let i=0;i<${N};i++) {
  const n=${JSON.stringify(nome(0))}.slice(0,-2)+String(i).padStart(2,"0"), id="t31_m"+String(i).padStart(2,"0")
  const slides={v1:sl("Quando eu me levanto "+i+"|Tua graça está lá"),c:sl("Santo santo é o Senhor "+i+"|Digno de louvor"),v2:sl("Nos vales escuros "+i+"|Tua mão me segura")}
  const ts={created:Date.now(),modified:1000,used:null}
  cheios[id]={name:n,category:null,settings:{activeLayout:"L",template:null},timestamps:ts,meta:{},quickAccess:{},slides,layouts:{L:{name:"Padrão",notes:"",slides:["v1","c","v2","c"].map(id=>({id}))}},media:{}}
  leves[id]={name:n,category:null,timestamps:ts}
}
S.shows.update(a=>({...a,...leves})); S.showsCache.update(a=>({...a,...cheios}))
window.__t31=[]; window.__t31falhou=false; window.__t31original=L.internetDoLote.perguntar
L.internetDoLote.perguntar=async(p)=>{
  window.__t31.push(p)
  await esp(20)
  if (p.acao==="buscar") {
    const n=/T31 Musica (\\d+)/.exec(p.titulo||"")?.[1]
    if (n==="07" && !window.__t31falhou) { window.__t31falhou=true; return {resultados:[],respondeu:0,falhou:2,bloqueado:false,fontes:{Genius:"falhou","Ultimate Guitar":"falhou"}} }
    if (n && +n%5===0) return {resultados:[{source:"Ultimate Guitar",key:"https://tabs.ultimate-guitar.com/tab/t31/"+n,title:p.titulo,artist:""}],respondeu:1,falhou:0,indisponivel:1,bloqueado:false,fontes:{Genius:"indisponivel","Ultimate Guitar":"respondeu"}}
    return {resultados:[],respondeu:1,falhou:0,indisponivel:1,bloqueado:false,fontes:{Genius:"indisponivel","Ultimate Guitar":"respondeu"}}
  }
  return {texto:"[Chorus]\\nOutra coisa bem diferente\\nNada a ver com a letra",estado:"respondeu",bloqueado:false}
}
MODO("culto"); await esp(300); L.abrirOrganizarPartes(); await esp(500); return 1`)
    ok("janela aberta, internet ligada", await j.ev(`const L=await import(U("utils/aliancaPartesLote")); return !!document.querySelector('[data-acao="janela-organizar-partes"]') && get(L.lotePartes).internet`))

    // ---------- A
    let marca = await totalBuscas()
    await clicar("Organizar", `document.querySelector('[data-acao="rodar-organizar"]')`)
    ok("A rodada 1 terminou", await fimDaRodada())
    const r1 = await buscasDesde(marca)
    ok("A rodada 1 consultou 20, as 20 primeiras pelo nome", r1.length === 20 && r1[0] === nome(0) && r1[19] === nome(19), JSON.stringify(r1.slice(0, 3)) + "… " + r1.length)
    const e1 = await estado()
    ok("A resumo com consultadas, achadas e faltam", /^Rodada 1: 20 consultadas — /.test(e1.resumo) && /1 sem resposta/.test(e1.resumo) && /Faltam \d+ músicas para consultar/.test(e1.resumo), e1.resumo)
    ok("A aviso: Genius indisponivel, so Ultimate Guitar", /Genius indisponível: só Ultimate Guitar/.test(e1.aviso), e1.aviso)
    ok("A a 07 diz 'não respondeu'", /não respondeu/.test(await seloDe(nome(7))), await seloDe(nome(7)))
    ok("A a 01 diz 'a internet não achou' (rodada 1)", (await seloDe(nome(1))) === "a internet não achou | rodada 1", await seloDe(nome(1)))
    ok("A a 05 (achou sem bater) fica pela letra", /pela letra/.test(await seloDe(nome(5))), await seloDe(nome(5)))
    ok("A 'Ainda não consultadas' lista a 20", await j.ev(`return (document.querySelector('[data-acao="ainda-nao-consultadas"]')?.textContent||"").includes(${JSON.stringify(nome(20))})`))
    const mem1 = await j.ev(`return JSON.parse(localStorage.getItem("aliancaShow.partes.consultadas")||"{}")`)
    ok("A memoria: 01 'nao-achou', 07 'falhou' (1 tentativa)", mem1.t31_m01?.resultado === "nao-achou" && mem1.t31_m07?.resultado === "falhou" && mem1.t31_m07?.tentativas === 1, JSON.stringify({ m01: mem1.t31_m01, m07: mem1.t31_m07 }))

    // ---------- B
    marca = await totalBuscas()
    await clicar("Consultar as próximas 20", `document.querySelector('[data-acao="consultar-proximas"]')`)
    ok("B rodada 2 terminou", await fimDaRodada())
    const r2 = await buscasDesde(marca)
    ok("B rodada 2: 20..39 (a 07 fica para o fim da fila)", r2.length === 20 && r2[0] === nome(20) && r2[19] === nome(39) && !r2.includes(nome(7)), JSON.stringify([r2[0], r2[19], r2.includes(nome(7))]))

    // ---------- C
    marca = await totalBuscas()
    await clicar("Consultar as próximas 20 (rodada 3)", `document.querySelector('[data-acao="consultar-proximas"]')`)
    ok("C rodada 3 terminou", await fimDaRodada())
    const r3 = await buscasDesde(marca)
    ok("C rodada 3: as ultimas (40..44) e depois a 07", r3.length === 6 && r3.slice(0, 5).every((t, k) => t === nome(40 + k)) && r3[5] === nome(7), JSON.stringify(r3))
    ok("C a 07 agora diz 'a internet não achou' (rodada 3)", (await seloDe(nome(7))) === "a internet não achou | rodada 3", await seloDe(nome(7)))
    const e3 = await estado()
    ok("C o 'Para revisar' da rodada 1 continua la", e3.revisar.includes(nome(1)) && (await seloDe(nome(1))) === "a internet não achou | rodada 1", JSON.stringify(e3.revisar.length))

    // ---------- D
    for (let k = 0; k < 8 && (await j.ev(`return !!document.querySelector('[data-acao="consultar-proximas"]')`)); k++) {
        await clicar("Consultar as próximas 20 (resto do acervo)", `document.querySelector('[data-acao="consultar-proximas"]')`)
        await fimDaRodada()
    }
    const eD = await estado()
    ok("D acabou: o botao 'próximas' some e nada falta", !(await j.ev(`return !!document.querySelector('[data-acao="consultar-proximas"]')`)) && eD.faltam === 0, eD.resumo)
    const todas = await buscasDesde(0)
    const repetidas = todas.filter((t, k) => todas.indexOf(t) !== k)
    ok("D nenhuma musica consultada 2 vezes, fora a 07 (que falhou)", repetidas.length === 1 && repetidas[0] === nome(7), JSON.stringify(repetidas))

    // ---------- E
    await clicar("Fechar", `[...document.querySelectorAll('[data-acao="janela-organizar-partes"] button.primario')].find(b=>b.innerText==="Fechar")`)
    ok("E janela fechada", !(await j.ev(`return !!document.querySelector('[data-acao="janela-organizar-partes"]')`)))
    await j.ev(`const L=await import(U("utils/aliancaPartesLote")); L.abrirOrganizarPartes(); await esp(1500); return 1`)
    const eE = await estado()
    ok("E ao reabrir, o 'Para revisar' volta (as 45)", eE.fase === "pronto" && Array.from({ length: N }, (_, i) => nome(i)).every((n) => eE.revisar.includes(n)), String(eE.revisar.length))
    ok("E marcado 'de antes', com o selo guardado", (await seloDe(nome(1))) === "a internet não achou | de antes", await seloDe(nome(1)))
    ok("E 'Esquecer as consultas' aparece", await j.ev(`return !!document.querySelector('[data-acao="esquecer-consultas"]')`))
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await j.ev(`const L=await import(U("utils/aliancaPartesLote")); L.pararLote(); if (window.__t31original) L.internetDoLote.perguntar=window.__t31original; L.fecharOrganizarPartes()
localStorage.removeItem("aliancaShow.partes.consultadas"); localStorage.removeItem("aliancaShow.partes.revisar")
S.shows.update(a=>{Object.keys(a).filter(k=>k.startsWith("t31_m")).forEach(k=>delete a[k]); return a}); S.showsCache.update(a=>{Object.keys(a).filter(k=>k.startsWith("t31_m")).forEach(k=>delete a[k]); return a}); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT31: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT31: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
