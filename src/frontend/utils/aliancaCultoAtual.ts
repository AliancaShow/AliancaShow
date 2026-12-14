// Leva E (E4, culto de 6/dez): os EFEITOS do "Mostrar na biblioteca" e do "Adicionar no culto atual" (botao direito num item do roteiro de um
// culto anterior). A conta esta em aliancaCultoAtualLogica.ts. Sem `.subscribe` no nivel do modulo (a janela de saida importa a arvore de
// stores); quem registra os itens do menu e aliancaMenuCulto.ts.
import { get, writable } from "svelte/store"
import { activeDrawerTab, activeMediaTagFilter, activeProject, categories, drawerTabsData, folders, media, mediaTags, projects, shows } from "../stores"
import { history } from "../components/helpers/history"
import { doesMediaExist } from "../components/helpers/media"
import { cultoDoProjeto } from "./agendas"
import { buscaDaBiblioteca, soSemLetraNaBiblioteca, tipoDaBiblioteca } from "./aliancaBibliotecaEstado"
import { toqueRepetido } from "./aliancaBibliotecaLogica"
import { categoriaDe, chaveNoMedia, naBiblioteca } from "./aliancaBibliotecaMidiaLogica"
import { avisoDeAdicionado, blocoDoItem, copiaDoItem, escolherCultoAtual, tipoNaBiblioteca, type CandidatoAoCultoAtual } from "./aliancaCultoAtualLogica"
import { duplicarBiblias } from "./aliancaColarRoteiro"
import { escolherBloco } from "./aliancaEscolherBloco"
import { gravarNoDisco } from "./aliancaGravarShow"
import { inserirNoBloco } from "./aliancaPortaRoteiroLogica"
import { falhaAlta } from "./aliancaFalha"
import { dataDoCulto } from "./aliancaPastas"
import { abaDaPasta, PASTA_RAIZ } from "./aliancaPastasMidiaLogica"
import { vigiarProjetoFechado } from "./aliancaPonteiros"
import { ehAvisoDeMusica } from "./aliancaRoteiroAvisos"
import { horaDoNomeDoProjeto, hojeLocalISO } from "./aliancaSeletorLogica"
import { categoriasDeMusica } from "./aliancaSemLetraLogica"
import { sirvo } from "./aliancaSirvo"
import { newToast } from "./common"
import { getAccess } from "./profile"

const ehLinha = (it: any) => ehAvisoDeMusica(it)

// ---------------------------------------------------------------- qual e o culto atual

/** o projeto do culto atual (regra em escolherCultoAtual), ou null. Os argumentos so existem para o Svelte reavaliar quando os stores mudam */
export function cultoAtualDe(todos = get(projects), pastas = get(folders), estadoSirvo = get(sirvo), agora: Date = new Date()): string | null {
    try {
        const vivas = Object.fromEntries(Object.entries(pastas || {}).filter(([, f]: [string, any]) => !f?.deleted))
        const seguido = estadoSirvo?.cultoId || null
        const comecaSeguido = seguido ? estadoSirvo.cultos?.find((c: any) => c.event_id === seguido)?.comeca_em : null
        const candidatos: CandidatoAoCultoAtual[] = []
        for (const [id, p] of Object.entries(todos || {}) as [string, any][]) {
            if (!p || p.deleted) continue
            const eventId = p.sirvo?.eventId || null
            // o projeto do culto seguido vale pela data do Sirvo quando nao mora numa pasta de agenda
            const cultoId = cultoDoProjeto(id, todos as any, vivas as any)?.cultoId || (eventId && eventId === seguido && comecaSeguido ? dataDoCulto(comecaSeguido) : null)
            if (!cultoId) continue
            candidatos.push({ id, cultoId, hora: horaDoNomeDoProjeto(p.name || ""), eventId })
        }
        return escolherCultoAtual({ candidatos, hoje: hojeLocalISO(agora), agoraMin: agora.getHours() * 60 + agora.getMinutes(), eventIdSeguido: seguido })
    } catch (erro) {
        falhaAlta("culto-atual", erro)
        return null
    }
}

// ---------------------------------------------------------------- Adicionar no culto atual

let ultimoPedido: { chave: string; em: number } | null = null

