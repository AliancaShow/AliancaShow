// Leva J (culto 13/dez): "Jo" virava "Jó" dentro do campo e "João" nao se digitava. Contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR).
// Teclas REAIS letra a letra (Input.dispatchKeyEvent), composicao de tecla morta (Input.imeSetComposition), cliques REAIS (localizar + clicarEm).
// Roda os dois sentidos do enterSwapped (Enter = roteiro / Ctrl+Enter = ar, e o contrario).
//   node scripts/prova-culto/t38-biblia-busca.mjs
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
const ultimoDoRoteiro = () =>
    j.ev(`const p=get(S.projects)[get(S.activeProject)]; const u=p?.shows?.[p.shows.length-1]; const sh=u?get(S.showsCache)[u.id]:null; const d=sh?.reference?.data||{}
return JSON.stringify({nome:u?.name||sh?.name||"", livro:d.book, cap:d.chapter ?? d.chapters, vers:d.verses})`)
const topoDasColunas = () => j.ev(`return document.querySelector("[data-regiao=biblioteca] .main.scripture")?.getBoundingClientRect().top ?? -1`)
const limparSaidas = () => j.ev(`S.outLocked.set(false); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); await esp(400); return 1`)
const trocarSentido = (v) => j.ev(`S.scriptureSettings.update(s=>({...s,enterSwapped:${v}})); await esp(200); return 1`)

async function abrirBiblia() {
    // desde 26/nov as raizes da arvore sao abas fixas na barra da biblioteca (AliancaBibliotecaAbas): a Biblia e a aba data-aba=scripture
    const a = await localizar(j, `document.querySelector('[data-acao=biblioteca-abas] [data-aba=scripture]')`)
    ok("a Biblia existe na arvore", a.ok, a.motivo)
    if (a.ok) await clicarEm(j, a.x, a.y)
    for (let t = 0; t < 20 && !(await j.ev(`return !!document.querySelector('[data-regiao=biblioteca] .books span')`)); t++) await esperar(500)
}
async function focarCampo() {
    const c = await localizar(j, `document.querySelector("input.drawer_search")`)
    if (c.ok) await clicarEm(j, c.x, c.y)
    await j.ev(`const c=document.querySelector("input.drawer_search"); c.focus(); c.select(); return 1`)
    await tecla(j, "Backspace")
    await esperar(300)
}
async function digitar(texto, pausa = 120) {
    for (const ch of texto) {
        await tecla(j, ch)
        await esperar(pausa)
    }
}
async function esperarAte(cond, ms = 5000) {
    for (let t = 0; t < ms / 250; t++) {
        if (await cond()) return true
        await esperar(250)
    }
    return false
}

// o roteiro precisa de um culto aberto no perfil de prova: sem ele o bibliaNoRoteiro recusa de qualquer jeito e "nada entrou" nao provaria nada
const culto = await j.ev(`if(get(S.editingProjectTemplate)) S.editingProjectTemplate.set("")
let id=get(S.activeProject); const ps=get(S.projects)
if(!id || !ps[id]) { id=Object.keys(ps).find(k=>!!ps[k]); if(id) S.activeProject.set(id) }
await esp(300); return id ? JSON.stringify({id, shows:(ps[id]?.shows||[]).map(s=>({...s}))}) : null`)
ok("o perfil de prova tem um culto aberto (controle do roteiro)", !!culto, "sem projeto no perfil: crie um culto no perfil de prova")
const roteiroInicial = culto ? JSON.parse(culto) : null
const sentidoInicial = await j.ev(`return !!get(S.scriptureSettings).enterSwapped`)

