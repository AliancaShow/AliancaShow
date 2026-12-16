// ----- AliançaShow · o projeto do culto recebe o roteiro do Sirvo (F0b, passo 4) -----
//
// Liga a decisão (aliancaSirvoMontagem.ts) e a conta (aliancaSirvoProjeto.ts)
// aos stores: acha, cria e liga o projeto do culto seguido, monta os blocos e
// mantém o projeto ligado em dia. Desenho: desenho-f0b-montar-projeto.md,
// §2.3, §2.5, §2.6 e as "Decisões do André".
//
// Regras deste arquivo:
//   - Cada passada é SÍNCRONA: lê `get(projects)`, decide, reconcilia e
//     escreve sem nenhum `await` no meio. Nada de guardar lista ou objeto para
//     aplicar depois: a nuvem troca todos os objetos.
//   - A escrita NÃO passa pelo `history`: não entra no Ctrl+Z do operador. Um
//     Ctrl+Z que desfaz o que o Sirvo pôs é curado na passada seguinte.
//   - Só escreve quando algo mudou (a conta é idempotente): a própria escrita
//     volta como "nada a fazer" e não forma laço.
//   - Nunca roda sem roteiro aceito do culto seguido.
//   - Momento protegido (culto no ar ou algo na tela, ver `protegido`): os
//     campos aplicam; a ORDEM só muda sozinha se a primeira posição que muda
//     vem depois de todo ponteiro vivo (bloco novo no fim etc.). Senão fica
//     pendente, a faixa diz o que mudou, e o operador aperta Aplicar.
//   - Mudou a ordem do projeto aberto: os ponteiros por posição (item aberto,
//     foco, saídas) seguem o MESMO objeto (aliancaSirvoPonteiros.ts), na mesma
//     passada, e o "abrir" por posição do celular é recusado por 30 s.

import { get, writable } from "svelte/store"
import { uid } from "uid"
import type { ProjectShowRef } from "../../types/Projects"
import { OutputHelper } from "../components/helpers/OutputHelper"
import type { Show } from "../../types/Show"
import { DEFAULT_ITEM_STYLE } from "../components/edit/scripts/itemHelpers"
import { setShow } from "../components/helpers/setShow"
import { activeFocus, activeProject, activeRename, activeShow, categories, contextActive, folders, loaded, outputs, outputSlideCache, projects, redoHistory, saved, selected, shows, showsCache, special, textCache, undoHistory } from "../stores"
import { showEstaSemLetra } from "./aliancaSemLetraLogica"
import { estruturaDoProjetoMudou } from "./aliancaControle"
import { garantirPastas } from "./aliancaPastas"
import { registrarPendenciaSirvo, sirvo, sirvoForcarAte, sirvoRoteiro, type Roteiro } from "./aliancaSirvo"
import { conferirDispensasSirvo, iniciarDispensasSirvo, marcasDispensadasSirvo } from "./aliancaSirvoDispensar"
import { decidirProjeto, soltarDoSirvo, type MotivoPergunta } from "./aliancaSirvoMontagem"
import { desfazListaDoProjeto, remapearPonteiros, type PonteirosDoProjeto } from "./aliancaSirvoPonteiros"
import { CATEGORIA_NOVAS, NOME_CATEGORIA_NOVAS, acaoDoRascunho, hashDaLetra, idDoRascunho, ligacoesVivas, perguntasEEsta, rascunhoDaLetra, type ContextoMusicas, type MusicaDoSirvo, type PerguntaEEsta } from "./aliancaSirvoMusicas"
import { aoSoltarUso, iniciarMaterialSirvo, prepararMaterial, sirvoMaterialEstado } from "./aliancaSirvoMaterial"
import { papelDoItem, reconciliar, resumirPendencia, textoDaPendencia, type MotivoPendente } from "./aliancaSirvoProjeto"
import { getAccess } from "./profile"
import { itensQueChegaram, nomeDaChegada, textoDaChegada } from "./aliancaSirvoChegadaLogica"
import { newToast } from "./common"
import { aoPedirPassadaDaLista, limparPendentesDaLista, prepararListasNoRoteiro, sincronizarListas, temListaPendente } from "./aliancaSirvoLista"

export type EstadoMontagem = {
    /** o projeto em que a faixa aparece (só quando ele está aberto) */
    projetoId: string | null
    situacao: "nenhuma" | "perguntar" | "varios_no_dia" | "ligado"
    motivo: MotivoPergunta | null
    eventId: string | null
    titulo: string
    blocos: number
    quantosNoDia: number
    /** o culto ao qual o projeto já está ligado (motivo "outro_culto"), se o Show o conhece */
    outroCulto: string
    /** a ordem nova não foi aplicada (só com situacao "ligado") */
    pendente: MotivoPendente | null
    /** o `pendente` é só do material de arquivo (entrada ou troca de bloco): não bloqueia os pedidos do operador (F2) */
    materialPendente: boolean
    /** o que está pendente, em texto curto ("Louvor mudou de lugar · bloco novo: Avisos") */
    resumo: string
    sumiram: number
    /** culto no ar ou algo na tela, com este projeto aberto: a ordem não muda agora */
    protegido: boolean
    /** F3: uma música nova do Sirvo tem o mesmo nome de uma da biblioteca — "é esta?" */
    eEsta: PerguntaEEsta | null
}

