// Leva K (fade da Bíblia, 15/dez): na troca de versículo, o que é IGUAL nos dois lados (painel do texto, linha da versão, a parte igual da
// referência, a imagem de tela cheia do modelo) não pode perder brilho no meio do fade, e nunca pode sobrar só o fundo.
// Fumaça de PIXELS contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR). Grava a janela de SAÍDA (Page.startScreencast) durante as
// trocas e mede a luminância de regiões fixas. Investigação: Dev_AliancaShow\FADE-BIBLIA-relatorio.md (seção 6).
//   FS_PERFIL_DIR=C:/prova-perfil-k4 FS_CDP_PORTA=9244 node scripts/prova-culto/t39-fade-biblia.mjs [--rotulo antes|depois] [--pngs PASTA]
// A transição é a do perfil (não mexe em duração nem em fps). Modelos de Bíblia de teste, só no cache (nada gravado em disco):
//   A  painel rgb(0 0 0 / 0.4) com o texto (autosize = caminho de 490/500 ms), referência (alfa 0,8) e nome da versão (alfa 0,7), sobre o
//      fundo do modelo CINZA liso
//   I  o mesmo com uma caixa de imagem AZUL de tela cheia no modelo e a camada Fundo VERMELHA (o caso do modelo 16:9 do André)
//   V  duas versões (coleção NVI + ARA): dois painéis, cada um com a sua versão
// Casos (gaveta = slide "temp" do playScripture; roteiro = show de Bíblia de verdade, com index):
//   A1/I1/V1/R1/RI1  troca simples: as regiões estáveis (pixels iguais nas duas pontas) ficam a ±2/255 em todos os quadros; nenhum quadro com
//                    vermelho; a área do texto que muda nunca fica mais escura que as duas pontas (±2)
//   A2/I2/R2  setas a cada 150 ms; A3/I3  setas a cada 33 ms (tecla segurada): nenhum quadro "só fundo" (o painel some), nenhum vermelho,
//             e as regiões estáveis a ±2/255
//   Em TODOS os casos: o gravador pegou quadros suficientes (>= 45 nos primeiros 900 ms, carimbo do próprio quadro), senão o caso não provou
//   nada; cada linha do rodapé é medida sozinha (referência e versão), não só a média; nenhuma região fica mais ESCURA que duas camadas
//   normais uma sobre a outra (a soma passando de 1); o texto nunca fica mais CLARO que as duas pontas (estouro); e o censo do DOM da saída:
//   no repouso nenhuma camada com plus-lighter nem caixa isolada (revisão B1), no máximo 1 camada por caixa e nenhuma caixa sem âncora.
// Revisão (B1, M1, M2, M6), shows de música (camada Fundo = listras ou cinza):
//   As músicas NÃO somam (2ª revisão: a soma é só da Bíblia): nenhuma âncora nem caixa no DOM da saída, o caminho da leva 40.
//   MB  modelo "Blur box" (backdrop-filter: blur) sobre listras: depois da troca o painel continua DESFOCADO (desvio das listras baixo)
//   MT  transições diferentes por item (300 ms / 900 ms), setas a 150 ms: piso de duas camadas
//   MF  slide com 2 painéis <-> slide com 1, setas a 150 ms: nunca passa de duas camadas (o painel 1 cai até o fundo por um instante, como na leva 40)
//   MH  hideTimer de 1 s no item velho: piso de duas camadas
//   L   laço de 240 trocas (40 a 160 ms) na gaveta: o DOM da saída volta ao mesmo tamanho; limpar = nenhuma caixa
// --rotulo: copia os quadros-chave (antes da troca, o pior e o fim) para --pngs (padrão: Dev_AliancaShow) como leva-k-fade-<rotulo>-<caso>-*.png
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { deflateSync } from "node:zlib"
import { PORTA } from "./cdp.mjs"
import { abrir, esperar, perfilDaProva } from "./lib.mjs"
import { lerPng } from "./png.mjs"

const arg = (n, d = null) => {
    const i = process.argv.indexOf("--" + n)
    return i < 0 ? d : (process.argv[i + 1] ?? d)
}
const ROTULO = arg("rotulo")
const PNGS = arg("pngs", "C:/Users/midias alianca/Documents/Dev_AliancaShow")
const SO = arg("casos") ? String(arg("casos")).split(",") : null

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const PERFIL = perfilDaProva()
const PASTA = join(PERFIL, "t39").split(String.fromCharCode(92)).join("/")
const QUADROS = join(PASTA, "quadros")
rmSync(PASTA, { recursive: true, force: true })
mkdirSync(QUADROS, { recursive: true })

