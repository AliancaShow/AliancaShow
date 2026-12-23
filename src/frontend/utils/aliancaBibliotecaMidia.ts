// ----- AliançaShow · cabine-5 (André, 19/nov): a biblioteca de mídia (stores, IPC, histórico) -----
// A conta mora em `aliancaBibliotecaMidiaLogica.ts`. Só roda na janela principal (a gaveta de Mídia não existe na saída).
import { get } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../types/IPC/Main"
import { history } from "../components/helpers/history"
import { requestMain } from "../IPC/main"
import { activePage, activeProject, loadedState, media, mediaFolders, mediaTags, outputs, projects, showsCache, special } from "../stores"
import { findMatchingOut } from "../components/helpers/output"
import { tela } from "./aliancaTela"
import { apagarPasta } from "./aliancaPastasMidia"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
import { aceitarCaminhosNaFoto, aceitarNaFoto } from "./aliancaConfigRascunho"
import { capturar } from "./aliancaPastasMidiaLogica"
import { avisoDaPastaVazia, avisoDoImportar } from "./aliancaSoltarArquivoLogica"
import { BIB, caminhosDaBiblioteca, chaveNoMedia, ehAudioDaBiblioteca, ehDaBiblioteca, ehVideoOuImagem, chavesDoMesmoArquivo, idLivreDaCategoria, indiceDoMedia, naBiblioteca, noArNormalizado, normalizar, pastasPendentes, planejarPasta, registrarApagada, resumoDaLixeira, tagsAoImportar, tagsAoTirar, usosDaMidia, type CategoriasApagadas, type PlanoDeMigracao } from "./aliancaBibliotecaMidiaLogica"

export { BIB }

// ---------------------------------------------------------------- ações com Ctrl+Z (histórico MEDIA_PASTA: guarda e repõe `tags`)

function registrar(caminhos: string[], novas: { [caminho: string]: string[] }) {
    const antes = capturar({ mediaTags: get(mediaTags), media: get(media) }, [], caminhos)
    const midia: { [c: string]: { tags: string[] } } = {}
    for (const c of caminhos) midia[c] = { tags: novas[c] }
    history({ id: "MEDIA_PASTA", oldData: antes, newData: { midia }, location: { page: "drawer" } })
}

/** importa (registra, nunca copia) para a categoria, ou para a raiz (null). Devolve quantas entraram */
export function importarCaminhos(caminhos: string[], categoria: string | null): number {
    const r = importarContando(caminhos, categoria)
    return r.audios + r.midias
}

/** leva J (4): vídeo, imagem e MÚSICA entram; devolve quantas de cada (para o aviso dizer "músicas" e "mídias") */
export function importarContando(caminhos: string[], categoria: string | null): { audios: number; midias: number } {
    const m = get(media)
    const indice = indiceDoMedia(m)
    const unicos = Array.from(new Set(caminhos.filter((c) => c && ehDaBiblioteca(c)).map((c) => chaveNoMedia(m, c, indice))))
    if (!unicos.length) return { audios: 0, midias: 0 }
    const t = get(mediaTags)
    const novas: { [c: string]: string[] } = {}
    for (const c of unicos) novas[c] = tagsAoImportar(m[c]?.tags, t, categoria)
    registrar(unicos, novas)
    const audios = unicos.filter(ehAudioDaBiblioteca).length
    return { audios, midias: unicos.length - audios }
}

const NO_MOSTRAR = "Em Mostrar a biblioteca não muda. No Editar, abra Biblioteca, embaixo."

/** "Tirar da biblioteca": some do programa, o arquivo fica no disco. Shows e roteiros que usam a mídia não mudam */
export function tirarDaBiblioteca(caminhos: string[]): number {
    // leva 33 (B2, segunda camada): no Mostrar a biblioteca nao muda, mesmo que a acao chegue (menu aberto antes de trocar de tela)
    if (get(tela) === "mostrar") return (newToast(NO_MOSTRAR), 0)
    return tirarSemGuarda(caminhos, true)
}

