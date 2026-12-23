// Leva B (configuracoes perdidas, "aprovo salvar-logo"): a configuracao vai ao disco ~3 s depois de mudar, so a loja que mudou; o slide no ar,
// o Sirvo e a mensagem de palco (variaveis) nunca gravam; o tempo no processo principal fica abaixo de 50 ms (tambem com templates.json e
// projects.json de ~2 MB); falha de disco vira ERRO na linha de avisos e o X nao fecha calado; Descartar so desfaz o que a pagina mexeu.
// Contra o Show de dev (CDP), SEMPRE no perfil de teste (reiniciar.sh com FS_PERFIL_DIR; as lojas ficam em $FS_PERFIL_DIR/store):
//   FS_PERFIL_DIR=C:/perfil-teste-igreja node scripts/prova-culto/t25-salvar-logo.mjs
// Passo de matar e reabrir o Electron (6): so com FS_T25_REINICIAR=1 (mata SO o Electron do perfil, como o restaurar.sh).
// Salvar logo ampliado (leva 32): musicas (so a que mudou de verdade: ir ao ar sobe `timestamps.modified` e NAO grava), renomear, apagar e
// desfazer, lista de musicas, MEDIA (ajustes e biblioteca), eqPreset, estrutura de variaveis. As pesadas (musicas, shows.json, media.json)
// so gravam com 10 s sem slide novo (3d, 5a, 10, 12). O 5a mudou de proposito: antes "midia nao grava logo"; agora grava (decisao 3 do André).
import { execSync } from "node:child_process"
import { chmodSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, RAIZ, tecla } from "./lib.mjs"
import { ABRE_SHOW, ID_SHOW } from "./roteiro.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const perfil = perfilDaProva()
const pastaLojas = join(perfil, "store")
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(perfil) || /[\\/]appdata[\\/]/i.test(perfil)) throw new Error("recusado: FS_PERFIL_DIR aponta para dados reais: " + perfil)
const arq = (nome) => join(pastaLojas, nome + ".json")
const mtime = (nome) => (existsSync(arq(nome)) ? statSync(arq(nome)).mtimeMs : 0)
const ler = (nome) => (existsSync(arq(nome)) ? JSON.parse(readFileSync(arq(nome), "utf8")) : null)
const esperarAte = async (cond, ms = 4000, passo = 200) => {
    for (let t = 0; t < ms; t += passo) {
        if (await cond()) return true
        await esperar(passo)
    }
    return !!(await cond())
}

let j = await abrir("principal", { buffer: true })
const LOGO = `const L=await import(U("utils/aliancaSalvarLogo"));`
const emLeve = async () => j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)
const ultimaLeve = async () => JSON.parse(await j.ev(`${LOGO} return JSON.stringify(L.ultimaGravacaoLeve)`))
/** espera a proxima resposta leve depois de `em0` */
const esperarLeve = async (em0, ms = 16000) => esperarAte(async () => (await emLeve()) !== em0, ms, 250)
/** mtimes de todos os .show da pasta de musicas do perfil */
const pastaShows = () => join(dataPath, "Shows")
const mtimesShows = () => {
    const p = pastaShows()
    if (!existsSync(p)) return {}
    return Object.fromEntries(
        readdirSync(p)
            .filter((n) => n.endsWith(".show"))
            .map((n) => [n, statSync(join(p, n)).mtimeMs])
    )
}
const arqShow = (nome) => join(pastaShows(), nome + ".show")
/** o slide vai ao ar pelo caminho real (tecla, como o A03 do roteiro) */
const avancarSlide = async () => tecla(j, "ArrowRight")

ok("0a pasta de lojas do perfil de teste", existsSync(pastaLojas), pastaLojas)
const dataPath = String(await j.ev(`return get(S.dataPath) || ""`))
ok("0b o app aberto usa a pasta do perfil de teste", dataPath.split("\\").join("/").toLowerCase().includes(perfil.toLowerCase()), dataPath)
// o salvar logo tira a base 6 s depois de ligar (o abrir() recarrega a janela)
await esperar(7000)

