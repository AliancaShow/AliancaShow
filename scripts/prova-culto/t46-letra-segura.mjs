// t46 (leva 44): a letra digitada nao se perde nem se suja, e juntar com o slide no ar nao troca a letra do telao.
// node t46-letra-segura.mjs  (FS_CDP_PORTA; FS_PERFIL_DIR = raiz do perfil de prova, com data/Shows)
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const PASTA = join(process.env.FS_PERFIL_DIR, "data", "Shows")
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setFocusEmulationEnabled", { enabled: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
const noDisco = (t) => readdirSync(PASTA).some((f) => readFileSync(join(PASTA, f), "utf8").includes(t))
const ateDisco = async (t, quero, s = 40) => {
    for (let i = 0; i < s; i++) {
        if (noDisco(t) === quero) return i
        await esperar(1000)
    }
    return -1
}

const id = await j.ev(`const L=await import(U("components/helpers/setShow")); const id=Object.keys(get(S.shows)).find(i=>!get(S.shows)[i].private); await L.loadShows([id]); MODO("culto"); S.activeShow.set({id,type:"show"}); await esp(8000); return id`)
const slides = () => j.ev(`return JSON.stringify(get(S.showsCache)[${JSON.stringify(id)}].slides)`)
const editar = (ms) => j.ev(`await T.trocarTela("edit","segmentado"); await esp(${ms}); return 1`)
const mostrar = () => j.ev(`await T.trocarTela("show","segmentado"); await esp(400); return 1`)
const desfazer = () => j.ev(`const H=await import(U("components/helpers/history")); H.undo(); await esp(600); return 1`)
const inicio = await slides()

// A: espaco e setas de quem vem de Mostrar (la passam o slide) nao escrevem na letra nem empurram a caixa
let sujou = 0
let onde = ""
for (const ms of [60, 300, 900, 1500]) {
    await editar(ms)
    for (const t of [" ", "ArrowRight", "ArrowLeft", "ArrowDown", "ArrowRight", "Backspace"]) await tecla(j, t)
    await esperar(400)
    const agora = await slides()
    if (agora !== inicio) {
        sujou++
        let i = 0
        while (agora[i] === inicio[i]) i++
        onde ||= `${ms} ms: ${inicio.slice(Math.max(0, i - 80), i + 40)} -> ${agora.slice(Math.max(0, i - 80), i + 40)}`
    }
    await mostrar()
}
ok("A espaco, setas e Backspace ao entrar em Editar nao mexem no slide", sujou === 0, `${sujou} de 4 ${onde}`)

// B: Ctrl+S com o cursor na linha grava a linha; o Ctrl+Z tambem chega ao disco
await editar(900)
await j.ev(`;[...document.querySelectorAll("button")].find(b=>b.innerText.trim()==="Letra")?.click(); await esp(700); return 1`)
const linha = await localizar(j, `document.querySelector("input[data-pt]")`)
ok("B a folha Letra abriu", linha.ok, linha.motivo)
if (linha.ok) {
    await clicarEm(j, linha.x, linha.y)
    await j.enviar("Input.insertText", { text: "PROVATEXTO" })
    await tecla(j, "s", { ctrl: true })
    await esperar(600)
    ok("B Ctrl+S grava a linha com o cursor dentro", (await slides()).includes("PROVATEXTO"))
    ok("B o cursor volta para a linha", await j.ev(`return !!document.activeElement?.matches("input[data-pt]")`))
    const t1 = await ateDisco("PROVATEXTO", true)
    ok("B a linha chegou ao disco", t1 >= 0, t1 + " s")
    await j.ev(`document.activeElement?.blur(); return 1`)
    await desfazer()
    ok("B Ctrl+Z devolve a letra", (await slides()) === inicio)
    const t2 = await ateDisco("PROVATEXTO", false)
    ok("B o Ctrl+Z chegou ao disco sozinho", t2 >= 0, t2 + " s")
}

