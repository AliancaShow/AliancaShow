// Leva 47 (André, 27/dez): na tela MOSTRAR, a musica troca de categoria (arrastar) e apagar categoria, efeito e playlist pelo botao direito pergunta antes.
// Fumaca contra o Show de dev (CDP, FS_CDP_PORTA) no perfil de prova. Cliques reais.
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
if (!/prova-perfil/i.test(await j.ev(`return get(S.dataPath) || ""`))) throw new Error("recusado: fora do perfil de prova")
const J = JSON.stringify
const mouse = (type, x, y, button = "none") => j.enviar("Input.dispatchMouseEvent", { type, x, y, button, clickCount: type === "mouseMoved" ? 0 : 1 })
const direito = async (expr) => {
    const p = await localizar(j, expr)
    if (!p.ok) throw new Error(expr + ": " + p.motivo)
    await mouse("mouseMoved", p.x, p.y)
    await mouse("mousePressed", p.x, p.y, "right")
    await mouse("mouseReleased", p.x, p.y, "right")
    await esperar(500)
}
const itens = () => j.ev(`return [...document.querySelectorAll('.contextMenu [role=menuitem]')].map(e=>e.innerText.trim())`)
const clicar = async (t) => {
    const p = await j.ev(`const e=[...document.querySelectorAll('.contextMenu [role=menuitem]')].find(e=>e.innerText.trim()===${J(t)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+30,y:r.y+r.height/2}`)
    if (!p) throw new Error("menu sem " + t + ": " + J(await itens()))
    await clicarEm(j, p.x, p.y)
    await esperar(600)
}
const pergunta = () => j.ev(`return document.querySelector('.popup')?.innerText.replace(/\\s+/g," ").trim() || ""`)
const responder = async (r) => {
    const b = await localizar(j, `[...document.querySelectorAll('.popup button')].find(b=>${r}.test(b.innerText.trim()))`)
    if (!b.ok) throw new Error("sem botao: " + b.motivo)
    await clicarEm(j, b.x, b.y)
    await esperar(800)
}
const ctrlZ = async () => {
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "z", { ctrl: true })
    await esperar(800)
}
const daArvore = (id) => `[...document.querySelectorAll('.selectElem')].find(e=>e.getAttribute("data-item")===${J(J(id))})?.querySelector("button")`
const abaDe = (aba, sub) => j.ev(`S.activeDrawerTab.set(${J(aba)}); S.drawerTabsData.update(a=>{a[${J(aba)}]={...(a[${J(aba)}]||{}),enabled:true,activeSubTab:${J(sub)}}; return a}); await esp(1300); return 1`)
const CASOS = [
    { n: "categoria de músicas", aba: "shows", sub: "all", store: "categories", id: "t50c", dado: { name: "T50 Cat", icon: "song" }, texto: /Apagar a categoria "T50 Cat"\?.*1 música fica na biblioteca/ },
    { n: "playlist", aba: "audio", sub: "t50p", store: "audioPlaylists", id: "t50p", dado: { name: "T50 Lista", songs: [] }, texto: /Apagar a playlist "T50 Lista"\?.*áudios continuam/ },
    { n: "efeito", aba: "overlays", sub: "all", store: "overlays", id: "t50o", dado: { name: "T50 Efeito", color: null, category: null, items: [] }, texto: /Apagar o efeito "T50 Efeito"\?/, alvo: `[...document.querySelectorAll('[class*="#overlay_card"]')].find(e=>e.innerText.includes("T50 Efeito"))` }
]
const showId = await j.ev(`return Object.keys(get(S.shows)).find(id=>!get(S.shows)[id].private) || ""`)
const catAntes = await j.ev(`return get(S.shows)[${J(showId)}].category ?? null`)
try {
    await j.ev(`MODO("culto"); await esp(500); ${CASOS.map((c) => `S.${c.store}.update(a=>({...a,${c.id}:${J(c.dado)}}));`).join("")} return 1`)
    await abaDe("shows", "all")
    await j.ev(`const alvo=${daArvore("t50c")}; S.selected.set({id:"show_drawer",data:[{id:${J(showId)}}]}); await esp(100); const dt=new DataTransfer(); for(const t of ["dragover","drop"]) alvo.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:dt})); await esp(900); return 1`)
    ok("A arrastar a música para a categoria funciona no Mostrar", (await j.ev(`return get(S.shows)[${J(showId)}].category`)) === "t50c")
    for (const c of CASOS) {
        const existe = () => j.ev(`return !!get(S.${c.store})[${J(c.id)}]`)
        const alvo = c.alvo || daArvore(c.id)
        await abaDe(c.aba, c.sub)
        await direito(alvo)
        await clicar("Apagar…")
        const p = await pergunta()
        ok(`B ${c.n}: pergunta antes`, c.texto.test(p) && (await existe()), p)
        await responder("/^(Não|No)$/i")
        ok(`B ${c.n}: Não deixa como está`, await existe())
        await direito(alvo)
        await clicar("Apagar…")
        await responder("/^(Sim|Yes)$/i")
        ok(`B ${c.n}: Sim apaga`, !(await existe()))
        await ctrlZ()
        ok(`B ${c.n}: Ctrl+Z traz de volta`, await existe())
    }
    ok("C a música continua na biblioteca", await j.ev(`return !!get(S.shows)[${J(showId)}]`))
} finally {
    await j.ev(`S.activePopup.set(null); ${CASOS.map((c) => `S.${c.store}.update(a=>{delete a.${c.id}; return a});`).join("")} S.shows.update(s=>{s[${J(showId)}].category=${J(catAntes)}; return s}); return 1`)
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join("; ")}` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
