// Leva G (G2): no cruzado entre slides a camada Fundo nao pode vazar por baixo de uma imagem de tela cheia DO MODELO (caixa de midia do slide).
// Fumaca de PIXELS contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR=C:/prova-perfil). Grava a janela de SAIDA (Page.startScreencast)
// durante as trocas e mede o vermelho (a camada Fundo) na metade de cima do quadro, longe do texto.
//   node scripts/prova-culto/t32-cruzado-fundo.mjs
// Monta: Fundo = imagem VERMELHA; slides com caixa de imagem AZUL (ou VERDE) de tela cheia no indice 0 + texto no indice 1; fade de 800 ms.
//   C1  azul -> azul (troca simples): nenhum quadro com vermelho
//   C2  setas rapidas azul -> azul -> azul -> azul a cada 150 ms e a cada 60 ms: nenhum quadro com vermelho
//   C3  o mesmo com texto de autosize (caminho do atraso de 490 ms): nenhum quadro com vermelho
//   C4  azul -> verde (fundos diferentes): nenhum vermelho e a troca DISSOLVE (ha quadros com azul e verde juntos, nao e corte seco)
//   C5  com fundo -> slide sem fundo (so texto): o vermelho aparece AOS POUCOS (fade) e fica
//   C6  azul -> azul e, 1,2 s depois, slide vazio (que nao e limpar): o azul some com fade, sem corte
//       azul -> azul e, 200 ms depois, slide vazio: a imagem segurada nao fica inteira (some como hoje) e no fim so o vermelho
//   C7  limpar no meio da troca: a imagem velha some NA HORA do limpar (como hoje: R alto logo depois) e no fim so o vermelho
//   C8  video AZUL igual nos dois slides (gerado com ffmpeg; sem ffmpeg o caso e pulado e dito): nenhum vermelho, tambem com setas a 150 ms
// Os slides vivem SO no cache do app (nada gravado em disco); no fim a saida e limpa e o show de teste sai do cache.
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { deflateSync } from "node:zlib"
import { PORTA } from "./cdp.mjs"
import { abrir, esperar, perfilDaProva } from "./lib.mjs"
import { lerPng } from "./png.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const PASTA = join(PERFIL, "t32").split(String.fromCharCode(92)).join("/")
const QUADROS = join(PASTA, "quadros")
rmSync(PASTA, { recursive: true, force: true })
mkdirSync(QUADROS, { recursive: true })

// ---------------------------------------------------------------- imagens de cor chapada (geradas aqui)
function crc32(buf) {
    let c = ~0
    for (const b of buf) {
        c ^= b
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
    return ~c >>> 0
}
function png(w, h, [r, g, b]) {
    const bloco = (tipo, dados) => {
        const t = Buffer.from(tipo, "ascii")
        const len = Buffer.alloc(4)
        len.writeUInt32BE(dados.length)
        const crc = Buffer.alloc(4)
        crc.writeUInt32BE(crc32(Buffer.concat([t, dados])))
        return Buffer.concat([len, t, dados, crc])
    }
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(w, 0)
    ihdr.writeUInt32BE(h, 4)
    ihdr[8] = 8
    ihdr[9] = 2
    const linha = Buffer.alloc(1 + w * 3)
    for (let x = 0; x < w; x++) linha.set([r, g, b], 1 + x * 3)
    const linhas = Array.from({ length: h }, () => linha)
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))])
}
const IMG = { vermelho: PASTA + "/vermelho.png", azul: PASTA + "/azul.png", verde: PASTA + "/verde.png" }
writeFileSync(IMG.vermelho, png(160, 90, [255, 0, 0]))
writeFileSync(IMG.azul, png(160, 90, [0, 0, 255]))
writeFileSync(IMG.verde, png(160, 90, [0, 200, 0]))
// video azul de 4 s (so para o C8): o ffmpeg da maquina, se houver
const VIDEO = PASTA + "/azul.mp4"
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x0000FF:s=320x180:r=30:d=4", "-pix_fmt", "yuv420p", VIDEO], { stdio: "ignore" })
const temVideo = existsSync(VIDEO)

// ---------------------------------------------------------------- janela principal, saida e show de teste
const j = await abrir("principal", { buffer: true })
const dados = await j.ev(`return get(S.showsPath) || ""`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados) || /[\\/]appdata[\\/]/i.test(dados)) throw new Error("recusado: pasta de shows real: " + dados)

