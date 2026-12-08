// Leva F (F4): organizar as partes das musicas. O lote ligado ao app; a conta (sugestao, casamento com a internet, confianca, desfazer) esta
// em aliancaPartesLogica (testada).
//
// Regras (desenho v2 + critica):
// - nunca mexe no texto, na ordem, nem divide/junta slides: so `globalGroup` (e o nome/cor que o FreeShow daria a ele) dos slides PAIS;
// - pula (aliancaPartesLogica.motivoParaPular; conferido de novo na hora de gravar cada musica): as bloqueadas, as de categoria so de
//   leitura no perfil, as que nao sao musica (Biblia, agenda...), os rascunhos do Sirvo (categoria "Novas do Sirvo": mexer neles faz pararem de acompanhar a letra do Sirvo), a musica aberta,
//   as que estao no ar e as do roteiro aberto (no lote de todas); a musica que ja tem partes (salvo "refazer");
// - aplica sozinho SO com confianca ALTA da internet; o resto vai para "Para revisar" (Aplicar / Pular / Abrir);
// - antes de gravar: salva e roda o backup automatico do app, ESPERANDO o aviso de fim (sem ele, nao aplica);
// - fora do historico global (um lote de centenas de musicas apagaria o Ctrl+Z do operador): diario proprio no armazenamento do app,
//   com "Desfazer este lote" e "Desfazer esta música" (so onde o slide ainda esta como o lote deixou);
// - analisa lendo o arquivo da musica (sem por no showsCache, que vai inteiro a janela de saida a cada mudanca); so carrega as que vai
//   mudar, em fatias de 10, salva e tira do cache de novo;
// - internet: canal proprio (ALIANCA_PARTES_LETRA), uma musica por vez, pausa entre consultas, teto por execucao, so Genius e Ultimate
//   Guitar; sem internet, tudo vira "Para revisar" com a sugestao pela letra. Pode parar no meio.
import { get, writable } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import { ALIANCA_PARTES_LETRA } from "../../types/aliancaPartesCanal"
import type { LyricSearchResult } from "../../types/Main"
import type { Show } from "../../types/Show"
import { MAIN } from "../../types/IPC/Main"
import { requestMain, receiveToMain } from "../IPC/main"
import { activeProject, activeShow, dictionary, groups, projects, shows, showsCache, statusIndicator } from "../stores"
import { loadShows } from "../components/helpers/setShow"
import { algoNoAr, noAr } from "./aliancaModo"
import { analisarTextoDaInternet, backupEhOMeu, decidir, melhorResultado, motivoParaPular, mudancasDe, oQueDesfazer, resumoDoLote, separarParaGravar, type Decisao, type SituacaoDaMusica, type EntradaDoDiario, type EstadoDoSlide, type Mudanca, type MusicaParaPartes, type Secao } from "./aliancaPartesLogica"
import { CATEGORIA_NOVAS } from "./aliancaSirvoMusicas"
import { textoDaEstrofe } from "./aliancaTextoDoSlide"
import { getAccess } from "./profile"
import { save } from "./save"

export const TETO_INTERNET = 50
export const PAUSA_INTERNET_MS = 2500
const FATIA = 10
const CHAVE_DIARIO = "aliancaShow.partes.diario"
const LOTES_GUARDADOS = 5

export type EstadoDoItem = "aplicada" | "revisar" | "sem-mudanca" | "pulada" | "aplicada-a-mao" | "pulada-a-mao" | "desfeita" | "erro"
export type ItemDoLote = { showId: string; nome: string; decisao: Decisao; mudancas: Mudanca[]; estado: EstadoDoItem }
export type EstadoDoLote = {
    aberto: boolean
    fase: "pronto" | "rodando" | "aplicando" | "fim"
    ids: string[] | null
    internet: boolean
    refazer: boolean
    feito: number
    total: number
    atual: string
    itens: ItemDoLote[]
    resumo: string
    aviso: string
    loteId: string
}
const INICIAL: EstadoDoLote = { aberto: false, fase: "pronto", ids: null, internet: true, refazer: false, feito: 0, total: 0, atual: "", itens: [], resumo: "", aviso: "", loteId: "" }
export const lotePartes = writable<EstadoDoLote>({ ...INICIAL })

let parar = false
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
const folga = () => new Promise((r) => ((window as any).requestIdleCallback ? (window as any).requestIdleCallback(r, { timeout: 200 }) : setTimeout(r, 0)))