// ---------------------------------------------------------------- imagens chapadas
function crc32(buf) {
    let c = ~0
    for (const b of buf) {
        c ^= b
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
    return ~c >>> 0
}
function png(w, h, [r, g, b], pixel = null) {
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
    for (let x = 0; x < w; x++) linha.set(pixel ? pixel(x) : [r, g, b], 1 + x * 3)
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(Array.from({ length: h }, () => linha)))), bloco("IEND", Buffer.alloc(0))])
}
const IMG = {
    cinza: PASTA + "/cinza.png",
    vermelho: PASTA + "/vermelho.png",
    azul: PASTA + "/azul.png"
}
writeFileSync(IMG.cinza, png(160, 90, [128, 128, 128]))
writeFileSync(IMG.vermelho, png(160, 90, [255, 0, 0]))
writeFileSync(IMG.azul, png(160, 90, [0, 0, 255]))
// listras verticais de 24 px (preto/branco), em 1920x1080: o desfoque do "Blur box" as apaga, sem ele elas aparecem a 50 %
IMG.listras = PASTA + "/listras.png"
writeFileSync(
    IMG.listras,
    png(1920, 1080, [0, 0, 0], (x) => (Math.floor(x / 24) % 2 ? [255, 255, 255] : [0, 0, 0]))
)

// ---------------------------------------------------------------- modelos de Bíblia de teste (base 1920x1080)
const PAINEL = "background-color: rgb(0 0 0 / 0.4);border-radius: 20px;padding: 50px;"
const texto = (n = "") => [
    {
        align: "text-align: left;",
        text: [
            {
                value: `{scripture${n}_number} `,
                style: "font-size: 40px;color: rgb(255 255 255 / 0.6);"
            },
            { value: `{scripture${n}_text}`, style: "font-size: 80px;" }
        ]
    }
]
const rodape = {
    style: "top: 830px;left: 60px;width: 1800px;height: 230px;",
    align: "",
    lines: [
        {
            align: "text-align: left;",
            text: [
                {
                    value: "{scripture_reference}",
                    style: "font-size: 70px;color: rgb(255 255 255 / 0.8);"
                }
            ]
        },
        {
            align: "text-align: left;",
            text: [
                {
                    value: "{scripture_name}",
                    style: "font-size: 90px;color: rgb(255 255 255 / 0.7);"
                }
            ]
        }
    ]
}
const painelUnico = {
    style: `top: 80px;left: 60px;width: 1800px;height: 720px;${PAINEL}`,
    align: "",
    auto: true,
    lines: texto()
}
const MODELOS = {
    t39_a: {
        name: "T39 Bíblia",
        color: null,
        category: "scripture",
        settings: { mode: "scripture", backgroundPath: IMG.cinza },
        items: [painelUnico, rodape]
    },
    t39_img: {
        name: "T39 Bíblia imagem",
        color: null,
        category: "scripture",
        settings: { mode: "scripture" },
        items: [
            {
                type: "media",
                src: IMG.azul,
                fit: "cover",
                style: "top:0px;left:0px;width:1920px;height:1080px;"
            },
            painelUnico,
            rodape
        ]
    },
    t39_v2: {
        name: "T39 Bíblia 2 versões",
        color: null,
        category: "scripture",
        settings: { mode: "scripture", backgroundPath: IMG.cinza },
        items: [
            {
                style: `top: 80px;left: 60px;width: 1800px;height: 340px;${PAINEL}`,
                align: "",
                auto: true,
                lines: texto(1)
            },
            {
                style: `top: 450px;left: 60px;width: 1800px;height: 340px;${PAINEL}`,
                align: "",
                auto: true,
                lines: texto(2)
            },
            rodape
        ]
    }
}
// regiões (base 1920x1080): x0, y0, x1, y1. "faixa" = o pé do painel (dentro do padding: nunca tem letra)
const R = {
    topo: [40, 10, 1880, 60], // acima do painel: o fundo do modelo (A) ou a imagem azul (I)
    faixa: [140, 752, 1780, 790],
    faixa1: [140, 378, 1780, 412],
    faixa2: [140, 748, 1780, 782],
    rodape1: [60, 830, 1860, 942], // a linha da referência
    rodape2: [60, 942, 1860, 1060], // a linha do nome da versão
    painelB: [40, 330, 420, 750], // dentro do painel do "Blur box", à esquerda do texto (centralizado)
    texto: [110, 130, 1810, 750],
    texto1: [110, 130, 1810, 370],
    texto2: [110, 500, 1810, 740]
}
const ESTAVEIS = {
    A: ["topo", "faixa", "rodape1", "rodape2"],
    I: ["topo", "faixa", "rodape1", "rodape2"],
    V: ["topo", "faixa1", "faixa2", "rodape1", "rodape2"],
    B: ["topo"],
    M: ["topo"],
    // músicas (2ª revisão): sem soma, o caminho da leva 40; no 2 <-> 1 rápido o painel 1 cai até o fundo por um instante, igual na leva 40
    MF: ["topo"]
}
const TEXTOS = { A: ["texto"], I: ["texto"], V: ["texto1", "texto2"], B: [], M: ["texto"], MF: [] }
const FAIXAS = { A: ["faixa"], I: ["faixa"], V: ["faixa1", "faixa2"], B: [], M: ["faixa"], MF: ["faixa1", "faixa2"] }
const RODAPES = new Set(["rodape1", "rodape2"])

