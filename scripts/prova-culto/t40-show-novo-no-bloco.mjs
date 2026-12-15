// Leva K, parte B (B6): nenhuma porta põe no roteiro sem o operador escolher o bloco. Todo show criado com `remember` (historyHelpers.select →
// gancho showNovoNoRoteiro → aliancaShowNovoNoBloco) abre o seletor "Adicionar em qual bloco?" SEM nada marcado; só o soltar fica onde soltou.
// Fumaça contra o Show de dev (CDP, FS_CDP_PORTA) no perfil de prova (FS_PERFIL_DIR), 1920x1080. Teclas e cliques REAIS (lib.mjs); o que não tem
// gesto (importação assíncrona, o soltar da Bíblia) é chamado pela CDP com o MESMO módulo que a janela usa. Zero escritas em outputs em todos.
// NUNCA rodar com o AliançaShow instalado aberto, nem nos dados reais (Documentos\AliancaShow, %APPDATA%\aliancashow).
//   FS_PERFIL_DIR=C:/prova-perfil-k FS_CDP_PORTA=9232 node scripts/prova-culto/t40-show-novo-no-bloco.mjs
// O culto da prova (t40culto: Abertura, Louvor, Palavra) é criado AQUI no perfil de prova e apagado no fim.
//   A  Ctrl+clique no "+ Novo" (aba Shows): o seletor abre SEM marca; Enter sozinho não põe ("Escolha um bloco")
//   B  Esc → roteiro igual, aviso "ficou só na biblioteca"
//   C  de novo: ↓ + Enter → entra no fim de Abertura; o roteiro destaca o show (activeShow.index)
//   D  Ctrl+Z, Ctrl+Z → tira do roteiro e depois apaga; Ctrl+Y, Ctrl+Y → volta à biblioteca SEM seletor e depois ao bloco
//   E  Criar show vazio (Ctrl+N → janela Novo show, nome, Ctrl+Enter): o seletor abre DEPOIS que a janela fecha
//   F  letra colada (convertText, o caminho do Criar show e do colar): seletor sem marca
//   G  Ctrl+N na Bíblia (Ctrl+K "Joao 3.16" Ctrl+Enter abre na Bíblia; Ctrl+N): seletor sem marca
//   H  assíncrono (importHelpers.setTempShows pela CDP: history + activePopup.set(null) na mesma tarefa): seletor sem marca
//   I  2º pedido com o seletor aberto (setTempShows no meio): o 1º NÃO fecha calado (reabre, aviso), o 2º vem depois, cada um no seu bloco
//   J  janela do operador aberta na criação: aviso na hora (falha alta), nenhum seletor, nada no roteiro
//   K  soltar (remember com replacePlaceholder, o que dropActions grava): entra onde soltou, sem seletor
//   L  zero escritas em outputs; nenhuma falha alta fora da esperada em J
import { abrir, esperar, localizar, perfilDaProva, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const CULTO = "t40culto"

const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (!/prova-perfil/i.test(dados) && !dados.toLowerCase().startsWith(PERFIL.toLowerCase())) throw new Error("recusado: o app não está no perfil de prova: " + dados)

const dom = (e) => j.ev(`return ${e}`)
const nomeDe = `(s)=>s.type==="section"?"<"+(s.name||"")+">":(get(S.shows)[s.id]?.name||s.id)`
// o roteiro como texto: "<Bloco> | Nome do show | ..." (nomes podem ter espaço: o separador é " | ")
const itens = () => j.ev(`return (get(S.projects)[${JSON.stringify(CULTO)}]?.shows||[]).map(${nomeDe})`)
const lista = async () => (await itens()).join(" | ")
const L0 = "<Abertura> | <Louvor> | <Palavra>"
const seletorAberto = () => dom(`!!document.querySelector('[data-acao=lista-de-blocos]')`)
const marcada = () => dom(`document.querySelector('[data-acao=lista-de-blocos] [aria-selected=true]')?.innerText.trim() || null`)
const subtitulo = () => dom(`(get(S.popupData)?.blocos?.subtitulo) || null`)
const temShow = (nome) => dom(`Object.values(get(S.shows)).some(s=>s.name===${JSON.stringify(nome)})`)
const escritas = () => j.ev(`return window.__t40n`)
// o aviso mais novo é o primeiro do histórico (Toast.svelte passa cada mensagem para aliancaAvisos)
const avisos = async () => {
    await esperar(300)
    return j.ev(`const A=await import(U("utils/aliancaAvisos")); const t=get(A.historicoDeAvisos).map(a=>a.texto); A._zerarAvisos(); return t`)
}
const falhasAltas = () => j.ev(`const F=await import(U("utils/aliancaFalha")); return get(F.falhas).map(f=>f.origem+"×"+f.vezes)`)
const semFoco = () => j.ev(`document.activeElement?.blur?.(); return 1`)
/** espera o seletor abrir (o show novo abre no setTimeout 0 depois da criação; a criação da Bíblia é assíncrona) */
async function esperaSeletor(ms = 3000) {
    for (let t = 0; t < ms / 100; t++) {
        if (await seletorAberto()) return true
        await esperar(100)
    }
    return false
}
/** ↓ (marca o 1º = Abertura) N vezes e Enter */
async function escolherCom(setas) {
    await esperar(400)
    for (let i = 0; i < setas; i++) await tecla(j, "ArrowDown")
    await tecla(j, "Enter")
    await esperar(700)
}
async function ctrlClique(x, y) {
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x, y })
    await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1, modifiers: 2 })
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1, modifiers: 2 })
}
/** um show pela importação assíncrona (o mesmo setTempShows do PDF→show, lessons, chordpro, csv...) */
const importar = (nome) => j.ev(`const IH=await import(U("converters/importHelpers")); const {ShowObj}=await import(U("classes/Show")); const sh=new ShowObj(); sh.name=${JSON.stringify(nome)}; IH.setTempShows([{id:"t40_"+Math.random().toString(36).slice(2,8), show:sh}], {suppressFinishedToast:true}); return 1`)

