// Leva B (configuracoes perdidas, "aprovo salvar-logo"): a configuracao vai ao disco ~3 s depois de mudar, so a loja que mudou; o slide no ar,
// o Sirvo e a mensagem de palco (variaveis) nunca gravam; o tempo no processo principal fica abaixo de 50 ms (tambem com templates.json e
// projects.json de ~2 MB); falha de disco vira ERRO na linha de avisos e o X nao fecha calado; Descartar so desfaz o que a pagina mexeu.
// Contra o Show de dev (CDP), SEMPRE no perfil de teste (reiniciar.sh com FS_PERFIL_DIR; as lojas ficam em $FS_PERFIL_DIR/store):
//   FS_PERFIL_DIR=C:/perfil-teste-igreja node scripts/prova-culto/t25-salvar-logo.mjs
// Passo de matar e reabrir o Electron (6): so com FS_T25_REINICIAR=1 (mata SO o Electron do perfil, como o restaurar.sh).
import { execSync } from "node:child_process"
import { chmodSync, existsSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { abrir, esperar, perfilDaProva, RAIZ } from "./lib.mjs"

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

ok("0a pasta de lojas do perfil de teste", existsSync(pastaLojas), pastaLojas)
const dataPath = String(await j.ev(`return get(S.dataPath) || ""`))
ok("0b o app aberto usa a pasta do perfil de teste", dataPath.split("\\").join("/").toLowerCase().includes(perfil.toLowerCase()), dataPath)
// o salvar logo tira a base 6 s depois de ligar (o abrir() recarrega a janela)
await esperar(7000)

// guarda o que a prova vai mexer, para devolver no fim
const original = JSON.parse(await j.ev(`return JSON.stringify({templates:get(S.templates), projects:get(S.projects), folders:get(S.folders), scriptureSettings:get(S.scriptureSettings), styles:get(S.styles), language:get(S.language), media:get(S.media), variables:get(S.variables)})`))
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

    // 5. midia fica fora do salvar logo (so o vigia de "nao salvo")
    {
        const em = await j.ev(`${LOGO} return L.ultimaGravacaoLeve.em`)
        await j.ev(`S.saved.set(true); S.media.update(m=>({...m, "C:/t25.mp4":{...(m["C:/t25.mp4"]||{}), volume:${Math.round(Math.random() * 90) + 5}}})); return 1`)
        await esperar(5000)
        { const g = JSON.parse(await j.ev(`${LOGO} return JSON.stringify(L.ultimaGravacaoLeve)`)); ok("5a mudar media nao gera gravacao leve (de MEDIA)", g.em === em || !(g.chaves || []).includes("MEDIA"), JSON.stringify(g)) }
        ok("5b e deixa 'nao salvo' (vigia de midia)", (await j.ev(`return get(S.saved)`)) === false)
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

    // 9. Descartar so desfaz o que a pagina mexeu (I3)
    {
        await j.ev(`S.scriptureSettings.update(s=>({...s, aliancaT25gaveta:1})); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(1200); return 1`)
        const idioma0 = await j.ev(`return get(S.language)`)
        // gesto no painel (o evento real de clique dentro de .painelCfg) e a mudanca logo depois
        await j.ev(`document.querySelector('[data-acao=config-painel]').dispatchEvent(new MouseEvent('click',{bubbles:true})); S.language.set(get(S.language)==="en"?"pt":"en"); await esp(600); return 1`)
        await j.ev(`document.querySelector('[data-acao=pagina-descartar]').click(); await esp(800); return 1`)
        ok("9a Descartar devolve o idioma", (await j.ev(`return get(S.language)`)) === idioma0)
        ok("9b e a Biblia mudada na gaveta fica", (await j.ev(`return get(S.scriptureSettings).aliancaT25gaveta`)) === 1)
        const c0 = await j.ev(`const R=await import(U("utils/aliancaConfigRascunho")); return get(R.alteracoesNaoSalvas)`)
        await j.ev(`await esp(800); S.special.update(s=>({...s, aliancaT25semGesto:${Date.now()}})); await esp(800); return 1`)
        ok("9c com a pagina aberta, special mudado sem gesto nao sobe o contador", (await j.ev(`const R=await import(U("utils/aliancaConfigRascunho")); return get(R.alteracoesNaoSalvas)`)) === c0)
        await j.ev(`T.trocarTela("show","voltar-de-pagina"); await esp(700); return 1`)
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
    } else console.log("pulado 6 (matar e reabrir): rode com FS_T25_REINICIAR=1")
} finally {
    // devolve o perfil de teste ao que era
    try {
        await j.ev(`const o=${JSON.stringify(original)}; S.templates.set(o.templates); S.projects.set(o.projects); S.folders.set(o.folders); S.scriptureSettings.set(o.scriptureSettings); S.styles.set(o.styles); S.media.set(o.media); S.special.update(s=>{ delete s.aliancaT25semGesto; return s}); S.variables.set(o.variables); const SV=await import(U("utils/save")); SV.save(); await esp(3500); return 1`)
        ok("limpeza: perfil devolvido e salvo", (await j.ev(`return get(S.saved)`)) === true)
    } catch (e) {
        ok("limpeza", false, String(e))
    }
    console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\ntudo ok")
    process.exit(falhas.length ? 1 : 0)
}