const VAZIO: EstadoMontagem = { projetoId: null, situacao: "nenhuma", motivo: null, eventId: null, titulo: "", blocos: 0, quantosNoDia: 0, outroCulto: "", pendente: null, materialPendente: false, resumo: "", sumiram: 0, protegido: false, eEsta: null }
export const sirvoMontagem = writable<EstadoMontagem>(VAZIO)
// F2: o pedido do operador não força o rev se já havia ordem alheia pendente
registrarPendenciaSirvo((eventId) => {
    const m = get(sirvoMontagem)
    // pendência SÓ do material não conta: forçar o rev do pedido não aplica o material (ele só entra no "Aplicar")
    return m.eventId === eventId && !!m.pendente && !m.materialPendente
})

const CHAVE_MEMORIA = "aliancaSirvoMontados"

// "Agora não" / "Entendi" / Desligar: a faixa some até o Show reabrir (culto + projeto)
const dispensados = new Set<string>()
const chaveDispensa = (eventId: string, projetoId: string) => `${eventId}|${projetoId}`

// ---------------------------------------------------------------- memória "já montei este culto"
// Fica no `special`, que o FreeShow salva junto com as configurações.

function lerMontados(): { [eventId: string]: string } {
    const m = get(special)?.[CHAVE_MEMORIA]
    return m && typeof m === "object" ? m : {}
}

function lembrarMontado(eventId: string, projetoId: string) {
    if (lerMontados()[eventId] === projetoId) return
    special.update((a) => {
        a[CHAVE_MEMORIA] = { ...(a[CHAVE_MEMORIA] || {}), [eventId]: projetoId }
        return a
    })
}

// ---------------------------------------------------------------- músicas (F3)
// "É esta?": a linha de música nova do Sirvo → o show que o operador disse que
// ela é. Fica no `special` (salvo com as configurações) e vai no catálogo como
// `sirvo_musicas` (aliancaCatalogo.ts): o Sirvo troca a nova pelo show_id real.

const CHAVE_LIGACOES = "aliancaSirvoNovas"
const eEstaDispensadas = new Set<string>()

export function lerLigacoesSirvo(): { [rmId: string]: string } {
    const m = get(special)?.[CHAVE_LIGACOES]
    return m && typeof m === "object" ? m : {}
}

/** o que a conta precisa da biblioteca; a ligação para um show apagado não conta (a linha volta a rascunho / pergunta) */
function contextoMusicas(): ContextoMusicas {
    const biblioteca = get(shows)
    const existe = (id: string) => !!biblioteca[id]
    return {
        existe,
        rascunho: (id) => biblioteca[id]?.category === CATEGORIA_NOVAS,
        ligacoes: ligacoesVivas(lerLigacoesSirvo(), existe)
    }
}

const todasAsMusicas = (r: Roteiro): MusicaDoSirvo[] => r.blocos.flatMap((b) => (Array.isArray(b.musicas) ? b.musicas : []))

// A memória dos rascunhos criados: linha → hash da letra com que o rascunho
// nasceu. Fica no `special`. Sem ela, um rascunho que o operador apagou
// voltaria a cada passada.
const CHAVE_RASCUNHOS = "aliancaSirvoRascunhos"

function lerRascunhosCriados(): { [rmId: string]: string } {
    const m = get(special)?.[CHAVE_RASCUNHOS]
    return m && typeof m === "object" ? m : {}
}

/**
 * Música nova com letra e sem show: o Show cria o RASCUNHO na categoria
 * "Novas do Sirvo" (id fixo `sn_<linha>`: dois passes não criam dois). Nunca
 * vai direto para a saída — no projeto aparece o aviso até o operador revisar
 * e mudar a categoria. Não fica salvo sozinho no disco: se o Show fechar sem
 * salvar, a passada seguinte cria de novo.
 *
 * Só roda quando este Show monta o culto de verdade (situação "ligado"). O
 * rascunho que o operador apagou não volta — só se a letra mudar no Sirvo. O
 * rascunho que ainda está em "Novas do Sirvo", sem ninguém mexer, é
 * reescrito quando a letra muda (aliancaSirvoMusicas.ts, `acaoDoRascunho`).
 */
