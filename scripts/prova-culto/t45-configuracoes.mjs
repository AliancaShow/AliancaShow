// Leva 44: Configuracoes (cinco secoes, sem Salvar nem Descartar). Cliques e teclas REAIS contra o Show de dev, num PERFIL DE TESTE.
//   node scripts/prova-culto/t45-configuracoes.mjs <pasta-de-prints>
//   A  abrir a pagina e passar por todas as secoes nao grava nada
//   B  cada controle grava na hora, "Voltar como estava" aparece e devolve EXATAMENTE o que era
//   C  Visual e som: idem, pelo aplicador e pela grade; "personalizado" nao se muda na grade
//   D  bloco Saida travado com a tela no ar; Destravar vale so para esta visita; Voltar nao mexe na travada
//   E  busca abre o ajuste; Esc limpa, depois fecha; X volta a Mostrar; o telao nao perde o slide
//   F  as abas antigas (settingsTab) caem na secao certa; o perfil que esconde uma aba esconde os ajustes dela
//   G  janelinhas: visuais, galeria, mapa de som, mapa dos monitores, tamanho, listas
//   Nao liga servidores de rede (RemoteShow etc.): abririam portas neste computador.
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, clicarEm, esperar, localizar, tecla } from "./lib.mjs"

const pasta = process.argv[2] || "prints-config"
mkdirSync(pasta, { recursive: true })
const falhas = []
const ok = (n, c, x = "") => (console.log(`${c ? "ok   " : "FALHA"} ${n}${x && !c ? " :: " + x : ""}`), c || falhas.push(n))
const j = await abrir("principal")
const dom = (e) => j.ev(`return ${e}`)
const q = (s) => `document.querySelector(${JSON.stringify(s)})`
const a = (s) => q(`[data-acao="${s}"]`)
async function clique(expr) {
    const p = await localizar(j, expr)
    if (!p.ok) throw new Error("alvo nao clicavel: " + p.motivo + " :: " + expr)
    await clicarEm(j, p.x, p.y)
    await esperar(260)
}
async function print(n) {
    await esperar(500)
    const d = await j.enviar("Page.captureScreenshot", { format: "png" })
    writeFileSync(join(pasta, n + ".png"), Buffer.from(d.result.data, "base64"))
}
const LOJAS = ["outputs", "styles", "special", "audioRouting", "audioChannelsData", "obsData", "companion", "disabledServers", "ports", "serverData", "transitionData", "profiles", "language", "timeFormat", "labelsDisabled", "fullColors", "autosave", "autoOutput", "templates", "stageShows", "overlays"]
const VER = `JSON.stringify(Object.fromEntries(${JSON.stringify(LOJAS)}.map(k=>[k,get(S[k])??null])))`
const ler = async () => JSON.parse(await dom(VER))
// ordem das chaves e `undefined` nao contam; marcas de hora internas tambem nao
// a ordem das ligacoes do som nao conta
const lista = (v) => (v[0]?.from && v[0]?.to ? [...v].sort((x, y) => (x.from + x.to < y.from + y.to ? -1 : 1)) : v)
const norma = (v) =>
    Array.isArray(v)
        ? lista(v).map(norma)
        : v && typeof v === "object"
          ? Object.fromEntries(
                Object.keys(v)
                    .filter((k) => v[k] !== undefined && v[k] !== null)
                    .sort()
                    .map((k) => [k, norma(v[k])])
            )
          : v
function dif(x, y, c = "", r = []) {
    if (JSON.stringify(norma(x)) === JSON.stringify(norma(y))) return r
    if (!x || !y || typeof x !== "object" || typeof y !== "object") return (r.push(`${c}: ${JSON.stringify(x)} -> ${JSON.stringify(y)}`), r)
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) dif(x[k], y[k], c + "/" + k, r)
    return r
}
/** abre o "Ajustar" da linha, se ela ja nao abriu sozinha ao ligar */
const abrirMais = async (ac) => (await dom(`${a(ac)}?.getAttribute("aria-expanded")==="true"`)) || (await clique(a(ac)))
const secao = (s) => clique(q(`[data-acao="config-lista"] [data-secao="${s}"]`))
const abrirPagina = () => j.ev(`S.activePopup.set(null); T.trocarTela("show","segmentado"); await esp(500); T.trocarTela("settings","menu-app"); await esp(900); return 1`)
const tela = (id) => clique(q(`[data-acao="saidas-abas"] [data-saida="${id}"]`))
const voltar = () => clique(a("pagina-voltar"))