// ---------------------------------------------------------------- janela principal e saída
const j = await abrir("principal", { buffer: true })
const dados = await j.ev(`return get(S.dataPath) || ""`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados) || /[\\/]appdata[\\/]/i.test(dados)) throw new Error("recusado: pasta de dados real: " + dados)

const antes = await j.ev(`return JSON.stringify({ss:get(S.scriptureSettings), dt:get(S.drawerTabsData)?.scripture||null, as:get(S.activeScripture), td:get(S.transitionData)})`)
const COLECAO = "t39_duas"
const ID_ROTEIRO = "t39_roteiro"
const preparar = `
S.templates.update(a=>({...a, ...${JSON.stringify(MODELOS)}}))
S.scriptures.update(a=>({...a, ${JSON.stringify(COLECAO)}:{name:"T39 duas", collection:{versions:["nvi","ara"]}}}))
S.activePopup.set(null); S.outLocked.set(false); MODO("culto")
S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}}); const d=a.default; d.boundsLocked=true; d.screen=null; d.bounds={x:0,y:0,width:1920,height:1080}; return a})
await esp(400); S.outputDisplay.set(true); await esp(3000)
return 1`
const PRE_B = `const SC=await import(U("components/drawer/bible/scripture")); const {setOutput}=await import(U("components/helpers/output")); const {clearAll}=await import(U("components/output/clear"));`
/** escolhe o modelo e a aba (uma versão ou a coleção de duas) */
const usar = (modelo, aba) => `S.scriptureSettings.update(s=>({...s, template:${JSON.stringify(modelo)}})); S.drawerTabsData.update(a=>({...a, scripture:{...(a.scripture||{}), activeSubTab:${JSON.stringify(aba)}}})); await esp(300);`
const verso = (v) => `S.activeScripture.set({id:get(S.drawerTabsData).scripture.activeSubTab, reference:{book:43, chapters:[3], verses:[[${v}]]}}); await SC.playScripture();`

