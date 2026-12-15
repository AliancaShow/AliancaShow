// Recepcao NDI (leva I1): casca que liga a "fonte ao vivo" (aliancaFontesNdi.ts) ao app.
// O protocolo antigo (RECEIVE_STREAM, CAPTURE_STREAM, CAPTURE_DESTROY, a lista unica `sendToOutputs`, o `toApp` de todo quadro) saiu:
// a janela principal desmontando uma miniatura tirava o Painel LED da lista e o telao congelava sem aviso (B1). Agora cada componente
// montado e um token da janela que o mandou (e.sender), e cada janela recebe so o que assinou.
import { hostname } from "os"
import { setFlagsFromString } from "v8"
import { runInNewContext } from "vm"
import { webContents } from "electron"
import { toApp } from ".."
import { NDI } from "../../types/Channels"
import { OutputHelper } from "../output/OutputHelper"
import { ALIANCA_FONTE_ESTADO, FontesAoVivo, type GrandioseNdi } from "./aliancaFontesNdi"
import { getStore } from "../data/store"
import { NdiSender } from "./NdiSender"
import { migalha } from "../utils/aliancaMigalhas"

let warned = false
const loadGrandiose = async () => {
    try {
        return await import("grandiose")
    } catch (err) {
        if (!warned) console.warn("NDI not available:", err.message)
        warned = true
        return null
    }
}

/** os nomes NDI deste app: os emissores ligados e TODAS as saidas configuradas com NDI (B7: uma desligada pode ser ligada depois) */
function nomesNdiDoApp(): string[] {
    const nomes = new Set(Object.values(NdiSender.NDI).map((n) => n.name))
    try {
        const saidas: Record<string, any> = (getStore("SETTINGS") as any)?.outputs || {}
        Object.values(saidas).forEach((o) => {
            if (o?.ndi) nomes.add(NdiSender.initNameNDI(o.ndiData?.name, o.name))
        })
    } catch (err) {
        console.error("[AliancaShow] NDI: nao li as saidas configuradas (a trava da fonte propria fica so com as ligadas)", err)
    }
    return [...nomes]
}

/** o gc() do V8 sem a flag de linha de comando (o index.ts e do fecho): so para fechar a conexao de um receptor NDI solto (M1) */
let gcDoV8: (() => void) | null = null
function coletarLixo() {
    migalha("gc-forcado")
    if (!gcDoV8) {
        setFlagsFromString("--expose-gc")
        gcDoV8 = runInNewContext("gc")
    }
    gcDoV8!()
    migalha("gc-ok")
}

export class NdiReceiver {
    static ndiDisabled = false
    private static grupos = ""
    private static findSourcesInterval: NodeJS.Timeout | null = null
    private static listaPendente: ((fontes: any[]) => void) | null = null

    static fontes = new FontesAoVivo({
        carregar: async () => (NdiReceiver.ndiDisabled ? null : ((await loadGrandiose()) as unknown as GrandioseNdi | null)),
        enviar: (wc, msg) => {
            const alvo = webContents.fromId(wc)
            if (!alvo || alvo.isDestroyed()) return
            alvo.send(NDI, msg)
        },
        avisarPrincipal: (msg) => toApp(NDI, { channel: ALIANCA_FONTE_ESTADO, data: msg }),
        saidaDoWc: (wc) => OutputHelper.getAllOutputs().find((o) => o.window && !o.window.isDestroyed() && o.window.webContents.id === wc)?.id || null,
        pc: hostname(),
        emissores: () => nomesNdiDoApp(),
        coletar: coletarLixo,
        grupos: () => NdiReceiver.grupos,
        // credito 2 (medido 14/dez, perfil de teste, 1080p a 26 qps, LED + NDI-FullScreen escondidas + principal): com 1 as saidas
        // desenhavam 15-18 qps; com 2, 25,6 (o qps da fonte). Ver desenho 2d.
        credito: 2
    })

    /** a gaveta NDI (RECEIVE_LIST). A chamada nova resolve a anterior com a lista que ja tinha (antes ela ficava pendurada para sempre) */
    static async findStreamsNDI(data: { groups?: string }): Promise<{ name: string; urlAddress: string }[]> {
        if (this.ndiDisabled) return []
        this.grupos = data?.groups || ""
        if (this.findSourcesInterval) clearInterval(this.findSourcesInterval)

        const grandiose = await loadGrandiose()
        if (!grandiose) return []

        const finder: any = await grandiose.find({ showLocalSources: true, groups: data.groups || "" })
        if (this.listaPendente) this.listaPendente(this.fontes.semProprias(finder.sources()))
        return new Promise<any[]>((resolve) => {
            this.listaPendente = resolve
            // without the interval it only finds one source: https://github.com/emanspeaks/grandiose/commit/271cd73b5269ab827155a1a944c15d3b5fe4d564
            let previousLength = 0
            this.findSourcesInterval = setInterval(() => {
                const sources = finder.sources()
                if (previousLength === sources.length) {
                    clearInterval(this.findSourcesInterval!)
                    this.findSourcesInterval = null
                    if (this.listaPendente === resolve) this.listaPendente = null
                    resolve(this.fontes.semProprias(sources))
                }
                previousLength = sources.length
            }, 1000)
        })
    }

    /** o app fecha (close.ts): todos os lacos param. Os receptores ficam para o GC (o grandiose nao tem destroy de receptor) */
    static stopReceiversNDI() {
        this.fontes.parar()
    }
}
