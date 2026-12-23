// Recados (leva 44): dois botoes na coluna No ar, "Chamadas" e "Mensagem ao palco"; cada um abre uma janelinha que NAO empurra nada. O que esta no
// ar toma o lugar do proprio botao (pilula com tempo e Tirar/Limpar). Contra o Show de dev (CDP), perfil de teste. Cliques REAIS, nunca force.
//   node scripts/prova-culto/t18-recados.mjs
//   A  nada aberto: dois botoes, nenhuma janelinha visivel
//   B  Chamadas abre, nada na coluna se mexe; Esc fecha e NAO limpa o telao
//   C  Mensagem ao palco: o texto digitado sobrevive a fechar e abrir; com o cursor no campo o 1o Esc nao limpa o telao
//   D  chamada no ar: o botao vira pilula com Tirar, em todas as saidas
//   E  mensagem viva no palco: pilula com contagem; clicar no nome abre a janelinha do palco
//   G  limpeza: nada no ar
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(500)
const clicar = async (nome, expr) => {
    const l = await localizar(j, expr)
    ok("clique: " + nome, l.ok, l.motivo)
    if (l.ok) await clicarEm(j, l.x, l.y)
    await esperar(350)
    return l.ok
}
const sel = (s) => `document.querySelector(${JSON.stringify(s)})`
const visivel = (s) => j.ev(`const e=document.querySelector(${JSON.stringify(s)}); return !!e && e.getClientRects().length>0`)
const lugares = () => j.ev(`return JSON.stringify(["tela-principal","camadas","recados"].map(a=>Math.round(document.querySelector('[data-acao="'+a+'"]')?.getBoundingClientRect().top??-1)).concat(Math.round(document.querySelector('[data-regiao-filho="chat"]')?.getBoundingClientRect().top??-1)))`)
const noAr = (id) => j.ev(`return Object.values(get(S.outputs)).filter(x=>(x.out?.overlays||[]).includes(${JSON.stringify(id)})).length`)
const slideNoAr = () => j.ev(`return Object.values(get(S.outputs)).some(o=>!o.stageOutput && o.out?.slide)`)
const CAMPO = '[data-acao="mensagem-palco"]'

