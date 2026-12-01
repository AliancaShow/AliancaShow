// Leva 31: "Limpar para logo" (botao Logo na faixa de camadas, no lugar do antigo "Limpar tudo", e a tecla F6). Contra o Show de dev (CDP),
// SEMPRE no perfil de teste. Cliques e teclas REAIS (nunca force); o que nao tem gesto (escolher a arte, que abre o dialogo do sistema) usa o
// mesmo modulo que a pagina usa (escolherLogo), e isso esta dito no passo.
//
//   duas fases (o processo e morto entre elas, como o instalador faz):
//     FS_PERFIL_DIR=C:/perfil-teste-igreja node scripts/prova-culto/t26-logo.mjs antes      L01-L04 e mata o processo (L05, 1a metade)
//     FS_PERFIL_DIR=... bash scripts/prova-culto/reiniciar.sh
//     FS_PERFIL_DIR=... node scripts/prova-culto/t26-logo.mjs depois     L05 (o logo continua pronto) e L06-L20; no fim limpa o perfil
//
// ANTES DE TUDO: a pasta de dados do app aberto tem de estar DENTRO de FS_PERFIL_DIR (a fumaca grava em <pasta de dados>/Logo). Vazia (o
// padrao e Documentos/AliancaShow) ou fora: para alto.
//
// O perfil volta como estava: o que a fumaca cria (saida B com janela, retorno temporario, show com video, estilos que o Visual der a B) e
// apagado no fim, e o Visual e os estilos das saidas voltam a foto tirada antes do L10 (tambem no finally).
//
// Fora daqui (de proposito):
//   - L16 "disco lento": o canal do Electron (window.api, contextBridge) e congelado; nao ha como atrasar so o DOES_MEDIA_EXIST por CDP.
//     Coberto em src/frontend/utils/aliancaLogo.test.ts ("disco lento (> 1,5 s)").
//   - arquivo "so online" do OneDrive: nao da para simular; o mesmo ramo (existe mas nao abre) e o L03/L19.
// Registra sem reprovar (comportamento ja existente): M-7 (vídeo de fundo que estava antes do logo pode nao voltar a tocar no "Voltar") e
// A12 (Biblia no ar + F6: a seta seguinte nao volta a Biblia, igual ao F2).
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { deflateSync } from "node:zlib"
import { PORTA, conectar } from "./cdp.mjs"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, tecla } from "./lib.mjs"

const fase = process.argv[2]
if (fase !== "antes" && fase !== "depois") {
    console.error("uso: node scripts/prova-culto/t26-logo.mjs antes|depois")
    process.exit(2)
}
const PERFIL = perfilDaProva()
const TESTE = join(PERFIL, "logo-teste")
const ESTADO = join(TESTE, "estado.json")
const falhas = []
const anotados = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const anotar = (n, x) => (console.log(`nota  ${n} :: ${x}`), anotados.push(n))

const j = await abrir("principal", { buffer: true })
const dom = (expr) => j.ev(`return ${expr}`)
const clique = async (expr) => {
    const a = await localizar(j, expr)
    if (!a.ok) throw new Error("alvo: " + a.motivo + " :: " + expr)
    await clicarEm(j, a.x, a.y, 1)
    return a
}

// ---------------------------------------------------------------- guarda da pasta de dados
const barra = (p) =>
    String(p || "")
        .split(String.fromCharCode(92))
        .join("/")
// revisao M3: a pasta vem do PROCESSO PRINCIPAL (Main.DATA_PATH = getDataFolderRoot(), onde o Electron grava o Logo/), nao so da store
const dataPath = barra(await j.ev(`const {requestMain}=await import(U("IPC/main")); return (await requestMain("DATA_PATH")) || ""`))
const dataPathStore = barra(await j.ev(`return get(S.dataPath) || ""`))
const dentroDe = (p) => !!p && (p + "/").toLowerCase().startsWith((PERFIL.replace(/\/+$/, "") + "/").toLowerCase())
const dentro = dentroDe(dataPath) && (!dataPathStore || dentroDe(dataPathStore))
if (!dentro) {
    console.error(`t26: RECUSADO. A pasta de dados do app aberto (principal: ${dataPath || "vazia"}; store: ${dataPathStore || "vazia = Documentos/AliancaShow"}) nao esta dentro de FS_PERFIL_DIR (${PERFIL}).`)
    process.exit(1)
}
const PASTA_LOGO = join(dataPath, "Logo")
const REG = join(PASTA_LOGO, "logo.json")

