// Leva K (recarregar a tela sem apagar o telao), lado da tela principal. So age quando a tela foi recarregada pela caixa "A tela do AliançaShow
// parou" (marca #alianca-recarga no endereco; o updateSettings.ts ja pulou a partida das saidas). Ate o PRONTA, o processo principal segura
// tudo o que esta tela manda as saidas (a barreira, src/electron/utils/aliancaRecargaTela.ts): as lojas da partida nunca chegam ao telao.
//   1. aviso "Reconectando ao telão…"; espera as configuracoes (`outputs`) e tira a marca do endereco;
//   2. pede o retrato ao processo principal (o `outputs` com o `out` de antes da queda e o estado de cada saida);
//   3. espera a lista de shows e carrega os shows no ar (so para o painel No ar; a Biblia vai dentro do slide). Show que nao carregou = aviso,
//      nunca barreira presa;
//   4. espera `loaded` + o sossego da partida, poe o retrato nas lojas (outputs, outputState, outputDisplay) e manda PRONTA: a barreira cai.
//      Nada mais e reenviado (a saida ja tem tudo); so se uma saida recarregou durante a queda (pediu dados a uma tela morta) vai tudo de novo;
//   5. religa o gravador de audio da tela (checkWindowCapture pulado na partida; o CAPTURE do principal nao e reenviado: o NDI nao pisca).
// Mudanca no telao feita entre a tela aparecer e o PRONTA (clique, remoto) nao sai: e dita no aviso. Tudo tem prazo (25 s): estourou ou
// falhou sem retrato valido = aviso de erro fixo e a barreira FICA (o telao nao apaga); "Retomar o telão" solta de proposito.
import { get } from "svelte/store"
import { loaded, outputDisplay, outputs, outputState, shows, showsCache } from "../stores"
import { avisar, resolverAviso } from "./aliancaAvisos"
import { CANAL_RECARGA_DADOS, CANAL_RECARGA_LIBERAR, CANAL_RECARGA_PEDIR, CANAL_RECARGA_PRONTA, conferirDados, ehRecargaDaQueda, marcaDoNoAr, PRAZO_RECONEXAO_MS, showsNoAr, SOSSEGO_DEPOIS_DE_LOADED_MS, telaoLigado, TEXTO_ACAO_PERDIDA, TEXTO_RECONECTANDO, textoDaFalha, textoShowSemCarregar, type DadosDaRecarga } from "./aliancaRecargaTelaLogica"

const ESPERA_RESPOSTA_MS = 5_000
const ESCUTA = "alianca-recarga-tela"
const CHAVE_RECONECTANDO = "recarga-reconectando"
let ligada = false
let encerrada = false
/** o retrato valido recebido (ainda nao posto nas lojas): numa falha depois dele, ele vai as lojas, para o "Retomar" nunca mandar um slide velho */
let retratoPendente: Extract<DadosDaRecarga, { ok: true }> | null = null

function aplicarRetrato(d: Extract<DadosDaRecarga, { ok: true }>) {
    outputs.set(d.outputs)
    outputState.set(d.estados)
    outputDisplay.set(telaoLigado(d.estados))
    retratoPendente = null
}

export function ligarRecargaDaTela(): void {
    if (ligada || !ehRecargaDaQueda(globalThis.location?.hash)) return
    ligada = true
    avisar(TEXTO_RECONECTANDO, "aviso", CHAVE_RECONECTANDO, { fixo: true })
    const prazo = new Promise<"prazo">((r) => setTimeout(() => r("prazo"), PRAZO_RECONEXAO_MS))
    Promise.race([reconectar(), prazo])
        .then((r) => {
            if (r === "prazo" && !encerrada) falhar("a reconexão passou de " + PRAZO_RECONEXAO_MS / 1000 + " s")
        })
        .catch((e) => falhar("erro: " + String(e?.message || e)))
}

