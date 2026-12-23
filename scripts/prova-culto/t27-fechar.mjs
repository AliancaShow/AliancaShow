// Leva 32 (riscos do fechar, A2): o Windows desligando/reiniciando/saindo, ou o Restart Manager (close-app), com o app aberto.
// O main bloqueia o encerramento, pede o fechar do sistema (Main.CLOSE com true): o front grava tudo, sem nuvem, e FECHA SEMPRE (mesmo com
// falha de gravacao). Teto no main: 25 s. Esta fumaca manda WM_QUERYENDSESSION de verdade (SendMessageTimeout) para TODAS as janelas de topo
// do processo principal do Electron do perfil, como o Windows faz. (O desenho chamava de t26-fechar; t26 ja e o t26-logo.)
// Contra o Show de dev (CDP), SEMPRE no perfil de teste (reiniciar.sh com FS_PERFIL_DIR):
//   FS_PERFIL_DIR=C:/perfil-teste-igreja node scripts/prova-culto/t27-fechar.mjs
// Cada caso fecha o app; a fumaca reabre com o reiniciar.sh. No fim devolve a letra, a midia e o eqPreset originais.
import { execSync } from "node:child_process"
import { chmodSync, existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, perfilDaProva, RAIZ } from "./lib.mjs"
import { ID_SHOW } from "./roteiro.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const perfil = perfilDaProva()
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(perfil) || /[\\/]appdata[\\/]/i.test(perfil)) throw new Error("recusado: FS_PERFIL_DIR aponta para dados reais: " + perfil)
const pastaLojas = join(perfil, "store")
const arq = (nome) => join(pastaLojas, nome + ".json")
const ler = (nome) => (existsSync(arq(nome)) ? JSON.parse(readFileSync(arq(nome), "utf8")) : null)
const logDoApp = () => (existsSync(join(perfil, "electron.log")) ? readFileSync(join(perfil, "electron.log"), "utf8") : "")
const esperarAte = async (cond, ms = 4000, passo = 200) => {
    for (let t = 0; t < ms; t += passo) {
        if (await cond()) return true
        await esperar(passo)
    }
    return !!(await cond())
}
const ID = JSON.stringify(ID_SHOW)

/** PowerShell com o script em base64 (UTF-16LE): sem arquivo temporario e sem problema de aspas */
function ps(script) {
    const b64 = Buffer.from(script, "utf16le").toString("base64")
    return execSync(`powershell -NoProfile -NonInteractive -EncodedCommand ${b64}`, { encoding: "utf8" }).trim()
}
const UD = (perfil + "/ud").toLowerCase()
/** o PID do processo principal do Electron do perfil (sem --type=), ou 0 */
function pidDoApp() {
    const r = ps(`$p = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'electron.exe' -and $_.CommandLine -and $_.CommandLine.ToLower().Replace('\\','/').Contains('${UD}') -and $_.CommandLine -notmatch '--type=' } | Select-Object -First 1; if ($p) { $p.ProcessId } else { 0 }`)
    return Number(r) || 0
}
const vivo = (pid) => Number(ps(`if (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { 1 } else { 0 }`)) === 1
/**
 * WM_QUERYENDSESSION (0x11) para TODAS as janelas de topo do PID, como o Windows faz. lParam: 0x80000000 = ENDSESSION_LOGOFF, 0x1 =
 * ENDSESSION_CLOSEAPP (Restart Manager). Devolve as respostas ("hwnd=resultado"); 0 = a janela pediu para segurar.
 */
function queryEndSession(pid, lParam) {
    return ps(`
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class T27 {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, UIntPtr w, IntPtr l, uint flags, uint ms, out UIntPtr res);
  public static List<string> Mandar(uint alvo, long lp) {
    var r = new List<string>();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == alvo) { UIntPtr res; var ok = SendMessageTimeout(h, 0x11, UIntPtr.Zero, new IntPtr(lp), 0x2, 5000, out res); r.Add(h.ToString() + "=" + (ok == IntPtr.Zero ? "timeout" : res.ToString())); } return true; }, IntPtr.Zero);
    return r;
  }
}
"@
[T27]::Mandar(${pid}, ${lParam}) -join ","`)
}
const reabrir = async () => {
    execSync(`bash "${join(RAIZ, "scripts/prova-culto/reiniciar.sh")}"`, { stdio: "ignore", env: process.env })
    return abrir("principal", { buffer: true })
}

