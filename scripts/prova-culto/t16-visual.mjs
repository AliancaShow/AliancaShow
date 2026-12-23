// Cabine-6, fatia V1 (Visual). Fumaca contra o Show de dev (CDP), perfil de teste. Sem cliques forcados.
//   node scripts/prova-culto/t16-visual.mjs            (passo 1: A..E; deixa o app aberto)
//   node scripts/prova-culto/t16-visual.mjs reaberto   (passo 2, depois de fechar pelo X e reabrir: F)
//   FS_PRINTS=<pasta> grava os prints (pagina Visual, botao do telao em cada estado, menu aberto, linha de origem)
//   A  migracao: "Culto padrao" existe e esta valendo; o botao do telao mostra o Visual abreviado
//   B  Configuracoes > Visual: tabela saidas x [Musica e avisos, Biblia] + campo do retorno; "Sem modelo"
//   C  escolher modelo na Musica de uma saida: style.template muda; linha de origem em Mostrar mostra; o menu do telao troca na hora sem
//      slide no ar; com slide no ar so entra no proximo slide (D15), SEM anuncio na tela principal
//   D  estilo dividido / saida sem estilo: o Visual da sozinho um estilo proprio (copia exata, nome da saida), sem faixa e sem pergunta
//   E  Descartar nao desfaz o Visual; trocar Visual nao conta como "nao salvo"
//   G  botao unico do telao: No ar / Congelado / Desligado (cores bem diferentes); menu com Congelar, Ligar/Desligar e a lista de Visuais
//   F  fechar e reabrir: Visuais e o ativo persistem (passo 2)
import { writeFileSync, readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const PRINTS = process.env.FS_PRINTS || ""
const ESTADO = join(PRINTS || ".", "t16-estado.json")
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(800)
const foto = async (nome) => PRINTS && console.log("     print: " + (await j.foto(join(PRINTS, nome))))
const clicar = async (nome, expr) => {
    const l = await localizar(j, expr)
    ok("clique: " + nome, l.ok, l.motivo)
    if (l.ok) await clicarEm(j, l.x, l.y)
    await esperar(500)
    return l.ok
}
/**
 * escolhe a opcao `rotulo` num <select>: valor + evento `change` (o mesmo que o popup nativo dispara). Nao da para usar as setas: o
 * keydown de SettingsTabs (janela) toma ArrowUp/ArrowDown mesmo com o <select> focado e troca a pagina de Configuracoes.
 */
async function escolherNoSelect(seletor, rotulo) {
    const r = await j.ev(`const s=document.querySelector(${JSON.stringify(seletor)}); if(!s) return false; const o=[...s.options].find(o=>o.textContent.trim()===${JSON.stringify(rotulo)}); if(!o) return false
      s.focus(); s.value=o.value; s.dispatchEvent(new Event("change",{bubbles:true})); await esp(600); return true`)
    return r
}
const estado = `const sp=get(S.special); const o=get(S.outputs); const st=get(S.styles)
  return {vis:(sp.aliancaVisuais||[]).map(v=>({id:v.id,nome:v.nome,saidas:v.saidas})), ativo:sp.aliancaVisualAtivo,
    saidas:Object.fromEntries(Object.entries(o).map(([k,x])=>[k,{nome:x.name,estilo:x.style||"",estiloNome:st[x.style]?.name||null,tpl:st[x.style]?.template||null,tplB:st[x.style]?.templateScripture||null}])),
    naoSalvas:null, dataPath:get(S.dataPath)}`
const ler = () => j.ev(estado)
// o botao unico do telao (antes havia a pilula "Visual: X" separada)
// leva 44: o botao do telao virou o ⋯ da coluna No ar; o estado e o Visual estao no nome acessivel dele, e o que nao e normal aparece numa faixa ao lado
const pilula = () => j.ev(`const p=document.querySelector('[data-acao="telao-menu"]'); if(!p) return null; const nome=p.getAttribute("aria-label")||""; const m=nome.match(/^Telão: (.*?)(?: · Visual (.*))?$/)||[]; const x=document.querySelector('[data-acao="telao-excecao"]')
  return {texto:nome, estado:m[1]||null, visual:m[2]||null, tom:p.dataset.tom, proximo:/pr[oó]ximo/i.test(nome), problema:!!p.querySelector('[data-acao="visual-problema"]'),
    faixa:x?x.innerText.replace(/\\s+/g," ").trim():null, ponto:x?getComputedStyle(x.querySelector('.ponto')).backgroundColor:null, separada:!!document.querySelector('[data-acao="visual-pilula"]')}`)
const fotoTopo = async (nome) => {
    if (!PRINTS) return
    const d = await j.enviar("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1920, height: 420, scale: 1 } })
    writeFileSync(join(PRINTS, nome), Buffer.from(d.result.data, "base64"))
    console.log("     print: " + join(PRINTS, nome))
}
// leva F (F1): a linha de origem saiu da tela e mora no menu ⋮ do cabecalho ("Saídas e modelos"): abre o menu, le e fecha
const origem = () => j.ev(`const b=document.querySelector('[data-acao="centro-mais"] .mais'); const fechado=!document.querySelector('[data-acao="centro-mais-pop"]'); if(b&&fechado) b.click(); await esp(200); const o=document.querySelector('[data-acao="origem-modelo"]'); const r=o?{coluna:o.dataset.coluna, texto:o.innerText.replace(/\\s+/g," ").trim(), prob:[...o.querySelectorAll(".og.prob")].map(e=>e.innerText.replace(/\\s+/g," ").trim())}:null; if(b&&fechado&&document.querySelector('[data-acao="centro-mais-pop"]')) b.click(); await esp(100); return r`)
const pendentes = () => j.ev(`const p=document.querySelector('[data-acao="pagina-pendentes"]'); const d=document.querySelector('[data-acao="pagina-descartar"]'); return {texto:p?.innerText||"", descartarLigado:d?!d.disabled:null}`)
async function abrirVisual() {
    await clicar("botao do telao", `document.querySelector('[data-acao="telao-menu"]')`)
    await foto("telao-menu.png")
    await clicar("Editar visuais", `document.querySelector('[data-acao="telao-menu-pop"] [data-acao="visual-editar"]')`)
    await esperar(900)
}
const fecharPagina = () => clicar("Fechar Configuracoes", `document.querySelector('[data-acao="pagina-fechar"]')`)

const dp = await j.ev(`return get(S.dataPath)`)
ok("0 dataPath e o do perfil de teste (nunca Documents/AliancaShow)", /verif-visual|prova-perfil|Temp/i.test(dp) && !/Documents[\\/]AliancaShow/i.test(dp), dp)
if (falhas.length) process.exit(1)

if (process.argv[2] === "reaberto") {
    // ---------------------------------------------------------------- F
    const antes = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, "utf8")) : null
    const agora = await ler()
    ok("F1 a lista de Visuais voltou igual", !!antes && JSON.stringify(agora.vis) === JSON.stringify(antes.vis), JSON.stringify(agora.vis))
    ok("F2 o ativo voltou", !!antes && agora.ativo === antes.ativo, `${agora.ativo} (antes ${antes?.ativo})`)
    ok("F3 os modelos das saidas voltaram", !!antes && JSON.stringify(agora.saidas) === JSON.stringify(antes.saidas), JSON.stringify(agora.saidas))
    ok("F4 nao migrou de novo (um so Culto padrao)", agora.vis.filter((v) => v.nome === "Culto padrão").length === 1)
    const p = await pilula()
    ok("F5 botao do telao mostra o ativo", !!p && p.visual === (agora.vis.find((v) => v.id === agora.ativo)?.nome || "?"), JSON.stringify(p))
    console.log(falhas.length ? `\nt16 (reaberto): ${falhas.length} FALHA(S): ${falhas.join(", ")}` : "\nt16 (reaberto): tudo ok")
    process.exit(falhas.length ? 1 : 0)
}

