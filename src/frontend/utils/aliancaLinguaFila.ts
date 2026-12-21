// Leva 42 (segunda lingua): a fila "Buscar as letras que faltam". Lista as musicas com o original anotado (meta.original) e sem a lingua, e
// leva o editor de uma para a outra. Le os arquivos sem por no showsCache (que vai inteiro a janela de saida). Nada e gravado sozinho.
import { get } from "svelte/store"
import { categories, shows } from "../stores"
import { avisar } from "./aliancaAvisos"
import { falhaAlta } from "./aliancaFalha"
import { abrirEditorDaLingua, fecharEditorDaLingua } from "./aliancaLingua"
import { editorDaLingua, filaDaLingua } from "./aliancaLinguaEstado"
import { coberturaDoShow, temLingua } from "./aliancaLinguaLogica"
import { lerOriginal } from "./aliancaLinguaOriginal"
import type { CodigoLingua } from "./aliancaLinguaSaida"
import { PAUSA_INTERNET_MS, lerShow, situacaoDe } from "./aliancaPartesLote"
import { categoriasDeMusica } from "./aliancaSemLetraLogica"

/** por que esta musica nao pode ser gravada agora (null = pode) */
export function podeGravarNaFila(id: string, show?: any): string | null {
    const s = situacaoDe(id, show)
    if (s.noAr) return "Esta música está no ar: grave depois que ela sair do telão, ou pule."
    if (s.travada) return "Esta música está bloqueada. Pule ou desbloqueie antes."
    if (s.somenteLeitura) return "Seu perfil só lê esta categoria. Pule."
    if (s.rascunho) return "Esta música ainda é um rascunho do Sirvo. Pule."
    return null
}

let lendo = false
export async function abrirFilaDaLingua(codigo: CodigoLingua): Promise<void> {
    if (lendo) return
    lendo = true
    const comeco = Date.now()
    try {
        avisar("Procurando as músicas com original e sem a letra…", "info", "lingua-fila")
        const musicas = categoriasDeMusica(get(categories) as any)
        const todas = Object.entries(get(shows) as any).filter(([, s]: any) => musicas.has(s?.category || "")) as [string, any][]
        const itens: { showId: string; nome: string }[] = []
        let ilegiveis = 0
        for (let k = 0; k < todas.length; k += 10) {
            const fatia = todas.slice(k, k + 10)
            const lidos = await Promise.all(fatia.map(([id]) => lerShow(id)))
            lidos.forEach((show: any, j) => {
                const [id, leve] = fatia[j]
                if (!show) {
                    ilegiveis++
                    return
                }
                if (!lerOriginal(show.meta?.original) || temLingua(coberturaDoShow(show, codigo)) || podeGravarNaFila(id, show)) return
                itens.push({ showId: id, nome: leve.name || "" })
            })
        }
        if (ilegiveis) avisar(`${ilegiveis} música(s) não puderam ser lidas e ficaram fora da lista`, "aviso", "lingua-fila-ilegiveis")
        if (!itens.length) return avisar("Nenhuma música com original anotado está sem a letra.", "info", "lingua-fila")
        itens.sort((a, b) => a.nome.localeCompare(b.nome, "pt"))
        const abrir = () => {
            // nunca por cima do que a pessoa abriu enquanto a biblioteca era lida
            if (get(editorDaLingua)) return avisar("Feche a tela “Segunda língua” e peça de novo a lista das que faltam.", "aviso", "lingua-fila")
            filaDaLingua.set({ itens, i: 0, codigo })
            abrirEditorDaLingua(itens[0].showId, codigo)
        }
        // demorou: a pessoa pode ja estar operando, e a tela prende o teclado. Ela abre quando quiser
        if (Date.now() - comeco > 3000) avisar(`${itens.length} música(s) sem a letra em inglês`, "info", "lingua-fila", { fixo: true, acao: { rotulo: "Abrir", fazer: abrir } })
        else abrir()
    } catch (e) {
        falhaAlta("segunda-lingua", e)
    } finally {
        lendo = false
    }
}

export const fecharFila = () => filaDaLingua.set(null)

/** a proxima da fila que ainda existe; no fim, fecha o editor */
export function andarNaFila() {
    const f = get(filaDaLingua)
    if (!f) return
    let i = f.i + 1
    while (i < f.itens.length && !(get(shows) as any)[f.itens[i].showId]) i++
    if (i >= f.itens.length) {
        fecharFila()
        fecharEditorDaLingua()
        avisar("Fim da lista de músicas sem a letra.", "info", "lingua-fila")
        return
    }
    filaDaLingua.set({ ...f, i })
    abrirEditorDaLingua(f.itens[i].showId, f.codigo)
}

let ultimoPedido = 0
/** a pausa entre as buscas (os sites recusam pedidos seguidos), contada do ultimo pedido que saiu de verdade */
export async function esperarVezDaFila(): Promise<void> {
    const espera = ultimoPedido + PAUSA_INTERNET_MS - Date.now()
    if (espera > 0) await new Promise((r) => setTimeout(r, espera))
}
export const marcarPedidoDaFila = () => (ultimoPedido = Date.now())
/** a musica da vez na fila? */
export const ehAVezNaFila = (showId: string): boolean => {
    const f = get(filaDaLingua)
    return !!f && f.itens[f.i]?.showId === showId
}