// ---------------------------------------------------------------- gravação da janela de saída (screencast)
function cdpAvaliar(url, expr) {
    return new Promise((res) => {
        const ws = new WebSocket(url)
        ws.addEventListener("open", () =>
            ws.send(
                JSON.stringify({
                    id: 1,
                    method: "Runtime.evaluate",
                    params: { expression: expr, returnByValue: true }
                })
            )
        )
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
async function alvoSaida() {
    for (let t = 0; t < 30; t++) {
        const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((a) => a.type === "page" && a.url.startsWith("http://localhost:3000"))
        for (const a of alvos) if ((await cdpAvaliar(a.webSocketDebuggerUrl, "!document.querySelector('[data-regiao=\"topo\"]')")) === true) return a.webSocketDebuggerUrl
        await esperar(1000)
    }
    throw new Error("janela de saida nao achada")
}
let ws = null
let quadros = []
let gravando = false
const avisos = new Set()
let nId = 0
const pend = new Map()
const enviar = (method, params = {}) =>
    new Promise((r) => {
        const id = ++nId
        pend.set(id, r)
        ws.send(JSON.stringify({ id, method, params }))
    })
const LARG = 640
const ALT = 360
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
        // os recuos da soma (aliancaCruzado.avisarUmaVez) vão para o relatório
        if (d.method === "Runtime.consoleAPICalled" && d.params.type === "warning") {
            const m = (d.params.args || []).map((a) => a.value ?? "").join(" ")
            if (m.startsWith("[cruzado]")) avisos.add(m)
            return
        }
        if (d.method === "Page.screencastFrame") {
            // carimbo do PRÓPRIO quadro (troca de buffer), não a chegada no Node
            if (gravando) quadros.push({ t: d.params.metadata?.timestamp ? d.params.metadata.timestamp * 1000 : Date.now(), data: d.params.data })
            ws.send(
                JSON.stringify({
                    id: ++nId,
                    method: "Page.screencastFrameAck",
                    params: { sessionId: d.params.sessionId }
                })
            )
        }
    })
    await enviar("Page.enable")
    await enviar("Runtime.enable")
    await enviar("Emulation.setFocusEmulationEnabled", { enabled: true })
    // o screencast só manda quadro quando a tela muda: um ponto de 4x4 no canto (fora de toda região medida) pisca a cada quadro de
    // animação, para a gravação ter as pontas (antes da troca e o fim) e a cadência regular. Só nesta janela de prova, pelo CDP.
    await enviar("Runtime.evaluate", {
        expression: `(()=>{ if(window.__t39p) return; const p=document.createElement("div"); p.style.cssText="position:fixed;right:0;bottom:0;width:4px;height:4px;z-index:2147483647;pointer-events:none"; document.body.appendChild(p); let k=0; window.__t39p=p; const f=()=>{ k^=1; p.style.background=k?"#010101":"#020202"; requestAnimationFrame(f) }; f() })()`
    })
    await enviar("Page.startScreencast", {
        format: "png",
        maxWidth: LARG,
        maxHeight: ALT,
        everyNthFrame: 1
    })
    await esperar(500)
}

// ---------------------------------------------------------------- medidas
let nQ = 0
function guardar(q) {
    const arq = join(QUADROS, `${++nQ}.png`)
    writeFileSync(arq, Buffer.from(q.data, "base64"))
    return { arq, ...lerPng(arq) }
}
const luma = (px, i) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
function caixa(img, nome) {
    const [x0, y0, x1, y1] = R[nome]
    return [Math.round((x0 / 1920) * img.w), Math.round((y0 / 1080) * img.h), Math.round((x1 / 1920) * img.w), Math.round((y1 / 1080) * img.h)]
}
/** a máscara dos pixels IGUAIS (±2 por canal) nas duas pontas, dentro da região */
function mascaraEstavel(a, b, nome) {
    const [x0, y0, x1, y1] = caixa(a, nome)
    const m = []
    for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
            const i = (y * a.w + x) * 4
            if (Math.abs(a.px[i] - b.px[i]) <= 2 && Math.abs(a.px[i + 1] - b.px[i + 1]) <= 2 && Math.abs(a.px[i + 2] - b.px[i + 2]) <= 2) m.push(i)
        }
    return m
}
const mediaNaMascara = (img, m) => (m.length ? m.reduce((s, i) => s + luma(img.px, i), 0) / m.length : NaN)
/** no rodapé, só o que é letra (mais claro que o fundo) e igual nas pontas: a parte igual da referência e o nome da versão */
function mascaraLetras(a, m) {
    const fundo = mediaRegiao(a, "topo")
    return m.filter((i) => luma(a.px, i) > fundo + 40)
}
function mediaRegiao(img, nome, canal = -1) {
    const [x0, y0, x1, y1] = caixa(img, nome)
    let s = 0,
        n = 0
    for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
            const i = (y * img.w + x) * 4
            s += canal < 0 ? luma(img.px, i) : img.px[i + canal]
            n++
        }
    return s / n
}
function desvioRegiao(img, nome) {
    const [x0, y0, x1, y1] = caixa(img, nome)
    let s = 0,
        s2 = 0,
        n = 0
    for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
            const v = luma(img.px, (y * img.w + x) * 4)
            s += v
            s2 += v * v
            n++
        }
    return Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2))
}
/** censo do DOM da saída (revisão B1/M6) */
const censo = async () =>
    (
        await enviar("Runtime.evaluate", {
            returnByValue: true,
            expression: `(()=>{ const cz=[...document.querySelectorAll(".cruzado")]; const tr=[...document.querySelectorAll(".transitioner")]; return { cz: cz.length, an: document.querySelectorAll(".vaga-ancora").length, tr: tr.length, nos: document.getElementsByTagName("*").length, isoladas: cz.filter(c=>c.style.isolation==="isolate").length, somando: tr.filter(t=>t.style.mixBlendMode && t.style.mixBlendMode!=="normal").length, cheias: cz.filter(c=>c.children.length>1).length } })()`
        })
    )?.result?.result?.value || {}