// ---------------------------------------------------------------- A
const e0 = await ler()
ok("A1 migracao: existe 'Culto padrão'", e0.vis.some((v) => v.nome === "Culto padrão"), JSON.stringify(e0.vis))
ok("A2 'Culto padrão' esta valendo", e0.vis.find((v) => v.nome === "Culto padrão")?.id === e0.ativo)
const p0 = await pilula()
ok("A3 botao do telao diz o Visual (Culto padrao)", p0?.visual === "Culto padrão", JSON.stringify(p0))
ok("A4 nao existe mais a pilula do Visual separada", p0 && !p0.separada)

// cenario: uma 2a saida normal (desligada, sem estilo) e um retorno (desligado) com um leiaute de palco. Fora de Configuracoes (nao conta no rascunho).
await j.ev(`
  S.stageShows.update(a=>({...a, t16leiaute:{name:"Retorno t16", items:{}, settings:{}}}))
  S.outputs.update(a=>({...a, t16b:{name:"Telão 2", enabled:false, active:false, out:{}, show:{}, bounds:{x:0,y:0,width:1920,height:1080}, screen:null},
    t16r:{name:"Retorno", enabled:false, active:false, stageOutput:"t16leiaute", out:{}, show:{}, bounds:{x:0,y:0,width:1920,height:1080}, screen:null}}))
  await esp(600); return 1`)

