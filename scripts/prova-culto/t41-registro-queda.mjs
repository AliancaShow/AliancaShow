// Leva K (registro de queda, commits fe88294 e ba6c656): prova no app de dev de verdade. Esta fumaca ABRE e FECHA o Electron sozinha
// (nao usa o reiniciar.sh, que fixa a porta 9222) e so mata o processo que ela abriu (o PID que guardou e os filhos com o --user-data-dir dela).
//
//   FS_PERFIL_DIR=C:/prova-perfil-k1 FS_CDP_PORTA=9241 FS_INSPECT_PORTA=9341 node scripts/prova-culto/t41-registro-queda.mjs [pasta-dos-prints]
//
// Pre-requisitos: Vite deste repo em :3000; build/electron compilado (tsc); perfil de prova copiado (nunca Documentos/AliancaShow nem AppData).
// O --user-data-dir e FS_T41_UD (padrao <perfil>/ud-t41; apagado no comeco): o registro de dev fica em <ud>/registro-dev (sessao.json, quedas.log).
// Use uma pasta temporaria FORA do perfil: o restaurar.sh das outras provas mata todo electron com "prova-perfil" na linha de comando.
// O inspector do main (--inspect) faz o X (o evento "close" da janela), a excecao forcada e liga o catchErrors (no dev ele nao liga sozinho).
// Achado de 15/dez (a primeira rodada): "Recarregar a tela" apagava o telao (a tela recarregada refazia a partida). Corrigido com a recarga
// marcada (#alianca-recarga) e a barreira no canal OUTPUT (src/electron/utils/aliancaRecargaTela.ts, src/frontend/utils/aliancaRecargaTela.ts).
//
// Casos:
//   1  fechar normal (X e "Salvar e sair"): sessao.json "fechou", e NENHUM aviso na partida seguinte
//   2  taskkill /F no processo principal: na partida seguinte, quedas.log com "saida-anormal" (com as migalhas) e o aviso laranja
//      "O AliançaShow fechou sozinho ..." com "Abrir registro"
//   3  a tela principal cai (CDP Page.crash): render-process-gone (principal), a caixa "A tela do AliançaShow parou", "Recarregar a tela"
//      traz a tela de volta (telao segue, dados intactos, o X volta a perguntar); e, com a tela caida, o X fecha o app
//   4  a janela de saida cai: sem a caixa da principal
//   5  excecao forcada no main (pelo inspector) com a saida aberta: uma linha so no quedas.log e o app segue
//   6  as migalhas trazem o editor aberto e a lista de janelas/fonte ao vivo
import { spawn, execSync } from "node:child_process"
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { conectar, PORTA } from "./cdp.mjs"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, RAIZ } from "./lib.mjs"
import { ABRE_SHOW, ID_SHOW } from "./roteiro.mjs"

const falhas = []
const provas = {}
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const perfil = perfilDaProva()
if (/[\\/](documents|documentos)[\\/]/i.test(perfil) || /[\\/]appdata[\\/]/i.test(perfil) || /aliancashow$/i.test(perfil)) throw new Error("recusado: FS_PERFIL_DIR parece pasta real: " + perfil)
if (PORTA === "9222") throw new Error("defina FS_CDP_PORTA (a 9222 e a do reiniciar.sh)")
const INSP = process.env.FS_INSPECT_PORTA
if (!INSP) throw new Error("defina FS_INSPECT_PORTA (inspector do processo principal)")
const PRINTS = process.argv[2] || join(perfil, "t41-prints")
mkdirSync(PRINTS, { recursive: true })
// o --user-data-dir fica FORA do perfil (FS_T41_UD, uma pasta temporaria): o restaurar.sh das outras provas mata todo electron cuja linha de
// comando tem "prova-perfil" ou "perfil?ud"
const UD = (process.env.FS_T41_UD || perfil + "/ud-t41").split(String.fromCharCode(92)).join("/")
const REG = UD + "/registro-dev"
const ELECTRON = join(RAIZ, "node_modules/electron/dist/electron.exe")

const sessao = () => (existsSync(REG + "/sessao.json") ? JSON.parse(readFileSync(REG + "/sessao.json", "utf8")) : null)
const quedas = () =>
    existsSync(REG + "/quedas.log")
        ? readFileSync(REG + "/quedas.log", "utf8")
              .split("\n")
              .filter(Boolean)
              .map((l) => JSON.parse(l))
        : []
const esperarAte = async (cond, ms = 8000, passo = 250) => {
    for (let t = 0; t < ms; t += passo) {
        if (await cond()) return true
        await esperar(passo)
    }
    return !!(await cond())
}

function ps(script) {
    const b64 = Buffer.from("$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8\n" + script, "utf16le").toString("base64")
    return execSync(`powershell -NoProfile -NonInteractive -EncodedCommand ${b64}`, { encoding: "utf8" }).trim()
}
const vivo = (pid) => Number(ps(`if (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { 1 } else { 0 }`)) === 1
/** os processos electron deste --user-data-dir (o principal e os filhos): so os nossos */
const nossos = () => ps(`Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'electron.exe' -and $_.CommandLine -and $_.CommandLine.Replace('\\','/').ToLower().Contains('${UD.toLowerCase()}') } | % { $_.ProcessId }`).split(/\s+/).filter(Boolean).map(Number)
function matarSobras() {
    for (const p of nossos())
        try {
            execSync(`taskkill /PID ${p} /F`, { stdio: "ignore" })
        } catch {}
}