// guarda o que a prova vai mexer, para devolver no fim
const ID = JSON.stringify(ID_SHOW)
const original = JSON.parse(
    await j.ev(`const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([${ID}]); return JSON.stringify({templates:get(S.templates), projects:get(S.projects), folders:get(S.folders), scriptureSettings:get(S.scriptureSettings), styles:get(S.styles), language:get(S.language), media:get(S.media), variables:get(S.variables), timers:get(S.timers), eqPresets:get(S.eqPresets), obsData:get(S.obsData), musica:get(S.showsCache)[${ID}], listaMusica:get(S.shows)[${ID}]})`)
)
const ID_TEMP = "t25_musica_temporaria"
let caminhoBib = ""
const idModelo = Object.keys(original.templates).find((id) => original.templates[id]?.items?.length) || Object.keys(original.templates)[0]
const idEstilo = Object.keys(original.styles)[0]

try {
    // 1. modelo
    {
        const fonte = "T25 Fonte " + Date.now()
        await j.ev(`S.templates.update(t=>{const m=t[${JSON.stringify(idModelo)}]; if(m?.items?.[0]) m.items[0].style=(m.items[0].style||"")+";font-family: ${fonte};"; else t[${JSON.stringify(idModelo)}]={...(m||{}),name:"T25",settings:{aliancaT25:${JSON.stringify(fonte)}}}; return t}); return 1`)
        ok("1 mudar a fonte de um modelo chega ao templates.json em ate 4 s", await esperarAte(() => readFileSync(arq("templates"), "utf8").includes(fonte)))
    }

    // 2. Biblia e estilo (settings_synced.json)
    {
        const m0 = mtime("settings_synced")
        await j.ev(`S.scriptureSettings.update(s=>({...s, aliancaT25:${Date.now()}})); S.styles.update(s=>{ if(s[${JSON.stringify(idEstilo)}]) s[${JSON.stringify(idEstilo)}].aliancaT25=1; return s}); return 1`)
        ok("2 mudar scriptureSettings e styles muda o settings_synced.json em ate 4 s", await esperarAte(() => mtime("settings_synced") > m0 && ler("settings_synced")?.scriptureSettings?.aliancaT25))
    }

    // 3. slide a slide + Sirvo/mensagem de palco (variaveis) por 10 s, sem mudar config: nada grava (A1, M1)
    {
        await esperar(4000)
        const antes = { s: mtime("settings"), ss: mtime("settings_synced"), t: mtime("templates"), em: await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`) }
        await j.ev(`const ids=Object.keys(get(S.outputs)); for(let i=0;i<20;i++){ S.outputs.update(o=>{ for(const id of ids){ if(o[id]) o[id].out={...(o[id].out||{}), slide:{...(o[id].out?.slide||{}), aliancaT25:i}} } return o}); S.variables.update(v=>({...v, sirvo_fim:{...(v.sirvo_fim||{}), name:"sirvo_fim", type:"text", text:"+"+i}})); await esp(500) } return 1`)
        await esperar(4000)
        const depois = { s: mtime("settings"), ss: mtime("settings_synced"), t: mtime("templates"), em: await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`) }
        ok("3a slide no ar por 10 s nao grava settings.json", depois.s === antes.s)
        ok("3b Sirvo/variaveis mudando nao gravam settings_synced.json (A1)", depois.ss === antes.ss)
        ok("3c nem templates.json, e nenhuma gravacao leve saiu", depois.t === antes.t && depois.em === antes.em, JSON.stringify({ antes, depois }))
    }

    // 3d. musica do perfil no ar, avancando slide a slide pela tecla (o caminho real: updateOut sobe timestamps.used e modified da musica e da
    // lista) + obsData.connected alternando: nenhum .show, shows.json, media.json ou settings*.json gravado, e nenhuma gravacao leve
    {
        await j.ev(`${ABRE_SHOW}; return 1`)
        const alvo = await localizar(j, `document.querySelectorAll("#showArea .slide")[0]`)
        ok("3d-0 o 1o slide da musica esta na tela", alvo.ok, alvo.motivo)
        if (alvo.ok) await clicarEm(j, alvo.x, alvo.y)
        await esperar(14000) // o clique tambem e "ao vivo": deixa passar o quieto das pesadas antes de medir
        const antes = { shows: mtimesShows(), lista: mtime("shows"), midia: mtime("media"), s: mtime("settings"), ss: mtime("settings_synced"), em: await emLeve() }
        const used0 = await j.ev(`return get(S.showsCache)[${ID}]?.timestamps?.used || 0`)
        for (let i = 0; i < 20; i++) {
            await avancarSlide()
            await j.ev(`S.obsData.update(o=>({...o, connected: ${i % 2 === 0}})); return 1`)
            await esperar(500)
        }
        await esperar(14000) // depois do ultimo slide: 10 s quieto + folga
        const depois = { shows: mtimesShows(), lista: mtime("shows"), midia: mtime("media"), s: mtime("settings"), ss: mtime("settings_synced"), em: await emLeve() }
        const used1 = await j.ev(`return get(S.showsCache)[${ID}]?.timestamps?.used || 0`)
        ok("3d-1 a musica foi ao ar de verdade (timestamps.used subiu)", used1 > used0, `${used0} -> ${used1}`)
        ok("3d-2 nenhum .show gravado", JSON.stringify(depois.shows) === JSON.stringify(antes.shows))
        ok("3d-3 nem shows.json, media.json, settings.json ou settings_synced.json", depois.lista === antes.lista && depois.midia === antes.midia && depois.s === antes.s && depois.ss === antes.ss, JSON.stringify({ antes: { ...antes, shows: undefined }, depois: { ...depois, shows: undefined } }))
        const g3d = await ultimaLeve()
        ok("3d-4 nenhuma gravacao leve saiu", depois.em === antes.em, depois.em === antes.em ? "" : `a leve mandou: ${JSON.stringify(g3d.chaves)} musicas=${JSON.stringify(g3d.musicas)}`)
    }

    // 3e. abrir um video novo na previa (o VideoShow pede as faixas: media[path].tracks) nao grava o media.json
    {
        const m0 = mtime("media")
        const em0 = await emLeve()
        const video = await j.ev(`const r=Object.values(get(S.mediaFolders))[0]?.path; if(!r) return ""; const v=r+"/v1.mp4"; S.activeShow.set({id:v, name:"v1.mp4", type:"video"}); await esp(1500); return v`)
        ok("3e-0 achei um video na pasta de midia do perfil", !!video, String(video))
        await esperar(14000)
        ok("3e abrir um video na previa nao grava o media.json (tracks ficam fora da assinatura)", mtime("media") === m0 && (await emLeve()) === em0)
        await j.ev(`${ABRE_SHOW}; return 1`)
    }

    // 4. tempo no processo principal: perfil de teste e depois templates.json e projects.json de ~2 MB (I5, A6)
    {
        const tempos = async () => JSON.parse(await j.ev(`${LOGO} return JSON.stringify(L.ultimaGravacaoLeve.tempos)`))
        await j.ev(`S.templates.update(t=>({...t})); S.language.update(l=>l); return 1`)
        const t0 = await tempos()
        ok(
            "4a cada chave <= 50 ms no main (perfil de teste)",
            Object.values(t0).every((ms) => ms <= 50),
            JSON.stringify(t0)
        )
        // ~2 MB num modelo e num roteiro de prova (devolvidos no fim)
        const grande = "x".repeat(1024)
        const em0 = await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)
        await j.ev(`const g=${JSON.stringify(grande)}; S.templates.update(t=>{ t.aliancaT25grande={name:"T25 grande", items:Array.from({length:2000},(_,i)=>({type:"text", style:"", lines:[{text:[{value:g+i, style:""}]}]}))}; return t}); return 1`)
        await esperarAte(async () => (await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)) !== em0, 8000)
        const tamT = statSync(arq("templates")).size
        await esperar(3500) // mais uma rodada com o arquivo ja grande no disco
        await j.ev(`S.templates.update(t=>{ t.aliancaT25grande.name="T25 grande 2"; return t}); return 1`)
        const em1 = await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)
        await esperarAte(async () => (await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)) !== em1, 8000)
        const tT = (await tempos()).TEMPLATES
        ok("4b templates.json ~2 MB: TEMPLATES <= 50 ms no main", tamT > 1.5e6 && tT <= 50, `${(tamT / 1e6).toFixed(1)} MB, ${tT} ms`)

        await j.ev(`const g=${JSON.stringify(grande)}; S.projects.update(p=>{ p.aliancaT25grande={name:"T25 grande", created:Date.now(), parent:"/", shows:Array.from({length:2000},(_,i)=>({id:"t25-"+i, type:"section", name:g+i}))}; return p}); return 1`)
        const em2 = await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)
        await esperarAte(async () => (await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)) !== em2, 8000)
        await esperar(3500)
        await j.ev(`S.projects.update(p=>{ p.aliancaT25grande.name="T25 grande 2"; return p}); return 1`)
        const em3 = await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)
        await esperarAte(async () => (await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)) !== em3, 8000)
        const tamP = statSync(arq("projects")).size
        const tP = (await tempos()).PROJECTS
        ok("4c projects.json ~2 MB: PROJECTS <= 50 ms no main (A6)", tamP > 1.5e6 && tP <= 50, `${(tamP / 1e6).toFixed(1)} MB, ${tP} ms`)
        await j.ev(`S.templates.update(t=>{ delete t.aliancaT25grande; return t}); S.projects.update(p=>{ delete p.aliancaT25grande; return p}); return 1`)
        await esperarAte(() => statSync(arq("templates")).size < 1e6 && statSync(arq("projects")).size < 1e6, 8000)
    }

    // 5. midia: TROCADO na leva 32 (decisao 3 do André). Antes: "mudar media nao gera gravacao leve". Agora: o ajuste chega ao media.json,
    // mas so depois de 10 s sem slide novo (media.json passa pelo electron-store, sincrono no main)
    {
        const volume = Math.round(Math.random() * 90) + 5
        await avancarSlide()
        const t0 = Date.now()
        await j.ev(`S.saved.set(true); S.media.update(m=>({...m, "C:/t25.mp4":{...(m["C:/t25.mp4"]||{}), volume:${volume}}})); return 1`)
        await esperar(6000)
        ok("5a-1 com slide ha 6 s, o media.json ainda nao tem o ajuste", ler("media")?.["C:/t25.mp4"]?.volume !== volume)
        const chegou = await esperarAte(() => ler("media")?.["C:/t25.mp4"]?.volume === volume, 12000, 250)
        ok("5a-2 o ajuste chega ao media.json depois de 10 s sem slide (em ate ~16 s)", chegou, `${Math.round((Date.now() - t0) / 1000)} s`)
        ok("5b e deixa 'nao salvo' (vigia de midia)", (await j.ev(`return get(S.saved)`)) === false)
    }

    // 4e. media.json de ~2 MB: MEDIA <= 50 ms no main (so com 10 s quieto)
    {
        // (corrigido: antes esperava "a proxima leve", e a resposta atrasada do 5a contava como ela; o media.json grande nem tinha ido ao disco)
        await j.ev(`S.media.update(m=>{ for(let i=0;i<22000;i++) m["C:/t25grande/arquivo-"+i+".mp4"]={volume:(i%90)+1, fit:"contain", filter:"brightness(1."+i+")"}; return m}); return 1`)
        await esperarAte(() => statSync(arq("media")).size > 1.5e6, 25000, 250)
        await esperar(1500) // a resposta dessa leve chega depois do arquivo
        const tam = statSync(arq("media")).size
        const em1 = await emLeve()
        await j.ev(`S.media.update(m=>{ m["C:/t25grande/arquivo-0.mp4"].volume=77; return m}); return 1`)
        await esperarAte(
            async () => {
                const g = await ultimaLeve()
                return g.em !== em1 && (g.chaves || []).includes("MEDIA")
            },
            25000,
            250
        )
        const tM = (await ultimaLeve()).tempos?.MEDIA
        ok("4e media.json ~2 MB: MEDIA <= 50 ms no main", tam > 1.5e6 && tM <= 50, `${(tam / 1e6).toFixed(1)} MB, ${tM} ms`)
        await j.ev(`S.media.update(m=>{ for(const k of Object.keys(m)) if(k.startsWith("C:/t25grande/")) delete m[k]; return m}); return 1`)
        await esperarAte(() => statSync(arq("media")).size < 1e6, 20000)
    }

    // 10. musicas: editar, renomear, apagar e desfazer, musica grande, digitacao continua
    {
        // 10a. editar a letra de uma musica do perfil, sem slide no ar: o .show em ate 4 s (mais a folga do quieto do clique anterior)
        await j.ev(`S.outputs.update(a=>{ for(const id of Object.keys(a)) a[id].out={}; return a}); return 1`)
        await esperar(11000)
        const marca = "T25 letra " + Date.now()
        const nome = String(original.musica?.name || ID_SHOW)
        const EDITAR = (texto) => `S.showsCache.update(c=>{ const s=c[${ID}]; const sl=Object.values(s.slides).find(x=>x?.items?.[0]?.lines?.[0]?.text?.[0]); sl.items[0].lines[0].text[0].value=${texto}; s.timestamps={...s.timestamps, modified:Date.now()}; return c}); return 1`
        const t0 = Date.now()
        await j.ev(EDITAR(JSON.stringify(marca)))
        ok("10a editar a letra (sem slide no ar) chega ao .show em ate 4 s", await esperarAte(() => existsSync(arqShow(nome)) && readFileSync(arqShow(nome), "utf8").includes(marca), 4500, 200), `${Date.now() - t0} ms`)

        // 10a'. com slide recente: so depois de 10 s sem slide (ate ~14 s)
        const marca2 = marca + " b"
        await avancarSlide()
        await j.ev(EDITAR(JSON.stringify(marca2)))
        await esperar(5000)
        ok("10a'-1 com slide ha 5 s, o .show ainda nao mudou", !readFileSync(arqShow(nome), "utf8").includes(marca2))
        ok("10a'-2 e chega em ate ~14 s", await esperarAte(() => readFileSync(arqShow(nome), "utf8").includes(marca2), 11000, 250))
        await j.ev(`S.outputs.update(a=>{ for(const id of Object.keys(a)) a[id].out={}; return a}); return 1`)
        await esperar(11000)

        // musica temporaria (para renomear e apagar sem mexer nas do perfil). Musica nova so grava depois da 1a edicao
        const base = JSON.stringify({ ...(original.musica || {}), name: "T25 temporaria" })
        await j.ev(`const b=${base}; S.showsCache.update(c=>({...c, ${JSON.stringify(ID_TEMP)}: b})); S.shows.update(l=>({...l, ${JSON.stringify(ID_TEMP)}: {name:b.name, category:b.category, timestamps:b.timestamps}})); await esp(500); S.showsCache.update(c=>{ c[${JSON.stringify(ID_TEMP)}].timestamps={...c[${JSON.stringify(ID_TEMP)}].timestamps, modified:Date.now()}; c[${JSON.stringify(ID_TEMP)}].aliancaT25=1; return c}); return 1`)
        ok("10-0 a musica temporaria foi ao disco", await esperarAte(() => existsSync(arqShow("T25 temporaria")), 6000))

        // 10b. renomear: o arquivo novo existe, o velho some, sem duplicata
        await j.ev(`const id=${JSON.stringify(ID_TEMP)}; S.renamedShows.update(r=>[...r,{id, name:"T25 renomeada", oldName:"T25 temporaria"}]); S.showsCache.update(c=>{ c[id].name="T25 renomeada"; c[id].timestamps={...c[id].timestamps, modified:Date.now()}; return c}); S.shows.update(l=>{ l[id]={...l[id], name:"T25 renomeada"}; return l}); return 1`)
        ok("10b renomear: T25 renomeada.show existe e T25 temporaria.show sumiu", await esperarAte(() => existsSync(arqShow("T25 renomeada")) && !existsSync(arqShow("T25 temporaria")), 6000))
        ok("10b' sem duplicata do mesmo id", Object.keys(mtimesShows()).filter((n) => n.startsWith("T25 ")).length === 1)

        // 10c. apagar e desfazer
        const guardada = await j.ev(`return JSON.stringify(get(S.showsCache)[${JSON.stringify(ID_TEMP)}])`)
        await j.ev(`const id=${JSON.stringify(ID_TEMP)}; S.showsCache.update(c=>{ delete c[id]; return c}); S.shows.update(l=>{ delete l[id]; return l}); S.deletedShows.update(d=>[...d,{id, name:"T25 renomeada"}]); return 1`)
        ok("10c-1 apagar: o arquivo some", await esperarAte(() => !existsSync(arqShow("T25 renomeada")), 6000))
        await j.ev(`const id=${JSON.stringify(ID_TEMP)}; const s=${guardada}; S.showsCache.update(c=>({...c, [id]:s})); S.shows.update(l=>({...l, [id]:{name:s.name, category:s.category, timestamps:s.timestamps}})); return 1`)
        ok("10c-2 desfazer: o arquivo volta em ate 4 s", await esperarAte(() => existsSync(arqShow("T25 renomeada")), 4500))

        // 10d. musica de ~1 MB: o tempo da musica no main (assincrono: tempo de parede)
        const em0 = await emLeve()
        await j.ev(`const id=${JSON.stringify(ID_TEMP)}; const g="y".repeat(1024); S.showsCache.update(c=>{ const s=c[id]; s.slides={...s.slides}; for(let i=0;i<1000;i++) s.slides["t25g"+i]={group:"T25", items:[{lines:[{text:[{value:g+i}]}]}]}; s.timestamps={...s.timestamps, modified:Date.now()}; return c}); return 1`)
        await esperarLeve(em0)
        const g10 = await ultimaLeve()
        const tam = existsSync(arqShow("T25 renomeada")) ? statSync(arqShow("T25 renomeada")).size : 0
        ok("10d musica ~1 MB gravada pela leve (SHOW: no aliancaTempos)", tam > 0.9e6 && g10.musicas?.includes(ID_TEMP), `${(tam / 1e6).toFixed(1)} MB, ${JSON.stringify(g10.tempos)}`)
        console.log("     10d: o laco do main (setInterval de 10 ms) nao e medido aqui (a fumaca so fala com a janela); veja o tempo acima")

        // 10e. 20 s digitando (mudanca a cada 300 ms): no maximo 1 gravacao da musica
        const mt = () => (existsSync(arqShow("T25 renomeada")) ? statSync(arqShow("T25 renomeada")).mtimeMs : 0)
        let ultimo = mt()
        let gravacoes = 0
        const fim = Date.now() + 20000
        let n = 0
        while (Date.now() < fim) {
            await j.ev(`const id=${JSON.stringify(ID_TEMP)}; S.showsCache.update(c=>{ c[id].aliancaT25digitando=${n++}; c[id].timestamps={...c[id].timestamps, modified:Date.now()}; return c}); return 1`)
            await esperar(300)
            const m = mt()
            if (m !== ultimo) (gravacoes++, (ultimo = m))
        }
        ok("10e 20 s digitando: no maximo 1 gravacao da musica", gravacoes <= 1, `${gravacoes} gravacoes`)
        ok("10e' e a ultima letra chega depois", await esperarAte(() => readFileSync(arqShow("T25 renomeada"), "utf8").includes(`"aliancaT25digitando":${n - 1}`), 16000, 250))
    }

    // 11. estrutura de variaveis e eqPreset
    {
        const ss0 = mtime("settings_synced")
        await j.ev(`S.variables.update(v=>({...v, t25_var:{name:"T25 variavel", type:"number", number:0}})); return 1`)
        ok("11a variavel nova chega ao settings_synced.json em ate 4 s", await esperarAte(() => mtime("settings_synced") > ss0 && !!ler("settings_synced")?.variables?.t25_var))
        await j.ev(`S.eqPresets.update(p=>({...p, t25_eq:{name:"T25 EQ", bands:[]}})); return 1`)
        ok("11b eqPreset novo chega ao settings.json em ate 4 s", await esperarAte(() => !!ler("settings")?.eqPresets?.t25_eq))
    }

    // 7. falha: templates.json so leitura
    {
        await j.ev(`S.saved.set(true); return 1`)
        chmodSync(arq("templates"), 0o444) // attrib +R
        try {
            const antes = await j.ev(`const A=await import(U("utils/aliancaAvisos")); return get(A.historicoDeAvisos).length`)
            await j.ev(`S.templates.update(t=>{ t[${JSON.stringify(idModelo)}].aliancaT25falha=${Date.now()}; return t}); return 1`)
            await esperar(5500) // 3 s + as 3 tentativas
            const aviso = await j.ev(`const A=await import(U("utils/aliancaAvisos")); return get(A.avisos).filter(a=>a.chave==="gravar-config").map(a=>a.nivel+": "+a.texto).join(" | ")`)
            ok("7a ERRO 'Não consegui gravar os modelos (templates.json)' na linha de avisos", /erro: Não consegui gravar os modelos \(templates\.json\)/.test(aviso), aviso)
            await j.ev(`const SV=await import(U("utils/save")); SV.save(); await esp(3000); return 1`)
            ok("7b Ctrl+S com o arquivo preso: continua 'nao salvo'", (await j.ev(`return get(S.saved)`)) === false)
            await j.ev(`const SV=await import(U("utils/save")); SV.initializeClosing(); await esp(3000); return 1`)
            ok("7c X: abre a janela Sair e o app nao fecha (CDP responde)", (await j.ev(`return get(S.activePopup)`)) === "unsaved")
            await j.ev(`S.activePopup.set(null); return 1`)
            void antes
        } finally {
            chmodSync(arq("templates"), 0o666) // attrib -R
        }
        await j.ev(`const SV=await import(U("utils/save")); SV.save(); await esp(3500); return 1`)
        ok("7d arquivo solto + Ctrl+S: o aviso some e fica 'salvo'", (await j.ev(`const A=await import(U("utils/aliancaAvisos")); return !get(A.avisos).some(a=>a.chave==="gravar-config") && get(S.saved)`)) === true)
    }

    // 8. fila: dois saves seguidos com mudanca de modelo no meio
    {
        const marca = "T25 fila " + Date.now()
        await j.ev(`const SV=await import(U("utils/save")); SV.save(); S.templates.update(t=>{ t[${JSON.stringify(idModelo)}].aliancaT25fila=${JSON.stringify(marca)}; return t}); SV.save(); await esp(4000); return 1`)
        ok("8a as duas chegam ao disco", readFileSync(arq("templates"), "utf8").includes(marca))
        ok("8b o status nao fica preso em 'saving' (o \"saved\" some em 1 s)", (await j.ev(`return get(S.statusIndicator)`)) !== "saving")
    }

    // 9. Voltar como estava (leva 44) so desfaz o que a pagina mexeu (I3)
    {
        await j.ev(`S.scriptureSettings.update(s=>({...s, aliancaT25gaveta:1})); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(1200); return 1`)
        const idioma0 = await j.ev(`return get(S.language)`)
        // gesto no painel (o evento real de clique dentro da pagina) e a mudanca logo depois
        await j.ev(`document.querySelector('[data-acao=config-painel]').dispatchEvent(new MouseEvent('click',{bubbles:true})); S.language.set(get(S.language)==="en"?"pt":"en"); await esp(600); return 1`)
        await j.ev(`document.querySelector('[data-acao=pagina-voltar]').click(); await esp(800); return 1`)
        ok("9a Voltar como estava devolve o idioma", (await j.ev(`return get(S.language)`)) === idioma0)
        ok("9b e a Biblia mudada na gaveta fica", (await j.ev(`return get(S.scriptureSettings).aliancaT25gaveta`)) === 1)
        const c0 = await j.ev(`const R=await import(U("utils/aliancaConfigRascunho")); return get(R.alteracoesNaoSalvas)`)
        await j.ev(`await esp(800); S.special.update(s=>({...s, aliancaT25semGesto:${Date.now()}})); await esp(800); return 1`)
        ok("9c com a pagina aberta, special mudado sem gesto nao sobe o contador", (await j.ev(`const R=await import(U("utils/aliancaConfigRascunho")); return get(R.alteracoesNaoSalvas)`)) === c0)
        await j.ev(`T.trocarTela("show","voltar-de-pagina"); await esp(700); return 1`)
    }

    // 12. tirar da biblioteca chega ao media.json pela gravacao leve (com 10 s sem slide) e fica depois de matar o app SEM salvar (6):
    // roda logo antes do 6, sem Ctrl+S no meio (o 7 e o 8 fazem save completo)
    {
        caminhoBib = String(await j.ev(`const r=Object.values(get(S.mediaFolders))[0]?.path; return r ? r+"/f1.png" : ""`))
        ok("12-0 achei uma midia na pasta do perfil", !!caminhoBib, caminhoBib)
        const BIBMOD = `const B=await import(U("utils/aliancaBibliotecaMidia")); const BL=await import(U("utils/aliancaBibliotecaMidiaLogica"));`
        const naBibNoDisco = () => {
            const m = ler("media") || {}
            const k = Object.keys(m).find((c) => c.toLowerCase() === caminhoBib.toLowerCase())
            return !!k && (m[k]?.tags || []).includes("alianca:bib")
        }
        await j.ev(`${BIBMOD} B.importarCaminhos([${JSON.stringify(caminhoBib)}], null); return 1`)
        ok("12a pus na biblioteca: o media.json tem a marca BIB", await esperarAte(naBibNoDisco, 16000, 250))
        // (corrigido: o arquivo vai ao disco ANTES da resposta da leve; sem esta folga a resposta da leve do 12a contava como a do 12c)
        await esperar(1500)
        const em0 = await emLeve()
        // leva 33 (B2): no Mostrar a biblioteca nao muda; o "Tirar" e uma acao do Editar
        const tirou = await j.ev(`${BIBMOD} const _m=MODOATUAL(); MODO("preparar"); await esp(400); const n=B.tirarDaBiblioteca(BL.caminhosDaBiblioteca(get(S.media)).filter(c=>c.toLowerCase()===${JSON.stringify(caminhoBib.toLowerCase())})); MODO(_m); return n`)
        ok("12b tirarDaBiblioteca tirou 1", tirou === 1, String(tirou))
        const saiu = await esperarAte(() => !naBibNoDisco(), 20000, 250)
        await esperar(1500)
        const g12 = await ultimaLeve()
        ok("12c a gravacao leve levou a MEDIA", g12.em !== em0 && (g12.chaves || []).includes("MEDIA"), JSON.stringify(g12.chaves))
        ok("12d o media.json nao tem mais a marca BIB nesse caminho (em ate 20 s: 10 s sem slide)", saiu)
    }

    // 6. matar o Electron do perfil e reabrir: a fonte e o estilo ficaram (so com FS_T25_REINICIAR=1)
    if (process.env.FS_T25_REINICIAR === "1") {
        const marca = "T25 reinicio " + Date.now()
        await j.ev(`S.templates.update(t=>{ t[${JSON.stringify(idModelo)}].aliancaT25reinicio=${JSON.stringify(marca)}; return t}); await esp(4500); return 1`)
        execSync(`powershell -NoProfile -c "Get-CimInstance Win32_Process | Where {$_.Name -eq 'electron.exe' -and $_.CommandLine -match 'perfil.ud' -and $_.CommandLine -notmatch '--type='} | % { taskkill /PID $_.ProcessId /T /F }"`, { stdio: "ignore" })
        await esperar(2000)
        execSync(`bash "${join(RAIZ, "scripts/prova-culto/reiniciar.sh")}"`, { stdio: "ignore", env: process.env })
        j = await abrir("principal", { buffer: true })
        ok("6 depois de matar e reabrir, a mudanca do modelo ficou", (await j.ev(`return JSON.stringify(get(S.templates))`)).includes(marca))
        // 10f. a ultima letra digitada (10e) ficou no disco
        ok("10f depois de matar e reabrir, a musica editada ficou", (await j.ev(`const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([${JSON.stringify(ID_TEMP)}]); return JSON.stringify(get(S.showsCache)[${JSON.stringify(ID_TEMP)}]||{})`)).includes("aliancaT25digitando"))
        // 12e. a midia tirada da biblioteca continua fora (o app foi morto sem salvar: so o salvar logo gravou)
        if (caminhoBib) ok("12e depois de matar e reabrir, a midia continua fora da biblioteca", (await j.ev(`const BL=await import(U("utils/aliancaBibliotecaMidiaLogica")); return BL.caminhosDaBiblioteca(get(S.media)).some(c=>c.toLowerCase()===${JSON.stringify(caminhoBib.toLowerCase())})`)) === false)
    } else console.log("pulado 6 (matar e reabrir): rode com FS_T25_REINICIAR=1")
} finally {
    // devolve o perfil de teste ao que era
    try {
        await j.ev(`const o=${JSON.stringify(original)}; S.templates.set(o.templates); S.projects.set(o.projects); S.folders.set(o.folders); S.scriptureSettings.set(o.scriptureSettings); S.styles.set(o.styles); S.media.set(o.media); S.special.update(s=>{ delete s.aliancaT25semGesto; return s}); S.variables.set(o.variables); S.timers.set(o.timers); S.eqPresets.set(o.eqPresets); S.obsData.set(o.obsData); S.language.set(o.language); return 1`)
        // musicas: devolve a letra da musica do perfil e apaga a temporaria (o save completo grava a musica e apaga o arquivo)
        await j.ev(
            `const o=${JSON.stringify({ musica: original.musica, listaMusica: original.listaMusica })}; const id=${JSON.stringify(ID_SHOW)}; const tmp=${JSON.stringify(ID_TEMP)}; const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([tmp]).catch(()=>{}); const nomeTmp=get(S.showsCache)[tmp]?.name; S.showsCache.update(c=>{ if(o.musica) c[id]={...o.musica}; delete c[tmp]; return c}); S.shows.update(l=>{ if(o.listaMusica) l[id]=o.listaMusica; delete l[tmp]; return l}); for(const n of [nomeTmp,"T25 renomeada","T25 temporaria"]) if(n) S.deletedShows.update(d=>[...d,{id:tmp, name:n}]); return 1`
        )
        await j.ev(`const SV=await import(U("utils/save")); SV.save(); await esp(3500); return 1`)
        ok("limpeza: musica temporaria apagada do disco", !existsSync(arqShow("T25 renomeada")) && !existsSync(arqShow("T25 temporaria")))
        ok("limpeza: perfil devolvido e salvo", (await j.ev(`return get(S.saved)`)) === true)
    } catch (e) {
        ok("limpeza", false, String(e))
    }
    console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\ntudo ok")
    process.exit(falhas.length ? 1 : 0)
}
