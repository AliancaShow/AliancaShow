// Cabine 27/nov: setas depois da Biblia, "＋ roteiro" da Biblia, cantor e Lista nos Shows, Outras telas lado a lado, resolucao da Midia em
// Lista sem o selo laranja, menu da categoria de midia, sem o vao de 36 px no roteiro. Contra o Show de dev (CDP), perfil de teste.
//   node scripts/prova-culto/t21-cabine27nov.mjs [pasta-de-fotos]
import { writeFileSync } from "node:fs"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const FOTOS = process.argv[2] || ""
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
async function foto(nome) {
    if (!FOTOS) return
    const r = await j.enviar("Page.captureScreenshot", { format: "png" })
    writeFileSync(`${FOTOS}/${nome}.png`, Buffer.from(r.result.data, "base64"))
}
const limpar = () => j.ev(`S.outLocked.set(false); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); await esp(400); return 1`)
const slideNoAr = () => j.ev(`const o=Object.values(get(S.outputs)).find(o=>!o.stageOutput&&o.out?.slide); return o?.out?.slide ? {id:o.out.slide.id, index:o.out.slide.index} : null`)
// leva J: Shows, Midia e Biblia sao abas fixas da biblioteca (data-aba); a aba so "abre" se o store mudou para ela
async function aba(nome) {
    const id = { Shows: "shows", Mídia: "media", Bíblia: "scripture" }[nome]
    if (!id) throw new Error("aba desconhecida: " + nome)
    const a = await localizar(j, `document.querySelector('[data-acao=biblioteca-abas] [data-aba=${id}]')`)
    if (a.ok) await clicarEm(j, a.x, a.y)
    await esperar(900)
    return a.ok && (await j.ev(`return get(S.activeDrawerTab)`)) === id
}

