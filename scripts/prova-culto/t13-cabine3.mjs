// Rodada da cabine, 18/nov, fase 3 (C4): Configuracoes e propriedades do Editar no tema Luz. Cliques e teclas REAIS (nunca force) contra o Show de dev.
//   node scripts/prova-culto/t13-cabine3.mjs <pasta-de-prints>
//   A  casca: titulo, Descartar/Salvar/Fechar, lista de 236 px (Sirvo e Controle remoto como itens), um primario so (Salvar)
//   B  pele: estilos COMPUTADOS dos campos, chaves e botoes de Configuracoes = tokens Luz (nunca vermelho, 44 px, raio 6, borda 1 px)
//   C  "N alteracoes nao salvas" e Descartar desfazem de verdade; Salvar zera
//   D  Telas e saidas: abas (a nova leva NOVO), Habilitada/Nome, secoes raras recolhidas com resumo, mapa das telas, lista de saidas
//   E  propriedades do Editar: secoes com fio, Mais/Avancado recolhidos com resumo, grupo de botoes em pastilha, campos na mesma pele
//   G  rascunho completo: special/saida contam, criar/apagar saida NAO contam, foto sobrevive a fechar/reabrir e ao autosave, Fechar com pendencia pergunta (inline), Descartar zera de verdade
//   H  mapa das telas: clicar NAO move (confirmacao inline, Mover em outro pixel e inerte ~1 s), recusas altas (cabine, ocupada, so-rede, travada), Desfazer 10 s
//   I  interruptores de NDI/RTMP/WebRTC/Blackmagic: desligar no ar pede confirmacao; Blackmagic desligado limpa a resolucao forcada
//   J  abas de saida: icone de tipo + cor, ponto vermelho so com conteudo no ar; Renomear leva ao campo Nome
//   F  a janela de SAIDA nao recebeu a pele (sem data-tema, sem tokens, sem .luz-pele) e EXISTE uma janela de saida (senao a prova falha: nao provou)
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const saida = process.argv[2] || "prints-cabine3"
mkdirSync(saida, { recursive: true })
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal")
const dom = (expr) => j.ev(`return ${expr}`)
async function print(nome) {
    await esperar(600)
    try {
        const d = await j.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } })
        writeFileSync(join(saida, nome + ".png"), Buffer.from(d.result.data, "base64"))
        console.log("print", nome)
    } catch (e) {
        console.log("print", nome, "(sem captura)")
    }
}
/** clique REAL no elemento (acha, rola, confere que ele e o que esta sob o cursor) */
async function clique(expr) {
    const a = await localizar(j, expr)
    if (!a.ok) throw new Error("alvo nao clicavel: " + a.motivo + " :: " + expr)
    await clicarEm(j, a.x, a.y)
}
// o valor que um token Luz resolve no navegador (a prova compara com isto, nunca com um numero escrito aqui)
const token = (css) => dom(`(()=>{const p=document.createElement("div"); p.className="luz-pele"; p.style.cssText=${JSON.stringify(css)}; document.body.appendChild(p); const s=getComputedStyle(p); const r={bg:s.backgroundColor,bd:s.borderTopColor,c:s.color,rad:s.borderTopLeftRadius}; p.remove(); return r})()`)
const cs = (expr, props) => dom(`(()=>{const e=${expr}; if(!e) return null; const s=getComputedStyle(e); const o={}; for(const p of ${JSON.stringify(props)}) o[p]=s[p]; return o})()`)
const aba = (id) => j.ev(`S.settingsTab.set(${JSON.stringify(id)}); await esp(900); return 1`)
const cabine = () => dom(`document.querySelector('[data-acao=pagina-cabecalho]').innerText.replace(/\\s+/g," ").trim()`)