async function reconectar(): Promise<void> {
    const api = (window as any).api
    if (!api?.send || !api?.receive) return falhar("window.api ausente")
    await esperarAte(() => Object.keys(get(outputs) || {}).length > 0)
    if (encerrada) return
    tirarMarca()
    const daPartida = marcaDoNoAr(get(outputs))
    const d = await pedirRetrato(api)
    if (encerrada) return
    if (!d.ok) return falhar(d.motivo)
    retratoPendente = d

    // so para o painel No ar: a lista de shows (vem depois das configuracoes) e o conteudo de cada show no ar
    const ids = showsNoAr(d.outputs)
    let semCarregar: string[] = []
    if (ids.length) {
        await esperarAte(() => ids.every((id) => !!get(shows)[id]), 8_000)
        try {
            const { loadShows } = await import("../components/helpers/setShow")
            await Promise.race([loadShows(ids.filter((id) => get(shows)[id])), new Promise((r) => setTimeout(r, 8_000))])
        } catch (e) {
            console.error("[AliancaShow] recarga da tela: loadShows", e)
        }
        semCarregar = ids.filter((id) => !get(showsCache)[id])
    }
    if (encerrada) return

    // a partida termina (loaded + os timers dela) com a barreira fechada; so entao o retrato vai as lojas e o PRONTA sai
    await esperarAte(() => get(loaded) === true)
    await new Promise((r) => setTimeout(r, SOSSEGO_DEPOIS_DE_LOADED_MS))
    if (encerrada) return
    const mexeram = marcaDoNoAr(get(outputs)) !== daPartida
    aplicarRetrato(d)
    encerrada = true
    api.send(CANAL_RECARGA_PRONTA, { ok: true, mexeram, semCarregar })
    resolverAviso(CHAVE_RECONECTANDO)
    if (d.reenviarTudo) await mandarTudo()
    await religarGravador()
    if (semCarregar.length) avisar(textoShowSemCarregar(semCarregar), "aviso", "recarga-show")
    if (mexeram) avisar(TEXTO_ACAO_PERDIDA, "aviso", "recarga-acao-perdida")
}

function pedirRetrato(api: any): Promise<DadosDaRecarga> {
    return new Promise((res) => {
        const t = setTimeout(() => {
            api.removeListener?.(CANAL_RECARGA_DADOS, ESCUTA)
            res({ ok: false, motivo: "o processo principal não respondeu em " + ESPERA_RESPOSTA_MS / 1000 + " s" })
        }, ESPERA_RESPOSTA_MS)
        api.receive(
            CANAL_RECARGA_DADOS,
            (d: unknown) => {
                clearTimeout(t)
                api.removeListener?.(CANAL_RECARGA_DADOS, ESCUTA)
                res(conferirDados(d))
            },
            ESCUTA
        )
        api.send(CANAL_RECARGA_PEDIR, {})
    })
}

async function mandarTudo() {
    const { sendInitialOutputData } = await import("./listeners")
    sendInitialOutputData()
}

async function religarGravador() {
    try {
        const { AudioAnalyser } = await import("../audio/audioAnalyser")
        AudioAnalyser.recorderActivate()
    } catch (e) {
        console.error("[AliancaShow] recarga da tela: o gravador de áudio não religou", e)
    }
}

function falhar(motivo: string) {
    if (encerrada) return
    encerrada = true
    tirarMarca()
    resolverAviso(CHAVE_RECONECTANDO)
    // com a barreira fechada nada sai; o retrato vai as lojas para que "Retomar o telão" mande o que ESTA no ar
    if (retratoPendente) aplicarRetrato(retratoPendente)
    console.error("[AliancaShow] recarga da tela: o telão não foi reconectado:", motivo)
    const api = (window as any).api
    try {
        api?.send?.(CANAL_RECARGA_PRONTA, { ok: false, motivo })
    } catch {
        // o aviso abaixo ja diz
    }
    avisar(textoDaFalha(motivo), "erro", "recarga-telao", {
        fixo: true,
        acao: {
            rotulo: "Retomar o telão",
            fazer: () => {
                resolverAviso("recarga-telao")
                api?.send?.(CANAL_RECARGA_LIBERAR, {})
                mandarTudo().catch((e) => console.error("[AliancaShow] retomar o telão:", e))
            }
        }
    })
}

function tirarMarca() {
    try {
        if (location.hash) history.replaceState(history.state, "", location.pathname + location.search)
    } catch (e) {
        console.error("[AliancaShow] recarga da tela: nao tirei a marca do endereco", e)
    }
}

async function esperarAte(cond: () => boolean, ms = PRAZO_RECONEXAO_MS): Promise<boolean> {
    const fim = Date.now() + ms
    while (Date.now() < fim && !encerrada) {
        if (cond()) return true
        await new Promise((r) => setTimeout(r, 100))
    }
    return cond()
}