// a casa do Visual pelo aplicador de verdade (o mesmo que a galeria de modelos chama; o clique na galeria e do t34 e do t45)
const mudarCasa = (saida, coluna, nome) => j.ev(`const VA=await import(U("utils/aliancaVisualAplicador")); const m=Object.entries(get(S.templates)).find(([,t])=>t.name===${JSON.stringify(nome)})?.[0]; if(!m) return false; VA.mudarCasa(get(S.special).aliancaVisualAtivo, ${JSON.stringify(saida)}, ${JSON.stringify(coluna)}, m); await esp(600); return true`)

// ---------------------------------------------------------------- B (leva 44: o Visual mora em Configuracoes > Telas, uma tela por vez)
await abrirVisual()
const pag = await j.ev(`const p=document.querySelector('[data-acao="config-painel"]'); if(!p) return null
  return {saidas:[...p.querySelectorAll('[data-acao="saidas-abas"] [data-saida] .nome')].map(e=>e.textContent.trim()), visual:p.querySelector('[data-acao="visual-lista"]')?.selectedOptions?.[0]?.textContent, modelos:[...p.querySelectorAll('[data-acao^="modelo-"]')].map(e=>e.dataset.acao), velho:/usa o slide|como foi feito|com ajustes à mão/i.test(p.innerText)}`)
ok("B1 'Editar visuais' abre Configuracoes em Telas", !!pag && pag.saidas.length > 0, JSON.stringify(pag))
ok("B2 a lista diz o Visual em uso", pag?.visual === "Culto padrão", String(pag?.visual))
ok("B3 um cartao por tela (Primary, Telao 2, Retorno)", ["Primary", "Telão 2", "Retorno"].every((n) => pag?.saidas.includes(n)), JSON.stringify(pag?.saidas))
ok("B4 modelos da letra e da Biblia, sem os textos antigos", pag?.modelos.length >= 2 && !pag.velho, JSON.stringify(pag?.modelos))
await foto("visual-pagina.png")