let j = await abrir("principal", { buffer: true })
const dataPath = String(await j.ev(`return get(S.dataPath) || ""`))
ok("0 o app aberto usa a pasta do perfil de teste", dataPath.split("\\").join("/").toLowerCase().includes(perfil.toLowerCase()), dataPath)
const arqShow = (nome) => join(dataPath, "Shows", nome + ".show")
await esperar(7000) // o salvar logo tira a base 6 s depois de ligar
const original = JSON.parse(await j.ev(`const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([${ID}]); return JSON.stringify({musica:get(S.showsCache)[${ID}], media:get(S.media), eqPresets:get(S.eqPresets)})`))
const nomeShow = String(original.musica?.name || ID_SHOW)

/** muda a letra e um ajuste de midia (marca) e devolve a marca */
const mudarLetraEMidia = async () => {
    const marca = "T27 " + Date.now()
    await j.ev(`const {loadShows}=await import(U("components/helpers/setShow")); await loadShows([${ID}]); S.showsCache.update(c=>{ const s=c[${ID}]; const sl=Object.values(s.slides).find(x=>x?.items?.[0]?.lines?.[0]?.text?.[0]); sl.items[0].lines[0].text[0].value=${JSON.stringify(marca)}; s.timestamps={...s.timestamps, modified:Date.now()}; return c}); S.media.update(m=>({...m, "C:/t27.mp4":{...(m["C:/t27.mp4"]||{}), aliancaT27:${JSON.stringify(marca)}}})); return 1`)
    return marca
}
const fechouSozinho = async (pid, ms) => esperarAte(() => !vivo(pid), ms, 500)
const contar = (txt, s) => txt.split(s).length - 1