function criarRascunhos(r: Roteiro) {
    if (getAccess("shows")?.global === "read") return
    const ctx = contextoMusicas()
    const biblioteca = get(shows)
    const memoria = lerRascunhosCriados()
    const lembrar: { [rmId: string]: string } = {}
    let escreveu = false
    for (const m of todasAsMusicas(r)) {
        if (m.show_id || !m.letra || ctx.ligacoes[m.id]) continue
        const id = idDoRascunho(m.id)
        const existente = biblioteca[id]
        const datas = existente?.timestamps
        const hash = hashDaLetra(m.letra)
        const acao = acaoDoRascunho({ existe: !!existente, aindaRascunho: existente?.category === CATEGORIA_NOVAS, mexido: !!datas?.modified && datas.modified !== datas.created }, memoria[m.id], hash)
        if (acao === "nada") continue
        if (acao === "criar" || acao === "reescrever") {
            if (!get(categories)[CATEGORIA_NOVAS]) {
                categories.update((c) => ({ ...c, [CATEGORIA_NOVAS]: { name: NOME_CATEGORIA_NOVAS, icon: "song" } }))
            }
            // ao reescrever, nome e data de criação ficam os da biblioteca (os dois stores do show concordam)
            const nome = acao === "reescrever" ? existente?.name || m.nome : m.nome
            setShow(id, rascunhoDaLetra(nome, m.letra, (acao === "reescrever" && datas?.created) || Date.now(), DEFAULT_ITEM_STYLE) as unknown as Show)
            console.info(`Sirvo: rascunho ${acao === "criar" ? "criado" : "reescrito (a letra mudou)"} em "${NOME_CATEGORIA_NOVAS}": ${m.nome}`)
            escreveu = true
        }
        lembrar[m.id] = hash
    }
    if (escreveu) saved.set(false)
    if (Object.keys(lembrar).length) {
        special.update((a) => {
            a[CHAVE_RASCUNHOS] = { ...(a[CHAVE_RASCUNHOS] || {}), ...lembrar }
            return a
        })
    }
}

/** a primeira pergunta "é esta?" do culto seguido (uma de cada vez) */
function primeiraEEsta(r: Roteiro): PerguntaEEsta | null {
    const cats = get(categories)
    const deMusica = new Set(
        Object.entries(cats || {})
            .filter(([, c]) => c?.icon === "song")
            .map(([id]) => id)
    )
    // "Não é" desta sessão, e a linha que o operador tirou do projeto (aliancaSirvoDispensar.ts): não pergunta
    const dispensadas = new Set([...eEstaDispensadas, ...marcasDispensadasSirvo(r.event_id)])
    return perguntasEEsta(todasAsMusicas(r), get(shows) as any, deMusica, contextoMusicas().ligacoes, dispensadas, (id) => showEstaSemLetra(id, get(shows), cats, get(showsCache), get(textCache)))[0] || null
}

/** "É esta": liga a música nova do Sirvo a este show (vale no projeto já, e no Sirvo na próxima publicação do catálogo) */
export function ligarMusicaSirvo(rmId: string, showId: string) {
    if (!rmId || !showId || !get(shows)[showId]) return
    special.update((a) => {
        a[CHAVE_LIGACOES] = { ...(a[CHAVE_LIGACOES] || {}), [rmId]: showId }
        return a
    })
    agendar(0)
}

/** "Não é": não pergunta de novo desta linha até o Show reabrir */
export function dispensarEEstaSirvo(rmId: string) {
    eEstaDispensadas.add(rmId)
    publicar({ ...get(sirvoMontagem), eEsta: null })
}

// ---------------------------------------------------------------- o que está no ar

/** as saídas que mostram slide ou fundo (a de palco não conta) */
function saidasComAlgo(): any[] {
    return Object.values(get(outputs) || {}).filter((o: any) => o && o.enabled && !o.stageOutput && (o.out?.slide || o.out?.background))
}

/**
 * Momento protegido: a ORDEM deste projeto não muda agora.
 *   - o culto seguido está no ar no Sirvo (aberto ou não: é o projeto dele); ou
 *   - há algo na tela e este projeto está aberto; ou
 *   - há na tela um slide que guardou a posição de um item de projeto
 *     (`projectIndex`): não dá para saber de qual projeto ele veio, e o
 *     "próximo" usa essa posição sem conferir o id (OutputHelper).
 */
function protegido(projetoId: string) {
    if (get(sirvo).roteiroNoAr) return true
    const naTela = saidasComAlgo()
    if (!naTela.length) return false
    return get(activeProject) === projetoId || naTela.some((o) => typeof o.out?.slide?.projectIndex === "number")
}

/** há na tela um slide que guardou a posição de um item de projeto (não dá para saber de qual) */
function saidaComPosicao() {
    return saidasComAlgo().some((o) => typeof o.out?.slide?.projectIndex === "number")
}

/** posições usadas por um ponteiro vivo neste projeto: o cabeçalho ativo nunca sai */
function ativosNo(projetoId: string): number[] {
    if (get(activeProject) !== projetoId) return []
    const posicoes = [get(activeShow)?.index, get(activeFocus)?.index]
    Object.values(get(outputs) || {}).forEach((o: any) => posicoes.push(o?.out?.slide?.projectIndex))
    return posicoes.filter((i): i is number => typeof i === "number" && i >= 0)
}

/** posições que as SAÍDAS apontam neste projeto (no ar de verdade; aberto no centro ou foco não contam) */
function noArNo(projetoId: string): number[] {
    if (get(activeProject) !== projetoId) return []
    const posicoes: unknown[] = Object.values(get(outputs) || {}).map((o: any) => o?.out?.slide?.projectIndex)
    return posicoes.filter((i): i is number => typeof i === "number" && i >= 0)
}

/**
 * Os ponteiros por posição do projeto aberto, lidos ANTES da conta (que muda o
 * id de lápide e duplicata no próprio objeto). Só os coerentes: um ponteiro
 * cujo item não bate com o id (ex.: slide de outro projeto, ou a posição já
 * velha) não é tocado; trocar o id dele abriria outro item no centro.
 */