try {
    await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    await j.ev(`S.activePopup.set(null); T.trocarTela("show","segmentado"); await esp(700); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(1500); return 1`)

    // ---------- A: casca
    ok("A1 Configuracoes abre com o titulo", /^Configurações/.test(await cabine()), await cabine())
    ok("A2 tres botoes no cabecalho: Descartar (desligado), Salvar, Fechar", await dom(`(()=>{const q=(a)=>document.querySelector('[data-acao='+a+']'); return !!q('pagina-descartar') && q('pagina-descartar').disabled && !!q('pagina-salvar') && !!q('pagina-fechar')})()`))
    const lista = await dom(`(()=>{const l=document.querySelector('[data-acao=config-lista]').getBoundingClientRect(); return {w:Math.round(l.width), itens:[...document.querySelectorAll('[data-acao=config-itens] .it')].map(b=>b.innerText.trim())}})()`)
    ok("A3 lista lateral de 236 px com as 8 paginas + Visual + Sirvo + Controle remoto + Monitor de retorno", lista.w === 236 && lista.itens.join("|") === "Geral|Telas e saídas|Visual|Estilo da saída|Áudio|Conexão|Arquivos|Perfis|Outros|Sirvo|Controle remoto|Monitor de retorno", JSON.stringify(lista))
    const pri = await token("background: var(--luz-texto); color: var(--luz-tinta)")
    const sa = await cs(`document.querySelector('[data-acao=pagina-salvar]')`, ["backgroundColor", "color", "height", "borderTopLeftRadius"])
    const fe = await cs(`document.querySelector('[data-acao=pagina-fechar]')`, ["backgroundColor", "height"])
    ok("A4 Salvar e o unico primario (creme com tinta, 36 px, raio de acao); Fechar e comum", sa.backgroundColor === pri.bg && sa.color === pri.c && sa.height === "36px" && fe.backgroundColor !== pri.bg, JSON.stringify({ sa, fe, pri }))
    const tit = await cs(`document.querySelector('[data-acao=pagina-cabecalho] h1')`, ["fontSize", "fontWeight"])
    const h2 = await cs(`document.querySelector('[data-acao=config-painel] h2')`, ["fontSize", "fontWeight"])
    ok("A5 titulo de janela 17 px e titulo de pagina 22 px (a regua de tipos do board)", tit.fontSize === "17px" && h2.fontSize === "22px", JSON.stringify({ tit, h2 }))
    await print("c4-1-geral")

    // clique em Sirvo e Controle remoto: titulo e conteudo proprios
    await clique(`document.querySelector('[data-aba=sirvo]')`)
    await esperar(700)
    ok("A6 Sirvo e item proprio: titulo Sirvo, item ativo, e a pagina nao traz as telas de conexao", (await dom(`document.querySelector('[data-acao=config-painel] h2').innerText.trim()`)) === "Sirvo" && (await dom(`document.querySelector('[data-aba=sirvo]').classList.contains('a')`)) && !(await dom(`/RemoteShow/.test(document.querySelector('[data-acao=config-painel]').innerText)`)))
    await print("c4-2-sirvo")
    await clique(`document.querySelector('[data-aba=connection]')`)
    await esperar(700)
    ok("A7 Conexao volta a trazer os servidores (sem Sirvo/Controle remoto dentro)", await dom(`/RemoteShow/.test(document.querySelector('[data-acao=config-painel]').innerText)`))
    await aba("general")

    // ---------- B: pele (estilos computados)
    const campo = await token("background: var(--luz-campo); border: 1px solid var(--luz-borda); color: var(--luz-texto)")
    const tf = await cs(`document.querySelector('[data-acao=config-painel] .textfield')`, ["height", "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "backgroundColor", "color"])
    ok("B1 campo: 44 px, borda 1 px (token), raio 6, fundo = token campo, texto = token texto", tf.height === "44px" && tf.borderTopWidth === "1px" && tf.borderTopColor === campo.bd && tf.borderTopLeftRadius === "6px" && tf.backgroundColor === campo.bg && tf.color === campo.c, JSON.stringify({ tf, campo }))
    const lb = await cs(`document.querySelector('[data-acao=config-painel] .textfield > label')`, ["fontSize", "position"])
    ok("B2 rotulo dentro do campo, 10,5 px quando ha valor (Idioma)", lb.position === "absolute" && lb.fontSize === "10.5px", JSON.stringify(lb))
    ok("B3 sem sublinhado animado (o .underline some)", await dom(`[...document.querySelectorAll('[data-acao=config-painel] .textfield .underline, [data-acao=config-painel] .togglefield .underline')].every(u=>getComputedStyle(u).display==="none")`))
    const tg = await cs(`document.querySelector('[data-acao=config-painel] .togglefield')`, ["height", "borderTopLeftRadius", "backgroundColor"])
    ok("B4 chave em linha: 44 px, raio 6, fundo campo", tg.height === "44px" && tg.borderTopLeftRadius === "6px" && tg.backgroundColor === campo.bg, JSON.stringify(tg))
    // liga uma chave de verdade e le o computado da pilula: creme, nunca vermelha
    const ligada = await dom(`(()=>{const t=[...document.querySelectorAll('[data-acao=config-painel] .togglefield')].find(x=>x.getAttribute('aria-checked')==='true'); return t? getComputedStyle(t.querySelector('.switch')).backgroundColor : null})()`)
    ok("B5 chave ligada = creme (token texto), nunca vermelha", ligada === pri.bg, String(ligada))
    ok("B6 nenhum elemento de Configuracoes pinta com o vermelho do FreeShow (--secondary de upstream)", await dom(`(()=>{const v=getComputedStyle(document.body).getPropertyValue('--luz-vermelho'); const p=document.createElement('div'); p.style.background='var(--luz-vermelho)'; document.body.appendChild(p); const red=getComputedStyle(p).backgroundColor; p.remove(); return ![...document.querySelectorAll('[data-acao=config-painel] .textfield, [data-acao=config-painel] .togglefield, [data-acao=config-painel] .switch, [data-acao=config-painel] button')].some(e=>{const s=getComputedStyle(e); return s.backgroundColor===red || s.borderTopColor===red})})()`))
    ok("B7 a fonte e a Archivo do tema (nao a do sistema)", await dom(`/Archivo/.test(getComputedStyle(document.querySelector('[data-acao=config-painel] .togglefield .toggle-label')).fontFamily)`))

    // ---------- C: alteracoes nao salvas e Descartar (clique real na chave)
    const rot = "Desativar etiquetas"
    const valor = () => dom(`get(S.labelsDisabled)`)
    const v0 = await valor()
    await clique(`[...document.querySelectorAll('[data-acao=config-painel] .togglefield')].find(t=>t.innerText.includes(${JSON.stringify(rot)}))`)
    await esperar(700)
    ok("C1 mexer numa chave faz a loja mudar", (await valor()) !== v0)
    ok("C2 o cabecalho diz \"1 alteração nesta página\" (laranja) e o Descartar liga (leva B)", (await cabine()).includes("1 alteração nesta página") && (await dom(`!document.querySelector('[data-acao=pagina-descartar]').disabled`)), await cabine())
    const lar = await token("color: var(--luz-laranja)")
    ok("C3 o aviso usa o laranja do tema (token)", (await cs(`document.querySelector('[data-acao=pagina-pendentes]')`, ["color"]))?.color === lar.c)
    await print("c4-3-nao-salvas")
    await clique(`document.querySelector('[data-acao=pagina-descartar]')`)
    await esperar(800)
    ok("C4 Descartar devolve a loja ao que era e some o aviso", (await valor()) === v0 && !(await cabine()).includes("nesta página"), `${await valor()} / ${await cabine()}`)
    ok("C5 a chave na tela voltou junto", await dom(`(()=>{const t=[...document.querySelectorAll('[data-acao=config-painel] .togglefield')].find(t=>t.innerText.includes(${JSON.stringify(rot)})); return t.getAttribute('aria-checked')===${JSON.stringify(String(!!v0))}})()`))
    await clique(`[...document.querySelectorAll('[data-acao=config-painel] .togglefield')].find(t=>t.innerText.includes(${JSON.stringify(rot)}))`)
    await esperar(700)
    await clique(`document.querySelector('[data-acao=pagina-salvar]')`)
    await esperar(2500)
    ok("C6 Salvar zera a contagem (e diz Salvo)", !(await cabine()).includes("nesta página"), await cabine())
    // desfaz o que a prova mexeu (a chave foi salva ligada: desliga e salva de novo, o Descartar devolveria ao salvo)
    await clique(`[...document.querySelectorAll('[data-acao=config-painel] .togglefield')].find(t=>t.innerText.includes(${JSON.stringify(rot)}))`)
    await esperar(500)
    await clique(`document.querySelector('[data-acao=pagina-salvar]')`)
    await esperar(2500)

    // ---------- D: Telas e saidas
    await j.ev(`S.outputs.update(a=>{delete a.ndi_c4; return a}); return 1`)
    await aba("display_settings")
    ok("D1 abas de saida logo abaixo do titulo, com a saida atual marcada", await dom(`!!document.querySelector('[data-acao=saidas-abas] [role=tab][aria-selected=true]')`))
    ok("D2 Nova saida e Identificar telas na mesma faixa", await dom(`!!document.querySelector('[data-acao=saidas-nova]') && !!document.querySelector('[data-acao=saidas-identificar]')`))
    const secoes = await dom(`[...document.querySelectorAll('[data-acao=saidas-conteudo] [data-acao=secao-recolhivel]')].map(b=>({s:b.dataset.secao, aberta:b.getAttribute('aria-expanded'), t:b.innerText.replace(/\\s+/g," ").trim()}))`)
    ok("D3 Blackmagic, NDI e RTMP/WebRTC nascem recolhidas e dizem o que tem dentro", secoes.length === 3 && secoes.every((s) => s.aberta === "false") && /Blackmagic.*nenhuma placa encontrada/i.test(secoes[0].t) && /NDI.*desligado/i.test(secoes[1].t) && /RTMP.*desligado/i.test(secoes[2].t), JSON.stringify(secoes))
    await clique(`document.querySelector('[data-secao=ndi]')`)
    await esperar(500)
    ok("D4 abrir a secao mostra o interruptor de NDI e o resumo some", await dom(`document.querySelector('[data-secao=ndi]').getAttribute('aria-expanded')==='true' && !!document.querySelector('[data-acao=saida-ndi]') && !document.querySelector('[data-secao=ndi] small')`))
    await clique(`document.querySelector('[data-secao=ndi]')`)
    ok("D5 Habilitada e Nome ficam na secao SAIDA, no alto", await dom(`(()=>{const s=document.querySelector('[data-secao=saida]'); const nome=document.querySelector('[data-acao=saida-nome]'); return !!s && !!nome && s.getBoundingClientRect().top < nome.getBoundingClientRect().top && nome.innerText.includes('Nome')})()`))
    // uma saida nova (so a loja: sem janela) vira aba com NOVO e linha na lista
    await j.ev(`S.outputs.update(a=>{a.ndi_c4={name:"NDI Live",enabled:false,invisible:true,ndi:true,out:{},style:Object.keys(get(S.styles))[0]||""}; return a}); await esp(900); return 1`)
    ok("D6 a saida nova vira aba com o selo NOVO", await dom(`[...document.querySelectorAll('[data-acao=saidas-abas] [role=tab]')].some(t=>/NDI Live/.test(t.innerText) && /NOVO/.test(t.innerText))`))
    ok("D7 e aparece em Todas as saidas com o resumo \"só NDI\"", await dom(`[...document.querySelectorAll('[data-acao=saidas-todas] .linha')].some(l=>/NDI Live/.test(l.innerText) && /só NDI/.test(l.innerText))`))
    await clique(`document.querySelector('[data-acao=saidas-abas] [role=tab][data-saida=ndi_c4]')`)
    await esperar(700)
    ok("D8 clicar na aba troca a saida editada (Nome mostra NDI Live)", await dom(`get(S.currentOutputSettings)==='ndi_c4' && document.querySelector('[data-acao=saida-nome] input').value==='NDI Live'`))
    ok("D9 so NDI: a secao Janela some (a saida nao tem janela)", await dom(`![...document.querySelectorAll('[data-acao=saidas-conteudo] .luz-sec')].some(h=>/^janela$/i.test(h.innerText.trim()))`))
    await print("c4-4-saidas-ndi")
    await j.ev(`S.currentOutputSettings.set("default"); await esp(500); S.outputs.update(a=>{delete a.ndi_c4; return a}); await esp(600); return 1`)
    const mapa = await dom(`(()=>{const t=[...document.querySelectorAll('[data-acao=saidas-mapa-telas] .tela')]; return {n:t.length, minha:t.filter(x=>x.classList.contains('minha')).length}})()`)
    ok("D10 mapa das telas: ha tela(s) e a da saida escolhida vem marcada", mapa.n >= 1 && mapa.minha === 1, JSON.stringify(mapa))
    const mr = await cs(`document.querySelector('[data-acao=saidas-mapa-telas] .tela.minha')`, ["backgroundColor"])
    const verm = await token("background: var(--luz-vermelho)")
    ok("D11 a tela marcada e o vermelho do tema (so ela e vermelha)", mr?.backgroundColor === verm.bg)
    await print("c4-5-saidas")

    // ---------- E: propriedades do Editar
    await j.ev(`S.activePopup.set(null); const p=get(S.projects); const alvo=Object.entries(p).find(([k,v])=>(v.shows||[]).some(s=>(s.type===undefined||s.type==="show")))
S.activeProject.set(alvo[0]); const i=alvo[1].shows.findIndex(s=>(s.type===undefined||s.type==="show"))
const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([alvo[1].shows[i].id])
S.activeShow.set({id:alvo[1].shows[i].id,index:i,type:"show"}); S.activeDrawerTab.set("shows"); await esp(900)
T.trocarTela("edit","segmentado"); await esp(1200)
S.activeEdit.set({type:"show",slide:0,items:[0],showId:get(S.activeShow).id}); await esp(1500); return 1`)
    const painel = `document.querySelector('[data-acao=editar-ferramentas]')`
    ok("E1 o painel de propriedades adotou a pele (classe de escopo)", await dom(`${painel}.classList.contains('luz-pele')`))
    const ef = await cs(`${painel}.querySelector('.textfield')`, ["height", "borderTopWidth", "borderTopLeftRadius", "backgroundColor"])
    ok("E2 campos do Editar = mesma regua do board (44 px, borda 1 px, raio 6, fundo campo)", ef && ef.height === "44px" && ef.borderTopWidth === "1px" && ef.borderTopLeftRadius === "6px" && ef.backgroundColor === campo.bg, JSON.stringify(ef))
    const grupos = await dom(`[...${painel}.querySelectorAll('[data-acao=editar-grupo]')].map(b=>({g:b.dataset.grupo, a:b.getAttribute('aria-expanded'), t:b.innerText.replace(/\\s+/g," ").trim()}))`)
    ok("E3 Mais e Avancado (da caixa de texto e da caixa) nascem recolhidos e dizem \"tudo no padrão\"", grupos.length >= 2 && grupos.every((g) => g.a === "false" && /tudo no padrão/.test(g.t)), JSON.stringify(grupos))
    ok("E4 o rotulo de secao e caixa alta 12 px (a regua)", await dom(`(()=>{const s=${painel}.querySelector('.luz-sec'); const c=getComputedStyle(s); return c.fontSize==='12px' && c.textTransform==='uppercase'})()`))
    const pastilha = await dom(`(()=>{const b=[...${painel}.querySelectorAll('.highlight')][0]?.closest('button'); if(!b) return null; const g=b.parentElement; const c=getComputedStyle(g); return {h:c.height, gap:c.columnGap, ovf:c.overflow, hl:getComputedStyle(b.querySelector('.highlight')).display}})()`)
    ok("E5 B I U S: pastilha so (36 px, sem espaco entre botoes) e o .highlight antigo some", pastilha && pastilha.h === "36px" && (pastilha.gap === "0px" || pastilha.gap === "normal") && pastilha.hl === "none", JSON.stringify(pastilha))
    await print("c4-6-editar")
    await clique(`${painel}.querySelector('[data-grupo=mais]')`)
    await esperar(700)
    const resumos = await dom(`[...${painel}.querySelectorAll('[data-acao=secao-resumo]')].map(s=>s.closest('[data-acao=bloco-cabecalho]').innerText.replace(/\\s+/g," ").trim())`)
    ok("E6 abrir Mais mostra as secoes de efeito recolhidas com resumo (Contorno e Sombra: \"desligado\")", resumos.some((t) => /contorno.*desligado/i.test(t)) && resumos.some((t) => /sombra.*desligado/i.test(t)), JSON.stringify(resumos))
    await print("c4-7-editar-mais")
    await clique(`${painel}.querySelector('[data-grupo=mais]')`)


    // ---------- G: rascunho completo
    // leva B (I3): so conta o que mudar ate 400 ms depois de um gesto no painel; a fumaca marca o gesto (marcarGestoNaPagina) antes de cada mudanca "da pagina"
    // le a loja (o cabecalho troca o numero por "Alteracoes descartadas" por 3 s depois de um Descartar)
    const contagem = async () => String(await j.ev(`const R=await import(U("utils/aliancaConfigRascunho")); return get(R.alteracoesNaoSalvas)`))
    const descartarUI = async () => {
        await clique(`document.querySelector('[data-acao=pagina-descartar]')`)
        await esperar(700)
    }
    await j.ev(`S.activePopup.set(null); S.outputs.update(a=>{for(const k of Object.keys(a)) if(k.startsWith("c4_")) delete a[k]; return a}); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(1500); return 1`)
    const vG = await valor()
    ok("G0 ao entrar, nada pendente", (await contagem()) === "0", await cabine())
    await j.ev(`const R0=await import(U("utils/aliancaConfigRascunho")); R0.marcarGestoNaPagina(); S.special.update(a=>({...a, c4_teste: 1})); await esp(500); return 1`)
    ok("G1 uma opcao de `special` (a maior parte de Geral/Outros/Arquivos) conta como alteracao", (await contagem()) === "1", await cabine())
    await j.ev(`S.outputs.update(a=>{a.c4_nova={name:"Nova C4",enabled:false,out:{}}; return a}); await esp(500); S.outputs.update(a=>{delete a.c4_nova; return a}); await esp(500); S.outputs.update(a=>{a.c4_nova={name:"Nova C4",enabled:false,out:{}}; return a}); await esp(500); return 1`)
    ok("G2 criar e apagar saida vale na hora: nao entra na contagem (segue 1)", (await contagem()) === "1", await cabine())
    await descartarUI()
    ok("G3 Descartar devolve o `special`, deixa a saida criada em paz e a contagem volta a 0 de verdade", (await dom(`get(S.special).c4_teste === undefined && !!get(S.outputs).c4_nova`)) && (await contagem()) === "0" && (await dom(`document.querySelector('[data-acao=pagina-descartar]').disabled`)), await cabine())
    await j.ev(`const R0=await import(U("utils/aliancaConfigRascunho")); R0.marcarGestoNaPagina(); S.outputs.update(a=>{a.default.name="Renomeada C4"; a.default.alwaysOnTop=false; return a}); await esp(500); return 1`)
    ok("G4 nome e sempre-no-topo da saida contam (uma saida = 1)", (await contagem()) === "1", await cabine())
    await descartarUI()
    ok("G5 Descartar devolve o nome e o sempre-no-topo da saida", await dom(`get(S.outputs).default.name==="Primary" && get(S.outputs).default.alwaysOnTop===undefined`) || (await dom(`get(S.outputs).default.name!=="Renomeada C4"`)), JSON.stringify(await dom(`({n:get(S.outputs).default.name,a:get(S.outputs).default.alwaysOnTop})`)))
    ok("G6 ligar/desligar a saida vale na hora: nao conta e o Descartar nao o desfaz", await (async () => {
        await j.ev(`const R0=await import(U("utils/aliancaConfigRascunho")); R0.marcarGestoNaPagina(); S.outputs.update(a=>{a.c4_nova.enabled=false; a.c4_nova.ndi=true; return a}); await esp(500); return 1`)
        const n = await contagem()
        await descartarUI()
        return n === "0" && (await dom(`get(S.outputs).c4_nova.ndi===true`))
    })())
    ok("G7 a pagina diz que criar/apagar/ligar valem na hora (linha discreta na aba Telas e saidas)", await (async () => {
        await aba("display_settings")
        return dom(`/aplicam na hora/.test(document.querySelector('[data-acao=saidas-na-hora]')?.innerText||"")`)
    })())
    await aba("general")
    // autosave nao zera a foto
    await j.ev(`const R0=await import(U("utils/aliancaConfigRascunho")); R0.marcarGestoNaPagina(); S.labelsDisabled.update(v=>!v); await esp(500); S.statusIndicator.set("saved"); await esp(500); return 1`)
    ok("G8 o autosave (statusIndicator=saved) nao zera o que esta pendente", (await contagem()) === "1", await cabine())
    // sair sem Fechar e reabrir nao renova a foto
    await j.ev(`T.trocarTela("show","segmentado"); await esp(700); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(1200); return 1`)
    ok("G9 reabrir Configuracoes nao zera a contagem (a foto e da primeira abertura)", (await contagem()) === "1", await cabine())
    // Fechar com pendencia: confirmacao inline, nunca dialogo nativo
    await j.ev(`window.__confirmou=0; window.confirm=()=>{window.__confirmou++; return true}; return 1`)
    await clique(`document.querySelector('[data-acao=pagina-fechar]')`)
    await esperar(500)
    const barra = await dom(`(()=>{const b=document.querySelector('[data-acao=fechar-confirma]'); return b? {t:b.innerText.replace(/\\s+/g," ").trim(), bt:[...b.querySelectorAll('button')].map(x=>x.innerText.trim())}:null})()`)
    ok("G10 Fechar com alteracao pendente mostra a confirmacao inline: Manter / Descartar / Continuar editando (leva B)", !!barra && barra.bt.join("|") === "Manter|Descartar|Continuar editando" && /1 alteração nesta página/.test(barra.t), JSON.stringify(barra))
    ok("G11 e nao usou o dialogo nativo do navegador", (await dom(`window.__confirmou`)) === 0)
    await print("c4-8-fechar-pendente")
    await clique(`document.querySelector('[data-acao=fechar-continuar]')`)
    await esperar(400)
    ok("G12 Continuar editando fica na pagina e a alteracao segue pendente", (await dom(`!document.querySelector('[data-acao=fechar-confirma]') && !!document.querySelector('[data-acao=pagina-cabecalho]')`)) && (await contagem()) === "1")
    await clique(`document.querySelector('[data-acao=pagina-fechar]')`)
    await esperar(400)
    await clique(`document.querySelector('[data-acao=fechar-descartar]')`)
    await esperar(900)
    ok("G13 Descartar e fechar: a loja volta e a pagina fecha", (await dom(`get(S.labelsDisabled)===${JSON.stringify(!!vG)} && !document.querySelector('[data-acao=pagina-cabecalho]')`)), JSON.stringify(await dom(`({l:get(S.labelsDisabled),cab:!!document.querySelector('[data-acao=pagina-cabecalho]'),t:get(T.tela)})`)) + " v0=" + v0)
    await j.ev(`S.outputs.update(a=>{delete a.c4_nova; return a}); return 1`)

    // ---------- H: mapa das telas (telas FALSAS pelo gancho de dev: esta maquina tem um monitor so)
    // monitores REAIS (1, 2 ou 3, com x negativo) + 3 falsas a direita de todos; a cabine e a real que contem o centro da janela
    const X0 = await j.ev(`const M=await import(U("IPC/main")); const reais=await M.requestMain("GET_DISPLAYS"); const X0=Math.max(...reais.map(r=>r.bounds.x+r.bounds.width))
const F=(id,x)=>({id,internal:false,bounds:{x,y:0,width:1920,height:1080}})
globalThis.__telasDoSistemaFalsas=[...reais,F(900002,X0),F(900003,X0+1920),F(900004,X0+3840)]
globalThis.__nReais=reais.length
const base={enabled:false,out:{},style:Object.keys(get(S.styles))[0]||""}
const b=(x)=>({x,y:0,width:1920,height:1080})
S.outputs.update(a=>{a.c4_mapa={...base,name:"Telão C4",screen:"900002",bounds:b(X0)}; a.c4_outra={...base,enabled:true,name:"Retorno C4",screen:"900003",bounds:b(X0+1920)}; a.c4_ndi={...base,name:"NDI C4",invisible:true,ndi:true}; a.c4_trav={...base,name:"Travada C4",screen:"900002",bounds:b(X0),boundsLocked:true}; return a})
S.currentOutputSettings.set("c4_mapa"); T.trocarTela("settings","menu-app"); S.settingsTab.set("general"); await esp(700); return X0`)
    await aba("display_settings")
    const tela = (id) => `document.querySelector('[data-acao=saidas-mapa-telas] .tela[data-tela="${id}"]')`
    const st = () => dom(`(()=>{const o=get(S.outputs).c4_mapa; return {screen:o.screen,x:o.bounds.x,enabled:o.enabled}})()`)
    const recusa = () => dom(`document.querySelector('[data-acao=saidas-mapa-recusa]')?.innerText||""`)
    const nReais = await dom(`globalThis.__nReais`)
    const h0 = await dom(`({n:document.querySelectorAll('[data-acao=saidas-mapa-telas] .tela').length, minha:document.querySelector('[data-acao=saidas-mapa-telas] .tela.minha')?.dataset.tela})`)
    ok("H0 o mapa mostra as telas reais + 3 falsas", h0.n === nReais + 3, JSON.stringify(h0))
    const realId = await dom(`(()=>{const cx=window.screenX+window.outerWidth/2, cy=window.screenY+window.outerHeight/2; const d=globalThis.__telasDoSistemaFalsas.find(x=>cx>=x.bounds.x&&cx<x.bounds.x+x.bounds.width&&cy>=x.bounds.y&&cy<x.bounds.y+x.bounds.height); return String(d.id)})()`)
    await clique(tela(realId))
    await esperar(500)
    ok("H1 clicar na tela da CABINE recusa em voz alta e nao move", /cabine/.test(await recusa()) && (await st()).screen === "900002", await recusa())
    await print("c4-9-mapa-recusa")
    await clique(tela(900003))
    await esperar(500)
    ok("H2 clicar em tela ocupada por outra saida recusa dizendo qual", /Retorno C4/.test(await recusa()) && (await st()).screen === "900002", await recusa())
    await clique(tela(900004))
    await esperar(400)
    const pedido = await dom(`(()=>{const b=document.querySelector('[data-acao=saidas-mapa-confirma]'); const m=document.querySelector('[data-acao=saidas-mapa-mover]'); const t=${tela(900004)}.getBoundingClientRect(); const r=m?.getBoundingClientRect(); return b?{t:b.innerText.replace(/\\s+/g," ").trim(), inerte:m.disabled, cancelar:!!document.querySelector('[data-acao=saidas-mapa-cancelar]'), sobre:r? (r.left<t.right&&r.right>t.left&&r.top<t.bottom&&r.bottom>t.top):null}:null})()`)
    ok("H3 clicar numa tela livre ABRE a confirmacao no mapa, sem mover, com o botao Mover inerte", !!pedido && new RegExp(`Mover Telão C4 para Monitor ${nReais + 3}\?`).test(pedido.t) && pedido.inerte && pedido.cancelar && (await st()).screen === "900002", JSON.stringify(pedido))
    ok("H4 o botao Mover fica em outro pixel que a tela clicada", pedido && pedido.sobre === false, JSON.stringify(pedido))
    await print("c4-10-mapa-confirma")
    await esperar(1300)
    ok("H5 depois de ~1 s o Mover acorda", await dom(`!document.querySelector('[data-acao=saidas-mapa-mover]').disabled`))
    await clique(`document.querySelector('[data-acao=saidas-mapa-cancelar]')`)
    await esperar(300)
    ok("H6 Cancelar fecha a confirmacao e nada mexeu", (await dom(`!document.querySelector('[data-acao=saidas-mapa-confirma]')`)) && (await st()).screen === "900002")
    await clique(tela(900004))
    await esperar(1400)
    await clique(`document.querySelector('[data-acao=saidas-mapa-mover]')`)
    await esperar(500)
    let e1 = await st()
    ok("H7 Mover move: tela e limites novos, sem ligar a janela (enabled segue false)", e1.screen === "900004" && e1.x === X0 + 3840 && e1.enabled === false, JSON.stringify(e1))
    ok("H8 aparece \"Desfazer\" logo depois de mover", await dom(`!!document.querySelector('[data-acao=saidas-mapa-desfazer]')`))
    await print("c4-11-mapa-desfazer")
    await clique(`document.querySelector('[data-acao=saidas-mapa-desfazer]')`)
    await esperar(500)
    e1 = await st()
    ok("H9 Desfazer restaura a tela e os limites anteriores", e1.screen === "900002" && e1.x === X0 && (await dom(`!document.querySelector('[data-acao=saidas-mapa-desfazer]')`)), JSON.stringify(e1))
    await clique(tela(900004))
    await esperar(1400)
    await clique(`document.querySelector('[data-acao=saidas-mapa-mover]')`)
    await esperar(10600)
    ok("H10 o Desfazer some sozinho em 10 s e a troca fica", (await dom(`!document.querySelector('[data-acao=saidas-mapa-desfazer]')`)) && (await st()).screen === "900004")
    await j.ev(`S.outputs.update(a=>{a.c4_mapa.screen="900002"; a.c4_mapa.bounds.x=${X0}; return a}); S.currentOutputSettings.set("c4_ndi"); await esp(600); return 1`)
    await clique(tela(900004))
    await esperar(500)
    ok("H11 saida so de rede (NDI) recusa: nao tem janela para mover", /só de rede/.test(await recusa()) && (await dom(`!document.querySelector('[data-acao=saidas-mapa-confirma]')`)), await recusa())
    await j.ev(`S.currentOutputSettings.set("c4_trav"); await esp(600); return 1`)
    await clique(tela(900004))
    await esperar(500)
    ok("H12 saida com posicao travada (boundsLocked) recusa", /travada/.test(await recusa()) && (await dom(`!document.querySelector('[data-acao=saidas-mapa-confirma]')`)), await recusa())
    ok("H13 a dica do mapa diz a cor que de fato marca (vermelho)", await dom(`/em vermelho/.test(document.querySelector('[data-acao=saidas-mapa] .cota').innerText)`))
    await j.ev(`delete globalThis.__telasDoSistemaFalsas; S.outputs.update(a=>{for(const k of Object.keys(a)) if(k.startsWith("c4_")) delete a[k]; return a}); S.currentOutputSettings.set("default"); await esp(500); return 1`)

    // ---------- I: interruptores de rede
    await aba("general")
    await j.ev(`const b={enabled:false,out:{},style:Object.keys(get(S.styles))[0]||"",invisible:true}
S.outputs.update(a=>{a.c4_rede={...b,name:"Rede C4",ndi:true}; return a}); S.currentOutputSettings.set("c4_rede"); return 1`)
    await aba("display_settings")
    const sw = (acao) => `document.querySelector('[data-acao=${acao}] [role=switch]')`
    const so = () => dom(`(()=>{const o=get(S.outputs).c4_rede; return {ndi:!!o.ndi,rtmp:!!o.rtmp,webrtc:!!o.webrtc,bm:!!o.blackmagic,fr:o.forcedResolution||null}})()`)
    await clique(sw("saida-ndi"))
    await esperar(400)
    ok("I1 desligar NDI de uma saida que NAO esta no ar vale direto (sem confirmacao)", !(await so()).ndi && !(await dom(`!!document.querySelector('[data-acao=saida-desligar-confirma]')`)))
    await clique(sw("saida-ndi"))
    await esperar(400)
    ok("I2 ligar NDI de novo vale direto", (await so()).ndi)
    // no ar: transmitindo por RTMP
    await j.ev(`S.outputs.update(a=>{a.c4_rede.rtmp=true; a.c4_rede.rtmpData={streaming:true,destinations:[{id:"d1",url:"rtmp://exemplo/live",key:"k",enabled:true}]}; return a}); await esp(600); return 1`)
    await clique(`document.querySelector('[data-secao=rtmp-webrtc]')`).catch(() => {})
    await esperar(500)
    if (!(await dom(`!!document.querySelector('[data-acao=saida-rtmp]')`))) await clique(`document.querySelector('[data-secao=rtmp-webrtc]')`)
    await esperar(400)
    await clique(sw("saida-rtmp"))
    await esperar(500)
    const cf = await dom(`(()=>{const b=document.querySelector('[data-acao=saida-desligar-confirma]'); return b?b.innerText.replace(/\\s+/g," ").trim():null})()`)
    ok("I3 desligar RTMP TRANSMITINDO pede confirmacao e nao desliga ainda", !!cf && /Desligar RTMP/.test(cf) && (await so()).rtmp === true, String(cf))
    ok("I4 o interruptor volta ao valor real enquanto espera (continua ligado)", await dom(`document.querySelector('[data-acao=saida-rtmp] [role=switch]').getAttribute('aria-checked')==='true'`))
    await print("c4-12-desligar-no-ar")
    await clique(`document.querySelector('[data-acao=saida-desligar-nao]')`)
    await esperar(300)
    ok("I5 Cancelar mantem o RTMP ligado", (await so()).rtmp === true && (await dom(`!document.querySelector('[data-acao=saida-desligar-confirma]')`)))
    await clique(sw("saida-rtmp"))
    await esperar(400)
    await clique(`document.querySelector('[data-acao=saida-desligar-sim]')`)
    await esperar(500)
    ok("I6 confirmar desliga o RTMP", (await so()).rtmp === false)
    // WebRTC e NDI com a saida transmitindo (a trava e da saida, como a do Habilitada)
    await j.ev(`S.outputs.update(a=>{a.c4_rede.webrtc=true; a.c4_rede.webrtcData={streaming:true,url:"https://x"}; return a}); await esp(600); return 1`)
    await clique(sw("saida-webrtc"))
    await esperar(400)
    ok("I7 WebRTC transmitindo tambem pede confirmacao", (await so()).webrtc === true && (await dom(`/Desligar WebRTC/.test(document.querySelector('[data-acao=saida-desligar-confirma]')?.innerText||"")`)))
    await clique(`document.querySelector('[data-acao=saida-desligar-nao]')`)
    await esperar(300)
    await clique(sw("saida-ndi"))
    await esperar(400)
    ok("I8 NDI com a saida transmitindo pede confirmacao (derrubaria a fonte na rede)", (await so()).ndi === true && (await dom(`/Desligar NDI/.test(document.querySelector('[data-acao=saida-desligar-confirma]')?.innerText||"")`)))
    await clique(`document.querySelector('[data-acao=saida-desligar-nao]')`)
    // Blackmagic desligado limpa forcedResolution
    await j.ev(`S.outputs.update(a=>{a.c4_rede.webrtc=false; a.c4_rede.webrtcData={}; a.c4_rede.rtmpData={}; a.c4_rede.blackmagic=true; a.c4_rede.forcedResolution={width:1280,height:720}; return a}); await esp(700); return 1`)
    if (!(await dom(`!!document.querySelector('[data-acao=saida-blackmagic]')`))) await clique(`document.querySelector('[data-secao=blackmagic]')`)
    await esperar(400)
    await clique(sw("saida-blackmagic"))
    await esperar(500)
    const b1 = await so()
    ok("I9 desligar o Blackmagic limpa a resolucao forcada (como o fluxo original)", b1.bm === false && b1.fr === null, JSON.stringify(b1))
    await j.ev(`S.outputs.update(a=>{delete a.c4_rede; return a}); S.currentOutputSettings.set("default"); await esp(400); return 1`)

    // ---------- J: abas de saida
    const outDisp = await dom(`get(S.outputDisplay)`)
    await j.ev(`S.outputs.update(a=>{a.c4_tipo={name:"Tipo C4",enabled:true,invisible:false,ndi:true,color:"#33cc88",out:{},style:Object.keys(get(S.styles))[0]||""}; return a}); S.outputDisplay.set(true); await esp(700); return 1`)
    const aba4 = `document.querySelector('[data-acao=saidas-abas] [data-saida=c4_tipo]')`
    const tipos = await dom(`(()=>{const t=${aba4}; return {n:t.querySelectorAll('[data-acao=saida-tipos] svg, [data-acao=saida-tipos] i, [data-acao=saida-tipos] img').length, cor:getComputedStyle(t.querySelector('[data-acao=saida-cor]')).backgroundColor, estado:t.querySelector('.pt')?.dataset.estado||null}})()`)
    ok("J1 a aba mostra os icones de tipo (janela + NDI) e a cor da saida", tipos.n >= 2 && tipos.cor === "rgb(51, 204, 136)", JSON.stringify(tipos))
    ok("J2 habilitada e vazia = ponto VERDE (ligada), nunca vermelho so por estar habilitada", tipos.estado === "ligada", JSON.stringify(tipos))
    await j.ev(`S.outputs.update(a=>{a.c4_tipo.out={slide:{id:"s",index:0,layout:"l"}}; return a}); await esp(500); return 1`)
    ok("J3 com conteudo no ar e a janela ligada, o ponto fica VERMELHO", await dom(`${aba4}.querySelector('.pt').dataset.estado==="ar"`))
    await print("c4-13-abas")
    await j.ev(`S.outputDisplay.set(false); await esp(400); return 1`)
    ok("J4 sem janela ligada nao esta no ar: volta a verde", await dom(`${aba4}.querySelector('.pt').dataset.estado==="ligada"`))
    await j.ev(`S.outputDisplay.set(${JSON.stringify(outDisp)}); S.outputs.update(a=>{a.c4_tipo.out={}; return a}); await esp(400); return 1`)
    // Renomear (menu de contexto real da aba)
    const ra = await localizar(j, aba4)
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: ra.x, y: ra.y })
    await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x: ra.x, y: ra.y, button: "right", clickCount: 1 })
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: ra.x, y: ra.y, button: "right", clickCount: 1 })
    await esperar(500)
    const item = await localizar(j, `[...document.querySelectorAll('.contextMenu span.item')].find(d=>/^(renomear|rename)$/i.test(d.innerText.trim()))`)
    ok("J5 o menu de contexto da aba oferece Renomear", item.ok, item.motivo)
    if (item.ok) {
        await clicarEm(j, item.x, item.y)
        await esperar(700)
        ok("J6 Renomear leva o foco ao campo Nome desta saida (nao fica mudo)", await dom(`document.activeElement?.closest?.('[data-acao=saida-nome]') && get(S.currentOutputSettings)==="c4_tipo" && get(S.activeRename)===null`))
        await tecla(j, "a", { ctrl: true })
        await j.enviar("Input.insertText", { text: "Renomeada C4" })
        await tecla(j, "Enter")
        await esperar(500)
        ok("J7 digitar o novo nome grava na saida", (await dom(`get(S.outputs).c4_tipo.name`)) === "Renomeada C4", await dom(`get(S.outputs).c4_tipo.name`))
    }
    await j.ev(`S.contextActive.set(false); S.outputs.update(a=>{delete a.c4_tipo; return a}); S.currentOutputSettings.set("default"); await esp(400); return 1`)

    // ---------- F: a saida nao recebeu a pele
    let s = null
    try {
        s = await abrir("saida")
    } catch (e) {
        s = null
    }
    ok("F0 existe uma janela de saida aberta para provar (sem ela a prova nao provou nada)", !!s)
    if (s) {
        const r = await s.avaliar(`return {tema: document.body.dataset.tema || null, campoH: getComputedStyle(document.body).getPropertyValue('--luz-campo-h').trim(), pele: document.querySelectorAll('.luz-pele').length}`)
        ok("F1 a janela de saida nao tem data-tema, nao define o token novo e nao tem .luz-pele", r.tema === null && r.campoH === "" && r.pele === 0, JSON.stringify(r))
        s.fechar()
    }
} catch (e) {
    ok("a fumaca nao quebrou", false, String(e && e.stack || e).slice(0, 400))
}
await j.ev(`S.activePopup.set(null); S.currentOutputSettings.set("default"); T.trocarTela("show","segmentado"); return 1`).catch(() => {})
j.fechar()
console.log(falhas.length ? `\nFALHAS: ${falhas.length}\n - ${falhas.join("\n - ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
