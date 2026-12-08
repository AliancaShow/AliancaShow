// Leva G (G7a): Duplicar e Apagar no botao direito do modelo (Editar > Modelos). Menu proprio (sem o .contextMenu do FreeShow).
// Contra o Show de dev (CDP), perfil de prova (FS_PERFIL_DIR=C:/prova-perfil), 1920x1080. Cliques e teclas REAIS, sem force.
//   node scripts/prova-culto/t34-modelos.mjs
//   A  botao direito abre o menu proprio (Duplicar, Apagar…), dentro da janela e com o foco; sem o menu do FreeShow e sem apagar direto
//   B  Esc fecha o menu e o modelo aberto no editor continua aberto
//   C  Duplicar cria "X (cópia)" na mesma categoria, sem isDefault/modified, e abre a copia; Ctrl+Z tira a copia
//   D  Apagar… num modelo em uso mostra "Em uso"; clique fora fecha o menu
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal", { buffer: true })
await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await esperar(600)
const dados = await j.ev(`return get(S.showsPath) || ""`)
if (/[\\/](documents|documentos)[\\/]aliancashow/i.test(dados)) throw new Error("recusado: pasta de shows real: " + dados)

const clicar = async (nome, expr) => {
    const l = await localizar(j, expr)
    ok("clique: " + nome, l.ok, l.motivo)
    if (l.ok) await clicarEm(j, l.x, l.y)
    await esperar(400)
    return l
}
async function direito(expr) {
    const l = await localizar(j, expr)
    ok("botao direito: achou o alvo", l.ok, l.motivo)
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: l.x, y: l.y })
    await j.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x: l.x, y: l.y, button: "right", clickCount: 1 })
    await j.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: l.x, y: l.y, button: "right", clickCount: 1 })
    await esperar(400)
}
const existe = (id) => j.ev(`return !!get(S.templates)[${JSON.stringify(id)}]`)
const cartao = (id) => `document.querySelector('[data-modelo="${id}"]')`
const menuAberto = () => j.ev(`return !!document.querySelector('[data-acao="modelo-menu"]')`)
let novo = ""
let copia = ""
let biblia = null