/** abre a janela. `ids` = so estas musicas (o ⋮ do centro); sem ids = todas as musicas da biblioteca */
export function abrirOrganizarPartes(ids?: string[]) {
    if (get(lotePartes).fase === "rodando" || get(lotePartes).fase === "aplicando") return lotePartes.update((e) => ({ ...e, aberto: true }))
    lotePartes.set({ ...INICIAL, aberto: true, ids: ids?.length ? ids : null })
}
export const fecharOrganizarPartes = () => lotePartes.update((e) => ({ ...e, aberto: false }))
export const pararLote = () => (parar = true)

// ---------------------------------------------------------------- ler a musica sem por no cache

async function lerShow(id: string): Promise<Show | null> {
    const emCache = get(showsCache)[id]
    if (emCache) return emCache
    const nome = (get(shows) as any)[id]?.name
    if (!nome) return null
    const r: any = await requestMain(Main.SHOW, { name: nome, id }, undefined, 15000)
    let c = r?.content?.[1]
    if (typeof c === "string") {
        try {
            c = JSON.parse(c)?.[1]
        } catch {
            return null
        }
    }
    return c?.slides && c?.layouts ? (c as Show) : null
}

export function musicaDe(show: Show): MusicaParaPartes {
    const layoutId = show.settings?.activeLayout || Object.keys(show.layouts || {})[0] || ""
    const arranjo = ((show.layouts?.[layoutId]?.slides || []) as { id: string }[]).map((s) => s?.id).filter((id) => !!id && show.slides?.[id])
    const vistos: string[] = []
    arranjo.forEach((id) => !vistos.includes(id) && vistos.push(id))
    const pais = vistos
        .filter((id) => show.slides[id]?.group !== null)
        .map((id) => {
            const s = show.slides[id] as any
            return { id, texto: textoDaEstrofe(id, show.slides as any), group: s.group, globalGroup: s.globalGroup, color: s.color }
        })
    return { nome: show.name || "", artista: (show.meta as any)?.artist || "", pais, arranjo }
}

// ---------------------------------------------------------------- internet (canal proprio)

function perguntar<T>(pedido: unknown, prazo = 20000): Promise<T | null> {
    const api = (window as any).api
    if (!api) return Promise.resolve(null)
    const escuta = ALIANCA_PARTES_LETRA + uid(6)
    return new Promise((resolve) => {
        let feito = false
        const fim = (v: T | null) => {
            if (feito) return
            feito = true
            clearTimeout(relogio)
            api.removeListener(ALIANCA_PARTES_LETRA, escuta)
            resolve(v)
        }
        const relogio = setTimeout(() => fim(null), prazo)
        api.receive(ALIANCA_PARTES_LETRA, (resposta: T, id?: string) => id === escuta && fim(resposta), escuta)
        api.send(ALIANCA_PARTES_LETRA, pedido, escuta)
    })
}

async function letraDaInternet(m: MusicaParaPartes): Promise<{ secoes: Secao[]; titulo?: string; artista?: string; bloqueado?: boolean } | null> {
    const achados = await perguntar<{ resultados: LyricSearchResult[]; bloqueado?: boolean }>({ acao: "buscar", titulo: m.nome.replace(/\(.*?\)/g, "").trim(), artista: m.artista || "" })
    if (achados?.bloqueado) return { secoes: [], bloqueado: true }
    const melhor = melhorResultado(m.nome, m.artista || "", Array.isArray(achados?.resultados) ? achados!.resultados : [])
    if (!melhor) return null
    const r = await perguntar<{ texto: string; bloqueado?: boolean }>({ acao: "pegar", resultado: melhor })
    if (r?.bloqueado) return { secoes: [], bloqueado: true }
    if (!r?.texto) return null
    return { secoes: analisarTextoDaInternet(r.texto), titulo: melhor.title, artista: melhor.artist }
}

// ---------------------------------------------------------------- situacao da musica (pular)

const diaDeHoje = () => {
    const p = get(activeProject) ? (get(projects) as any)[get(activeProject)!] : null
    return new Set<string>((p?.shows || []).map((s: any) => s?.id).filter(Boolean))
}

