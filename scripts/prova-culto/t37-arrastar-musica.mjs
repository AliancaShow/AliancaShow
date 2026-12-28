// Leva J (4): "não consigo arrastar música; fotos e vídeos beleza" (culto de 13/dez). Arquivo do Explorer no roteiro, na Mídia e no Áudio; os alvos
// de soltar não ficam presos (J4.4); música solta numa categoria da árvore de Shows (M4). A linha de música arrastável (b1) é da frente do roteiro.
// Fumaça contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR=C:/prova-perfil). Os arquivos de teste nascem em <perfil>/t37 e são apagados no fim;
// projeto, mídia, playlists, categorias e abas voltam ao que eram.
//   FS_PERFIL_DIR=C:/prova-perfil node scripts/prova-culto/t37-arrastar-musica.mjs
// O arrasto do Explorer: primeiro a SONDA (Input.dispatchDragEvent com `files`). Se o Electron não entregar o caminho, o plano B é
// DOM.setFileInputFiles (File nativo, com caminho e mtime reais) + dragenter/dragover/drop sintéticos. Sem nenhum dos dois: para alto.
//   0  sonda e modo
//   A  .wav no cabeçalho TRANCADO entra em cabeçalho+1; depois nenhum .cobre/.trigger e o cabeçalho volta a receber clique
//   B  .jpg com mtime de agora (caminho base64, M1) no cabeçalho trancado entra em cabeçalho+1
//   C  arquivo passa por cima do roteiro e sai sem soltar: nada preso (M3); C2: drop recusado no espaço vazio (propagação parada): nada preso;
//      D: dois arrastos seguidos, os .trigger aparecem nos dois
//   E  arrasto atravessando 3 cabeçalhos: o .cobre está lá em cada passo, e o drop cai no último (M2)
//   F  Mídia: .wav na categoria aberta entra e aparece na faixa de músicas; mp3+jpg+pdf dá o aviso certo; pasta só de música vira categoria;
//      música solta em "Tudo" aparece na faixa
//   G  Áudio: .wav em "Tudo" vira Favorito e a lista passa para Favoritos; .jpg recusa com aviso; pasta repetida avisa; playlist aberta: a música
//      entra na playlist e NÃO vira Favorito; nada preso na playlist
//   H  música (selected show_drawer) solta numa categoria da árvore: no Editar troca e avisa; no Mostrar recusa e avisa; o Ctrl+Z desfaz;
//      na mesma categoria não avisa
//   (revisão M4) B prova o base64 (id "data:"); C3 o ramo de 400 ms sem relatedTarget; C4 o .cobre entre dois dragOver; G: Favoritos já aberto
//   atualiza e a linha da playlist na árvore recebe a música
import { mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados) && !dados.toLowerCase().startsWith(PERFIL.toLowerCase())) throw new Error("recusado: o app não está no perfil de prova: " + dados)

