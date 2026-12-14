// Leva I1, fumaca 5c.2: o laco da "fonte ao vivo" (src/electron/ndi/aliancaFontesNdi.ts) contra um emissor NDI local, fora do app.
// Roda no node do Electron (o grandiose e compilado para ele):
//   set ELECTRON_RUN_AS_NODE=1 && node_modules\electron\dist\electron.exe scripts\alianca-ndi-fumaca.mjs
//   ou no processo principal do Electron de verdade (sem ELECTRON_RUN_AS_NODE): node_modules\electron\dist\electron.exe scripts\alianca-ndi-fumaca.mjs
//   (medido 14/dez nos dois: conexao do receptor solto fecha em <= 500 ms; cada gc() forcado ~2,5 ms com o heap pequeno da fumaca)
// Nao abre janela, nao toca em dados do app. 3 janelas falsas (2 rapidas, 1 lenta). Confere:
//   - 1 receptor e as conexoes no emissor constantes o tempo todo, mesmo depois de soltar e reassinar (medido 14/dez: UM receptor
//     do SDK conta 2 conexoes no emissor; a 1a conexao so pelo nome leva ~4-5 s);
//   - a lenta recebe menos e sem fila (nunca mais de 1 quadro em voo);
//   - nome inexistente da `nao_encontrada` em ate 6 s;
//   - emissor morto da `sem_imagem` em ate 6 s; religado, `ok`;
//   - (revisao M1) solto e ocioso: o receptor sai e as conexoes no emissor voltam a 0. Com `--expose-gc` antes do script, forca o GC
//     se a conexao nao fechar sozinha em 30 s.
import { spawn } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { hostname, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"

const gcMs = []

const require = createRequire(import.meta.url)
const raiz = resolve(fileURLToPath(import.meta.url), "../..")
const grandiosePath = join(raiz, "node_modules/grandiose")
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
const tmp = mkdtempSync(join(tmpdir(), "alianca-ndi-fumaca-"))

const NOME_EMISSOR = "FUMACA-I1"
const emissorJs = join(tmp, "emissor.cjs")
writeFileSync(
    emissorJs,
    `const g = require(${JSON.stringify(grandiosePath)})
;(async () => {
  const s = await g.send({ name: ${JSON.stringify(NOME_EMISSOR)}, clockVideo: false, clockAudio: false })
  const w = 640, h = 360, buf = Buffer.alloc(w * h * 4, 0x80)
  setInterval(() => console.log("CONEXOES " + s.connections()), 500)
  for (;;) {
    await s.video({ timecode: BigInt(Date.now()) * 10000n, xres: w, yres: h, frameRateN: 30000, frameRateD: 1000, pictureAspectRatio: 16/9, frameFormatType: g.FORMAT_TYPE_PROGRESSIVE, lineStrideBytes: w * 4, fourCC: g.FOURCC_BGRX, data: buf })
    await new Promise((r) => setTimeout(r, 33))
  }
})()`
)

let conexoes = 0
let maxConexoes = 0
function ligarEmissor() {
    const p = spawn(process.execPath, [emissorJs], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: ["ignore", "pipe", "inherit"] })
    p.stdout.on("data", (b) => {
        const m = /CONEXOES (\d+)/.exec(String(b))
        if (m) {
            conexoes = Number(m[1])
            maxConexoes = Math.max(maxConexoes, conexoes)
        }
    })
    return p
}

const esbuild = require("esbuild")
const saida = join(tmp, "fontes.cjs")
await esbuild.build({ entryPoints: [join(raiz, "src/electron/ndi/aliancaFontesNdi.ts")], bundle: true, platform: "node", format: "cjs", outfile: saida, logLevel: "error" })
const { FontesAoVivo } = require(saida)

const falhas = []
const conferir = (ok, texto) => {
    console.log((ok ? "ok    " : "FALHOU") + " " + texto)
    if (!ok) falhas.push(texto)
}