function lerPonteiros(projetoId: string, itens: ProjectShowRef[]): PonteirosDoProjeto | null {
    if (get(activeProject) !== projetoId) return null
    const coerente = (p: { index?: number; id?: string } | null | undefined) => (p && typeof p.index === "number" && p.index >= 0 && itens[p.index]?.id === p.id ? { index: p.index, id: p.id } : null)
    const saidas: { [id: string]: number } = {}
    Object.entries(get(outputs) || {}).forEach(([id, o]: [string, any]) => {
        const s = o?.out?.slide
        if (s && typeof s.projectIndex === "number" && s.projectIndex >= 0 && itens[s.projectIndex]?.id === s.id) saidas[id] = s.projectIndex
    })
    // o slide guardado ao limpar a tela (clear.ts): o "próximo" volta a usá-lo
    const limpos: { [id: string]: number } = {}
    Object.entries(get(outputSlideCache) || {}).forEach(([id, s]: [string, any]) => {
        if (s && typeof s.projectIndex === "number" && s.projectIndex >= 0 && itens[s.projectIndex]?.id === s.id) limpos[id] = s.projectIndex
    })
    return { ativo: coerente(get(activeShow)), foco: coerente(get(activeFocus)), saidas, limpos }
}

// Durante um arrasto a ordem espera: o "soltar" usa a posição de quando começou.
// O arrasto é HTML5, e o Chromium não manda mouseup depois do drop (§2.5).
let arrastando = false
let arrastoTimer: ReturnType<typeof setTimeout> | null = null
function fimDoArrasto() {
    if (!arrastando) return
    arrastando = false
    if (arrastoTimer) clearTimeout(arrastoTimer)
    agendar(300)
}

// ---------------------------------------------------------------- escrita

/**
 * Escreve no store numa passada só, fora do history, e na mesma passada (sem
 * `await`) leva cada ponteiro por posição para onde o MESMO objeto foi parar:
 * item aberto, foco e a posição guardada em cada saída. A saída só é tocada se
 * a posição dela mudou (e trocar só a posição não reenvia o slide: ver
 * Output.svelte). Com a ordem mudada, a seleção, o menu de contexto e o
 * renomear de um item do projeto são fechados, o cache de 50 ms do item ativo
 * (OutputHelper) é esquecido e o celular é avisado.
 */
function escrever(projetoId: string, antes: ProjectShowRef[], depois: ProjectShowRef[], extra: { ligar?: { eventId: string }; ponteiros?: PonteirosDoProjeto | null } = {}) {
    const estrutura = depois !== antes

    projects.update((a) => {
        const p = a[projetoId]
        if (!p) return a
        p.shows = [...depois]
        if (extra.ligar) p.sirvo = { eventId: extra.ligar.eventId, montadoEm: Date.now() }
        p.modified = Date.now()
        return a
    })

    // A ordem mudou: o Ctrl+Z das mudanças anteriores na lista devolveria a
    // ordem velha (vale também fora do culto: o culto pode começar depois).
    if (estrutura) esquecerDesfazerDaLista(projetoId)

    // os ponteiros só existem no projeto aberto, e só se ainda são do projeto aberto
    const ponteiros = extra.ponteiros
    if (!ponteiros || get(activeProject) !== projetoId) return

    const r = remapearPonteiros(antes, depois, ponteiros)
    if (r.perdidos) console.warn("Sirvo: um ponteiro do projeto apontava para um item que saiu da lista", r.perdidos)
    const { ativo, foco } = r
    if (ativo) activeShow.update((s) => (s && s.id === ponteiros.ativo?.id ? { ...s, index: ativo.index, id: ativo.id } : s))
    if (foco) activeFocus.update((f) => (f && f.id === ponteiros.foco?.id ? { ...f, index: foco.index, id: foco.id } : f))
    const saidas = Object.entries(r.saidas)
    if (saidas.length) {
        outputs.update((a) => {
            for (const [id, i] of saidas) {
                const slide = a[id]?.out?.slide
                if (slide) a[id].out!.slide = { ...slide, projectIndex: i }
            }
            return a
        })
    }
    const limpos = Object.entries(remapearPonteiros(antes, depois, { saidas: ponteiros.limpos }).saidas)
    if (limpos.length) {
        outputSlideCache.update((a) => {
            for (const [id, i] of limpos) if (a?.[id]) a[id] = { ...a[id], projectIndex: i }
            return a
        })
    }

    if (!estrutura) return
    OutputHelper.esquecerItemAtivo()
    if (get(selected)?.id === "show") selected.set({ id: null, data: [] })
    if (get(contextActive)) contextActive.set(false)
    if (String(get(activeRename) || "").startsWith("show_")) activeRename.set(null)
    try {
        estruturaDoProjetoMudou()
    } catch (erro) {
        falhaAlta("sirvo-avisar-ordem", erro)
    }
}