// ---------------------------------------------------------------- abrir o app (a fumaca e a dona do processo)
let pid = 0
async function abrirApp() {
    const log = openSync(join(perfil, "electron-t41.log"), "a")
    const env = {
        ...process.env,
        NODE_ENV: "development",
        FS_MOCK_STORE_PATH: perfil + "/store"
    }
    const filho = spawn(ELECTRON, [`--inspect=${INSP}`, ".", `--user-data-dir=${UD}`, `--remote-debugging-port=${PORTA}`, `--remote-allow-origins=http://127.0.0.1:${PORTA}`], {
        cwd: RAIZ,
        env,
        detached: true,
        windowsHide: false,
        stdio: ["ignore", log, log]
    })
    filho.unref()
    pid = filho.pid
    const subiu = await esperarAte(
        async () => {
            try {
                const l = await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()
                return l.some((t) => t.type === "page" && t.url.startsWith("http://localhost:3000"))
            } catch {
                return false
            }
        },
        60000,
        1000
    )
    if (!subiu) throw new Error("o app nao subiu (CDP " + PORTA + ")")
    const j = await abrir("principal")
    await esperarAte(() => j.avaliar("return !!document.querySelector('[data-regiao=avisos]')").catch(() => false), 30000, 500)
    await esperar(2500)
    return j
}
async function esperarFim(ms = 30000) {
    const fim = await esperarAte(() => !vivo(pid), ms, 500)
    await esperar(1500)
    matarSobras()
    return fim
}

// ---------------------------------------------------------------- o inspector do processo principal
async function main(expr) {
    const alvos = await (await fetch(`http://127.0.0.1:${INSP}/json/list`)).json()
    const m = await conectar(alvos[0].webSocketDebuggerUrl)
    try {
        const d = await m.enviar("Runtime.evaluate", {
            expression: `(async () => { const E=require("electron"); const M=require(${JSON.stringify(RAIZ + "/build/electron/index.js")}); ${expr} })()`,
            includeCommandLineAPI: true,
            awaitPromise: true,
            returnByValue: true
        })
        if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text)
        return d.result?.result?.value
    } finally {
        m.fechar()
    }
}
/** o X da janela principal (o evento "close" da BrowserWindow, o mesmo do botao) */
const xDaPrincipal = () => main(`const w=M.mainWindow; if(!w||w.isDestroyed()) return "sem janela"; setTimeout(()=>w.close(),50); return "ok"`)

// ---------------------------------------------------------------- a caixa nativa (UI Automation) e o print dela (PrintWindow)
const UIA = `Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$A=[System.Windows.Automation.AutomationElement]; $T=[System.Windows.Automation.TreeScope]
function Caixas($alvo) {
  $c=New-Object System.Windows.Automation.PropertyCondition($A::ProcessIdProperty, $alvo)
  $r=@(); foreach ($w in $A::RootElement.FindAll($T::Children,$c)) {
    if ($w.Current.ClassName -eq '#32770') { $r+=$w }
    $cc=New-Object System.Windows.Automation.PropertyCondition($A::ClassNameProperty, '#32770')
    foreach ($d in $w.FindAll($T::Descendants,$cc)) { $r+=$d } }
  return $r }`
function caixas() {
    const r = ps(`${UIA}
$o=@(); foreach ($d in (Caixas ${pid})) { $txt=@(); foreach ($e in $d.FindAll($T::Descendants,[System.Windows.Automation.Condition]::TrueCondition)) { if ($e.Current.Name) { $txt+=$e.Current.Name } }
  $o+=[pscustomobject]@{ titulo=$d.Current.Name; hwnd=$d.Current.NativeWindowHandle; textos=$txt } }
ConvertTo-Json -InputObject @($o) -Depth 4 -Compress`)
    return r ? JSON.parse(r) : []
}
/**
 * aperta um botao da caixa nativa: o Button do UI Automation (InvokePattern); se a caixa (TaskDialog) nao expuser o Invoke, o clique do proprio
 * TaskDialog (TDM_CLICK_BUTTON) no id do botao (o Electron numera os botoes a partir de 100, na ordem de `buttons`). Devolve como apertou
 */
function apertar(nome, indice) {
    return ps(`${UIA}
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class T41B { [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l); }
"@
$feito=''
foreach ($d in (Caixas ${pid})) {
  $c=New-Object System.Windows.Automation.AndCondition((New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, '${nome}')),(New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)))
  $b=$d.FindFirst($T::Descendants,$c)
  $p=$null; if ($b) { try { $p=$b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern) } catch { $p=$null } }
  if ($p) { $p.Invoke(); $feito='invoke'; break }
  $h=[IntPtr]$d.Current.NativeWindowHandle; [T41B]::SendMessage($h, 0x466, [IntPtr](100+${indice}), [IntPtr]::Zero) | Out-Null; $feito='tdm-click-button'; break }
$feito`)
}
function printDaJanela(hwnd, arquivo) {
    return ps(`Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class T41 { [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Ri, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f); }
"@
$h=[IntPtr]${hwnd}; $r=New-Object T41+R; [T41]::GetWindowRect($h,[ref]$r) | Out-Null
$bmp=New-Object System.Drawing.Bitmap ($r.Ri-$r.L),($r.B-$r.T); $g=[System.Drawing.Graphics]::FromImage($bmp); $dc=$g.GetHdc()
[T41]::PrintWindow($h,$dc,2) | Out-Null; $g.ReleaseHdc($dc); $bmp.Save('${arquivo.split("\\").join("/")}'); 'ok'`)
}