/** a situacao AGORA (rascunho, bloqueada, so leitura, nao-musica, no ar, aberta, no roteiro). `show` = o carregado (a lista leve nao tem `reference`) */
function situacaoDe(id: string, show?: Show | null): SituacaoDaMusica {
    const leve = (get(shows) as any)[id] || {}
    const categoria = (show?.category ?? leve.category) || ""
    const perfil: any = getAccess("shows") || {}
    const tipo = show ? show.reference?.type : leve.reference?.type
    return {
        rascunho: categoria === CATEGORIA_NOVAS,
        travada: !!(show ? show.locked : leve.locked),
        somenteLeitura: perfil.global === "read" || perfil[categoria] === "read",
        referencia: tipo && tipo !== "lyrics" ? String(tipo) : null,
        noAr: noAr().ids.has(id),
        aberta: get(activeShow)?.id === id,
        noRoteiro: diaDeHoje().has(id)
    }
}

// ---------------------------------------------------------------- backup e gravacao

/** espera o salvar em curso acabar. false = ainda salvando no fim do prazo */
async function semSalvarEmCurso(teto = 30000): Promise<boolean> {
    const ate = Date.now() + teto
    while (get(statusIndicator) === "saving" && Date.now() < ate) await esperar(150)
    return get(statusIndicator) !== "saving"
}

const PRAZO_BACKUP_MS = 120000
/** salva o que esta aberto e roda o backup automatico do app (zip dos .show do disco); espera o aviso de fim DESTE backup
 *  (o nome do zip bate com a hora do pedido). false = nao fez (falhou, passou do prazo ou o operador parou) */
async function fazerBackup(): Promise<boolean> {
    await semSalvarEmCurso()
    save()
    await esperar(300)
    await semSalvarEmCurso()
    if (parar) return false
    const inicio = Date.now()
    return new Promise((resolve) => {
        let feito = false
        const fim = (ok: boolean) => {
            if (feito) return
            feito = true
            clearTimeout(relogio)
            clearInterval(vigia)
            ;(window as any).api?.removeListener(MAIN, escuta)
            resolve(ok)
        }
        const relogio = setTimeout(() => fim(false), PRAZO_BACKUP_MS)
        const vigia = setInterval(() => parar && fim(false), 300)
        const escuta = receiveToMain(ToMain.BACKUP, (d: any) => {
            if (backupEhOMeu(d?.path, inicio, Date.now())) fim(!!d?.finished)
        })
        save(false, { backup: true, isAutoBackup: true })
    })
}

/** escreve as mudancas (uma so atualizacao do showsCache por fatia) */
function escrever(porShow: { showId: string; mudancas: { slideId: string; estado: EstadoDoSlide }[] }[]) {
    showsCache.update((a) => {
        porShow.forEach(({ showId, mudancas }) => {
            const show = a[showId]
            if (!show) return
            mudancas.forEach(({ slideId, estado }) => {
                const s = show.slides?.[slideId] as any
                if (!s) return
                s.group = estado.group ?? ""
                if (estado.globalGroup) s.globalGroup = estado.globalGroup
                else delete s.globalGroup
                if (estado.color) s.color = estado.color
                else delete s.color
            })
        })
        return a
    })
}

type Gravacao = { showId: string; mudancas: { slideId: string; estado: EstadoDoSlide }[] }
type Gravou = { gravados: string[]; fora: { id: string; motivo: string }[]; parou: string }

/** carrega (se preciso), confere de novo cada musica (no ar, aberta...), escreve, salva e tira do cache o que nao estava aberto. Em fatias.
 *  `todas` = lote de todas: se algo entra no telao no meio, para (nada mais e gravado). `antes` = chamado com o que vai ser gravado na fatia */
