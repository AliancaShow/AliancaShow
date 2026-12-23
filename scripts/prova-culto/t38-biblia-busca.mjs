// Leva J (culto 13/dez): "Jo" virava "Jó" dentro do campo e "João" nao se digitava. Contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR).
// Teclas REAIS letra a letra (Input.dispatchKeyEvent), composicao de tecla morta (Input.imeSetComposition), cliques REAIS (localizar + clicarEm).
// Roda os dois sentidos do enterSwapped (Enter = roteiro / Ctrl+Enter = ar, e o contrario).
// Leva K (MENUS-BIBLIA rodada 2 + André 15/dez "jo + Enter abre Jó em todo lugar"): a faixa de 32 px saiu. A lista fica logo abaixo do campo,
// so com opcoes (1a destacada, selo "Enter"); a linha laranja .recusa so depois de um Enter recusado, ate a proxima tecla. "jo" = Jó primeiro.
//   FS_PERFIL_DIR=... FS_CDP_PORTA=... node scripts/prova-culto/t38-biblia-busca.mjs   (o perfil precisa da NVI inteira)
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
// revisao K (t38 2 em 4, 15/dez): a lista so abre com o foco no campo, e o foco da PAGINA some quando a janela perde o foco do SO (outro
// agente abrindo a janela dele na mesma area de trabalho): focusout sem relatedTarget, a lista fecha, e as teclas da CDP chegam assim
// mesmo. Era a fumaca dependendo de quem esta na frente da tela, nao o app (a sonda reproduziu: outra janela por cima fecha a lista; a
// volta do foco a reabre, caso O abaixo). Com a emulacao de foco a pagina se comporta como a janela do operador, que digita nela
const emulou = await j.enviar("Emulation.setFocusEmulationEnabled", { enabled: true }).then(
    () => true,
    (e) => (console.log("emulacao de foco:", e?.message || e), false)
)
await esperar(600)