// ---------------------------------------------------------------- telas
async function alvoSaida() {
    const alvos = (await (await fetch(`http://127.0.0.1:${PORTA}/json/list`)).json()).filter((a) => a.type === "page" && a.url.startsWith("http://localhost:3000"))
    for (const a of alvos) {
        const j = await conectar(a.webSocketDebuggerUrl)
        const ehSaida = await Promise.race([j.avaliar("return !document.querySelector('[data-regiao=\"topo\"]')"), esperar(3000).then(() => null)]).catch(() => null)
        if (ehSaida === true) return j
        j.fechar()
    }
    return null
}
/** o telao: as janelas que nao sao a principal (visivel? caida?) e o texto da janela de saida (um alvo novo a cada leitura, sem pendurar) */
async function telao() {
    const janelas = await main(`const p=M.mainWindow; return E.BrowserWindow.getAllWindows().filter(w=>w!==p && !w.isDestroyed() && w.webContents.getURL().startsWith("http://localhost:3000")).map(w=>({titulo:w.getTitle(), visivel:w.isVisible(), caida:w.webContents.isCrashed()}))`)
    const s = await alvoSaida()
    let texto = ""
    if (s) {
        texto = String((await Promise.race([s.avaliar("return document.body.innerText.trim().slice(0,80)"), esperar(4000).then(() => "(sem resposta)")]).catch(() => "(erro)")) || "")
        s.fechar()
    }
    return {
        visivel: janelas.some((w) => w.visivel && !w.caida),
        janelas,
        texto
    }
}
/** o amostrador DENTRO da janela de saida (a saida nao recarrega): a cada 50 ms, o texto e a opacidade efetiva da primeira folha com texto */
async function ligarAmostrador() {
    const s = await alvoSaida()
    if (!s) return false
    await s.avaliar(`window.__t41=[]; clearInterval(window.__t41i); window.__t41i=setInterval(()=>{ const txt=document.body.innerText.trim().slice(0,40); let op=1; const e=[...document.querySelectorAll("body *")].find(x=>x.children.length===0 && (x.textContent||"").trim().length>3); for(let x=e; x; x=x.parentElement){ const o=parseFloat(getComputedStyle(x).opacity); if(!isNaN(o)) op*=o } window.__t41.push([Date.now(), txt, Math.round(op*100)/100]) }, 50); return 1`)
    s.fechar()
    return true
}
async function lerAmostrador() {
    const s = await alvoSaida()
    if (!s) return []
    const r = await s.avaliar(`clearInterval(window.__t41i); return window.__t41||[]`).catch(() => [])
    s.fechar()
    return r
}
/** amostras [t, texto, opacidade] -> {porSegundo, falhas: as que fugiram do texto esperado ou da opacidade 1} */
function analisarAmostras(am, esperado) {
    const dur = am.length > 1 ? (am.at(-1)[0] - am[0][0]) / 1000 : 0
    const falhas = am.filter((a) => a[1] !== esperado || a[2] < 0.99)
    return { n: am.length, segundos: Math.round(dur * 10) / 10, porSegundo: dur ? Math.round((am.length / dur) * 10) / 10 : 0, falhas: falhas.length, exemplos: falhas.slice(0, 5) }
}
/** a miniatura do SEGUNDO slide (as .slide se aninham: a [1] e um filho da primeira; pega a primeira que esta em outro lugar da grade) */
const SEGUNDO_SLIDE = `[...document.querySelectorAll("#showArea .slide")].find((e,i,a)=>{const r=e.getBoundingClientRect(), r0=a[0].getBoundingClientRect(); return Math.abs(r.top-r0.top)+Math.abs(r.left-r0.left)>20})`
/** todos os avisos da tela (os da linha e o historico) */
const todosOsAvisos = (j) => j.ev(`const A=await import(U("utils/aliancaAvisos")); return [...get(A.avisos), ...get(A.historicoDeAvisos)].map(a=>({texto:a.texto, nivel:a.nivel, chave:a.chave}))`).catch(() => [])
/** espera a barreira cair (ou a tela dizer que nao reconectou) no quedas.log, a partir da linha n */
const esperarFimDaRecarga = (n, ms = 40000) =>
    esperarAte(
        () =>
            quedas()
                .slice(n)
                .some((l) => l.evento === "recarga-barreira-solta" || l.evento === "recarga-sem-reconectar"),
        ms,
        500
    )
/** recarrega a tela pela caixa nativa "A tela do AliançaShow parou" e reconecta o CDP */
async function cairERecarregar(rotulo) {
    j.enviar("Page.crash").catch(() => {})
    j.fechar()
    const cx = await esperarAte(() => caixas().length > 0, 8000, 500)
    ok(rotulo + " a caixa da tela parada apareceu", cx)
    ok(rotulo + " Recarregar a tela", apertar("Recarregar a tela", 0) !== "")
    await esperarAte(() => caixas().length === 0, 5000, 500)
    await esperar(2500)
    j = await abrir("principal")
}
const textoDoAviso = (j) => j.ev(`const t=document.querySelector('[data-acao=aviso-texto]'); const l=document.querySelector('[data-acao=aviso-linha]'); const b=document.querySelector('[data-acao=aviso-acao]'); return {texto:t?t.textContent:"", nivel:l?.dataset.nivel||"", acao:b?b.textContent:"", cor:t?getComputedStyle(l.querySelector('.ponto')||l).backgroundColor:""}`)