// ---------------------------------------------------------------- imagens de teste (geradas aqui)
function crc32(buf) {
    let c = ~0
    for (const b of buf) {
        c ^= b
        for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
    return ~c >>> 0
}
function png(w, h) {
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
    ihdr[8] = 8 // 8 bits
    ihdr[9] = 2 // RGB
    const linhas = []
    for (let y = 0; y < h; y++) {
        const l = Buffer.alloc(1 + w * 3)
        for (let x = 0; x < w; x++) l.set([40 + x * 3, 120, 200 - y * 3], 1 + x * 3)
        linhas.push(l)
    }
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(Buffer.concat(linhas))), bloco("IEND", Buffer.alloc(0))])
}
const IMG = { bom: join(TESTE, "bom.png"), ruim: join(TESTE, "ruim.png"), heic: join(TESTE, "foto.heic"), svg: join(TESTE, "so-viewbox.svg") }
function gerarImagens() {
    mkdirSync(TESTE, { recursive: true })
    writeFileSync(IMG.bom, png(64, 32))
    writeFileSync(IMG.ruim, Buffer.from(Array.from({ length: 512 }, (_, i) => (i * 97 + 13) & 255)))
    writeFileSync(IMG.heic, "nao e uma imagem de verdade")
    writeFileSync(IMG.svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><rect width="100" height="40" fill="#2a6"/></svg>`)
}

// ---------------------------------------------------------------- leitores
const MODS = `const LG=await import(U("utils/aliancaLogo")); const LL=await import(U("utils/aliancaLogoLogica")); const AV=await import(U("utils/aliancaAvisos"));`
const estadoLogo = () => j.ev(`${MODS} return get(LG.logoDaIgreja)`)
const saidas = () => j.ev(`return Object.fromEntries(Object.entries(get(S.outputs)).filter(([,o])=>o.enabled&&!o.stageOutput).map(([k,o])=>[k,JSON.parse(JSON.stringify(o.out||{}))]))`)
const ativas = () => j.ev(`return Object.entries(get(S.outputs)).filter(([,o])=>o.enabled&&o.active&&!o.stageOutput).map(([k])=>k).sort()`)
const avisos = () => j.ev(`${MODS} return get(AV.avisos).map(a=>({chave:a.chave,nivel:a.nivel,texto:a.texto}))`)
// o historico cresce no COMECO (o mais novo em cima, no maximo 30): marca o maior id antes e le so o que veio depois
const historicoDepois = (id) => j.ev(`${MODS} return get(AV.historicoDeAvisos).filter(a=>a.id>${Number(id) || 0}).map(a=>a.chave+" | "+a.texto)`)
const idDoHistorico = () => j.ev(`${MODS} return Math.max(0,...get(AV.historicoDeAvisos).map(a=>a.id))`)
const botao = () => j.ev(`const b=document.querySelector('[data-acao=camadas] [data-camada=logo]'); return b ? {titulo:b.dataset.title, marca:b.dataset.marca, aceso:b.dataset.aceso==="1", desab:b.disabled} : null`)
const ehLogo = (b) => !!b && b.aliancaLogo === true
const soltarSelecao = () => j.ev(`document.activeElement?.blur?.(); S.selected.set({id:null,data:[]}); await esp(150); return 1`)
async function f6() {
    await soltarSelecao()
    await tecla(j, "F6")
    await esperar(2200) // teto de 1,5 s + folga
}
async function porSlide(i = 1) {
    await soltarSelecao()
    const a = await localizar(j, `document.querySelectorAll("#showArea .slide")[${i}]`)
    if (!a.ok) throw new Error("slide " + i + " nao achado: " + a.motivo)
    await clicarEm(j, a.x, a.y)
    await esperar(700)
}
async function prepararShow() {
    await j.ev(`S.activePopup.set(null); S.outLocked.set(false); T.trocarTela("show","segmentado"); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); S.outputCache.set(null)
const p=get(S.projects); const alvo=Object.entries(p).find(([k,v])=>(v.shows||[]).some(s=>(s.type===undefined||s.type==="show")))
S.activeProject.set(alvo[0]); const i=alvo[1].shows.findIndex(s=>(s.type===undefined||s.type==="show"))
const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([alvo[1].shows[i].id])
S.activeShow.set({id:alvo[1].shows[i].id,index:i,type:"show"}); S.activeDrawerTab.set("shows"); await esp(1200); return 1`)
}
// na janela de saida so le o store que ela JA carregou (nunca importa modulo novo la)
const SO_STORES = `const e=performance.getEntriesByType("resource").map(r=>r.name).filter(x=>x.includes("/src/frontend/stores.ts")); if(!e.length) return null; const S=await import(e[e.length-1]); const get=(s)=>{let x;s.subscribe(v=>x=v)();return x};`
/** as janelas de saida (cada uma sabe o proprio id: o `outputs` dela tem so ela) e se desenham uma img com a copia do logo */
async function janelasDeSaida(nomeDoArquivo) {
    const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((t) => t.type === "page" && t.url.startsWith("http://localhost:3000"))
    const r = {}
    for (const t of alvos) {
        const w = await conectar(t.webSocketDebuggerUrl)
        try {
            const v = await w.avaliar(SO_STORES + `if(document.querySelector('[data-regiao="topo"]')) return null; const id=Object.keys(get(S.outputs))[0]; const imgs=[...document.querySelectorAll("img")].filter(i=>decodeURIComponent(i.src).includes(${JSON.stringify(nomeDoArquivo)})); return {id, logo: imgs.some(i=>i.complete&&i.naturalWidth>0&&i.getBoundingClientRect().width>0)}`)
            if (v) r[v.id] = v.logo
        } finally {
            w.fechar()
        }
    }
    return r
}

// ================================================================ fase ANTES
if (fase === "antes") {
    try {
        if (existsSync(PASTA_LOGO) && readdirSync(PASTA_LOGO).length) throw new Error(`o perfil de teste ja tem ${PASTA_LOGO}: restaure o perfil antes (a fumaca comeca sem logo)`)
        gerarImagens()
        await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
        await prepararShow()

        // L01
        await j.ev(`${MODS} await LG.carregarLogo(); await esp(300); return 1`)
        const b1 = await botao()
        ok("L01 o botao Logo esta na faixa, pendente (sem logo); nao existe mais o 'Limpar tudo'", b1?.marca === "pendente" && /^Sem logo/.test(b1.titulo) && !(await dom(`!!document.querySelector('[data-camada=tudo]')`)), JSON.stringify(b1))
        ok("L01 estado 'sem'", (await estadoLogo()).fase === "sem")

        // L02
        await porSlide(1)
        const antes2 = JSON.stringify(await saidas())
        const h2 = await idDoHistorico()
        await clique(`document.querySelector('[data-acao=camadas] [data-camada=logo]')`)
        await esperar(800)
        ok("L02 sem logo: o clique avisa e o telao nao muda", JSON.stringify(await saidas()) === antes2 && (await historicoDepois(h2)).some((l) => l.includes("Nenhum logo escolhido")), (await historicoDepois(h2)).join(" || "))

        // L03 (escolha pelo modulo: o dialogo do sistema nao e dirigivel por CDP)
        const r3a = await j.ev(`${MODS} return await LG.escolherLogo(${JSON.stringify(barra(IMG.heic))})`)
        const r3b = await j.ev(`${MODS} return await LG.escolherLogo(${JSON.stringify(barra(IMG.ruim))})`)
        ok("L03 .heic e PNG corrompido recusados; Logo/ sem logo.json", r3a === false && r3b === false && !existsSync(REG), `heic=${r3a} ruim=${r3b} reg=${existsSync(REG)}`)
        ok("L03 estado continua 'sem'", (await estadoLogo()).fase === "sem")
        // L03b (A11): SVG so com viewBox. Aceito? (fica registrado; depois troca pelo PNG bom)
        const r3c = await j.ev(`${MODS} return await LG.escolherLogo(${JSON.stringify(barra(IMG.svg))})`)
        ok("L03b SVG so com viewBox e aceito (A11)", r3c === true, String(r3c))

        // L04
        const r4 = await j.ev(`${MODS} return await LG.escolherLogo(${JSON.stringify(barra(IMG.bom))})`)
        const reg = existsSync(REG) ? JSON.parse(readFileSync(REG, "utf8")) : null
        const copia = reg?.arquivo ? join(PASTA_LOGO, reg.arquivo) : ""
        ok("L04 PNG bom: Logo/logo-*.png com o mesmo tamanho, logo.json aponta para ele, estado pronto", r4 === true && /^logo-\d+\.png$/.test(reg?.arquivo || "") && existsSync(copia) && statSync(copia).size === statSync(IMG.bom).size && (await estadoLogo()).fase === "pronto", JSON.stringify(reg))
        ok("L04 nenhum .tmp sobrou", !readdirSync(PASTA_LOGO).some((n) => n.endsWith(".tmp")), readdirSync(PASTA_LOGO).join(","))
        writeFileSync(ESTADO, JSON.stringify({ arquivo: reg?.arquivo, nome: reg?.nome }))

        // L05 (1a metade): mata o processo a forca, como o instalador (sem Salvar, sem fechar normal)
        const ver = await (await fetch(`http://127.0.0.1:${PORTA}/json/version`)).json()
        const nav = await conectar(ver.webSocketDebuggerUrl)
        const info = await nav.enviar("SystemInfo.getProcessInfo").catch(() => null)
        const pid = info?.result?.processInfo?.find((p) => p.type === "browser")?.id
        nav.fechar()
        if (!pid) throw new Error("nao achei o pid do Electron de dev pelo CDP: mate-o a mao (so ele) e rode reiniciar.sh")
        console.log(`L05 matando o Electron de dev (pid ${pid}) a forca; rode reiniciar.sh e depois a fase "depois"`)
        const { execSync } = await import("node:child_process")
        execSync(`taskkill /F /T /PID ${pid}`, { stdio: "inherit" })
    } catch (e) {
        console.log("FALHA excecao", e.message)
        falhas.push("excecao")
    }
    console.log(falhas.length ? "FALHAS: " + falhas.join(" | ") : "fase antes verde")
    process.exit(falhas.length ? 1 : 0)
}

