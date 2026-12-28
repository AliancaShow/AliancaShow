// Leva 47 (André, 28/dez): confere, na JANELA PRINCIPAL, se a mídia que acabou de ir ao ar abre mesmo; se não abre, avisa o operador. Só lê (o
// telão não muda por isto) e só os metadados, uma vez cada vez que a mídia entra. Ligado por AliancaAvisos.svelte.
import { get } from "svelte/store"
import { encodeFilePath, getExtension, getMediaType, isLocalFile } from "../components/helpers/media"
import { outputs } from "../stores"
import { avisar, resolverAviso } from "./aliancaAvisos"
import { chaveDeEstragada, midiasNoAr, textoDeEstragada, type MidiaNoAr } from "./aliancaMidiaEstragadaLogica"

/** arquivo na nuvem pode falhar enquanto baixa: só avisa depois de falhar em todas */
const ESPERAS_MS = [200, 400, 700]
const LIMITE_MS = 8000

/** null = não respondeu a tempo (arquivo grande, rede): não é defeito */
function abre(m: MidiaNoAr): Promise<boolean | null> {
    return new Promise((resolve) => {
        const el: any = document.createElement(m.tipo === "video" ? "video" : "img")
        const certo = m.tipo === "video" ? "onloadedmetadata" : "onload"
        const fim = (r: boolean | null) => {
            clearTimeout(relogio)
            el[certo] = el.onerror = null
            el.removeAttribute("src")
            if (m.tipo === "video") el.load()
            resolve(r)
        }
        const relogio = setTimeout(() => fim(null), LIMITE_MS)
        el[certo] = () => fim(true)
        el.onerror = () => fim(false)
        if (m.tipo === "video") {
            el.preload = "metadata"
            el.muted = true
        }
        el.src = encodeFilePath(m.caminho)
    })
}

const agoraNoAr = () => midiasNoAr(get(outputs) as any, (c) => getMediaType(getExtension(c)), isLocalFile)

export function ligarMidiaEstragada(): () => void {
    let ligado = true
    let antes = new Set<string>()
    const conferindo = new Set<string>()

    async function conferir(m: MidiaNoAr) {
        if (conferindo.has(m.caminho)) return
        conferindo.add(m.caminho)
        try {
            for (const espera of ESPERAS_MS) {
                await new Promise((r) => setTimeout(r, espera))
                // saiu do ar no meio: não interessa mais
                if (!ligado || !agoraNoAr().some((x) => x.caminho === m.caminho)) return
                const r = await abre(m)
                if (r === null) return
                if (r) return resolverAviso(chaveDeEstragada(m.caminho))
            }
            if (ligado) avisar(textoDeEstragada(m.nome), "erro", chaveDeEstragada(m.caminho))
        } finally {
            conferindo.delete(m.caminho)
        }
    }

    const parar = outputs.subscribe(() => {
        const lista = agoraNoAr()
        const novas = lista.filter((m) => !antes.has(m.caminho))
        antes = new Set(lista.map((m) => m.caminho))
        novas.forEach((m) => void conferir(m))
    })
    return () => {
        ligado = false
        parar()
    }
}
