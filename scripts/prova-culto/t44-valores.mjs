// Leva 41 (aprovo André 16/dez, VALORES-mockup.html): a janela nova de Valores dinamicos, em lista com abas. Contra o Show de dev (CDP),
// perfil de teste (FS_PERFIL_DIR). Cliques e teclas REAIS (localizar + clicarEm, Input.insertText).
//   node scripts/prova-culto/t44-valores.mjs
//   A  abre no lugar do popup do FreeShow; abas a esquerda (Tudo + grupos) com contagem; nenhum link "Todos os codigos"
//   B  aba Lista: foto, nome, extra + o campo novo da ultima Lista (turma); clicar Nome poe {lista_nome} no cursor e fecha
//   C  "Tudo": EXIF e Interacao comecam fechados; clicar o cabecalho abre/fecha e a janela lembra ao reabrir
//   D  Enter em "Tudo" sem busca nao poe nada; busca procura em tudo (mesmo com uma aba escolhida); Enter poe o primeiro; Ctrl + clique poe e continua
//   E  previa ao vivo da Lista (1a entrada) e da hora; Esc fecha
//   F  nada sobrou: modelo de teste apagado, guardados limpos
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(800)
const clicar = async (nome, expr, mods = 0) => {
    const l = await localizar(j, expr)
    ok("clique: " + nome, l.ok, l.motivo)
    if (l.ok) {
        if (mods) {
            for (const type of ["mousePressed", "mouseReleased"]) await j.enviar("Input.dispatchMouseEvent", { type, x: l.x, y: l.y, button: "left", clickCount: 1, modifiers: mods })
        } else await clicarEm(j, l.x, l.y)
    }
    await esperar(400)
    return l.ok
}
const digitar = async (texto) => {
    await j.enviar("Input.insertText", { text: texto })
    await esperar(300)
}
const sel = (s) => `document.querySelector(${JSON.stringify(s)})`
const linha = (codigo) => `[...document.querySelectorAll('[data-acao="valor-pt"]')].find(e=>e.dataset.valor===${JSON.stringify(codigo)})`
const aberta = () => j.ev(`return !!document.querySelector('[data-acao="valores-dinamicos"]')`)
const texto = () => j.ev(`return get(S.templates).zz_t44.items[0].lines[0].text.map(t=>t.value).join("")`)
const abrirJanela = (pos) => j.ev(`S.popupData.set({obj:{contextElem:document.querySelector(".editItem")}, caret:{line:0,pos:${pos}}}); S.activePopup.set("dynamic_values"); await esp(600); return 1`)
const grupos = () => j.ev(`return [...document.querySelectorAll('[data-acao="valores-dinamicos"] .grupo[data-grupo]')].map(g=>({id:g.dataset.grupo, linhas:g.querySelectorAll('[data-acao="valor-pt"]').length}))`)