// janelas falsas: confirmam depois de `atraso` ms. Conta quadros e o maximo em voo
const janelas = { 2: { atraso: 2, recebidos: 0, emVoo: 0, maxEmVoo: 0 }, 3: { atraso: 2, recebidos: 0, emVoo: 0, maxEmVoo: 0 }, 4: { atraso: 300, recebidos: 0, emVoo: 0, maxEmVoo: 0 } }
const estados = []
const PAGINA = Date.now() + "-fumaca"
let fontes
fontes = new FontesAoVivo({
    carregar: async () => require(grandiosePath),
    enviar: (wc, msg) => {
        const j = janelas[wc]
        j.recebidos++
        j.emVoo++
        j.maxEmVoo = Math.max(j.maxEmVoo, j.emVoo)
        setTimeout(() => {
            j.emVoo--
            fontes.confirmar(wc, PAGINA, msg.data.chave, msg.data.seq)
        }, j.atraso)
    },
    avisarPrincipal: (m) => {
        estados.push({ em: Date.now(), ...m })
        console.log("   estado", m.chave, m.estado, JSON.stringify(m.onde))
    },
    saidaDoWc: (wc) => "saida" + wc,
    pc: hostname(),
    emissores: () => [],
    log: (...a) => console.log("   [log]", ...a.map(String)),
    // M1 da revisao: no app sao 60 s; aqui OCIOSO_MS (padrao 5 s) para a fumaca nao demorar
    ociosoMs: Number(process.env.OCIOSO_MS) || 5000,
    // o mesmo truque do NdiReceiver.ts (gc sem a flag --expose-gc); FUMACA_SEM_GC=1 mostra o que acontece sem ele
    coletar: process.env.FUMACA_SEM_GC
        ? undefined
        : () => {
              setFlagsFromString("--expose-gc")
              const t = performance.now()
              runInNewContext("gc")()
              gcMs.push(Math.round((performance.now() - t) * 10) / 10)
          }
})
const esperarEstado = async (chave, estado, desde, prazo) => {
    while (Date.now() - desde < prazo) {
        if (estados.some((e) => e.chave === chave && e.estado === estado && e.em >= desde)) return Date.now() - desde
        await esperar(100)
    }
    return null
}

let emissor = ligarEmissor()
await esperar(2500)
const nome = `${hostname()} (${NOME_EMISSOR})`
const fonte = { tipo: "ndi", nome }
const chave = "nome:" + nome
for (const wc of [2, 3, 4]) fontes.assinar(wc, PAGINA, "t" + wc, fonte, 0)
// a 1a conexao pelo nome leva alguns segundos: mede depois que o 1o quadro chegou
const t1 = Date.now()
while (!janelas[2].recebidos && Date.now() - t1 < 10000) await esperar(100)
console.log("   1o quadro em", Date.now() - t1, "ms")
await esperar(1500)
const conexoesDeUm = conexoes
for (const j of Object.values(janelas)) j.recebidos = 0
await esperar(5000)
console.log("   recebidos:", JSON.stringify(Object.fromEntries(Object.entries(janelas).map(([k, v]) => [k, v.recebidos]))), "conexoes no emissor:", conexoes)
conferir(fontes.contagem.criadosPorChave[chave] === 1, `1 receptor para 3 janelas (criados: ${fontes.contagem.criadosPorChave[chave]})`)
conferir(conexoesDeUm > 0 && conexoes === conexoesDeUm, `conexoes no emissor constantes com 3 janelas (${conexoesDeUm} -> ${conexoes})`)
conferir(janelas[4].recebidos < janelas[2].recebidos / 3, `a lenta recebe menos (${janelas[4].recebidos} contra ${janelas[2].recebidos})`)
conferir(
    Object.values(janelas).every((j) => j.maxEmVoo <= 1),
    `nunca mais de 1 quadro em voo por janela (${Object.values(janelas).map((j) => j.maxEmVoo)})`
)
conferir(janelas[2].recebidos >= 125, `rapida perto de 30 qps (${(janelas[2].recebidos / 5).toFixed(1)} qps; lenta ${(janelas[4].recebidos / 5).toFixed(1)} qps)`)

