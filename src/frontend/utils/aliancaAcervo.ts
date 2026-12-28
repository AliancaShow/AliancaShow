// AliancaShow (leva 46): "guardar no acervo" e "arquivos novos na pasta" (stores, IPC, historico). A conta: aliancaAcervoLogica.ts.
// Como percebe: toda porta que poe midia em categoria (arrastar, "Mover para", soltar do Windows, importar) grava uma acao MEDIA_PASTA no
// historico. O vigia le so as acoes NOVAS (o relogio delas): Ctrl+Z, refazer e o historico lido do disco nao copiam nada.
import { get, writable } from "svelte/store"
import { uid } from "uid"
import { ALIANCA_ACERVO, type PedidoDoAcervo, type RespostaDoAcervo } from "../../types/aliancaAcervoCanal"
import { history } from "../components/helpers/history"
import { media, mediaFolders, mediaTags, special, undoHistory } from "../stores"
import { comIgnorados, novosNaPasta, paraGuardar, pastaDaCategoria, pastaLigada, trocaPelaCopia } from "./aliancaAcervoLogica"
import { chaveNoMedia } from "./aliancaBibliotecaMidiaLogica"
import { aceitarCaminhosNaFoto } from "./aliancaConfigRascunho"
import { falhaAlta } from "./aliancaFalha"
import { capturar } from "./aliancaPastasMidiaLogica"
import { newToast } from "./common"

// um video grande no OneDrive demora; sem resposta nesse prazo, fala alto
const PRAZO_MS = 30 * 60 * 1000

function perguntar(pedido: PedidoDoAcervo): Promise<RespostaDoAcervo> {
    const api = (window as any).api
    const escuta = ALIANCA_ACERVO + uid(6)
    return new Promise((resolve) => {
        const fim = (r: RespostaDoAcervo) => {
            clearTimeout(relogio)
            api.removeListener(ALIANCA_ACERVO, escuta)
            resolve(r)
        }
        const relogio = setTimeout(() => fim({ ok: false, erro: "a cópia não respondeu" }), PRAZO_MS)
        api.receive(ALIANCA_ACERVO, (r: RespostaDoAcervo, id?: string) => id === escuta && fim(r), escuta)
        api.send(ALIANCA_ACERVO, pedido, escuta)
    })
}
/** quem copia (os testes trocam) */
export const copiador = { perguntar }

type Item = { caminho: string; categoria: string }
let fila: Promise<unknown> = Promise.resolve()

