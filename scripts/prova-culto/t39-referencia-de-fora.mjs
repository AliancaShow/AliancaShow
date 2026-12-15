// Leva K (CORRECOES-K-desenho-v2, A7): a referencia biblica que vem de FORA (API start_scripture, Companion, celular, importacao do Planning
// Center) passa pela conta do painel (gancho resolverReferenciaBiblica), nunca pelo bookSearch. Contra o Show de dev (CDP), perfil de prova
// com a NVI inteira. Prova o `startScripture` e o `generateScriptureShowFromReference` importados pela CDP (como o t12), nao o REST.
// André 15/dez: "jo" e Jó em todo lugar (nomeSempre); capitulo sem versiculo de fora e recusado.
//   FS_PERFIL_DIR=... FS_CDP_PORTA=... node scripts/prova-culto/t39-referencia-de-fora.mjs
import { abrir, clicarEm, esperar, localizar, perfilDaProva } from "./lib.mjs"

perfilDaProva()
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)

const noAr = () => j.ev(`return Object.values(get(S.outputs)).filter(o=>!o.stageOutput).some(o=>!!o.out?.slide)`)
const textoNoAr = () => j.ev(`return JSON.stringify(Object.values(get(S.outputs)).filter(o=>!o.stageOutput).map(o=>o.out?.slide||null))`)
const limpar = () => j.ev(`S.outLocked.set(false); S.outputs.update(a=>{Object.values(a).forEach(o=>{o.out={}});return a}); await esp(400); return 1`)
const referencia = () => j.ev(`const r=get(S.activeScripture)?.reference; return r ? [r.book, (r.chapters||[]).join(","), (r.verses?.[0]||[]).join(",")].join("|") : ""`)
// os avisos (newToast grava em toastMessages) e as escritas nos outputs, contados desde a ultima marca
await j.ev(`window.__t39 = { toasts: [], escritas: 0 }
S.toastMessages.subscribe(v => { for (const m of v || []) if (!window.__t39.toasts.includes(m)) window.__t39.toasts.push(m) })
S.outputs.subscribe(() => window.__t39.escritas++)
return 1`)
const marca = () => j.ev(`window.__t39.toasts = []; S.toastMessages.set([]); window.__t39.escritas = 0; return 1`)
const lidos = () => j.ev(`return JSON.stringify(window.__t39)`).then(JSON.parse)

async function abrirBiblia() {
    const a = await localizar(j, `document.querySelector('[data-acao=biblioteca-abas] [data-aba=scripture]')`)
    ok("a Biblia existe na barra", a.ok, a.motivo)
    if (a.ok) await clicarEm(j, a.x, a.y)
    for (let t = 0; t < 20 && !(await j.ev(`return !!document.querySelector('[data-regiao=biblioteca] .books span')`)); t++) await esperar(500)
}
const api = (ref, id = "nvi") => j.ev(`const A=await import(U("components/actions/apiHelper")); await A.startScripture({ id: ${JSON.stringify(id)}, reference: ${JSON.stringify(ref)} }); await esp(2500); return 1`)