/**
 * O Sirvo mudou a ordem: o Ctrl+Z das mudanças anteriores na lista deste
 * projeto devolveria a ordem VELHA (a lista inteira, clonada), e com o culto
 * no ar o item aberto e o telão ficariam apontando para outro item. Essas
 * entradas saem; o resto do desfazer (slides, textos, outros projetos) fica.
 */
function esquecerDesfazerDaLista(projetoId: string) {
    const antes = get(undoHistory).length + get(redoHistory).length
    undoHistory.update((a) => a.filter((h) => !desfazListaDoProjeto(h, projetoId)))
    redoHistory.update((a) => a.filter((h) => !desfazListaDoProjeto(h, projetoId)))
    const tiradas = antes - get(undoHistory).length - get(redoHistory).length
    if (tiradas) console.info(`Sirvo: a ordem do culto mudou no ar; ${tiradas} passo(s) do Ctrl+Z da lista deste projeto foram esquecidos`)
}

// trava contra laço: se a conta deixar de ser idempotente, o Show não reescreve o projeto a cada segundo
let escritasSeguidas = 0
let ultimaEscrita = 0
/** olha SEM contar: a próxima escrita seria aceita? (a conta do material muda objetos no lugar; sem poder escrever, nem começa) */
function podeEscreverAgora() {
    return Date.now() - ultimaEscrita >= 3_000 || escritasSeguidas < 5
}
function podeEscrever() {
    const agora = Date.now()
    escritasSeguidas = agora - ultimaEscrita < 3_000 ? escritasSeguidas + 1 : 1
    ultimaEscrita = agora
    if (escritasSeguidas <= 5) return true
    if (escritasSeguidas === 6) falhaAlta("sirvo-trava-laco", "o projeto do culto mudou a cada passada; o Sirvo parou de escrever até ele ficar quieto")
    return false
}

/**
 * De onde a hora dos cabeçalhos conta: do Iniciar, se o culto já começou; senão
 * do horário marcado. É o que o Sirvo web mostra (teste do André, 08/nov: o
 * culto iniciado às 13h29 aparecia no Show como "TEste 18:00" contando 4h30).
 * Muda uma vez no Iniciar (e no Reiniciar), não a cada bloco concluído.
 */
const inicioDoPlano = (r: { comeca_em: string; iniciado_em?: string | null }) => r.iniciado_em || r.comeca_em

// ---------------------------------------------------------------- a passada

type Pedido = { montar?: string; forcar?: string }

/** liga o projeto a este culto e monta os blocos (projeto vazio, ou o operador apertou Montar) */
function ligarEMontar(projetoId: string, r: Roteiro): string | null {
    const projeto = get(projects)[projetoId]
    if (!projeto) return "O projeto não existe mais."
    const itens = projeto.shows || []
    // Sem cabeçalho do Sirvo no projeto, a montagem só ACRESCENTA no fim (o que
    // era do operador fica todo no topo): nenhuma posição muda, nem no ar. Com
    // cabeçalhos de outro culto, ela mexeria na ordem: só fora do culto.
    if (protegido(projetoId) && itens.some((i) => papelDoItem(i))) return "Com o culto no ar ou algo na tela, este projeto não pode ser remontado agora. Limpe a tela e tente de novo."
    const ponteiros = lerPonteiros(projetoId, itens)
    const res = reconciliar(itens, r.blocos, { ativos: ativosNo(projetoId), forcar: true, comecaEm: inicioDoPlano(r), musicas: contextoMusicas(), dispensadas: marcasDispensadasSirvo(r.event_id) })
    escrever(projetoId, itens, res.itens, { ligar: { eventId: r.event_id }, ponteiros })
    lembrarMontado(r.event_id, projetoId)
    dispensados.delete(chaveDispensa(r.event_id, projetoId))
    return null
}

/**
 * 30/nov (Andre, aprovo 2): com o culto no ar, o que o Sirvo pos no projeto nesta passada vira aviso
 * ("Novo item: X chegou"). A montagem (criar, ligarEMontar) nao passa por aqui: nao avisa o culto inteiro.
 */
function avisarChegadas(r: Roteiro, antes: (ProjectShowRef | null)[], depois: ProjectShowRef[]) {
    if (!r.iniciado_em || r.encerrado_em) return
    try {
        const chegaram = itensQueChegaram(antes, depois)
        if (!chegaram.length) return
        const todos = get(shows)
        newToast(textoDaChegada(chegaram.map((c) => nomeDaChegada(c, (id) => todos[id]?.name))))
    } catch (erro) {
        falhaAlta("sirvo-chegada", erro)
    }
}

/**
 * O projeto já ligado: campos sempre. A ordem: fora do momento protegido,
 * sempre; nele, sozinha só depois de todo ponteiro vivo (a conta decide pelos
 * `ativos`), ou com Aplicar (`forcar`). Nunca no meio de um arrasto.
 */