const ID = "t32_cruzado_fundo"
const DUR = 800
const caixaImg = (src) => ({ type: "media", src, fit: "cover", style: "top:0px;left:0px;width:1920px;height:1080px;" })
const caixaTxt = (t, auto) => ({ type: "text", ...(auto ? { auto: true } : {}), style: "top:760px;left:120px;width:1680px;height:260px;", lines: [{ align: "", text: [{ value: t, style: "font-size:90px;color:#FFFFFF;" }] }] })
// indice no layout -> conteudo
const SLIDES = [
    ["a1", [caixaImg(IMG.azul), caixaTxt("Versiculo 1")]],
    ["a2", [caixaImg(IMG.azul), caixaTxt("Versiculo 2")]],
    ["a3", [caixaImg(IMG.azul), caixaTxt("Versiculo 3")]],
    ["a4", [caixaImg(IMG.azul), caixaTxt("Versiculo 4")]],
    ["a5", [caixaImg(IMG.azul), caixaTxt("Versiculo 5")]],
    ["g1", [caixaImg(IMG.verde), caixaTxt("Musica")]],
    ["n1", [caixaTxt("So texto")]],
    ["v1", []],
    ["b1", [caixaImg(IMG.azul), caixaTxt("Auto 1", true)]],
    ["b2", [caixaImg(IMG.azul), caixaTxt("Auto 2", true)]],
    ["b3", [caixaImg(IMG.azul), caixaTxt("Auto 3", true)]],
    ["b4", [caixaImg(IMG.azul), caixaTxt("Auto 4", true)]],
    ["w1", [caixaImg(VIDEO), caixaTxt("Video 1")]],
    ["w2", [caixaImg(VIDEO), caixaTxt("Video 2")]],
    ["w3", [caixaImg(VIDEO), caixaTxt("Video 3")]],
    ["w4", [caixaImg(VIDEO), caixaTxt("Video 4")]]
]
const IDX = Object.fromEntries(SLIDES.map(([k], i) => [k, i]))

const montar = `
const slides={}; ${JSON.stringify(SLIDES)}.forEach(([k,items])=>{slides[k]={group:k,color:null,settings:{},notes:"",items}})
const show={name:"T32 cruzado e fundo",category:null,settings:{activeLayout:"L",template:null},timestamps:{created:Date.now(),modified:null,used:null},meta:{},quickAccess:{},slides,layouts:{L:{name:"L",notes:"",slides:Object.keys(slides).map(id=>({id}))}},media:{}}
S.shows.update(a=>({...a,[${JSON.stringify(ID)}]:{name:show.name,category:null,timestamps:show.timestamps}}))
S.showsCache.update(a=>({...a,[${JSON.stringify(ID)}]:show}))
S.transitionData.update(a=>{a.text={type:"fade",duration:${DUR},easing:"linear"}; return a})
S.activePopup.set(null); S.outLocked.set(false); MODO("culto")
S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}}); const d=a.default; d.boundsLocked=true; d.screen=null; d.bounds={x:0,y:0,width:1920,height:1080}; return a})
await esp(400); S.outputDisplay.set(true); await esp(3000)
const {setOutput}=await import(U("components/helpers/output"))
setOutput("background",{path:${JSON.stringify(IMG.vermelho)},type:"image",name:"vermelho.png"}); await esp(1500)
return 1`
const td0 = await j.ev(`return JSON.stringify(get(S.transitionData))`)

// ---------------------------------------------------------------- gravacao da janela de saida (screencast)
async function alvoSaida() {
    for (let t = 0; t < 30; t++) {
        const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((a) => a.type === "page" && a.url.startsWith("http://localhost:3000"))
        for (const a of alvos) {
            const r = await cdpAvaliar(a.webSocketDebuggerUrl, "!document.querySelector('[data-regiao=\"topo\"]')")
            if (r === true) return a.webSocketDebuggerUrl
        }
        await esperar(1000)
    }
    throw new Error("janela de saida nao achada")
}
function cdpAvaliar(url, expr) {
    return new Promise((res) => {
        const ws = new WebSocket(url)
        ws.addEventListener("open", () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true } })))
        ws.addEventListener("message", (m) => {
            const d = JSON.parse(m.data)
            if (d.id === 1) {
                ws.close()
                res(d.result?.result?.value)
            }
        })
        ws.addEventListener("error", () => res(null))
    })
}
let ws = null
let quadros = []
let gravando = false
let nId = 0
const pend = new Map()
const enviar = (method, params = {}) =>
    new Promise((r) => {
        const id = ++nId
        pend.set(id, r)
        ws.send(JSON.stringify({ id, method, params }))
    })
async function ligarGravador() {
    ws = new WebSocket(await alvoSaida())
    await new Promise((r) => ws.addEventListener("open", r))
    ws.addEventListener("message", (m) => {
        const d = JSON.parse(m.data)
        if (d.id && pend.has(d.id)) {
            pend.get(d.id)(d)
            pend.delete(d.id)
            return
        }
        if (d.method === "Page.screencastFrame") {
            if (gravando) quadros.push({ t: Date.now(), data: d.params.data })
            ws.send(JSON.stringify({ id: ++nId, method: "Page.screencastFrameAck", params: { sessionId: d.params.sessionId } }))
        }
    })
    await enviar("Page.enable")
    await enviar("Page.startScreencast", { format: "png", maxWidth: 320, maxHeight: 180, everyNthFrame: 1 })
    await esperar(500)
}