let bibliaAntes = null
try {
    await j.ev(`MODO("culto"); await esp(600); return 1`)
    await limpar()

    // ---- A: setas depois do duplo clique na Biblia ----
    const showId = await j.ev(`const ids=Object.keys(get(S.shows)).filter(id=>!get(S.shows)[id].private); return ids[0]||""`)
    const T = await j.ev(`const m=await import(U("utils/aliancaTocarNoAr")); await m.tocarShowNoAr(${JSON.stringify(showId)}); await esp(900); return 1`).catch((e) => String(e))
    ok("A uma musica foi ao ar antes", !!(await slideNoAr()), String(T))
    // o NVI do perfil de prova e um recorte de 3 versiculos por capitulo: A/A2/A3 andam ate o 6o versiculo, entao usa uma Biblia inteira do perfil (a ARA), se houver
    bibliaAntes = await j.ev(`return get(S.drawerTabsData).scripture?.activeSubTab || null`)
    const inteira = await j.ev(`return Object.keys(get(S.scriptures)).find(k=>k==="ara") || null`)
    if (inteira) await j.ev(`S.drawerTabsData.update(a=>{a.scripture={...(a.scripture||{}), activeSubTab:${JSON.stringify(inteira)}}; return a}); await esp(300); return 1`)
    ok("A aba Biblia abre", await aba("Bíblia"))
    for (let t = 0; t < 20 && (await j.ev(`return document.querySelectorAll('[data-regiao=biblioteca] .verse').length`)) < 6; t++) await esperar(500)
    ok("A o capitulo aberto tem pelo menos 6 versiculos (o teste anda ate o 6o)", (await j.ev(`return document.querySelectorAll('[data-regiao=biblioteca] .verse').length`)) >= 6, String(inteira))
    let v = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .verse')[2]`)
    ok("A versiculo visivel", v.ok, v.motivo)
    await clicarEm(j, v.x, v.y, 1)
    await clicarEm(j, v.x, v.y, 2)
    await esperar(1500)
    let s = await slideNoAr()
    ok("A duplo clique poe a Biblia no ar (slide temp)", s?.id === "temp", JSON.stringify(s))
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "ArrowRight")
    await esperar(1200)
    s = await slideNoAr()
    const ativo = await j.ev(`return [...document.querySelectorAll('[data-regiao=biblioteca] .verse')].findIndex(e=>e.classList.contains("isActive"))`)
    ok("A seta para a direita continua na Biblia (nao volta a musica)", s?.id === "temp", JSON.stringify(s))
    ok("A e anda para o versiculo seguinte", ativo === 3, "ativo=" + ativo)
    await tecla(j, "ArrowLeft")
    await esperar(1200)
    const ativo2 = await j.ev(`return [...document.querySelectorAll('[data-regiao=biblioteca] .verse')].findIndex(e=>e.classList.contains("isActive"))`)
    ok("A seta para a esquerda volta um versiculo", ativo2 === 2 && (await slideNoAr())?.id === "temp", "ativo=" + ativo2)
    await foto("a-biblia-setas")

    // A2 ("aprovo", 27/nov): com a aba Biblia FECHADA, a seta continua andando o versiculo e a biblioteca volta para a Biblia
    ok("A2 aba Shows abre (Biblia ainda no ar)", (await aba("Shows")) && (await slideNoAr())?.id === "temp")
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "ArrowRight")
    await esperar(2500)
    s = await slideNoAr()
    const abaDepois = await j.ev(`return get(S.activeDrawerTab)`)
    const ativo3 = await j.ev(`return [...document.querySelectorAll('[data-regiao=biblioteca] .verse')].findIndex(e=>e.classList.contains("isActive"))`)
    ok("A2 a seta com a aba fechada nao volta a musica", s?.id === "temp", JSON.stringify(s))
    ok("A2 a biblioteca volta para a Biblia", abaDepois === "scripture", abaDepois)
    ok("A2 e o versiculo andou", ativo3 === 3, "ativo=" + ativo3)
    // o botao de avancar (OutputHelper.advanceOutputs("next")) tambem anda a Biblia
    await j.ev(`const m=await import(U("components/helpers/OutputHelper")); m.OutputHelper.advanceOutputs("next"); await esp(1500); return 1`)
    const ativo4 = await j.ev(`return [...document.querySelectorAll('[data-regiao=biblioteca] .verse')].findIndex(e=>e.classList.contains("isActive"))`)
    ok("A2 o avancar sem tecla tambem anda o versiculo", ativo4 === 4 && (await slideNoAr())?.id === "temp", "ativo=" + ativo4)

    // A3 ("aprovo bíblia-só-retorno", 27/nov): com o modo "so retorno" ligado, a guarda olha o retorno (a saida que o avanco le)
    const slideDoRetorno = () => j.ev(`const o=Object.values(get(S.outputs)).find(o=>o.stageOutput&&o.enabled); return o?.out?.slide ? {id:o.out.slide.id} : null`)
    const temRetorno = await j.ev(`return Object.values(get(S.outputs)).some(o=>o.stageOutput&&o.enabled)`)
    if (temRetorno) {
        const lig = await j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); return JSON.stringify(SR.ligarSoRetorno())`)
        await esperar(800)
        ok("A3 modo so retorno liga e copia a Biblia para o retorno", (await slideDoRetorno())?.id === "temp", lig + " " + JSON.stringify(await slideDoRetorno()))
        await j.ev(`document.activeElement?.blur?.(); return 1`)
        await tecla(j, "ArrowRight")
        await esperar(1500)
        const ativo5 = await j.ev(`return [...document.querySelectorAll('[data-regiao=biblioteca] .verse')].findIndex(e=>e.classList.contains("isActive"))`)
        ok("A3 no modo, a seta anda o versiculo no retorno", ativo5 === 5 && (await slideDoRetorno())?.id === "temp", "ativo=" + ativo5)
        // musica no retorno com a Biblia parada no telao: a seta anda a MUSICA no retorno, nao a Biblia
        await j.ev(`const m=await import(U("utils/aliancaTocarNoAr")); await m.tocarShowNoAr(${JSON.stringify(showId)}); await esp(1000); return 1`)
        const antesRet = await slideDoRetorno()
        await tecla(j, "ArrowRight")
        await esperar(1200)
        const depoisRet = await j.ev(`const o=Object.values(get(S.outputs)).find(o=>o.stageOutput&&o.enabled); return o?.out?.slide ? {id:o.out.slide.id, index:o.out.slide.index} : null`)
        ok("A3 musica no retorno + Biblia no telao: a seta anda a musica no retorno", antesRet?.id === showId && depoisRet?.id === showId, JSON.stringify(antesRet) + " -> " + JSON.stringify(depoisRet))
        await j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); SR.desligarSoRetorno(); await esp(400); return 1`)
    } else console.log("     (perfil sem retorno ligado: A3 pulado)")

    // ---- B: "＋ roteiro" da Biblia ----
    const antes = await j.ev(`const p=get(S.projects)[get(S.activeProject)]; return p?.shows?.length ?? -1`)
    const btn = await localizar(j, `document.querySelector('[data-acao=biblia-no-roteiro]')`)
    ok("B botao ＋ roteiro na Biblia", btn.ok, btn.motivo)
    if (btn.ok && antes >= 0) {
        await clicarEm(j, btn.x, btn.y)
        await esperar(900)
        // leva J (revisao M1): o "＋ roteiro" pergunta o bloco; a ULTIMA opcao (o ultimo bloco, ou "No roteiro" sem blocos) poe no fim do roteiro
        const op = await localizar(j, `[...document.querySelectorAll('[data-acao=lista-de-blocos] [role=option]')].slice(-1)[0]`)
        ok("B o seletor de bloco abriu", op.ok, op.motivo)
        if (op.ok) {
            await clicarEm(j, op.x, op.y)
            await esperar(500)
            if (await j.ev(`return !!document.querySelector('[data-acao=lista-de-blocos]')`)) await tecla(j, "Enter")
        }
        await esperar(1200)
        const depois = await j.ev(`const p=get(S.projects)[get(S.activeProject)]; const l=p?.shows||[]; const u=l[l.length-1]; return {n:l.length, nome:get(S.shows)[u?.id]?.name||""}`)
        ok("B o trecho entrou no fim do roteiro", depois.n === antes + 1, JSON.stringify(depois) + " antes=" + antes)
        await j.ev(`const h=await import(U("components/helpers/history")); h.undo?.(); await esp(300); h.undo?.(); await esp(300); return 1`).catch(() => {})
    } else ok("B ha culto aberto no perfil", antes >= 0)
    await limpar()

    // ---- C: Shows com cantor e Lista com detalhes ----
    ok("C aba Shows abre", await aba("Shows"))
    const comChave = await j.ev(`return Object.values(get(S.shows)).filter(s=>s?.quickAccess && "artista" in s.quickAccess).length + "/" + Object.keys(get(S.shows)).length`)
    ok("C a lista leve traz a chave do cantor (lida no Electron)", !comChave.startsWith("0/"), comChave)
    await j.ev(`S.drawerTabsData.update(a=>{a.shows={...a.shows, aliancaExibicao:"colunas"}; return a}); await esp(500); return 1`)
    const cantores = await j.ev(`return document.querySelectorAll('[data-acao=biblioteca-cantor]').length`)
    console.log("     cantores visiveis em Colunas:", cantores)
    await foto("c-shows-colunas")
    await j.ev(`S.drawerTabsData.update(a=>{a.shows={...a.shows, aliancaExibicao:"lista", aliancaOrdem:"nome"}; return a}); await esp(700); return 1`)
    const linhas = await j.ev(`return document.querySelectorAll('[data-acao=shows-lista-detalhes] .lin').length`)
    ok("C modo Lista com detalhes tem linhas", linhas > 0, "linhas=" + linhas)
    const o = await localizar(j, `document.querySelector('[data-acao=shows-ordenar-criado]')`)
    if (o.ok) await clicarEm(j, o.x, o.y)
    await esperar(600)
    const ord = await j.ev(`return get(S.drawerTabsData).shows?.aliancaOrdem`)
    ok("C clicar em Criada ordena por data", ord === "criado", ord)
    await foto("c-shows-lista")
    await j.ev(`S.drawerTabsData.update(a=>{a.shows={...a.shows, aliancaExibicao:"colunas", aliancaOrdem:"nome"}; return a}); return 1`)

    // ---- D: Midia em Lista sem selo laranja na resolucao; E: menu da categoria ----
    ok("D aba Mídia abre", await aba("Mídia"))
    await j.ev(`S.mediaOptions.update(a=>({...a, mode:"list"})); await esp(1500); return 1`)
    const fundoLaranja = await j.ev(`return [...document.querySelectorAll('.lc-res')].filter(e=>getComputedStyle(e).backgroundColor!=="rgba(0, 0, 0, 0)").length + "/" + document.querySelectorAll('.lc-res').length`)
    ok("D nenhuma resolucao com fundo colorido", fundoLaranja.startsWith("0/"), fundoLaranja)
    await foto("d-midia-lista")
    await j.ev(`S.mediaOptions.update(a=>({...a, mode:"grid"})); return 1`)
    // ---- E (leva 33): tudo da categoria no botao direito; o painel ⚙ saiu ----
    const classes = (modo) => j.ev(`MODO(${JSON.stringify(modo)}); await esp(500); return [...document.querySelectorAll('[data-aba^="pasta:"]')].filter(e=>!/pasta:(raiz|sirvo)$/.test(e.dataset.aba)).map(e=>({aba:e.dataset.aba, ed:e.classList.contains("#alianca_categoria"), mo:e.classList.contains("#alianca_categoria_mostrar")}))`)
    const noEditar = await classes("preparar")
    ok("E1 no Editar cada categoria tem a classe exata #alianca_categoria", noEditar.length > 0 && noEditar.every((c) => c.ed && !c.mo), JSON.stringify(noEditar))
    const noMostrar = await classes("culto")
    ok("E1 (leva 46) no Mostrar cada categoria tem o mesmo menu do Editar", noMostrar.length > 0 && noMostrar.every((c) => c.ed && !c.mo), JSON.stringify(noMostrar))
    await j.ev(`MODO("preparar"); await esp(500); return 1`)
    const ultimaAba = noEditar[noEditar.length - 1]?.aba || ""
    const catE = ultimaAba.slice("pasta:".length)
    const botaoDireito = async (expr) => {
        const p = await localizar(j, expr)
        if (!p.ok) return p
        await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y })
        await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "right", clickCount: 1 })
        await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "right", clickCount: 1 })
        await esperar(450)
        return p
    }
    const linhaDaCat = `document.querySelector('[data-aba=${JSON.stringify(ultimaAba)}]')`
    const itemDoMenu = (txt) => `((l)=>l.find(e=>e.innerText.trim()===${JSON.stringify(txt)}) || l.find(e=>e.innerText.trim().startsWith(${JSON.stringify(txt)})))([...document.querySelectorAll('.contextMenu [role=menuitem]')])`
    const passar = async (txt) => {
        const p = await j.ev(`const e=${itemDoMenu(txt)}; if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}`)
        if (p) {
            await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x - 20, y: p.y })
            await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y })
            await esperar(450)
        }
        return p
    }
    const clicarItem = async (txt) => {
        const p = await j.ev(`const e=${itemDoMenu(txt)}; if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+Math.min(40,r.width/2),y:r.y+r.height/2}`)
        if (p) await clicarEm(j, p.x, p.y)
        await esperar(500)
        return !!p
    }
    const fechar = () => j.ev(`if(document.querySelector('.contextMenu')){ const {closeContextMenu}=await import(U("utils/shortcuts")); closeContextMenu() } await esp(300); return 1`)
    // leva 46: com midias na categoria, o app pergunta antes de mudar
    const responderSim = async () => {
        const s = await localizar(j, `[...document.querySelectorAll('.popup button, [class*=popup] button')].find(b=>/^(Sim|Yes)$/i.test(b.innerText.trim()))`)
        if (s.ok) await clicarEm(j, s.x, s.y)
        await esperar(600)
        return s.ok
    }
    const tagE = () => j.ev(`return get(S.mediaTags)[${JSON.stringify(catE)}] || null`)

    // E3: o menu da ULTIMA categoria da arvore tem tudo e fica dentro da janela (o submenu tambem)
    await botaoDireito(linhaDaCat)
    const e3 = await j.ev(`const m=document.querySelector('.contextMenu'); if(!m) return null; const r=m.getBoundingClientRect(); return {txt:m.innerText, bottom:r.bottom, h:innerHeight}`)
    const tem = (t) => !!e3 && e3.txt.includes(t)
    ok("E3 menu da categoria com Renomear/Ao terminar/Camada/Ajuste na tela/Repetir também os áudios/Apagar categoria…", ["Renomear", "Ao terminar", "Camada", "Ajuste na tela", "Repetir também os áudios", "Apagar categoria…"].every(tem), JSON.stringify(e3?.txt))
    ok("E3 o menu fica dentro da janela", !!e3 && e3.bottom <= e3.h, JSON.stringify(e3 && { bottom: e3.bottom, h: e3.h }))
    await passar("Ajuste na tela")
    const sub = await j.ev(`const s=document.querySelector('.contextMenu .submenu'); if(!s) return null; const r=s.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,right:r.right,w:innerWidth,h:innerHeight,txt:s.innerText}`)
    ok("E3 o submenu Ajuste na tela abre dentro da janela", !!sub && sub.bottom <= sub.h && sub.top >= 0 && sub.right <= sub.w, JSON.stringify(sub))

    // E4: Ao terminar > Parar no ultimo quadro; reabrir mostra o check; Ctrl+Z volta
    // o oposto do que a categoria faz hoje (Parar, ou Repetir se ela ja para), para o teste ver a mudanca
    const fimAntes = (await tagE())?.aliancaPasta?.fim
    const [rotuloFim, valorFim] = fimAntes === "parar" ? ["Repetir", "repetir"] : ["Parar no último quadro", "parar"]
    await passar("Ao terminar")
    await clicarItem(rotuloFim)
    await responderSim()
    const fimDepois = (await tagE())?.aliancaPasta?.fim
    ok(`E4 Ao terminar > ${rotuloFim} grava fim=${valorFim}`, fimDepois === valorFim, `${fimAntes} -> ${fimDepois}`)
    await fechar()
    await botaoDireito(linhaDaCat)
    await passar("Ao terminar")
    const marcado = await j.ev(`const e=[...document.querySelectorAll('.contextMenu .submenu [role=menuitem]')].find(e=>e.innerText.trim()===${JSON.stringify(rotuloFim)}); return e ? e.classList.contains("enabled") : null`)
    ok(`E4 reabrir: ${rotuloFim} marcado`, marcado === true, String(marcado))
    await fechar()
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "z", { ctrl: true })
    await esperar(600)
    const fimDesfeito = (await tagE())?.aliancaPasta?.fim
    ok("E4 Ctrl+Z volta o fim", fimDesfeito === fimAntes, `${fimDepois} -> ${fimDesfeito} (antes ${fimAntes})`)

    // E5: Renomear pela arvore (clicar DENTRO do campo, digitar, Enter); Ctrl+Z; Renomear pelo ⚙ edita o cabecalho
    const nomeAntes = (await tagE())?.name
    await botaoDireito(linhaDaCat)
    await clicarItem("Renomear")
    await esperar(300)
    const campo = await localizar(j, `${linhaDaCat}?.querySelector('input._rename')`)
    ok("E5 Renomear pela arvore abre o campo na linha", campo.ok, JSON.stringify(campo))
    if (campo.ok) {
        await clicarEm(j, campo.x, campo.y)
        await j.ev(`const i=${linhaDaCat}.querySelector('input._rename'); i.select(); return 1`)
        for (const ch of "Teste33") await tecla(j, ch)
        await tecla(j, "Enter")
        await esperar(600)
    }
    const nomeNovo = (await tagE())?.name
    ok("E5 o nome novo gravou", nomeNovo === "Teste33", `${nomeAntes} -> ${nomeNovo}`)
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "z", { ctrl: true })
    await esperar(600)
    ok("E5 Ctrl+Z volta o nome", (await tagE())?.name === nomeAntes, (await tagE())?.name)
    await j.ev(`S.activeDrawerTab.set("media"); S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:${JSON.stringify(ultimaAba)}};return a}); await esp(900); return 1`)
    const gear = await localizar(j, `document.querySelector('[data-pasta-gear]')`)
    if (gear.ok) await clicarEm(j, gear.x, gear.y)
    await esperar(300)
    // E7: o ⚙ abre o menu e ele continua aberto (o clique nao o fecha); o painel antigo nao existe mais
    await esperar(300)
    const aberto = await j.ev(`return !!document.querySelector('.contextMenu') && document.querySelector('.contextMenu').innerText.includes("Ao terminar")`)
    ok("E7 o ⚙ abre o menu da categoria e ele continua aberto 300 ms depois", gear.ok && aberto, JSON.stringify(gear))
    ok("E7 nao existe mais o painel [data-pasta-cfg]", (await j.ev(`return document.querySelectorAll('[data-pasta-cfg]').length`)) === 0)
    await clicarItem("Renomear")
    await esperar(300)
    ok("E5 Renomear pelo ⚙ abre o campo no cabecalho", (await j.ev(`return !!document.querySelector('.pastaTopo input._rename')`)) === true)
    await tecla(j, "Escape")
    await j.ev(`S.activeRename.set(null); document.activeElement?.blur?.(); await esp(300); return 1`)

    // E6: Apagar categoria: confirmar; a categoria some e as midias vao para a raiz; Ctrl+Z repoe
    const membrosE = await j.ev(`return Object.entries(get(S.media)).filter(([,m])=>(m.tags||[]).includes(${JSON.stringify(catE)})).map(([c])=>c)`)
    await botaoDireito(linhaDaCat)
    await clicarItem("Apagar categoria…")
    await esperar(500)
    const sim = await localizar(j, `[...document.querySelectorAll('.popup button, [class*=popup] button')].find(b=>/^(Sim|Yes)$/i.test(b.innerText.trim()))`)
    if (sim.ok) await clicarEm(j, sim.x, sim.y)
    await esperar(800)
    const e6 = await j.ev(`const L=await import(U("utils/aliancaBibliotecaMidiaLogica")); const raiz=L.caminhosDaRaiz(get(S.media), get(S.mediaTags)); return {existe:!!get(S.mediaTags)[${JSON.stringify(catE)}], naRaiz:${JSON.stringify(membrosE)}.every(c=>raiz.includes(c))}`)
    ok("E6 apagar com confirmacao: a categoria some e as midias vao para a raiz", sim.ok && !e6.existe && e6.naRaiz, JSON.stringify({ sim, e6 }))
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "z", { ctrl: true })
    await esperar(800)
    ok("E6 Ctrl+Z repoe a categoria", !!(await tagE()), "")

    // E8 (leva 46): no Mostrar o menu e o mesmo do Editar; so abrir nao muda nada
    await j.ev(`MODO("culto"); await esp(600); return 1`)
    const tagsAntes = await j.ev(`return JSON.stringify(get(S.mediaTags))`)
    await botaoDireito(linhaDaCat)
    const e8 = await j.ev(`const m=document.querySelector('.contextMenu'); return m ? [...m.querySelectorAll('[role=menuitem]')].map(e=>e.innerText.trim()) : null`)
    ok("E8 no Mostrar o menu tem Renomear, Ao terminar, Camada e Apagar categoria", ["Renomear", "Ao terminar", "Camada", "Apagar categoria…"].every((n) => (e8 || []).some((x) => x.startsWith(n))), JSON.stringify(e8))
    ok("E8 abrir o menu nao muda mediaTags", (await j.ev(`return JSON.stringify(get(S.mediaTags))`)) === tagsAntes)
    await fechar()

    // E9: categoria nova pelo ＋ (a mesma porta do ＋ da arvore/barra): o nome do cabecalho nasce em edicao
    const e9 = await j.ev(`
      MODO("preparar"); await esp(500)
      const P=await import(U("utils/aliancaPastasMidia")); const id=P.criarPasta()
      S.drawerTabsData.update(a=>{a.media={...(a.media||{}),activeSubTab:"pasta:"+id};return a}); await esp(900)
      const r={id, campo:!!document.querySelector('.pastaTopo input._rename')}
      S.activeRename.set(null); await esp(200)
      const H=await import(U("components/helpers/history")); H.undo(); await esp(400)
      return {...r, desfeito:!get(S.mediaTags)[id]}`)
    ok("E9 categoria nova nasce com o nome do cabecalho em edicao", e9.campo, JSON.stringify(e9))

    // ---- E2 ("aprovo", 27/nov): ajuste na tela proprio numa FOTO ----
    const foto1 = await j.ev(`return Object.keys(get(S.media)).find(p=>/\.(png|jpe?g|webp)$/i.test(p)) || ""`)
    if (foto1) {
        const antes = await j.ev(`return get(S.media)[${JSON.stringify(foto1)}]?.fit || ""`)
        await j.ev(`MODO("preparar"); await esp(500); const mc=await import(U("components/context/menuClick")); mc.menuClick("alianca_ajuste", true, {id:"cover"}, null, null, {id:"media", data:[{path:${JSON.stringify(foto1)}}]}); await esp(600); return 1`)
        const depois = await j.ev(`return get(S.media)[${JSON.stringify(foto1)}]?.fit || ""`)
        ok("E2 ajuste proprio grava numa foto", depois === "cover", "antes=" + antes + " depois=" + depois)
        await j.ev(`const mc=await import(U("components/context/menuClick")); mc.menuClick("alianca_ajuste", true, {id:"seguir"}, null, null, {id:"media", data:[{path:${JSON.stringify(foto1)}}]}); await esp(400); MODO("culto"); await esp(500); return 1`)
        const volta = await j.ev(`return get(S.media)[${JSON.stringify(foto1)}]?.fit || ""`)
        ok("E2 'Seguir a pasta' tira o ajuste da foto", volta === "", volta)
    } else console.log("     (sem foto no perfil para E2)")

    // ---- F: roteiro sem o vao de 36 px (sem aviso do Sirvo) ----
    const vao = await j.ev(`return document.querySelectorAll('.avisoLugar').length`)
    ok("F sem o lugar vazio do aviso do Sirvo", vao === 0, "avisoLugar=" + vao)

    await foto("g-mostrar")
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await limpar().catch(() => {})
    if (bibliaAntes) await j.ev(`S.drawerTabsData.update(a=>{a.scripture={...(a.scripture||{}), activeSubTab:${JSON.stringify(bibliaAntes)}}; return a}); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT21: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT21: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
