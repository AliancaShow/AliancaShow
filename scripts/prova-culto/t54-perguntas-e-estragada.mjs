// Leva 47 (André, 28/dez): Ctrl+clique + Delete pergunta antes; um "Sim" nao vale para duas perguntas; midia estragada no ar avisa. SO no perfil de prova.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, tecla } from "./lib.mjs"
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const P = perfilDaProva()
const J = JSON.stringify
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
if (!/prova-perfil/i.test(await j.ev(`return get(S.dataPath) || ""`))) throw new Error("recusado: fora do perfil de prova")
const pergunta = () => j.ev(`return document.querySelector('.popup')?.innerText.replace(/\\s+/g," ").trim() || ""`)
const responder = async (r) => {
    const b = await localizar(j, `[...document.querySelectorAll('.popup button')].find(b=>${r}.test(b.innerText.trim()))`)
    if (!b.ok) throw new Error("sem botao: " + b.motivo)
    await clicarEm(j, b.x, b.y)
    await esperar(800)
}
const ctrlClique = async (expr) => {
    const p = await localizar(j, expr)
    if (!p.ok) throw new Error(expr + ": " + p.motivo)
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y, modifiers: 2 })
    await esperar(150)
    for (const type of ["mousePressed", "mouseReleased"]) await j.enviar("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1, modifiers: 2 })
    await esperar(400)
}
const daArvore = (id) => `[...document.querySelectorAll('.selectElem')].find(e=>e.getAttribute("data-item")===${J(J(id))})?.querySelector("button")`
const abaDe = (a, sub) => j.ev(`S.selected.set({id:null,data:[]}); S.activeDrawerTab.set(${J(a)}); S.drawerTabsData.update(d=>{d[${J(a)}]={...(d[${J(a)}]||{}),enabled:true,activeSubTab:${J(sub)}}; return d}); await esp(1300); return 1`)
const CASOS = [
    { n: "categoria", aba: "shows", store: "categories", id: "t54c", dado: { name: "T54 Cat", icon: "song" } },
    { n: "playlist", aba: "audio", store: "audioPlaylists", id: "t54p", dado: { name: "T54 Lista", songs: [] } },
    { n: "efeito", aba: "overlays", store: "overlays", id: "t54o", dado: { name: "T54 Efeito", color: null, category: null, items: [] }, alvo: `[...document.querySelectorAll('[class*="#overlay_card"]')].find(e=>e.innerText.includes("T54 Efeito"))` }
]
const ruins = join(P, "t54-midia")
const avisoDe = (nome) => j.ev(`const A=await import(U("utils/aliancaAvisos")); return get(A.avisos).find(a=>a.texto.includes(${J(nome)}))?.texto || ""`)
const noAr = (path, type) => j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("background",${path ? J({ path, name: path.split(/[\\/]/).pop(), type }) : "null"}); return 1`)
try {
    await j.ev(`MODO("culto"); await esp(400); ${CASOS.map((c) => `S.${c.store}.update(a=>({...a,${c.id}:${J(c.dado)}}));`).join("")} return 1`)
    for (const c of CASOS) {
        const existe = () => j.ev(`return !!get(S.${c.store})[${J(c.id)}]`)
        await abaDe(c.aba, "all")
        await ctrlClique(c.alvo || daArvore(c.id))
        ok(`A ${c.n}: o Ctrl+clique selecionou`, await j.ev(`return JSON.stringify(get(S.selected)).includes(${J(c.id)})`))
        await tecla(j, "Delete")
        await esperar(600)
        const p = await pergunta()
        ok(`A ${c.n}: Delete pergunta e nada some`, /^.*Apagar .*T54/.test(p) && (await existe()), p)
        await tecla(j, "Delete")
        await esperar(500)
        ok(`A ${c.n}: Delete de novo com a pergunta aberta não apaga`, await existe())
        await responder("/^(Não|No)$/i")
        ok(`A ${c.n}: Não deixa como está`, await existe())
        await abaDe(c.aba, "all")
        await ctrlClique(c.alvo || daArvore(c.id))
        await tecla(j, "Delete")
        await esperar(600)
        await responder("/^(Sim|Yes)$/i")
        ok(`A ${c.n}: Sim apaga`, !(await existe()))
        await j.ev(`document.activeElement?.blur?.(); return 1`)
        await tecla(j, "z", { ctrl: true })
        await esperar(800)
        ok(`A ${c.n}: Ctrl+Z traz de volta`, await existe())
    }
    await j.ev(`const P=await import(U("utils/popup")); window.__t54=[]; P.confirmCustom("Primeira?").then(r=>window.__t54.push(["1",r])); P.confirmCustom("Segunda?").then(r=>window.__t54.push(["2",r])); await esp(500); return 1`)
    ok("B aparece a segunda pergunta", (await pergunta()).includes("Segunda?"))
    await responder("/^(Sim|Yes)$/i")
    const r = await j.ev(`return Object.fromEntries(window.__t54)`)
    ok("B o Sim vale só para a segunda", r["1"] === false && r["2"] === true, J(r))

    mkdirSync(ruins, { recursive: true })
    writeFileSync(join(ruins, "t54-falso.mp4"), "isto nao e um video")
    writeFileSync(join(ruins, "t54-vazio.png"), "")
    for (const [f, t] of [
        ["t54-falso.mp4", "video"],
        ["t54-vazio.png", "image"]
    ]) {
        await noAr(join(ruins, f), t)
        await esperar(4000)
        const a = await avisoDe(f)
        ok(`C ${f} no ar: avisa`, /não abre/.test(a), a)
    }
    const boas = await j.ev(`return Object.keys(get(S.media)).filter(p=>/\\.(mp4|webm|png|jpe?g)$/i.test(p)&&!/^http/.test(p)).slice(0,40)`)
    const { existsSync } = await import("node:fs")
    for (const re of [/\.(mp4|webm)$/i, /\.(png|jpe?g)$/i]) {
        const pasta = existsSync(join(P, "midia")) ? readdirSync(join(P, "midia"), { recursive: true }).map((f) => join(P, "midia", String(f))) : []
        const boa = [...pasta, ...boas].find((f) => re.test(f) && existsSync(f))
        if (!boa) {
            ok("D há uma mídia boa para comparar " + re, false)
            continue
        }
        await noAr(boa, re.test("a.mp4") ? "video" : "image")
        await esperar(4000)
        ok(`D ${boa.split(/[\\/]/).pop()} (boa) no ar: nenhum aviso`, !(await avisoDe(boa.split(/[\\/]/).pop())))
    }
} finally {
    await noAr(null)
    rmSync(ruins, { recursive: true, force: true })
    await j.ev(`S.activePopup.set(null); ${CASOS.map((c) => `S.${c.store}.update(a=>{delete a.${c.id}; return a});`).join("")} return 1`)
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join("; ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
