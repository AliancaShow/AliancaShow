// "Tenta quebrar o programa" (André, 27/dez): operacoes ao acaso, como quem nao sabe usar. NAO valida funcao: procura erro, travamento, tela em branco,
// janela presa, texto quebrado e musica sumindo. SO no perfil de prova (recusa fora dele), com o processo principal vigiado (guarda.mjs: sem caixa do
// Windows, Lixeira, Explorer, site) e, aqui, sem internet e sem janela no monitor.
//   FS_CDP_PORTA FS_INSPECT_PORTA FS_PERFIL_DIR  node t51-macaco.mjs [semente=1] [segundos=55]
// A mesma semente repete a mesma ordem de sorteios. Cada erro novo sai com os ultimos gestos.
import { writeFileSync } from "node:fs"
import { abrir, esperar } from "./lib.mjs"

const semente = Number(process.argv[2] || process.env.FS_SEMENTE || 1)
const segundos = Number(process.argv[3] || 55)
let s = semente * 2654435761
const sorte = () => (((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0) % 1e6) / 1e6
const um = (l) => l[Math.floor(sorte() * l.length)]

// ---- processo principal: sem rede e sem janela no monitor
{
    const alvo = (await (await fetch(`http://127.0.0.1:${process.env.FS_INSPECT_PORTA}/json/list`)).json())[0]
    const ws = new WebSocket(alvo.webSocketDebuggerUrl)
    await new Promise((r) => (ws.onopen = r))
    const r = await new Promise((k) => {
        ws.onmessage = (m) => k(JSON.parse(m.data).result)
        ws.send(
            JSON.stringify({
                id: 1,
                method: "Runtime.evaluate",
                params: {
                    includeCommandLineAPI: true,
                    returnByValue: true,
                    expression: `(()=>{ if(!globalThis.__bloq) return "sem guarda"; const q=process.mainModule?.require||require; const e=q("electron"); globalThis.fetch=()=>Promise.reject(new Error("sem internet (teste)")); for(const m of ["http","https"]){const h=q(m); const o=h.request; h.request=function(u,...a){const t=JSON.stringify(typeof u==="string"?u:(u&&(u.hostname||u.host||u.href))||""); if(/127\\.0\\.0\\.1|localhost/.test(t)) return o.call(this,u,...a); const x=new (q("events"))(); x.end=x.write=x.setTimeout=x.abort=x.destroy=x.setHeader=()=>x; setTimeout(()=>x.listenerCount("error")&&x.emit("error",new Error("sem internet (teste)"))); return x}; h.get=(...a)=>{const x=h.request(...a); x.end(); return x}} const p=e.BrowserWindow.prototype; for(const k of ["show","showInactive","moveTop","focus","maximize"]) p[k]=function(){}; for(const k of ["setFullScreen","setKiosk","setAlwaysOnTop"]) p[k]=function(){}; globalThis.__erros=globalThis.__erros||[]; if(!globalThis.__ouve){globalThis.__ouve=1; process.on("uncaughtException",x=>__erros.push("main "+(x&&x.stack||x))); process.on("unhandledRejection",x=>__erros.push("main promessa "+(x&&x.stack||x)))} return "ok"})()`
                }
            })
        )
    })
    if (r?.result?.value !== "ok") throw new Error("processo principal sem guarda: " + JSON.stringify(r))
    ws.close()
}
const mainErros = async () => {
    const alvo = (await (await fetch(`http://127.0.0.1:${process.env.FS_INSPECT_PORTA}/json/list`)).json())[0]
    const ws = new WebSocket(alvo.webSocketDebuggerUrl)
    await new Promise((r, x) => ((ws.onopen = r), (ws.onerror = x)))
    const r = await new Promise((k) => {
        ws.onmessage = (m) => k(JSON.parse(m.data).result)
        ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { returnByValue: true, expression: "__erros.splice(0)" } }))
    })
    ws.close()
    return r?.result?.value || []
}

const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
if (!/prova-perfil/i.test(await j.ev(`return get(S.dataPath) || ""`))) throw new Error("recusado: fora do perfil de prova")

