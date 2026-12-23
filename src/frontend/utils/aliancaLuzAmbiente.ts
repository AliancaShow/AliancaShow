// Leva 44: a luz ambiente da janela principal tem a cor do fundo que ESTA no ar na tela principal. Uma conta por troca de fundo (a miniatura que o
// app ja guarda, reduzida a 8x8), nada por quadro. So leitura: nao escreve em `outputs` nem chega a janela de saida.
import { derived, type Readable } from "svelte/store"
import { encodeFilePath, loadThumbnail, mediaSize } from "../components/helpers/media"
import { outputs, special } from "../stores"
import { coresDaLuz } from "./aliancaLuzAmbienteLogica"
import { saidasDasAbas } from "./aliancaTransporteLogica"

const LADO = 8
const guardadas = new Map<string, [string, string] | null>()

async function lerCores(caminho: string): Promise<[string, string] | null> {
    const miniatura = await loadThumbnail(caminho, mediaSize.small)
    if (!miniatura) return null
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.src = encodeFilePath(miniatura)
    await img.decode()
    const tela = document.createElement("canvas")
    tela.width = tela.height = LADO
    const ctx = tela.getContext("2d", { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, LADO, LADO)
    return coresDaLuz(ctx.getImageData(0, 0, LADO, LADO).data)
}

const fundoNoAr = derived([outputs, special], ([$outputs, $special]) => {
    const id = saidasDasAbas($outputs, ($special as any)?.aliancaSaidaPrincipal).principal
    const fundo = ($outputs as any)[id]?.out?.background
    return String(fundo?.path || fundo?.id || "")
})

export const luzDoFundo: Readable<[string, string] | null> = derived(
    fundoNoAr,
    ($caminho, set: (v: [string, string] | null) => void) => {
        if (!$caminho) return set(null)
        const pronta = guardadas.get($caminho)
        if (pronta !== undefined) return set(pronta)
        let vale = true
        // fundo sem miniatura (camera, tela, arquivo sumido): sem luz. A falha do arquivo ja tem aviso proprio (aliancaMidiaSumida)
        lerCores($caminho)
            .then((c) => {
                guardadas.set($caminho, c)
                if (vale) set(c)
            })
            .catch((e) => {
                console.warn("luz ambiente:", e)
                if (vale) set(null)
            })
        return () => (vale = false)
    },
    null as [string, string] | null
)
