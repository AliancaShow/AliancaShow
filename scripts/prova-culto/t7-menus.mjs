// Fatia 6 (botao direito da biblioteca e do roteiro; clique simples so seleciona, EXCETO midia: cabine 18/nov B1): fumaca com cliques e teclas REAIS (nunca force) contra o Show de dev
// (CDP, FS_CDP_PORTA) e prints 1920x1080.
//   node scripts/prova-culto/t7-menus.mjs <pasta-de-prints>
//   A. clique simples em Mostrar so seleciona: show, efeito/sobreposicao, versiculo -> zero escritas em outputs, nada no ar. MIDIA (B1): vai ao ar com um clique
//   B. duplo clique nao dispara 2x: na biblioteca e no roteiro (zero escritas, o roteiro nao muda)
//   C. botao direito numa linha de show: Editar / ＋ roteiro / Mostrar agora, sem "Busca rapida"; Mostrar agora vai ao ar SEM pôr no roteiro; repetido < 400 ms conta 1x (leva K: linhas de 28 px, texto na mesma coluna, sem icone, submenu alinhado)
//   D. botao direito numa midia (sem Mostrar agora, A11) e num efeito (Mostrar agora poe no ar, o roteiro nao muda); saida travada recusa
//   E. botao direito num item do roteiro: Editar, Mostrar agora, Mover, Tirar do roteiro
//   F. botao direito num bloco: Editar titulo (cursor no titulo), Mover, Novo bloco, Tirar
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla, BIB_RAIZ } from "./lib.mjs"

const saida = process.argv[2] || "prints-v2-6"
mkdirSync(saida, { recursive: true })
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
const dom = (expr) => j.ev(`return ${expr}`)
async function print(nome) {
    await esperar(600)
    const d = await j.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } })
    writeFileSync(join(saida, nome + ".png"), Buffer.from(d.result.data, "base64"))
    console.log("print", nome)
}
async function direito(x, y) {
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
    await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 })
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 })
    await esperar(400)
}
const menu = () => dom(`(()=>{const m=document.querySelector('.contextMenu'); return m? m.innerText.split(String.fromCharCode(10)).map(s=>s.trim()).filter(Boolean):null})()`)
// leva K: medidas das linhas visiveis do menu aberto (altura, coluna do texto, icones visiveis fora o chevron e o check, cor e peso)
const linhasDoMenu = () => dom(`(()=>{const m=document.querySelector('.contextMenu'); if(!m) return null; return [...m.querySelectorAll(':scope > div[role=menuitem], :scope > .group > div[role=menuitem]')].filter(r=>getComputedStyle(r).display!=='none').map(r=>{const t=r.matches('.item')? r.querySelector('.left') : r.querySelector('span.item > p'); const g=document.createRange(); g.selectNodeContents(t); const q=[...g.getClientRects()].find(x=>x.width>0); const icones=[...r.querySelectorAll('svg')].filter(s=>!s.closest('.submenu') && !s.closest('.right') && !(s.getAttribute('style')||'').includes('min-width: 0.7rem') && s.getBoundingClientRect().width>0).length; const b=r.getBoundingClientRect(); return {txt:t.innerText.trim(), h:Math.round(b.height), rowLeft:Math.round(b.left), left:q?Math.round(q.left):null, icones, cor:getComputedStyle(r).color, peso:getComputedStyle(r).fontWeight}})})()`)
async function itemDoMenu(texto) {
    const a = await localizar(j, `[...document.querySelectorAll('.contextMenu > div')].find(d=>d.innerText.includes(${JSON.stringify(texto)}))`)
    if (!a.ok) throw new Error("item do menu nao achado: " + texto + " :: " + a.motivo)
    return a
}
async function clicarItem(texto) {
    const a = await itemDoMenu(texto)
    await clicarEm(j, a.x, a.y)
    await esperar(500)
}
async function fecharMenu() {
    await j.ev(`S.contextActive.set(false); return 1`)
    await esperar(200)
}
const escritas = () => dom(`window.__n`)
const mudancas = () => dom(`window.__m`)
const noAr = () => dom(`(()=>{const o=get(S.outputs); return Object.values(o).map(x=>({s:x.out?.slide?.id||null,b:x.out?.background?.path||x.out?.background?.id||null,e:(x.out?.effects||[]).length||0,ov:(x.out?.overlays||[]).length||0}))})()`)
const algoNoAr = async () => (await noAr()).some((x) => x.s || x.b || x.e || x.ov)
const limpar = () =>
    j.ev(`S.contextActive.set(false); S.outLocked.set(false); S.activePopup.set(null); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); S.outputCache.set(null); await esp(300); window.__n=0; window.__m=0; return 1`)