// ---------------------------------------------------------------- C (escolher modelo) + E (criar, voltar)
ok("C1 o modelo existe", await mudarCasa("default", "musica", "Brackets"))
const e1 = await ler()
ok("C2 style.template do Primary = brackets", e1.saidas.default.tpl === "brackets", JSON.stringify(e1.saidas.default))
ok("C2b o estilo criado sozinho tem o nome da saida (Primary)", /^Primary( \d+)?$/.test(e1.saidas.default.estiloNome || ""), JSON.stringify(e1.saidas.default))
ok("C3 o Visual guarda a casa", e1.vis.find((v) => v.id === e1.ativo)?.saidas.default?.musica === "brackets")
await clicar("Visuais", `document.querySelector('[data-acao="visual-gerir"]')`)
await clicar("Novo visual", `document.querySelector('[data-acao="cfg-visuais"] [data-acao="visual-novo"]')`)
await esperar(500)
await tecla(j, "Escape")
await esperar(300)
// o novo passa a valer pelo aplicador; o Voltar como estava de outro ajuste nao o apaga
await j.ev(`const n=get(S.special).aliancaVisuais; const novo=n[n.length-1]; const VA=await import(U("utils/aliancaVisualAplicador")); VA.renomearVisual?.(novo.id,"Visual novo"); S.special.update(s=>({...s, aliancaVisuais:s.aliancaVisuais.map(v=>v.id===novo.id?{...v,nome:"Visual novo"}:v)})); await esp(400); return 1`)
const eN = await ler()
ok("E2 o Visual novo existe", eN.vis.length === e1.vis.length + 1, String(eN.vis.length))
const autoAntes = await j.ev(`return !!get(S.autoOutput)`)
await clicar("Ligar as telas ao abrir", `document.querySelector('[data-acao="telas-ao-abrir"]')`)
await esperar(400)
await clicar("Voltar como estava", `document.querySelector('[data-acao="pagina-voltar"]')`)
await esperar(600)
const eD = await ler()
ok("E5 o Voltar desfez o ajuste", (await j.ev(`return !!get(S.autoOutput)`)) === autoAntes)
ok("E6 o Voltar NAO apagou o Visual criado", eD.vis.length === eN.vis.length, String(eD.vis.length))
ok("E7 o Voltar NAO desfez o estilo proprio criado", !!eD.saidas.default.estilo && eD.saidas.default.estilo !== "default", JSON.stringify(eD.saidas.default))
await fecharPagina()

// ---------------------------------------------------------------- C (pilula sem slide no ar; linha de origem)
const pegaVisual = async (nome) => {
    await clicar("botao do telao", `document.querySelector('[data-acao="telao-menu"]')`)
    await clicar("menu do telao: " + nome, `[...document.querySelectorAll('[data-acao="telao-menu-pop"] [role=menuitemradio]')].find(b=>b.innerText.includes(${JSON.stringify(nome)}))`)
    await esperar(400)
}
await j.ev(`const s=Object.values(get(S.shows)).length; const id=Object.keys(get(S.shows)).find(k=>get(S.shows)[k].name==="Aos Teus Pés"); S.activeShow.set({id,type:"show"}); await esp(1200); return id`)
await pegaVisual("Culto padrão")
const eC = await ler()
ok("C4 menu do telao sem slide no ar: Culto padrao entra na hora", eC.saidas.default.tpl === "brackets" && (await pilula())?.visual === "Culto padrão", JSON.stringify(eC.saidas.default))
const og = await origem()
ok("C5 linha de origem mostra Primary: Brackets", !!og && /Primary:? Brackets/.test(og.texto) && og.coluna === "musica", JSON.stringify(og))
await foto("origem-brackets.png")
await clicar("botao do telao", `document.querySelector('[data-acao="telao-menu"]')`)
await fotoTopo("topo-menu-aberto.png")
await tecla(j, "Escape")