function tirarSemGuarda(caminhos: string[], avisar: boolean): number {
    const m = get(media)
    const alvo = Array.from(new Set(caminhos.filter((c) => naBiblioteca(m[c]?.tags))))
    if (!alvo.length) return 0
    const t = get(mediaTags)
    const novas: { [c: string]: string[] } = {}
    for (const c of alvo) novas[c] = tagsAoTirar(m[c]?.tags, t)
    registrar(alvo, novas)
    if (avisar) newToast(`${alvo.length} ${alvo.length === 1 ? "mídia tirada" : "mídias tiradas"} da biblioteca (o arquivo continua no computador) · Ctrl+Z desfaz`)
    return alvo.length
}

/**
 * "Apagar do computador" (aprovado pelo André 19/nov; leva 33): UMA caixa de confirmacao NATIVA para o lote inteiro (quem decide e o processo
 * principal). Nunca no Mostrar; o que esta no ar sai do lote antes da caixa; um segundo "Apagar" espera o primeiro. O que foi apagado sai da
 * biblioteca (pelos caminhos ORIGINAIS, que sao as chaves do `media`); falha fala alto.
 */
let apagando = false
export async function apagarDoComputador(caminhos: string[]): Promise<number> {
    if (get(tela) === "mostrar") return (newToast(NO_MOSTRAR), 0)
    if (apagando) return (newToast("Ainda mandando arquivos para a Lixeira. Espere terminar."), 0)
    const unicos = Array.from(new Set(caminhos.filter(Boolean)))
    // revisao M1: compara normalizado (a saida pode tocar o arquivo com outra barra ou maiusculas)
    const vivos = noArNormalizado(Object.values(get(outputs)))
    const noAr = unicos.filter((c) => vivos.has(normalizar(c)) || findMatchingOut(c, get(outputs)) !== null)
    const lote = unicos.filter((c) => !noAr.includes(c))
    if (!lote.length) return (newToast("Nada foi apagado: tudo isso está no ar"), 0)
    if (lote.length >= 20) newToast("Confirme na caixa do Windows. Com muitos arquivos, mandar para a Lixeira pode levar alguns minutos.")
    apagando = true
    try {
        const roteiro = get(projects)[get(activeProject) || ""]?.shows || []
        // revisao M7: a caixa tambem diz quantos ficaram de fora por estarem no ar
        const usos = { noRoteiroOuShows: usosDaMidia(lote, { roteiro, showsCache: get(showsCache) }), noAr: noAr.length }
        // a caixa nativa espera o operador: o prazo e longo (o padrao de 15 s dava "a Lixeira nao respondeu" com a caixa ainda aberta)
        const r = await requestMain(Main.ALIANCA_LIXEIRA, { caminhos: lote, usos }, undefined, 10 * 60 * 1000)
        esquecerExistencia()
        // revisao M2: sem resposta no prazo o processo principal pode ter seguido apagando
        if (!r) return (falhaAlta("biblioteca-midia", "a Lixeira não respondeu a tempo: os arquivos podem ter ido para a Lixeira do Windows; confira lá e na biblioteca"), 0)
        if (r.ocupado) return (newToast("Ainda mandando arquivos para a Lixeira. Espere terminar."), 0)
        // revisao M3: o mesmo arquivo com duas chaves no `media` (barra/maiusculas) sai inteiro da biblioteca
        if (r.apagados.length) tirarSemGuarda(chavesDoMesmoArquivo(get(media), r.apagados), false)
        const { toast, falha } = resumoDaLixeira(r, noAr.length)
        if (toast) newToast(toast)
        if (falha) falhaAlta("biblioteca-midia", falha)
        return r.apagados.length
    } finally {
        apagando = false
    }
}

/**
 * Apagar a categoria (leva 33). As midias voltam para a raiz (Ctrl+Z repoe). Se ela veio de pasta do disco, as pastas ficam registradas em
 * `special.aliancaCategoriaApagada` (fora do historico, numa chave que o rollback da migracao nao toca): a migracao nao a recria.
 */
export function apagarCategoria(id: string): boolean {
    if (get(activePage) === "settings") return (newToast("Feche as Configurações para apagar a categoria"), false)
    const tag: any = get(mediaTags)[id]
    if (!tag?.aliancaPasta) return false
    const discos: string[] = Array.isArray(tag.aliancaDeDisco) ? tag.aliancaDeDisco : []
    if (discos.length) {
        special.update((a) => ({ ...a, aliancaCategoriaApagada: registrarApagada(a.aliancaCategoriaApagada || {}, id, discos) }))
        aceitarCaminhosNaFoto([["special", "aliancaCategoriaApagada"]])
    }
    apagarPasta(id)
    return true
}