const VIGIA = `if(!window.__mac){ window.__mac=[]; const p=(t,x)=>{const m=t+" "+String(x&&x.stack||x&&x.message||x).slice(0,700); if(!/ResizeObserver loop/.test(m)) window.__mac.push(m)}
addEventListener("error",e=>p("erro",e.error||e.message||("recurso "+(e.target&&(e.target.src||e.target.href))))); addEventListener("unhandledrejection",e=>p("promessa",e.reason)); const c=console.error; console.error=(...a)=>{p("console",a.map(x=>x&&x.stack||(typeof x==="object"?JSON.stringify(x)?.slice(0,200):x)).join(" ")); c(...a)} }`
const estado = () =>
    j.ev(`${VIGIA}
const F=await import(U("utils/aliancaFalha")); const txt=document.body.innerText
return {erros:window.__mac.splice(0), falhas:get(F.falhas).map(f=>f.origem+": "+(f.mensagem||f.texto||f.erro||JSON.stringify(f)).toString().slice(0,300)), corpo:document.body.children.length&&txt.length, ruim:(txt.match(/.{0,40}(\\[object Object\\]|\\bundefined\\b|\\bNaN\\b).{0,30}/g)||[]).slice(0,3), popup:get(S.activePopup), tela:get(T.tela), pagina:get(S.activePage), shows:Object.keys(get(S.shows)).length, projetos:Object.keys(get(S.projects)).length, saidas:Object.values(get(S.outputs)).length}`)

const gestos = []
const anota = (t) => gestos.push(t) > 400 && gestos.shift()
const mouse = (type, x, y, button = "none", n = 1, buttons) => j.enviar("Input.dispatchMouseEvent", { type, x, y, button, clickCount: type === "mouseMoved" ? 0 : n, ...(buttons ? { buttons } : {}) })
const clique = async (x, y, b = "left", n = 1) => {
    await mouse("mouseMoved", x, y)
    for (let i = 1; i <= n; i++) {
        await mouse("mousePressed", x, y, b, i)
        await mouse("mouseReleased", x, y, b, i)
    }
}
/** um elemento clicavel ao acaso, visivel (com o nome, para o relato). `dentro` limita a area */
const alvo = (dentro = "body") =>
    j.ev(
        `const l=[...document.querySelectorAll(${JSON.stringify(dentro)}+" :is(button,[role=button],[role=menuitem],input,textarea,select,[contenteditable=true],.selectElem,.slide,.verse,.linha,[draggable=true],[data-acao])")].filter(e=>{const r=e.getBoundingClientRect(); return r.width>4&&r.height>4&&r.x>=0&&r.y>=0&&r.x+r.width/2<innerWidth&&r.y+r.height/2<innerHeight&&!/fechar-app|minimizar|maximizar/.test(e.dataset.acao||"")}); const e=l[Math.floor(${sorte()}*l.length)]; if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width*${0.2 + sorte() * 0.6},y:r.y+r.height*${0.2 + sorte() * 0.6},n:(e.dataset.acao||e.getAttribute("aria-label")||e.title||e.innerText||e.className||e.tagName).toString().replace(/\\s+/g," ").slice(0,50), t:e.tagName}`
    )