/** o X pergunta (Configuracoes: "perguntar ao fechar"): o caminho "X, depois Salvar e sair" do operador. Sem isso o X salva e fecha direto */
const perguntarAoFechar = (j) => j.ev(`S.special.update(a=>({...a, showClosePopup:true})); return 1`)
const temJanelaSair = (j) => esperarAte(() => j.ev(`return !!document.querySelector('[data-janela=sair]')`).catch(() => false), 5000)

/** migalhas de uso: o editor aberto, a lista de janelas (fonte de janela) e uma fonte NDI assinada e solta */
async function deixarMigalhas(j) {
    await j.ev(`${ABRE_SHOW}; return 1`)
    await j.ev(`MODO("preparar"); await esp(1500); MODO("culto"); await esp(600); return 1`)
    const lista = await j.ev(`return await new Promise((res)=>{ const api=window.api; const t=setTimeout(()=>res(null),15000)
        api.receive("NDI",(m)=>{ if(m?.channel!=="ALIANCA_FONTES_LISTA") return; clearTimeout(t); res(m.data) },"t41-lista")
        api.send("NDI",{channel:"ALIANCA_FONTES_LISTA",data:null}) })`)
    const l = typeof lista === "string" ? JSON.parse(lista) : lista
    const janelas = l?.janelas || []
    const ndi = l?.ndi || []
    // a fonte de JANELA (local) primeiro; NDI da rede so se nao houver janela
    const fonte = janelas.length ? { tipo: "janela", janela: janelas[0].fonteId } : ndi.length ? { nome: ndi[0].name } : { nome: "T41 fonte de prova" }
    await j.ev(`window.api.send("NDI",{channel:"ALIANCA_FONTE_ASSINAR",data:{pagina:"t41",token:"t41",fonte:${JSON.stringify(fonte)},teto:2}}); await esp(1500); window.api.send("NDI",{channel:"ALIANCA_FONTE_SOLTAR",data:{pagina:"t41",token:"t41"}}); await esp(500); return 1`)
    return { janelas: janelas.length, ndi: ndi.length, fonte }
}
const tipos = (ms) => (ms || []).map((m) => m.t + (m.d ? " " + m.d : ""))

// ================================================================= comeco
if (nossos().length) throw new Error("ja ha um Electron neste --user-data-dir: feche-o antes (" + UD + ")")
rmSync(UD, { recursive: true, force: true })

// ---- 1: partida limpa, migalhas, fechar normal
let j = await abrirApp()
const dataPath = String(await j.ev(`return get(S.dataPath) || ""`))
ok("0 o app usa a pasta do perfil de prova", dataPath.split("\\").join("/").toLowerCase().includes(perfil.toLowerCase()), dataPath)
ok("0 o registro de dev nasce em <ud>/registro-dev", existsSync(REG + "/sessao.json"), REG)
ok("0 sessao.json rodando", sessao()?.estado === "rodando" && sessao()?.pid === pid, JSON.stringify({ estado: sessao()?.estado, pid: sessao()?.pid, nosso: pid }))
await perguntarAoFechar(j)
const fontes1 = await deixarMigalhas(j)
console.log("     fontes:", JSON.stringify(fontes1))
ok("1 o X pergunta (janela Sair)", (await xDaPrincipal()) === "ok" && (await temJanelaSair(j)))
await j.foto(join(PRINTS, "1-janela-sair.png"))
const sair = await localizar(j, `document.querySelector('[data-janela=sair] .jb.principal')`)
ok("1 o botao Salvar e sair/Sair esta a vista", sair.ok, sair.motivo)
await clicarEm(j, sair.x, sair.y)
j.fechar()
ok("1 o app fechou", await esperarFim(30000))
const s1 = sessao()
provas.sessaoFechou = {
    estado: s1?.estado,
    origem: s1?.origem,
    caminho: s1?.caminho,
    codigo: s1?.codigo
}
ok("1 sessao.json fechou (origem x)", s1?.estado === "fechou" && s1?.origem === "x", JSON.stringify(provas.sessaoFechou))
ok(
    "6 migalhas do fechar normal: editor e captura de janelas e fonte",
    ["editor", "captura-janelas", "fonte-on"].every((t) => s1.migalhas.some((m) => m.t === t)),
    tipos(s1.migalhas).join(" | ")
)

// ---- 1b: a partida seguinte nao avisa
const n1 = quedas().length
j = await abrirApp()
await esperar(4000)
const av1 = await textoDoAviso(j)
ok("1 sem aviso na partida seguinte", !/fechou sozinho|não fechou direito|não terminou|fechou com erro/.test(av1.texto), JSON.stringify(av1))
ok(
    "1 sem saida-anormal no quedas.log",
    !quedas()
        .slice(n1)
        .some((l) => l.evento === "saida-anormal"),
    quedas()
        .slice(n1)
        .map((l) => l.evento)
        .join(",")
)
await j.foto(join(PRINTS, "1-partida-sem-aviso.png"))

// ---- 2: taskkill /F
const fontes2 = await deixarMigalhas(j)
await esperar(16500) // a batida grava as migalhas a cada 15 s
const pidMorto = pid
j.fechar()
execSync(`taskkill /PID ${pidMorto} /F`, { stdio: "ignore" })
ok("2 taskkill /F derrubou o principal", await esperarFim(15000))
ok("2 sessao.json ficou rodando", sessao()?.estado === "rodando", sessao()?.estado)
const n2 = quedas().length
j = await abrirApp()
const temAviso = await esperarAte(async () => /fechou sozinho/.test((await textoDoAviso(j)).texto), 10000)
const av2 = await textoDoAviso(j)
provas.aviso2 = av2
ok("2 aviso laranja 'fechou sozinho' com Abrir registro", temAviso && av2.nivel === "aviso" && av2.acao === "Abrir registro", JSON.stringify(av2))
ok("2 o texto traz a hora", /O AliançaShow fechou sozinho (às|por volta de) \d\d:\d\d/.test(av2.texto), av2.texto)
await j.foto(join(PRINTS, "2-aviso-fechou-sozinho.png"))
const anormal = quedas()
    .slice(n2)
    .find((l) => l.evento === "saida-anormal")
