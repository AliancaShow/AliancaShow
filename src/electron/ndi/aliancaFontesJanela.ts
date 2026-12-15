// Leva I1: janelas de programas para o item "Camera" do slide. Lista (popup) e resolucao (achar de novo a janela gravada).
// So o processo principal (desktopCapturer). A regra de achar: aliancaJanelaLogica.ts (pura, com teste).
// Medido 14/dez (Electron 37, Windows 11): janela minimizada some do getSources; fechada some; as nossas BrowserWindow voltam de
// getMediaSourceId como "window:<hwnd>:1" (o getSources usa ":0"), por isso a comparacao e pelo hwnd.
// O icone (sha1 do PNG do appIcon) protege contra hwnd reaproveitado e contra outro programa com o mesmo titulo.
import { createHash } from "crypto"
import { BrowserWindow, desktopCapturer } from "electron"
import { migalha } from "../utils/aliancaMigalhas"
import { filtrarJanelas, guardarPorUmTempo, resolverJanela, type JanelaListada, type JanelaSalva, type Resolucao } from "./aliancaJanelaLogica"

export type JanelaDoPopup = JanelaListada & { iconeUrl: string; miniatura: string }

/** os ids de captura das janelas do proprio AliancaShow (tambem a gaveta de Janelas, leva J) */
export function nossasJanelas(): string[] {
    return BrowserWindow.getAllWindows()
        .filter((w) => !w.isDestroyed())
        .map((w) => {
            try {
                return w.getMediaSourceId()
            } catch (err) {
                console.error("[AliancaShow] getMediaSourceId falhou", err)
                return ""
            }
        })
        .filter(Boolean)
}

function sha1(png: Buffer): string {
    return png.length ? createHash("sha1").update(png).digest("hex") : ""
}

async function fontes(comMiniatura: boolean) {
    migalha("captura-janelas", comMiniatura ? "com miniatura" : "sem miniatura")
    return desktopCapturer.getSources({ types: ["window"], fetchWindowIcons: true, thumbnailSize: comMiniatura ? { width: 320, height: 180 } : { width: 0, height: 0 } })
}

/** a secao "Janelas de programas" do popup: sem as nossas, sem titulo vazio (minimizadas o Windows ja nao lista) */
export async function listarJanelas(): Promise<JanelaDoPopup[]> {
    const lista = (await fontes(true)).map((s) => {
        const png = s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toPNG() : Buffer.alloc(0)
        return {
            fonteId: s.id,
            name: s.name,
            icone: sha1(png),
            iconeUrl: png.length ? "data:image/png;base64," + png.toString("base64") : "",
            miniatura: s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail.toDataURL() : ""
        }
    })
    return filtrarJanelas(lista, nossasJanelas())
}

/**
 * a lista para resolver, UMA para todos os pedidos de 1,5 s (MEDIO-2 da revisao B: medido 58-118 ms por getSources, o laco do processo
 * principal parado ate ~65 ms; varias saidas conferindo a mesma janela parada dividem a chamada)
 */
const listaParaResolver = guardarPorUmTempo(async () => (await fontes(false)).map((s) => ({ fonteId: s.id, name: s.name, icone: sha1(s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toPNG() : Buffer.alloc(0)) })), 1500)

/** hwnds vistos como a janela salva nesta execucao (titulo igual) ou confirmados pelo operador: so eles mudam de titulo sem pedir clique */
const confirmadas = new Set<string>()

/** o operador clicou "mostrar no telao" (G1): esta janela vale, mesmo com o titulo diferente do salvo */
export function confirmarJanela(fonteId: string) {
    if (typeof fonteId === "string" && fonteId.startsWith("window:")) confirmadas.add(fonteId)
}

/** acha a janela gravada no item (regra 1 estrita; senao reabriu/nao_encontrada/ambigua/nossa) */
export async function resolverJanelaSalva(salvo: JanelaSalva): Promise<Resolucao> {
    const r = resolverJanela(salvo, await listaParaResolver(), nossasJanelas(), confirmadas)
    if (r.motivo === "regra1" && r.fonteId) confirmadas.add(r.fonteId)
    return r
}
