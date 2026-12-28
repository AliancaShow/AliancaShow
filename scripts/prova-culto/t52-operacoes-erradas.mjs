// "Tenta quebrar o programa", parte 2 (André, 27/dez): erros tipicos de quem nao sabe usar, um por vez. NAO valida funcao: diz o que o programa faz.
// "ruim" = perdeu dado, mudou o telao sem querer, calou, travou ou deu erro. SO no perfil de prova.
//   FS_CDP_PORTA FS_INSPECT_PORTA FS_PERFIL_DIR FS_PRINTS  node t52-operacoes-erradas.mjs [filtro]
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, tecla } from "./lib.mjs"

const P = perfilDaProva()
const J = JSON.stringify
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
if (!/prova-perfil/i.test(await j.ev(`return get(S.dataPath) || ""`))) throw new Error("recusado: fora do perfil de prova")
await j.ev(`window.__e52=[]; const p=(t,x)=>{const m=t+" "+String(x&&x.stack||x&&x.message||x).slice(0,400); if(!/ResizeObserver/.test(m)) window.__e52.push(m)}
addEventListener("error",e=>p("erro",e.error||e.message)); addEventListener("unhandledrejection",e=>p("promessa",e.reason)); const c=console.error; console.error=(...a)=>{p("console",a.map(x=>x&&x.stack||x).join(" ")); c(...a)}; return 1`)

const resultados = []
const problemas = () => j.ev(`const F=await import(U("utils/aliancaFalha")); const f=get(F.falhas).map(x=>"faixa: "+JSON.stringify(x).slice(0,260)); F.falhas.set([]); return [...window.__e52.splice(0),...f]`)
const avisos = () => j.ev(`const A=await import(U("utils/aliancaAvisos")); const l=get(A.historicoDeAvisos).map(a=>a.texto); A.historicoDeAvisos.set([]); return l`)
const popup = () => j.ev(`return get(S.activePopup) ? (document.querySelector('.popup')?.innerText||"").replace(/\\s+/g," ").trim().slice(0,200) || get(S.activePopup) : ""`)
const aba = (a, sub) => j.ev(`S.activeDrawerTab.set(${J(a)}); S.drawerTabsData.update(d=>{d[${J(a)}]={...(d[${J(a)}]||{}),enabled:true,activeSubTab:${J(sub)}}; return d}); await esp(900); return 1`)
const clicar = async (expr) => {
    const p = await localizar(j, expr)
    if (!p.ok) throw new Error("não achei: " + expr + " " + p.motivo)
    await clicarEm(j, p.x, p.y)
}
const arvore = (id) => `[...document.querySelectorAll('.selectElem')].find(e=>e.getAttribute("data-item")===${J(J(id))})?.querySelector("button")`
const escrever = (t) => j.enviar("Input.insertText", { text: t })
const foco = () => j.ev(`document.activeElement?.blur?.(); return 1`)
const slideNoAr = () => j.ev(`return JSON.stringify(Object.values(get(S.outputs)).map(o=>[o.out?.slide?.id||null,o.out?.slide?.index??null,o.out?.background?.path||null]))`)
const caso = async (nome, f) => {
    if (process.argv[2] && !nome.toLowerCase().includes(process.argv[2].toLowerCase())) return
    await j.ev(`S.activePopup.set(null); S.activeRename?.set(null); S.selected.set({id:null,data:[]}); document.activeElement?.blur?.(); MODO("culto"); await esp(300); return 1`)
    await problemas()
    await avisos()
    let r
    try {
        r = await f()
    } catch (x) {
        r = { inconclusivo: String(x?.message || x).slice(0, 220) }
    }
    const t = Date.now()
    const e = await problemas()
    if (Date.now() - t > 2000) e.push(`travou ${Date.now() - t} ms`)
    const a = await avisos()
    const nota = r.inconclusivo ? "???  " : r.ruim || e.length ? "RUIM " : "bom  "
    resultados.push({ nome, nota: nota.trim(), ...r, erros: e, avisos: a })
    console.log(`${nota} ${nome} :: ${r.inconclusivo || r.disse || ""}${a.length ? " | avisos: " + a.join(" / ").slice(0, 260) : " | sem aviso"}${e.length ? " | ERROS: " + e.join(" || ").slice(0, 600) : ""}`)
}
const PRINCIPAL = await j.ev(`return Object.keys(get(S.shows)).filter(id=>!get(S.shows)[id].private)`)
const [M1, M2] = PRINCIPAL
const tocar = (id) => j.ev(`const L=await import(U("components/helpers/setShow")); await L.loadShows([${J(id)}]); const sh=get(S.showsCache)[${J(id)}]; const O=await import(U("components/helpers/output")); O.setOutput("slide",{id:${J(id)},layout:sh.settings.activeLayout,index:0,line:0}); await esp(600); return 1`)