try {
    await j.ev(`S.activePopup.set(null); MODO("culto"); await esp(600); const b=document.querySelectorAll('[data-acao="lista-roteiro"] .item[data-show]')[0]; b?.click(); await esp(900); return 1`)
    await clicar("primeiro slide no ar", `document.querySelectorAll('#showArea .slide')[0]`)
    ok("ha um slide no ar para provar o Esc", await slideNoAr())

    // A
    ok("A dois botoes e nenhuma janelinha aberta", (await visivel('[data-acao="abrir-chamadas"]')) && (await visivel('[data-acao="abrir-palco"]')) && !(await visivel('[data-acao="janela-chamadas"]')) && !(await visivel('[data-acao="janela-palco"]')))
    const l0 = await lugares()

    // B
    await clicar("Chamadas", sel('[data-acao="abrir-chamadas"]'))
    ok("B a janelinha abre com as chamadas", (await visivel('[data-acao="janela-chamadas"]')) && (await visivel('[data-acao="chip-chamada"]')))
    ok("B nada na coluna se mexeu", (await lugares()) === l0, `${l0} -> ${await lugares()}`)
    await tecla(j, "Escape")
    await esperar(350)
    ok("B Esc fecha e NAO limpa o telao", !(await visivel('[data-acao="janela-chamadas"]')) && (await slideNoAr()))

    // C
    await clicar("Mensagem ao palco", sel('[data-acao="abrir-palco"]'))
    await clicar("campo da mensagem", sel(CAMPO))
    await j.enviar("Input.insertText", { text: "Teste t18" })
    await esperar(200)
    await tecla(j, "Escape")
    await esperar(350)
    ok("C Esc com o cursor no campo NAO limpa o telao", await slideNoAr())
    if (await visivel('[data-acao="janela-palco"]')) await tecla(j, "Escape")
    await esperar(300)
    ok("C fechada, e o telao segue no ar", !(await visivel('[data-acao="janela-palco"]')) && (await slideNoAr()))
    await clicar("Mensagem ao palco (de novo)", sel('[data-acao="abrir-palco"]'))
    ok("C o texto digitado sobreviveu", (await j.ev(`return document.querySelector('${CAMPO}').value`)) === "Teste t18")
    await j.ev(`const e=document.querySelector('${CAMPO}'); e.value=""; e.dispatchEvent(new Event("input",{bubbles:true})); return 1`)

    // D: com a do palco aberta, clicar em Chamadas troca de janelinha num clique so
    await clicar("Chamadas (com a do palco aberta)", sel('[data-acao="abrir-chamadas"]'))
    ok("D um clique troca de uma janelinha para a outra", (await visivel('[data-acao="janela-chamadas"]')) && !(await visivel('[data-acao="janela-palco"]')))
    await clicar("chip Kids", `[...document.querySelectorAll('[data-acao="chip-chamada"]')].find(b=>b.textContent.trim()==="Kids")`)
    // cada campo do molde, um por um (o molde do perfil pode ter mais de um; vazio = botao apagado)
    const campos = await j.ev(`return document.querySelectorAll('[data-acao="campo-chamada"]').length`)
    for (let i = 0; i < campos; i++) {
        await clicar("campo " + (i + 1), `document.querySelectorAll('[data-acao="campo-chamada"]')[${i}]`)
        await j.ev(`document.querySelectorAll('[data-acao="campo-chamada"]')[${i}].select(); return 1`)
        await j.enviar("Input.insertText", { text: "18" })
    }
    await esperar(200)
    await clicar("Chamar no telão", sel('[data-acao="chamar"]'))
    await esperar(500)
    const kids = await j.ev(`return Object.keys(get(S.overlays)).find(k=>get(S.overlays)[k].name==="Kids")`)
    ok("D Kids no ar", (await noAr(kids)) > 0)
    const pil = await j.ev(`const p=document.querySelector('[data-acao="pilula-chamadas"]'); return p && p.getClientRects().length ? p.innerText.replace(/\\s+/g," ").trim() : ""`)
    ok("D o botao virou pilula com Tirar", /Kids/.test(pil) && /Tirar/.test(pil), pil)
    ok("D nada se mexeu quando a chamada entrou", (await lugares()) === l0, `${l0} -> ${await lugares()}`)
    await clicar("Tirar", sel('[data-acao="pilula-chamadas-tirar"]'))
    ok("D Tirar tirou de todas as saidas e o botao voltou", (await noAr(kids)) === 0 && (await visivel('[data-acao="abrir-chamadas"]')))

    // E
    await j.ev(`const V=await import(U("utils/aliancaMensagemPalcoVista")); V.mensagemSubstituta.set({id:"t18",texto:"Pastor, 5 min",ate:new Date(Date.now()+125000).toISOString()}); await esp(800); return 1`)
    const pp = await j.ev(`const p=document.querySelector('[data-acao="pilula-palco"]'); return p ? p.innerText.replace(/\\s+/g," ").trim() : ""`)
    ok("E pilula do palco com contagem", /Palco/i.test(pp) && /\d:\d\d/.test(pp) && /Limpar/.test(pp), pp)
    if (await visivel('[data-acao="janela-chamadas"]')) await tecla(j, "Escape")
    await esperar(300)
    await clicar("nome na pilula do palco", sel('[data-acao="pilula-palco"] .nome'))
    ok("E o nome abre a janelinha do palco", await visivel('[data-acao="janela-palco"]'))
} catch (e) {
    ok("sem exceção", false, String(e?.stack || e))
} finally {
    await j
        .ev(
            `const A=await import(U("utils/aliancaChamadas")); const c=get(A.chamadaNoAr); if (c) A.tirarChamada(c.id)
        const V=await import(U("utils/aliancaMensagemPalcoVista")); V.mensagemSubstituta.set(undefined)
        S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); await esp(300); return 1`
        )
        .catch(() => {})
    const sobrou = await j.ev(`const ids=Object.keys(get(S.overlays)).filter(k=>get(S.overlays)[k].aliancaChamada); return Object.values(get(S.outputs)).some(x=>(x.out?.overlays||[]).some(i=>ids.includes(i)))`).catch(() => true)
    ok("G nenhuma chamada no ar no fim", !sobrou)
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT18: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT18: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