/** mede um quadro: a media de R, G, B na metade de cima (o texto fica embaixo) */
let nQ = 0
function medir(q) {
    const arq = join(QUADROS, `${++nQ}.png`)
    writeFileSync(arq, Buffer.from(q.data, "base64"))
    const { w, h, px } = lerPng(arq)
    let r = 0,
        g = 0,
        b = 0,
        n = 0
    for (let y = Math.round(h * 0.05); y < Math.round(h * 0.55); y++)
        for (let x = Math.round(w * 0.05); x < Math.round(w * 0.95); x++) {
            const i = (y * w + x) * 4
            r += px[i]
            g += px[i + 1]
            b += px[i + 2]
            n++
        }
    return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) }
}

const SET = (k) => `setOutput("slide",{id:${JSON.stringify(ID)},layout:"L",index:${IDX[k]}});`
const PRE_OUT = `const {setOutput}=await import(U("components/helpers/output"));`
/** poe `ini` no ar e espera assentar; grava `ms` depois do roteiro `acao` (codigo da pagina); devolve a serie de medidas {dt, r, g, b} */
async function caso(ini, acao, ms = 2200) {
    if (ini) {
        await j.ev(`${PRE_OUT} ${SET(ini)} return 1`)
        await esperar(DUR + 1500)
    }
    quadros = []
    gravando = true
    await esperar(150)
    const t0 = Date.now()
    await j.ev(`${PRE_OUT} ${acao} return 1`)
    await esperar(ms)
    gravando = false
    const serie = quadros.map((q) => ({ dt: q.t - t0, ...medir(q) }))
    return serie
}
const resumo = (s) => s.map((m) => `${m.dt}:${m.r}/${m.g}/${m.b}`).join(" ")
const maxR = (s) => Math.max(0, ...s.map((m) => m.r))
const VAZA = 12 // media de R acima disso = a camada Fundo apareceu (~5 %)