// ------------------------------------------------------------------ apagar sem querer
for (const [nome, a, store, id, dado] of [
    ["categoria de músicas", "shows", "categories", "q1", { name: "Q Cat", icon: "song" }],
    ["playlist", "audio", "audioPlaylists", "q3", { name: "Q Lista", songs: [] }]
])
    await caso(`clicar na ${nome} e apertar Delete sem querer`, async () => {
        await j.ev(`S.${store}.update(x=>({...x,${id}:${J(dado)}})); return 1`)
        await aba(a, "all")
        await clicar(arvore(id))
        await esperar(300)
        await tecla(j, "Delete")
        await esperar(500)
        const vive = await j.ev(`return !!get(S.${store}).${id}`)
        const p = await popup()
        await j.ev(`S.activePopup.set(null); S.${store}.update(x=>{delete x.${id}; return x}); return 1`)
        return { ruim: !vive, disse: vive ? "não apagou" + (p ? "; perguntou: " + p : "") : "APAGOU na hora, sem perguntar" }
    })
await caso("clicar num efeito e apertar Delete sem querer", async () => {
    await j.ev(`S.overlays.update(x=>({...x,q2:{name:"Q Efeito",color:null,category:null,items:[]}})); return 1`)
    await aba("overlays", "all")
    await clicar(`[...document.querySelectorAll('[class*="#overlay_card"]')].find(e=>e.innerText.includes("Q Efeito"))`)
    await esperar(300)
    await tecla(j, "Delete")
    await esperar(500)
    const vive = await j.ev(`return !!get(S.overlays).q2`)
    const p = await popup()
    await j.ev(`S.activePopup.set(null); S.overlays.update(x=>{delete x.q2; return x}); return 1`)
    return { ruim: !vive, disse: vive ? "não apagou" + (p ? "; perguntou: " + p : "") : "APAGOU na hora, sem perguntar" }
})
await caso("selecionar uma música e apertar Delete", async () => {
    await aba("shows", "all")
    await clicar(`document.querySelector('[data-show=${J(M2)}] .nome, [data-show=${J(M2)}] .c-nome')`)
    await esperar(400)
    await tecla(j, "Delete")
    await esperar(600)
    const vive = await j.ev(`return !!get(S.shows)[${J(M2)}]`)
    return { ruim: !vive, disse: (vive ? "a música continua; " : "APAGOU; ") + ((await popup()) || "sem pergunta") }
})
// ------------------------------------------------------------------ nomes absurdos
for (const [n, t] of [
    ["vazio", "   "],
    ["com código HTML", `<img src=x onerror="window.__furou=1">`],
    ["de 5000 letras", "a".repeat(5000)],
    ["com emoji", "😀👨‍👩‍👧 ção"]
])
    await caso(`renomear categoria com nome ${n}`, async () => {
        await j.ev(`S.mediaTags.update(x=>({...x,q4:{name:"Q Midia",color:"",aliancaPasta:{fim:"parar",camada:"frente"}}})); return 1`)
        await aba("media", "pasta:q4")
        await j.ev(`S.activeRename.set("alianca_pasta_q4"); await esp(300); const i=document.querySelector('[data-aba="pasta:q4"] input'); i?.focus(); i?.select(); return 1`)
        await escrever(t)
        await tecla(j, "Enter")
        await esperar(500)
        const r = await j.ev(`const e=document.querySelector('[data-aba="pasta:q4"]'); return {nome:get(S.mediaTags).q4?.name, furou:!!window.__furou, larg:e?e.getBoundingClientRect().width:0, alt:e?e.getBoundingClientRect().height:0}`)
        await j.ev(`const c=await import(U("components/context/aliancaMenuCategoria")); c.acaoDaCategoria({id:"alianca_cat_apagar",menu:{},contextElem:document.querySelector('[data-aba="pasta:q4"]'),sel:null}); await esp(500); return 1`)
        const furou = await j.ev(`return !!window.__furou`)
        const jan = await j.ev(`const r=document.querySelector('.popup > *, .popup')?.getBoundingClientRect(); return r?[r.width|0,r.height|0]:null`)
        await j.ev(`S.activePopup.set(null); S.mediaTags.update(x=>{delete x.q4; return x}); delete window.__furou; return 1`)
        return { ruim: r.furou || furou || r.alt > 60 || !r.nome?.trim(), disse: `ficou ${J((r.nome || "").slice(0, 30))} (${r.nome?.length} letras), linha ${r.larg | 0}x${r.alt | 0}, pergunta ${jan}` }
    })
