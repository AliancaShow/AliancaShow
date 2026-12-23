// Leva G (G6): uma "lista" no lugar da edicao. Causa mais provavel: a vista Texto do editor (Ctrl+Shift+T) grudava de uma ida ao Editar para a outra.
// Fumaca contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR=C:/prova-perfil), 1920x1080. Cliques e teclas REAIS, sem force.
//   node scripts/prova-culto/t33-editar-lista.mjs
//   A  Editar, Ctrl+Shift+T (Letra), Mostrar, Editar de novo: abre na vista Visual (aba "Visual" acesa) e deixa rastro "abriu-em-texto" no localStorage
//   B  dentro do Editar, Ctrl+Shift+T continua alternando Texto <-> Slide
//   C  Mostrar/Editar 20 vezes: nenhum centro do Mostrar no documento 300 ms depois de cada ida ao Editar, nenhuma falha "mostrar-dentro-do-editar"
//   D  detector: um no [data-acao="grade-slides"] escondido no Editar so deixa rastro; um no visivel no centro acende a faixa de falha (~1,5 s)
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const dados = await j.ev(`return get(S.showsPath) || ""`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados)) throw new Error("recusado: pasta de shows real: " + dados)

const clique = async (nome, expr) => {
    const l = await localizar(j, expr)
    ok("clique: " + nome, l.ok, l.motivo)
    if (l.ok) await clicarEm(j, l.x, l.y)
    await esperar(400)
}
const irEditar = () => clique("Editar (topo)", `document.querySelector('[data-acao="segmentado"] [data-aba="editar"]')`)
const irMostrar = () => clique("Mostrar (topo)", `document.querySelector('[data-acao="segmentado"] [data-aba="mostrar"]')`)
const vista = () => j.ev(`return JSON.stringify({modo:get(S.editMode), aba:document.querySelector('[data-acao="editar-vistas"] button.on')?.innerText||""})`).then(JSON.parse)
const rastro = () => j.ev(`return localStorage.getItem("aliancaShow.diag.editarTexto")||"[]"`).then(JSON.parse)
const falhaDetector = () => j.ev(`const F=await import(U("utils/aliancaFalha")); return get(F.falhas).some(f=>f.origem==="mostrar-dentro-do-editar")`)
const tirarFalhaDetector = () => j.ev(`const F=await import(U("utils/aliancaFalha")); F.falhas.update(l=>l.filter(f=>f.origem!=="mostrar-dentro-do-editar")); return 1`)

try {
    await j.ev(`S.activePopup.set(null); MODO("culto"); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a})
const p=get(S.projects); const alvo=Object.entries(p).find(([k,v])=>(v.shows||[]).some(s=>(s.type===undefined||s.type==="show")))
S.activeProject.set(alvo[0]); const i=alvo[1].shows.findIndex(s=>(s.type===undefined||s.type==="show"))
const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([alvo[1].shows[i].id])
S.activeShow.set({id:alvo[1].shows[i].id,index:i,type:"show"}); S.editMode.set("default"); await esp(1200)
localStorage.removeItem("aliancaShow.diag.editarTexto"); return 1`)
    await tirarFalhaDetector()

    // ---------- A
    await irEditar()
    await esperar(600)
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "t", { ctrl: true, shift: true })
    await esperar(500)
    ok("A Ctrl+Shift+T abre a vista Texto", (await vista()).modo === "text_edit", JSON.stringify(await vista()))
    await irMostrar()
    await esperar(500)
    await irEditar()
    await esperar(600)
    const v = await vista()
    ok("A voltar ao Editar abre na vista Visual (aba Visual acesa)", v.modo === "default" && /Visual/.test(v.aba), JSON.stringify(v))
    const r1 = await rastro()
    ok("A rastro 'abriu-em-texto' no localStorage", r1.some((r) => r.tipo === "abriu-em-texto" && r.modo === "text_edit"), JSON.stringify(r1))

    // ---------- B
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "t", { ctrl: true, shift: true })
    await esperar(400)
    const b1 = await vista()
    await tecla(j, "t", { ctrl: true, shift: true })
    await esperar(400)
    const b2 = await vista()
    ok("B no Editar, Ctrl+Shift+T alterna Letra e volta a Visual", b1.modo === "text_edit" && /Letra/.test(b1.aba) && b2.modo === "default", JSON.stringify([b1, b2]))

    // ---------- C
    let sobrou = 0
    for (let i = 0; i < 20; i++) {
        await j.ev(`MODO("culto"); await esp(60); MODO("preparar"); await esp(300); return 1`)
        if (await j.ev(`return !!document.querySelector('[data-acao="grade-slides"], [data-acao="modo-texto"]')`)) sobrou++
    }
    await esperar(1800)
    ok("C Mostrar/Editar 20x: nenhum centro do Mostrar 300 ms depois de entrar no Editar", sobrou === 0, "sobrou " + sobrou)
    ok("C nenhuma falha 'mostrar-dentro-do-editar'", !(await falhaDetector()))

    // ---------- D
    await irMostrar()
    await esperar(400)
    await j.ev(`localStorage.removeItem("aliancaShow.diag.editarTexto"); return 1`)
    await irEditar()
    await j.ev(`const d=document.createElement("div"); d.dataset.acao="grade-slides"; d.id="t33-escondido"; d.style.display="none"; document.body.appendChild(d); return 1`)
    await esperar(1900)
    const rD = await rastro()
    ok("D no escondido: rastro 'mostrar-dentro', sem faixa de falha", rD.some((r) => r.tipo === "mostrar-dentro" && /visivel=false/.test(r.extra || "")) && !(await falhaDetector()), JSON.stringify(rD))
    await j.ev(`document.getElementById("t33-escondido")?.remove(); return 1`)
    await irMostrar()
    await esperar(400)
    await irEditar()
    await j.ev(`const d=document.createElement("div"); d.dataset.acao="grade-slides"; d.id="t33-visivel"; d.style.cssText="position:absolute;left:40px;top:80px;width:300px;height:200px"; document.querySelector('section[data-regiao="centro"]').appendChild(d); return 1`)
    await esperar(1900)
    ok("D no visivel no centro: a faixa de falha acende", await falhaDetector())
    await j.ev(`document.getElementById("t33-visivel")?.remove(); return 1`)
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await j.ev(`document.getElementById("t33-visivel")?.remove(); document.getElementById("t33-escondido")?.remove(); S.editMode.set("default"); MODO("culto"); return 1`).catch(() => {})
    await tirarFalhaDetector().catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT33: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT33: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
