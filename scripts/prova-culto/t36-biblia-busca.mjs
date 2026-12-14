// Leva J (culto 13/dez): "Jo" virava "Jó" dentro do campo e "João" nao se digitava. Contra o Show de dev (CDP), perfil de prova.
// Teclas REAIS letra a letra (Input.dispatchKeyEvent), tecla morta por composicao (Input.imeSetComposition), cliques REAIS (localizar + clicarEm).
//   node scripts/prova-culto/t36-biblia-busca.mjs
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)

const campo = () => j.ev(`return document.querySelector("input.drawer_search")?.value ?? null`)
const linha = () => j.ev(`return document.querySelector(".faixaLivros .linhaDaBusca")?.innerText ?? null`)
const alerta = () => j.ev(`return !!document.querySelector(".faixaLivros .linhaDaBusca.alerta")`)
const opcoes = () => j.ev(`return [...document.querySelectorAll(".faixaLivros .opcao")].map(b=>b.innerText.trim())`)
const destaque = () => j.ev(`return document.querySelector(".faixaLivros .opcao.destaque")?.innerText.trim() ?? null`)
const livroAberto = () => j.ev(`return String(get(S.activeScripture)?.reference?.book ?? "")`)
const referencia = () => j.ev(`const r=get(S.activeScripture)?.reference; return r ? [r.book, (r.chapters||[]).join(","), (r.verses?.[0]||[]).join(",")].join("|") : ""`)
const noAr = () => j.ev(`return Object.values(get(S.outputs)).filter(o=>!o.stageOutput).some(o=>!!o.out?.slide)`)
const itensDoRoteiro = () => j.ev(`return get(S.projects)[get(S.activeProject)]?.shows?.length ?? -1`)
const alturaDasColunas = () => j.ev(`return document.querySelector("[data-regiao=biblioteca] .main.scripture")?.getBoundingClientRect().top ?? -1`)
const limpar = () => j.ev(`S.outLocked.set(false); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); await esp(400); return 1`)

async function abrirBiblia() {
    await j.ev(`let e=document.querySelector('[data-acao=arvore]'); while(e){ if(e.scrollTop) e.scrollTop=0; e=e.parentElement } await esp(200); return 1`)
    const a = await localizar(j, `[...document.querySelectorAll('[data-acao=arvore] button')].find(b=>b.innerText.includes("Bíblia"))`)
    ok("a Biblia existe na arvore", a.ok, a.motivo)
    if (a.ok) await clicarEm(j, a.x, a.y)
    for (let t = 0; t < 20 && !(await j.ev(`return !!document.querySelector('[data-regiao=biblioteca] .books span')`)); t++) await esperar(500)
}
async function focarCampo() {
    const c = await localizar(j, `document.querySelector("input.drawer_search")`)
    if (c.ok) await clicarEm(j, c.x, c.y)
    await j.ev(`const c=document.querySelector("input.drawer_search"); c.select(); return 1`)
    await tecla(j, "Backspace")
    await esperar(300)
}
async function digitar(texto, pausa = 120) {
    for (const ch of texto) {
        await tecla(j, ch)
        await esperar(pausa)
    }
}