// ================================================================ fase DEPOIS
const anterior = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, "utf8")) : null
let overlaysOriginais = null
let saidaBCriada = false
let fotoVisual = null
let retornoCriado = false
let showVideoCriado = false
let visualAtivo = ""
const SAIDA_B = "t26b"
const SAIDA_RET = "ret_t26"
const LAYOUT_RET = "L_t26"
const SHOW_VIDEO = "t26v"
/** foto do Visual e dos estilos ANTES de mexer: o Visual pode dar a B um estilo so dela, e a fumaca muda as camadas de A e B */
const fotografarVisual = () =>
    j.ev(`return JSON.parse(JSON.stringify({visuais:get(S.special)?.aliancaVisuais ?? null, styles:get(S.styles)||{}, estilos:Object.fromEntries(Object.entries(get(S.outputs)).map(([k,o])=>[k,o.style ?? null]))}))`)
/** devolve o Visual, os estilos (tira os que nasceram, volta os mudados) e o estilo de cada saida que existia; a foto do rascunho aceita */
const devolverVisual = (f) =>
    j.ev(`const f=${JSON.stringify(f)}; const RAS=await import(U("utils/aliancaConfigRascunho")); const cam=[["special","aliancaVisuais"]]
S.special.update(s=>{const n={...s}; if(f.visuais===null) delete n.aliancaVisuais; else n.aliancaVisuais=f.visuais; return n})
S.styles.update(a=>{for(const k of Object.keys(a)) if(!(k in f.styles)){delete a[k]; cam.push(["styles",k])} for(const [k,v] of Object.entries(f.styles)) if(JSON.stringify(a[k])!==JSON.stringify(v)){a[k]=v; cam.push(["styles",k])} return a})
S.outputs.update(a=>{for(const [k,st] of Object.entries(f.estilos)) if(a[k] && (a[k].style ?? null)!==st){ if(st===null) delete a[k].style; else a[k].style=st; cam.push(["outputs",k,"style"]) } return a})
RAS.aceitarCaminhosNaFoto(cam); await esp(800); return cam.length`)
const apagarSaidaB = () =>
    j.ev(`const O=await import(U("components/helpers/output")); O.toggleOutputs([${JSON.stringify(SAIDA_B)}],{state:false, force:true}); await esp(800); S.outputs.update(a=>{delete a[${JSON.stringify(SAIDA_B)}]; return a}); await esp(1500); return 1`)