async function gravarEmFatias(porShow: Gravacao[], todas: boolean, antes?: (ids: string[]) => void): Promise<Gravou> {
    const r: Gravou = { gravados: [], fora: [], parou: "" }
    for (let i = 0; i < porShow.length; i += FATIA) {
        if (parar) {
            r.parou = "Parado no meio: o resto não foi gravado."
            break
        }
        if (todas && algoNoAr()) {
            r.parou = "Algo entrou no telão: parei de gravar (o resto ficou em “Para revisar”). Rode de novo depois do culto."
            break
        }
        const { gravar, fora } = separarParaGravar(
            porShow.slice(i, i + FATIA).map((f) => f.showId),
            (id) => situacaoDe(id, get(showsCache)[id]),
            todas
        )
        r.fora.push(...fora)
        if (!gravar.length) continue
        const fatia = porShow.filter((f) => gravar.includes(f.showId))
        const jaEstavam = new Set(gravar.filter((id) => get(showsCache)[id]))
        await loadShows(gravar)
        // de novo, ja com o show carregado (bloqueada, nao-musica) e depois da espera (no ar, aberta)
        const agora = separarParaGravar(gravar, (id) => situacaoDe(id, get(showsCache)[id]), todas)
        r.fora.push(...agora.fora)
        const final = fatia.filter((f) => agora.gravar.includes(f.showId))
        if (final.length) {
            antes?.(final.map((f) => f.showId))
            escrever(final)
            r.gravados.push(...final.map((f) => f.showId))
        }
        await semSalvarEmCurso()
        save()
        await esperar(200)
        const salvou = await semSalvarEmCurso()
        // tira do cache o que o lote carregou (nem aberto, nem no ar, nem no roteiro) - so com o salvar terminado (revisao B1)
        if (salvou && get(statusIndicator) !== "saving") {
            const manter = new Set([get(activeShow)?.id, ...noAr().ids, ...diaDeHoje()])
            const tirar = gravar.filter((id) => !jaEstavam.has(id) && !manter.has(id))
            if (tirar.length)
                showsCache.update((a) => {
                    tirar.forEach((id) => delete a[id])
                    return a
                })
        }
        await folga()
    }
    return r
}

// ---------------------------------------------------------------- diario (desfazer)

type Lote = { id: string; em: number; entradas: EntradaDoDiario[] }
function lerDiario(): Lote[] {
    try {
        const v = JSON.parse(localStorage.getItem(CHAVE_DIARIO) || "[]")
        return Array.isArray(v) ? v : []
    } catch {
        return []
    }
}
function gravarDiario(l: Lote[]) {
    try {
        localStorage.setItem(CHAVE_DIARIO, JSON.stringify(l.slice(-LOTES_GUARDADOS)))
    } catch (e) {
        console.error("[AliancaShow] organizar partes: diario nao gravou", e)
    }
}
function anotar(loteId: string, entradas: EntradaDoDiario[]) {
    const d = lerDiario()
    const l = d.find((x) => x.id === loteId)
    if (l) l.entradas.push(...entradas)
    else d.push({ id: loteId, em: Date.now(), entradas })
    gravarDiario(d)
}
export const ultimoLote = (): Lote | null => lerDiario().slice(-1)[0] || null

const nomeTraduzido = (n: string) => (get(dictionary) as any)?.groups?.[n] || n

// ---------------------------------------------------------------- rodar

const PULADA: Omit<Decisao, "motivos"> = { acao: "pular", origem: null, rotulos: {} as Decisao["rotulos"], avisos: [] }