const campo = () => j.ev(`return document.querySelector("input.drawer_search")?.value ?? null`)
const LISTA = ".sugestoesBiblia"
const recusa = () => j.ev(`return document.querySelector("${LISTA} .recusa")?.innerText.trim() ?? null`)
const opcoes = () => j.ev(`const l=document.querySelector("${LISTA}"); if(!l || l.hidden) return []; return [...l.querySelectorAll("[role=option] .rotulo")].map(b=>b.innerText.trim())`)
const destaque = () => j.ev(`const l=document.querySelector("${LISTA}"); if(!l || l.hidden) return null; return l.querySelector("[role=option][aria-selected=true] .rotulo")?.innerText.trim() ?? null`)
const selos = () => j.ev(`return [...document.querySelectorAll("${LISTA} [role=option]")].filter(o=>!!o.querySelector(".selo")).map(o=>o.querySelector(".rotulo").innerText.trim()+"|"+o.querySelector(".selo").innerText.trim())`)
const listaVisivel = () => j.ev(`const l=document.querySelector("${LISTA}"); return !!l && !l.hidden && l.getBoundingClientRect().height>0`)
const textoDaLista = () => j.ev(`const l=document.querySelector("${LISTA}"); return l && !l.hidden ? l.innerText.trim() : ""`)
const focoNoCampo = () => j.ev(`return !!document.activeElement?.classList.contains("drawer_search")`)
const livroAberto = () => j.ev(`return String(get(S.activeScripture)?.reference?.book ?? "")`)
const referencia = () => j.ev(`const r=get(S.activeScripture)?.reference; return r ? [r.book, (r.chapters||[]).join(","), (r.verses?.[0]||[]).join(",")].join("|") : ""`)
const noAr = () => j.ev(`return Object.values(get(S.outputs)).filter(o=>!o.stageOutput).some(o=>!!o.out?.slide)`)
const itensDoRoteiro = () => j.ev(`return get(S.projects)[get(S.activeProject)]?.shows?.length ?? -1`)
const ultimoDoRoteiro = () =>
    j.ev(`const p=get(S.projects)[get(S.activeProject)]; const u=p?.shows?.find(x=>!(window.__t38ids||[]).includes(x.id)) || p?.shows?.[p.shows.length-1]; const sh=u?get(S.showsCache)[u.id]:null; const d=sh?.reference?.data||{}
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

    // A: letra a letra, devagar e rapido: o campo fica com o que se digitou; "Jo" destaca Jó (nomeSempre), João logo abaixo
    for (const pausa of [300, 30]) {
        await focarCampo()
        await digitar("Jo", pausa)
        await esperar(400)
        ok(`A (${pausa} ms) "Jo" fica "Jo" no campo (nao vira "Jó ")`, (await campo()) === "Jo", await campo())
        ok(`A (${pausa} ms) "Jo": Jó em destaque (1o), João logo abaixo`, (await destaque()) === "Jó" && (await opcoes())[1] === "João", JSON.stringify([await destaque(), await opcoes()]))
        await digitar("ão", pausa)
        await esperar(1200)
        ok(`A (${pausa} ms) "João" letra a letra`, (await campo()) === "João", await campo())
        ok(`A (${pausa} ms) João (43) aberto`, (await livroAberto()) === "43", await livroAberto())
    }

    // B: composicao (tecla morta). Durante a composicao a lista NAO acompanha o texto provisorio; depois do commit ela volta a acompanhar.
    await focarCampo()
    await digitar("Jo")
    await esperar(400)
    const antes = JSON.stringify(await opcoes())
    await j.enviar("Input.imeSetComposition", { text: "ã", selectionStart: 1, selectionEnd: 1 })
    await esperar(500)
    ok("B composicao: o campo ja tem o texto provisorio", (await campo()) === "Joã", await campo())
    ok("B composicao: a lista fica como estava (nao recalcula no meio)", JSON.stringify(await opcoes()) === antes, `${antes} -> ${JSON.stringify(await opcoes())}`)
    await j.enviar("Input.insertText", { text: "ã" })
    await esperar(500)
    ok("B depois do commit a lista acompanha (Jó saiu da lista de 'Joã')", !(await opcoes()).includes("Jó"), JSON.stringify(await opcoes()))
    await digitar("o")
    await esperar(800)
    ok("B campo === João", (await campo()) === "João", await campo())

    // K: campo vazio: sem lista
    await focarCampo()
    await esperar(300)
    ok("K campo vazio: nenhuma lista", !(await listaVisivel()))

    // C: "jo 3 16": a 1a linha e "Jó 3:16" com o selo Enter, e abre
    await focarCampo()
    await digitar("jo 3 16")
    await esperar(1500)
    ok("C 1a linha 'Jó 3:16' com o selo Enter; João 3:16 logo abaixo", JSON.stringify(await opcoes()) === JSON.stringify(["Jó 3:16", "João 3:16"]) && JSON.stringify(await selos()) === JSON.stringify(["Jó 3:16|Enter"]), JSON.stringify([await opcoes(), await selos()]))
    ok("C Jó 3:16 aberto", (await referencia()) === "18|3|16", await referencia())
    ok("C o campo nao foi reescrito", (await campo()) === "jo 3 16", await campo())

    // D: ↓ leva o selo para João; Enter escolhe: campo "João 3 16" e a lista com uma linha "João 3:16"
    await tecla(j, "ArrowDown")
    await esperar(200)
    ok("D ↓ leva o destaque e o selo para João 3:16", (await destaque()) === "João 3:16" && JSON.stringify(await selos()) === JSON.stringify(["João 3:16|Enter"]), JSON.stringify(await selos()))
    await tecla(j, "Enter")
    await esperar(1500)
    ok("D Enter escolhe: campo 'João 3 16'", (await campo()) === "João 3 16", await campo())
    ok("D a lista fica com uma linha 'João 3:16'", JSON.stringify(await opcoes()) === JSON.stringify(["João 3:16"]), JSON.stringify(await opcoes()))
    ok("D João 3:16 aberto", (await referencia()) === "43|3|16", await referencia())

    // M: o selo existe so na linha destacada e acompanha ↓↑
    await focarCampo()
    await digitar("jo")
    await esperar(500)
    const m0 = await selos()
    await tecla(j, "ArrowDown")
    await esperar(150)
    const m1 = await selos()
    await tecla(j, "ArrowUp")
    await tecla(j, "ArrowUp")
    await esperar(150)
    const m2 = await selos()
    const lista = await opcoes()
    ok("M selo so na destacada, acompanha ↓ e ↑ (circula)", m0.length === 1 && m0[0] === "Jó|Enter" && m1.length === 1 && m1[0] === "João|Enter" && m2.length === 1 && m2[0] === lista[lista.length - 1] + "|Enter", JSON.stringify([m0, m1, m2, lista]))

    // L: erro de digitacao: zero linhas e nenhum texto
    await focarCampo()
    await digitar("jx")
    await esperar(600)
    ok("L 'jx': nenhuma linha e nenhum texto", (await opcoes()).length === 0 && !(await listaVisivel()) && (await textoDaLista()) === "", JSON.stringify([await opcoes(), await textoDaLista()]))
    await focarCampo()
    await digitar("ma 5")
    await esperar(500)
    ok("L ambiguo 'ma 5': sem aviso, so as opcoes", (await recusa()) === null && JSON.stringify(await opcoes()) === JSON.stringify(["Mateus 5", "Marcos 5"]), JSON.stringify([await recusa(), await opcoes()]))

    // E: clique numa opcao escolhe (e o foco fica no campo)
    const marcos = await localizar(j, `[...document.querySelectorAll("${LISTA} [role=option]")].find(b=>b.innerText.trim().startsWith("Marcos 5"))`)
    ok("E Marcos 5 na lista", marcos.ok, marcos.motivo)
    if (marcos.ok) await clicarEm(j, marcos.x, marcos.y)
    await esperar(1200)
    ok("E clique: campo 'Marcos 5'", (await campo()) === "Marcos 5", await campo())
    ok("E o foco ficou no campo", await focoNoCampo())

    // G: Esc fecha a lista e o foco fica
    await focarCampo()
    await digitar("jo")
    await esperar(400)
    await tecla(j, "Escape")
    await esperar(300)
    ok("G Esc fecha a lista", !(await listaVisivel()), JSON.stringify(await opcoes()))
    ok("G Esc nao tira o foco do campo", await focoNoCampo())

    // H: a lista e absoluta, 6 px abaixo do campo, alinhada pela direita; as colunas nao se movem entre "jo" e "joão 3 16"
    await focarCampo()
    await digitar("jo")
    await esperar(300)
    const topo1 = await topoDasColunas()
    const geo = JSON.parse(await j.ev(`const l=document.querySelector("${LISTA}"), c=document.querySelector("input.drawer_search"); const a=l.getBoundingClientRect(), b=c.getBoundingClientRect(); return JSON.stringify({pos:getComputedStyle(l).position, vao:Math.round(a.top-b.bottom), dir:Math.round(a.right-b.right), dentro:!!l.closest(".buscaCaixa")})`))
    ok("H lista absoluta, 6 px abaixo do campo, mesma borda direita, dentro da .buscaCaixa", geo.pos === "absolute" && geo.vao === 6 && Math.abs(geo.dir) <= 1 && geo.dentro, JSON.stringify(geo))
    await focarCampo()
    await digitar("joão 3 16")
    await esperar(800)
    ok("H as colunas nao mudam de lugar", topo1 === (await topoDasColunas()), `${topo1} / ${await topoDasColunas()}`)
    ok("H 'joão 3 16': uma linha so, 'João 3:16'", JSON.stringify(await opcoes()) === JSON.stringify(["João 3:16"]), JSON.stringify(await opcoes()))

    // O (revisao K): a janela perde o foco do SO (outra janela por cima): a lista fecha; o foco volta: a lista reabre com as mesmas linhas,
    // sem tecla nenhuma. Os eventos sao os que o Chromium manda nesse caso (focusout/focusin no campo, sem relatedTarget)
    ok("O emulacao de foco ligada (a fumaca nao depende de quem esta na frente da tela)", emulou)
    const antesO = await opcoes()
    await j.ev(`const c=document.querySelector("input.drawer_search"); c.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null })); await esp(150); return 1`)
    ok("O janela sem foco: a lista fecha", !(await listaVisivel()))
    await j.ev(`const c=document.querySelector("input.drawer_search"); c.dispatchEvent(new FocusEvent("focusin", { bubbles: true, relatedTarget: null })); await esp(150); return 1`)
    ok("O foco de volta: a lista reabre com as mesmas linhas, sem tecla", (await listaVisivel()) && JSON.stringify(await opcoes()) === JSON.stringify(antesO) && antesO.length > 0, JSON.stringify([antesO, await opcoes()]))

    // I (rodada 1): clicar num versiculo tira o foco do campo e fecha a lista
    const verso = await localizar(j, `document.querySelector("[data-regiao=biblioteca] .main.scripture .verses .verse, [data-regiao=biblioteca] .main.scripture .verse")`)
    if (verso.ok) await clicarEm(j, verso.x, verso.y)
    await esperar(500)
    ok("I clicar num versiculo fecha a lista (o foco saiu do campo)", verso.ok && !(await focoNoCampo()) && !(await listaVisivel()), verso.motivo)

    for (const trocado of [false, true]) {
        await trocarSentido(trocado)
        const s = trocado ? "[trocado]" : "[normal]"
        const teclaDoRoteiro = trocado ? { ctrl: true } : {}
        const teclaDoAr = trocado ? {} : { ctrl: true }

        // F: nada vai. Sem linhas antes do Enter e linha .recusa depois: nenhum livro, capitulo e versiculo que nao existem (G1/M3).
        // Ambiguo ("ma 5", "ma") e destaque noutro livro (G2): o Enter so escolhe (o campo vira a linha destacada). Nas duas teclas.
        const casos = [
            ["ma 5", null, "Mateus 5"],
            ["ma", null, "Malaquias "],
            ["jo 3 16", "ArrowDown", "João 3 16"],
            ["ja 3", null, null],
            ["jo 43 16", null, null],
            ["jo 3:99", null, null],
            ["joao 3:16;3:99", null, null]
        ]
        for (const [t, antesDoEnter, vira] of casos)
            for (const [nomeTecla, mods] of [
                ["roteiro", teclaDoRoteiro],
                ["ar", teclaDoAr]
            ]) {
                await limparSaidas()
                await focarCampo()
                await digitar(t)
                await esperar(1500)
                const linhasAntes = await opcoes()
                if (antesDoEnter) {
                    await tecla(j, antesDoEnter)
                    await esperar(200)
                }
                await j.ev(`window.__t38ids=(get(S.projects)[get(S.activeProject)]?.shows||[]).map(x=>x.id); return 1`)
                const n0 = await itensDoRoteiro()
                await tecla(j, "Enter", mods)
                await esperar(1500)
                const rotulo = `F ${s} "${t}"${antesDoEnter ? " + ↓" : ""} + ${mods.ctrl ? "Ctrl+" : ""}Enter (${nomeTecla})`
                ok(`${rotulo}: roteiro igual`, (await itensDoRoteiro()) === n0, `${n0} -> ${await itensDoRoteiro()}`)
                ok(`${rotulo}: nada no ar`, !(await noAr()))
                if (vira) ok(`${rotulo}: so escolheu (campo "${vira}"), sem linha de recusa`, (await campo()) === vira && (await recusa()) === null, JSON.stringify([await campo(), await recusa()]))
                else {
                    ok(`${rotulo}: sem linhas antes do Enter`, linhasAntes.length === 0, JSON.stringify(linhasAntes))
                    const r = await recusa()
                    ok(`${rotulo}: linha .recusa laranja depois ("Nada foi enviado")`, !!r && /Nada foi enviado/.test(r) && (await listaVisivel()), r)
                    await tecla(j, "ArrowLeft")
                    await esperar(200)
                    ok(`${rotulo}: a recusa some na proxima tecla`, (await recusa()) === null, await recusa())
                }
            }

        // N: "ma 5" + Enter + Enter: o 1o so escolhe (Mateus 5), o 2o poe no roteiro (seletor do bloco)
        await limparSaidas()
        await focarCampo()
        await digitar("ma 5")
        await esperar(1200)
        const nN = await itensDoRoteiro()
        await tecla(j, "Enter", teclaDoRoteiro)
        await esperar(1500)
        ok(`N ${s} 1o Enter so escolhe: campo 'Mateus 5', roteiro igual`, (await campo()) === "Mateus 5" && (await itensDoRoteiro()) === nN, JSON.stringify([await campo(), await itensDoRoteiro()]))
        await tecla(j, "Enter", teclaDoRoteiro)
        const selN = await esperarAte(() => j.ev(`return !!document.querySelector("[data-acao=lista-de-blocos]")`), 4000)
        if (selN) {
            if (!(await j.ev(`return !!document.querySelector("[data-acao=lista-de-blocos] .sel")`))) await tecla(j, "ArrowDown")
            await tecla(j, "Enter")
        }
        ok(`N ${s} 2o Enter: o seletor abre e Mateus 5 entra no roteiro`, selN && (await esperarAte(async () => (await itensDoRoteiro()) === nN + 1, 8000)), `${nN} -> ${await itensDoRoteiro()}`)

        // I: resolvido e aberto: a tecla do roteiro poe JÓ 3:16 no roteiro (nomeSempre); a tecla do ar manda Jó 3:16 ao ar
        await limparSaidas()
        await focarCampo()
        await digitar("jo 3 16")
        await esperar(1500)
        await j.ev(`window.__t38ids=(get(S.projects)[get(S.activeProject)]?.shows||[]).map(x=>x.id); return 1`)
        const n0 = await itensDoRoteiro()
        await tecla(j, "Enter", teclaDoRoteiro)
        // o Enter do roteiro abre o seletor "Adicionar em qual bloco?"; sem nada marcado, ↓ marca o primeiro e Enter escolhe
        const seletor = await esperarAte(() => j.ev(`return !!document.querySelector("[data-acao=lista-de-blocos]")`), 4000)
        ok(`I ${s} "jo 3 16" + ${teclaDoRoteiro.ctrl ? "Ctrl+" : ""}Enter: o seletor do bloco abre`, seletor)
        if (seletor) {
            if (!(await j.ev(`return !!document.querySelector("[data-acao=lista-de-blocos] .sel")`))) await tecla(j, "ArrowDown")
            await tecla(j, "Enter")
        }
        const entrou = await esperarAte(async () => (await itensDoRoteiro()) === n0 + 1, 8000)
        ok(`I ${s} "jo 3 16" + ${teclaDoRoteiro.ctrl ? "Ctrl+" : ""}Enter: entrou um item no roteiro`, entrou, `${n0} -> ${await itensDoRoteiro()}`)
        const ultimo = JSON.parse(await ultimoDoRoteiro())
        const ehJo316 = (Number(ultimo.livro) === 18 && String(ultimo.cap) === "3" && JSON.stringify(ultimo.vers).includes("16")) || /Jó 3:16/.test(ultimo.nome)
        ok(`I ${s} o item novo e Jó 3:16`, entrou && ehJo316, JSON.stringify(ultimo))
        ok(`I ${s} roteiro: nada no ar`, !(await noAr()))
        // J: Enter aceito fecha a lista (o foco fica no campo); digitar reabre
        await esperar(500)
        if (!(await focoNoCampo())) await j.ev(`document.querySelector("input.drawer_search")?.focus(); return 1`)
        ok(`J ${s} Enter aceito: a lista fechou`, !(await listaVisivel()), JSON.stringify(await opcoes()))
        await tecla(j, "Backspace")
        await digitar("6")
        await esperar(600)
        ok(`J ${s} digitar reabre a lista`, await listaVisivel(), JSON.stringify(await opcoes()))

        await limparSaidas()
        await focarCampo()
        await digitar("jo 3 16")
        await esperar(1500)
        await tecla(j, "Enter", teclaDoAr)
        const foi = await esperarAte(noAr, 4000)
        ok(`I ${s} "jo 3 16" + ${teclaDoAr.ctrl ? "Ctrl+" : ""}Enter: no ar`, foi)
        ok(`I ${s} no ar: a seleção mandada é Jó 3:16`, (await referencia()) === "18|3|16", await referencia())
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