const projeto = () => dom(`get(S.projects)[get(S.activeProject)].shows.map(s=>(s.type||"show")+":"+s.id+":"+(s.name||"")).join("|")`)
const tamanho = () => dom(`get(S.projects)[get(S.activeProject)].shows.length`)
async function noDaArvore(nome) {
    // leva J: Shows, Midia e Biblia viraram abas fixas da biblioteca (data-aba); Entradas, Audio e Online moram na arvore da aba Midia;
    // o resto (Sobreposicoes, Modelos...) na arvore da aba Ferramentas
    const RAIZ = { Shows: "shows", Mídia: "media", Bíblia: "scripture" }[nome]
    const ABA = RAIZ || { Entradas: "media", Áudio: "media", Online: "media" }[nome] || "ferramentas"
    const aba = await localizar(j, `document.querySelector('[data-acao=biblioteca-abas] [data-aba=${ABA}]')`)
    if (aba.ok) {
        await clicarEm(j, aba.x, aba.y)
        await esperar(900)
        if (RAIZ) return
    }
    await j.ev(`let e=document.querySelector('[data-acao=arvore]'); while(e){ if(e.scrollTop) e.scrollTop=0; e=e.parentElement } await esp(200); return 1`)
    const buscar = () => localizar(j, `[...document.querySelectorAll('[data-acao=arvore] button')].find(b=>b.innerText.split(String.fromCharCode(10)).join(' ').includes(${JSON.stringify(nome)}))`)
    let a = await buscar()
    // C6 (cabine 18/nov, contrato mudou): Modelos, Funcoes, Calendario e Sobreposicoes moram dentro de Ferramentas: abre a raiz antes
    if (!a.ok) {
        const raiz = await localizar(j, `document.querySelector('[data-acao=arvore] [data-no=ferramentas]')`)
        if (raiz.ok) {
            await clicarEm(j, raiz.x, raiz.y)
            await esperar(700)
            a = await buscar()
        }
    }
    if (!a.ok) throw new Error("no da arvore nao achado: " + nome)
    await clicarEm(j, a.x, a.y)
    await esperar(900)
}