export async function rodarLote() {
    const e0 = get(lotePartes)
    if (e0.fase === "rodando" || e0.fase === "aplicando") return
    const todas = !e0.ids
    const noArAgora = noAr().ids
    if (todas && algoNoAr()) return lotePartes.update((e) => ({ ...e, aviso: "Tem algo no telão. Organizar todas as músicas fica para depois do culto (limpe o telão e rode de novo)." }))
    if (e0.ids?.some((id) => noArAgora.has(id))) return lotePartes.update((e) => ({ ...e, aviso: "Esta música está no ar. Organize as partes depois de tirá-la do telão." }))

    parar = false
    const lista = Object.entries(get(shows) as { [id: string]: any })
    const candidatos = (e0.ids ? lista.filter(([id]) => e0.ids!.includes(id)) : lista)
        .filter(([id]) => !todas || !motivoParaPular(situacaoDe(id), todas))
        .map(([id, s]) => ({ id, nome: String(s?.name || id) }))
        .sort((a, b) => a.nome.localeCompare(b.nome))
    const loteId = uid(8)
    lotePartes.update((e) => ({ ...e, fase: "rodando", feito: 0, total: candidatos.length, itens: [], resumo: "", aviso: "", loteId }))

    let consultas = 0
    let bloqueada = false
    const itens: ItemDoLote[] = []
    for (const c of candidatos) {
        if (parar) break
        lotePartes.update((e) => ({ ...e, atual: c.nome }))
        try {
            const show = await lerShow(c.id)
            if (show) {
                // com o show lido: bloqueada, so leitura, nao-musica (Biblia, agenda, aula...) ficam de fora (revisao M1)
                const motivo = motivoParaPular(situacaoDe(c.id, show), todas)
                if (motivo) itens.push({ showId: c.id, nome: c.nome, decisao: { ...PULADA, motivos: [motivo] }, mudancas: [], estado: "pulada" })
                else {
                    const m = musicaDe(show)
                    let internet: NonNullable<Parameters<typeof decidir>[1]>["internet"] = undefined
                    const precisa = decidir(m, { refazer: e0.refazer }).acao !== "pular"
                    if (precisa && e0.internet && !bloqueada && consultas < TETO_INTERNET && m.pais.length) {
                        if (consultas > 0) await esperar(PAUSA_INTERNET_MS)
                        consultas++
                        const achado = await letraDaInternet(m)
                        if (achado?.bloqueado) bloqueada = true
                        else internet = achado || undefined
                    }
                    const decisao = decidir(m, { internet, refazer: e0.refazer })
                    const mudancas = mudancasDe(m, decisao.rotulos, get(groups) as any, nomeTraduzido)
                    const estado: EstadoDoItem = decisao.acao === "pular" ? "pulada" : decisao.acao === "sem-mudanca" ? "sem-mudanca" : "revisar"
                    itens.push({ showId: c.id, nome: c.nome, decisao, mudancas, estado })
                }
            }
        } catch (err) {
            console.error("[AliancaShow] organizar partes:", c.nome, err)
        }
        lotePartes.update((e) => ({ ...e, feito: e.feito + 1, itens: [...itens] }))
        await folga()
    }

    const avisos: string[] = []
    // a musica do ⋮ que ficou de fora diz por que
    if (!todas) itens.filter((i) => i.estado === "pulada" && i.decisao.motivos.length).forEach((i) => avisos.push(`“${i.nome}”: ${i.decisao.motivos.join(", ")}.`))
    if (bloqueada) avisos.push("O site da letra recusou as consultas (excesso de pedidos): parei de consultar a internet; as demais ficaram com a sugestão pela letra.")
    const fechar = (aviso = "") =>
        lotePartes.update((e) => ({
            ...e,
            fase: "fim",
            atual: "",
            itens: [...itens],
            aviso: [aviso, ...avisos].filter(Boolean).join(" "),
            resumo: (parar ? "Parado no meio. " : "") + resumoDoLote(itens.map((i) => i.decisao.acao)) + (e0.internet && consultas >= TETO_INTERNET ? ` (internet: teto de ${TETO_INTERNET} consultas; rode de novo para as demais)` : "")
        }))

    // parou: nada mais e gravado (revisao M6); as certeiras ficam em "Para revisar"
    if (parar) return fechar("Nada foi gravado: as sugestões ficaram em “Para revisar”.")

    // aplicar as certeiras (ALTA da internet), conferindo de novo antes do backup e de cada musica (revisao A2)
    const certeiras = itens.filter((i) => i.decisao.acao === "aplicar" && i.mudancas.length)
    if (!certeiras.length) return fechar()
    if (todas && algoNoAr()) return fechar("Algo entrou no telão durante o lote: nada foi gravado. As sugestões ficaram em “Para revisar”; rode de novo depois do culto.")
    lotePartes.update((e) => ({ ...e, fase: "aplicando", atual: "backup antes de gravar…" }))
    const ok = await fazerBackup()
    if (!ok) return fechar(parar ? "Parado: nada foi gravado." : "O backup não terminou: nada foi aplicado. As sugestões ficaram em “Para revisar”.")
    backupFeito = loteId
    lotePartes.update((e) => ({ ...e, atual: "gravando…" }))
    const g = await aplicarItens(certeiras, loteId, todas)
    certeiras.forEach((i) => {
        if (g.gravados.includes(i.showId)) i.estado = "aplicada"
        const f = g.fora.find((x) => x.id === i.showId)
        if (f) i.decisao = { ...i.decisao, avisos: [...i.decisao.avisos, "não gravada: " + f.motivo] }
    })
    fechar(g.parou)
}

let backupFeito = ""
async function aplicarItens(lista: ItemDoLote[], loteId: string, todas: boolean): Promise<Gravou> {
    // o diario anota so o que vai mesmo ser escrito (fatia a fatia)
    return gravarEmFatias(
        lista.map((i) => ({ showId: i.showId, mudancas: i.mudancas.map((m) => ({ slideId: m.slideId, estado: m.depois })) })),
        todas,
        (ids) => anotar(loteId, lista.filter((i) => ids.includes(i.showId)).flatMap((i) => i.mudancas.map((m) => ({ ...m, showId: i.showId }))))
    )
}

