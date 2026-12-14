// Leva I1: janelas de programas para o item "Camera" do slide. Lista (popup) e resolucao (achar de novo a janela gravada).
// So o processo principal (desktopCapturer). A regra de achar: aliancaJanelaLogica.ts (pura, com teste).
// Medido 14/dez (Electron 37, Windows 11): janela minimizada some do getSources; fechada some; as nossas BrowserWindow voltam de
// getMediaSourceId como "window:<hwnd>:1" (o getSources usa ":0"), por isso a comparacao e pelo hwnd.
// O icone (sha1 do PNG do appIcon) protege contra hwnd reaproveitado e contra outro programa com o mesmo titulo.
import { createHash } from "crypto"
import { BrowserWindow, desktopCapturer } from "electron"
import { filtrarJanelas, resolverJanela, type JanelaListada, type JanelaSalva, type Resolucao } from "./aliancaJanelaLogica"

export type JanelaDoPopup = JanelaListada & { iconeUrl: string; miniatura: string }

function nossas(): string[] {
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
    return filtrarJanelas(lista, nossas())
}

/** acha a janela gravada no item (regras 1-2 estritas; senao nao_encontrada/ambigua/nossa) */
export async function resolverJanelaSalva(salvo: JanelaSalva): Promise<Resolucao> {
    const lista = (await fontes(false)).map((s) => ({ fonteId: s.id, name: s.name, icone: sha1(s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toPNG() : Buffer.alloc(0)) }))
    return resolverJanela(salvo, lista, nossas())
}