function atualizarLigado(projetoId: string, r: Roteiro, forcar: boolean, forcarMaterial = false) {
    // F3: o que o operador tirou do projeto (aliancaSirvoDispensar.ts), conferido
    // ANTES de ler a lista: a marca que voltou pode perder a marca aqui mesmo
    const dispensadas = conferirDispensasSirvo(r.event_id, projetoId, r)
    const itens = get(projects)[projetoId]?.shows || []
    const aberto = get(activeProject) === projetoId
    const prot = protegido(projetoId)
    // daqui até o fim do `escrever` é tudo síncrono: lido, contado e escrito sem pausa
    const ponteiros = lerPonteiros(projetoId, itens)
    // a foto ANTES da conta: reconciliar e o material trocam id no proprio objeto (troca de versao, lapide)
    const antesDaConta = itens.map((i) => i && { ...i })
    const res = reconciliar(itens, r.blocos, { ativos: ativosNo(projetoId), protegido: prot, forcar, comecaEm: inicioDoPlano(r), musicas: contextoMusicas(), dispensadas })

    let depois = res.itens
    let pendente = res.motivo
    if (depois !== itens) {
        if (aberto && arrastando) {
            // o "soltar" usa a posição de quando o arrasto começou: tenta de novo no dragend
            depois = itens
            pendente = null
        } else if (!aberto && prot && saidaComPosicao()) {
            // projeto fechado e um slide na tela que guardou uma posição: não dá
            // para saber se é deste projeto; espera o projeto ser aberto
            depois = itens
            pendente = "no_ar"
        }
    }

    // F5: o material de arquivo do Sirvo (marca `sirvoMaterial`), DENTRO do bloco escolhido no Sirvo
    // ou em "Fora do roteiro". Só quando nada mais mexe na lista nesta passada (a ordem dos blocos
    // não mudou e nada está pendente): as posições dos ponteiros (`ativosNo`) são as do projeto de
    // agora. Sai só sem ponteiro vivo depois dele; entra/troca de bloco sob a trava do momento
    // protegido (a das músicas) e, se alcança um ponteiro vivo, fica pendente até o "Aplicar" desta
    // faixa (`forcarMaterial`: só esse botão libera, nunca um pedido do operador). Nunca no meio de um arrasto.
    let material: ReturnType<typeof prepararMaterial> = null
    let materialPendente = false
    if (depois === itens && !pendente && !(aberto && arrastando) && podeEscreverAgora()) {
        try {
            material = prepararMaterial(projetoId, r, itens, { ativos: ativosNo(projetoId), ativosNoAr: noArNo(projetoId), protegido: prot, congelarRemocao: !aberto && prot && saidaComPosicao(), forcar: forcarMaterial })
        } catch (erro) {
            falhaAlta("sirvo-material", erro)
        }
        if (material) depois = material.itens
        // o material que entraria (ou mudaria de bloco) alcança um ponteiro vivo: espera o "Aplicar", como a ordem das músicas
        if (material?.pendente) {
            pendente = "no_ar"
            materialPendente = true
        }
    }

    // Leva K (Lista do Sirvo): o item da Apresentação da Lista dentro do bloco, sob a MESMA trava do material.
    // Só quando nada mais mexeu na lista nesta passada (as posições de `ativosNo` são as do projeto de agora).
    let listas: ReturnType<typeof prepararListasNoRoteiro> = null
    if (depois === itens && !pendente && !(aberto && arrastando) && podeEscreverAgora()) {
        try {
            listas = prepararListasNoRoteiro(projetoId, r, itens, { ativos: ativosNo(projetoId), protegido: prot, forcar: forcarMaterial })
        } catch (erro) {
            falhaAlta("sirvo-lista-roteiro", erro)
        }
        if (listas) depois = listas.itens
        if (listas?.pendente) {
            pendente = "no_ar"
            materialPendente = true
        }
    }

    // a conta já mexeu nos objetos (campos, lápide, duplicata): grava mesmo com a ordem pendente
    if ((res.mudouCampos || material?.mudouCampos || listas?.mudouCampos || depois !== itens) && podeEscrever()) {
        escrever(projetoId, itens, depois, { ponteiros })
        material?.commit()
        listas?.commit()
        avisarChegadas(r, antesDaConta, depois)
    } else if (material && !material.mudou) {
        material.commit()
    }
    // o fim dos 30 s do item apagado no Sirvo: passa de novo quando vencer
    if (material?.reavaliarEm) agendar(material.reavaliarEm + 100)

    const resumo = pendente ? textoDaPendencia(resumirPendencia(depois, r.blocos, { dispensadas })) || (materialPendente ? material?.textoTrocaPendente || listas?.texto || "material novo ou em outro bloco" : "") : ""
    return { pendente, resumo, sumiram: res.sumiram, protegido: prot, materialPendente }
}