provas.saidaAnormal = anormal
ok(
    "2 quedas.log: saida-anormal do PID morto",
    anormal?.tipo === "rodando" && anormal?.pid === pidMorto,
    JSON.stringify({
        tipo: anormal?.tipo,
        pid: anormal?.pid,
        pidAnteriorAindaExiste: anormal?.pidAnteriorAindaExiste
    })
)
ok(
    "2/6 as migalhas vieram no registro (editor, captura-janelas, fonte-on)",
    ["editor", "captura-janelas", "fonte-on"].every((t) => (anormal?.migalhas || []).some((m) => m.t === t)),
    tipos(anormal?.migalhas).join(" | ")
)

// ---- 5 e 4: a saida aberta, excecao no main, queda da saida
await j.ev(`${ABRE_SHOW}; S.outputs.update(a=>{const d=a.default; d.boundsLocked=true; d.screen=null; d.bounds={x:40,y:40,width:480,height:270}; return a}); await esp(400); const O=await import(U("components/helpers/output")); O.toggleOutputs(null,{state:true}); await esp(3500); return 1`)
const s0 = await localizar(j, `document.querySelectorAll("#showArea .slide")[0]`)
if (s0.ok) await clicarEm(j, s0.x, s0.y)
await esperar(1500)
let saida = await alvoSaida()
const telao0 = await telao()
provas.telao0 = telao0
ok("5 o telao ligou com a letra", !!saida && telao0.visivel && telao0.texto.length > 0, JSON.stringify(telao0))
const n5 = quedas().length
// o handler do main (catchErrors) so liga no app EMPACOTADO (init.ts: `if (!isProd) return`); no dev a excecao solta abre a caixa nativa do
// Electron ("A JavaScript error occurred in the main process") e trava o processo principal. Liga aqui o mesmo handler do instalado
const ligou = await main(`const R=require(${JSON.stringify(RAIZ + "/build/electron/IPC/responsesMain.js")}); R.catchErrors(); return process.listenerCount("uncaughtException")`)
// o proprio Electron tem um ouvinte (a caixa) que so age quando e o UNICO: com o catchErrors sao 2
ok("5 o handler do instalado (catchErrors) ligado no dev", ligou >= 2, String(ligou))
await main(`setTimeout(()=>{throw new Error("T41 excecao forcada no main")},0); setTimeout(()=>{throw new Error("T41 excecao forcada no main")},50); return 1`)
await esperar(4000)
const exc = quedas()
    .slice(n5)
    .filter((l) => l.evento === "excecao" && /T41 excecao forcada/.test(l.mensagem || ""))
provas.excecao = exc
ok("5 a excecao foi ao quedas.log uma vez so", exc.length === 1, JSON.stringify(exc.map((l) => ({ em: l.em, origem: l.origem, mensagem: l.mensagem }))))
ok("5 o app segue de pe (principal e saida respondem, sem caixa de erro)", vivo(pid) && caixas().length === 0 && (await main("return 1")) === 1 && (await j.ev("return 1")) === 1 && (await telao()).visivel)
await esperar(16500)
ok("5 a sessao conta a repeticao", JSON.stringify(sessao()?.contadores || {}).includes("T41") || (sessao()?.migalhas || []).some((m) => m.t === "excecao"), JSON.stringify(sessao()?.contadores))

const n4 = quedas().length
saida.enviar("Page.crash").catch(() => {})
saida.fechar()
await esperar(4000)
const rpg4 = quedas()
    .slice(n4)
    .filter((l) => l.evento === "render-process-gone")
provas.quedaSaida = rpg4
ok(
    "4 render-process-gone da saida",
    rpg4.some((l) => String(l.janela).startsWith("saida")),
    JSON.stringify(rpg4)
)
ok("4 a caixa da principal NAO apareceu", caixas().length === 0, JSON.stringify(caixas()))
ok("4 a principal segue respondendo", (await j.ev("return 1")) === 1)
await esperar(6000) // o vigia da saida recria a janela
const telao4 = await telao()
ok("4 a saida voltou (vigia) e esta visivel", telao4.visivel, JSON.stringify(telao4))
if (s0.ok) {
    const s0b = await localizar(j, `document.querySelectorAll("#showArea .slide")[0]`)
    if (s0b.ok) await clicarEm(j, s0b.x, s0b.y)
    await esperar(1500)
}

