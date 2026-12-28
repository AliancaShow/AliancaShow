// André (27/dez, no culto): o versiculo posto no roteiro aparecia na grade com o visual da NDI-Alpha (texto embaixo), nao o da tela principal.
// Causa: a grade usava a 1a saida ativa em ordem ALFABETICA (NDI-Alpha antes de Painel LED). Aqui: as tres saidas com os nomes de verdade.
import { abrir, esperar } from "./lib.mjs"
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
if (!/prova-perfil/i.test(await j.ev(`return get(S.dataPath) || ""`))) throw new Error("recusado: fora do perfil de prova")
const texto = (top, h) => ({ style: `top:${top}px;left:100px;width:1700px;height:${h}px;`, align: "", lines: [{ align: "", text: [{ value: "{scripture_text}", style: "font-size:60px;" }] }] })
await j.ev(`window.__t53={o:JSON.parse(JSON.stringify(get(S.outputs))),s:JSON.parse(JSON.stringify(get(S.styles))),t:JSON.parse(JSON.stringify(get(S.templates))),sp:JSON.parse(JSON.stringify(get(S.special)))}
S.templates.update(a=>({...a,t53cheia:{name:"Cheia",color:null,category:null,items:[${JSON.stringify(texto(60, 800))}]},t53gc:{name:"GC",color:null,category:null,items:[${JSON.stringify(texto(730, 260))}]}}))
S.styles.update(a=>({...a,t53led:{name:"LED",templateScripture:"t53cheia"},t53full:{name:"Full",templateScripture:"t53cheia"},t53alpha:{name:"Alpha",template:"t53gc",templateScripture:"t53gc"}}))
S.outputs.update(a=>{const b=JSON.parse(JSON.stringify(a.default)); a.default={...a.default,name:"Painel LED",style:"t53led",enabled:true,active:true}; a.t53a={...b,name:"NDI-Alpha",ndi:true,transparent:true,invisible:true,style:"t53alpha",enabled:true,active:true,out:{}}; a.t53f={...b,name:"NDI-FullScreen",ndi:true,invisible:true,style:"t53full",enabled:true,active:true,out:{}}; return a})
// o app recalcula os estilos a partir do Visual (aliancaVisualLogica): o cenario entra por ele, como na configuracao da igreja
S.special.update(a=>({...a,aliancaSaidaPrincipal:"default",aliancaVisualAtivo:"t53v",aliancaVisuais:[{id:"t53v",nome:"T53",saidas:{default:{musica:"slide",biblia:"t53cheia",aparencia:{}},t53f:{musica:"slide",biblia:"t53cheia",aparencia:{}},t53a:{musica:"t53gc",biblia:"t53gc",aparencia:{}}},retorno:{}}]})); await esp(1500); return 1`)
const cenario = await j.ev(`const O=await import(U("components/helpers/output")); return {todas:O.allOutputsHasStyleTemplate(true),musica:O.allOutputsHasStyleTemplate(false),primeira:O.getFirstActiveOutput()?.name,modelos:Object.fromEntries(Object.values(get(S.outputs)).map(o=>[o.name,get(S.styles)[o.style]?.templateScripture]))}`)
ok("0 o cenário é o da igreja: as 3 saídas têm modelo de Bíblia e a 1ª em ordem alfabética é a NDI-Alpha", cenario.todas && !cenario.musica && cenario.primeira === "NDI-Alpha", JSON.stringify(cenario))
const medir = async (tipo) => {
    await j.ev(`MODO("culto"); const show={name:"T53 ${tipo}",private:false,category:null,settings:{activeLayout:"l",template:null},timestamps:{created:Date.now(),modified:null,used:null},quickAccess:{},meta:{},reference:${tipo === "biblia" ? `{type:"scripture",data:{}}` : "undefined"},slides:{a:{group:"João 3:16",color:null,settings:{},notes:"",items:[{style:"top:60px;left:100px;width:1700px;height:800px;",align:"",lines:[{align:"",text:[{value:"Porque Deus amou",style:"font-size:60px;"}]}]}]}},layouts:{l:{name:"",notes:"",slides:[{id:"a"}]}},media:{}}
S.showsCache.update(a=>({...a,t53:show})); S.shows.update(a=>({...a,t53:{name:show.name,category:null,timestamps:show.timestamps,quickAccess:{}}})); S.activeShow.set(null); await esp(200); S.activeShow.set({id:"t53",type:"show"}); await esp(1800); return 1`)
    return j.ev(`const e=[...document.querySelectorAll('.slide')].find(e=>e.innerText.includes("Porque Deus amou")||e.querySelector('.item')); const i=e?.querySelector('.item'); if(!i) return null; return {top:i.style.top||i.getAttribute("style")?.match(/top: ?[^;]+/)?.[0], frac:Math.round((i.getBoundingClientRect().top-e.getBoundingClientRect().top)/e.getBoundingClientRect().height*100)}`)
}
try {
    const b = await medir("biblia")
    ok("A Bíblia na grade usa o visual da tela principal (texto no alto), não o da NDI-Alpha (embaixo)", !!b && b.frac < 30, JSON.stringify(b))
    await j.ev(`S.special.update(a=>({...a,aliancaSaidaPrincipal:"t53a"})); await esp(700); return 1`)
    const n = await medir("biblia")
    ok("B com a NDI-Alpha escolhida como principal, aí sim segue a NDI-Alpha", !!n && n.frac > 50, JSON.stringify(n))
    await j.ev(`S.special.update(a=>({...a,aliancaSaidaPrincipal:"default"})); await esp(500); return 1`)
    const m = await medir("musica")
    ok("C música: nada muda", !!m && m.frac < 30, JSON.stringify(m))
} finally {
    await j.ev(`S.activeShow.set(null); S.showsCache.update(a=>{delete a.t53; return a}); S.shows.update(a=>{delete a.t53; return a}); S.outputs.set(__t53.o); S.styles.set(__t53.s); S.templates.set(__t53.t); S.special.set(__t53.sp); return 1`)
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