const apagarRetorno = () =>
    j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); SR.desligarSoRetorno(); await esp(300); S.outputs.update(a=>{delete a[${JSON.stringify(SAIDA_RET)}]; return a}); S.stageShows.update(s=>{const n={...s}; delete n[${JSON.stringify(LAYOUT_RET)}]; return n}); await esp(300); return 1`)
const apagarShowVideo = (ids) =>
    j.ev(`S.outputs.update(a=>{for(const id of ${JSON.stringify(ids)}) if(a[id]?.out?.slide?.id===${JSON.stringify(SHOW_VIDEO)}) a[id].out={...a[id].out, slide:null}; return a}); await esp(300); S.showsCache.update(s=>{delete s[${JSON.stringify(SHOW_VIDEO)}]; return s}); return 1`)
try {
    if (!anterior?.arquivo) throw new Error("rode a fase 'antes' primeiro (falta " + ESTADO + ")")
    await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    await esperar(2500) // a carga do logo comeca na montagem da faixa
    // L05
    const e5 = await estadoLogo()
    ok("L05 depois de matar o processo e reabrir: o logo continua pronto (sem passar por Salvar)", e5.fase === "pronto" && e5.logo?.caminho?.endsWith(anterior.arquivo), JSON.stringify(e5))
    const CAMINHO = e5.logo?.caminho || join(PASTA_LOGO, anterior.arquivo)
    const COPIA = join(PASTA_LOGO, anterior.arquivo)
    ok("L05 a copia velha (o SVG do L03b) saiu na partida (limparVelhas)", readdirSync(PASTA_LOGO).filter((n) => n.startsWith("logo-")).length === 1, readdirSync(PASTA_LOGO).join(","))

    await prepararShow()

    // L06: slide 2 + sobreposicao solta + uma travada; F6 real
    const ids = await ativas()
    overlaysOriginais = await j.ev(`return JSON.parse(JSON.stringify(get(S.overlays)))`)
    const ov = Object.keys(overlaysOriginais).slice(0, 2)
    if (ov.length < 2) throw new Error("o perfil de teste precisa de 2 sobreposicoes (tem " + ov.length + ")")
    await porSlide(1)
    await j.ev(`S.overlays.update(o=>{o[${JSON.stringify(ov[0])}].locked=true; o[${JSON.stringify(ov[1])}].locked=false; return o}); S.outputs.update(a=>{for(const id of ${JSON.stringify(ids)}) a[id].out={...(a[id].out||{}), overlays:${JSON.stringify(ov)}}; return a}); await esp(400); return 1`)
    const slideAntes = (await saidas())[ids[0]]?.slide
    await f6()
    const s6 = await saidas()
    ok(
        "L06 F6: todas as saidas ativas com o fundo de logo, sem slide",
        ids.every((id) => ehLogo(s6[id]?.background) && !s6[id]?.slide),
        JSON.stringify(ids.map((id) => [id, s6[id]?.background?.path, !!s6[id]?.slide]))
    )
    ok(
        "L06 a travada fica e a solta sai",
        ids.every((id) => (s6[id]?.overlays || []).includes(ov[0]) && !(s6[id]?.overlays || []).includes(ov[1])),
        JSON.stringify(ids.map((id) => s6[id]?.overlays))
    )
    ok("L06 'Voltar o que foi limpo' guardado", await j.ev(`const c=get(S.outputCache); return !!c && Object.keys(c).some(k=>!k.includes("playing"))`))
    ok("L06 o fundo do logo e a copia, com contain", s6[ids[0]]?.background?.path === CAMINHO && s6[ids[0]]?.background?.fit === "contain", JSON.stringify(s6[ids[0]]?.background))

    // L07
    const b7 = await botao()
    ok("L07 botao Logo aceso ('Logo no ar · F6'); icone Fundo aceso", b7?.aceso && b7.titulo === "Logo no ar · F6" && (await dom(`!document.querySelector('[data-camada=fundo]')?.classList.contains("limpo")`)), JSON.stringify(b7))
    const jan7 = await janelasDeSaida(anterior.arquivo)
    ok(
        "L07 a janela do telao desenha o logo",
        ids.every((id) => jan7[id] === true),
        JSON.stringify(jan7)
    )

    // L08: a seta continua de onde parou
    await soltarSelecao()
    await tecla(j, "ArrowRight")
    await esperar(900)
    const s8 = await saidas()
    ok("L08 → poe o slide seguinte (continuou de onde parou) e o logo sai", s8[ids[0]]?.slide?.index === (slideAntes?.index ?? -9) + 1 && ids.every((id) => !ehLogo(s8[id]?.background)), JSON.stringify({ antes: slideAntes?.index, depois: s8[ids[0]]?.slide?.index }))

    // L08b (A12): Biblia no ar + F6 + →: so registra (o F2 de hoje faz o mesmo)
    const temBiblia = await j.ev(`return Object.keys(get(S.scriptures)||{}).length>0`)
    if (temBiblia) {
        await j.ev(`S.outputs.update(a=>{for(const id of ${JSON.stringify(ids)}) a[id].out={...(a[id].out||{}), slide:{id:"temp", tempItems:[{type:"text",lines:[{text:[{value:"Joao 3:16 (t26)"}]}]}]}}; return a}); await esp(300); return 1`)
        await f6()
        await soltarSelecao()
        await tecla(j, "ArrowRight")
        await esperar(900)
        const s8b = await saidas()
        anotar("L08b (A12) Biblia no ar + F6 + →", `depois da seta: slide=${JSON.stringify(s8b[ids[0]]?.slide?.id ?? null)} index=${s8b[ids[0]]?.slide?.index ?? "-"} (a seta nao volta a Biblia; igual ao F2)`)
    } else anotar("L08b (A12)", "perfil sem Biblia: nao registrado")

    // L09: slide com video depois do logo: o video do slide toca na janela do telao. O show e TEMPORARIO (so no showsCache, com o video de
    // teste do perfil dentro do slide) e sai no fim do passo (e no finally)
    const VIDEO = [join(PERFIL, "midia", "v1.mp4"), "C:/prova-perfil/midia/v1.mp4"].find((p) => existsSync(p))
    if (!VIDEO) anotar("L09", "sem o video de teste (midia/v1.mp4 no perfil): nao conferido")
    else {
        showVideoCriado = true
        await j.ev(`S.showsCache.update(s=>{s[${JSON.stringify(SHOW_VIDEO)}]={name:"T26 video",category:null,settings:{activeLayout:"l1",template:null},timestamps:{created:1,modified:1,used:1},meta:{},slides:{s1:{group:"",color:null,settings:{},notes:"",items:[{type:"media",src:${JSON.stringify(barra(VIDEO))},style:"left:0px;top:0px;width:1920px;height:1080px;",muted:true,loop:true}]}},layouts:{l1:{name:"",notes:"",slides:[{id:"s1"}]}},media:{}}; return s}); await esp(500); return 1`)
        const comVideo = { id: SHOW_VIDEO, layout: "l1", index: 0 }
        await porSlide(1)
        await f6()
        await j.ev(`const H=await import(U("components/helpers/output")); H.setOutput("slide", ${JSON.stringify(comVideo)}); await esp(1500); return 1`)
        const s9 = await saidas()
        const tocando = async () => {
            const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((t) => t.type === "page" && t.url.startsWith("http://localhost:3000"))
            for (const t of alvos) {
                const w = await conectar(t.webSocketDebuggerUrl)
                try {
                    const v = await w.avaliar(`if(document.querySelector('[data-regiao="topo"]')) return null; const v=document.querySelector("video"); if(!v) return {sem:true}; const t0=v.currentTime; await new Promise(r=>setTimeout(r,1000)); return {paused:v.paused, anda:v.currentTime>t0}`)
                    if (v) return v
                } finally {
                    w.fechar()
                }
            }
            return null
        }
        const v9 = await tocando()
        ok("L09 slide com video (gesto programatico: setOutput do slide) tira o logo e o video toca", ids.every((id) => !ehLogo(s9[id]?.background)) && v9 && !v9.sem && !v9.paused && v9.anda, JSON.stringify(v9))
        await apagarShowVideo(ids)
        showVideoCriado = false
    }

    // L10: bindings (duas saidas normais; a B e criada no perfil de teste e apagada no fim)
    const A = ids[0]
    visualAtivo = await j.ev(`return get(S.special)?.aliancaVisualAtivo || ""`)
    fotoVisual = await fotografarVisual()
    if (!ids.includes(SAIDA_B)) {
        saidaBCriada = true
        // copia de A (mesmo estilo), numa janela pequena e sem envio externo; a janela nasce de verdade pelo toggleOutputs (como a t10)
        await j.ev(`S.outputs.update(a=>{const c=JSON.parse(JSON.stringify(a[${JSON.stringify(A)}])); delete c.id; return {...a, ${SAIDA_B}:{...c, name:"T26 B", out:{}, enabled:true, active:true, bounds:{x:40,y:40,width:640,height:360}, screen:null, alwaysOnTop:false, ndi:false, blackmagic:false, webrtc:false, rtmp:false}}}); await esp(800)