// ---------- arquivos de teste (mtime antigo: senão o DropArea toma por "arquivo da web" e grava base64)
const DIR = join(PERFIL, "t37")
const win = (p) => p.split("/").join(String.fromCharCode(92))
rmSync(DIR, { recursive: true, force: true })
mkdirSync(join(DIR, "SoMusica"), { recursive: true })
const wav = () => {
    const n = 8000
    const b = Buffer.alloc(44 + n)
    b.write("RIFF", 0)
    b.writeUInt32LE(36 + n, 4)
    b.write("WAVEfmt ", 8)
    b.writeUInt32LE(16, 16)
    b.writeUInt16LE(1, 20)
    b.writeUInt16LE(1, 22)
    b.writeUInt32LE(8000, 24)
    b.writeUInt32LE(8000, 28)
    b.writeUInt16LE(1, 32)
    b.writeUInt16LE(8, 34)
    b.write("data", 36)
    b.writeUInt32LE(n, 40)
    b.fill(128, 44)
    return b
}
const F = {}
const criar = (nome, conteudo, antigo = true) => {
    const p = join(DIR, nome).split(String.fromCharCode(92)).join("/")
    writeFileSync(p, conteudo)
    if (antigo) utimesSync(p, new Date(2020, 0, 1), new Date(2020, 0, 1))
    return p
}
F.wav = criar("t37 louvor.wav", wav())
F.wav2 = criar("t37 hino.wav", wav())
F.mp3 = criar("t37 musica.mp3", wav())
F.wav3 = criar("t37 terceira.wav", wav())
F.jpg = criar("t37 foto.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]))
F.jpgAgora = criar("t37 agora.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 5, 6, 7, 8]), false)
F.pdf = criar("t37 doc.pdf", Buffer.from("%PDF-1.4"))
F.soMusica = criar("SoMusica/t37 so.mp3", wav())
F.pastaMusica = join(DIR, "SoMusica").split(String.fromCharCode(92)).join("/")

// ---------- estado a repor
await j.ev(
    `window.__t37={projeto:get(S.activeProject), shows:JSON.parse(JSON.stringify(get(S.projects).f3.shows)), locked:get(S.projects).f3.sectionsLocked, media:JSON.parse(JSON.stringify(get(S.media))), mediaTags:JSON.parse(JSON.stringify(get(S.mediaTags))), playlists:JSON.parse(JSON.stringify(get(S.audioPlaylists))), folders:JSON.parse(JSON.stringify(get(S.audioFolders))), cats:JSON.parse(JSON.stringify(get(S.categories))), tabs:JSON.parse(JSON.stringify(get(S.drawerTabsData))), aba:get(S.activeDrawerTab)}; return 1`
)

const avisos = () => j.ev(`const A=await import(U("utils/aliancaAvisos")); await esp(300); return get(A.historicoDeAvisos).slice(0, 8).map(a=>a.texto)`)
const norm = (p) =>
    String(p || "")
        .split(String.fromCharCode(92))
        .join("/")
        .toLowerCase()
const ponto = (expr) => j.ev(`const e=(${expr}); if(!e) return null; e.scrollIntoView({block:"center"}); await esp(200); const r=e.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)}`)
const presos = () => j.ev(`return {cobre:document.querySelectorAll('[data-acao=lista-roteiro] .cobre').length, trigger:document.querySelectorAll('.trigger').length, faixaAcesa:document.querySelectorAll('.faixa.ativa').length}`)
const roteiro = () => j.ev(`return get(S.projects).f3.shows.map(s=>({id:s.id,type:s.type||"show"}))`)

// ---------- os dois modos de arrastar um arquivo do Explorer
let modo = "cdp"
async function arrastar(caminhos, pontos, { soltar = true, aCada = null } = {}) {
    if (modo === "cdp") {
        const data = { items: [], files: caminhos.map(win), dragOperationsMask: 1 }
        await j.enviar("Input.dispatchDragEvent", { type: "dragEnter", x: pontos[0].x, y: pontos[0].y, data })
        for (const p of pontos) {
            await j.enviar("Input.dispatchDragEvent", { type: "dragOver", x: p.x, y: p.y, data })
            await esperar(150)
            if (aCada) await aCada(p)
        }
        const u = pontos[pontos.length - 1]
        await j.enviar("Input.dispatchDragEvent", { type: soltar ? "drop" : "dragCancel", x: u.x, y: u.y, data })
    } else {
        await j.ev(`let i=document.getElementById("__t37in"); if(!i){ i=document.createElement("input"); i.type="file"; i.multiple=true; i.id="__t37in"; i.style.display="none"; document.body.appendChild(i) } return 1`)
        // o enviar do cdp.mjs devolve a mensagem inteira ({ id, result }): os dados estao em .result
        const doc = (await j.enviar("DOM.getDocument", { depth: 0 })).result
        const no = (await j.enviar("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "#__t37in" })).result
        await j.enviar("DOM.setFileInputFiles", { nodeId: no.nodeId, files: caminhos.map(win) })
        await j.ev(`const dt=new DataTransfer(); for (const f of document.getElementById("__t37in").files) dt.items.add(f); window.__t37dt=dt; window.__t37ant=null; return 1`)
        const ev = (tipo, p, extra = "") =>
            j.ev(`const alvo=document.elementFromPoint(${p.x},${p.y}); const ant=window.__t37ant; if(${JSON.stringify(tipo)}==="dragover" && ant && ant!==alvo){ ant.dispatchEvent(new DragEvent("dragleave",{bubbles:true,cancelable:true,dataTransfer:window.__t37dt,relatedTarget:alvo})); alvo.dispatchEvent(new DragEvent("dragenter",{bubbles:true,cancelable:true,dataTransfer:window.__t37dt,relatedTarget:ant})) }
alvo.dispatchEvent(new DragEvent(${JSON.stringify(tipo)},{bubbles:true,cancelable:true,dataTransfer:window.__t37dt,clientX:${p.x},clientY:${p.y}${extra}})); window.__t37ant=alvo; await esp(50); return 1`)
        await ev("dragenter", pontos[0])
        for (const p of pontos) {
            await ev("dragover", p)
            await esperar(150)
            if (aCada) await aCada(p)
        }
        const u = pontos[pontos.length - 1]
        if (soltar) await ev("drop", u)
        else await ev("dragleave", u, ",relatedTarget:null")
    }
    await esperar(700)
}

try {
    // ---------- projeto de blocos (trancado: o .cobre aparece sem Sirvo). O roteiro (lista-roteiro) so existe no Mostrar: no Editar a coluna da
    // esquerda e a lista de Slides/Modelos do editor
    await j.ev(`const sh=window.__t37.shows.filter(x=>(x.type||"show")==="show");
S.projects.update(a=>{a.f3.shows=[{id:"t37a",type:"section",name:"Louvor"},sh[0],sh[1],{id:"t37b",type:"section",name:"Palavra"},sh[2],{id:"t37c",type:"section",name:"Final"},sh[3]].filter(Boolean); a.f3.sectionsLocked=true; return a}); S.activeProject.set("f3"); T.trocarTela("show","segmentado"); await esp(1200); return 1`)
    const cab = (n) => `document.querySelectorAll('[data-acao=lista-roteiro] [data-acao=solte-no-cabecalho]')[${n}]`

    // ---------- 0 sonda
    {
        const p = await ponto(cab(1))
        ok("0 o cabeçalho trancado existe", !!p)
        await arrastar([F.wav], [p])
        let r = await roteiro()
        if (!r.some((s) => norm(s.id) === norm(F.wav))) {
            modo = "input"
            await arrastar([F.wav], [p])
            r = await roteiro()
        }
        const dentro = r.some((s) => norm(s.id) === norm(F.wav))
        console.log("modo do arrasto de arquivo:", dentro ? modo : "NENHUM")
        if (!dentro) throw new Error("nem dispatchDragEvent nem setFileInputFiles entregaram o arquivo: os passos A-G viram teste MANUAL do André (Explorer real)")
        // ---------- A
        const i = r.findIndex((s) => s.id === "t37b")
        ok("A .wav no cabeçalho trancado entra logo abaixo dele, como áudio", norm(r[i + 1]?.id) === norm(F.wav) && r[i + 1]?.type === "audio", JSON.stringify(r))
        const pr = await presos()
        ok("A depois do drop nada fica preso (.cobre, .trigger, faixa acesa)", pr.cobre === 0 && pr.trigger === 0 && pr.faixaAcesa === 0, JSON.stringify(pr))
        const l = await localizar(j, cab(1))
        ok("A o cabeçalho trancado volta a receber o clique (nada por cima)", l.ok, l.motivo)
        if (l.ok) await clicarEm(j, l.x, l.y)
    }

    // ---------- B base64 (mtime agora)
    {
        // revisão M4.1: o mtime é renovado AGORA (o DropArea só toma por "da web" o que mudou há menos de 5 s) e o id tem de ser base64
        const pB = await ponto(cab(2))
        utimesSync(F.jpgAgora, new Date(), new Date())
        await arrastar([F.jpgAgora], [pB])
        const r = await j.ev(`return get(S.projects).f3.shows.map(s=>({id:String(s.id).slice(0,30),type:s.type||"show"}))`)
        const i = r.findIndex((s) => s.id === "t37c")
        ok("B .jpg recém-salvo no computador entra pelo caminho (leva 44: não embutido) e logo abaixo do cabeçalho, não no fim (M1)", r[i + 1]?.type === "image" && norm(F.jpgAgora).startsWith(norm(r[i + 1]?.id)), JSON.stringify(r.slice(i)))
    }

    // ---------- C passar por cima e sair; D dois arrastos seguidos
    {
        const fora = await ponto(`document.querySelector('[data-regiao=topo]') || document.body`)
        await arrastar([F.wav2], [await ponto(cab(0)), fora], { soltar: false })
        await esperar(600)
        const pr = await presos()
        ok("C arquivo passou por cima e saiu sem soltar: nada preso (M3)", pr.cobre === 0 && pr.trigger === 0, JSON.stringify(pr))
        // C2: drop RECUSADO no espaço vazio do roteiro (um ouvinte para a propagação antes do DropArea): nada preso mesmo assim
        await j.ev(`const l=document.querySelector('[data-acao=lista-roteiro]'); window.__t37para=(e)=>{ e.preventDefault(); e.stopPropagation() }; l.addEventListener("drop", window.__t37para, true); return 1`)
        const vazio = await j.ev(`const l=document.querySelector('[data-acao=lista-roteiro]'); l.scrollTop=l.scrollHeight; await esp(200); const r=l.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2), y:Math.round(r.bottom-6)}`)
        const antesC2 = (await roteiro()).length
        await arrastar([F.wav2], [vazio])
        await j.ev(`document.querySelector('[data-acao=lista-roteiro]').removeEventListener("drop", window.__t37para, true); return 1`)
        const prC2 = await presos()
        ok("C2 drop recusado no espaço vazio do roteiro: nada entra e nada fica preso", (await roteiro()).length === antesC2 && prC2.cobre === 0 && prC2.trigger === 0 && prC2.faixaAcesa === 0, JSON.stringify(prC2))
        // C3 (revisão M4.2): cancelar o arrasto parado em cima de um cabeçalho (Esc / sair da janela: sem relatedTarget): o ramo de 400 ms desliga
        await arrastar([F.wav2], [await ponto(cab(0))], { soltar: false })
        await esperar(600)
        const prC3 = await presos()
        ok("C3 arrasto cancelado em cima do cabeçalho (sem relatedTarget): nada preso depois de 400 ms", prC3.cobre === 0 && prC3.trigger === 0 && prC3.faixaAcesa === 0, JSON.stringify(prC3))
        // C4: dois dragOver no mesmo cabeçalho com 200 ms entre eles e drop: o .cobre não some no meio
        const c4 = []
        const pC4 = await ponto(cab(1))
        await arrastar([F.wav2], [pC4, pC4], { aCada: async () => (await esperar(200), c4.push((await presos()).cobre)) })
        const rC4 = await roteiro()
        const iC4 = rC4.findIndex((s) => s.id === "t37b")
        ok("C4 o .cobre fica entre dois dragOver e o drop cai no bloco", c4.length === 2 && c4.every((n) => n > 0) && norm(rC4[iC4 + 1]?.id) === norm(F.wav2), JSON.stringify({ c4, depois: rC4.slice(iC4, iC4 + 2) }))
        const vistos = []
        for (let k = 0; k < 2; k++) await arrastar([F.wav2], [await ponto(`document.querySelectorAll('[data-acao=lista-roteiro] button.item')[0]`)], { soltar: false, aCada: async () => vistos.push((await presos()).trigger) })
        ok("D dois arrastos seguidos: os .trigger aparecem nos dois", vistos.length === 2 && vistos.every((n) => n > 0), JSON.stringify(vistos))
    }

    // ---------- E atravessar 3 cabeçalhos
    {
        const ps = [await ponto(cab(0)), await ponto(cab(1)), await ponto(cab(2))]
        const cobres = []
        await arrastar([F.mp3], ps, { aCada: async () => cobres.push((await presos()).cobre) })
        const r = await roteiro()
        const i = r.findIndex((s) => s.id === "t37c")
        ok("E o .cobre está lá em cada passo do arrasto (M2)", cobres.length === 3 && cobres.every((n) => n > 0), JSON.stringify(cobres))
        ok("E o drop cai no bloco do ÚLTIMO cabeçalho", norm(r[i + 1]?.id) === norm(F.mp3), JSON.stringify(r.slice(i)))
    }

    // ---------- F Mídia
    {
        await j.ev(`const id="t37cat"; S.mediaTags.update(t=>({...t,[id]:{name:"T37 Midia",color:"",aliancaPasta:{fim:"parar",camada:"frente"}}})); S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:"pasta:t37cat"};return a}); await esp(1500); return 1`)
        // revisão B12: o conteúdo da gaveta (nunca o primeiro .scroll da página)
        const grade = `document.querySelector('.painelBib .conteudo .scroll')`
        await arrastar([F.wav], [await ponto(grade)])
        const m = await j.ev(`const m=get(S.media); const k=Object.keys(m).find(c=>c.split(String.fromCharCode(92)).join("/").toLowerCase()===${JSON.stringify(norm(F.wav))}); await esp(500); return {tags:k?m[k].tags:null, faixa:[...document.querySelectorAll('[data-audios-da-pasta] p')].map(p=>p.innerText)}`)
        ok("F .wav solto na categoria entra na biblioteca e na categoria", !!m.tags && m.tags.includes("alianca:bib") && m.tags.includes("t37cat"), JSON.stringify(m))
        ok(
            "F e aparece na faixa de músicas",
            m.faixa.some((t) => /t37 louvor/.test(t)),
            JSON.stringify(m.faixa)
        )
        await arrastar([F.mp3, F.jpg, F.pdf], [await ponto(grade)])
        ok(
            "F mp3+jpg+pdf: aviso com música e mídia",
            (await avisos()).some((t) => t === "1 música e 1 mídia importadas (os arquivos ficam onde estão)"),
            JSON.stringify(await avisos())
        )
        await arrastar([F.pastaMusica], [await ponto(grade)])
        const cat = await j.ev(`const t=get(S.mediaTags); const e=Object.entries(t).find(([,x])=>x.name==="SoMusica"); const m=get(S.media); const k=Object.keys(m).find(c=>c.split(String.fromCharCode(92)).join("/").toLowerCase()===${JSON.stringify(norm(F.soMusica))}); return {cat:e?e[0]:null, tags:k?m[k].tags:null}`)
        ok("F pasta só de música vira categoria com a música dentro (D-10)", !!cat.cat && !!cat.tags && cat.tags.includes(cat.cat), JSON.stringify(cat))
        await j.ev(`S.drawerTabsData.update(a=>{a.media.activeSubTab="all";return a}); await esp(1200); return 1`)
        await arrastar([F.wav2], [await ponto(grade)])
        const faixa = await j.ev(`await esp(500); return [...document.querySelectorAll('[data-audios-da-pasta] p')].map(p=>p.innerText)`)
        ok(
            "F música solta em Tudo aparece na faixa de músicas",
            faixa.some((t) => /t37 hino/.test(t)),
            JSON.stringify(faixa)
        )
    }

    // ---------- G Áudio
    {
        await j.ev(`S.activeDrawerTab.set("audio"); S.drawerTabsData.update(a=>{a.audio={...(a.audio||{}),enabled:true,activeSubTab:"all"};return a}); await esp(1200); return 1`)
        const lista = `document.querySelector('.painelBib .conteudo .scroll')`
        await arrastar([F.wav], [await ponto(lista)])
        const g = await j.ev(`const m=get(S.media); const k=Object.keys(m).find(c=>c.split(String.fromCharCode(92)).join("/").toLowerCase()===${JSON.stringify(norm(F.wav))}); return {fav:!!(k&&m[k].favourite&&m[k].audio), aba:get(S.drawerTabsData).audio.activeSubTab}`)
        ok("G .wav no Áudio vira Favorito e a lista passa para Favoritos", g.fav && g.aba === "favourites", JSON.stringify(g))
        // revisão M1: com Favoritos JÁ aberto, a música solta aparece na lista na hora
        await arrastar([F.wav3], [await ponto(lista)])
        const nafav = await j.ev(`await esp(600); return document.querySelector('.painelBib .conteudo .scroll')?.innerText || ""`)
        ok("G com Favoritos aberto a música solta aparece na lista", /t37 terceira/.test(nafav), nafav.slice(0, 200))
        await arrastar([F.jpg], [await ponto(lista)])
        ok(
            "G .jpg no Áudio recusa com aviso",
            (await avisos()).some((t) => /Aqui só entra música ou pasta/.test(t))
        )
        const ja = await j.ev(`return Object.values(get(S.audioFolders))[0]?.path || ""`)
        if (ja) {
            await arrastar([ja], [await ponto(lista)])
            ok(
                "G pasta que já está no Áudio avisa",
                (await avisos()).some((t) => /Esta pasta já está no Áudio/.test(t))
            )
        }
        await j.ev(`S.audioPlaylists.update(a=>({...a,t37pl:{name:"T37",songs:[]}})); await esp(800); return 1`)
        // revisão B1: música solta na LINHA da playlist na árvore entra nela (e não vira Favorito)
        const linhaPl = `[...document.querySelectorAll('.selectElem')].find(e=>e.getAttribute("data-item")==='"t37pl"')`
        const pPl = await ponto(linhaPl)
        if (pPl) {
            await arrastar([F.mp3], [pPl])
            const songsArv = await j.ev(`return get(S.audioPlaylists).t37pl.songs`)
            ok(
                "G música solta na linha da playlist (árvore) entra nela",
                songsArv.some((c) => norm(c) === norm(F.mp3)),
                JSON.stringify(songsArv)
            )
        } else ok("G a linha da playlist T37 aparece na árvore do Áudio", false)
        await j.ev(`S.drawerTabsData.update(a=>{a.audio.activeSubTab="t37pl";return a}); await esp(1200); return 1`)
        await arrastar([F.wav2], [await ponto(`document.querySelector('.painelBib .conteudo .scroll .droparea')`)])
        const pl = await j.ev(`const m=get(S.media); const k=Object.keys(m).find(c=>c.split(String.fromCharCode(92)).join("/").toLowerCase()===${JSON.stringify(norm(F.wav2))}); return {songs:get(S.audioPlaylists).t37pl.songs, fav:!!(k&&m[k].favourite&&m[k].audio), trigger:document.querySelectorAll('.trigger').length}`)
        ok(
            "G playlist aberta: a música entra na playlist",
            pl.songs.some((s) => norm(s) === norm(F.wav2)),
            JSON.stringify(pl)
        )
        ok("G playlist aberta: NÃO vira Favorito (M5.1)", !pl.fav)
        ok("G playlist: nada preso depois do drop", pl.trigger === 0, JSON.stringify(pl))
    }

    // ---------- H música numa categoria da árvore de Shows
    {
        const showId = await j.ev(`return Object.keys(get(S.shows)).find(id=>!get(S.shows)[id].private) || ""`)
        await j.ev(`S.categories.update(c=>({...c,t37sc:{name:"T37 Cat",icon:"song"}})); window.__t37.catAntes=get(S.shows)[${JSON.stringify(showId)}].category; S.activeDrawerTab.set("shows"); await esp(1200); return 1`)
        const soltarNaCat = () =>
            j.ev(`const alvo=[...document.querySelectorAll('.selectElem')].find(e=>e.getAttribute("data-item")==='"t37sc"'); if(!alvo) return "sem alvo"; S.selected.set({id:"show_drawer",data:[{id:${JSON.stringify(showId)}}]}); await esp(100)
const dt=new DataTransfer(); const b=alvo.querySelector("button")||alvo; b.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,dataTransfer:dt})); b.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:dt})); await esp(900); return get(S.shows)[${JSON.stringify(showId)}].category`)
        await j.ev(`T.trocarTela("show","segmentado"); await esp(900); return 1`)
        const noMostrar = await soltarNaCat()
        ok("H (leva 47) no Mostrar a música também muda de categoria e avisa", noMostrar === "t37sc" && (await avisos()).some((t) => /Música movida para a categoria "T37 Cat" · Ctrl\+Z desfaz/.test(t)), String(noMostrar))
        await j.ev(`const H=await import(U("components/helpers/history")); H.undo(); await esp(1200); const A=await import(U("utils/aliancaAvisos")); A.historicoDeAvisos.set([]); return 1`)
        // cada tela guarda a sua aba da biblioteca: no Editar a aba volta a que era dele (Midia no perfil de prova). Reabre Shows ali
        await j.ev(`MODO("preparar"); await esp(900); S.activeDrawerTab.set("shows"); await esp(900); return 1`)
        const noEditar = await soltarNaCat()
        ok("H no Editar troca a categoria e avisa com Ctrl+Z", noEditar === "t37sc" && (await avisos()).some((t) => /Música movida para a categoria "T37 Cat" · Ctrl\+Z desfaz/.test(t)), String(noEditar))
        // revisão M4.3: o Ctrl+Z que o aviso promete desfaz MESMO (o mesmo undo do atalho)
        const desfeito = await j.ev(`const H=await import(U("components/helpers/history")); H.undo(); await esp(1200); return get(S.shows)[${JSON.stringify(showId)}].category ?? null`)
        ok("H o Ctrl+Z volta a categoria de antes", desfeito === (await j.ev(`return window.__t37.catAntes ?? null`)), String(desfeito))
        // revisão B2: soltar na categoria em que a música já está não avisa "movida"
        await j.ev(`S.shows.update(s=>{ s[${JSON.stringify(showId)}].category="t37sc"; return s}); const A=await import(U("utils/aliancaAvisos")); A.historicoDeAvisos.set([]); return 1`)
        await soltarNaCat()
        ok("H na mesma categoria: sem aviso de 'movida'", !(await avisos()).some((t) => /Música movida/.test(t)))
        await j.ev(`S.shows.update(s=>{ s[${JSON.stringify(showId)}].category=window.__t37.catAntes; return s}); return 1`)
    }
} catch (e) {
    ok("rodada sem erro", false, String(e?.stack || e))
} finally {
    await j.ev(`const o=window.__t37; S.projects.update(a=>{a.f3.shows=o.shows; a.f3.sectionsLocked=o.locked; return a}); S.media.set(o.media); S.mediaTags.set(o.mediaTags); S.audioPlaylists.set(o.playlists); S.audioFolders.set(o.folders); S.categories.set(o.cats); S.drawerTabsData.set(o.tabs); S.activeDrawerTab.set(o.aba); S.activeProject.set(o.projeto); document.getElementById("__t37in")?.remove(); await esp(600); return 1`).catch((e) => console.log("FALHA ao repor o estado:", e))
    rmSync(DIR, { recursive: true, force: true })
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nt37: tudo ok")
process.exit(falhas.length ? 1 : 0)
