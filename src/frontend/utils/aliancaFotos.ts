// Leva 44: fotos em sequencia. Soltar na lista de slides (AliancaSoltarFotos, no Editar e no Mostrar) e a gaveta (AliancaGavetaFotos) usam estas funcoes.
// Cada gesto e UMA entrada de desfazer (a musica inteira antes/depois, como o "Sem modelo" de aliancaAplicarModelo.ts). Nada aqui escreve em
// `outputs`: o telao so muda quando o slide for mandado. Conta: aliancaFotosLogica.ts. So a janela principal usa.
import { get } from "svelte/store"
import { uid } from "uid"
import { history } from "../components/helpers/history"
import { getExtension, getMediaLayerType, getMediaStyle, getMediaType, removeExtension } from "../components/helpers/media"
import { activeEdit, activePage, activePopup, alertMessage, media, outputs, redoHistory, refreshEditSlide, showsCache, styles, templates, undoHistory } from "../stores"
import { audioExtensions, mediaExtensions } from "../values/extensions"
import { motivoParaNaoColar } from "./aliancaAplicarModeloLogica"
import { avisar } from "./aliancaAvisos"
import { marcados } from "./aliancaGavetaEstado"
import { chaveDe, remover } from "./aliancaGavetaLogica"
import { falhaAlta } from "./aliancaFalha"
import { avisoDosQueFicaram, comFotos, comFundo, emPastaTemporaria, separarArquivos, trocasDeAjuste, type AjusteDaFoto, type FotoDoSlide } from "./aliancaFotosLogica"
import { getAccess } from "./profile"

const CHAVE = "fotos"

const tipoDe = (nome: string): "foto" | "audio" | "" => {
    if (!nome.includes(".")) return ""
    const e = getExtension(nome)
    return mediaExtensions.includes(e) ? "foto" : audioExtensions.includes(e) ? "audio" : ""
}

/** a midia como a musica guarda. Video sozinho e fundo (mudo, repete); em sequencia toca uma vez com som, como o FreeShow ja fazia em lote */
export function comoFoto(m: { path: string; name?: string; type?: string; [campo: string]: any }, emSequencia: boolean): FotoDoSlide {
    const { index: _i, id: _id, contentProvider: _c, ...resto } = m
    const type = m.type || getMediaType(getExtension(m.path))
    const foto: FotoDoSlide = { ...resto, path: m.path, name: m.name || removeExtension(m.path.split(/[\\/]/).pop() || m.path), type }
    if (type !== "video") return foto
    const camada = getMediaLayerType(m.path, getMediaStyle(get(media)[m.path], undefined)) || (emSequencia ? "foreground" : "background")
    return { ...foto, muted: camada === "background", loop: camada === "background" }
}

function lerDados(arquivo: File): Promise<string> {
    return new Promise((ok, falhou) => {
        const l = new FileReader()
        l.onload = () => ok(l.result as string)
        l.onerror = () => falhou(l.error)
        l.readAsDataURL(arquivo)
    })
}

function podeMexer(showId: string): any | null {
    const show: any = (get(showsCache) as any)[showId]
    if (!show) return null
    const motivo = motivoParaNaoColar(show, getAccess("shows"))
    if (!motivo) return show
    alertMessage.set(motivo)
    activePopup.set("alert")
    return null
}

const TRAVADO = "Este slide está travado. Destrave antes de pôr a foto."

function gravar(showId: string, show: any, fotos: FotoDoSlide[], ajuste: AjusteDaFoto | "") {
    const trocas = ajuste
        ? trocasDeAjuste(
              get(media),
              fotos.map((f) => f.path),
              ajuste,
              fundosFixos()
          )
        : null
    const chave = trocas ? uid() : ""
    history({ id: "UPDATE", newData: { data: show }, oldData: { id: showId }, location: { page: "none", id: "show_key", ...(chave ? { aliancaAjuste: chave } : {}) } as any })
    if (!trocas) return
    porAjuste(trocas.depois)
    ajustes.set(chave, { ...trocas, feito: true })
    vigiarDesfazer()
}

// ----- "Foto inteira" / "Preencher" -----
// O que a saida ja obedece e o `fit` da propria midia (media[caminho].fit, o "Ajuste" do menu da biblioteca): vale para a foto em todo slide que a
// usa. Um fundo que ja esta no ar levou o ajuste dele no envio e nao muda.

/**
 * O que a saida le AO VIVO da midia: fundo de estilo e de modelo (Output.svelte) e fundo no ar mandado sem `fit` (logo, linha do tempo,
 * "tocar" do menu). Nesses nem a gaveta nem o desfazer mexem, para nada mudar no telao sozinho.
 */
function fundosFixos(): Set<string> {
    const r = new Set<string>()
    for (const s of Object.values(get(styles) || {}) as any[]) if (s?.backgroundImage) r.add(s.backgroundImage)
    for (const t of Object.values(get(templates) || {}) as any[]) if (t?.settings?.backgroundPath) r.add(t.settings.backgroundPath)
    for (const o of Object.values(get(outputs) || {}) as any[]) {
        const b = o?.out?.background
        if (b && !("fit" in b)) r.add(b.path || b.id)
    }
    return r
}

type Ajustes = { [caminho: string]: string }
function porAjuste(novos: Ajustes, soSe?: Ajustes) {
    const fora = fundosFixos()
    media.update((a: any) => {
        for (const [c, fit] of Object.entries(novos)) {
            if (fora.has(c)) continue
            // alguem mudou o ajuste depois (menu da biblioteca): o desfazer daqui nao passa por cima
            if (soSe && (a[c]?.fit || "") !== soSe[c]) continue
            if (!a[c]) a[c] = {}
            if (fit) a[c].fit = fit
            else delete a[c].fit
        }
        return a
    })
}

