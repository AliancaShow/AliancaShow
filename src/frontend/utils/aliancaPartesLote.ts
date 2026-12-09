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
// - internet: canal proprio (ALIANCA_PARTES_LETRA), uma musica por vez, pausa entre consultas, so Genius e Ultimate Guitar; sem internet,
//   tudo vira "Para revisar" com a sugestao pela letra. Pode parar no meio.
// - leva G (G1/G8): com a internet, rodadas de 20 consultas que continuam de onde pararam (memoria por maquina no localStorage,
//   `aliancaShow.partes.consultadas`). O que a internet NAO achou nunca e consultado de novo sozinho (o dono arruma a mao pelo ⋮); falha de
//   rede/da fonte volta na proxima rodada; 3 falhas seguidas encerram a rodada. "Para revisar" acumula e volta ao reabrir a janela
//   (`aliancaShow.partes.revisar`, so os rotulos sugeridos). Um backup novo a cada rodada.
import { get, writable } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import { ALIANCA_PARTES_LETRA } from "../../types/aliancaPartesCanal"
import type { Show } from "../../types/Show"
import { MAIN } from "../../types/IPC/Main"
import { requestMain, receiveToMain } from "../IPC/main"
import { activeProject, activeShow, dictionary, groups, projects, shows, showsCache, statusIndicator } from "../stores"
import { loadShows } from "../components/helpers/setShow"
import { algoNoAr, noAr } from "./aliancaModo"
import {
    analisarTextoDaInternet,
    anotarNaMemoria,
    backupEhOMeu,
    chaveDoBackup,
    contarFaltam,
    desistiu,
    gravarComPrioridade,
    memoriaDoPulo,
    MOTIVO_DA_CONSULTA,
    consultarLetra,
    decidir,
    FALHAS_SEGUIDAS,
    juntarRevisar,
    lerMemoria,
    lerRevisar,
    motivoParaPular,
    mudancasDe,
    mudouDesde,
    oQueDesfazer,
    proximaRodada,
    pulaPelaMemoria,
    resumoDaRodada,
    resumoDoLote,
    rodadaCheia,
    separarParaGravar,
    type Consulta,
    type Decisao,
    type ItemGuardado,
    type MemoriaDasConsultas,
    type SituacaoDaMusica,
    type EntradaDoDiario,
    type EstadoDoSlide,
    type Mudanca,
    type MusicaParaPartes,
    type Secao
} from "./aliancaPartesLogica"
import { CATEGORIA_NOVAS } from "./aliancaSirvoMusicas"
import { textoDaEstrofe } from "./aliancaTextoDoSlide"
import { getAccess } from "./profile"
import { save } from "./save"

export { RODADA_INTERNET } from "./aliancaPartesLogica"
export const PAUSA_INTERNET_MS = 2500
const FATIA = 10
const CHAVE_DIARIO = "aliancaShow.partes.diario"
const CHAVE_CONSULTADAS = "aliancaShow.partes.consultadas"
const CHAVE_REVISAR = "aliancaShow.partes.revisar"
const MAX_NOMES_NAO_CONSULTADAS = 300
const LOTES_GUARDADOS = 5

export type EstadoDoItem = "aplicada" | "revisar" | "sem-mudanca" | "pulada" | "aplicada-a-mao" | "pulada-a-mao" | "desfeita" | "erro"
/** `consulta` = o que a internet deu; `rodada` = a rodada desta sessao (0 = guardado de antes); `mudou` = a musica mudou depois da sugestao
 *  (o Aplicar fica desligado); `pendente` = guardado de antes, mudancas ainda nao recalculadas (lidas sob demanda) */
export type ItemDoLote = { showId: string; nome: string; decisao: Decisao; mudancas: Mudanca[]; estado: EstadoDoItem; consulta?: Consulta; rodada?: number; soEsta?: boolean; mudou?: boolean; pendente?: boolean; modificado?: number | null }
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
    /** leva G: a rodada desta sessao, as consultas da rodada em curso, quantas faltam e os nomes das ainda nao consultadas */
    rodada: number
    consultas: number
    faltam: number
    naoLidas: number
    naoConsultadas: string[]
}
const INICIAL: EstadoDoLote = { aberto: false, fase: "pronto", ids: null, internet: true, refazer: false, feito: 0, total: 0, atual: "", itens: [], resumo: "", aviso: "", loteId: "", rodada: 0, consultas: 0, faltam: 0, naoLidas: 0, naoConsultadas: [] }
export const lotePartes = writable<EstadoDoLote>({ ...INICIAL })