// ---------------------------------------------------------------- leitura do disco (falha ALTA: nada de categoria vazia calada)

/** vídeos e imagens de uma pasta (e músicas, com `comAudio`: a pasta solta do Explorer), com as subpastas (achatadas). Lança se o disco não respondeu */
export async function arquivosDaPasta(caminho: string, comAudio = false): Promise<string[]> {
    const data = await requestMain(Main.READ_FOLDER, { path: [caminho], depth: 30 })
    if (!data) throw new Error(`a pasta não respondeu (OneDrive offline? rede?): ${caminho}`)
    return Object.values(data)
        .filter((a: any) => !a.isFolder && (comAudio ? ehDaBiblioteca(a.path) : ehVideoOuImagem(a.path)))
        .map((a: any) => a.path)
}

/** existe no disco? cache da sessão por caminho (a lista pergunta muito); `esquecer` limpa para reconferir */
const existeCache = new Map<string, boolean>()
export async function existe(caminho: string): Promise<boolean> {
    if (/^https?:/i.test(caminho)) return true
    if (existeCache.has(caminho)) return existeCache.get(caminho)!
    const info = await requestMain(Main.FILE_INFO, caminho)
    const sim = !!info
    existeCache.set(caminho, sim)
    return sim
}
export const esquecerExistencia = () => existeCache.clear()

/** solta do Explorer: arquivo vai para `categoria` (ou raiz); PASTA vira categoria nova com o nome dela (decisão do André) */
export async function importarSoltos(caminhos: string[], categoria: string | null, semCaminho = 0): Promise<void> {
    const arquivos: string[] = []
    const n = { audios: 0, midias: 0 }
    const somar = (r: { audios: number; midias: number }) => ((n.audios += r.audios), (n.midias += r.midias))
    for (const c of caminhos) {
        const info = await requestMain(Main.FILE_INFO, c)
        if (!info) {
            falhaAlta("biblioteca-midia", `não consegui ler o que foi solto: ${c}`)
            continue
        }
        if (!info.folder) {
            arquivos.push(c)
            continue
        }
        const nome = c.split(/[\\/]/).filter(Boolean).pop() || "Pasta"
        let lista: string[]
        try {
            lista = await arquivosDaPasta(c, true)
        } catch (e) {
            falhaAlta("biblioteca-midia", e)
            continue
        }
        if (!lista.length) {
            newToast(avisoDaPastaVazia(nome))
            continue
        }
        const id = criarCategoria(nome)
        somar(importarContando(lista, id))
    }
    somar(importarContando(arquivos, categoria))
    const aviso = avisoDoImportar({ ...n, tentou: arquivos.length > 0, semCaminho })
    if (aviso) newToast(aviso)
}

/** a categoria (pelo nome, sem diferenciar maiúsculas) ou uma nova "frente, para no fim" (padrão de pasta solta) */
function criarCategoria(nome: string): string {
    const t = get(mediaTags)
    const ja = Object.entries(t).find(([, tag]: any) => tag?.aliancaPasta && (tag.name || "").trim().toLowerCase() === nome.trim().toLowerCase())
    if (ja) return ja[0]
    const id = uid()
    const antes = capturar({ mediaTags: t, media: get(media) }, [id], [])
    history({ id: "MEDIA_PASTA", oldData: antes, newData: { mediaTags: { [id]: { name: nome, color: "", aliancaPasta: { fim: "parar", camada: "frente" } } } }, location: { page: "drawer" } })
    if (get(activePage) !== "settings") aceitarNaFoto("mediaTags")
    return id
}

// ---------------------------------------------------------------- migração (uma vez por pasta do disco; fora do histórico)

let migrando = false
const inicio = Date.now()

/** os dados já chegaram? (`loaded` vira true antes dos dados; o `media` chega sozinho por IPC) */
function dadosProntos(): boolean {
    if (!get(loadedState).includes("synced_settings")) return false
    if (!Object.keys(get(mediaFolders)).length) return false
    // `media` vazio pode ser "ainda não chegou": só confia depois de 15 s de app aberto
    return Object.keys(get(media)).length > 0 || Date.now() - inicio > 15000
}