try {
    // 1. desligar (LOGOFF) com a letra e a midia mudadas ha menos de 3 s (o salvar logo ainda nao gravou)
    {
        const marca = await mudarLetraEMidia()
        await esperar(1500)
        const pid = pidDoApp()
        ok("1-0 achei o processo principal do Electron do perfil", pid > 0, String(pid))
        const r = queryEndSession(pid, 0x80000000)
        ok(
            "1a pelo menos uma janela pediu para segurar (respondeu 0)",
            r.split(",").some((x) => x.endsWith("=0")),
            r
        )
        ok("1b o app fecha sozinho em ate 10 s", await fechouSozinho(pid, 10000))
        ok("1c a letra esta no .show", existsSync(arqShow(nomeShow)) && readFileSync(arqShow(nomeShow), "utf8").includes(marca))
        ok("1d o ajuste de midia esta no media.json", ler("media")?.["C:/t27.mp4"]?.aliancaT27 === marca)
        const log = logDoApp()
        ok("1e o electron.log tem [fim-de-sessao] e um so 'Closing app!'", log.includes("[fim-de-sessao]") && contar(log, "Closing app!") === 1, `Closing app! x${contar(log, "Closing app!")}`)
        j = await reabrir()
    }

    // 2. falha forcada (settings.json somente leitura): o app fecha MESMO ASSIM em ate 25 s (o Windows segue)
    {
        await esperar(7000)
        await j.ev(`S.special.update(s=>({...s, aliancaT27:${Date.now()}})); return 1`) // garante uma mudanca no SETTINGS
        chmodSync(arq("settings"), 0o444)
        try {
            const pid = pidDoApp()
            queryEndSession(pid, 0x80000000)
            ok("2a com o settings.json preso o app fecha mesmo assim em ate 27 s", await fechouSozinho(pid, 27000))
            const log = logDoApp()
            ok("2b o electron.log tem [fim-de-sessao]", log.includes("[fim-de-sessao]"))
        } finally {
            chmodSync(arq("settings"), 0o666)
        }
        j = await reabrir()
    }

    // 3. Restart Manager (close-app, lParam 0x1): o mesmo do 1
    {
        await esperar(7000)
        const marca = await mudarLetraEMidia()
        await esperar(1000)
        const pid = pidDoApp()
        const r = queryEndSession(pid, 0x1)
        ok("3a close-app: segura (0) e fecha em ate 10 s", r.split(",").some((x) => x.endsWith("=0")) && (await fechouSozinho(pid, 10000)), r)
        ok("3b a letra esta no .show", readFileSync(arqShow(nomeShow), "utf8").includes(marca))
        j = await reabrir()
    }

    // 4. eqPreset mudado (vai pela gravacao leve) e o desligamento logo em seguida: o settings.json tem o eqPreset
    // (o exitApp espera a fila de gravacao do main ate 5 s antes de fechar)
    {
        await esperar(7000)
        const nome = "T27 EQ " + Date.now()
        await j.ev(`S.eqPresets.update(p=>({...p, t27_eq:{name:${JSON.stringify(nome)}, bands:[]}})); return 1`)
        await esperar(3100) // a leve sai ~3 s depois; o desligamento chega com ela em voo
        const pid = pidDoApp()
        queryEndSession(pid, 0x80000000)
        ok("4a fecha em ate 10 s", await fechouSozinho(pid, 10000))
        ok("4b o settings.json tem o eqPreset", ler("settings")?.eqPresets?.t27_eq?.name === nome)
        j = await reabrir()
    }

    // 5 e 6 (leva 44). o texto digitado na folha Letra, com o cursor AINDA dentro da linha: nem o Windows desligando nem o X perdem a linha
    for (const [n, como] of [
        ["5", "windows"],
        ["6", "x"]
    ]) {
        await esperar(7000)
        await j.ev(`const L=await import(U("components/helpers/setShow")); await L.loadShows([${ID}]); MODO("culto"); S.activeShow.set({id:${ID},type:"show"}); await esp(1500); await T.trocarTela("edit","segmentado"); await esp(1500); [...document.querySelectorAll("button")].find(b=>b.innerText.trim()==="Letra")?.click(); await esp(900); return 1`)
        const linha = await localizar(j, `document.querySelector("input[data-pt]")`)
        ok(`${n}a a folha Letra abriu`, linha.ok, linha.motivo)
        const marca = "T27CURSOR" + n + Date.now()
        await clicarEm(j, linha.x, linha.y)
        await j.enviar("Input.insertText", { text: marca })
        ok(`${n}b o cursor esta na linha e ela ainda nao foi gravada`, await j.ev(`return !!document.activeElement?.matches("input[data-pt]") && !JSON.stringify(get(S.showsCache)[${ID}]).includes(${JSON.stringify(marca)})`))
        const pid = pidDoApp()
        if (como === "windows") queryEndSession(pid, 0x80000000)
        else await j.ev(`const SV=await import(U("utils/save")); setTimeout(()=>SV.initializeClosing(),50); return 1`) // a mesma funcao que o X da janela chama
        ok(`${n}c o app fecha (${como})`, await fechouSozinho(pid, 15000))
        ok(`${n}d a linha digitada esta no .show`, readFileSync(arqShow(nomeShow), "utf8").includes(marca))
        j = await reabrir()
    }
} finally {
    // devolve a letra, a midia e o eqPreset originais
    try {
        if (!pidDoApp()) j = await reabrir()
        await esperar(7000)
        await j.ev(`const o=${JSON.stringify(original)}; S.showsCache.update(c=>{ if(o.musica) c[${ID}]={...o.musica, timestamps:{...(o.musica.timestamps||{}), modified:Date.now()}}; return c}); S.media.set(o.media); S.eqPresets.set(o.eqPresets); S.special.update(s=>{ delete s.aliancaT27; return s}); const SV=await import(U("utils/save")); SV.save(); await esp(3500); return 1`)
        ok("limpeza: perfil devolvido e salvo", (await j.ev(`return get(S.saved)`)) === true && !ler("media")?.["C:/t27.mp4"])
    } catch (e) {
        ok("limpeza", false, String(e))
    }
    console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\ntudo ok")
    process.exit(falhas.length ? 1 : 0)
}