// C: juntar o slide que esta no ar, Ctrl+Z e "mandar de novo": a letra do telao e a mesma
await mostrar()
const c = JSON.parse(
    await j.ev(`const id=${JSON.stringify(id)}; const L=await import(U("utils/aliancaEditarLetra")); const O=await import(U("components/helpers/output")); const H=await import(U("components/helpers/history")); const R=await import(U("components/helpers/show"))
const s=get(S.showsCache)[id]; const alvo=R.getLayoutRef(id).find(r=>(s.slides[r.id].items||[]).some(i=>(i.lines||[]).length>1))?.id; const caixa=s.slides[alvo].items.findIndex(i=>(i.lines||[]).length>1)
const novo=L.cortarSlide(id,alvo,caixa,1); await esp(400); const ref=R.getLayoutRef(id); const index=ref.findIndex(r=>r.id===novo)
const ar=()=>Object.values(get(S.outputs)).find(o=>!o.stageOutput&&o.out?.slide?.foto)?.out.slide
O.setOutput("slide",{id,layout:get(S.showsCache)[id].settings.activeLayout,index,line:0}); await esp(500); const letra=JSON.stringify(ar()?.foto.slide.items)
const ficou=L.juntarNoDeCima(id,novo); await esp(400); const semMexer=JSON.stringify(ar()?.foto.slide.items)===letra; H.undo(); await esp(500); O.refreshOut(true,true); await esp(500)
const r={cortou:!!novo&&index>0,noAr:!!letra,juntou:ficou===alvo,semMexer,mesma:JSON.stringify(ar()?.foto.slide.items)===letra}
const C=await import(U("components/output/clear")); C.clearAll(true); H.undo(); await esp(500); return JSON.stringify(r)`)
)
ok("C cortar, por no ar e juntar", c.cortou && c.noAr && c.juntou, JSON.stringify(c))
ok("C juntar nao muda a letra no ar", c.semMexer)
ok("C Ctrl+Z e mandar de novo: continua a mesma letra no telao", c.mesma)
// D: "Aplicar em todos os slides" e o Desfazer do aviso. Aplicar de novo (nada muda) nao pode oferecer Desfazer: ele apagaria a mudanca anterior
await editar(900)
const caixa = await localizar(j, `document.querySelector(".editArea .item, .editItem")`)
ok("D achei a caixa do slide", caixa.ok, caixa.motivo)
if (caixa.ok) {
    await clicarEm(j, caixa.x, caixa.y)
    await esperar(500)
    await j.ev(`document.activeElement?.blur(); return 1`)
    const antesD = await slides()
    const aplicar = async () => {
        const b = await localizar(j, `document.querySelector('[data-acao="editar-em-todos"]')`)
        if (b.ok) await clicarEm(j, b.x, b.y)
        await esperar(1500)
        return b.ok ? "" : b.motivo
    }
    // muda a letra SO neste slide, como faz a barra do lado (entrada no historico), para haver o que aplicar
    await j.ev(
        `const H=await import(U("components/helpers/history")); const R=await import(U("components/helpers/show")); const id=${JSON.stringify(id)}; const sl=R.getLayoutRef(id)[get(S.activeEdit).slide||0].id; const it=get(S.showsCache)[id].slides[sl].items[0]; const v=it.lines.map(l=>l.text.map(t=>({...t,style:(t.style||"")+"color:#ff8800;"}))); H.history({id:"textStyle",newData:{style:{key:"text",values:[v]}},location:{page:"edit",show:{id,type:"show"},slide:sl,items:[0]}}); await esp(600); return 1`
    )
    const umSo = await slides()
    ok("D um slide ficou diferente", umSo !== antesD)
    const e1 = await aplicar()
    const todos = await slides()
    const laranja = (t) => Object.values(JSON.parse(t)).filter((x) => JSON.stringify(x).includes("ff8800")).length
    ok("D aplicou nos outros slides", !e1 && laranja(todos) > laranja(umSo), `${e1} ${laranja(umSo)} -> ${laranja(todos)}`)
    const bot = `[...document.querySelectorAll("button")].filter(b=>b.innerText.trim()==="Desfazer"&&b.offsetParent).at(-1)`
    const d = await localizar(j, bot)
    ok("D o aviso oferece Desfazer", d.ok, d.motivo)
    if (d.ok) await clicarEm(j, d.x, d.y)
    await esperar(800)
    ok("D Desfazer volta SO o aplicar em todos", (await slides()) === umSo)
    await aplicar()
    const iguais = await slides()
    await aplicar()
    ok("D aplicar de novo nao muda nada", (await slides()) === iguais)
    ok("D e nao oferece Desfazer", !(await localizar(j, bot)).ok, await j.ev(`return document.querySelector('[data-acao=avisos],[data-avisos]')?.innerText||""`))
    for (let t = 0; t < 5 && (await slides()) !== inicio; t++) await desfazer()
}

ok("a musica termina como comecou", (await slides()) === inicio)

console.log(falhas.length ? `t46: ${falhas.length} FALHA(S): ${falhas.join(", ")}` : "t46: tudo ok")
process.exit(falhas.length ? 1 : 0)