// ---- 3: a tela principal cai
const dados0 = await j.ev(`const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([${JSON.stringify(ID_SHOW)}]); return JSON.stringify({shows:Object.keys(get(S.shows)).length, slides:Object.keys(get(S.showsCache)[${JSON.stringify(ID_SHOW)}]?.slides||{}).length, projetos:Object.keys(get(S.projects)).length})`)
const telao1 = (await telao()).texto
provas.telaoAntesDaQueda = telao1
ok("3 antes da queda o telao tem a letra (senao o resto do caso nao prova nada)", telao1.length > 0, telao1)
const n3 = quedas().length
ok("3 amostrador de quadros ligado na janela de saida", await ligarAmostrador())
j.enviar("Page.crash").catch(() => {})
j.fechar()
const temCaixa = await esperarAte(() => caixas().length > 0, 8000, 500)
const cx = caixas()
provas.caixa = cx
ok(
    "3 render-process-gone (principal)",
    quedas()
        .slice(n3)
        .some((l) => l.evento === "render-process-gone" && l.janela === "principal"),
    JSON.stringify(quedas().slice(n3))
)
ok("3 a caixa 'A tela do AliançaShow parou' apareceu", temCaixa && cx.some((c) => c.textos.join(" ").includes("A tela do AliançaShow parou")), JSON.stringify(cx))
if (cx[0]) printDaJanela(cx[0].hwnd, join(PRINTS, "3-caixa-tela-parou.png"))
const telaoCaida = await telao()
provas.telaoComPrincipalCaida = telaoCaida
ok("3 o telao segue no ar com a principal caida", telaoCaida.visivel && telaoCaida.texto === telao1, JSON.stringify(telaoCaida))
ok("3 Recarregar a tela", (provas.apertou = apertar("Recarregar a tela", 0)) !== "", provas.apertou)
ok("3 a caixa fechou", await esperarAte(() => caixas().length === 0, 5000, 500))
const t3 = Date.now()
await esperar(3000)
j = await abrir("principal")
await esperarAte(() => j.avaliar("return !!document.querySelector('[data-regiao=avisos]')").catch(() => false), 30000, 500)
ok(
    "3 a reconexao terminou (barreira solta) no quedas.log",
    await esperarFimDaRecarga(n3),
    JSON.stringify(
        quedas()
            .slice(n3)
            .map((l) => l.evento)
    )
)
const av3 = (await todosOsAvisos(j)).map((a) => a.texto)
provas.avisos3 = av3
ok(
    "3 a tela voltou com o aviso da recarga",
    av3.some((t) => /parou às \d\d:\d\d .* foi recarregada/.test(t)),
    JSON.stringify(av3)
)
ok("3 sem aviso de falha, de show sem carregar nem de acao perdida", !av3.some((t) => /não se reconectou|não carreguei|não foi enviada/.test(t)), JSON.stringify(av3))
await j.foto(join(PRINTS, "3-depois-de-recarregar.png"))
const dados1 = await j.ev(`const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([${JSON.stringify(ID_SHOW)}]); return JSON.stringify({shows:Object.keys(get(S.shows)).length, slides:Object.keys(get(S.showsCache)[${JSON.stringify(ID_SHOW)}]?.slides||{}).length, projetos:Object.keys(get(S.projects)).length})`)
ok("3 dados intactos depois de recarregar", dados0 === dados1, dados0 + " -> " + dados1)
// a tela recarregada NAO refaz a partida das saidas (#alianca-recarga): o telao segue no ar com a mesma letra, e o "no ar" da tela bate com ele
const noArDaTela = () => j.ev(`const r=document.querySelector('[data-regiao=no-ar]'); return r ? r.innerText.replace(/\\s+/g," ").trim() : ""`).catch(() => "")
const primeiraLinha = telao1.split("\n")[0].trim()
const amostras = []
for (let t = 0; t < 15; t++) {
    const tl = await telao()
    amostras.push({ s: t, visivel: tl.visivel, igual: tl.texto === telao1, noAr: (await noArDaTela()).includes(primeiraLinha) })
    await esperar(1000)
}
const quadros3 = analisarAmostras(await lerAmostrador(), telao1.slice(0, 40))
provas.quadros3 = { ...quadros3, desdeORecarregarS: Math.round((Date.now() - t3) / 1000) }
ok("3 quadros do telao (>= 10/s, da queda a 15 s depois da reconexao): sempre a mesma letra, opacidade 1 (sem piscar nem transicao repetida)", quadros3.porSegundo >= 10 && quadros3.falhas === 0 && quadros3.segundos >= 20, JSON.stringify(provas.quadros3))
const telaoDepois = await telao()
const estadoTela = await j.ev(`return {outputDisplay:get(S.outputDisplay), out:Object.keys(get(S.outputs).default?.out||{}), slide:get(S.outputs).default?.out?.slide?.id||null}`)
provas.telaoDepoisDeRecarregar = { ...telaoDepois, estadoTela, amostras, noAr: await noArDaTela() }
ok("3 o telao seguiu no ar depois de recarregar", telaoDepois.visivel && telaoDepois.texto === telao1, JSON.stringify({ ...telaoDepois, estadoTela }))
ok("3 15 s depois de recarregar: telao visivel com a mesma letra a cada segundo", amostras.length === 15 && amostras.every((a) => a.visivel && a.igual), JSON.stringify(amostras.filter((a) => !a.visivel || !a.igual)))
ok("3 o 'no ar' da tela bate com o telao (telao ligado na tela, mesmo slide, a letra no painel No ar)", estadoTela.outputDisplay === true && estadoTela.slide === ID_SHOW && amostras.every((a) => a.noAr), JSON.stringify({ estadoTela, noAr: provas.telaoDepoisDeRecarregar.noAr.slice(0, 160) }))
provas.recarga = quedas()
    .slice(n3)
    .filter((l) => String(l.evento).startsWith("recarga"))