/**
 * Copia o item `indice` do culto aberto (um culto anterior) para o culto atual. Leva J (decisão 19): o seletor "Adicionar em qual bloco?" pergunta
 * o bloco DO CULTO ATUAL; vem marcado o bloco de mesmo nome (se houver exatamente um), senão o que está no ar, senão nenhum. Entra no fim dele.
 * A passagem da Bíblia é DUPLICADA (show novo, como o colar): apagar uma não apaga a outra. Se não abrir, falha alta e nada entra.
 */
export async function adicionarNoCultoAtual(indice: number, idMarcado: string): Promise<void> {
    const aberto = get(activeProject)
    const atual = cultoAtualDe()
    if (!atual) return void newToast("Não há culto hoje: nada foi adicionado")
    if (!aberto || aberto === atual) return void newToast("Este já é o culto atual")
    const origem: any[] = (get(projects) as any)[aberto]?.shows || []
    if (origem[indice]?.id !== idMarcado) return void newToast("O roteiro mudou. Abra o menu de novo.")
    const item = origem[indice]
    if (item.type === "section") return void newToast("Para levar um bloco com os itens: botão direito no bloco → Copiar bloco, e cole no culto atual.")
    const podeEscrever = (): string | null => {
        const destino = (get(projects) as any)[atual]
        if (!destino) return "O culto atual não existe mais"
        const acesso: any = getAccess("projects")
        if (acesso?.global === "read" || (destino.parent && acesso?.[destino.parent] === "read")) return "Nada foi adicionado: o perfil só pode ler o culto atual"
        return null
    }
    const recusa = podeEscrever()
    if (recusa) return void newToast(recusa)

    const agora = Date.now()
    const chave = `${aberto}:${indice}:${idMarcado}`
    if (toqueRepetido(ultimoPedido, chave, agora)) return
    ultimoPedido = { chave, em: agora }

    const nomeDoBloco = blocoDoItem(origem, indice, ehLinha)
    const nome = item.type && item.type !== "show" ? item.name : (get(shows) as any)[item.id]?.name
    const escolha = await escolherBloco({ subtitulo: `${nome || "Item"} → culto atual`, projetoId: atual, nome: nomeDoBloco })
    if (!escolha) return

    const copia = copiaDoItem(item)
    const biblias = await duplicarBiblias([copia])
    if (!biblias) return
    const depois = podeEscrever()
    if (depois) return void newToast(depois)
    const lista: any[] = (get(projects) as any)[atual]?.shows || []
    const r = inserirNoBloco(lista, [{ id: copia.id, type: copia.type || "show" }], escolha.destino)
    if ("recusa" in r) return void newToast(`Nada foi adicionado: ${r.recusa}`)
    // o item inteiro (anotações, layout…), não só a referência
    const nova = [...r.lista]
    nova[r.pos] = copia

    if (biblias.length) {
        history({ id: "SHOWS", newData: { data: biblias, semLimpar: true }, location: { page: "show" } })
        for (const b of biblias) gravarNoDisco(b.id)
    }
    // o ponteiro do que esta no ar no culto atual (que nao esta aberto): o aliancaPonteiros passa a vigiar este projeto fechado tambem, entao o
    // inserir, o Ctrl+Z e o refazer levam o ponteiro juntos (a mesma conta do projeto aberto)
    vigiarProjetoFechado(atual)

    // uma entrada de historico, como o soltar: Ctrl+Z desfaz (o toast diz)
    history({ id: "UPDATE", newData: { key: "shows", data: nova }, oldData: { id: atual }, location: { page: "show", id: "project_key" } })

    newToast(avisoDeAdicionado(r.bloco))
}

// ---------------------------------------------------------------- Mostrar na biblioteca

/** o cartao (midia: a chave no `media`) ou a linha (show: o id) que pisca a borda na biblioteca */
export const destaqueNaBiblioteca = writable<string | null>(null)
let tDestaque: ReturnType<typeof setTimeout> | null = null
function destacar(chave: string) {
    if (tDestaque) clearTimeout(tDestaque)
    destaqueNaBiblioteca.set(chave)
    tDestaque = setTimeout(() => destaqueNaBiblioteca.set(null), 1800)
}