const O=await import(U("components/helpers/output")); O.toggleOutputs([${JSON.stringify(SAIDA_B)}],{state:true, force:true}); await esp(3500); return 1`)
    }
    await porSlide(1)
    await f6()
    const r10 = await j.ev(`const sl=get(S.outputs)[${JSON.stringify(A)}]; const H=await import(U("components/helpers/output")); const show=get(S.activeShow); const lay=get(S.showsCache)[show.id]?.settings?.activeLayout; H.setOutput("slide",{id:show.id, layout:lay, index:2, bindings:[${JSON.stringify(A)}]}); await esp(600); return 1`)
    const s10 = await saidas()
    ok("L10 slide com bindings:[A]: A sem logo e com o slide; B ainda com o logo", r10 && !ehLogo(s10[A]?.background) && !!s10[A]?.slide && ehLogo(s10[SAIDA_B]?.background), JSON.stringify({ A: [s10[A]?.background?.path, !!s10[A]?.slide], B: s10[SAIDA_B]?.background?.path }))

    // L11: saida sem a camada Fundo (como a do NDI): o logo nao aparece nela
    await j.ev(`const VA=await import(U("utils/aliancaVisualAplicador")); VA.mudarLinha(${JSON.stringify(visualAtivo)}, ${JSON.stringify(SAIDA_B)}, (l)=>{l.aparencia={...(l.aparencia||{}), layers:["slide","overlays"]}}); await esp(800); return 1`)
    await porSlide(1)
    await f6()
    const s11 = await saidas()
    const jan11 = await janelasDeSaida(anterior.arquivo)
    ok("L11 a saida B tem o fundo de logo no estado, mas a janela dela nao desenha (sem camada Fundo); a A desenha", ehLogo(s11[SAIDA_B]?.background) && jan11[SAIDA_B] === false && jan11[A] === true, JSON.stringify(jan11))
    // L11b (revisao I2): A e B sem a camada Fundo -> o F6 avisa e o telao nao muda (a letra fica)
    await j.ev(`const VA=await import(U("utils/aliancaVisualAplicador")); VA.mudarLinha(${JSON.stringify(visualAtivo)}, ${JSON.stringify(A)}, (l)=>{l.aparencia={...(l.aparencia||{}), layers:["slide","overlays"]}}); await esp(800); return 1`)
    await porSlide(1)
    const n11b = await idDoHistorico()
    await f6()
    const s11b = await saidas()
    const h11b = await historicoDepois(n11b)
    ok("L11b nenhuma saida ativa com Fundo: aviso 'camada Fundo' e o slide continua no ar em A e B, sem logo", [A, SAIDA_B].every((id) => !!s11b[id]?.slide && !ehLogo(s11b[id]?.background)) && h11b.some((x) => x.includes("camada Fundo")), JSON.stringify(h11b))
    // devolve: B sai (janela e saida), depois o Visual e os estilos voltam a foto (a Primary volta a ter o Fundo)
    if (saidaBCriada) {
        await apagarSaidaB()
        saidaBCriada = false
    }
    await devolverVisual(fotoVisual)
    fotoVisual = null
    ok("L11c a Primary voltou a mostrar a camada Fundo", await j.ev(`${MODS} const ids=Object.entries(get(S.outputs)).filter(([,o])=>o.enabled&&o.active&&!o.stageOutput).map(([k])=>k); return LL.algumaSaidaMostraFundo(get(S.outputs), get(S.styles), ids)`))

    // L12: voltar o que foi limpo
    await prepararShow()
    await porSlide(1)
    const antes12 = (await saidas())[A]
    await f6()
    await clique(`document.querySelector('[data-acao=telao-menu]')`)
    await esperar(300)
    await clique(`document.querySelector('[data-acao="telao-menu-pop"] [data-item="restaurar"]')`)
    await esperar(800)
    const s12 = (await saidas())[A]
    ok("L12 'Voltar o que foi limpo' traz o slide e o fundo de antes, sem logo", s12?.slide?.index === antes12?.slide?.index && !ehLogo(s12?.background), JSON.stringify({ antes: antes12?.slide?.index, depois: s12?.slide?.index, fundo: s12?.background?.path }))
    anotar("L12 (M-7)", "video de fundo que estava antes do logo pode nao voltar a tocar no 'Voltar' (ja acontece com o Esc); nao reprova")

    // L13: Esc com o logo no ar
    await f6()
    await soltarSelecao()
    const s13a = await saidas()
    const menu13 = await dom(`!!document.querySelector('[data-acao="telao-menu-pop"]')`)
    ok("L13 antes do Esc: o logo esta no ar e o menu da pilula esta fechado", ids.every((id) => ehLogo(s13a[id]?.background)) && !menu13, JSON.stringify({ menu: menu13, fundo: ids.map((id) => s13a[id]?.background?.path) }))
    await tecla(j, "Escape")
    await esperar(800)
    const s13 = await saidas()
    ok(
        "L13 Esc com o logo no ar: preto (sem fundo, sem slide)",
        ids.every((id) => !s13[id]?.background && !s13[id]?.slide),
        JSON.stringify(s13)
    )

    // L14: so retorno. Sem retorno ligado no perfil: um TEMPORARIO, como a t10 (saida stageOutput + layout de palco vazio, sem janela), apagado no fim
    const motivoRet = await j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); return SR.porQueNaoLigarSoRetorno()`)
    if (motivoRet) {
        retornoCriado = true
        await j.ev(`S.outputs.update(a=>({...a, ${JSON.stringify(SAIDA_RET)}:{enabled:true,active:false,name:"Retorno t26",color:"#000",bounds:{x:0,y:0,width:1280,height:720},screen:null,stageOutput:${JSON.stringify(LAYOUT_RET)},out:{}}}))
S.stageShows.update(s=>({...s, ${JSON.stringify(LAYOUT_RET)}:{name:"Retorno t26",disabled:false,settings:{color:"#000"},items:{}}})); await esp(500); return 1`)
    }
    const lig = await j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); return SR.ligarSoRetorno()`)
    if (!lig?.ok) ok("L14 o 'so retorno' liga (com o retorno temporario)", false, lig?.motivo)
    else {
        try {
            await porSlide(1) // com o modo ligado vai ao retorno; o telao fica como estava
            await j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); const H=await import(U("components/helpers/output")); SR.semDesvio(()=>{ const show=get(S.activeShow); const lay=get(S.showsCache)[show.id]?.settings?.activeLayout; H.setOutput("slide",{id:show.id, layout:lay, index:1}) }); await esp(500); return 1`)
            await f6()
            const s14 = await saidas()
            ok(
                "L14 so retorno + F6: o telao fica com o logo e sem slide",
                ids.every((id) => ehLogo(s14[id]?.background) && !s14[id]?.slide),
                JSON.stringify(ids.map((id) => [s14[id]?.background?.path, !!s14[id]?.slide]))
            )
            await soltarSelecao()
            await tecla(j, "ArrowRight")
            await esperar(900)
            const s14b = await saidas()
            ok(
                "L14 → com o modo ligado: o slide vai so ao retorno e o telao continua com o logo",
                ids.every((id) => ehLogo(s14b[id]?.background) && !s14b[id]?.slide),
                JSON.stringify(ids.map((id) => [s14b[id]?.background?.path, !!s14b[id]?.slide]))
            )
        } finally {
            await j.ev(`const SR=await import(U("utils/aliancaSoRetorno")); SR.desligarSoRetorno(); await esp(500); return 1`)
        }
        await soltarSelecao()
        await tecla(j, "ArrowRight")
        await esperar(900)
        const s14c = await saidas()
        ok(
            "L14 modo desligado, →: o slide entra no telao e tira o logo",
            ids.every((id) => !ehLogo(s14c[id]?.background) && !!s14c[id]?.slide),
            JSON.stringify(ids.map((id) => [s14c[id]?.background?.path, !!s14c[id]?.slide]))
        )
    }
    if (retornoCriado) {
        await apagarRetorno()
        retornoCriado = false
    }

    // L15: arquivo sumido e de volta
    await prepararShow()
    await porSlide(1)
    renameSync(COPIA, COPIA + ".sumiu")
    try {
        const antes15 = JSON.stringify(await saidas())
        await f6()
        const av15 = await avisos()
        ok("L15 arquivo sumido: o telao nao muda; aviso midia-offline; X no botao", JSON.stringify(await saidas()) === antes15 && av15.some((a) => a.chave === "midia-offline:" + CAMINHO) && (await botao())?.marca === "problema", JSON.stringify({ av: av15.map((a) => a.chave), b: await botao() }))
    } finally {
        renameSync(COPIA + ".sumiu", COPIA)
    }
    await f6()
    const s15 = await saidas()
    ok("L15 o arquivo voltou: F6 poe o logo e o aviso sai sozinho", ids.every((id) => ehLogo(s15[id]?.background)) && !(await avisos()).some((a) => a.chave === "midia-offline:" + CAMINHO), JSON.stringify((await avisos()).map((a) => a.chave)))

    // L16: fora (ver o cabecalho)
    anotar("L16 disco lento", "coberto em aliancaLogo.test.ts (o canal do Electron e congelado; sem gancho por CDP)")

    // L17: duplo F6 rapido
    await prepararShow()
    await porSlide(1)
    await j.ev(`window.__t26n=0; window.__t26d=S.outputs.subscribe(o=>{const b=o[${JSON.stringify(A)}]?.out?.background; const e=!!b&&b.aliancaLogo===true; if(e&&!window.__t26e) window.__t26n++; window.__t26e=e}); return 1`)
    const h17 = await idDoHistorico()
    await soltarSelecao()
    await tecla(j, "F6")
    await tecla(j, "F6")
    await esperar(2500)
    const n17 = await j.ev(`window.__t26d?.(); return window.__t26n`)
    ok("L17 duplo F6: o logo entra uma vez so, sem aviso 'a tela mudou'", n17 === 1 && !(await historicoDepois(h17)).some((l) => l.includes("a tela mudou")), `entradas=${n17} ${(await historicoDepois(h17)).join(" || ")}`)

    // L18: Editar
    await porSlide(1)
    await j.ev(`MODO("preparar"); await esp(900); return 1`)
    const antes18 = JSON.stringify(await saidas())
    await tecla(j, "F6")
    await esperar(2200)
    ok("L18 em Editar o F6 nao mexe no telao", JSON.stringify(await saidas()) === antes18)
    await j.ev(`MODO("culto"); await esp(900); return 1`)

    // L19: registro torto
    const textoReg = readFileSync(REG, "utf8")
    writeFileSync(REG, "{ isto nao e json")
    try {
        await j.ev(`${MODS} await LG.carregarLogo(true); await esp(500); return 1`)
        const av19 = await avisos()
        const b19 = await botao()
        ok("L19 logo.json torto: aviso vermelho logo-invalido e o botao com o X", av19.some((a) => a.chave === "logo-invalido" && a.nivel === "erro") && b19?.marca === "problema", JSON.stringify({ av: av19.map((a) => a.chave + ":" + a.nivel), b19 }))
        await porSlide(1)
        const antes19 = JSON.stringify(await saidas())
        await f6()
        ok("L19 F6 com o registro torto nao mexe no telao", JSON.stringify(await saidas()) === antes19)
    } finally {
        writeFileSync(REG, textoReg)
        await j.ev(`${MODS} await LG.carregarLogo(true); await esp(500); return 1`)
    }

    // L19b: "Limpar tudo (preto)" no menu da pilula (no lugar do antigo "Limpar tudo" da faixa): limpa o logo e o "Voltar" o traz
    const itemLimpar = `document.querySelector('[data-acao="telao-menu-pop"] [data-item="limpar-tudo"]')`
    const abrirMenu = async () => {
        if (!(await dom(`!!document.querySelector('[data-acao="telao-menu-pop"]')`))) await clique(`document.querySelector('[data-acao="telao-menu"]')`)
        await esperar(300)
    }
    await f6()
    const s19b = await saidas()
    ok("L19b F6 pos o logo no ar", Object.values(s19b).some((o) => ehLogo(o.background)), JSON.stringify(s19b))
    await abrirMenu()
    const it19b = await dom(`(()=>{const b=${itemLimpar}; return b ? {txt:b.innerText, inerte:b.getAttribute("aria-disabled")} : null})()`)
    ok("L19b o menu da pilula tem 'Limpar tudo (preto)', clicavel com o logo no ar", /Limpar tudo \(preto\)/.test(it19b?.txt || "") && it19b?.inerte === "false", JSON.stringify(it19b))
    await clique(itemLimpar)
    await esperar(900)
    const s19c = await saidas()
    ok("L19b o clique deixa o telao limpo (sem fundo, sem slide)", Object.values(s19c).every((o) => !o.background && !o.slide), JSON.stringify(s19c))
    ok("L19b o menu fechou depois do clique", !(await dom(`!!document.querySelector('[data-acao="telao-menu-pop"]')`)))
    await abrirMenu()
    const it19c = await dom(`(()=>{const b=${itemLimpar}; return b ? {txt:b.innerText, inerte:b.getAttribute("aria-disabled")} : null})()`)
    ok("L19b com o telao limpo o item fica inerte: 'o telao ja esta limpo'", it19c?.inerte === "true" && /já está limpo/.test(it19c?.txt || ""), JSON.stringify(it19c))
    await esperar(1300) // carencia de 1 s do "Voltar"
    await clique(`document.querySelector('[data-acao="telao-menu-pop"] [data-item="restaurar"]')`)
    await esperar(900)
    ok("L19b 'Voltar o que foi limpo' traz o logo de volta", Object.values(await saidas()).some((o) => ehLogo(o.background)))
    await abrirMenu()
    await clique(itemLimpar)
    await esperar(900)

    // L20: Tirar (clique real em Configuracoes › Visual)
    await clique(`document.querySelector('[data-acao="telao-menu"]')`)
    await esperar(300)
    await clique(`document.querySelector('[data-acao="telao-menu-pop"] [data-acao="visual-editar"]')`)
    await esperar(1200)
    ok("L20 a faixa 'Logo (F6)' esta no topo do Visual, com o nome da arte", await dom(`/Logo \\(F6\\)/.test(document.querySelector('[data-acao=visual-logo]')?.innerText||"") && !!document.querySelector('[data-acao=visual-logo-nome]')`))
    await clique(`document.querySelector('[data-acao=visual-logo-tirar]')`)
    await esperar(800)
    const reg20 = JSON.parse(readFileSync(REG, "utf8"))
    ok("L20 Tirar: logo.json = {arquivo:null}; estado sem", reg20.arquivo === null && (await estadoLogo()).fase === "sem", JSON.stringify(reg20))
    await clique(`document.querySelector('[data-acao="pagina-fechar"]')`)
    await esperar(900)
    const b20 = await botao()
    // so os avisos DO LOGO (logo-* e o midia-offline da copia); outros avisos do perfil (ex.: tela-visual:...:sumiu) nao contam
    const av20 = (await avisos()).filter((a) => a.chave.startsWith("logo-") || (a.chave.startsWith("midia-offline:") && /[\\/]Logo[\\/]logo-/.test(a.chave)))
    ok("L20 o botao volta a pendente e nenhum aviso do logo fica aceso", b20?.marca === "pendente" && !av20.length, JSON.stringify({ b20, av: av20.map((a) => a.chave) }))

    // fim: rodada limpa (como a t24-limpa)
    const fal = await j.ev(`const F=await import(U("utils/aliancaFalha")); return get(F.falhas)`)
    ok("fim: get(falhas) vazio", !fal.length, JSON.stringify(fal))
} catch (e) {
    console.log("FALHA excecao", e.message)
    falhas.push("excecao")
} finally {
    await j.ev(`S.outLocked.set(false); S.activePopup.set(null); T.trocarTela("show","segmentado"); return 1`).catch(() => {})
    if (overlaysOriginais) await j.ev(`S.overlays.set(${JSON.stringify(overlaysOriginais)}); return 1`).catch(() => {})
    if (saidaBCriada) await apagarSaidaB().catch(() => {})
    if (fotoVisual) await devolverVisual(fotoVisual).catch(() => {})
    if (retornoCriado) await apagarRetorno().catch(() => {})
    if (showVideoCriado) await apagarShowVideo(Object.keys(await j.ev(`return get(S.outputs)`).catch(() => ({})))).catch(() => {})
    await j.ev(`S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); S.outputCache.set(null); return 1`).catch(() => {})
    // o perfil volta como estava: sem Logo/ e sem logo-teste/ (so dentro do perfil de teste: a guarda do inicio ja conferiu)
    rmSync(PASTA_LOGO, { recursive: true, force: true })
    rmSync(TESTE, { recursive: true, force: true })
    await j.ev(`const LG=await import(U("utils/aliancaLogo")); await LG.carregarLogo(true); return 1`).catch(() => {})
}
console.log(anotados.length ? "notas (nao reprovam): " + anotados.join(" | ") : "")
console.log(falhas.length ? "FALHAS: " + falhas.join(" | ") : "tudo verde")
process.exit(falhas.length ? 1 : 0)