/** copia um lote e troca, numa acao so do historico, o original pela copia. Falha de um arquivo nao segura os outros e nunca tira nada do lugar */
export async function guardarNoAcervo(itens: Item[]): Promise<number> {
    const destinos = new Map<string, string | null>()
    for (const i of itens) if (!destinos.has(i.categoria)) destinos.set(i.categoria, pastaDaCategoria(i.categoria, { mediaTags: get(mediaTags), mediaFolders: get(mediaFolders) as any, media: get(media) }))
    const comPasta = itens.filter((i) => destinos.get(i.categoria))
    if (!comPasta.length) {
        newToast("Não achei a pasta do acervo para guardar uma cópia. A mídia ficou na categoria, mas o arquivo continua no lugar de origem")
        return 0
    }
    newToast(comPasta.length === 1 ? "Guardando uma cópia no acervo…" : `Guardando ${comPasta.length} cópias no acervo…`)

    const feitos: (Item & { copia: string })[] = []
    const falhas: string[] = []
    for (const i of comPasta) {
        const r = await copiador.perguntar({ origem: i.caminho, pasta: destinos.get(i.categoria)! })
        if (r.ok) feitos.push({ ...i, copia: r.caminho })
        else falhas.push(`${i.caminho}: ${r.erro}`)
    }

    // enquanto copiava, o operador pode ter mudado de ideia: so troca o que continua na mesma categoria
    const m = get(media)
    const t = get(mediaTags)
    const trocas = feitos.filter((i) => m[i.caminho]?.tags?.includes(i.categoria)).map((i) => ({ ...i, copia: chaveNoMedia(m, i.copia) }))
    if (trocas.length) {
        const antes = capturar(
            { mediaTags: t, media: m },
            [],
            trocas.flatMap((i) => [i.caminho, i.copia])
        )
        const midia: any = {}
        for (const i of trocas) {
            const troca = trocaPelaCopia(m[i.caminho], i.categoria, t)
            midia[i.copia] = troca.copia
            midia[i.caminho] = troca.original
        }
        // os outros ajustes da midia (filtros, corte, volume) vao junto, fora do historico; as etiquetas entram pela acao abaixo
        media.update((a) => {
            for (const i of trocas) {
                const { tags: _tags, ...resto } = a[i.caminho] as any
                a[i.copia] = { ...resto, ...(a[i.copia] || {}) }
            }
            return a
        })
        history({ id: "MEDIA_PASTA", oldData: antes, newData: { midia }, location: { page: "drawer" } })
        const nomes = Array.from(new Set(trocas.map((i) => destinos.get(i.categoria)!.split(/[\\/]/).pop())))
        newToast(`${trocas.length === 1 ? "1 cópia guardada" : `${trocas.length} cópias guardadas`} no acervo: ${nomes.join(", ")}`)
    }
    if (falhas.length) falhaAlta("acervo", `não consegui guardar no acervo (a mídia continua na categoria, no lugar de origem): ${falhas.join(" | ")}`)
    return trocas.length
}

/** liga uma vez, na janela principal; devolve o desligar */
export function ligarAcervo(): () => void {
    let visto = Date.now()
    return undoHistory.subscribe((lista) => {
        const novas = (lista || []).filter((a: any) => (a?.time || 0) > visto)
        if (!novas.length) return
        visto = Math.max(...novas.map((a: any) => a.time))
        const itens = novas.filter((a: any) => a.id === "MEDIA_PASTA").flatMap((a: any) => paraGuardar(a.newData?.midia, get(mediaTags)))
        if (itens.length) fila = fila.then(() => guardarNoAcervo(itens)).catch((e) => falhaAlta("acervo", e))
    })
}

// ---------------------------------------------------------------- arquivos novos na pasta da categoria

/** os arquivos da pasta da categoria aberta (null = sem pasta ligada). A tela cruza com a biblioteca */
export const arquivosDaCategoria = writable<{ categoria: string; arquivos: string[] } | null>(null)
let leitura = 0
export async function lerPastaDaCategoria(categoria: string | null, ler: (pasta: string) => Promise<string[]>): Promise<void> {
    const minha = ++leitura
    arquivosDaCategoria.set(null)
    const pasta = categoria ? pastaLigada(categoria, get(mediaTags), get(mediaFolders) as any) : null
    if (!categoria || !pasta) return
    try {
        const arquivos = await ler(pasta)
        if (minha === leitura) arquivosDaCategoria.set({ categoria, arquivos })
    } catch (e) {
        // so o aviso de novidades fica sem aparecer; a categoria funciona igual
        console.error("[AliancaShow] arquivos novos: a pasta não respondeu", e)
    }
}

export const novosDaCategoria = (dados: { categoria: string; arquivos: string[] } | null, categoria: string | null, m: any, t: any, sp: any): string[] => (dados && dados.categoria === categoria ? novosNaPasta(dados.arquivos, m, t, sp?.aliancaPastaIgnorados) : [])

/** "Dispensar", ou tirado da biblioteca: esses arquivos nao voltam a aparecer como novos */
export function ignorarNovos(caminhos: string[]) {
    if (!caminhos.length) return
    special.update((a: any) => ({ ...a, aliancaPastaIgnorados: comIgnorados(a.aliancaPastaIgnorados, caminhos) }))
    aceitarCaminhosNaFoto([["special", "aliancaPastaIgnorados"]])
}
