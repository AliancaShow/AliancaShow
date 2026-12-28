// Leva 48 (André, 28/dez): janela aberta com o cursor num campo fecha com UM Esc, e o telao nunca limpa junto. Passa por TODAS as janelas do
// registro que tem campo. SO no perfil de prova.
import { abrir, esperar, perfilDaProva, tecla } from "./lib.mjs"
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
perfilDaProva()
const J = JSON.stringify
const SELECAO = { rename: { id: "show", data: [{ id: "impulso_aos_teus_pes" }] } }
let j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
if (!/prova-perfil/i.test(await j.ev(`return get(S.dataPath) || ""`))) throw new Error("recusado: fora do perfil de prova")
const noAr = () => j.ev(`return get(S.outputs).default?.out?.slide?.index ?? null`)
const porNoAr = () => j.ev(`const O=await import(U("components/helpers/output")); O.setOutput("slide",{id:"impulso_aos_teus_pes",layout:get(S.showsCache).impulso_aos_teus_pes.settings.activeLayout,index:1,line:0}); await esp(200); return 1`)
const aberta = () => j.ev(`return get(S.activePopup)`)
const CAMPO = `[...document.querySelectorAll('.popup input:not([type=checkbox]):not([type=color]):not([type=range]):not([type=file]), .popup textarea')].find(e=>e.getClientRects().length&&!e.disabled)`
// espera a moldura desenhar ESTA janela; se nao vier, uma janela sem os dados dela quebrou a moldura: recarrega antes da proxima
const abrirJanela = (id, dados = {}) => j.ev(`S.selected.set(${J(SELECAO[id] || { id: null, data: [] })}); S.popupData.set(${J(dados)}); S.activePopup.set(${J(id)}); let n=null; for(let i=0;i<30&&!n;i++){await esp(50); n=document.querySelector('.popup [data-popup="${id}"]')} if(!n) return "quebrou"; await esp(180); const c=${CAMPO}; if(!c) return ""; c.focus(); await esp(40); return document.activeElement===c ? "campo" : ""`).catch(() => "quebrou")
const fechar = () => j.ev(`S.activePopup.set(null); S.popupData.set({}); await esp(400); document.activeElement?.blur?.(); return 1`)
const preparar = () => j.ev(`S.activePopup.set(null); MODO("culto"); const {loadShows}=await import(U("components/helpers/setShow")); await loadShows(["impulso_aos_teus_pes"]); S.activeShow.set({id:"impulso_aos_teus_pes",type:"show"}); await esp(900); return 1`)
const recarregar = async () => {
    j = await abrir("principal", { buffer: true })
    await preparar()
    await porNoAr()
}
try {
    await preparar()
    await porNoAr()
    ok("há slide no ar", (await noAr()) === 1)

    const FORA = ["initialize", "cloud_method", "assign_shortcut", "alianca_varias", "alianca_letra"]
    const ids = await j.ev(`return Object.keys((await import(U("utils/popup"))).popups)`)
    const semCampo = []
    const quebradas = []
    let comCampo = 0
    const [parte, partes] = (process.env.T55_PARTE || "1/1").split("/").map(Number) // T55_PARTE=1/2 e 2/2 em dois perfis: metade do tempo
    for (const id of ["alianca_varias", "alianca_letra", ...ids.filter((i) => !FORA.includes(i))].filter((_, i) => i % partes === parte - 1)) {
        const r = await abrirJanela(id)
        if (r !== "campo") {
            ;(r ? quebradas : semCampo).push(id)
            if (r) await recarregar()
            else await fechar()
            continue
        }
        comCampo++
        await tecla(j, "Escape")
        await esperar(120)
        const depois = await aberta()
        ok(`${id}: um Esc fecha com o cursor no campo`, depois === null, String(depois))
        ok(`${id}: o telão ficou`, (await noAr()) === 1)
        await esperar(620)
    }
    console.log(`janelas com campo: ${comCampo}; sem campo: ${semCampo.join(", ")}; não abrem sem dados: ${quebradas.join(", ")}`)
    ok("a varredura achou janelas com campo", comCampo >= 15 / partes, String(comCampo))

    // Esc repetido, bem rapido: fecha a janela e para ai
    await abrirJanela("alianca_letra")
    for (let i = 0; i < 4; i++) (await tecla(j, "Escape"), await esperar(110))
    ok("4 Esc seguidos: a janela fechou", (await aberta()) === null)
    ok("4 Esc seguidos: o telão ficou", (await noAr()) === 1)
    await esperar(800)

    // o texto digitado nao se perde
    await abrirJanela("alianca_letra")
    await j.ev(`const c=document.querySelector('.popup textarea'); c.focus(); c.select(); return 1`)
    await j.enviar("Input.insertText", { text: "Linha do teste\nSegunda linha" })
    await esperar(200)
    await tecla(j, "Escape")
    await esperar(500)
    ok("Colar letra: fechou", (await aberta()) === null)
    await abrirJanela("alianca_letra")
    ok("Colar letra: reabre com o texto digitado", (await j.ev(`return document.querySelector('.popup textarea')?.value`)) === "Linha do teste\nSegunda linha")
    await fechar()
    await esperar(800)

    // lista aberta dentro da janela: o 1o Esc fecha a lista, o 2o (rapido) fecha a janela
    let achou = ""
    for (const id of ["variable", "timer", "transition", "translate"]) {
        await abrirJanela(id)
        if (await j.ev(`const d=[...document.querySelectorAll('.popup .dropdown-trigger[tabindex="0"]')].find(e=>e.getClientRects().length); if(!d) return false; d.focus(); d.click(); await esp(200); return d.getAttribute("aria-expanded")==="true"`)) {
            achou = id
            break
        }
        await fechar()
    }
    ok("achou janela com lista de escolha", !!achou, achou)
    if (achou) {
        await tecla(j, "Escape")
        await esperar(200)
        ok("lista aberta: o 1º Esc fecha só a lista", (await aberta()) === achou && (await j.ev(`return !document.querySelector('.popup [aria-expanded="true"]')`)))
        await tecla(j, "Escape")
        await esperar(200)
        ok("lista aberta: o 2º Esc, rápido, fecha a janela", (await aberta()) === null)
        ok("lista aberta: o telão ficou", (await noAr()) === 1)
    }
    // seletor de cor aberto dentro da janela
    await esperar(800)
    await abrirJanela("color_gradient")
    const cor = await j.ev(`const c=[...document.querySelectorAll('.popup .color-display')][0]; if(!c) return "sem campo de cor"; c.click(); await esp(300); const p=document.querySelector('.popup .pickerContent'); if(!p) return "não abriu"; (p.querySelector('[tabindex="0"]')||c).focus(); return "aberto"`)
    ok("seletor de cor abriu", cor === "aberto", cor)
    await tecla(j, "Escape")
    await esperar(250)
    ok("cor aberta: o 1º Esc fecha só o seletor", (await aberta()) === "color_gradient" && !(await j.ev(`return !!document.querySelector('.popup .pickerContent')`)))
    await tecla(j, "Escape")
    await esperar(250)
    ok("cor aberta: o 2º Esc fecha a janela", (await aberta()) === null)
    ok("cor aberta: o telão ficou", (await noAr()) === 1)

    await esperar(900)
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "Escape")
    await esperar(400)
    ok("sem janela, passada a espera, o Esc limpa o telão como sempre", (await noAr()) === null)
} finally {
    await fechar().catch(() => {})
    await j.ev(`S.outputs.update(a=>{a.default.out={};return a}); return 1`).catch(() => {})
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S)` : "\nTUDO OK")
process.exit(falhas.length ? 1 : 0)