// o ajuste mora na midia e nao na musica: para o gesto ser UM desfazer, ele anda junto com a entrada da musica no historico
const ajustes = new Map<string, { antes: Ajustes; depois: Ajustes; feito: boolean }>()
let vigiando = false
function vigiarDesfazer() {
    if (vigiando) return
    vigiando = true
    const seguir = (lista: any[], feito: boolean) => {
        for (const e of lista || []) {
            const a = ajustes.get(e?.location?.aliancaAjuste)
            if (!a || a.feito === feito) continue
            a.feito = feito
            porAjuste(feito ? a.depois : a.antes, feito ? a.antes : a.depois)
        }
    }
    redoHistory.subscribe((l: any) => seguir(l, false))
    undoHistory.subscribe((l: any) => seguir(l, true))
}

/** um slide por foto, na ordem, a partir da posicao `index` da grade. Devolve quantos entraram */
export function criarSlidesDeFotos(showId: string, index: number, fotos: FotoDoSlide[], ajuste: AjusteDaFoto | "" = ""): number {
    const show = podeMexer(showId)
    if (!show || !fotos.length) return 0
    const r = comFotos(show, show.settings?.activeLayout || "", index, fotos, () => uid())
    if (!r) return (avisar(TRAVADO, "aviso", CHAVE, { soma: false }), 0)
    gravar(showId, r.show, fotos, ajuste)
    if (get(activePage) === "edit") {
        activeEdit.set({ type: "show", slide: r.primeiro, items: [], showId } as any)
        refreshEditSlide.set(true)
    }
    return fotos.length
}

/** a foto vira o fundo daquele slide */
export function usarNoSlide(showId: string, index: number, foto: FotoDoSlide, ajuste: AjusteDaFoto | "" = ""): boolean {
    const show = podeMexer(showId)
    if (!show) return false
    const novo = comFundo(show, show.settings?.activeLayout || "", index, foto, () => uid())
    if (!novo) return (avisar(TRAVADO, "aviso", CHAVE, { soma: false }), false)
    gravar(showId, novo, [foto], ajuste)
    refreshEditSlide.set(true)
    return true
}

/** o arrasto de midias da biblioteca: se a tocada esta marcada, vao todas as marcadas, na ordem em que foram marcadas */
export function midiasDoArrasto(dados: any[]): any[] {
    const lista = (Array.isArray(dados) ? dados : []).filter((m) => m?.path && ehFotoOuVideo(m))
    const doPrograma = get(marcados).filter((m) => m.tipo === "media")
    if (!doPrograma.some((m) => lista.some((l) => l.path === m.chave))) return lista
    const conhecidas = new Map(lista.map((l) => [l.path, l]))
    return doPrograma.map((m) => conhecidas.get(m.chave) || { path: m.chave }).filter(ehFotoOuVideo)
}
const ehFotoOuVideo = (m: any) => (m.type ? m.type === "image" || m.type === "video" : mediaExtensions.includes(getExtension(m.path)))

/** o que a gaveta esta arrastando agora: as midias dela levam o ajuste escolhido la */
let doArrasto: { caminhos: string[]; ajuste: AjusteDaFoto | "" } | null = null
export const arrastarDaGaveta = (a: typeof doArrasto) => (doArrasto = a)

/** larga as midias do arrasto na posicao `index` e tira as marcas delas */
export function soltarMidias(showId: string, index: number, midias: any[], noSlide = false): void {
    const fotos = midias.map((m) => comoFoto(m, midias.length > 1))
    const ajuste = doArrasto && midias.every((m) => doArrasto!.caminhos.includes(m.path)) ? doArrasto.ajuste : ""
    if (noSlide ? !usarNoSlide(showId, index, fotos[0], ajuste) : !criarSlidesDeFotos(showId, index, fotos, ajuste)) return
    const caminhos = midias.map((m) => m.path)
    marcados.update((l) => remover(l, l.filter((m) => m.tipo === "media" && caminhos.includes(m.chave)).map(chaveDe)))
}

/** ha o que fazer com estes arquivos aqui? So musica = nao (segue o caminho de sempre do FreeShow: audio no slide) */
export const soMusica = (arquivos: File[]): boolean => {
    const s = separarArquivos(arquivos, tipoDe)
    return !s.servem.length && !!s.audios.length
}

/** arquivos do computador -> um slide por foto, avisando quantos ficaram de fora */
export async function soltarArquivos(showId: string, index: number, arquivos: File[], noSlide = false): Promise<void> {
    try {
        const { servem, audios, fora } = separarArquivos(arquivos, tipoDe)
        const caminhos = await Promise.all(
            servem.map(async (f) => {
                // arquivo do disco: o caminho. Imagem arrastada de um site nao tem caminho que dure: vai embutida
                const doDisco = window.api.showFilePath(f)
                const path = doDisco && !emPastaTemporaria(doDisco) ? doDisco : await lerDados(f)
                return { path, name: removeExtension(f.name), type: getMediaType(getExtension(f.name)) }
            })
        )
        const fotos = caminhos.map((m) => comoFoto(m, caminhos.length > 1))
        const n = !fotos.length ? 0 : noSlide ? Number(usarNoSlide(showId, index, fotos[0])) : criarSlidesDeFotos(showId, index, fotos)
        if (caminhos.length && !n) return
        const aviso = avisoDosQueFicaram(audios.length + fora.length, n)
        if (aviso) avisar(aviso, "aviso", CHAVE, { soma: false })
    } catch (erro) {
        falhaAlta("fotos-em-sequencia", erro)
    }
}