function passada(pedido: Pedido = {}): string | null {
    if (!get(loaded)) return null
    const e = get(sirvo)
    const r = get(sirvoRoteiro)
    if (!r || !e.cultoId || r.event_id !== e.cultoId || !Array.isArray(r.blocos)) {
        publicar(VAZIO)
        limparPendentesDaLista()
        return null
    }
    // perfil sem permissão de editar projetos: o Show não escreve nada
    if (getAccess("projects")?.global === "read") {
        publicar(VAZIO)
        limparPendentesDaLista()
        return null
    }

    const decisao = decidirProjeto({ eventId: r.event_id, comecaEm: r.comeca_em, blocos: r.blocos.length, cultos: e.cultos, projetos: get(projects), pastas: get(folders), montados: lerMontados() })

    // F3: os rascunhos das músicas novas existem antes da conta (aparecem como
    // aviso) — mas só quando este Show monta o culto de verdade ("ligado"):
    // o PC que só acompanha, ou que ainda está sendo perguntado, não cria nada.
    const vaiLigar = decisao.acao === "criar" || decisao.acao === "montar" || decisao.acao === "reconciliar" || (decisao.acao === "perguntar" && pedido.montar === decisao.projetoId)
    if (vaiLigar) {
        try {
            criarRascunhos(r)
        } catch (erro) {
            falhaAlta("sirvo-rascunho", erro)
        }
    }
    const base: EstadoMontagem = { ...VAZIO, eventId: r.event_id, titulo: r.titulo || e.cultoTitulo || "", blocos: r.blocos.length, eEsta: primeiraEEsta(r) }
    // Leva K: só a reconciliação mantém a linha "<Lista> atualizou [Aplicar]"
    if (decisao.acao !== "reconciliar") limparPendentesDaLista()

    switch (decisao.acao) {
        case "nada":
            publicar(base)
            return null

        case "varios_no_dia": {
            const visivel = decisao.projetoId && !dispensados.has(chaveDispensa(r.event_id, decisao.projetoId))
            publicar(visivel ? { ...base, projetoId: decisao.projetoId, situacao: "varios_no_dia", quantosNoDia: decisao.quantos } : base)
            return pedido.montar ? "Há mais de um culto neste dia: a montagem automática ainda não cobre esse caso." : null
        }

        case "criar": {
            // a lista vem pronta da conta: o projeto nasce montado, numa escrita só
            const pasta = garantirPastas(decisao.pastas).id
            const id = uid()
            const itens = reconciliar([], r.blocos, { forcar: true, comecaEm: inicioDoPlano(r), musicas: contextoMusicas(), dispensadas: marcasDispensadasSirvo(r.event_id) }).itens
            projects.update((a) => {
                a[id] = { name: decisao.nome, parent: pasta, created: Date.now(), modified: Date.now(), shows: itens, sirvo: { eventId: r.event_id, montadoEm: Date.now() } }
                return a
            })
            lembrarMontado(r.event_id, id)
            publicar({ ...base, projetoId: id, situacao: "ligado" })
            return null
        }

        case "montar": {
            const erro = ligarEMontar(decisao.projetoId, r)
            publicar({ ...base, projetoId: decisao.projetoId, situacao: erro ? "nenhuma" : "ligado" })
            return erro
        }

        case "perguntar": {
            const id = decisao.projetoId
            if (pedido.montar === id) {
                const erro = ligarEMontar(id, r)
                if (!erro) {
                    publicar({ ...base, projetoId: id, situacao: "ligado" })
                    return null
                }
                publicarPergunta(base, id, decisao.motivo)
                return erro
            }
            publicarPergunta(base, id, decisao.motivo)
            return null
        }

        case "reconciliar": {
            const id = decisao.projetoId
            // Leva K: as Apresentações das Listas do roteiro (só aqui: o PC que monta o culto). Antes do projeto: o item
            // da Lista só entra no bloco quando a Apresentação existe. Durante um arrasto, espera (o fim do arrasto passa de novo)
            try {
                if (!arrastando) sincronizarListas(r)
            } catch (erro) {
                falhaAlta("sirvo-lista", erro)
            }
            // o próprio pedido do operador (F2) entra mesmo no momento protegido
            const res = atualizarLigado(id, r, pedido.forcar === id || Number(r.rev) <= sirvoForcarAte(r.event_id), pedido.forcar === id)
            lembrarMontado(r.event_id, id)
            publicar({ ...base, projetoId: id, situacao: "ligado", pendente: res.pendente, materialPendente: res.materialPendente, resumo: res.resumo, sumiram: res.sumiram, protegido: res.protegido })
            return null
        }
    }
}

function publicarPergunta(base: EstadoMontagem, projetoId: string, motivo: MotivoPergunta) {
    if (dispensados.has(chaveDispensa(base.eventId!, projetoId))) return publicar(base)
    let outroCulto = ""
    if (motivo === "outro_culto") {
        const outro = get(projects)[projetoId]?.sirvo?.eventId
        outroCulto = get(sirvo).cultos.find((c) => c.event_id === outro)?.titulo || ""
    }
    publicar({ ...base, projetoId, situacao: "perguntar", motivo, outroCulto, protegido: protegido(projetoId) })
}

function publicar(novo: EstadoMontagem) {
    const atual = get(sirvoMontagem)
    const igual = (k: keyof EstadoMontagem) => (k === "eEsta" ? JSON.stringify(atual.eEsta) === JSON.stringify(novo.eEsta) : atual[k] === novo[k])
    if ((Object.keys(novo) as (keyof EstadoMontagem)[]).every(igual)) return
    sirvoMontagem.set(novo)
}

// Uma passada por vez, no máximo uma por segundo para mudanças do projeto e da
// tela; o roteiro novo passa na frente.
let timer: ReturnType<typeof setTimeout> | null = null
let vencimento = 0
function agendar(atraso: number) {
    const quando = Date.now() + atraso
    if (timer && vencimento <= quando) return
    if (timer) clearTimeout(timer)
    vencimento = quando
    timer = setTimeout(() => {
        timer = null
        try {
            passada()
        } catch (erro) {
            falhaAlta("sirvo-montar-projeto", erro)
        }
    }, atraso)
}