// ------------------------------------------------------------------ mexer no que esta no ar
await caso("apagar a música que está no ar", async () => {
    await tocar(M1)
    const antes = await slideNoAr()
    await j.ev(`window.__copia=JSON.parse(JSON.stringify([get(S.shows)[${J(M1)}],get(S.showsCache)[${J(M1)}]])); const C=await import(U("components/helpers/clipboard")); C.deleteAction({id:"show_drawer",data:[{id:${J(M1)}}]}); await esp(500); return 1`)
    const p = await popup()
    const b = await localizar(j, `[...document.querySelectorAll('.popup button')].find(b=>/^(Sim|Yes|Apagar|Excluir)/i.test(b.innerText.trim()))`)
    if (b.ok) await clicarEm(j, b.x, b.y)
    await esperar(900)
    const meio = await slideNoAr()
    await foco()
    await tecla(j, "ArrowRight")
    await tecla(j, "ArrowRight")
    await esperar(500)
    const existe = await j.ev(`return !!get(S.shows)[${J(M1)}]`)
    await foco()
    await tecla(j, "z", { ctrl: true })
    await esperar(900)
    const volta = await j.ev(`return !!get(S.shows)[${J(M1)}]`)
    if (!volta) await j.ev(`S.shows.update(s=>{s[${J(M1)}]=window.__copia[0]; return s}); S.showsCache.update(s=>{s[${J(M1)}]=window.__copia[1]; return s}); return 1`)
    return { ruim: !existe && !volta, disse: `pergunta: ${p || "nenhuma"}; no ar ${antes === meio ? "não mudou" : "mudou " + meio}; apagou=${!existe}; Ctrl+Z trouxe=${volta}` }
})
await caso("mandar ao ar um arquivo que não existe mais", async () => {
    await j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("background",{path:${J(join(P, "midia", "sumiu.mp4"))},name:"sumiu",type:"video"}); await esp(2500); return 1`)
    return { disse: await slideNoAr() }
})
await caso("mandar ao ar vídeo e foto corrompidos", async () => {
    const d = join(P, "midia-ruim")
    mkdirSync(d, { recursive: true })
    writeFileSync(join(d, "falso.mp4"), "isto nao e um video")
    writeFileSync(join(d, "vazio.png"), "")
    for (const [f, t] of [
        ["falso.mp4", "video"],
        ["vazio.png", "image"]
    ])
        await j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("background",{path:${J(join(d, f))},name:${J(f)},type:${J(t)}}); await esp(1800); return 1`)
    await j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("background",null); return 1`)
    rmSync(d, { recursive: true, force: true })
    return { disse: "não quebrou a tela" }
})
await caso("importar arquivos que não são mídia para a biblioteca", async () => {
    const d = join(P, "entrada-ruim")
    mkdirSync(join(d, "vazia"), { recursive: true })
    for (const f of ["leia.txt", "programa.exe", "sem-extensao"]) writeFileSync(join(d, f), "x")
    const n0 = await j.ev(`return Object.keys(get(S.media)).length`)
    await j.ev(`const B=await import(U("utils/aliancaBibliotecaMidia")); await B.importarSoltos(${J([join(d, "leia.txt"), join(d, "programa.exe"), join(d, "sem-extensao"), join(d, "vazia"), join(d, "nunca-existiu.png")])}, null, 0); await esp(1500); return 1`)
    const n1 = await j.ev(`return Object.keys(get(S.media)).length`)
    rmSync(d, { recursive: true, force: true })
    return { ruim: n1 !== n0, disse: `entraram ${n1 - n0} na biblioteca` }
})
// ------------------------------------------------------------------ pressa
await caso("clicar 2x muito rápido no Sim de apagar categoria", async () => {
    await j.ev(`S.categories.update(x=>({...x,q5:{name:"Q5",icon:"song"},q6:{name:"Q6",icon:"song"}})); return 1`)
    await aba("shows", "all")
    await j.ev(`const M=await import(U("components/context/aliancaMenuApagar")); M.acaoDeApagar({id:"alianca_apagar_item",sel:{id:"category_shows",data:["q5"]}}); await esp(600); return 1`)
    const b = await localizar(j, `[...document.querySelectorAll('.popup button')].find(b=>/^(Sim|Yes)$/i.test(b.innerText.trim()))`)
    if (!b.ok) throw new Error("sem o Sim")
    for (let i = 0; i < 3; i++) await clicarEm(j, b.x, b.y)
    await esperar(600)
    const r = await j.ev(`const c=get(S.categories); const r=[!!c.q5,!!c.q6]; S.categories.update(x=>{delete x.q5; delete x.q6; return x}); return r`)
    return { ruim: r[0] || !r[1], disse: `apagou só a pedida: ${!r[0] && r[1]}` }
})
await caso("abrir outra pergunta em cima da pergunta aberta", async () => {
    await j.ev(`S.categories.update(x=>({...x,q7:{name:"Q7",icon:"song"},q8:{name:"Q8",icon:"song"}})); const M=await import(U("components/context/aliancaMenuApagar")); M.acaoDeApagar({id:"alianca_apagar_item",sel:{id:"category_shows",data:["q7"]}}); await esp(300); M.acaoDeApagar({id:"alianca_apagar_item",sel:{id:"category_shows",data:["q8"]}}); await esp(500); return 1`)
    const p = await popup()
    await clicar(`[...document.querySelectorAll('.popup button')].find(b=>/^(Sim|Yes)$/i.test(b.innerText.trim()))`)
    await esperar(700)
    const r = await j.ev(`const c=get(S.categories); const r=[!!c.q7,!!c.q8]; S.categories.update(x=>{delete x.q7; delete x.q8; return x}); return r`)
    return { ruim: !r[0], disse: `a tela perguntava "${p.slice(0, 40)}"; Sim apagou Q7=${!r[0]} Q8=${!r[1]}` }
})
await caso("Ctrl+Z 80 vezes e Ctrl+Y 80 vezes", async () => {
    const antes = await j.ev(`return [Object.keys(get(S.shows)).length,Object.keys(get(S.projects)).length,Object.keys(get(S.media)).length]`)
    await foco()
    for (let i = 0; i < 80; i++) await tecla(j, "z", { ctrl: true })
    for (let i = 0; i < 80; i++) await tecla(j, "y", { ctrl: true })
    await esperar(1500)
    const depois = await j.ev(`return [Object.keys(get(S.shows)).length,Object.keys(get(S.projects)).length,Object.keys(get(S.media)).length]`)
    return { ruim: J(antes) !== J(depois), disse: `${J(antes)} -> ${J(depois)}` }
})
await caso("trocar Mostrar e Editar 40 vezes seguidas com música no ar", async () => {
    await tocar(M1)
    const a = await slideNoAr()
    for (let i = 0; i < 40; i++) await j.ev(`MODO(${i % 2} ? "culto" : "preparar"); return 1`)
    await esperar(1000)
    const b = await slideNoAr()
    return { ruim: a !== b, disse: a === b ? "o telão não mudou" : `MUDOU ${a} -> ${b}` }
})
await caso("esmurrar o espaço e as setas com o cursor num campo de texto", async () => {
    await tocar(M1)
    await j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("background",null); return 1`)
    const a = await slideNoAr()
    await aba("shows", "all")
    await clicar(`[...document.querySelectorAll('input')].find(i=>/Buscar/.test(i.placeholder||""))`)
    for (let i = 0; i < 10; i++) for (const k of [" ", "ArrowRight", "ArrowLeft", ".", "Backspace", "Delete"]) await tecla(j, k)
    await esperar(400)
    const b = await slideNoAr()
    return { ruim: a !== b, disse: a === b ? "o telão não mudou" : `MUDOU ${a} -> ${b}` }
})
// ------------------------------------------------------------------ busca e campos
for (const t of ["((((", "\\", "[", "*", "a".repeat(20000), "João 999:999", "%", "<b>"])
    await caso(`buscar ${J(t.slice(0, 14))}${t.length > 14 ? "… (20 mil letras)" : ""}`, async () => {
        await aba("shows", "all")
        await clicar(`[...document.querySelectorAll('input')].find(i=>/Buscar/.test(i.placeholder||""))`)
        const t0 = Date.now()
        await escrever(t)
        await esperar(500)
        await j.ev(`return 1`)
        const ms = Date.now() - t0 - 500
        await j.ev(`const i=[...document.querySelectorAll('input')].find(i=>/Buscar/.test(i.placeholder||"")); if(i){i.value=""; i.dispatchEvent(new Event("input",{bubbles:true})); i.blur()} S.drawer?.update?.(d=>d); return 1`)
        await esperar(200)
        return { ruim: ms > 1500, disse: `respondeu em ${ms} ms` }
    })