function conferirRepouso(nome, c) {
    ok(`${nome} repouso: nenhuma camada somando nem caixa isolada (B1)`, c.somando === 0 && c.isoladas === 0, JSON.stringify(c))
    ok(`${nome} repouso: no máximo 1 camada por caixa e nenhuma caixa sem âncora`, c.cheias === 0 && c.cz <= c.an, JSON.stringify(c))
}
const f1 = (n) => (Number.isFinite(n) ? n.toFixed(1) : String(n))

let nCaso = 0
/**
 * Grava `acao` (código da página) com `ini` no ar antes. `tipo` = A, I ou V (as regiões). `rapido` = setas seguidas (as pontas do texto
 * são versículos diferentes: só as regiões estáveis, o vermelho e o "só fundo" contam).
 */
async function caso(nome, tipo, ini, acao, { ms = 2400, rapido = false, semFundoOk = false, musica = false } = {}) {
    if (SO && !SO.includes(nome)) return
    if (ini) {
        await j.ev(`${PRE_B} ${ini} return 1`)
        await esperar(2500)
    }
    quadros = []
    gravando = true
    await esperar(300)
    const t0 = Date.now()
    await j.ev(`${PRE_B} ${acao} return 1`)
    await esperar(ms)
    gravando = false
    const imgs = quadros.map((q) => ({ dt: q.t - t0, ...guardar(q) }))
    const n = imgs.filter((m) => m.dt >= 0 && m.dt < 900).length
    ok(`${nome} quadros: >= 45 nos primeiros 900 ms (caso ${++nCaso})`, n >= 45, String(n))
    const pre = imgs.filter((m) => m.dt < 0)
    const a = pre[pre.length - 1] || imgs[0]
    const b = imgs[imgs.length - 1]
    if (!a || !b) return ok(`${nome} sem quadros`, false)

    // regiões estáveis
    const desvios = {}
    const serieRodape = new Map()
    let pior = { d: 0, img: a, onde: "" }
    for (const reg of ESTAVEIS[tipo]) {
        let m = mascaraEstavel(a, b, reg)
        if (RODAPES.has(reg)) m = mascaraLetras(a, m)
        const base = mediaNaMascara(a, m)
        let maxD = 0
        for (const img of imgs) {
            const d = mediaNaMascara(img, m) - base
            if (reg === "rodape1") serieRodape.set(img, d)
            if (Math.abs(d) > Math.abs(maxD)) maxD = d
            if (Math.abs(d) > Math.abs(pior.d)) pior = { d, img, onde: reg }
        }
        desvios[reg] = { n: m.length, base: f1(base), max: f1(maxD) }
        ok(`${nome} ${reg} estável: a ±2/255 em todos os quadros`, m.length > 20 && Math.abs(maxD) <= 2, `${m.length} px, base ${f1(base)}, pior ${f1(maxD)}`)
    }
    // vermelho (a camada Fundo do modelo com imagem)
    if (tipo === "I") {
        const maxR = Math.max(...imgs.map((img) => mediaRegiao(img, "topo", 0)))
        ok(`${nome} nenhum quadro com o Fundo vermelho`, maxR < 12, `max R ${f1(maxR)}`)
    }
    // "só fundo": o painel some (o pé do painel fica da cor do fundo)
    for (const reg of FAIXAS[tipo]) {
        const painel = mediaRegiao(a, reg)
        const fundo = mediaRegiao(a, "topo")
        // a soma passando de 1: o painel translúcido fica mais escuro que DOIS painéis normais um sobre o outro (fundo·(1−a)²)
        const piso = (painel * painel) / fundo - 3
        const minimo = Math.min(...imgs.map((img) => mediaRegiao(img, reg)))
        ok(`${nome} ${reg}: nunca mais escuro que duas camadas normais (a soma não passa de 1)`, minimo >= piso, `painel ${f1(painel)}, piso ${f1(piso)}, mínimo ${f1(minimo)}`)
        if (semFundoOk) continue
        const limite = (painel + fundo) / 2
        const sem = imgs.filter((img) => mediaRegiao(img, reg) > limite)
        ok(`${nome} ${reg}: nenhum quadro só com o fundo (o painel nunca some)`, sem.length === 0, `painel ${f1(painel)}, fundo ${f1(fundo)}; ${sem.length} quadros sem painel${sem.length ? " (de " + sem[0].dt + " a " + sem[sem.length - 1].dt + " ms)" : ""}`)
    }
    // o texto que muda nunca fica mais escuro que as duas pontas
    if (!rapido)
        for (const reg of TEXTOS[tipo]) {
            const la = mediaRegiao(a, reg)
            const lb = mediaRegiao(b, reg)
            const min = Math.min(...imgs.map((img) => mediaRegiao(img, reg)))
            ok(`${nome} ${reg}: nunca mais escuro que as duas pontas`, min >= Math.min(la, lb) - 2, `pontas ${f1(la)} / ${f1(lb)}, mínimo ${f1(min)}`)
            const max = Math.max(...imgs.map((img) => mediaRegiao(img, reg)))
            ok(`${nome} ${reg}: nunca mais claro que as duas pontas (estouro)`, max <= Math.max(la, lb) + 2, `pontas ${f1(la)} / ${f1(lb)}, máximo ${f1(max)}`)
        }
    console.log(
        `     ${nome} serie faixa/rodape: ` +
            imgs
                .filter((img, k) => img.dt > -40 && img.dt < 1500 && (process.env.T39_TUDO || k % 2 === 0))
                .map((img) => `${img.dt}:${FAIXAS[tipo][0] ? f1(mediaRegiao(img, FAIXAS[tipo][0])) : "-"}/${f1(serieRodape.get(img) ?? 0)}`)
                .join(" ")
    )
    if (tipo === "B") {
        // o painel do "Blur box" desfoca as listras: o desvio dentro dele fica bem abaixo do das listras sem painel (topo)
        const dPainel = desvioRegiao(b, "painelB")
        const dListras = desvioRegiao(b, "topo")
        ok(`${nome} painel continua desfocado depois da troca (backdrop-filter)`, dPainel < dListras * 0.3, `desvio no painel ${f1(dPainel)}, nas listras ${f1(dListras)}; antes da troca ${f1(desvioRegiao(a, "painelB"))}`)
    }
    const c = await censo()
    conferirRepouso(nome, c)
    if (musica) ok(`${nome} música: nenhuma âncora nem caixa da soma (caminho da leva 40)`, c.an === 0 && c.cz === 0, JSON.stringify(c))
    if (ROTULO) {
        mkdirSync(PNGS, { recursive: true })
        copyFileSync(a.arq, join(PNGS, `leva-k-fade-${ROTULO}-${nome}-0-antes-da-troca.png`))
        copyFileSync(pior.img.arq, join(PNGS, `leva-k-fade-${ROTULO}-${nome}-1-pior-${pior.onde}-${pior.img.dt}ms.png`))
        copyFileSync(b.arq, join(PNGS, `leva-k-fade-${ROTULO}-${nome}-2-fim.png`))
    }
    return desvios
}
const seta = (lista, pausa) => lista.map((v) => verso(v)).join(` await esp(${pausa}); `)