/** Chamado uma vez na inicialização (startup.ts). */
let iniciado = false
export function iniciarMontagemSirvo() {
    if (iniciado) return
    iniciado = true
    // Quem assina não pode lançar erro: o `set` roda os assinantes na hora, e um
    // erro ali trava a fila de stores do app inteiro. `agendar` só arma um timer.
    const seguro = (atraso: number) => () => {
        try {
            agendar(atraso)
        } catch (erro) {
            falhaAlta("sirvo-agendar", erro)
        }
    }
    sirvoRoteiro.subscribe(seguro(0))
    projects.subscribe(seguro(1_000))
    activeProject.subscribe(seguro(1_000))
    // F3: a carência da música tirada venceu, a fila andou, o operador respondeu: a passada confere
    iniciarDispensasSirvo(seguro(0))
    // F5: chegou arquivo do Sirvo, ou a fila andou: a passada confere o que entra e o que sai
    sirvoMaterialEstado.subscribe(seguro(0))
    iniciarMaterialSirvo()
    // troca de versão esperando o item em uso: quando o uso baixa, uma passada
    aoSoltarUso(() => agendar(500))
    // F3: a música apareceu (criada, importada, rascunho aprovado): o aviso vira ela
    shows.subscribe(seguro(1_000))
    // a tela limpou ou o culto encerrou: a ordem pendente pode entrar
    // Leva K: a Apresentação da Lista saiu do ar: o que esperava entra sozinho (D2)
    aoPedirPassadaDaLista(() => agendar(0))
    outputs.subscribe(() => {
        try {
            if (get(sirvoMontagem).pendente === "no_ar" || temListaPendente()) agendar(1_000)
        } catch (erro) {
            falhaAlta("sirvo-agendar", erro)
        }
    })

    window.addEventListener(
        "dragstart",
        () => {
            arrastando = true
            if (arrastoTimer) clearTimeout(arrastoTimer)
            // rede de segurança: um dragend perdido não pode travar a ordem para sempre
            arrastoTimer = setTimeout(fimDoArrasto, 30_000)
        },
        true
    )
    window.addEventListener("dragend", fimDoArrasto, true)
    window.addEventListener("drop", () => setTimeout(fimDoArrasto, 0), true)
}

// ---------------------------------------------------------------- botões da faixa

/** "Montar": liga este projeto ao culto seguido e monta os blocos. Devolve o erro, se houver. */
export function montarSirvoAqui(projetoId: string): string | null {
    try {
        return passada({ montar: projetoId })
    } catch (erro) {
        falhaAlta("sirvo-montar", erro)
        return "Não consegui montar os blocos."
    }
}

/**
 * "Aplicar": a ordem nova (ou a remoção de muitos blocos), inclusive com o culto
 * no ar. Uma passada síncrona: lê o projeto de agora e o roteiro mais novo,
 * conta, escreve e leva os ponteiros junto. O que está no telão continua no ar.
 */
export function aplicarOrdemSirvo(projetoId: string): string | null {
    if (get(activeProject) !== projetoId) return "Abra o projeto do culto para aplicar a ordem nova."
    if (arrastando) return "Termine de arrastar e aplique de novo."
    try {
        return passada({ forcar: projetoId })
    } catch (erro) {
        falhaAlta("sirvo-aplicar-ordem", erro)
        return "Não consegui aplicar a ordem nova."
    }
}

/** "Agora não" / "Entendi": a faixa deste culto some neste projeto até o Show reabrir */
export function dispensarFaixaSirvo(eventId: string | null, projetoId: string) {
    if (!eventId) return
    dispensados.add(chaveDispensa(eventId, projetoId))
    publicar({ ...get(sirvoMontagem), situacao: "nenhuma", motivo: null })
}

/**
 * "Desligar do Sirvo": os cabeçalhos viram seções comuns, destrancadas, e nada
 * sai do lugar. A memória de "já montado" fica: o Show não remonta sozinho.
 */
export function desligarDoSirvo(projetoId: string) {
    const projeto = get(projects)[projetoId]
    if (!projeto?.sirvo) return
    const eventId = projeto.sirvo.eventId

    const aberto = get(activeProject) === projetoId
    const mostrado = aberto ? (projeto.shows || [])[get(activeShow)?.index ?? -1] : undefined
    const idAntes = mostrado?.id

    projects.update((a) => {
        const p = a[projetoId]
        if (!p) return a
        const lista = p.shows || []
        soltarDoSirvo(lista, () => uid(5))
        p.shows = [...lista]
        p.sirvo = null
        p.modified = Date.now()
        return a
    })

    // o cabeçalho ativo trocou de id: o destaque acompanha
    if (mostrado && idAntes !== mostrado.id && get(activeShow)?.id === idAntes) activeShow.update((s) => (s ? { ...s, id: mostrado.id } : s))
    if (eventId) dispensados.add(chaveDispensa(eventId, projetoId))
    agendar(0)
}