// ------------------------------------------------------------------ culto
await caso("apagar o culto que está aberto, com música no ar", async () => {
    const pid = await j.ev(`const id="q9"; S.projects.update(p=>({...p,q9:{name:"Q Culto",created:Date.now(),parent:"/",shows:[{id:${J(M1)},type:"show"}]}})); S.activeProject.set("q9"); await esp(700); return id`)
    await tocar(M1)
    const a = await slideNoAr()
    await j.ev(`const C=await import(U("components/helpers/clipboard")); C.deleteAction({id:"project",data:[{id:${J(pid)}}]}); await esp(900); return 1`)
    const p = await popup()
    const vive = await j.ev(`return [!!get(S.projects).q9,get(S.activeProject)]`)
    const b = await slideNoAr()
    await j.ev(`S.activePopup.set(null); S.projects.update(x=>{delete x.q9; return x}); if(get(S.activeProject)==="q9") S.activeProject.set(null); return 1`)
    return { ruim: a !== b || (!vive[0] && !p), disse: `perguntou=${p || "não"}; sumiu=${!vive[0]}; culto aberto agora=${vive[1]}; telão ${a === b ? "igual" : "MUDOU"}` }
})
await caso("roteiro com item que não existe mais: clicar nele", async () => {
    await j.ev(`S.projects.update(p=>({...p,q10:{name:"Q Culto 2",created:Date.now(),parent:"/",shows:[{id:"naoexiste",type:"show"},{id:"C:/nada/x.mp4",type:"video",name:"x"},{id:${J(M1)},type:"show"}]}})); S.activeProject.set("q10"); await esp(1200); return 1`)
    const n = await j.ev(`return [...document.querySelectorAll('[data-regiao=roteiro] [data-indice]')].map(e=>e.innerText.replace(/\\s+/g," ").trim().slice(0,40))`)
    for (const i of [0, 1]) {
        const p = await localizar(j, `document.querySelector('[data-regiao=roteiro] [data-indice="${i}"]')`)
        if (p.ok) await clicarEm(j, p.x, p.y)
        await esperar(700)
    }
    await foco()
    await tecla(j, "ArrowDown")
    await tecla(j, "ArrowRight")
    await esperar(500)
    await j.ev(`S.activeProject.set(null); S.activeShow.set(null); S.projects.update(x=>{delete x.q10; return x}); return 1`)
    return { disse: "linhas: " + J(n) }
})
// ------------------------------------------------------------------ fechar
writeFileSync(`${process.env.FS_PRINTS || "."}/erradas.json`, J(resultados, null, 1))
const c = (n) => resultados.filter((r) => r.nota === n).length
console.log(`\n${resultados.length} situações: ${c("bom")} bom, ${c("RUIM")} RUIM, ${c("???")} inconclusivas`)
process.exit(0)