ok("3 quedas.log: recarga-pedido ok e barreira solta (sem detalhe de acao perdida)", provas.recarga.some((l) => l.evento === "recarga-pedido" && l.ok === true) && provas.recarga.some((l) => l.evento === "recarga-barreira-solta") && !provas.recarga.some((l) => l.evento === "recarga-detalhe"), JSON.stringify(provas.recarga))
await j.foto(join(PRINTS, "3-telao-e-no-ar-15s-depois.png"))
ok(
    "3 quedas.log: principal-recarregar",
    quedas()
        .slice(n3)
        .some((l) => l.evento === "principal-recarregar")
)
// o operador avanca: o proximo slide (clique real) chega ao telao = a barreira abriu de verdade
await j.ev(`S.activeShow.set({id:${JSON.stringify(ID_SHOW)},type:"show"}); T.trocarTela("show","segmentado"); await esp(1200); return 1`)
const sProx = await localizar(j, SEGUNDO_SLIDE)
const antesDoClique = await j.ev(`return get(S.outputs).default?.out?.slide?.index ?? null`)
const noPonto = sProx.ok ? await j.ev(`const e=document.elementFromPoint(${sProx.x},${sProx.y}); return e ? (e.closest(".slide") ? "slide" : e.tagName+"."+String(e.className).slice(0,60)) : null`) : null
if (sProx.ok) await clicarEm(j, sProx.x, sProx.y)
const mudou = await esperarAte(
    async () => {
        const t = (await telao()).texto
        return t.length > 0 && t !== telao1
    },
    5000,
    300
)
const depoisDoClique = await j.ev(`return get(S.outputs).default?.out?.slide?.index ?? null`)
const telaoProximo = await telao()
provas.proximoSlide = { clique: sProx, noPonto, antesDoClique, depoisDoClique, telao: telaoProximo.texto }
ok("3 depois da recarga o proximo slide (clique real) chega ao telao", sProx.ok && mudou, JSON.stringify(provas.proximoSlide))
await perguntarAoFechar(j) // o "perguntar ao fechar" vive so na memoria (nao vai ao disco): a tela recarregada nasce sem ele
ok("3 o X volta a perguntar (janela Sair)", (await xDaPrincipal()) === "ok" && (await temJanelaSair(j)))
await j.foto(join(PRINTS, "3-x-pergunta-de-novo.png"))
const canc = await localizar(j, `[...document.querySelectorAll('[data-janela=sair] button')].find(b=>b.textContent.trim()==="Cancelar")`)
if (canc.ok) await clicarEm(j, canc.x, canc.y)
await esperar(1000)
ok("3 Cancelar deixa o app aberto", vivo(pid) && (await j.ev(`return !document.querySelector('[data-janela=sair]')`)))

// ---- 3d: a Biblia no ar (slide "temp" com o texto dentro) tambem reconecta
await j.ev(`const {setOutput}=await import(U("components/helpers/output")); setOutput("slide",{id:"temp", tempItems:[{type:"text", style:"top:120px;left:60px;width:1800px;height:840px;", lines:[{align:"", text:[{value:"T41 Bíblia João 3:16 Porque Deus amou o mundo", style:"font-size:90px;"}]}]}], settings:{}, translations:1}); await esp(2000); return 1`)
const telaoB = (await telao()).texto
ok("3d a Biblia esta no ar", /T41 Bíblia/.test(telaoB), telaoB)
const n3d = quedas().length
await ligarAmostrador()
await cairERecarregar("3d")
ok("3d a reconexao terminou", await esperarFimDaRecarga(n3d))
await esperar(8000)
const quadrosB = analisarAmostras(await lerAmostrador(), telaoB.slice(0, 40))
const rec3d = quedas()
    .slice(n3d)
    .filter((l) => String(l.evento).startsWith("recarga"))
provas.biblia = { telaoB, quadros: quadrosB, recarga: rec3d, avisos: (await todosOsAvisos(j)).map((a) => a.texto).filter((t) => /telão|recarregada/.test(t)) }
ok("3d Biblia: barreira solta pela tela reconectada (nao 'sem reconectar')", rec3d.some((l) => l.evento === "recarga-barreira-solta" && /reconectada/.test(l.motivo)) && !rec3d.some((l) => l.evento === "recarga-sem-reconectar"), JSON.stringify(rec3d))
ok("3d Biblia: o versiculo ficou no telao em todos os quadros (>= 10/s)", quadrosB.porSegundo >= 10 && quadrosB.falhas === 0, JSON.stringify(quadrosB))
ok("3d Biblia: a tela sabe que a Biblia esta no ar (out.slide temp)", (await j.ev(`return get(S.outputs).default?.out?.slide?.id||null`)) === "temp")
await j.foto(join(PRINTS, "3d-biblia-depois-de-recarregar.png"))