const LIXO = ["", "   ", "((((", "\\", "'; DROP TABLE x;--", "<img src=x onerror=alert(1)>", "😀🎉👨‍👩‍👧", "\u0000\u200b", "999999999999", "-1", "João 999:999", "%s%d{0}", "a".repeat(3000), "ção ñ ü 漢字 عربى", "null", "C:\\naoexiste\\x.mp4", "https://", "{", "..", "CON"]
const TECLAS = ["Delete", "Backspace", "Enter", "Escape", "Tab", "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "PageDown", "PageUp", "Home", "End", " ", ".", "F1", "F2", "F3", "F4", "F6", "F7", "F8", "F9", "F10"]
const COM_CTRL = ["z", "z", "y", "a", "c", "v", "x", "d", "s", "n", "f", "g", "i", "o", "1", "2", "3", "4", "5"]
const VK = { Delete: 46, Backspace: 8, Enter: 13, Escape: 27, Tab: 9, ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40, PageDown: 34, PageUp: 33, Home: 36, End: 35, " ": 32, ".": 190 }
const apertar = async (key, ctrl = false, shift = false) => {
    const vk = VK[key] || (/^F\d+$/.test(key) ? 111 + Number(key.slice(1)) : key.toUpperCase().charCodeAt(0))
    const code = key.length === 1 && /[a-z]/i.test(key) ? "Key" + key.toUpperCase() : /\d/.test(key) && key.length === 1 ? "Digit" + key : key === " " ? "Space" : key
    const base = { key, code, windowsVirtualKeyCode: vk, modifiers: (ctrl ? 2 : 0) | (shift ? 8 : 0) }
    await j.enviar("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base })
    if (key === "Enter" && !ctrl) await j.enviar("Input.dispatchKeyEvent", { type: "char", text: "\r", ...base })
    await j.enviar("Input.dispatchKeyEvent", { type: "keyUp", ...base })
}
const arrastar = (a, b) =>
    j.ev(`const dt=new DataTransfer(); const ev=(el,t,p)=>el&&el.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:dt,clientX:p.x,clientY:p.y})); const a=${JSON.stringify(a)},b=${JSON.stringify(b)}
const o0=document.elementFromPoint(a.x,a.y); const o=o0?.closest("[draggable=true]")||o0; o?.dispatchEvent(new MouseEvent("mousedown",{bubbles:true,button:0,clientX:a.x,clientY:a.y})); await esp(30); ev(o,"dragstart",a); await esp(40); const d=()=>document.elementFromPoint(b.x,b.y); ev(d(),"dragenter",b); ev(d(),"dragover",b); await esp(40); ev(d(),"drop",b); ev(o,"dragend",b); return 1`)

const GESTOS = [
    [
        30,
        async () => {
            const a = await alvo()
            if (a) {
                anota(`clicar "${a.n}"`)
                await clique(a.x, a.y)
            }
        }
    ],
    [
        7,
        async () => {
            const a = await alvo()
            if (a) {
                const n = um([2, 2, 3, 6])
                anota(`${n} cliques seguidos em "${a.n}"`)
                await clique(a.x, a.y, "left", n)
            }
        }
    ],
    [
        12,
        async () => {
            const a = await alvo()
            if (!a) return
            anota(`botão direito em "${a.n}"`)
            await clique(a.x, a.y, "right")
            await esperar(120)
            const m = await alvo(".contextMenu")
            if (m && sorte() < 0.8) {
                anota(`  menu: "${m.n}"`)
                await clique(m.x, m.y)
            }
        }
    ],
    [
        10,
        async () => {
            const k = um(TECLAS)
            const n = um([1, 1, 1, 12])
            anota(`tecla ${k} x${n}`)
            for (let i = 0; i < n; i++) await apertar(k, false, sorte() < 0.1)
        }
    ],
    [
        9,
        async () => {
            const k = um(COM_CTRL)
            const n = um([1, 1, 15])
            anota(`Ctrl+${k} x${n}`)
            for (let i = 0; i < n; i++) await apertar(k, true, sorte() < 0.15)
        }
    ],
    [
        9,
        async () => {
            const t = um(LIXO)
            const c = await alvo("body :is(label,div,span,section,main,form)")
            if (c && /INPUT|TEXTAREA/.test(c.t)) await clique(c.x, c.y)
            anota(`digitar ${JSON.stringify(t.slice(0, 30))} em "${c?.n}"`)
            if (t) await j.enviar("Input.insertText", { text: t })
            if (sorte() < 0.5) await apertar("Enter")
        }
    ],
    [
        9,
        async () => {
            const a = await alvo(),
                b = await alvo()
            if (a && b) {
                anota(`arrastar "${a.n}" para "${b.n}"`)
                await arrastar(a, b)
            }
        }
    ],
    [
        4,
        async () => {
            const x = sorte() * 1919,
                y = sorte() * 1079
            anota(`clicar no nada ${x | 0},${y | 0}`)
            await clique(x, y, um(["left", "right"]))
        }
    ],
    [
        3,
        async () => {
            anota("rodar o mouse")
            await j.enviar("Input.dispatchMouseEvent", { type: "mouseWheel", x: sorte() * 1900, y: sorte() * 1000, deltaX: 0, deltaY: um([-3000, 3000]) })
        }
    ],
    [
        2,
        async () => {
            const [w, h] = um([
                [1920, 1080],
                [1280, 720],
                [900, 600],
                [500, 400]
            ])
            anota(`janela ${w}x${h}`)
            await j.enviar("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false })
        }
    ],
    [
        5,
        async () => {
            const m = um(["culto", "preparar"])
            anota(`trocar de tela 5 vezes, parar em ${m}`)
            await j.ev(`for(let i=0;i<4;i++) MODO(i%2?"culto":"preparar"); MODO(${JSON.stringify(m)}); return 1`)
        }
    ]
]
const total = GESTOS.reduce((n, [p]) => n + p, 0)
const gesto = () => {
    let r = sorte() * total
    for (const [p, f] of GESTOS) if ((r -= p) < 0) return f
    return GESTOS[0][1]
}

const achados = new Map()
const assina = (t) => t.replace(/\?t=\d+|:\d+:\d+|[0-9a-f]{8,}|\d+/g, "#").slice(0, 170)
const achar = (tipo, texto) => {
    const k = tipo + assina(texto)
    const v = achados.get(k)
    if (v) return void v.n++
    achados.set(k, { tipo, texto: texto.slice(0, 900), n: 1, antes: gestos.slice(-10) })
}
let e0 = await estado()
const inicio = e0
let n = 0
const fim = Date.now() + segundos * 1000
console.log(`semente ${semente}: ${e0.shows} músicas, ${e0.projetos} cultos`)
while (Date.now() < fim) {
    for (let i = 0; i < 6 && Date.now() < fim; i++) {
        n++
        try {
            await gesto()()
        } catch (x) {
            achar("GESTO SEM RESPOSTA", String(x?.message || x))
        }
        await esperar(20 + sorte() * 90)
    }
    const t = Date.now()
    let e
    try {
        e = await estado()
    } catch (x) {
        achar("PÁGINA NÃO RESPONDE", String(x?.message || x))
        await esperar(3000)
        continue
    }
    const demora = Date.now() - t
    if (demora > 2500) achar("TRAVOU", `a tela ficou ${demora} ms sem responder`)
    e.erros.forEach((x) => achar("ERRO", x))
    ;(await mainErros().catch(() => [])).forEach((x) => achar("ERRO NO PROCESSO PRINCIPAL", x))
    e.falhas.forEach((x) => achar("FAIXA DE FALHA", x))
    e.ruim.forEach((x) => achar("TEXTO QUEBRADO", x))
    if (e.corpo < 20) achar("TELA EM BRANCO", JSON.stringify(e))
    if (e0.shows - e.shows > 0) achar("MÚSICA SUMIU", `${e0.shows} -> ${e.shows}`)
    if (e0.projetos - e.projetos > 0) achar("CULTO SUMIU", `${e0.projetos} -> ${e.projetos}`)
    if (e.saidas < e0.saidas) achar("SAÍDA SUMIU", `${e0.saidas} -> ${e.saidas}`)
    e0 = e
    // janela aberta por muito tempo prende o macaco: metade das vezes sai pelo Esc, como uma pessoa faria; se o Esc nao fecha, anota
    if (e.popup && sorte() < 0.5) {
        anota(`Esc na janela "${e.popup}"`)
        for (let i = 0; i < 3; i++) (await apertar("Escape"), await esperar(150))
        const p = await j.ev(`return get(S.activePopup)`).catch(() => null)
        if (p) {
            achar("JANELA NÃO FECHA COM ESC", p)
            await j.ev(`S.activePopup.set(null); return 1`).catch(() => {})
        }
    }
}
const saida = { semente, gestos: n, inicio: { shows: inicio.shows, projetos: inicio.projetos }, fim: { shows: e0.shows, projetos: e0.projetos }, achados: [...achados.values()] }
writeFileSync(`${process.env.FS_PRINTS || "."}/macaco-${semente}.json`, JSON.stringify(saida, null, 1))
console.log(`${n} gestos; músicas ${inicio.shows} -> ${e0.shows}; cultos ${inicio.projetos} -> ${e0.projetos}; ${achados.size} achado(s)`)
for (const a of achados.values()) console.log(`\n[${a.tipo}] x${a.n} ${a.texto.slice(0, 420)}\n   antes: ${a.antes.join(" | ").slice(0, 700)}`)
process.exit(0)