/** mexe, confere que gravou e que o botao apareceu, volta e confere que ficou igual */
async function prova(nome, mexer, esperado) {
    const antes = await ler()
    await mexer()
    await esperar(350)
    const depois = await ler()
    const d = dif(antes, depois)
    ok(`B ${nome}: grava na hora`, d.length > 0 && (!esperado || d.some((x) => x.includes(esperado))), d.join(" | ").slice(0, 300) || "nada mudou")
    const tem = await dom(`!!${a("pagina-voltar")}`)
    ok(`B ${nome}: aparece Voltar como estava`, tem)
    if (tem) await voltar()
    await esperar(350)
    const fim = dif(antes, await ler())
    ok(`B ${nome}: volta igual`, fim.length === 0 && !(await dom(`!!${a("pagina-voltar")}`)), fim.join(" | ").slice(0, 300) || "o botao continua")
}
const chave = (acao) => () => clique(`${a(acao)}`)
/** <select> nativo: a lista aberta e do sistema e trava o CDP; confere que ele recebe o clique, foca e troca com o evento que o navegador daria */
const escolha = (acao, valor) => async () => {
    const p = await localizar(j, a(acao))
    if (!p.ok) throw new Error("select nao clicavel: " + p.motivo + " :: " + acao)
    await j.ev(`const e=${a(acao)}; const v=${JSON.stringify(valor ?? null)}; e.focus(); e.value = v ?? [...e.options].find(o=>o.value!==e.value&&!o.disabled&&o.value!=="outra").value; e.dispatchEvent(new Event("change",{bubbles:true})); return 1`)
}
const campo = (acao, valor) => async () => {
    await clique(a(acao))
    await j.ev(`${a(acao)}.select(); return 1`)
    await j.enviar("Input.insertText", { text: String(valor) })
    await tecla(j, "Enter")
}