// roteiro: o show de Bíblia de verdade (um versículo por slide), montado pelo próprio app como o "+ roteiro" faz, só no cache
const montarRoteiro = (versos) => `
S.activeScripture.set({id:get(S.drawerTabsData).scripture.activeSubTab, reference:{book:43, chapters:[3], verses:[[${versos.join(",")}]]}}); await esp(200)
const conteudo = await SC.getActiveScripturesContent(); const show = await SC.getScriptureShow(conteudo, true)
if(!show) throw new Error("getScriptureShow nao montou")
S.shows.update(a=>({...a, ${JSON.stringify(ID_ROTEIRO)}:{name:show.name, category:null, timestamps:show.timestamps}}))
S.showsCache.update(a=>({...a, ${JSON.stringify(ID_ROTEIRO)}:show})); await esp(300)
window.__t39layout = show.settings.activeLayout; window.__t39n = show.layouts[show.settings.activeLayout].slides.length;`
// músicas (revisão): shows só no cache, um layout "L"
const ID_MUSICA = "t39_musica"
const linhaM = (t) => ({ align: "", text: [{ value: t, style: "font-size: 90px;line-height:1.2em;letter-spacing:2px;text-shadow: 0 0 #000000;" }] })
const BLUR = "top:310px;left:0px;height:460px;width:1920px;background-color: rgb(0 0 0 / 0.5);backdrop-filter: blur(10px);"
const painelM = (t, extra = {}) => ({ style: `top: 80px;left: 60px;width: 1800px;height: 720px;${PAINEL}`, align: "", lines: [linhaM(t)], ...extra })
const painelM1 = (t) => ({ style: `top: 80px;left: 60px;width: 1800px;height: 340px;${PAINEL}`, align: "", lines: [linhaM(t)] })
const painelM2 = (t) => ({ style: `top: 450px;left: 60px;width: 1800px;height: 340px;${PAINEL}`, align: "", lines: [linhaM(t)] })
const trans = (duration) => ({ actions: { transition: { type: "fade", duration, easing: "sine" } } })
const MUSICAS = {
    b: [[{ style: BLUR, align: "", lines: [linhaM("Graça"), linhaM("sublime")] }], [{ style: BLUR, align: "", lines: [linhaM("Que me"), linhaM("salvou")] }]],
    t: [[painelM("Rápido 1", trans(300))], [painelM("Lento 2", trans(900))], [painelM("Rápido 3", trans(300))], [painelM("Lento 4", trans(900))], [painelM("Rápido 5", trans(300))]],
    f: [[painelM1("Dois 1"), painelM2("Dois 1b")], [painelM1("Um 2")], [painelM1("Dois 3"), painelM2("Dois 3b")], [painelM1("Um 4")], [painelM1("Dois 5"), painelM2("Dois 5b")]],
    h: [[painelM("Some em 1 s", { actions: { hideTimer: 1 } })], [painelM("Novo 2")], [painelM("Novo 3")]]
}
const montarMusica = (k) => `
const slides={}; ${JSON.stringify(MUSICAS[k])}.forEach((items,i)=>{slides["s"+i]={group:"V"+i,color:null,settings:{},notes:"",items}})
const show={name:"T39 música ${k}",category:null,settings:{activeLayout:"L",template:null},timestamps:{created:Date.now(),modified:null,used:null},meta:{},quickAccess:{},slides,layouts:{L:{name:"L",notes:"",slides:Object.keys(slides).map(id=>({id}))}},media:{}}
S.shows.update(a=>({...a,${JSON.stringify(ID_MUSICA)}:{name:show.name,category:null,timestamps:show.timestamps}}))
S.showsCache.update(a=>({...a,${JSON.stringify(ID_MUSICA)}:show})); await esp(300);`
const slideMusica = (i) => `setOutput("slide",{id:${JSON.stringify(ID_MUSICA)},layout:"L",index:${i}});`
const slideDoRoteiro = (i) => `setOutput("slide",{id:${JSON.stringify(ID_ROTEIRO)},layout:window.__t39layout,index:${i}});`