try {
    await j.ev(`MODO("culto"); await esp(600); return 1`)
    await limpar()
    await abrirBiblia()
    await focarCampo()

    // A: letra a letra, devagar (300 ms) e rapido (30 ms): o campo fica com o que se digitou
    for (const pausa of [300, 30]) {
        await focarCampo()
        await digitar("Jo", pausa)
        await esperar(400)
        ok(`A (${pausa} ms) "Jo" fica "Jo" no campo (nao vira "Jó ")`, (await campo()) === "Jo", await campo())
        ok(`A (${pausa} ms) "Jo": João em destaque, Jó e os outros na faixa`, (await destaque()) === "João" && (await opcoes()).includes("Jó"), JSON.stringify([await destaque(), await opcoes()]))
        await digitar("ão", pausa)
        await esperar(1200)
        ok(`A (${pausa} ms) "João" letra a letra`, (await campo()) === "João", await campo())
        ok(`A (${pausa} ms) João (43) aberto`, (await livroAberto()) === "43", await livroAberto())
    }

    // B: tecla morta (ABNT2 "~" + "a") por composicao: o campo chega em "João"
    await focarCampo()
    await digitar("Jo")
    await j.enviar("Input.imeSetComposition", { text: "~", selectionStart: 1, selectionEnd: 1 }).catch(() => {})
    await esperar(200)
    ok("B durante a composicao a faixa nao diz 'Nenhum livro'", !/Nenhum livro/.test((await linha()) || ""), await linha())
    await j.enviar("Input.insertText", { text: "ã" })
    await digitar("o")
    await esperar(1000)
    ok("B composicao: campo === João", (await campo()) === "João", await campo())

    // C: "jo 3 16": a linha diz o que abre, e abre
    await focarCampo()
    await digitar("jo 3 16")
    await esperar(1500)
    ok("C linha 'Abre: João 3:16'", /^Abre: João 3:16/.test((await linha()) || ""), await linha())
    ok("C João 3:16 aberto", (await referencia()) === "43|3|16", await referencia())
    ok("C o campo nao foi reescrito", (await campo()) === "jo 3 16", await campo())

    // D: escolher Jó com ↓ + Enter troca so a parte do livro
    await tecla(j, "ArrowDown")
    await esperar(200)
    ok("D ↓ destaca Jó", (await destaque()) === "Jó", await destaque())
    await tecla(j, "Enter")
    await esperar(1500)
    ok("D Enter escolhe: campo 'Jó 3 16'", (await campo()) === "Jó 3 16", await campo())
    ok("D Jó 3:16 aberto", (await referencia()) === "18|3|16", await referencia())

    // E: clique num botao da faixa escolhe (e o foco fica no campo)
    await focarCampo()
    await digitar("ma 5")
    await esperar(600)
    const mateus = await localizar(j, `[...document.querySelectorAll(".faixaLivros .opcao")].find(b=>b.innerText.trim()==="Mateus")`)
    ok("E Mateus na faixa", mateus.ok, mateus.motivo)
    if (mateus.ok) await clicarEm(j, mateus.x, mateus.y)
    await esperar(1200)
    ok("E clique: campo 'Mateus 5'", (await campo()) === "Mateus 5", await campo())
    ok("E o foco ficou no campo", await j.ev(`return document.activeElement?.classList.contains("drawer_search")`))

    // F: ambiguo + Enter / Ctrl+Enter: nada no roteiro, nada no ar, aviso na faixa
    await limpar()
    for (const [t, mods] of [
        ["ma 5", {}],
        ["ma 5", { ctrl: true }],
        ["ja 3", {}],
        ["ma", {}]
    ]) {
        await focarCampo()
        await digitar(t)
        await esperar(800)
        const antes = await itensDoRoteiro()
        await tecla(j, "Enter", mods)
        await esperar(1200)
        ok(`F "${t}" ${mods.ctrl ? "Ctrl+" : ""}Enter: aviso na faixa`, await alerta(), await linha())
        ok(`F "${t}" ${mods.ctrl ? "Ctrl+" : ""}Enter: roteiro igual`, (await itensDoRoteiro()) === antes, `${antes} -> ${await itensDoRoteiro()}`)
        ok(`F "${t}" ${mods.ctrl ? "Ctrl+" : ""}Enter: nada no ar`, !(await noAr()))
    }

    // G: Esc fecha a faixa e o foco fica
    await focarCampo()
    await digitar("jo")
    await esperar(400)
    await tecla(j, "Escape")
    await esperar(300)
    ok("G Esc fecha as opcoes", (await opcoes()).length === 0, JSON.stringify(await opcoes()))
    ok("G Esc nao tira o foco do campo", await j.ev(`return document.activeElement?.classList.contains("drawer_search")`))

    // H: a faixa tem altura fixa: as colunas nao pulam entre "jo" (com opcoes) e "joão 3 16" (sem)
    await focarCampo()
    await digitar("jo")
    await esperar(300)
    const topo1 = await alturaDasColunas()
    await focarCampo()
    await digitar("joão 3 16")
    await esperar(800)
    ok("H as colunas nao mudam de lugar", topo1 === (await alturaDasColunas()), `${topo1} / ${await alturaDasColunas()}`)

    // I: resolvido e aberto: o Enter nao e recusado (sem aviso na faixa)
    await focarCampo()
    await digitar("jo 3 16")
    await esperar(1500)
    await tecla(j, "Enter")
    await esperar(800)
    ok("I 'jo 3 16' + Enter: sem recusa na faixa", !(await alerta()), await linha())
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await limpar().catch(() => {})
    await j.ev(`document.querySelector("input.drawer_search") && (S.buscaDaBiblioteca?.set?.(""), 1); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT36: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT36: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