// ---- 3c: a reconexao falha (sabotagem de prova: o principal deixa de responder o pedido do retrato): aviso fixo, barreira presa, Retomar
await main(`E.ipcMain.removeAllListeners("ALIANCA_RECARGA_PEDIR"); return 1`)
const telaoC = (await telao()).texto
const n3c = quedas().length
await cairERecarregar("3c")
const falhou = await esperarAte(async () => (await todosOsAvisos(j)).some((a) => a.nivel === "erro" && /não se reconectou ao telão/.test(a.texto)), 30000, 500)
const avisosC = await todosOsAvisos(j)
provas.falha = {
    avisos: avisosC.filter((a) => /telão/.test(a.texto)),
    quedas: quedas()
        .slice(n3c)
        .filter((l) => String(l.evento).startsWith("recarga"))
}
ok("3c a falha aparece como aviso de erro fixo com 'Retomar o telão'", falhou && (await j.ev(`return [...document.querySelectorAll('[data-acao=aviso-acao]')].some(b=>b.textContent.trim()==="Retomar o telão")`)), JSON.stringify(provas.falha.avisos))
ok(
    "3c quedas.log: recarga-sem-reconectar",
    provas.falha.quedas.some((l) => l.evento === "recarga-sem-reconectar"),
    JSON.stringify(provas.falha.quedas)
)
await j.foto(join(PRINTS, "3c-falha-aviso-retomar.png"))
// com a barreira presa, um clique no slide NAO chega ao telao (o telao fica como estava)
await j.ev(`S.activeShow.set({id:${JSON.stringify(ID_SHOW)},type:"show"}); T.trocarTela("show","segmentado"); await esp(1200); return 1`)
const sc = await localizar(j, SEGUNDO_SLIDE)
if (sc.ok) await clicarEm(j, sc.x, sc.y)
await esperar(2500)
ok("3c com a barreira presa o telao nao muda (versiculo)", (await telao()).texto === telaoC, (await telao()).texto)
const ret = await localizar(j, `[...document.querySelectorAll('[data-acao=aviso-acao]')].find(b=>b.textContent.trim()==="Retomar o telão")`)
if (ret.ok) await clicarEm(j, ret.x, ret.y)
const retomou = await esperarAte(
    () =>
        quedas()
            .slice(n3c)
            .some((l) => l.evento === "recarga-barreira-solta" && /Retomar/.test(l.motivo)),
    5000,
    300
)
await esperar(2500)
const telaoRetomado = (await telao()).texto
provas.retomar = { clique: ret, telao: telaoRetomado }
ok("3c 'Retomar o telão' solta a barreira e o telao passa a mostrar o que a tela tem (o segundo slide, clicado com a barreira presa)", ret.ok && retomou && telaoRetomado === telaoProximo.texto, JSON.stringify(provas.retomar))

// ---- 3e: a tela recarregada nunca monta o gancho (recarga sem a marca com a barreira fechada): aos 30 s o principal abre a caixa nativa
const telaoE = (await telao()).texto
const n3e = quedas().length
j.fechar()
await main(`const R=require(${JSON.stringify(RAIZ + "/build/electron/utils/aliancaRecargaTela.js")}); const w=M.mainWindow; R.recarregarSemApagarOTelao(w); setTimeout(()=>w.webContents.loadURL("http://localhost:3000/").catch(()=>{}),300); return 1`)
const caixaE = await esperarAte(() => caixas().some((c) => c.textos.join(" ").includes("O telão não está recebendo desta tela")), 45000, 1000)
const cxE = caixas()
provas.caixaBarreira = cxE
ok("3e aos 30 s sem resposta da tela: caixa nativa 'O telão não está recebendo desta tela' com Retomar/Deixar", caixaE && cxE.some((c) => c.textos.includes("Retomar o telão") && c.textos.includes("Deixar como está")), JSON.stringify(cxE))
if (cxE[0]) printDaJanela(cxE[0].hwnd, join(PRINTS, "3e-caixa-barreira.png"))
ok("3e ate a caixa o telao nao mudou", (await telao()).texto === telaoE)
apertar("Retomar o telão", 0)
const retomouE = await esperarAte(
    () =>
        quedas()
            .slice(n3e)
            .some((l) => l.evento === "recarga-barreira-solta" && /caixa/.test(l.motivo)),
    5000,
    300
)
provas.caixaBarreiraQuedas = quedas()
    .slice(n3e)
    .filter((l) => String(l.evento).startsWith("recarga"))
ok("3e 'Retomar o telão' na caixa solta a barreira", retomouE, JSON.stringify(provas.caixaBarreiraQuedas))
j = await abrir("principal")
await esperar(2000)

// ---- 3b: o X com a tela caida fecha o app
j.enviar("Page.crash").catch(() => {})
j.fechar()
ok("3b a caixa voltou na segunda queda", await esperarAte(() => caixas().length > 0, 8000, 500))
await xDaPrincipal().catch(() => "")
const fechou3 = await esperarFim(25000)
const s3 = sessao()
provas.sessaoSemTela = {
    estado: s3?.estado,
    origem: s3?.origem,
    caminho: s3?.caminho,
    codigo: s3?.codigo
}
ok("3b o X com a tela caida fecha o app", fechou3, JSON.stringify(provas.sessaoSemTela))
ok("3b sessao.json fechou com origem x-sem-tela", s3?.estado === "fechou" && s3?.origem === "x-sem-tela", JSON.stringify(provas.sessaoSemTela))

// ---- fim: partida limpa depois do x-sem-tela (sem aviso de queda) e fechar normal
const nf = quedas().length
j = await abrirApp()
await esperar(4000)
const avf = await textoDoAviso(j)
ok(
    "3b a partida seguinte nao avisa queda",
    !/fechou sozinho|não fechou direito|não terminou|fechou com erro/.test(avf.texto) &&
        !quedas()
            .slice(nf)
            .some((l) => l.evento === "saida-anormal"),
    JSON.stringify(avf)
)
await xDaPrincipal()
await temJanelaSair(j)
const sairF = await localizar(j, `document.querySelector('[data-janela=sair] .jb.principal')`)
if (sairF.ok) await clicarEm(j, sairF.x, sairF.y)
j.fechar()
ok("fim o app fechou", await esperarFim(30000))
if (nossos().length) matarSobras()

writeFileSync(join(PRINTS, "t41-provas.json"), JSON.stringify({ provas, quedas: quedas(), sessao: sessao() }, null, 1))
console.log("\nregistro:", REG, "\nprints:", PRINTS)
console.log(falhas.length ? `\n${falhas.length} FALHA(S): ${falhas.join("; ")}` : "\ntudo ok")
process.exit(falhas.length ? 1 : 0)