const original = await ler()
const inicio = await j.ev(`return {tela:get(S.currentOutputSettings), aba:get(S.settingsTab), perfil:get(S.activeProfile)}`)
try {
    await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
    // saida de teste desligada: rede e placa se mexem nela, nunca numa tela de verdade
    await j.ev(`S.outputs.update(o=>{ o.t45={id:"t45",name:"Tela de teste",enabled:false,active:false,style:"",color:"#888888",bounds:{x:0,y:0,width:640,height:360},screen:null,invisible:true,ndi:false}; return o}); await esp(300); return 1`)
    await abrirPagina()

    // ---------- A
    let antes = await ler()
    for (const s of ["telas", "audio", "conexoes", "preferencias", "sistema"]) {
        await secao(s)
        await esperar(500)
        ok(`A ${s} abre`, await dom(`${q('[data-acao="config-painel"] main')}.dataset.secao==="${s}" && ${q('[data-acao="pagina-cabecalho"] h1')}.innerText.length>3`))
        await print("a-" + s)
    }
    await secao("telas")
    for (const id of Object.keys(antes.outputs)) await tela(id)
    await esperar(500)
    let d = dif(antes, await ler())
    ok("A abrir tudo nao grava nada", d.length === 0 && !(await dom(`!!${a("pagina-voltar")}`)), d.join(" | ").slice(0, 400))
    ok("A sem Salvar nem Descartar", await dom(`!${a("pagina-salvar")} && !${a("pagina-descartar")}`))

    // ---------- B: telas (com tudo destravado: nada no ar no perfil de teste)
    const idDe = Object.keys(antes.outputs).find((k) => k !== "t45" && !antes.outputs[k].stageOutput && antes.outputs[k].enabled && !antes.outputs[k].invisible) || Object.keys(antes.outputs).find((k) => k !== "t45" && !antes.outputs[k].stageOutput && antes.outputs[k].enabled)
    await j.ev(`const o=await import(U("components/helpers/output")); o.clearAll?.(); await esp(300); return 1`).catch(() => {})
    await tela(idDe)
    await esperar(300)
    if (await dom(`!!${a("saida-destravar")}`)) await clique(a("saida-destravar"))
    for (const c of ["background", "slide", "overlays"]) if (await dom(`!!${a("camada-" + c)}`)) await prova("camada " + c, chave("camada-" + c))
    if (await dom(`!${a("visual-lingua")}.disabled`)) await prova("segunda lingua", chave("visual-lingua"))
    await clique(a("visual-aparencia"))
    await prova("fundo transparente", chave("fundo-transparente"))
    await prova("tirar o fundo com letra", chave("fundo-sem-letra"))
    await prova(
        "nome da tela",
        async () => {
            const e = q('[data-acao="saida-nome"] input')
            await clique(e)
            await j.ev(`${e}.select(); return 1`)
            await j.enviar("Input.insertText", { text: "Nome trocado" })
            await tecla(j, "Enter")
        },
        "/name"
    )
    await prova("proporcao", escolha("tela-proporcao"))
    await prova("tamanho da letra", campo("tela-letra", 130))
    await prova("linhas por vez", escolha("tela-linhas"))
    await prova("fotos e videos", escolha("tela-preencher"))
    await prova("ligar ao abrir", chave("telas-ao-abrir"), "autoOutput")
    await prova("esconder o mouse", chave("telas-cursor"), "hideCursor")
    if (await dom(`!!${a("saida-por-cima")}`)) await prova("sempre por cima", chave("saida-por-cima"), "alwaysOnTop")

    // rede, na tela de teste desligada
    await tela("t45")
    await clique(q('[data-acao="saida-ndi"] .chave'))
    ok("B ligar a NDI grava, e nao entra no Voltar (ligar e desligar rede nao volta)", (await dom(`get(S.outputs).t45.ndi===true`)) && !(await dom(`!!${a("pagina-voltar")}`)))
    await abrirMais("saida-ndi-mais")
    await print("b-ndi")
    await prova("NDI nome", campo("ndi-nome", "T45"))
    await clique(a("ndi-transparente"))
    ok("B NDI transparente grava, e nao entra no Voltar (desfazer recriaria a janela da saida)", (await dom(`get(S.outputs).t45.transparent===true`)) && !(await dom(`!!${a("pagina-voltar")}`)))
    await clique(q('[data-acao="saida-ndi"] .chave'))
    ok("B desligar a NDI numa tela desligada nao pergunta", !(await dom(`!!${a("saida-desligar-confirma")}`)))
    await abrirMais("saida-rede-mais")
    ok("B abrir a Transmissao nao grava", !(await dom(`!!get(S.outputs).t45.rtmp || !!get(S.outputs).t45.webrtc`)))
    await clique(q('[data-acao="saida-rtmp"] .chave'))
    ok("B ligar a transmissao cria um destino", (await dom(`get(S.outputs).t45.rtmpData?.destinations?.length`)) === 1)
    await print("b-rtmp")
    await clique(q('[data-acao="saida-rtmp"] .chave'))

    // ---------- C: Visual (pagina reaberta: a foto e nova, o que ficou da rede nao entra)
    await abrirPagina()
    await tela(idDe)
    antes = await ler()
    const outro = await dom(`(get(S.special).aliancaVisuais||[]).find(v=>v.id!==get(S.special).aliancaVisualAtivo)?.id || ""`)
    if (outro) await prova("Visual em uso", escolha("visual-lista", outro), "aliancaVisualAtivo")
    await clique(a("visual-gerir"))
    await print("c-visuais")
    const n = (await ler()).special.aliancaVisuais.length
    await clique(q('[data-acao="cfg-visuais"] [data-acao="visual-duplicar"]'))
    ok("C duplicar visual", (await ler()).special.aliancaVisuais.length === n + 1)
    await tecla(j, "Escape")
    await esperar(300)
    ok("C Esc fecha so a janelinha", (await dom(`!${a("cfg-visuais")}`)) && (await dom(`get(S.activePage)==="settings"`)))
    // criar Visual vale na hora, como criar tela: nao acende o Voltar, e o Voltar de outro ajuste nao o apaga
    ok("C criar visual nao acende o Voltar", !(await dom(`!!${a("pagina-voltar")}`)))
    await clique(a("telas-ao-abrir"))
    await esperar(400)
    ok("C outro ajuste acende o Voltar", await dom(`!!${a("pagina-voltar")}`))
    await voltar()
    await esperar(300)
    d = dif(antes, await ler())
    ok("C o Voltar desfaz o ajuste e deixa o visual criado", (await ler()).special.aliancaVisuais.length === n + 1 && d.every((x) => x.includes("aliancaVisuais")), d.join(" | ").slice(0, 300))
    await j.ev(`S.special.update(s=>({...s, aliancaVisuais:${JSON.stringify(antes.special.aliancaVisuais)}})); await esp(300); return 1`)

    // ---------- C: som
    await secao("audio")
    const casa = q('[data-acao="som-matriz"] [data-origem] .ck:not(.pers):not(:disabled)')
    await prova("som: uma casa da grade", () => clique(casa), "audioRouting")
    antes = await ler()
    await clique(a("som-mapa-abrir"))
    await esperar(1200)
    await print("c-mapa-de-som")
    ok("C o mapa de som abre na pagina", await dom(`!!${a("som-mapa")} && !!${a("som-mapa-voltar")}`))
    await clique(a("som-mapa-voltar"))
    d = dif(antes.audioRouting, (await ler()).audioRouting)
    ok("C abrir e fechar o mapa nao muda ligacao nenhuma", !d.some((x) => /connections/.test(x)), d.join(" | ").slice(0, 300))

    // ---------- B: preferencias e sistema
    await secao("preferencias")
    for (const [n2, ac, l] of [
        ["relogio 24h", "pref-relogio", "timeFormat"],
        ["nomes nos botoes", "pref-nomes", "labelsDisabled"],
        ["alto contraste", "pref-contraste", "fullColors"],
        ["setas", "pref-setas", "nextItemOnLastSlide"]
    ])
        await prova(n2, chave(ac), l)
    await prova("troca de fundo", escolha("pref-troca-fundo"), "transitionData")
    await prova("idioma", escolha("pref-idioma", "en"), "language")
    for (const p of ["manage_groups", "manage_metadata", "manage_colors", "manage_icons", "manage_dynamic_values", "manage_emitters"]) {
        await clique(a("lista-" + p))
        ok(`G ${p} abre`, (await dom(`get(S.activePopup)`)) === p)
        await j.ev(`S.activePopup.set(null); await esp(500); return 1`)
    }
    await secao("sistema")
    await prova("backup automatico", escolha("sis-backup-auto"), "autoBackup")
    await prova("salvar sozinho", escolha("sis-salvar"), "autosave")
    await prova("perguntar antes de sair", chave("sis-sair"), "showClosePopup")
    await clique(a("sis-registro"))
    ok("G registro abre os quatro botoes", (await dom(`document.querySelectorAll('[data-acao="sis-erros"],[data-acao="sis-quedas"],[data-acao="sis-programa"],[data-acao="sis-dados"]').length`)) === 4)
    // sem backup nenhum a escolha abre direto o seletor de arquivos do Windows: faz um antes (na pasta do perfil de teste)
    await clique(a("sis-backup"))
    await esperar(6000)
    await clique(a("sis-restaurar"))
    await esperar(800)
    ok("G voltar de um backup abre a escolha", (await dom(`get(S.activePopup)`)) === "restore")
    await j.ev(`S.activePopup.set(null); await esp(400); return 1`)
    await clique(a("sis-apagar-tudo"))
    ok("G redefinir so pergunta", (await dom(`get(S.activePopup)`)) === "reset_all")
    await j.ev(`S.activePopup.set(null); await esp(400); return 1`)

    // ---------- B: conexoes
    await secao("conexoes")
    await prova("OBS", chave("servidor-obs"), "obsData")
    for (const [bt, dentro] of [
        ["sirvo-abrir", "conexao-sirvo"],
        ["celular-abrir", "conexao-celular"],
        ["servicos-abrir", ""]
    ]) {
        await clique(a(bt))
        ok(`G ${bt} abre dentro da linha`, (await dom(`${a(bt)}.getAttribute("aria-expanded")==="true"`)) && (!dentro || (await dom(`!!${q(`[data-acao="${dentro}"] .dentro`)}`))))
        await print("g-" + bt)
        await clique(a(bt))
    }

    // ---------- D: travado no ar
    await secao("telas")
    await tela(idDe)
    await j.ev(`S.outputDisplay.set(true); S.outputs.update(o=>{ o[${JSON.stringify(idDe)}].out={...(o[${JSON.stringify(idDe)}].out||{}), slide:{id:"temp",tempItems:[]}}; return o}); await esp(400); return 1`)
    if (await dom(`!!${a("saida-destravar")}`)) ok("D com slide no ar o bloco Saida trava sozinho", await dom(`${a("saida-miolo")}.hasAttribute("inert")`))
    else ok("D com slide no ar o bloco Saida trava sozinho", false, "sem aviso de travado (ou ja destravado nesta visita)")
    await print("d-travado")
    await abrirPagina()
    await tela(idDe)
    ok("D ao reabrir trava de novo", await dom(`!!${a("saida-destravar")}`))
    const nomeAntes = await dom(`get(S.outputs)[${JSON.stringify(idDe)}].name`)
    const p = await localizar(j, q('[data-acao="saida-papel"] [data-papel="retorno"]'))
    ok("D o campo travado nao recebe clique", !p.ok || (await dom(`!!${q('[data-acao="saida-papel"]')}.closest("[inert]")`)))
    ok("D o nome fica fora da trava", await dom(`!${q('[data-acao="saida-nome"] input')}.closest("[inert]")`))
    await clique(a("saida-destravar"))
    ok("D Destravar libera", await dom(`!${a("saida-miolo")}.hasAttribute("inert")`))
    ok("D nada mudou na tela", (await dom(`get(S.outputs)[${JSON.stringify(idDe)}].name`)) === nomeAntes)

    // ---------- E: busca e Esc (com slide no ar: o Esc nao pode limpar)
    await clique(a("config-busca"))
    await j.enviar("Input.insertText", { text: "esconder o mouse" })
    await esperar(300)
    ok("E a busca acha", (await dom(`${q('[data-acao="config-achados"] button')}?.dataset.vai`)) === "cursor")
    await secaoPelaBusca()
    await clique(a("config-busca"))
    await j.ev(`${a("config-busca")}.select(); return 1`)
    await j.enviar("Input.insertText", { text: "24 horas" })
    await tecla(j, "Enter")
    await esperar(400)
    ok("E Enter abre o ajuste e ele fica marcado", (await dom(`${q('[data-ajuste="relogio"]')}?.classList.contains("achado")`)) === true)
    await print("e-busca")
    await clique(a("config-busca"))
    await tecla(j, "Escape")
    await esperar(300)
    ok("E 1o Esc limpa a busca e fica na pagina", (await dom(`${a("config-busca")}.value===""`)) && (await dom(`get(S.activePage)==="settings"`)))
    await esperar(800) // regra do programa inteiro (aliancaToque): dentro de 700 ms o Esc seguinte nao faz nada
    // o 3o Esc vem colado no 2o: a pagina que fechou tem de segurar o telao (leva 44: aqui ele limpava o slide)
    const temSlide = () => dom(`!!get(S.outputs)[${JSON.stringify(idDe)}].out?.slide`)
    ok("E ha slide no ar antes do 2o Esc", await temSlide())
    await tecla(j, "Escape")
    await tecla(j, "Escape")
    await esperar(500)
    ok("E 2o Esc volta a Mostrar", await dom(`get(S.activePage)==="show"`))
    ok("E o slide continua no ar", await temSlide())
    async function secaoPelaBusca() {
        await clique(q('[data-acao="config-achados"] button'))
        await esperar(300)
        ok("E clicar leva a secao e marca", (await dom(`${q('[data-acao="config-painel"] main')}.dataset.secao==="telas"`)) && (await dom(`${q('[data-ajuste="cursor"]')}?.classList.contains("achado")`)))
    }

    // ---------- F
    for (const [t, s] of [
        ["general", "preferencias"],
        ["display_settings", "telas"],
        ["styles", "telas"],
        ["audio", "audio"],
        ["connection", "conexoes"],
        ["files", "sistema"],
        ["profiles", "sistema"],
        ["theme", "preferencias"],
        ["other", "sistema"]
    ]) {
        await j.ev(`T.trocarTela("show","segmentado"); await esp(200); S.settingsTab.set("${t}"); T.trocarTela("settings","menu-app"); await esp(500); return 1`)
        ok(`F ${t} -> ${s}`, (await dom(`${q('[data-acao="config-painel"] main')}.dataset.secao`)) === s)
    }
    await j.ev(`S.profiles.update(p=>({...p,t45p:{name:"T45",color:"#888",image:"",access:{settings:{display_settings:"none",connection:"none"}}}})); S.activeProfile.set("t45p"); await esp(500); return 1`)
    await abrirPagina()
    ok("F o perfil esconde Conexoes e a parte Saida das Telas", (await dom(`!${q('[data-acao="config-lista"] [data-secao="conexoes"]')}`)) && (await dom(`(${q('[data-secao="telas"]')}?.click(), true)`)) && (await esperar(500), await dom(`!${a("saida-miolo")} && !!${a("saida-conteudo")} && !${a("saidas-nova")}`)))
    await print("f-perfil")
    await j.ev(`S.profiles.set(${JSON.stringify(original.profiles)}); S.activeProfile.set(${JSON.stringify(inicio.perfil)}); await esp(400); return 1`)

    // ---------- G
    await abrirPagina()
    await secao("telas")
    await tela(idDe)
    await clique(a("modelo-musica")).catch(() => clique(q('[data-acao^="modelo-"]')))
    await esperar(700)
    await print("g-galeria")
    ok("G a linha do modelo abre a galeria", await dom(`!!${q('[data-acao^="galeria"]')}`))
    await tecla(j, "Escape")
    await esperar(400)
    ok("G Esc fecha a galeria e fica em Configuracoes", (await dom(`!${q('[data-acao^="galeria"]')}`)) && (await dom(`get(S.activePage)==="settings"`)))
    if (await dom(`!!${a("saida-destravar")}`)) await clique(a("saida-destravar"))
    if (await dom(`!!${a("saida-monitor")}`)) {
        await clique(a("saida-monitor"))
        await print("g-monitor")
        ok("G o mapa dos monitores abre na linha", await dom(`!!${q(".dentro.mapa")}`))
    }
    // fechar a pergunta CANCELA (antes criava uma janela de tela cheia por cima do operador)
    const quantas = async () => dom(`Object.keys(get(S.outputs)).length`)
    const nTelas = await quantas()
    await clique(a("saidas-nova"))
    await esperar(400)
    ok("G Nova tela pergunta onde ela vai aparecer, sem perguntar estilo", (await dom(`get(S.activePopup)`)) === "choose_output_type", String(await dom(`get(S.activePopup)`)))
    await print("g-nova")
    await tecla(j, "Escape")
    await esperar(1500)
    ok("G fechar a pergunta nao cria tela", (await quantas()) === nTelas && !(await dom(`get(S.activePopup)`)), String(await dom(`get(S.activePopup)`)))
    await j.enviar("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false })
    await esperar(600)
    await print("h-1366")
    ok("H em 1366 nenhum botao sai da tela", (await dom(`[...document.querySelectorAll('[data-acao="config-painel"] button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&(r.right>innerWidth||r.left<0)}).length`)) === 0)
} catch (e) {
    ok("a prova correu ate o fim", false, e.stack || String(e))
    await print("erro").catch(() => {})
} finally {
    // devolve o perfil de teste exatamente como estava
    await j.ev(`const o=${JSON.stringify(original)}; S.activePopup.set(null); for(const k of Object.keys(o)) S[k].set(o[k]); S.activeProfile.set(${JSON.stringify(inicio.perfil)}); S.currentOutputSettings.set(${JSON.stringify(inicio.tela)}); S.outputDisplay.set(false); T.trocarTela("show","segmentado"); S.settingsTab.set(${JSON.stringify(inicio.aba)}); const l=await import(U("utils/language")); l.setLanguage(o.language); await esp(500); return 1`)
    const r = dif(original, await ler())
    ok("Z o perfil ficou como estava", r.length === 0, r.join(" | ").slice(0, 300))
}
console.log(falhas.length ? `\n${falhas.length} FALHA(S):\n- ${falhas.join("\n- ")}` : "\nTudo ok")
process.exit(falhas.length ? 1 : 0)