try {
    // ---------- preparo: o culto da prova, Mostrar, aba Shows, contador de escritas em outputs
    await j.ev(`S.activePopup.set(null); S.quickSearchActive.set(false); S.outLocked.set(false); T.trocarTela("show","segmentado")
S.projects.update(p=>{p[${JSON.stringify(CULTO)}]={name:"Culto T40", created:Date.now(), modified:Date.now(), shows:[{id:"t40a",type:"section",name:"Abertura"},{id:"t40b",type:"section",name:"Louvor"},{id:"t40c",type:"section",name:"Palavra"}]}; return p})
S.activeProject.set(${JSON.stringify(CULTO)}); S.activeShow.set(null); S.activeDrawerTab.set("shows")
window.__t40n=0; S.outputs.subscribe(()=>window.__t40n++); await esp(1200); return 1`)
    await avisos()
    const e0 = await escritas()
    const falhasAntes = await falhasAltas()
    ok("0 o culto da prova está aberto com 3 blocos", (await lista()) === L0, await lista())

    // ---------- A: Ctrl+clique no "+ Novo"
    // a aba Shows do FreeShow (drawer/pages/Shows.svelte, com o "+ Novo") nao aparece no painel da biblioteca do AliançaShow; o caminho do
    // Ctrl+clique continua no codigo. Com o botao fora da tela a prova faz a MESMA chamada do createShow com ctrl (history UPDATE com remember)
    const NOVO_CTRL = `const H=await import(U("components/helpers/history")); const {ShowObj}=await import(U("classes/Show")); const a=get(S.activeShow); H.history({ id:"UPDATE", newData:{ data:new ShowObj(), remember:{ project:get(S.activeProject), index: a?.index===undefined ? undefined : a.index+1 } }, location:{ page:"show", id:"show" } }); return 1`
    const novoComCtrl = async () => {
        const b = await localizar(j, `[...document.querySelectorAll('button')].find(b=>String(b.className).includes('#drawer_new_show'))`)
        if (b.ok) await ctrlClique(b.x, b.y)
        else await j.ev(NOVO_CTRL)
        return b.ok
    }
    const nShows = await dom(`Object.keys(get(S.shows)).length`)
    const botao = await novoComCtrl()
    console.log(botao ? 'A0 Ctrl+clique no botão "+ Novo" da aba Shows' : 'A0 "+ Novo" da aba Shows fora da tela: a mesma chamada do Ctrl+clique (createShow ctrl)')
    ok("A1 Ctrl+clique no + Novo: o seletor abre", await esperaSeletor(), `shows ${nShows}→${await dom(`Object.keys(get(S.shows)).length`)}`)
    ok("A2 ... SEM nada marcado", (await marcada()) === null, String(await marcada()))
    ok("A3 ... e o roteiro ainda não mudou", (await lista()) === L0, await lista())
    await tecla(j, "Enter")
    await esperar(500)
    ok('A4 Enter sozinho não põe: "Escolha um bloco" e o seletor segue aberto', (await seletorAberto()) && (await lista()) === L0 && (await dom(`!!document.querySelector('[data-acao=escolha-um-bloco]')`)), await lista())

    // ---------- B: Esc
    await tecla(j, "Escape")
    await esperar(500)
    const tB = await avisos()
    ok("B1 Esc fecha o seletor e o roteiro fica igual", !(await seletorAberto()) && (await lista()) === L0, await lista())
    ok(
        'B2 aviso "ficou só na biblioteca"',
        tB.some((t) => /ficou só na biblioteca \(não entrou no roteiro\)/.test(t)),
        JSON.stringify(tB)
    )
    ok("B3 o show ficou na biblioteca", (await dom(`Object.keys(get(S.shows)).length`)) === nShows + 1)

    // ---------- C: de novo, ↓ + Enter
    await j.ev(`S.activeShow.set(null); return 1`)
    await novoComCtrl()
    const abriuC = await esperaSeletor()
    const idC = await dom(`get(S.activeShow)?.id || null`)
    await escolherCom(1)
    const LC = await lista()
    // show novo sem nome: a lista mostra o id (o mesmo nomeDe)
    const nomeC = await dom(`get(S.shows)[${JSON.stringify(idC)}]?.name || ${JSON.stringify(idC)}`)
    ok("C1 ↓ + Enter: o show novo entra no fim de Abertura", abriuC && !!idC && LC === `<Abertura> | ${nomeC} | <Louvor> | <Palavra>`, LC)
    ok("C2 o roteiro destaca o show novo (activeShow.index = posição dele)", (await dom(`(()=>{const a=get(S.activeShow); const l=get(S.projects)[${JSON.stringify(CULTO)}].shows; return !!a && a.id===${JSON.stringify(idC)} && l[a.index]?.id===a.id})()`)) === true, await dom(`JSON.stringify(get(S.activeShow))`))

    // ---------- D: Ctrl+Z, Ctrl+Z, Ctrl+Y, Ctrl+Y
    await semFoco()
    await tecla(j, "z", { ctrl: true })
    await esperar(500)
    ok("D1 1º Ctrl+Z: sai do roteiro, continua na biblioteca", (await lista()) === L0 && (await dom(`!!get(S.shows)[${JSON.stringify(idC)}]`)), await lista())
    await tecla(j, "z", { ctrl: true })
    await esperar(500)
    ok("D2 2º Ctrl+Z: o show é apagado", !(await dom(`!!get(S.shows)[${JSON.stringify(idC)}]`)) && (await lista()) === L0)
    await tecla(j, "y", { ctrl: true })
    await esperar(800)
    ok("D3 1º Ctrl+Y: o show volta à biblioteca SEM seletor e fora do roteiro", (await dom(`!!get(S.shows)[${JSON.stringify(idC)}]`)) && !(await seletorAberto()) && (await lista()) === L0, await lista())
    await tecla(j, "y", { ctrl: true })
    await esperar(600)
    ok("D4 2º Ctrl+Y: volta ao bloco (Abertura)", (await lista()) === LC && !(await seletorAberto()), await lista())
    await avisos()

    // ---------- E: Criar show vazio pela janela Novo show
    const LE = await lista()
    // o Ctrl+N vai pelo createNew (shortcuts.ts): sem seleção e sem área focada, ele abre a janela Novo show
    await j.ev(`S.activeShow.set(null); S.selected.set({id:null,data:[]}); S.focusedArea.set(""); return 1`)
    await semFoco()
    await tecla(j, "n", { ctrl: true })
    await esperar(600)
    const janelaE = await dom(`get(S.activePopup)`)
    ok("E0 Ctrl+N abre a janela Novo show", janelaE === "show", String(janelaE))
    await j.ev(`document.querySelector('[data-janela=novo-show] input.edit')?.focus(); return 1`)
    await j.enviar("Input.insertText", { text: "T40 Vazio" })
    await esperar(200)
    await tecla(j, "Enter", { ctrl: true })
    const abriuE = await esperaSeletor()
    ok("E1 Ctrl+Enter (criar vazio): a janela fecha e o seletor abre depois, sem marca", abriuE && (await marcada()) === null && (await subtitulo()) === "T40 Vazio" && (await lista()) === LE, `${await subtitulo()} ${await lista()}`)
    await escolherCom(2)
    ok("E2 ↓↓ + Enter: entra no fim de Louvor", (await lista()) === LE.replace("<Palavra>", "T40 Vazio | <Palavra>"), await lista())

    // ---------- F: letra colada (convertText com open: o Criar show e o colar)
    const LF = await lista()
    await j.ev(`const TX=await import(U("converters/txt")); TX.convertText({ name:"T40 Letra", text:"Primeira linha\\nSegunda linha" }); return 1`)
    ok("F1 letra colada: o seletor abre sem marca", (await esperaSeletor()) && (await marcada()) === null && (await subtitulo()) === "T40 Letra")
    await tecla(j, "Escape")
    await esperar(500)
    ok("F2 Esc: na biblioteca, roteiro igual", (await temShow("T40 Letra")) && (await lista()) === LF, await lista())
    await avisos()

    // ---------- G: Ctrl+N na Bíblia
    const LG = await lista()
    await tecla(j, "k", { ctrl: true })
    await esperar(400)
    await j.ev(`document.querySelector('[data-acao=spotlight-campo]')?.select(); return 1`)
    await j.enviar("Input.insertText", { text: "Joao 3.16" })
    await esperar(1500)
    await tecla(j, "Enter", { ctrl: true })
    await esperar(1800)
    const naBiblia = await dom(`get(S.activeDrawerTab)==="scripture"`)
    await semFoco()
    await tecla(j, "n", { ctrl: true })
    const abriuG = await esperaSeletor(4000)
    ok("G1 Ctrl+N na Bíblia: o seletor abre sem marca", naBiblia && abriuG && (await marcada()) === null && (await lista()) === LG, `naBiblia=${naBiblia} abriu=${abriuG} ${await lista()}`)
    if (abriuG) await escolherCom(3)
    const IG = await itens()
    ok("G2 ↓↓↓ + Enter: o versículo entra no fim de Palavra", abriuG && (await lista()).startsWith(LG + " | ") && IG.length === LG.split(" | ").length + 1 && !IG[IG.length - 1].startsWith("<"), await lista())
    await j.ev(`S.activeDrawerTab.set("shows"); S.quickSearchActive.set(false); return 1`)
    await avisos()

    // ---------- H: assíncrono (setTempShows)
    const LH = await lista()
    await importar("T40 Importado")
    ok("H1 importação de um show (setTempShows): o seletor abre sem marca, mesmo com o activePopup.set(null) da importação", (await esperaSeletor()) && (await marcada()) === null && (await subtitulo()) === "T40 Importado")
    await tecla(j, "Escape")
    await esperar(500)
    ok("H2 Esc: na biblioteca, roteiro igual", (await temShow("T40 Importado")) && (await lista()) === LH, await lista())
    await avisos()

    // ---------- I: 2º pedido com o seletor aberto
    const LI = await lista()
    await importar("T40 Primeiro")
    await esperaSeletor()
    await importar("T40 Segundo")
    await esperar(600)
    const tI = await avisos()
    ok("I1 o 2º pedido (setTempShows fecha a janela) não cancela o 1º: o seletor reabre para ele", (await seletorAberto()) && (await subtitulo()) === "T40 Primeiro", `${await subtitulo()} ${JSON.stringify(tI)}`)
    ok("I2 ... com o aviso de reabrir, e sem o aviso de cancelado", tI.some((t) => /abrindo de novo/.test(t)) && !tI.some((t) => /T40 Primeiro" ficou só na biblioteca/.test(t)), JSON.stringify(tI))
    await escolherCom(1)
    const abriuI = await esperaSeletor()
    ok("I3 depois do 1º, o seletor do 2º (fila), sem marca", abriuI && (await subtitulo()) === "T40 Segundo" && (await marcada()) === null, String(await subtitulo()))
    await escolherCom(3)
    const II = await itens()
    ok("I4 cada um no bloco escolhido: Primeiro no fim de Abertura, Segundo no fim de Palavra", II.indexOf("T40 Primeiro") === II.indexOf("<Louvor>") - 1 && II[II.length - 1] === "T40 Segundo" && II.length === LI.split(" | ").length + 2, II.join(" | "))

    // ---------- J: janela do operador aberta na criação
    const LJ = await lista()
    await j.ev(`S.activePopup.set("alianca_varias"); await esp(400); return 1`)
    await j.ev(`const TX=await import(U("converters/txt")); TX.convertText({ name:"T40 Com Janela", text:"Uma linha" }); return 1`)
    await esperar(500)
    const tJ = await avisos()
    const falhasJ = await falhasAltas()
    ok(
        "J1 com a janela do operador aberta: aviso NA HORA (criado na biblioteca, NÃO entrou)",
        tJ.some((t) => /"T40 Com Janela" foi criado na biblioteca e NÃO entrou no roteiro/.test(t)),
        JSON.stringify(tJ)
    )
    ok("J2 ... falha alta registrada, nenhum seletor por cima, roteiro igual", falhasJ.some((f) => f.startsWith("show-novo-no-bloco")) && (await dom(`get(S.activePopup)`)) === "alianca_varias" && (await lista()) === LJ, `${JSON.stringify(falhasJ)} ${await lista()}`)
    await j.ev(`S.activePopup.set(null); await esp(300); return 1`)

    // ---------- K: o soltar (o remember que dropActions grava para a Bíblia solta no roteiro)
    const LK = await lista()
    await j.ev(`const H=await import(U("components/helpers/history")); const {ShowObj}=await import(U("classes/Show")); const sh=new ShowObj(); sh.name="T40 Solto"; const l=get(S.projects)[${JSON.stringify(CULTO)}].shows; const i=l.findIndex(s=>s.id==="t40b"); H.history({ id:"UPDATE", newData:{ data: sh, remember:{ project: ${JSON.stringify(CULTO)}, index: i + 1, replacePlaceholder: false } }, location:{ page:"show", id:"show" } }); return 1`)
    await esperar(900)
    const LK2 = await lista()
    ok("K1 soltar: entra onde soltou (logo depois do cabeçalho Louvor), sem seletor", !(await seletorAberto()) && LK2.includes("<Louvor> | T40 Solto") && LK2.split(" | ").length === LK.split(" | ").length + 1, LK2)

    // ---------- L
    ok("L1 nenhuma escrita em outputs em toda a rodada", (await escritas()) === e0, `${e0}→${await escritas()}`)
    const novasFalhas = (await falhasAltas()).filter((f) => !falhasAntes.includes(f) && !f.startsWith("show-novo-no-bloco"))
    ok("L2 nenhuma falha alta fora da esperada (J)", novasFalhas.length === 0, JSON.stringify(novasFalhas))
} catch (e) {
    console.log("ERRO", e.stack || e.message)
    falhas.push("erro: " + e.message)
} finally {
    try {
        await j.ev(`S.activePopup.set(null); S.quickSearchActive.set(false); if (get(S.activeProject)===${JSON.stringify(CULTO)}) S.activeProject.set(null); S.projects.update(p=>{delete p[${JSON.stringify(CULTO)}]; return p}); return 1`)
    } catch {}
    j.fechar()
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