try {
    await j.ev(montar)
    await ligarGravador()

    // C1
    const s1 = await caso("a1", SET("a2"))
    // sanidade: o 1o quadro e azul (a imagem do modelo cobre o Fundo) e o gravador pega a troca quadro a quadro
    ok("base: azul no ar cobre o Fundo", !!s1[0] && s1[0].b > 200 && s1[0].r < VAZA, s1[0] ? JSON.stringify(s1[0]) : "sem quadros")
    ok("gravador: >= 25 quadros durante o fade de 800 ms", s1.filter((m) => m.dt < 900).length >= 25, String(s1.length))
    ok("C1 azul -> azul: nenhum quadro com o Fundo (vermelho)", maxR(s1) < VAZA, `max R ${maxR(s1)}, ${s1.length} quadros :: ${resumo(s1)}`)

    // C2
    const s2 = await caso("a1", `${SET("a2")} await esp(150); ${SET("a3")} await esp(150); ${SET("a4")} await esp(150); ${SET("a5")}`)
    ok("C2 setas a cada 150 ms (4 trocas): nenhum vermelho", maxR(s2) < VAZA, `max R ${maxR(s2)} :: ${resumo(s2)}`)
    const s2b = await caso("a1", `${SET("a2")} await esp(60); ${SET("a3")} await esp(60); ${SET("a4")} await esp(60); ${SET("a5")}`)
    ok("C2 setas a cada 60 ms (4 trocas): nenhum vermelho", maxR(s2b) < VAZA, `max R ${maxR(s2b)} :: ${resumo(s2b)}`)
    const fim2 = s2b[s2b.length - 1]
    ok("C2 no fim fica o azul inteiro", !!fim2 && fim2.b > 200, JSON.stringify(fim2))

    // C3
    const s3 = await caso("b1", SET("b2"))
    ok("C3 autosize azul -> azul: nenhum vermelho", maxR(s3) < VAZA, `max R ${maxR(s3)} :: ${resumo(s3)}`)
    const s3b = await caso("b1", `${SET("b2")} await esp(150); ${SET("b3")} await esp(150); ${SET("b4")}`)
    ok("C3 autosize, setas a cada 150 ms: nenhum vermelho", maxR(s3b) < VAZA, `max R ${maxR(s3b)} :: ${resumo(s3b)}`)

    // C4
    const s4 = await caso("a1", SET("g1"))
    const mist = s4.filter((m) => m.b > 40 && m.g > 40)
    const fim4 = s4[s4.length - 1]
    ok("C4 azul -> verde: nenhum vermelho", maxR(s4) < VAZA, `max R ${maxR(s4)} :: ${resumo(s4)}`)
    ok("C4 azul -> verde dissolve (quadros com os dois), termina verde", mist.length >= 2 && !!fim4 && fim4.g > 150 && fim4.b < 20, `${mist.length} quadros mistos; fim ${JSON.stringify(fim4)}`)
    const s4b = await caso("g1", SET("a1"))
    ok("C4 verde -> azul: nenhum vermelho", maxR(s4b) < VAZA, `max R ${maxR(s4b)} :: ${resumo(s4b)}`)

    // C5
    const s5 = await caso("a1", SET("n1"))
    const meio5 = s5.filter((m) => m.r > 40 && m.r < 215)
    const fim5 = s5[s5.length - 1]
    ok("C5 com fundo -> so texto: o Fundo aparece aos poucos (fade) e fica", meio5.length >= 2 && !!fim5 && fim5.r > 230 && fim5.b < 20, `${meio5.length} quadros no meio; fim ${JSON.stringify(fim5)} :: ${resumo(s5)}`)

    // C6
    const s6 = await caso("a1", `${SET("a2")} await esp(1200); ${SET("v1")}`, 3000)
    const depois6 = s6.filter((m) => m.dt > 1250)
    const meio6 = depois6.filter((m) => m.r > 40 && m.r < 215)
    const fim6 = s6[s6.length - 1]
    ok("C6 azul -> azul -> slide vazio: antes do vazio nenhum vermelho", maxR(s6.filter((m) => m.dt < 1200)) < VAZA, resumo(s6.filter((m) => m.dt < 1250)))
    const s6b = await caso("a1", `${SET("a2")} await esp(200); ${SET("v1")}`, 2600)
    const fim6b = s6b[s6b.length - 1]
    const cheio6b = s6b.filter((m) => m.dt > 600 && m.b > 200)
    ok("C6 azul -> azul -> vazio 200 ms depois: a imagem segurada nao fica inteira e no fim so o vermelho", cheio6b.length === 0 && !!fim6b && fim6b.r > 230 && fim6b.b < 20, `${cheio6b.length} quadros azuis depois de 600 ms; fim ${JSON.stringify(fim6b)} :: ${resumo(s6b)}`)
    ok("C6 ... e o azul some com fade (quadros no meio), fica o vermelho", meio6.length >= 2 && !!fim6 && fim6.r > 230 && fim6.b < 20, `${meio6.length} quadros no meio; fim ${JSON.stringify(fim6)} :: ${resumo(depois6)}`)

    // C7
    const s7 = await caso("a1", `${SET("a2")} await esp(250); const {clearSlide}=await import(U("components/output/clear")); clearSlide();`, 2600)
    const fim7 = s7[s7.length - 1]
    const azulTarde = s7.filter((m) => m.dt > 2000 && m.b > 20)
    const logo7 = s7.filter((m) => m.dt > 450 && m.dt < 900)
    ok("C7 a imagem velha some na hora do limpar (como hoje): R alto logo depois", logo7.length > 0 && logo7.every((m) => m.r > 150), resumo(logo7))
    ok("C7 limpar no meio da troca: no fim so o Fundo, nenhum azul depois de 2 s", !!fim7 && fim7.r > 230 && fim7.b < 20 && azulTarde.length === 0, `fim ${JSON.stringify(fim7)} :: ${resumo(s7)}`)

    // C8
    if (!temVideo) console.log("pulado C8 :: sem ffmpeg para gerar o video azul")
    else {
        // o azul do video sai como ~26/35/255 (YUV): mede o vermelho ACIMA do quadro de antes da troca
        const acima = (s) => maxR(s) - (s[0]?.r ?? 0)
        const s8 = await caso("w1", SET("w2"))
        ok("C8 video igual nos dois slides: nenhum vermelho", acima(s8) < VAZA, `R acima do video ${acima(s8)} :: ${resumo(s8)}`)
        const s8b = await caso("w1", `${SET("w2")} await esp(150); ${SET("w3")} await esp(150); ${SET("w4")}`)
        ok("C8 video, setas a cada 150 ms: nenhum vermelho", acima(s8b) < VAZA, `R acima do video ${acima(s8b)} :: ${resumo(s8b)}`)
    }
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    gravando = false
    try {
        await enviar("Page.stopScreencast")
        ws.close()
    } catch {}
    await j
        .ev(
            `const {clearAll}=await import(U("components/output/clear")); clearAll(); await esp(300)
S.transitionData.set(${td0})
S.showsCache.update(a=>{delete a[${JSON.stringify(ID)}]; return a}); S.shows.update(a=>{delete a[${JSON.stringify(ID)}]; return a})
S.outputDisplay.set(false); return 1`
        )
        .catch(() => {})
    console.log(falhas.length ? `\nT32: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT32: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