try {
    await j.ev(preparar)
    await ligarGravador()

    // ---------------- A: gaveta, modelo com painel, sobre o fundo cinza do modelo
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${usar("t39_a", "nvi")} return 1`)
    await caso("A1", "A", verso(16), verso(17))
    await caso("A2", "A", verso(16), seta([17, 18, 19, 20], 150), {
        rapido: true
    })
    await caso("A3", "A", verso(16), seta([17, 18, 19, 20, 21, 22, 23, 24], 33), {
        rapido: true
    })

    // ---------------- I: gaveta, modelo com imagem azul de tela cheia sobre a camada Fundo vermelha
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${usar("t39_img", "nvi")} setOutput("background",{path:${JSON.stringify(IMG.vermelho)},type:"image",name:"vermelho.png"}); await esp(1200); return 1`)
    await caso("I1", "I", verso(16), verso(17))
    await caso("I2", "I", verso(16), seta([17, 18, 19, 20], 150), {
        rapido: true
    })
    await caso("I3", "I", verso(16), seta([17, 18, 19, 20, 21, 22, 23, 24], 33), {
        rapido: true
    })

    // ---------------- V: gaveta, duas versões
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${usar("t39_v2", COLECAO)} return 1`)
    await caso("V1", "V", verso(16), verso(17))
    await caso("V2", "V", verso(16), seta([17, 18, 19, 20], 150), {
        rapido: true
    })

    // ---------------- R: a Bíblia no roteiro (show real, com index): modelo A sobre o fundo cinza; RI: modelo com imagem sobre o vermelho
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${usar("t39_a", "nvi")} ${montarRoteiro([16, 17, 18, 19, 20])} setOutput("background",{path:${JSON.stringify(IMG.cinza)},type:"image",name:"cinza.png"}); await esp(1200); return 1`)
    await caso("R1", "A", slideDoRoteiro(0), slideDoRoteiro(1))
    await caso("R2", "A", slideDoRoteiro(0), [1, 2, 3, 4].map(slideDoRoteiro).join(" await esp(150); "), { rapido: true })
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${usar("t39_img", "nvi")} ${montarRoteiro([16, 17, 18, 19, 20])} setOutput("background",{path:${JSON.stringify(IMG.vermelho)},type:"image",name:"vermelho.png"}); await esp(1200); return 1`)
    await caso("RI1", "I", slideDoRoteiro(0), slideDoRoteiro(1))
    await caso("RI2", "I", slideDoRoteiro(0), [1, 2, 3, 4].map(slideDoRoteiro).join(" await esp(150); "), { rapido: true })

    // ---------------- músicas (revisão B1, M1, M2)
    const fundoM = (img) => `setOutput("background",{path:${JSON.stringify(img)},type:"image",name:"f.png"}); await esp(1200);`
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${montarMusica("b")} ${fundoM(IMG.listras)} return 1`)
    await caso("MB", "B", slideMusica(0), slideMusica(1), { musica: true })
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${montarMusica("t")} ${fundoM(IMG.cinza)} return 1`)
    await caso("MT", "M", slideMusica(0), [1, 2, 3, 4].map(slideMusica).join(" await esp(150); "), { rapido: true, semFundoOk: true, musica: true })
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${montarMusica("f")} ${fundoM(IMG.cinza)} return 1`)
    await caso("MF", "MF", slideMusica(0), [1, 2, 3, 4].map(slideMusica).join(" await esp(150); "), { rapido: true, semFundoOk: true, musica: true })
    await j.ev(`${PRE_B} clearAll(); await esp(800); ${montarMusica("h")} ${fundoM(IMG.cinza)} return 1`)
    await caso("MH", "M", slideMusica(0), slideMusica(1), { ms: 3200, rapido: true, semFundoOk: true, musica: true })

    // ---------------- L: o culto de 2 h em miniatura: 240 trocas na gaveta, o DOM da saída não cresce
    if (!SO || SO.includes("L")) {
        await j.ev(`${PRE_B} clearAll(); await esp(800); ${usar("t39_a", "nvi")} ${verso(16)} return 1`)
        await esperar(2500)
        const c0 = await censo()
        await j.ev(`${PRE_B} for (let k = 0; k < 240; k++) { ${verso("16 + (k % 9)")} await esp(40 + ((k * 37) % 121)) } return 1`)
        await esperar(3000)
        const c1 = await censo()
        ok("L 240 trocas: o DOM da saída volta ao tamanho (camadas e nós)", c1.tr === c0.tr && c1.nos <= c0.nos + 10, `antes ${JSON.stringify(c0)} depois ${JSON.stringify(c1)}`)
        conferirRepouso("L", c1)
        await j.ev(`${PRE_B} clearAll(); return 1`)
        await esperar(2500)
        const c2 = await censo()
        ok("L depois do limpar: nenhuma caixa", c2.cz === 0, JSON.stringify(c2))
    }
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    gravando = false
    try {
        await enviar("Page.stopScreencast")
        await enviar("Runtime.evaluate", {
            expression: "window.__t39p && window.__t39p.remove()"
        })
        ws.close()
    } catch {}
    const a = JSON.parse(antes)
    await j
        .ev(
            `const {clearAll}=await import(U("components/output/clear")); clearAll(); await esp(300)
S.scriptureSettings.set(${JSON.stringify(a.ss)}); S.activeScripture.set(${JSON.stringify(a.as)})
S.drawerTabsData.update(d=>{ if(${JSON.stringify(a.dt)}) d.scripture=${JSON.stringify(a.dt)}; else delete d.scripture; return d })
S.templates.update(t=>{ ${JSON.stringify(Object.keys(MODELOS))}.forEach(k=>delete t[k]); return t })
S.scriptures.update(s=>{ delete s[${JSON.stringify(COLECAO)}]; return s })
S.showsCache.update(x=>{delete x[${JSON.stringify(ID_ROTEIRO)}]; delete x[${JSON.stringify(ID_MUSICA)}]; return x}); S.shows.update(x=>{delete x[${JSON.stringify(ID_ROTEIRO)}]; delete x[${JSON.stringify(ID_MUSICA)}]; return x})
S.outputDisplay.set(false); return 1`
        )
        .catch(() => {})
    console.log(`\navisos [cruzado] da saída: ${avisos.size ? [...avisos].join(" | ") : "nenhum"}`)
    console.log(falhas.length ? `\nT39: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT39: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