try {
    await j.ev(`const E=await import(U("utils/aliancaEditarEstado")); MODO("preparar"); await esp(600); E.modoDoEditar.set("modelos"); E.categoriaDosModelos.set("todos"); await esp(800); return 1`)
    ok("lista de modelos aberta", await j.ev(`return !!document.querySelector('[data-acao="modelos-grade"]')`))

    // um modelo so do teste, numa categoria que existe
    const antes = await j.ev(`return Object.keys(get(S.templates))`)
    await clicar("＋ Modelo", `document.querySelector('[data-acao="modelos-novo"]')`)
    await esperar(600)
    novo = await j.ev(`const a=${JSON.stringify(antes)}; return Object.keys(get(S.templates)).find(k=>!a.includes(k))||""`)
    const cat = await j.ev(`const c=Object.keys(get(S.templateCategories)||{})[0]||null; S.templates.update(a=>{a[${JSON.stringify(novo)}]={...a[${JSON.stringify(novo)}], name:"T34 Modelo", category:c, isDefault:true, modified:123}; return a}); await esp(400); return c`)
    ok("preparo: modelo de teste aberto", !!novo && (await j.ev(`return get(S.activeEdit).id`)) === novo, novo)

    // ---------- A
    await direito(cartao(novo))
    const a = JSON.parse(await j.ev(`const m=document.querySelector('[data-acao="modelo-menu"]'); const r=m?.getBoundingClientRect(); return JSON.stringify({menu:!!m, itens:m?.innerText.split(String.fromCharCode(10)).map(s=>s.trim()).filter(Boolean)||[], dentro:!!r && r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight, foco:!!m && document.activeElement===m, freeshow:!!document.querySelector('.contextMenu'), confirma:!!document.querySelector('[data-acao="modelo-apagar-confirma"]')})`))
    ok("A botao direito abre o menu proprio com Duplicar e Apagar…", a.menu && a.itens.includes("Duplicar") && a.itens.includes("Apagar…"), JSON.stringify(a))
    ok("A sem o menu do FreeShow e sem pedir para apagar direto", !a.freeshow && !a.confirma)
    ok("A o menu fica dentro da janela e tem o foco", a.dentro && a.foco)

    // ---------- B
    await tecla(j, "Escape")
    await esperar(400)
    ok("B Esc fecha o menu", !(await menuAberto()))
    ok("B o modelo continua aberto no editor", (await j.ev(`return get(S.activeEdit).id||""`)) === novo)

    // ---------- C
    await direito(cartao(novo))
    const antes2 = await j.ev(`return Object.keys(get(S.templates))`)
    await clicar("Duplicar", `document.querySelector('[data-acao="modelo-menu-duplicar"]')`)
    await esperar(600)
    copia = await j.ev(`const a=${JSON.stringify(antes2)}; return Object.keys(get(S.templates)).find(k=>!a.includes(k))||""`)
    const c = JSON.parse(await j.ev(`const t=get(S.templates)[${JSON.stringify(copia)}]||{}; const o=get(S.templates)[${JSON.stringify(novo)}]||{}; return JSON.stringify({nome:t.name, cat:t.category??null, isDefault:"isDefault" in t, modified:t.modified===123, itens:JSON.stringify(t.items)===JSON.stringify(o.items), aberto:get(S.activeEdit).id, menu:!!document.querySelector('[data-acao="modelo-menu"]'), cartao:!!document.querySelector('[data-modelo="'+${JSON.stringify(copia)}+'"]')})`))
    ok("C Duplicar cria 'T34 Modelo (cópia)' na mesma categoria", !!copia && c.nome === "T34 Modelo (cópia)" && c.cat === cat && c.itens, JSON.stringify(c))
    ok("C a copia sem isDefault e sem o modified do original", !c.isDefault && !c.modified)
    ok("C a copia abre no editor e aparece na lista; o menu fecha", c.aberto === copia && c.cartao && !c.menu)
    await j.ev(`document.activeElement?.blur?.(); return 1`)
    await tecla(j, "z", { ctrl: true })
    await esperar(700)
    ok("C Ctrl+Z tira a copia", !(await existe(copia)) && (await existe(novo)))

    // ---------- D (o perfil de prova so mostra o modelo do teste: ele vira o modelo padrao da Biblia so durante o teste)
    biblia = await j.ev(`const s=get(S.scriptureSettings)||{}; S.scriptureSettings.update(x=>({...x, template:${JSON.stringify(novo)}})); await esp(300); return {antes: s.template ?? null}`)
    const emUso = novo
    if (emUso) {
        await direito(cartao(emUso))
        await clicar("Apagar… (menu)", `document.querySelector('[data-acao="modelo-menu-apagar"]')`)
        const txt = await j.ev(`const e=document.querySelector('[data-acao="modelo-em-uso"]'); return e?e.innerText.split(String.fromCharCode(10)).join(" "):""`)
        ok("D Apagar… num modelo em uso diz onde e nao apaga", /Em uso:/.test(txt) && (await existe(emUso)), txt)
        await clicar("Ok", `document.querySelector('[data-acao="modelo-em-uso"] .nao')`)
    }
    await direito(cartao(novo))
    ok("D menu aberto de novo", await menuAberto())
    await clicar("fora do menu (busca)", `document.querySelector('[data-acao="modelos-busca"]')`)
    ok("D clique fora fecha o menu", !(await menuAberto()))
} catch (e) {
    ok("sem excecao", false, String(e?.stack || e))
} finally {
    if (biblia) await j.ev(`S.scriptureSettings.update(x=>{const y={...x}; if(${JSON.stringify(biblia.antes)}===null) delete y.template; else y.template=${JSON.stringify(biblia.antes)}; return y}); return 1`).catch(() => {})
    for (const id of [copia, novo].filter(Boolean)) await j.ev(`S.templates.update(a=>{delete a[${JSON.stringify(id)}]; return a}); return 1`).catch(() => {})
    await j.ev(`const E=await import(U("utils/aliancaEditarEstado")); E.modoDoEditar.set("slides"); S.activeEdit.set({items:[]}); MODO("culto"); return 1`).catch(() => {})
    await j.enviar("Emulation.clearDeviceMetricsOverride", {}).catch(() => {})
    console.log(falhas.length ? `\nT34: ${falhas.length} FALHA(S): ${falhas.join(" | ")}` : "\nT34: tudo ok")
    process.exit(falhas.length ? 1 : 0)
}