/** "Aplicar" de um item de "Para revisar" (a sugestao como esta) */
export async function aplicarUm(showId: string) {
    const e = get(lotePartes)
    const item = e.itens.find((i) => i.showId === showId)
    if (!item || !item.mudancas.length) return
    const motivo = motivoParaPular(situacaoDe(showId, get(showsCache)[showId]), false)
    if (motivo) return lotePartes.update((x) => ({ ...x, aviso: `“${item.nome}” não foi gravada: ${motivo}.` }))
    parar = false
    if (backupFeito !== e.loteId) {
        lotePartes.update((x) => ({ ...x, atual: "backup antes de gravar…" }))
        if (!(await fazerBackup())) return lotePartes.update((x) => ({ ...x, atual: "", aviso: "O backup não terminou: nada foi aplicado." }))
        backupFeito = e.loteId
    }
    const g = await aplicarItens([item], e.loteId, false)
    if (g.gravados.includes(showId)) marcar(showId, "aplicada-a-mao")
    else lotePartes.update((x) => ({ ...x, atual: "", aviso: `“${item.nome}” não foi gravada: ${g.fora[0]?.motivo || "mudou no meio"}.` }))
}
export const pularUm = (showId: string) => marcar(showId, "pulada-a-mao")
function marcar(showId: string, estado: EstadoDoItem) {
    lotePartes.update((e) => ({ ...e, atual: "", itens: e.itens.map((i) => (i.showId === showId ? { ...i, estado } : i)) }))
}

/** desfaz o lote inteiro (ou so uma musica): so onde o slide ainda esta como o lote deixou. Devolve quantos slides voltaram */
export async function desfazer(loteId: string, showId?: string) {
    const lote = lerDiario().find((l) => l.id === loteId)
    if (!lote) {
        lotePartes.update((e) => ({ ...e, aviso: "Nada para desfazer: este lote não está mais no diário." }))
        return 0
    }
    parar = false
    const entradas = lote.entradas.filter((x) => !showId || x.showId === showId)
    const ids = [...new Set(entradas.map((x) => x.showId))].filter((id) => !noAr().ids.has(id))
    const atuais: { [showId: string]: Show | null } = {}
    for (const id of ids) atuais[id] = await lerShow(id)
    const voltar = oQueDesfazer(
        entradas.filter((x) => ids.includes(x.showId)),
        (sid, slideId) => {
            const s = atuais[sid]?.slides?.[slideId] as any
            return s ? { group: s.group, globalGroup: s.globalGroup, color: s.color } : undefined
        }
    )
    const porShow = ids.map((id) => ({ showId: id, mudancas: voltar.filter((v) => v.showId === id).map((v) => ({ slideId: v.slideId, estado: v.antes })) })).filter((p) => p.mudancas.length)
    const g = await gravarEmFatias(porShow, false)
    // so o que voltou de verdade sai do diario e vira "desfeita" (revisao M5)
    const voltou = voltar.filter((v) => g.gravados.includes(v.showId))
    const d = lerDiario()
    const l = d.find((x) => x.id === loteId)
    if (l) l.entradas = l.entradas.filter((x) => !voltou.some((v) => v.showId === x.showId && v.slideId === x.slideId))
    gravarDiario(d.filter((x) => x.entradas.length))
    lotePartes.update((e) => ({
        ...e,
        atual: "",
        aviso: voltou.length ? "" : "Nada foi desfeito: as partes já foram mudadas depois do lote, ou a música está no ar.",
        itens: e.itens.map((i) => (g.gravados.includes(i.showId) ? { ...i, estado: "desfeita" } : i))
    }))
    return voltou.length
}

/** abre a musica no centro (Abrir de "Para revisar") */
export function abrirMusica(showId: string) {
    activeShow.set({ id: showId, type: "show" } as any)
}

/** o nome que aparece para o rotulo (para a lista de revisar) */
export function nomeDoRotulo(g: string): string {
    const def = (get(groups) as any)[g]
    return def?.name ? (def.default ? nomeTraduzido(def.name) : def.name) : g
}