try {
    await j.ev(`localStorage.removeItem("aliancaValoresFechados"); localStorage.removeItem("aliancaValoresAba");
        const L=await import(U("utils/aliancaSirvoLista"));
        L.ultimaListaRecebida.set({showId:"sl_t44", titulo:"Formandos t44", metas:[{item:"i1",ordem:1,campos:{nome:"Ana Souza",turma:"2026"},arquivos:{foto:{versao_id:"v",caminho:"C:/x/ana.jpg",estado:"ok"}}}]});
        S.templates.update(a=>{a.zz_t44={name:"zz t44",category:"alianca_lista",items:[{type:"text",style:"top:100px;left:100px;width:800px;height:200px;",lines:[{align:"",text:[{value:"Nome: ",style:"font-size:80px;"}]}]}]}; return a})
        S.activeEdit.set({type:"template",id:"zz_t44",items:[]}); T.trocarTela("edit","segmentado"); await esp(1500); return 1`)

    // A
    await abrirJanela(6)
    ok("A janela em português no lugar do popup", (await aberta()) && (await j.ev(`return get(S.activePopup)===null`)))
    const abas = await j.ev(`return [...document.querySelectorAll('[data-acao="valores-aba"]')].map(b=>b.dataset.aba+":"+b.querySelector("i").textContent)`)
    ok(
        "A abas com contagem (Tudo, Lista, Slide, Hora, Culto, Variáveis, Mídia, EXIF, Interação)",
        ["tudo", "lista", "slide", "hora", "culto", "variaveis", "midia", "exif", "interacao"].every((a) => abas.some((x) => x.startsWith(a + ":"))),
        abas.join(" ")
    )
    ok("A sem Bíblia fora de modelo de Bíblia", !abas.some((x) => x.startsWith("biblia:")))
    ok("A modelo da Lista: a Lista é a 1ª aba depois de Tudo", abas[1]?.startsWith("lista:"), abas.join(" "))
    ok("A sem link para o popup antigo", await j.ev(`return !document.querySelector('[data-acao="valores-codigos"]')`))

    // B
    await clicar("aba Lista", `[...document.querySelectorAll('[data-acao="valores-aba"]')].find(b=>b.dataset.aba==="lista")`)
    const daLista = await j.ev(`return [...document.querySelectorAll('[data-acao="valor-pt"]')].map(e=>e.dataset.valor)`)
    ok("B Lista: foto, nome, extra e turma (campo novo)", JSON.stringify(daLista) === JSON.stringify(["{lista_foto}", "{lista_nome}", "{lista_extra}", "{lista_turma}"]), daLista.join(" "))
    const previaNome = await j.ev(`return ${linha("{lista_nome}")}?.querySelector(".previa")?.textContent.trim()`)
    const previaFoto = await j.ev(`return ${linha("{lista_foto}")}?.querySelector(".previa")?.textContent.trim()`)
    ok("E prévia da Lista pela 1ª entrada", previaNome === "Ana Souza" && previaFoto === "(ana.jpg)", `${previaNome} | ${previaFoto}`)
    await clicar("Nome", linha("{lista_nome}"))
    ok("B {lista_nome} entrou no cursor e a janela fechou", (await texto()) === "Nome: {lista_nome}" && !(await aberta()), await texto())

    // C
    await abrirJanela(0)
    ok("C reabre na aba que ficou (Lista)", await j.ev(`return document.querySelector('[data-acao="valores-aba"].on')?.dataset.aba === "lista"`))
    await clicar("aba Tudo", `[...document.querySelectorAll('[data-acao="valores-aba"]')].find(b=>b.dataset.aba==="tudo")`)
    let g = await grupos()
    ok("C EXIF e Interação começam fechados; Slide aberto", g.find((x) => x.id === "exif")?.linhas === 0 && g.find((x) => x.id === "interacao")?.linhas === 0 && g.find((x) => x.id === "slide")?.linhas > 10, JSON.stringify(g))
    await clicar("cabeçalho EXIF", `document.querySelector('[data-acao="valores-grupo"][data-grupo="exif"]')`)
    await clicar("cabeçalho Slide", `document.querySelector('[data-acao="valores-grupo"][data-grupo="slide"]')`)
    g = await grupos()
    ok("C clique abre EXIF e fecha Slide", g.find((x) => x.id === "exif")?.linhas > 10 && g.find((x) => x.id === "slide")?.linhas === 0, JSON.stringify(g))
    await tecla(j, "Escape")
    await esperar(300)
    ok("E Esc fecha", !(await aberta()))
    await abrirJanela(0)
    g = await grupos()
    ok("C lembra ao reabrir", g.find((x) => x.id === "exif")?.linhas > 10 && g.find((x) => x.id === "slide")?.linhas === 0, JSON.stringify(g))

    // D
    await tecla(j, "Enter")
    await esperar(300)
    ok("D Enter em Tudo sem busca não põe nada", (await texto()) === "Nome: {lista_nome}" && (await aberta()), await texto())
    await clicar("aba Culto", `[...document.querySelectorAll('[data-acao="valores-aba"]')].find(b=>b.dataset.aba==="culto")`)
    await clicar("busca", sel('[data-acao="valores-busca"]'))
    await digitar("dia da semana")
    const achados = await j.ev(`return [...document.querySelectorAll('[data-acao="valor-pt"]')].map(e=>e.dataset.valor)`)
    ok("D busca procura em tudo (aba Culto escolhida, achou na Hora)", JSON.stringify(achados) === JSON.stringify(["{time_str_day}"]), achados.join(" "))
    const previaDia = await j.ev(`return ${linha("{time_str_day}")}?.querySelector(".previa")?.textContent.trim()`)
    ok("E prévia ao vivo da hora (dia da semana)", !!previaDia && previaDia !== "—" && !previaDia.startsWith("ex.:"), previaDia)
    await tecla(j, "Enter")
    await esperar(400)
    ok("D Enter põe o primeiro e fecha", (await texto()) === "{time_str_day}Nome: {lista_nome}" && !(await aberta()), await texto())
    await abrirJanela(0)
    await clicar("busca", sel('[data-acao="valores-busca"]'))
    await digitar("ano")
    await clicar("Ano (Ctrl)", linha("{time_year}"), 2)
    ok("D Ctrl + clique põe e continua aberta", (await texto()).startsWith("{time_year}") && (await aberta()), await texto())
    await clicar("fechar", sel('[data-acao="valores-fechar"]'))
    ok("D fechar (×)", !(await aberta()))
} catch (e) {
    ok("sem exceção", false, String(e?.stack || e))
} finally {
    // F
    await j.ev(`localStorage.removeItem("aliancaValoresFechados"); localStorage.removeItem("aliancaValoresAba");
        const L=await import(U("utils/aliancaSirvoLista")); L.ultimaListaRecebida.set(null);
        S.activeEdit.set({type:"show",items:[]}); S.templates.update(a=>{delete a.zz_t44; return a}); await esp(300); return 1`)
    ok("F modelo de teste apagado", await j.ev(`return !get(S.templates).zz_t44`))
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