/**
 * Cada pasta do disco que ainda não virou categoria vira (decisão do André, 19/nov). Chamada ao abrir a Mídia.
 * Fora do histórico (um Ctrl+Z não pode desfazer a migração inteira). Confere depois que gravou; se o disco
 * sobrescreveu o `media`, tira a marca e quebra ALTO (roda de novo na próxima vez).
 */
export async function migrarPastasDoDisco(): Promise<void> {
    if (migrando || !dadosProntos() || get(activePage) === "settings") return
    // cabine-5 (aprovado pelo André 19/nov, "aprovo 2A"): arquivo sumido nao toca OUTRO de mesmo nome achado nas pastas do disco
    // (as pastas continuam no store, escondidas). Uma vez so: se alguem religar em Informacoes da midia, fica religado.
    if (!get(special).aliancaAutoLocalizarDecidido) {
        special.update((a) => ({ ...a, autoLocateMedia: false, aliancaAutoLocalizarDecidido: true }))
        aceitarNaFoto("special")
    }
    const apagadas: CategoriasApagadas = get(special).aliancaCategoriaApagada || {}
    // revisao M4: o id da categoria nova le o registro de apagadas NA HORA (o operador pode apagar uma categoria durante a leitura do disco)
    const apagadasAgora = (): CategoriasApagadas => get(special).aliancaCategoriaApagada || {}
    const pendentes = pastasPendentes(get(mediaFolders), get(mediaTags), apagadas)
    if (!pendentes.length) return
    migrando = true
    try {
        let plano: PlanoDeMigracao | undefined
        for (const p of pendentes) {
            let arquivos: string[]
            try {
                arquivos = await arquivosDaPasta(p.path || "")
            } catch (e) {
                falhaAlta("biblioteca-midia", e)
                continue
            }
            plano = planejarPasta(p, arquivos, { media: get(media), mediaTags: get(mediaTags) }, (nome) => idLivreDaCategoria(nome, get(mediaTags), apagadasAgora(), uid), plano)
        }
        if (!plano || (!Object.keys(plano.midia).length && !Object.keys(plano.mediaTags).length)) return
        const p = plano
        // a leitura do disco demora: se Configuracoes abriu no meio, nao grava agora (o rascunho dela ja tirou a foto); roda de novo ao sair
        if (get(activePage) === "settings") return
        // revisao M4: uma categoria do disco apagada durante a leitura nao renasce: nada grava agora; a proxima abertura refaz sem ela
        if (JSON.stringify(apagadasAgora()) !== JSON.stringify(apagadas)) return

        mediaTags.update((t) => {
            for (const [id, tag] of Object.entries(p.mediaTags)) t[id] = tag
            return t
        })
        media.update((m) => {
            for (const [c, tags] of Object.entries(p.midia)) m[c] = { ...(m[c] || {}), tags }
            return m
        })
        // gravou sozinho, fora de Configuracoes: nao e "alteracao nao salva" no rascunho dela
        aceitarNaFoto("mediaTags")
        const n = Object.keys(p.midia).length

        // confere: o `media` do disco não pode ter chegado por cima
        await new Promise((r) => setTimeout(r, 3000))
        const m = get(media)
        const perdidas = Object.keys(p.midia).filter((c) => !naBiblioteca(m[c]?.tags))
        if (perdidas.length) {
            mediaTags.update((t) => {
                for (const id of Object.keys(p.mediaTags)) if (t[id]) (t[id] as any).aliancaDeDisco = ((t[id] as any).aliancaDeDisco || []).filter((x: string) => !p.migradas.includes(x))
                return t
            })
            aceitarNaFoto("mediaTags")
            falhaAlta("biblioteca-midia", `a migração das pastas do disco não ficou gravada (${perdidas.length} de ${n}); tenta de novo ao abrir a Mídia`)
            return
        }
        if (n) newToast(`${n} mídias das pastas do computador viraram categorias da biblioteca`)
    } finally {
        migrando = false
    }
}

/** Ctrl+K: o que está na biblioteca */
export const bibliotecaAgora = () => caminhosDaBiblioteca(get(media))