try {
    await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    await j.ev(`S.contextActive.set(false); S.outLocked.set(false); T.trocarTela("show","segmentado"); S.activeProject.set("f3");
const {loadShows}=await import(U("components/helpers/setShow")); const p=get(S.projects).f3.shows.find(s=>(s.type===undefined||s.type==="show")); await loadShows([p.id]);
S.activeShow.set({id:p.id,index:0,type:"show"}); S.activeDrawerTab.set("shows"); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); S.outputCache.set(null)
window.__n=0; window.__m=0; window.__sig=''; S.outputs.subscribe((o)=>{window.__n++; const g=JSON.stringify(Object.values(o).map(x=>x.out||{})); if(g!==window.__sig){window.__sig=g; window.__m++}}); await esp(1200); window.__n=0; window.__m=0; return 1`)
    const tam0 = await tamanho()
    await print("00-inicio")

    // ---------- A: clique simples so seleciona (a midia, B1, vai ao ar)
    let escritasUmClique = 0
    { const a = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[3]`)
      const id = await dom(`document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[3].dataset.show`)
      await clicarEm(j, a.x, a.y); await esperar(700)
      ok("A1 clique numa linha de show: abre no centro (previa) e zero escritas em outputs", (await dom(`get(S.activeShow)?.id`)) === id && (await escritas()) === 0, `n=${await escritas()}`)
      ok("A1b nada foi ao ar", !(await algoNoAr())) }
    await noDaArvore("Mídia")
    // cabine-5: a raiz da Midia e a biblioteca; poe f1/v1 nela
    await j.ev(`${BIB_RAIZ} return 1`); await esperar(1200)
    { const a = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#media_card"]')`)
      await j.ev(`window.__n=0; return 1`)
      await clicarEm(j, a.x, a.y); await esperar(900)
      escritasUmClique = await escritas()
      ok("A2 (B1) clique simples num cartao de midia: vai ao ar", escritasUmClique >= 1 && (await noAr()).some((x) => x.b), `n=${escritasUmClique} ${JSON.stringify(await noAr())}`)
      ok("A2b o roteiro nao ganhou item (o clique so manda ao ar)", (await tamanho()) === tam0)
      await limpar() }
    await noDaArvore("Sobreposições")
    { const a = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#effect_card"]')`)
      await clicarEm(j, a.x, a.y); await esperar(900)
      ok("A3 clique num efeito: zero escritas em outputs e nada no ar", (await escritas()) === 0 && !(await algoNoAr()), `n=${await escritas()}`) }
    await noDaArvore("Bíblia")
    { const v = await localizar(j, `document.querySelector('[data-regiao=biblioteca] .verse')`)
      if (v.ok) { await clicarEm(j, v.x, v.y); await esperar(900) }
      ok("A4 clique num versiculo: zero escritas em outputs e nada no ar", v.ok && (await escritas()) === 0 && !(await algoNoAr()), `n=${await escritas()}`) }

    // ---------- B: duplo clique
    await noDaArvore("Mídia")
    { const a = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#media_card"]')`)
      await limpar()
      await clicarEm(j, a.x, a.y, 1); await clicarEm(j, a.x, a.y, 2); await esperar(900)
      ok("B1 (B1) duplo clique num cartao de midia vai ao ar UMA vez (mesma contagem de escritas de um clique) e o roteiro nao ganhou item", (await escritas()) === escritasUmClique && (await noAr()).some((x) => x.b) && (await tamanho()) === tam0, `n=${await escritas()} (um clique: ${escritasUmClique}) tam=${await tamanho()}`)
      await limpar() }
    await noDaArvore("Shows")
    { const a = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[4]`)
      await clicarEm(j, a.x, a.y, 1); await clicarEm(j, a.x, a.y, 2); await esperar(900)
      ok("B2 duplo clique numa linha de show: zero escritas e o roteiro nao mudou", (await escritas()) === 0 && (await tamanho()) === tam0, `n=${await escritas()}`) }
    { const a = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[1]`)
      await clicarEm(j, a.x, a.y, 1); await clicarEm(j, a.x, a.y, 2); await esperar(900)
      ok("B3 duplo clique num item do roteiro: zero escritas e o roteiro nao mudou", (await escritas()) === 0 && (await tamanho()) === tam0, `n=${await escritas()}`) }

    // ---------- C: botao direito numa linha de show
    await limpar()
    const idLinha = await dom(`document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[5].dataset.show`)
    { const a = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[5]`)
      await direito(a.x, a.y)
      const m = await menu()
      ok("C1 o menu da linha de show tem Editar, ＋ roteiro e Mostrar agora, e o titulo", !!m && m.includes("Editar") && m.some((t) => t.includes("Adicionar ao roteiro")) && m.includes("Mostrar agora"), JSON.stringify(m))
      ok("C2 sem o item antigo \"Busca rápida\" do FreeShow", !!m && !m.some((t) => /busca/i.test(t)))
      // leva K (menus, opcao A): linhas de 28 px, o texto de todas na mesma coluna (inclusive a linha de submenu), nenhum icone visivel, nada vermelho
      { const l = await linhasDoMenu()
        ok("C1b linhas de 28 px", !!l && l.length >= 4 && l.every((x) => x.h === 28), JSON.stringify(l))
        ok("C1c o texto de todas as linhas comeca na mesma coluna (8 px de padding), com a de submenu", !!l && new Set(l.map((x) => x.left)).size === 1 && l.every((x) => x.left - x.rowLeft === 8), JSON.stringify(l?.map((x) => [x.txt, x.left, x.rowLeft])))
        ok("C1d nenhum icone visivel nas linhas (fica so o chevron do submenu)", !!l && l.every((x) => x.icones === 0), JSON.stringify(l?.map((x) => [x.txt, x.icones])))
        ok("C1e Mostrar agora sem vermelho (#f21a27) e peso 400", !!l && l.some((x) => x.txt === "Mostrar agora" && x.cor !== "rgb(242, 26, 39)" && x.peso === "400"), JSON.stringify(l?.map((x) => [x.txt, x.cor, x.peso]))) }
      // a linha de submenu (com culto aberto): o submenu abre 4 px ao lado, com a 1a linha na altura da linha-mae
      { const sub = await dom(`!!document.querySelector('.contextMenu > div.item[role=menuitem]')`)
        if (!sub) ok("C1f sem culto: Adicionar ao roteiro e item simples (sem submenu para medir)", true)
        else {
          const r = await localizar(j, `document.querySelector('.contextMenu > div.item[role=menuitem]')`)
          await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y })
          await esperar(600)
          const g = await dom(`(()=>{const m=document.querySelector('.contextMenu'), pai=m.querySelector(':scope > div.item[role=menuitem]'), s=pai.querySelector('.submenu'); if(!s) return null; const l1=[...s.querySelectorAll(':scope > div[role=menuitem]')].find(d=>getComputedStyle(d).display!=='none'); const a=pai.getBoundingClientRect(), b=s.getBoundingClientRect(), c=m.getBoundingClientRect(), d=l1?.getBoundingClientRect(); return {paiTopo:Math.round(a.top), linha1Topo:d?Math.round(d.top):null, linha1H:d?Math.round(d.height):null, vao:Math.round(b.left-c.right), fundoPai:getComputedStyle(pai).backgroundColor}})()`)
          ok("C1f submenu: 1a linha na altura da linha-mae, 4 px ao lado, 28 px, a mae com hover", !!g && Math.abs(g.linha1Topo - g.paiTopo) <= 1 && Math.abs(g.vao - 4) <= 1 && g.linha1H === 28 && g.fundoPai !== "rgba(0, 0, 0, 0)", JSON.stringify(g))
          await print("01b-menu-show-submenu")
          await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x - 60, y: r.y - 40 })
          await esperar(400)
        } }
      await print("01-menu-show")
      await clicarItem("Mostrar agora")
      const n1 = await escritas()
      const ar = await noAr()
      ok("C3 Mostrar agora: o show foi ao ar", ar.some((x) => x.s === idLinha), JSON.stringify(ar))
      ok("C4 e o roteiro nao mudou", (await tamanho()) === tam0)
      ok("C5 uma ida ao ar: o que esta no ar mudou uma vez", (await mudancas()) === 1, `n=${n1} mudancas=${await mudancas()}`)
      // duplo clique no item do menu: o primeiro fecha o menu e vai ao ar; o segundo cai na linha de baixo (so seleciona) e o telao recebe UMA ida
      await limpar()
      await direito(a.x, a.y)
      { const it = await itemDoMenu("Mostrar agora")
        await clicarEm(j, it.x, it.y, 1)
        await clicarEm(j, it.x, it.y, 2)
        await esperar(700) }
      ok("C6 duplo clique em Mostrar agora: uma ida ao ar so", (await mudancas()) === 1 && !(await dom(`!!document.querySelector('.contextMenu')`)), `mudancas=${await mudancas()} n=${await escritas()}`)
    }
    await limpar()
    { const a = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[6]`)
      const idx = await dom(`document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[6].dataset.show`)
      await direito(a.x, a.y)
      await clicarItem("Adicionar ao roteiro")
      // leva J: com culto aberto, "Adicionar ao roteiro" abre o submenu de blocos; a ULTIMA opcao (o ultimo bloco, ou "No roteiro" sem blocos) poe no fim
      const sub = await dom(`[...document.querySelectorAll('.contextMenu .submenu div[role=menuitem]')].filter(d=>getComputedStyle(d).display!=='none').map(d=>d.innerText.trim())`)
      if (sub && sub.length) {
        const v = await localizar(j, `[...document.querySelectorAll('.contextMenu .submenu div[role=menuitem]')].filter(d=>getComputedStyle(d).display!=='none').slice(-1)[0]`)
        ok("C7a o submenu de blocos abriu (" + sub.join(" / ") + ")", v.ok, v.motivo)
        await clicarEm(j, v.x, v.y)
        await esperar(700)
      }
      ok("C7 ＋ roteiro poe no fim do roteiro e nao vai ao ar", (await tamanho()) === tam0 + 1 && (await dom(`get(S.projects)[get(S.activeProject)].shows.slice(-1)[0].id`)) === idx && (await escritas()) === 0, `tam=${await tamanho()} n=${await escritas()}`)
    }

    { const a = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .linha[data-show]')[2]`)
      await direito(a.x, a.y)
      await clicarItem("Editar")
      ok("C8 Editar abre o show em Editar (so o gesto troca a tela)", (await dom(`get(T.tela)`)) === "editar" && (await escritas()) === 0)
      await j.ev(`T.trocarTela("show","segmentado"); await esp(900); return 1`) }
    await limpar()
    // leva K, revisao do Andre (15/dez): os botoes GROUP_* (Editar e Deletar slide no menu do slide) sao linhas comuns de 28 px, sem icone, com o atalho a direita
    { const sl = await localizar(j, `document.querySelector('.slide')`)
      await direito(sl.x, sl.y)
      const l = await linhasDoMenu()
      const txt = (l || []).map((x) => x.txt)
      ok("C9 o menu do slide tem Editar no topo e Deletar slide no fim, como linhas", txt[0] === "Editar" && txt[txt.length - 1] === "Deletar slide", JSON.stringify(txt))
      ok("C9b todas as linhas (com as do grupo) tem 28 px, o texto a 8 px e nenhum icone", !!l && l.length >= 6 && l.every((x) => x.h === 28 && x.left - x.rowLeft === 8 && x.icones === 0), JSON.stringify(l?.map((x) => [x.txt, x.h, x.left - x.rowLeft, x.icones])))
      const ed = l?.find((x) => x.txt === "Editar"), del = l?.find((x) => x.txt === "Deletar slide")
      ok("C9c Deletar slide (o Ctrl+Z desfaz) na cor normal do texto, peso 400, como Editar", !!ed && !!del && del.cor === ed.cor && del.peso === "400", JSON.stringify({ ed, del }))
      ok("C9d a caixa do grupo nao e mais fila de botoes (uma linha por item)", await dom(`[...document.querySelectorAll('.contextMenu > .group')].every(g=>getComputedStyle(g).display==='block')`))
      await fecharMenu() }

    // ---------- D: midia, efeito, versiculo; saida travada
    await noDaArvore("Mídia")
    { const a = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#media_card"]')`)
      await direito(a.x, a.y)
      const m = await menu()
      ok("D1 o menu da midia tem ＋ roteiro, sem a previa antiga e SEM o Mostrar agora (A11: o clique e o ▶ ja mandam ao ar)", !!m && m.some((t) => t.includes("Adicionar ao roteiro")) && !m.some((t) => t.startsWith("Mostrar agora")) && !m.some((t) => /^Pré-visualizar|^Preview/i.test(t)), JSON.stringify(m))
      await print("02-menu-midia")
      await fecharMenu()
      await limpar()
      // B1: o clique manda ao ar; com a saida travada recusa e nada vai ao ar
      const tam = await tamanho()
      await clicarEm(j, a.x, a.y); await esperar(900)
      const ar = await noAr()
      ok("D2 clique na midia: foi ao fundo da saida e o roteiro nao mudou", ar.some((x) => x.b) && (await tamanho()) === tam, JSON.stringify(ar))
      // o clique no cartao que JA esta no ar o tira (passada a trava de 800 ms): o comportamento antigo do cartao, nao e um segundo disparo
      await esperar(900)
      // revisao do PR #40 (achado 13): o D2c nao pode passar com um no-op. Se a midia e video, o 2o clique tem de REINICIAR de verdade (tempo medido antes e depois)
      const caminhoD2 = ar.find((x) => x.b)?.b || ""
      const ehVideoD2 = caminhoD2.endsWith(".mp4")
      if (ehVideoD2) await j.ev(`const V=await import(U("components/media/video/videoPlayer")); V.VideoPlayer.seekTo(${JSON.stringify(caminhoD2)},"default",1.6); await esp(150); return 1`)
      const antesD2 = ehVideoD2 ? await j.ev(`const V=await import(U("components/media/video/videoPlayer")); const x=V.VideoPlayer.getAudio(${JSON.stringify(caminhoD2)},"default"); return x ? x.currentTime : -1`) : null
      await clicarEm(j, a.x, a.y); await esperar(900)
      // C1 (cabine 18/nov, contrato mudou): o 2o clique (depois da trava) no que JA esta no ar REINICIA o video; nunca o tira do ar
      ok("D2c segundo clique (depois da trava) no cartao que esta no ar NAO o tira do ar (reinicia)", (await noAr()).some((x) => x.b))
      if (ehVideoD2) {
          const depoisD2 = await j.ev(`const V=await import(U("components/media/video/videoPlayer")); const x=V.VideoPlayer.getAudio(${JSON.stringify(caminhoD2)},"default"); return x ? x.currentTime : -1`)
          ok("D2c o video REINICIOU de verdade (nao foi um no-op): tempo antes >= 1,5 s, depois < 1,2 s", antesD2 >= 1.5 && depoisD2 >= 0 && depoisD2 < 1.2, JSON.stringify({ antesD2, depoisD2 }))
      }
      await limpar()
      await j.ev(`S.outLocked.set(true); return 1`)
      await clicarEm(j, a.x, a.y); await esperar(700)
      ok("D3 saida travada: o clique recusa e nada vai ao ar", !(await algoNoAr()) && (await escritas()) === 0)
      await j.ev(`S.outLocked.set(false); return 1`)
      await limpar()
      // o icone do cartao (a estrela de favorito) so tira o favorito: nao manda a midia ao ar (iconClicked)
      const caminho = ar.find((x) => x.b)?.b
      await j.ev(`S.media.update(a=>{a[${JSON.stringify(caminho)}]={...(a[${JSON.stringify(caminho)}]||{}),favourite:true}; return a}); await esp(700); return 1`)
      const est = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#media_card"] .icons button')`)
      if (est.ok) {
        await clicarEm(j, est.x, est.y); await esperar(700)
        const fav = await dom(`!!get(S.media)[${JSON.stringify(caminho)}]?.favourite`)
        ok("D2b clique no icone de favorito do cartao: tira o favorito e a midia NAO vai ao ar", !fav && !(await algoNoAr()), JSON.stringify({ fav, ar: await noAr() }))
      } else ok("D2b o cartao tem o icone de favorito", false, est.motivo)
      await j.ev(`S.media.update(a=>{a[${JSON.stringify(caminho)}]={...a[${JSON.stringify(caminho)}],favourite:false}; return a}); await esp(300); return 1`)
      await limpar() }
    await noDaArvore("Sobreposições")
    // leva J (revisao B6): o menu do efeito troca o "Mostrar agora" pelo "Adicionar ao roteiro" (com o bloco); ir ao ar e o ▶ do cartao
    // a sub-aba da arvore fica gravada (o D4b abaixo deixa em "Tudo", que so mostra sobreposicoes): abre "Efeitos"
    { const ef = await localizar(j, `[...document.querySelectorAll('[data-acao=arvore] button')].find(b=>b.innerText.split(String.fromCharCode(10))[0].trim()==="Efeitos")`)
      if (ef.ok) { await clicarEm(j, ef.x, ef.y); await esperar(900) } }
    { const a = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#effect_card"]')`)
      const idEf = await dom(`(()=>{const c=document.querySelector('[data-regiao=biblioteca] [class*="#effect_card"]'); return c?.closest('[data-id]')?.dataset.id || c?.dataset.id || null})()`)
      await direito(a.x, a.y)
      await print("03-menu-efeito")
      const m = await menu()
      ok("D4 o menu do efeito tem Adicionar ao roteiro e Editar, sem Mostrar agora (leva J, B6)", !!m && m.includes("Adicionar ao roteiro") && m.includes("Editar") && !m.includes("Mostrar agora"), JSON.stringify(m))
      // o ▶ do cartao manda o efeito ao ar
      await fecharMenu()
      const play = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#effect_card"] [data-acao=tocar-ao-ar]')`)
      if (play.ok) { await clicarEm(j, play.x, play.y); await esperar(800) }
      const ar = await noAr()
      ok("D4a o ▶ do efeito poe o efeito no ar", play.ok && ar.some((x) => x.e || x.ov), play.ok ? JSON.stringify(ar) : play.motivo)
      await limpar()
      // Adicionar ao roteiro -> ultimo bloco (ou "No roteiro"): o efeito entra no fim do roteiro e nada vai ao ar
      const n0 = await tamanho()
      await direito(a.x, a.y)
      await clicarItem("Adicionar ao roteiro")
      const v = await localizar(j, `[...document.querySelectorAll('.contextMenu .submenu div[role=menuitem]')].filter(d=>getComputedStyle(d).display!=='none').slice(-1)[0]`)
      if (v.ok) { await clicarEm(j, v.x, v.y); await esperar(700) }
      const ultimo = await dom(`get(S.projects)[get(S.activeProject)].shows.slice(-1)[0]?.type || null`)
      ok("D4c Adicionar ao roteiro no efeito: entra no fim do roteiro e nada vai ao ar", (await tamanho()) === n0 + 1 && ultimo === "effect" && !(await algoNoAr()) && (await escritas()) === 0, JSON.stringify({ n0, tam: await tamanho(), ultimo, idEf, sub: v.ok }))
      await limpar() }
    // achado 8: Ctrl+Enter na busca de Sobreposicoes manda a primeira ao ar (o PR lista Ctrl+Enter como caminho para o ar)
    { const nome = await dom(`(()=>{const o=Object.values(get(S.overlays)).find(x=>x.name&&x.name.length>3); return o?o.name:null})()`)
      // a sub-aba "Tudo" da arvore mostra as sobreposicoes (a "Efeitos" mostra so os efeitos)
      const tudo = await localizar(j, `[...document.querySelectorAll('[data-acao=arvore] button')].find(b=>b.innerText.split(String.fromCharCode(10))[0].trim()==="Tudo")`)
      if (tudo.ok) { await clicarEm(j, tudo.x, tudo.y); await esperar(700) }
      const campo = await localizar(j, `document.querySelector('.drawer_search')`)
      if (nome && campo.ok) {
        await clicarEm(j, campo.x, campo.y)
        await j.enviar("Input.insertText", { text: nome.slice(0, 4) })
        await esperar(500)
        await j.ev(`window.__n=0; window.__m=0; return 1`)
        await tecla(j, "Enter", { ctrl: true })
        await esperar(700)
        ok("D4b Ctrl+Enter na busca de Sobreposicoes manda a sobreposicao ao ar", (await noAr()).some((x) => x.ov) && (await escritas()) >= 1, JSON.stringify(await noAr()))
        await clicarEm(j, campo.x, campo.y)
        await tecla(j, "a", { ctrl: true })
        await tecla(j, "Backspace")
        await esperar(300)
      } else ok("D4b a busca e uma sobreposicao existem no perfil", false, `${nome} ${campo.motivo}`)
      await limpar() }
    await noDaArvore("Bíblia")
    { const v = await localizar(j, `document.querySelector('[data-regiao=biblioteca] .verse')`)
      if (v.ok) {
        await clicarEm(j, v.x, v.y); await esperar(600); await limpar()
        await direito(v.x, v.y)
        const m = await menu()
        ok("D5 o menu do versiculo tem Mostrar agora", !!m && m.some((t) => t.startsWith("Mostrar agora")), JSON.stringify(m))
        await clicarItem("Mostrar agora")
        await esperar(500)
        ok("D6 Mostrar agora num versiculo escreve em outputs (o texto vai ao ar)", (await escritas()) >= 1, `n=${await escritas()}`)
        // revisao da fatia 6, achado 1: com a Biblia JA no ar (o caso da leitura), Mostrar agora no versiculo seguinte tem que mandar o versiculo ao ar
        const v2 = await localizar(j, `document.querySelectorAll('[data-regiao=biblioteca] .verse')[2]`)
        await j.ev(`window.__n=0; window.__m=0; return 1`)
        await direito(v2.x, v2.y)
        await clicarItem("Mostrar agora")
        await esperar(700)
        ok("D7 versiculo A no ar: Mostrar agora no versiculo B manda o B ao ar (escreve em outputs)", (await escritas()) >= 1, `n=${await escritas()}`)
        // achado 7: com a Biblia no ar o botao "proximo" do rodape anda a selecao E atualiza o telao (como o Ctrl+seta)
        const prox = await localizar(j, `[...document.querySelectorAll('[data-regiao=biblioteca] button')].find(b=>/Arrow Right/.test((b.getAttribute("title")||"")+(b.getAttribute("data-title")||"")))`)
        if (prox.ok) {
          await j.ev(`window.__n=0; window.__m=0; return 1`)
          await clicarEm(j, prox.x, prox.y)
          await esperar(900)
          ok("D8 Biblia no ar: o botao proximo do rodape manda o versiculo seguinte ao telao", (await escritas()) >= 1, `n=${await escritas()}`)
        } else ok("D8 o botao proximo existe com a Biblia no ar", false, prox.motivo)
        await limpar()
      } else ok("D5 versiculo existe no perfil", false) }
    await noDaArvore("Shows")

    // ---------- E: item do roteiro
    await limpar()
    const antes = await projeto()
    { const a = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[1]`)
      await direito(a.x, a.y)
      const m = await menu()
      ok("E1 o menu do item do roteiro: Editar, Mostrar agora, Mover para cima/baixo, Tirar do roteiro", !!m && ["Editar", "Mostrar agora", "Mover para cima", "Mover para baixo", "Tirar do roteiro"].every((t) => m.some((x) => x.startsWith(t))), JSON.stringify(m))
      await print("04-menu-roteiro")
      await clicarItem("Mover para baixo")
      const depois = await projeto()
      ok("E2 Mover para baixo troca com o seguinte (uma entrada na lista)", depois !== antes && depois.split("|").length === antes.split("|").length)
      // o item que andou agora esta uma posicao abaixo: sobe de volta
      const b = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[2]`)
      await direito(b.x, b.y)
      await clicarItem("Mover para cima")
      ok("E3 Mover para cima desfaz", (await projeto()) === antes)
      const c = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[0]`)
      await direito(c.x, c.y)
      await clicarItem("Mostrar agora")
      ok("E4 Mostrar agora do item vai ao ar e o roteiro nao muda", (await algoNoAr()) && (await projeto()) === antes)
      // achado 11: Mostrar agora de um show do roteiro abre ESSE item no centro (o leiaute gravado nele), como o clique faz: o telao e a grade concordam
      ok("E4b Mostrar agora de um show do roteiro abre o item clicado no centro (indice 0)", (await dom(`get(S.activeShow)?.index`)) === 0, `index=${await dom(`get(S.activeShow)?.index`)}`)
      await limpar()
      const d = await localizar(j, `[...document.querySelectorAll('[data-acao=lista-roteiro] button.item')].slice(-1)[0]`)
      const nAntes = await tamanho()
      await direito(d.x, d.y)
      await clicarItem("Tirar do roteiro")
      ok("E5 Tirar do roteiro tira so o item clicado", (await tamanho()) === nAntes - 1)
      // revisao da fatia 6, achado 3: pela mesma porta do Delete (a linha "removido · N s" com Desfazer aparece e o Desfazer repoe o item)
      await esperar(300)
      ok("E5b Tirar do roteiro deixa a linha \"removido\" com Desfazer", await dom(`!!document.querySelector('[data-acao=lista-roteiro] .tirado .td')`))
      { const td = await localizar(j, `document.querySelector('[data-acao=lista-roteiro] .tirado .td')`)
        if (td.ok) { await clicarEm(j, td.x, td.y); await esperar(500) }
        ok("E5c Desfazer repoe o item no mesmo lugar", (await tamanho()) === nAntes && (await projeto()) === antes, `tam=${await tamanho()}`) }
      // André 30/nov ("tirar de verdade"): passado o prazo (5 s) a linha some e o item fica fora; o Ctrl+Z ainda o traz de volta
      { const e = await localizar(j, `[...document.querySelectorAll('[data-acao=lista-roteiro] button.item')].slice(-1)[0]`)
        await direito(e.x, e.y)
        await clicarItem("Tirar do roteiro")
        await esperar(5500)
        ok("E5d passado o prazo a linha \"removido\" some e o item continua fora", !(await dom(`!!document.querySelector('[data-acao=lista-roteiro] .tirado')`)) && (await tamanho()) === nAntes - 1, `tam=${await tamanho()}`)
        await tecla(j, "z", { ctrl: true })
        await esperar(500)
        ok("E5e Ctrl+Z depois do prazo repoe o item, sem linha \"removido\"", (await projeto()) === antes && !(await dom(`!!document.querySelector('[data-acao=lista-roteiro] .tirado')`)), `tam=${await tamanho()}`) }
    }

    // ---------- I: as portas da biblioteca que antes iam ao ar com o clique simples (revisao da fatia 6, achado 4): so selecionam; ir ao ar e o ▶ ou o Mostrar agora
    await limpar()
    await noDaArvore("Mídia")
    await noDaArvore("Entradas")
    { const t = await localizar(j, `[...document.querySelectorAll('[data-regiao=biblioteca] button')].find(b=>b.innerText.split(String.fromCharCode(10))[0].trim()==="Telas")`)
      if (t.ok) { await clicarEm(j, t.x, t.y); await esperar(1500) } }
    // a 1a Tela pode ser a propria janela do AliancaShow (.cabine: recusa de proposito, "mostraria a si mesma sem fim"); testa a 1a que nao e
    const TELA = `[...document.querySelectorAll('[data-regiao=biblioteca] [class*="#screen_card"]')].find(c=>!c.querySelector('.cabine'))`
    { const tela = await localizar(j, TELA)
      if (tela.ok) {
        await clicarEm(j, tela.x, tela.y); await esperar(700)
        ok("I1 clique simples numa Tela (Entradas): zero escritas em outputs e nada no ar", (await escritas()) === 0 && !(await algoNoAr()), `n=${await escritas()}`)
        await clicarEm(j, tela.x, tela.y, 1); await clicarEm(j, tela.x, tela.y, 2); await esperar(700)
        ok("I2 duplo clique numa Tela: nada no ar", (await escritas()) === 0 && !(await algoNoAr()))
        const play = await localizar(j, `(${TELA})?.querySelector('[data-acao=tocar-ao-ar]')`)
        if (play.ok) {
          await clicarEm(j, play.x, play.y); await esperar(800)
          ok("I3 o ▶ da Tela manda a tela ao fundo da saida", await algoNoAr(), JSON.stringify(await noAr()))
          await limpar()
        } else ok("I3 a Tela tem o ▶", false, play.motivo)
        await direito(tela.x, tela.y)
        await clicarItem("Mostrar agora")
        await esperar(800)
        ok("I4 Mostrar agora (botao direito) manda a Tela ao ar", await algoNoAr(), JSON.stringify(await noAr()))
        await limpar()
      } else ok("I1 ha uma Tela para testar (Mídia > Entradas > Telas)", false, tela.motivo) }
    // as cameras (Cameras/Cam estao no fecho da saida: o ▶ entra por tocavelLista)
    { const c = await localizar(j, `[...document.querySelectorAll('[data-regiao=biblioteca] button')].find(b=>b.innerText.split(String.fromCharCode(10))[0].trim()==="Câmeras")`)
      if (c.ok) { await clicarEm(j, c.x, c.y); await esperar(1500) }
      const cam = await localizar(j, `document.querySelector('[data-regiao=biblioteca] [class*="#camera_card"]')`)
      if (cam.ok) {
        await clicarEm(j, cam.x, cam.y); await esperar(700)
        ok("I5 clique simples numa Camera: zero escritas em outputs e nada no ar", (await escritas()) === 0 && !(await algoNoAr()), `n=${await escritas()}`)
        ok("I6 a Camera tem o ▶ (entra por tocavelLista)", await dom(`!!document.querySelector('[data-regiao=biblioteca] [class*="#camera_card"] [data-acao=tocar-ao-ar]')`))
      } else ok("I5 ha uma Camera no perfil", false, cam.motivo) }
    await noDaArvore("Shows")

    // ---------- G: o 2o toque do duplo clique nao atravessa o menu (revisao da fatia 6, achado 2)
    await limpar()
    await j.ev(`window.__vazou=0; if(!window.__vazouLigado){ window.__vazouLigado=1; document.addEventListener("click",(e)=>{ if(!e.target.closest(".contextMenu")) window.__vazou++ }) } return 1`)
    for (const [rotulo, pausa] of [["120 ms (duplo clique de gente: o menu ja fechou)", 120], ["0 ms (o menu ainda esta no fade)", 0]]) {
      const a = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[1]`)
      const antesG = await projeto()
      await j.ev(`window.__vazou=0; return 1`)
      await direito(a.x, a.y)
      const it = await itemDoMenu("Mover para baixo")
      await clicarEm(j, it.x, it.y, 1)
      if (pausa) await esperar(pausa)
      await clicarEm(j, it.x, it.y, 2)
      await esperar(500)
      ok(`G1 duplo clique (${rotulo}): o 2o toque nao cai no que estava embaixo`, (await dom(`window.__vazou`)) === 0 && (await escritas()) === 0, `vazou=${await dom(`window.__vazou`)} n=${await escritas()}`)
      // um unico "Mover para cima" desfaz: so houve UM mover
      const b = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[2]`)
      await direito(b.x, b.y)
      await clicarItem("Mover para cima")
      ok(`G2 duplo clique (${rotulo}): a acao rodou uma vez so`, (await projeto()) === antesG)
      await limpar()
    }
    // passado o anteparo o ponto volta a ser do que esta embaixo (nao e uma area morta)
    { const a = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[1]`)
      await j.ev(`window.__vazou=0; return 1`)
      await direito(a.x, a.y)
      const it = await itemDoMenu("Editar")
      await clicarEm(j, it.x, it.y, 1)
      await esperar(500)
      await clicarEm(j, it.x, it.y, 1)
      await esperar(300)
      ok("G3 depois do anteparo o clique no mesmo ponto chega ao que esta embaixo", (await dom(`window.__vazou`)) >= 1, `vazou=${await dom(`window.__vazou`)}`)
      await j.ev(`T.trocarTela("show","segmentado"); await esp(600); return 1`)
      await limpar() }

    // ---------- H: o roteiro mudou com o menu aberto (revisao da fatia 6, achado 5): recusa, nao age no item que passou a ocupar a posicao
    await limpar()
    { const a = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.item')[1]`)
      await j.ev(`window.__origH=JSON.parse(JSON.stringify(get(S.projects)[get(S.activeProject)].shows)); return 1`)
      await direito(a.x, a.y)
      // o Sirvo (ou outro PC) poe um item NA FRENTE com o menu aberto: a posicao 1 agora e outro item
      await j.ev(`S.projects.update(a=>{const p=a[get(S.activeProject)]; p.shows=[{...window.__origH[0]}, ...window.__origH]; return a}); await esp(600); return 1`)
      const depoisInsercao = await projeto()
      await clicarItem("Tirar do roteiro")
      ok("H1 roteiro mudou com o menu aberto: Tirar do roteiro recusa e nao tira o item que ocupa a posicao", (await projeto()) === depoisInsercao, `antes=${depoisInsercao.split("|").length} depois=${(await projeto()).split("|").length}`)
      await j.ev(`S.projects.update(a=>{a[get(S.activeProject)].shows=window.__origH; return a}); await esp(400); return 1`)
      await limpar() }

    // ---------- F: blocos (um projeto de blocos nossos: o do Sirvo e trancado e recusa)
    await j.ev(`const p=get(S.projects).f3; window.__orig=JSON.parse(JSON.stringify(p.shows)); const sh=window.__orig.filter(x=>(x.type||"show")==="show");
S.projects.update(a=>{a.f3.shows=[{id:"t7a",type:"section",name:"Louvor"},sh[0],sh[1],{id:"t7b",type:"section",name:"Palavra"},sh[2],{id:"t7c",type:"section",name:"Final"},sh[3]]; return a}); S.activeProject.set("f3"); await esp(900); return 1`)
    await limpar()
    const nomes = () => dom(`get(S.projects)[get(S.activeProject)].shows.filter(s=>s.type==="section").map(s=>s.name||s.id).join("|")`)
    { const a = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.bloco')[1]`)
      await direito(a.x, a.y)
      const m = await menu()
      ok("F1 o menu do bloco: Editar titulo, Mover, Novo bloco, Tirar", !!m && ["Editar título", "Mover para cima", "Mover para baixo", "Novo bloco", "Tirar do roteiro"].every((t) => m.some((x) => x.startsWith(t))), JSON.stringify(m))
      await print("05-menu-bloco")
      await clicarItem("Editar título")
      await esperar(600)
      ok("F2 Editar titulo abre o bloco no centro com o cursor no titulo", await dom(`document.activeElement?.tagName==="INPUT" && !!document.activeElement.closest("#sectionTitle")`))
      await j.ev(`document.activeElement.blur(); return 1`)
      const ordemAntes = await nomes()
      const b = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.bloco')[1]`)
      await direito(b.x, b.y)
      await clicarItem("Mover para cima")
      const ordemDepois = await nomes()
      ok("F3 Mover bloco para cima troca com o bloco de cima (com os itens dele)", ordemAntes === "Louvor|Palavra|Final" && ordemDepois === "Palavra|Louvor|Final", `${ordemAntes} -> ${ordemDepois}`)
      const n0 = await tamanho()
      const c = await localizar(j, `document.querySelectorAll('[data-acao=lista-roteiro] button.bloco')[0]`)
      await direito(c.x, c.y)
      await clicarItem("Novo bloco")
      await esperar(500)
      ok("F4 Novo bloco acrescenta uma secao logo depois do bloco clicado", (await tamanho()) === n0 + 1 && (await dom(`get(S.projects)[get(S.activeProject)].shows.filter(s=>s.type==="section").length`)) === 4)
      await j.ev(`S.projects.update(a=>{a.f3.shows=window.__orig; return a}); await esp(400); return 1`)
    }
    // o projeto do Sirvo (blocos trancados) recusa Editar titulo/Mover com um aviso
    await print("99-fim")
} catch (e) {
    console.log("ERRO", e.stack || e.message)
    falhas.push("erro: " + e.message)
} finally {
    // o projeto de blocos que o teste montou na memoria nunca fica: restaura o original mesmo se uma checagem lancou
    try {
        await j.ev("if (window.__orig) { S.projects.update(a=>{a.f3.shows=window.__orig; return a}); window.__orig=null } S.contextActive.set(false); S.outLocked.set(false); return 1")
    } catch {}
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