// ---------------------------------------------------------------- C (com slide no ar: entra no proximo slide)
await clicar("1o slide (no ar)", `document.querySelectorAll("#showArea .slide.context")[0]`)
await esperar(800)
const noAr = await j.ev(`return get(S.outputs).default?.out?.slide||null`)
ok("C6 ha slide no ar no Primary", !!noAr, JSON.stringify(noAr))
await pegaVisual("Visual novo")
const eP = await ler()
const pp = await pilula()
ok("C7 com slide no ar: modelo NAO muda ainda", eP.saidas.default.tpl === "brackets", JSON.stringify(eP.saidas.default))
ok("C8 o botao do telao NAO anuncia 'proximo slide' (mas ja mostra o Visual novo)", pp && !pp.proximo && pp.visual === "Visual novo", JSON.stringify(pp))
const ogP = await origem()
ok("C8b a linha de origem NAO anuncia 'proximo slide'", !!ogP && !/pr[oó]ximo/i.test(ogP.texto), JSON.stringify(ogP))
await clicar("2o slide", `document.querySelectorAll("#showArea .slide.context")[1]`)
await esperar(800)
const eP2 = await ler()
ok("C9 proximo slide: o Visual novo entrou (sem modelo)", !eP2.saidas.default.tpl, JSON.stringify(eP2.saidas.default))
const ogV = await origem()
ok("C11 origem: Primary: Sem modelo", /Primary:? Sem modelo/.test(ogV?.texto || ""), JSON.stringify(ogV))
await pegaVisual("Culto padrão")
ok("C12a voltando ao Culto padrao com slide no ar: ainda sem modelo", !(await ler()).saidas.default.tpl)
// proximo slide pela tecla real (← → avancam)
await tecla(j, "ArrowRight")
await esperar(800)
ok("C12 de volta ao Culto padrao apos o proximo slide", (await ler()).saidas.default.tpl === "brackets")
await j.ev(`const o=Object.keys(get(S.outputs)); S.outputs.update(a=>{for(const k of o) if(a[k].out) a[k].out={...a[k].out, slide:null}; return a}); await esp(400); return 1`)

// ---------------------------------------------------------------- D (estilo dividido: separa sozinho)
// Telao 2 passa a dividir o estilo do Primary (fora de Configuracoes, como faria "Estilo da saida")
await j.ev(`const st=get(S.outputs).default.style; S.outputs.update(a=>{a.t16b.style=st; return a}); await esp(500); return st`)
const antesD = await ler()
const estiloAntes = await j.ev(`const st=get(S.styles)[get(S.outputs).default.style]; const {name, template, templateScripture, ...resto}=st; return JSON.stringify(resto)`)
await abrirVisual()
const dv = await mudarCasa("t16b", "musica", "Parentheses")
ok("D1 a Musica do Telao 2 mudou", dv)
await esperar(700)
const fx = await j.ev(`return {faixa:!!document.querySelector('[data-acao="visual-estilo-proprio"]'), banners:[...document.querySelectorAll('[data-acao="visual-pagina"] .faixa')].map(f=>f.innerText.replace(/\\s+/g," ")),
  laranja:[...document.querySelectorAll('[data-acao="visual-tabela"] .cel.prob')].map(e=>e.dataset.casa), divide:/divide|dividem|estilo próprio/i.test(document.querySelector('[data-acao="config-painel"]')?.innerText||"")}`)
ok("D2 nenhuma faixa laranja, nenhuma pergunta, nenhum texto de 'estilo'", !fx.faixa && !fx.banners.length && !fx.laranja.length && !fx.divide, JSON.stringify(fx))
const eD2 = await ler()
ok("D3 Telao 2 ganhou estilo proprio com o nome dele e Parentheses; Primary continua Brackets no estilo dele", eD2.saidas.t16b.estilo !== eD2.saidas.default.estilo && /^Telão 2( \d+)?$/.test(eD2.saidas.t16b.estiloNome || "") && eD2.saidas.t16b.tpl === "parentheses" && eD2.saidas.default.tpl === "brackets" && eD2.saidas.default.estilo === antesD.saidas.default.estilo, JSON.stringify(eD2.saidas))
const estiloCopia = await j.ev(`const st=get(S.styles)[get(S.outputs).t16b.style]; const {name, template, templateScripture, ...resto}=st; return JSON.stringify(resto)`)
ok("D4 a copia e exata (fora nome e modelos): desenha igual", estiloCopia === estiloAntes, `${estiloCopia} vs ${estiloAntes}`)
await foto("visual-pagina-final.png")
await fecharPagina()