try {
    await j.ev(`MODO("culto"); await esp(600); return 1`)
    await limpar()
    await abrirBiblia()
    const biblia = await j.ev(`return get(S.drawerTabsData).scripture?.activeSubTab || ""`)
    ok("a gaveta tem a NVI aberta", biblia === "nvi", biblia)

    // 1. resolvidas vao ao ar com o CONTEUDO certo (o defeito real era o livro trocado)
    await limpar()
    await marca()
    await api("joao 3 16")
    ok('"joao 3 16": no ar', await noAr())
    ok('"joao 3 16": a selecao e João 3:16 (43)', (await referencia()) === "43|3|16", await referencia())
    ok('"joao 3 16": o texto no ar e João 3:16 (NVI: "amou o mundo")', /amou o mundo/.test(await textoNoAr()), (await textoNoAr()).slice(0, 200))
    ok('"joao 3 16": nenhum aviso', (await lidos()).toasts.length === 0, JSON.stringify((await lidos()).toasts))

    await limpar()
    await marca()
    await api("jo 3 16")
    ok('"jo 3 16" (nomeSempre): no ar como Jó 3:16 (18)', (await noAr()) && (await referencia()) === "18|3|16", await referencia())
    ok('"jo 3 16": o texto no ar nao e João 3:16', !/amou o mundo/.test(await textoNoAr()))

    // 2. recusas: aviso alto e ZERO escritas nos outputs
    for (const ref of ["ma 5", "jo", "rm 8", "jo 3", "joao 33 16", "joao 3:16; 4:1", "Avisos"]) {
        await limpar()
        await marca()
        await api(ref)
        const l = await lidos()
        ok(`"${ref}": nada no ar e zero escritas nos outputs`, !(await noAr()) && l.escritas === 0, `escritas=${l.escritas}`)
        ok(
            `"${ref}": aviso "Bíblia (pedido de fora): ... Nada foi ao ar."`,
            l.toasts.some((t) => /^Bíblia \(pedido de fora\): .*Nada foi ao ar\.$/.test(t)),
            JSON.stringify(l.toasts)
        )
    }

    // 3. nenhuma Biblia aberta na gaveta / Biblia que nao carrega: aviso, nada no ar
    await limpar()
    // a gaveta reabre a Biblia sozinha quando o activeSubTab some: o vazio e posto e lido na MESMA tarefa (o resolve le o store antes do 1o await)
    await marca()
    const semBiblia = await j.ev(`const B=await import(U("components/drawer/bible/scripture")); const antes=get(S.drawerTabsData).scripture?.activeSubTab
S.drawerTabsData.update(a=>({...a, scripture:{...(a.scripture||{}), activeSubTab:""}}))
const p=B.resolveScriptureReference("joao 3 16")
S.drawerTabsData.update(a=>({...a, scripture:{...(a.scripture||{}), activeSubTab:antes}}))
return (await p) === null`)
    let l = await lidos()
    ok("sem Biblia aberta: recusa com aviso e nada no ar", semBiblia && !(await noAr()) && l.escritas === 0 && l.toasts.some((t) => /nenhuma Bíblia aberta/.test(t)), JSON.stringify(l))
    await limpar()
    await marca()
    await api("joao 3 16", "nao-existe")
    l = await lidos()
    ok("Biblia que nao carrega: aviso e nada no ar", !(await noAr()) && l.escritas === 0 && l.toasts.some((t) => /não carregou/.test(t)), JSON.stringify(l))

    // 4. importacao (Planning Center): nada vai ao ar, entao TODO motivo fica quieto na hora; no fim, UM aviso resumido, so com o que parecia
    // referencia e nao virou Bíblia. "Salmos 23" (capitulo sem versiculo) continua virando o show do capitulo
    await limpar()
    await marca()
    const gerar = (t) => j.ev(`const B=await import(U("components/drawer/bible/scripture")); const r=await B.generateScriptureShowFromReference(${JSON.stringify(t)}); return r ? JSON.stringify(r.slides||{}) : null`)
    const nulos = []
    for (const t of ["Avisos", "Oferta", "Daniel", "ma 5", "joao 33 16"]) if ((await gerar(t)) !== null) nulos.push(t)
    l = await lidos()
    ok('importacao "Avisos", "Oferta", "Daniel", "ma 5", "joao 33 16": nenhum show e nenhum aviso na hora', nulos.length === 0 && l.toasts.length === 0, JSON.stringify({ nulos, t: l.toasts }))
    const show = await gerar("joao 3 16")
    ok('importacao "joao 3 16": o show tem o texto de João 3:16', !!show && show.includes("amou o mundo"))
    const sl = await gerar("Salmos 23")
    ok('importacao "Salmos 23": vira o show do capitulo inteiro (como antes)', !!sl && /pastor/i.test(sl) && sl.length > 1000, String(sl).slice(0, 120))
    await esperar(2200)
    l = await lidos()
    const resumo = l.toasts.filter((t) => /^Importação: /.test(t))
    ok("importacao: UM aviso resumido no fim, com ma 5 e joao 33 16 e sem Avisos/Oferta/Daniel", resumo.length === 1 && l.toasts.length === 1 && /2 referências não viraram/.test(resumo[0]) && /ma 5/.test(resumo[0]) && /joao 33 16/.test(resumo[0]) && !/Avisos|Oferta|Daniel/.test(resumo[0]), JSON.stringify(l.toasts))
    // so nome de show, nenhuma referencia: nenhum aviso nem no fim
    await marca()
    for (const t of ["Avisos", "Daniel", "Rute"]) await gerar(t)
    await esperar(2200)
    l = await lidos()
    ok("importacao so com nomes (Avisos, Daniel, Rute): nenhum aviso nem no fim", l.toasts.length === 0, JSON.stringify(l.toasts))
    ok("importacao: nada no ar", !(await noAr()))
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    await limpar().catch(() => {})
    await j.ev(`S.toastMessages.set([]); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT39: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT39: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