// soltar tudo, passar a carencia, reassinar: o mesmo receptor, 1 conexao
for (const wc of [2, 3, 4]) fontes.soltar(wc, PAGINA, "t" + wc)
await esperar(3500)
const antes = janelas[2].recebidos
for (const wc of [2, 3, 4]) fontes.assinar(wc, PAGINA, "u" + wc, fonte, 0)
await esperar(2000)
conferir(janelas[2].recebidos > antes + 30, `reassinada volta a receber (${janelas[2].recebidos - antes} quadros em 2 s)`)
conferir(fontes.contagem.criadosPorChave[chave] === 1, `reassinar reusa o receptor (criados: ${fontes.contagem.criadosPorChave[chave]})`)
conferir(maxConexoes === conexoesDeUm && conexoes === conexoesDeUm, `conexoes no emissor: agora ${conexoes}, maximo ${maxConexoes} (um receptor = ${conexoesDeUm})`)

// nome inexistente
let t0 = Date.now()
fontes.assinar(2, PAGINA, "x", { tipo: "ndi", nome: "NAO-EXISTE-FUMACA (X)" }, 0)
let ms = await esperarEstado("nome:NAO-EXISTE-FUMACA (X)", "nao_encontrada", t0, 8000)
conferir(ms !== null && ms <= 6000, `nome inexistente: nao_encontrada em ${ms} ms`)
fontes.soltar(2, PAGINA, "x")

// emissor morto e religado
t0 = Date.now()
emissor.kill()
ms = await esperarEstado(chave, "sem_imagem", t0, 8000)
conferir(ms !== null && ms <= 6000, `emissor morto: sem_imagem em ${ms} ms`)
t0 = Date.now()
emissor = ligarEmissor()
ms = await esperarEstado(chave, "ok", t0, 15000)
conferir(ms !== null, `emissor religado: ok em ${ms} ms`)
await esperar(1500)
conferir(fontes.contagem.criadosPorChave[chave] === 1, `religar nao cria receptor (criados: ${fontes.contagem.criadosPorChave[chave]})`)
conferir(conexoes === conexoesDeUm, `conexoes no emissor religado: ${conexoes} (um receptor = ${conexoesDeUm})`)

for (const wc of [2, 3, 4]) fontes.soltar(wc, PAGINA, "u" + wc)

// M1: sem token, depois da carencia e do prazo ocioso, o receptor sai e a conexao fecha (o GC chama NDIlib_recv_destroy)
const ocioso = Number(process.env.OCIOSO_MS) || 5000
console.log(`   rodando em: ${process.versions.electron ? "Electron " + process.versions.electron + (process.env.ELECTRON_RUN_AS_NODE ? " (ELECTRON_RUN_AS_NODE)" : " (processo principal)") : "Node " + process.version}`)
t0 = Date.now()
while (fontes.receptoresVivos() > 0 && Date.now() - t0 < 2000 + ocioso + 5000) await esperar(250)
conferir(fontes.receptoresVivos() === 0, `receptores soltos depois de ${Date.now() - t0} ms sem token (prazo ${ocioso} ms)`)
t0 = Date.now()
while (conexoes > 0 && Date.now() - t0 < 30000) await esperar(500)
console.log(`   conexoes no emissor depois de soltar: ${conexoes} em ${Date.now() - t0} ms`)
if (conexoes > 0 && typeof globalThis.gc === "function") {
    globalThis.gc()
    t0 = Date.now()
    while (conexoes > 0 && Date.now() - t0 < 10000) await esperar(250)
    console.log(`   com gc() forcado: ${conexoes} conexoes depois de ${Date.now() - t0} ms`)
}
console.log(`   gc() forcados: ${gcMs.length} (${gcMs.join(", ")} ms); coletas contadas: ${fontes.contagem.coletas}`)
conferir(conexoes === 0, `a conexao do receptor solto fecha (${conexoes})`)
fontes.parar()
emissor.kill()
console.log(falhas.length ? `FUMACA NDI: ${falhas.length} falha(s)` : "FUMACA NDI: ok")
process.exit(falhas.length ? 1 : 0)