let parar = false
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
const folga = () => new Promise((r) => ((window as any).requestIdleCallback ? (window as any).requestIdleCallback(r, { timeout: 200 }) : setTimeout(r, 0)))

/** abre a janela. `ids` = so estas musicas (o ⋮ do centro); sem ids = todas as musicas da biblioteca (e o "Para revisar" guardado volta).
 *  O loteId da sessao nasce aqui: o diario e o backup valem para a janela inteira (todas as rodadas) */
export function abrirOrganizarPartes(ids?: string[]) {
    if (get(lotePartes).fase === "rodando" || get(lotePartes).fase === "aplicando") return lotePartes.update((e) => ({ ...e, aberto: true }))
    const loteId = uid(8)
    const itens = ids?.length ? [] : restaurarRevisar()
    lotePartes.set({ ...INICIAL, aberto: true, ids: ids?.length ? ids : null, loteId, itens })
    if (itens.length) completarGuardados(loteId)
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

/** quem faz a pergunta ao main (a fumaca t31 troca por uma internet simulada; o app usa sempre o canal) */
export const internetDoLote = { perguntar }

/** "achou" (com rotulos), "sem-rotulos", "nao-achou" (as fontes responderam e nada serviu), "falhou" (rede/fonte) ou "bloqueado" */
const letraDaInternet = (m: MusicaParaPartes) => consultarLetra(m, (pedido) => internetDoLote.perguntar(pedido))

// ---------------------------------------------------------------- memoria das consultas e "Para revisar" guardado (localStorage)

function lerChave<T>(chave: string, ler: (t: string | null) => T): T {
    try {
        return ler(localStorage.getItem(chave))
    } catch (e) {
        // sem localStorage: como se estivesse vazio
        return ler(null)
    }
}
function gravarChave(chave: string, valor: unknown) {
    try {
        localStorage.setItem(chave, JSON.stringify(valor))
    } catch (e) {
        console.error("[AliancaShow] organizar partes: " + chave + " nao gravou", e)
    }
}
const lerMemoriaLocal = () => lerChave(CHAVE_CONSULTADAS, lerMemoria)
const lerRevisarLocal = () => lerChave(CHAVE_REVISAR, lerRevisar)
const modificadoNaLista = (id: string): number | null => (get(shows) as any)[id]?.timestamps?.modified ?? null

/** "Esquecer as consultas": as musicas que a internet nao achou voltam a ser consultadas (o "Para revisar" fica) */
export function esquecerConsultas() {
    gravarChave(CHAVE_CONSULTADAS, {})
}
export const totalNaMemoria = () => Object.keys(lerMemoriaLocal()).length

// revisao 4: so o necessario (os motivos saem da tabela pela consulta); nada de texto da internet
const paraGuardar = (i: ItemDoLote): ItemGuardado => ({ showId: i.showId, nome: i.nome, consulta: i.consulta, origem: i.decisao.origem, rotulos: i.decisao.rotulos, modificado: i.modificado ?? null })

/** guarda os "revisar" novos e tira os resolvidos */
function guardarRevisar(novos: ItemDoLote[], resolvidos: string[]) {
    gravarChave(CHAVE_REVISAR, juntarRevisar(lerRevisarLocal(), novos.map(paraGuardar), resolvidos))
}

/** o "Para revisar" guardado volta a lista (sem ler os shows: as mudancas sao recalculadas depois, sob demanda) */
function restaurarRevisar(): ItemDoLote[] {
    const leve = get(shows) as any
    const guardados = lerRevisarLocal()
    const sumiram = guardados.filter((g) => !leve[g.showId]).map((g) => g.showId)
    if (sumiram.length) guardarRevisar([], sumiram)
    return guardados
        .filter((g) => leve[g.showId])
        .map((g) => {
            const mudou = mudouDesde(g, modificadoNaLista(g.showId))
            const avisos = mudou ? ["mudou desde a sugestão: rode só esta música (⋮ › Organizar partes) ou dispense com Dispensar"] : []
            const motivos = g.consulta ? [MOTIVO_DA_CONSULTA[g.consulta]].filter(Boolean) : []
            return { showId: g.showId, nome: g.nome, decisao: { acao: "revisar", origem: g.origem, rotulos: g.rotulos, motivos, avisos }, mudancas: [], estado: "revisar", consulta: g.consulta, rodada: 0, mudou, pendente: !mudou, modificado: g.modificado } as ItemDoLote
        })
}

/** recalcula as mudancas de um item guardado lendo o show (sem internet). "sumiu" (fora da biblioteca) e "sem-mudanca" tiram o item;
 *  "falhou" (leitura que estourou o prazo) NAO tira: fica pendente e e tentado de novo depois (revisao 5) */
async function completarItem(i: ItemDoLote): Promise<ItemDoLote | "sumiu" | "sem-mudanca" | "falhou"> {
    if (!(get(shows) as any)[i.showId]) return "sumiu"
    let show: Show | null = null
    try {
        show = await lerShow(i.showId)
    } catch (err) {
        // leitura falhou: passageiro
        return "falhou"
    }
    if (!show) return (get(shows) as any)[i.showId] ? "falhou" : "sumiu"
    const mudancas = mudancasDe(musicaDe(show), i.decisao.rotulos, get(groups) as any, nomeTraduzido)
    if (!mudancas.length) return "sem-mudanca"
    return { ...i, mudancas, pendente: false }
}
async function completarGuardados(loteId: string) {
    for (const i of get(lotePartes).itens.filter((x) => x.pendente)) {
        const e = get(lotePartes)
        if (!e.aberto || e.loteId !== loteId) return
        if (e.fase === "rodando" || e.fase === "aplicando") await esperar(500)
        const r = await completarItem(i)
        if (r === "falhou") continue
        const novo = typeof r === "string" ? null : r
        if (!novo) guardarRevisar([], [i.showId])
        lotePartes.update((x) => (x.loteId !== loteId ? x : { ...x, itens: novo ? x.itens.map((y) => (y.showId === i.showId && y.pendente ? novo : y)) : x.itens.filter((y) => !(y.showId === i.showId && y.pendente)) }))
        await folga()
    }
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
export const SEM_ESPACO_DESFAZER = "Sem espaço para o Desfazer no armazenamento do app: a música não foi aplicada (nada é gravado sem poder desfazer)."

/** carrega (se preciso), confere de novo cada musica (no ar, aberta...), escreve, salva e tira do cache o que nao estava aberto. Em fatias.
 *  `todas` = lote de todas: se algo entra no telao no meio, para (nada mais e gravado). `antes` = chamado com o que vai ser gravado na fatia */
async function gravarEmFatias(porShow: Gravacao[], todas: boolean, antes?: (ids: string[]) => boolean): Promise<Gravou> {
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
            // revisao 4: sem a entrada do Desfazer gravada, nada e escrito
            if (antes && !antes(final.map((f) => f.showId))) {
                r.parou = SEM_ESPACO_DESFAZER
                break
            }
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
/** revisao 4: o diario tem prioridade no localStorage. Sem espaco, libera o "Para revisar" guardado (metade, depois tudo) e tenta de novo.
 *  false = nao gravou (quem chama nao aplica). A memoria das consultas nao e apagada (sem ela as "nao achou" voltariam) */
function gravarDiario(l: Lote[]): boolean {
    const ok = gravarComPrioridade(() => localStorage.setItem(CHAVE_DIARIO, JSON.stringify(l.slice(-LOTES_GUARDADOS))), [
        () => {
            const r = lerRevisarLocal()
            localStorage.setItem(CHAVE_REVISAR, JSON.stringify(r.slice(Math.floor(r.length / 2))))
        },
        () => localStorage.removeItem(CHAVE_REVISAR)
    ])
    if (!ok) console.error("[AliancaShow] organizar partes: diario nao gravou (sem espaco)")
    return ok
}
function anotar(loteId: string, entradas: EntradaDoDiario[]): boolean {
    const d = lerDiario()
    const l = d.find((x) => x.id === loteId)
    if (l) l.entradas.push(...entradas)
    else d.push({ id: loteId, em: Date.now(), entradas })
    return gravarDiario(d)
}
export const ultimoLote = (): Lote | null => lerDiario().slice(-1)[0] || null

const nomeTraduzido = (n: string) => (get(dictionary) as any)?.groups?.[n] || n

// ---------------------------------------------------------------- rodar

const PULADA: Omit<Decisao, "motivos"> = { acao: "pular", origem: null, rotulos: {} as Decisao["rotulos"], avisos: [] }

/** pulados agora (em uso, rascunho, so leitura, leitura que falhou): nao vao para a memoria e nao voltam na MESMA sessao da janela
 *  (senao o "proximas" ficaria preso neles); voltam ao reabrir a janela (revisao 1) */
const puladasAgora = { loteId: "", ids: new Set<string>() }
const NAO_DEU_PARA_LER = "não deu para ler"
/** depois das 20 consultas, quantas musicas a rodada ainda le (sem internet) para o "Faltam": aos poucos, sem segurar o fim da rodada num
 *  acervo grande (segunda revisao, 4). O que nao foi lido aparece como "ainda não lidas" e e lido nas proximas rodadas */
export const LEITURA_EXTRA = 60

export async function rodarLote() {
    const e0 = get(lotePartes)
    if (e0.fase === "rodando" || e0.fase === "aplicando") return
    const todas = !e0.ids
    const noArAgora = noAr().ids
    if (todas && algoNoAr()) return lotePartes.update((e) => ({ ...e, aviso: "Tem algo no telão. Organizar todas as músicas fica para depois do culto (limpe o telão e rode de novo)." }))
    if (e0.ids?.some((id) => noArAgora.has(id))) return lotePartes.update((e) => ({ ...e, aviso: "Esta música está no ar. Organize as partes depois de tirá-la do telão." }))

    parar = false
    // leva G: com a internet, no lote de todas, a rodada pula o que a memoria ja tem e faz ate 20 consultas. "Organizar so esta musica"
    // (o ⋮) ignora a memoria: e o caminho a mao. Sem a internet, tudo pela letra numa vez so, como antes
    const emRodadas = todas && e0.internet
    const loteId = e0.loteId || uid(8)
    if (puladasAgora.loteId !== loteId) {
        puladasAgora.loteId = loteId
        puladasAgora.ids = new Set()
    }
    let memoria: MemoriaDasConsultas = e0.internet ? lerMemoriaLocal() : {}
    const leve = get(shows) as { [id: string]: any }
    const lista = Object.entries(leve)
    // em uso na hora do clique (aberta, no roteiro, no ar, rascunho...): fora desta rodada, mas contadas nas puladas do resumo
    // (senao o resumo diria "Não falta nenhuma música" sem elas lidas; segunda revisao, 6)
    const puladas: { [motivo: string]: number } = {}
    const base = (e0.ids ? lista.filter(([id]) => e0.ids!.includes(id)) : lista)
        .filter(([id, s]) => {
            const motivo = todas ? motivoParaPular(situacaoDe(id), todas) : null
            const contaComoPulada = motivo && emRodadas && !pulaPelaMemoria(memoria[id], s?.timestamps?.modified ?? null, e0.refazer)
            if (motivo && (contaComoPulada || !emRodadas)) puladas[motivo] = (puladas[motivo] || 0) + 1
            return !motivo
        })
        .map(([id, s]) => ({ id, nome: String(s?.name || id), modificado: (s?.timestamps?.modified ?? null) as number | null }))
        .sort((a, b) => a.nome.localeCompare(b.nome))
    const candidatos = emRodadas ? proximaRodada(base, memoria, e0.refazer, puladasAgora.ids) : base
    const rodada = (e0.rodada || 0) + 1
    lotePartes.update((e) => ({ ...e, fase: "rodando", feito: 0, total: candidatos.length, consultas: 0, resumo: "", aviso: "", loteId, rodada, faltam: 0, naoLidas: 0, naoConsultadas: [] }))

    let consultas = 0
    let falhasSeguidas = 0
    let houveBloqueio = false
    let semResposta = false
    let geniusFora = false
    let ugEmPausa = false
    let lidasSoLer = 0
    const conta = { naoAchou: 0, falhou: 0, desistiu: 0, jaTinham: 0 }
    const itens: ItemDoLote[] = []
    const anotar = (id: string, resultado: string, modificado: number | null) => {
        if (e0.internet) memoria = anotarNaMemoria(memoria, id, resultado, modificado, Date.now())
    }
    const pularAgora = (id: string, motivo: string) => {
        puladas[motivo] = (puladas[motivo] || 0) + 1
        if (emRodadas) puladasAgora.ids.add(id)
    }
    const juntar = () => {
        const ids = new Set(itens.map((i) => i.showId))
        return (e: EstadoDoLote) => [...e.itens.filter((i) => !ids.has(i.showId)), ...itens]
    }
    for (const c of candidatos) {
        if (parar) break
        // depois das 20 consultas (ou com a internet sem responder) a rodada so LE o resto, sem internet, para saber quantas faltam de
        // verdade: as que ja tem partes vao para a memoria; as que precisam da internet ficam na fila ("precisa"). Nada vai para a lista
        const soLer = emRodadas && (rodadaCheia(consultas) || semResposta)
        if (soLer && (memoria[c.id]?.resultado === "precisa" || memoria[c.id]?.resultado === "falhou")) continue
        if (soLer && lidasSoLer++ >= LEITURA_EXTRA) break
        lotePartes.update((e) => ({ ...e, atual: c.nome }))
        try {
            const show = await lerShow(c.id)
            if (!show) {
                // fora da biblioteca: nada; leitura que falhou/estourou o prazo: pulada agora (volta)
                if (leve[c.id]) pularAgora(c.id, NAO_DEU_PARA_LER)
            } else {
                // com o show lido: bloqueada, so leitura, nao-musica (Biblia, agenda, aula...) ficam de fora (revisao M1)
                const sit = situacaoDe(c.id, show)
                const motivo = motivoParaPular(sit, todas)
                if (motivo) {
                    if (!soLer) itens.push({ showId: c.id, nome: c.nome, decisao: { ...PULADA, motivos: [motivo] }, mudancas: [], estado: "pulada", rodada })
                    const permanente = memoriaDoPulo(sit)
                    if (permanente) anotar(c.id, permanente, c.modificado)
                    else pularAgora(c.id, motivo)
                } else {
                    const m = musicaDe(show)
                    const precisa = decidir(m, { refazer: e0.refazer }).acao !== "pular"
                    if (!precisa) {
                        conta.jaTinham++
                        anotar(c.id, "sem-precisar", c.modificado)
                    } else if (!m.pais.length) anotar(c.id, "sem-precisar", c.modificado) // sem letra: volta se a musica mudar
                    if (soLer) {
                        if (precisa && m.pais.length) anotar(c.id, "precisa", c.modificado)
                    } else {
                        let internet: NonNullable<Parameters<typeof decidir>[1]>["internet"] = undefined
                        let consulta: Consulta = e0.internet ? "nao-consultada" : "desligada"
                        if (precisa && e0.internet && m.pais.length && !semResposta && !(emRodadas && rodadaCheia(consultas))) {
                            if (consultas > 0) await esperar(PAUSA_INTERNET_MS)
                            consultas++
                            lotePartes.update((e) => ({ ...e, consultas }))
                            const r = await letraDaInternet(m)
                            consulta = r.resultado
                            if (r.fontes?.Genius === "indisponivel") geniusFora = true
                            // UG recusou (403/429) ou esta na pausa de 10 min: a consulta segue so com o Genius (segunda revisao, 1)
                            if (r.fontes?.["Ultimate Guitar"] === "indisponivel" || r.fontes?.["Ultimate Guitar"] === "bloqueado") ugEmPausa = true
                            if (r.resultado === "bloqueado") houveBloqueio = true
                            // revisao 3/6: so 3 musicas SEGUIDAS sem resposta (rede ou recusa) encerram a rodada; uma falha sozinha nao
                            if (r.resultado === "falhou" || r.resultado === "bloqueado") {
                                falhasSeguidas++
                                if (falhasSeguidas >= FALHAS_SEGUIDAS) semResposta = true
                            } else falhasSeguidas = 0
                            if (r.resultado === "nao-achou" || r.resultado === "sem-rotulos") conta.naoAchou++
                            if ((r.resultado === "achou" || r.resultado === "sem-rotulos") && r.secoes) internet = { secoes: r.secoes, titulo: r.titulo, artista: r.artista }
                            anotar(c.id, r.resultado, c.modificado)
                            if (r.resultado === "falhou") {
                                // revisao 3: falhou TENTATIVAS_MAX rodadas seguidas = sai da fila automatica e fica na lista para o operador
                                if (emRodadas && desistiu(memoria[c.id])) {
                                    consulta = "desistiu"
                                    conta.desistiu++
                                } else conta.falhou++
                            }
                        } else if (precisa && e0.internet && m.pais.length && emRodadas) anotar(c.id, "precisa", c.modificado)
                        const decisao = decidir(m, { internet, consulta, refazer: e0.refazer, soEsta: !todas })
                        const mudancas = mudancasDe(m, decisao.rotulos, get(groups) as any, nomeTraduzido)
                        const estado: EstadoDoItem = decisao.acao === "pular" ? "pulada" : decisao.acao === "sem-mudanca" ? "sem-mudanca" : "revisar"
                        itens.push({ showId: c.id, nome: c.nome, decisao, mudancas, estado, consulta, rodada, modificado: c.modificado, soEsta: !todas })
                    }
                }
            }
        } catch (err) {
            console.error("[AliancaShow] organizar partes:", c.nome, err)
            pularAgora(c.id, NAO_DEU_PARA_LER)
        }
        const juntos = juntar()
        lotePartes.update((e) => ({ ...e, feito: e.feito + 1, itens: juntos(e) }))
        await folga()
    }
    if (e0.internet) gravarChave(CHAVE_CONSULTADAS, memoria)
    const faltando = emRodadas ? contarFaltam(base, memoria, e0.refazer, puladasAgora.ids) : { paraConsultar: [], naoLidas: [] }

    const avisos: string[] = []
    // a musica do ⋮ que ficou de fora diz por que
    if (!todas) itens.filter((i) => i.estado === "pulada" && i.decisao.motivos.length).forEach((i) => avisos.push(`“${i.nome}”: ${i.decisao.motivos.join(", ")}.`))
    if (houveBloqueio) avisos.push(todas ? "Um site recusou consultas (excesso de pedidos): essas músicas voltam na próxima rodada." : "O site recusou a consulta (excesso de pedidos): tente de novo daqui a pouco.")
    if (semResposta) avisos.push("A internet não está respondendo (3 músicas seguidas sem resposta): parei as consultas desta rodada; tente mais tarde.")
    if (geniusFora && ugEmPausa) avisos.push("Genius indisponível e Ultimate Guitar em pausa: a internet volta a ser consultada mais tarde.")
    else if (geniusFora) avisos.push("Genius indisponível: só Ultimate Guitar.")
    else if (ugEmPausa) avisos.push("Ultimate Guitar em pausa por uns 10 minutos (recusou por excesso de pedidos): só Genius.")
    const fechar = (aviso = "") => {
        // "Para revisar" guardado: os novos entram, os resolvidos nesta rodada saem
        guardarRevisar(
            itens.filter((i) => i.estado === "revisar"),
            itens.filter((i) => i.estado !== "revisar").map((i) => i.showId)
        )
        const achou = itens.filter((i) => i.consulta === "achou")
        const resumo = emRodadas
            ? resumoDaRodada({
                  rodada,
                  consultadas: consultas,
                  achadas: achou.length,
                  aplicadas: achou.filter((i) => i.estado === "aplicada").length,
                  paraRevisar: achou.filter((i) => i.estado === "revisar").length,
                  jaCertas: achou.filter((i) => i.estado === "sem-mudanca").length,
                  naoAchou: conta.naoAchou,
                  falhou: conta.falhou,
                  desistiu: conta.desistiu,
                  jaTinham: conta.jaTinham,
                  faltam: faltando.paraConsultar.length,
                  naoLidas: faltando.naoLidas.length,
                  puladas
              })
            : resumoDoLote(itens.map((i) => i.decisao.acao))
        const juntos = juntar()
        lotePartes.update((e) => ({
            ...e,
            fase: "fim",
            atual: "",
            itens: juntos(e),
            faltam: faltando.paraConsultar.length,
            naoLidas: faltando.naoLidas.length,
            naoConsultadas: faltando.paraConsultar.slice(0, MAX_NOMES_NAO_CONSULTADAS).map((f) => f.nome),
            aviso: [aviso, ...avisos].filter(Boolean).join(" "),
            resumo: (parar ? "Parado no meio. " : "") + resumo
        }))
    }

    // parou: nada mais e gravado (revisao M6); as certeiras ficam em "Para revisar"
    if (parar) return fechar("Nada foi gravado: as sugestões ficaram em “Para revisar”.")

    // aplicar as certeiras (ALTA da internet), conferindo de novo antes do backup e de cada musica (revisao A2)
    const certeiras = itens.filter((i) => i.decisao.acao === "aplicar" && i.mudancas.length)
    if (!certeiras.length) return fechar()
    if (todas && algoNoAr()) return fechar("Algo entrou no telão durante o lote: nada foi gravado. As sugestões ficaram em “Para revisar”; rode de novo depois do culto.")
    // revisao 8: backup novo a cada rodada (o mesmo backup automatico de antes); "Desfazer este lote" continua valendo para a sessao
    const chave = chaveDoBackup(loteId, rodada)
    if (backupFeito !== chave) {
        lotePartes.update((e) => ({ ...e, fase: "aplicando", atual: "backup antes de gravar…" }))
        const ok = await fazerBackup()
        if (!ok) return fechar(parar ? "Parado: nada foi gravado." : "O backup não terminou: nada foi aplicado. As sugestões ficaram em “Para revisar”.")
        backupFeito = chave
    }
    lotePartes.update((e) => ({ ...e, fase: "aplicando", atual: "gravando…" }))
    const g = await aplicarItens(certeiras, loteId, todas)
    certeiras.forEach((i) => {
        if (g.gravados.includes(i.showId)) i.estado = "aplicada"
        else i.estado = "revisar"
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
    let item = e.itens.find((i) => i.showId === showId)
    if (!item || item.mudou) return
    // guardado de antes: recalcula as mudancas agora (sob demanda)
    if (item.pendente) {
        const r = await completarItem(item)
        if (r === "falhou") return lotePartes.update((x) => ({ ...x, aviso: `Não deu para ler “${item!.nome}” agora. Tente de novo.` }))
        if (typeof r === "string") {
            guardarRevisar([], [showId])
            return lotePartes.update((x) => ({ ...x, itens: x.itens.filter((i) => i.showId !== showId), aviso: `“${item!.nome}” não precisa mais de mudança (ou não existe mais).` }))
        }
        const novo = r
        item = novo
        lotePartes.update((x) => ({ ...x, itens: x.itens.map((i) => (i.showId === showId ? novo : i)) }))
    }
    if (!item.mudancas.length) return
    const motivo = motivoParaPular(situacaoDe(showId, get(showsCache)[showId]), false)
    if (motivo) return lotePartes.update((x) => ({ ...x, aviso: `“${item.nome}” não foi gravada: ${motivo}.` }))
    parar = false
    // revisao 8: um backup por rodada (o que for aplicado a mao vale pela rodada em curso)
    const chave = chaveDoBackup(e.loteId, e.rodada)
    if (backupFeito !== chave) {
        lotePartes.update((x) => ({ ...x, atual: "backup antes de gravar…" }))
        if (!(await fazerBackup())) return lotePartes.update((x) => ({ ...x, atual: "", aviso: "O backup não terminou: nada foi aplicado." }))
        backupFeito = chave
    }
    const g = await aplicarItens([item], e.loteId, false)
    if (g.gravados.includes(showId)) {
        marcar(showId, "aplicada-a-mao")
        guardarRevisar([], [showId])
    } else lotePartes.update((x) => ({ ...x, atual: "", aviso: g.parou || `“${item.nome}” não foi gravada: ${g.fora[0]?.motivo || "mudou no meio"}.` }))
}
export const pularUm = (showId: string) => {
    marcar(showId, "pulada-a-mao")
    guardarRevisar([], [showId])
}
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

