// Leva I1, fumaca 5c.3: janela de programa como item do slide, fora do app (Electron puro, uma janela ESCONDIDA, nada de dados do app).
//   node_modules\electron\dist\electron.exe scripts\alianca-janela-fumaca.cjs --user-data-dir=<pasta temporaria>
// Abre o Bloco de Notas com um arquivo de nome fixo e confere, com o codigo de verdade (src/electron/ndi/aliancaFontesJanela.ts):
//   - a lista do popup tem a janela, com icone, e nao tem as nossas;
//   - resolve pela regra 1; captura (getUserMedia) numa janela escondida;
//   - minimizar: `mute` no track e a janela some da lista; restaurar: `unmute`;
//   - fechar: `ended` em ate 1 s e `nao_encontrada`; reabrir (hwnd novo, mesmo titulo e icone): `reabriu` com o candidato, sem ligar (G1).
const { app, BrowserWindow, ipcMain } = require("electron")
const { execSync, spawn } = require("child_process")
const fs = require("fs")
const os = require("os")
const path = require("path")

const raiz = path.resolve(__dirname, "..")
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alianca-janela-fumaca-"))
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
const falhas = []
const conferir = (ok, texto) => {
    console.log((ok ? "ok    " : "FALHOU") + " " + texto)
    if (!ok) falhas.push(texto)
}
const ps = (cmd) => execSync(`powershell -NoProfile -Command "${cmd}"`)
const mostrarJanela = (hwnd, modo) => ps(`Add-Type -Name W -Namespace U -MemberDefinition '[DllImport(\\\"user32.dll\\\")] public static extern bool ShowWindow(System.IntPtr h,int c);'; [U.W]::ShowWindow([System.IntPtr]${hwnd},${modo})`)

// nome novo a cada rodada e fechamento educado (WM_CLOSE): o Bloco de Notas do Windows 11 restaura as abas de um processo morto a forca e
// reabria o arquivo como "* nome" (titulo diferente: a regra do reabriu, com razao, nao aceitava). Medido 14/dez
const ARQUIVO = `alianca-fumaca-janela-i1-${Date.now()}.txt`
const arq = path.join(tmp, ARQUIVO)
fs.writeFileSync(arq, "fumaca da leva I1\r\n")
const abrirNotepad = () => spawn("notepad.exe", [arq], { detached: true, stdio: "ignore" })
const fecharNotepad = () => ps(`Get-Process notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like '*${ARQUIVO}*' } | ForEach-Object { [void]$_.CloseMainWindow() }`)

const html = `<html><body style="margin:0;background:#000"><video id=v muted style="width:400px;height:300px"></video><script>
const { ipcRenderer } = require("electron")
let t = null
ipcRenderer.on("cap", async (e, id) => {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: id, maxFrameRate: 30 } } })
    t = s.getVideoTracks()[0]
    const v = document.getElementById("v"); v.srcObject = s; await v.play()
    for (const ev of ["ended", "mute", "unmute"]) t.addEventListener(ev, () => ipcRenderer.send("ev", ev, Date.now()))
    ipcRenderer.send("ev", "ligada", Date.now())
  } catch (err) { ipcRenderer.send("ev", "erro " + err.name + ": " + err.message, Date.now()) }
})
</script></body></html>`

async function main() {
    const esbuild = require("esbuild")
    const saida = path.join(tmp, "janela.cjs")
    await esbuild.build({ entryPoints: [path.join(raiz, "src/electron/ndi/aliancaFontesJanela.ts")], bundle: true, platform: "node", format: "cjs", outfile: saida, external: ["electron"], logLevel: "error" })
    const { listarJanelas, resolverJanelaSalva } = require(saida)

    const w = new BrowserWindow({ show: false, width: 420, height: 320, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } })
    fs.writeFileSync(path.join(tmp, "p.html"), html)
    await w.loadFile(path.join(tmp, "p.html"))
    const eventos = []
    ipcMain.on("ev", (e, nome, em) => {
        eventos.push({ nome, em })
        console.log("   evento:", nome)
    })
    const esperarEvento = async (nome, desde, prazo) => {
        while (Date.now() - desde < prazo) {
            const e = eventos.find((x) => x.nome === nome && x.em >= desde)
            if (e) return e.em - desde
            await esperar(50)
        }
        return null
    }

    abrirNotepad()
    let lista = []
    for (let i = 0; i < 20 && !lista.some((j) => j.name.includes(ARQUIVO)); i++) {
        await esperar(500)
        lista = await listarJanelas()
    }
    const alvo = lista.find((j) => j.name.includes(ARQUIVO))
    conferir(!!alvo, `a lista tem o Bloco de Notas (${lista.length} janelas)`)
    if (!alvo) return fim()
    conferir(!!alvo.icone && !!alvo.iconeUrl && !!alvo.miniatura, "com icone (sha1) e miniatura")
    const nossa = w.getMediaSourceId()
    conferir(!lista.some((j) => j.fonteId.split(":")[1] === nossa.split(":")[1]), `a lista nao tem a nossa janela (${nossa})`)
    const salvo = { name: alvo.name, fonteId: alvo.fonteId, icone: alvo.icone }

    let r = await resolverJanelaSalva(salvo)
    conferir(r.fonteId === alvo.fonteId && r.motivo === "regra1", `resolve pela regra 1 (${r.motivo})`)
    let t0 = Date.now()
    w.webContents.send("cap", r.fonteId)
    conferir((await esperarEvento("ligada", t0, 5000)) !== null, "captura ligada na janela escondida")

    const hwnd = alvo.fonteId.split(":")[1]
    t0 = Date.now()
    mostrarJanela(hwnd, 6)
    const mute = await esperarEvento("mute", t0, 5000)
    conferir(mute !== null, `minimizada: 'mute' em ${mute} ms`)
    r = await resolverJanelaSalva(salvo)
    conferir(r.fonteId === null, `minimizada some da lista (${r.motivo})`)
    t0 = Date.now()
    mostrarJanela(hwnd, 9)
    const unmute = await esperarEvento("unmute", t0, 5000)
    conferir(unmute !== null, `restaurada: 'unmute' em ${unmute} ms`)

    t0 = Date.now()
    fecharNotepad()
    const ended = await esperarEvento("ended", t0, 3000)
    conferir(ended !== null && ended <= 1000, `fechada: 'ended' em ${ended} ms (prazo 1 s)`)
    r = await resolverJanelaSalva(salvo)
    conferir(r.fonteId === null && r.motivo === "nao_encontrada", `fechada: ${r.motivo}`)

    abrirNotepad()
    t0 = Date.now()
    r = { fonteId: null }
    while (r.motivo !== "reabriu" && Date.now() - t0 < 10000) {
        await esperar(500)
        r = await resolverJanelaSalva(salvo)
    }
    conferir(!r.fonteId && r.motivo === "reabriu" && !!r.candidato?.fonteId && r.candidato.fonteId !== salvo.fonteId, `reaberta (hwnd novo): NAO volta sozinha, vem como candidata (G1) (${r.candidato?.fonteId}, ${r.motivo})`)
    fecharNotepad()
    fim()
}

function fim() {
    console.log(falhas.length ? `FUMACA JANELA: ${falhas.length} falha(s)` : "FUMACA JANELA: ok")
    app.exit(falhas.length ? 1 : 0)
}

app.whenReady()
    .then(main)
    .catch((err) => {
        console.error(err)
        falhas.push(String(err))
        fim()
    })