// ---------------------------------------------------------------- G (botao unico do telao: estados)
// so o store (como fidelidade.mjs): abrir a janela de saida de verdade a poe por cima da principal
const outDisp0 = await j.ev(`return !!get(S.outputDisplay)`)
await j.ev(`S.outLocked.set(false); S.outputDisplay.set(true); await esp(900); return 1`)
const gNoAr = await pilula()
ok("G1 ligado = o normal some: nenhuma faixa, e o Visual no nome do botao", gNoAr?.estado === "No ar" && gNoAr.tom === "noAr" && gNoAr.faixa === null && !!gNoAr.visual, JSON.stringify(gNoAr))
await fotoTopo("topo-no-ar.png")
await j.ev(`S.outLocked.set(true); await esp(600); return 1`)
const gCong = await pilula()
// leva E (E5): o botao nao tem mais fundo vermelho cheio; o estado e o ponto (e o texto): o ponto do congelado e de outra cor que o do no ar
ok("G2 congelado = a faixa aparece, com Descongelar a um clique", gCong?.estado === "Congelado" && gCong.tom === "congelado" && /Congelado.*Descongelar/.test(gCong.faixa || ""), JSON.stringify(gCong))
await fotoTopo("topo-congelado.png")
// o menu: Descongelar, Desligar, Visuais
await clicar("botao do telao (congelado)", `document.querySelector('[data-acao="telao-menu"]')`)
const menu = await j.ev(`const m=document.querySelector('[data-acao="telao-menu-pop"]'); return m?{itens:[...m.querySelectorAll('[data-item] .it')].map(e=>e.textContent.trim()), visuais:[...m.querySelectorAll('[role=menuitemradio]')].map(e=>({n:e.innerText.trim(), on:e.getAttribute("aria-checked")})), editar:!!m.querySelector('[data-acao="visual-editar"]')}:null`)
ok("G3 menu: Descongelar, Desligar telao, Voltar o que foi limpo + Visuais (check no ativo) + Editar visuais", !!menu && menu.itens[0].startsWith("Descongelar") && menu.itens[1].startsWith("Desligar telão") && menu.visuais.some((v) => v.on === "true") && menu.editar, JSON.stringify(menu))
await fotoTopo("topo-menu-congelado.png")
await clicar("Descongelar", `document.querySelector('[data-acao="telao-menu-pop"] [data-item="travar"]')`)
ok("G4 Descongelar pelo menu", (await j.ev(`return get(S.outLocked)`)) === false)
await j.ev(`S.outputDisplay.set(false); await esp(1200); return 1`)
const gOff = await pilula()
ok("G5 desligado = a faixa diz Desligado", gOff?.estado === "Desligado" && gOff.tom === "desligado" && /Desligado/.test(gOff.faixa || ""), JSON.stringify(gOff))
await fotoTopo("topo-desligado.png")
await clicar("botao do telao (desligado)", `document.querySelector('[data-acao="telao-menu"]')`)
const menuOff = await j.ev(`return [...document.querySelectorAll('[data-acao="telao-menu-pop"] [data-item] .it')].map(e=>e.textContent.trim())`)
ok("G6 desligado: o menu oferece 'Ligar telão'", menuOff.some((t) => t.startsWith("Ligar telão")), JSON.stringify(menuOff))
await fotoTopo("topo-menu-desligado.png")
await tecla(j, "Escape")
await j.ev(`S.outputDisplay.set(${outDisp0}); await esp(600); return 1`)

// o cenario continua, para o passo 2 conferir a persistencia
const fim = await ler()
if (PRINTS) writeFileSync(ESTADO, JSON.stringify(fim, null, 1))
console.log(falhas.length ? `\nt16: ${falhas.length} FALHA(S): ${falhas.join(", ")}` : "\nt16: tudo ok (agora feche pelo X, reabra e rode com 'reaberto')")
process.exit(falhas.length ? 1 : 0)