const quadro = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** espera o elemento aparecer; a grade da Midia e virtual (so monta o que esta perto da vista): rola a lista ate ele entrar */
async function acharNaLista(achar: () => HTMLElement | null, rolador: () => HTMLElement | null): Promise<HTMLElement | null> {
    for (let i = 0; i < 6; i++) {
        await quadro()
        const e = achar()
        if (e) return e
    }
    const r = rolador()
    if (!r) return null
    r.scrollTop = 0
    for (let passo = 0; passo < 400; passo++) {
        await quadro()
        await quadro()
        const e = achar()
        if (e) return e
        if (r.scrollTop + r.clientHeight >= r.scrollHeight - 2) return null
        r.scrollTop += Math.max(60, Math.floor(r.clientHeight * 0.8))
    }
    return null
}

async function mostrarMidia(caminho: string, nome: string) {
    // o arquivo sumiu: a mesma pergunta ao disco do cartao (doesMediaExist, o canal DOES_MEDIA_EXIST)
    if (!(await doesMediaExist(caminho, true))) return void newToast("Esse arquivo não está mais no computador")
    const chave = chaveNoMedia(get(media), caminho)
    const m = (get(media) as any)[chave]
    if (!m || !naBiblioteca(m.tags)) return void newToast(`"${nome}" não está na biblioteca de mídia`)
    const cat = categoriaDe(m.tags, get(mediaTags))
    // a gaveta Midia na categoria do arquivo, sem filtro nem busca (senao o cartao fica escondido)
    activeDrawerTab.set("media")
    drawerTabsData.update((a: any) => {
        a.media = { ...(a.media || {}), enabled: a.media?.enabled !== false, activeSubTab: cat ? abaDaPasta(cat) : PASTA_RAIZ, aliancaFiltro: [] }
        return a
    })
    activeMediaTagFilter.set([])
    buscaDaBiblioteca.set("")
    const achar = () => ([...document.querySelectorAll(".selectElem[id=media]")].find((e) => lerCaminho(e) === chave) as HTMLElement | undefined) || null
    const rolador = () => (document.querySelector("[data-grade-virtual]") as HTMLElement | null) || (document.querySelector("svelte-virtual-list-viewport") as HTMLElement | null)
    const el = await acharNaLista(achar, rolador)
    if (!el) return void newToast(`Não achei "${nome}" na lista da mídia`)
    el.scrollIntoView({ block: "center" })
    destacar(chave)
}
function lerCaminho(e: Element): string {
    try {
        return JSON.parse((e as HTMLElement).dataset.item || "{}").path || ""
    } catch {
        return ""
    }
}

async function mostrarShow(id: string, nome: string) {
    const show = (get(shows) as any)[id]
    if (!show) return void newToast(`"${nome}" não está mais na biblioteca`)
    const musica = categoriasDeMusica(get(categories) as any).has(show.category || "")
    tipoDaBiblioteca.set(musica ? "musicas" : "apresentacoes")
    soSemLetraNaBiblioteca.set(false)
    activeDrawerTab.set("shows")
    drawerTabsData.update((a: any) => {
        a.shows = { ...(a.shows || {}), enabled: a.shows?.enabled !== false, activeSubTab: show.category && (get(categories) as any)[show.category] ? show.category : "all" }
        return a
    })
    buscaDaBiblioteca.set("")
    const achar = () => document.querySelector(`[data-show="${CSS.escape(id)}"].linha`) as HTMLElement | null
    const el = await acharNaLista(achar, () => null)
    if (!el) return void newToast(`Não achei "${nome}" na lista da biblioteca (pode ser privada ou arquivada)`)
    el.scrollIntoView({ block: "center" })
    destacar(id)
}

/** "Mostrar na biblioteca" do item `indice` do culto aberto */
export function mostrarNaBiblioteca(indice: number, idMarcado: string): void {
    const aberto = get(activeProject)
    const item: any = aberto ? (get(projects) as any)[aberto]?.shows?.[indice] : null
    if (!item || item.id !== idMarcado) return void newToast("O roteiro mudou. Abra o menu de novo.")
    const tipo = tipoNaBiblioteca(item.type)
    const nome = item.name || String(item.id).split(/[\\/]/).pop() || ""
    const fazer = tipo === "midia" ? mostrarMidia(item.id, nome) : tipo === "show" ? mostrarShow(item.id, (get(shows) as any)[item.id]?.name || nome) : null
    if (!fazer) return void newToast("Esse item não mora na biblioteca")
    fazer.catch((erro) => falhaAlta("mostrar-na-biblioteca", erro))
}