try {
    await j.ev(`MODO("culto"); await esp(600); return 1`)
    await limparSaidas()
    await abrirBiblia()

    // A: letra a letra, devagar e rapido: o campo fica com o que se digitou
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

    // B: composicao (tecla morta). Durante a composicao a faixa NAO acompanha o texto provisorio ("Joã" tiraria o Jó da lista);
    // sem o tratamento de compositionstart/compositionend ela mudaria. Depois do commit ela volta a acompanhar.
    await focarCampo()
    await digitar("Jo")
    await esperar(400)
    const antes = JSON.stringify(await opcoes())
    await j.enviar("Input.imeSetComposition", { text: "ã", selectionStart: 1, selectionEnd: 1 })
    await esperar(500)
    ok("B composicao: o campo ja tem o texto provisorio", (await campo()) === "Joã", await campo())
    ok("B composicao: a faixa fica como estava (nao recalcula no meio)", JSON.stringify(await opcoes()) === antes, `${antes} -> ${JSON.stringify(await opcoes())}`)
    await j.enviar("Input.insertText", { text: "ã" })
    await esperar(500)
    ok("B depois do commit a faixa acompanha (Jó saiu da lista de 'Joã')", !(await opcoes()).includes("Jó"), JSON.stringify(await opcoes()))
    await digitar("o")
    await esperar(800)
    ok("B campo === João", (await campo()) === "João", await campo())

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
    const topo1 = await topoDasColunas()
    await focarCampo()
    await digitar("joão 3 16")
    await esperar(800)
    ok("H as colunas nao mudam de lugar", topo1 === (await topoDasColunas()), `${topo1} / ${await topoDasColunas()}`)

    for (const trocado of [false, true]) {
        await trocarSentido(trocado)
        const s = trocado ? "[trocado]" : "[normal]"
        const teclaDoRoteiro = trocado ? { ctrl: true } : {}
        const teclaDoAr = trocado ? {} : { ctrl: true }

        // F: nada vai: ambiguo, nenhum livro, capitulo e versiculo que nao existem (G1/M3), outro livro destacado (G2). Nas duas teclas.
        const casos = [
            ["ma 5", null],
            ["ja 3", null],
            ["ma", null],
            ["jo 33 16", null],
            ["jo 3:99", null],
            ["jo 3:16;3:99", null],
            ["jo 3 16", "ArrowDown"]
        ]
        for (const [t, antesDoEnter] of casos)
            for (const [nomeTecla, mods] of [
                ["roteiro", teclaDoRoteiro],
                ["ar", teclaDoAr]
            ]) {
                await limparSaidas()
                await focarCampo()
                await digitar(t)
                await esperar(1500)
                if (antesDoEnter) {
                    await tecla(j, antesDoEnter)
                    await esperar(200)
                }
                const n0 = await itensDoRoteiro()
                await tecla(j, "Enter", mods)
                await esperar(1500)
                const rotulo = `F ${s} "${t}"${antesDoEnter ? " + ↓ (Jó)" : ""} + ${mods.ctrl ? "Ctrl+" : ""}Enter (${nomeTecla})`
                ok(`${rotulo}: roteiro igual`, (await itensDoRoteiro()) === n0, `${n0} -> ${await itensDoRoteiro()}`)
                ok(`${rotulo}: nada no ar`, !(await noAr()))
                if (antesDoEnter) ok(`${rotulo}: escolheu o destacado (campo "Jó 3 16")`, (await campo()) === "Jó 3 16", await campo())
                else ok(`${rotulo}: aviso na faixa`, await alerta(), await linha())
            }

        // I: resolvido e aberto: a tecla do roteiro poe JOÃO 3:16 no roteiro; a tecla do ar manda João 3:16 ao ar
        await limparSaidas()
        await focarCampo()
        await digitar("jo 3 16")
        await esperar(1500)
        const n0 = await itensDoRoteiro()
        await tecla(j, "Enter", teclaDoRoteiro)
        // leva J (roteiro): o Enter do roteiro abre o seletor "Adicionar em qual bloco?"; sem nada marcado, ↓ marca o primeiro e Enter escolhe
        const seletor = await esperarAte(() => j.ev(`return !!document.querySelector("[data-acao=lista-de-blocos]")`), 4000)
        ok(`I ${s} "jo 3 16" + ${teclaDoRoteiro.ctrl ? "Ctrl+" : ""}Enter: o seletor do bloco abre`, seletor)
        if (seletor) {
            if (!(await j.ev(`return !!document.querySelector("[data-acao=lista-de-blocos] .sel")`))) await tecla(j, "ArrowDown")
            await tecla(j, "Enter")
        }
        const entrou = await esperarAte(async () => (await itensDoRoteiro()) === n0 + 1, 8000)
        ok(`I ${s} "jo 3 16" + ${teclaDoRoteiro.ctrl ? "Ctrl+" : ""}Enter: entrou um item no roteiro`, entrou, `${n0} -> ${await itensDoRoteiro()}`)
        const ultimo = JSON.parse(await ultimoDoRoteiro())
        const ehJoao316 = (Number(ultimo.livro) === 43 && String(ultimo.cap) === "3" && JSON.stringify(ultimo.vers).includes("16")) || /João 3:16/.test(ultimo.nome)
        ok(`I ${s} o item novo e João 3:16`, entrou && ehJoao316, JSON.stringify(ultimo))
        ok(`I ${s} roteiro: nada no ar`, !(await noAr()))

        await limparSaidas()
        await focarCampo()
        await digitar("jo 3 16")
        await esperar(1500)
        await tecla(j, "Enter", teclaDoAr)
        const foi = await esperarAte(noAr, 4000)
        ok(`I ${s} "jo 3 16" + ${teclaDoAr.ctrl ? "Ctrl+" : ""}Enter: no ar`, foi)
        ok(`I ${s} no ar: a seleção mandada é João 3:16`, (await referencia()) === "43|3|16", await referencia())
    }
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await limparSaidas().catch(() => {})
    await trocarSentido(sentidoInicial).catch(() => {})
    // o roteiro do culto de prova volta como estava (os shows criados ficam na biblioteca do perfil de prova)
    if (roteiroInicial) await j.ev(`const r=${JSON.stringify(roteiroInicial)}; S.projects.update(a=>{ if(a[r.id]) a[r.id].shows=r.shows; return a }); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT38: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT38: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
