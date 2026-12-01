// "Limpar para logo" (leva 31): o botao Logo (no lugar do antigo "Limpar tudo" da faixa de camadas) e a tecla F6.
// Estado do logo da igreja, carga da partida, escolha (Configuracoes › Visual) e o `limparParaLogo`. A conta pura mora em aliancaLogoLogica.ts.
// So a JANELA PRINCIPAL importa este arquivo (AliancaCamadas, Preview, AliancaVisual): nenhum arquivo do fecho da janela de saida o importa
// (guarda em aliancaLogoGuarda.test.ts). Sem efeito de topo: so um `writable` e variaveis; nada assina store no nivel do modulo.
//
// O que o Logo faz (desenho_logo_v2 + critica_logo_v2):
//  - nunca espera a carga (A1): F6 com a carga pendente avisa "ainda esta carregando" e o telao nao muda; nada entra sozinho depois;
//  - a assinatura do ar e tirada ANTES de qualquer await (A1/A7); um segundo F6 durante a espera e ignorado (`emCurso`, 1a linha);
//  - confere no disco (existe? decodifica?) com teto de 1,5 s (A10); tela mudou, travou ou disco lento: aviso e o telao fica como estava;
//  - so retorno: age no TELAO, como o Limpar tudo agia (suspenderDesvio, decisao 9 do dono);
//  - audio e Spotify nao sao tocados; a seta continua de onde parou (clearSlide(false), como o F2). Ressalva (A12): com a Biblia no ar
//    (slide "temp") o clearSlide(false) nao guarda a posicao, igual ao F2 de hoje: a seta seguinte nao volta a Biblia.
//  - "Voltar o que foi limpo": a foto so e guardada com algo no ar (A4, a mesma guarda do clearAll) e SEM o audio (o logo nao para o
//    audio; restaurar o audio que continua tocando o pausaria).
import { get, writable } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { requestMain } from "../IPC/main"
import { outLocked, outputCache, outputs, overlays, styles } from "../stores"
import { clearOverlays, clearSlide, clearTimers, storeCache } from "../components/output/clear"
import { getAllActiveOutputIds, isOutCleared, setOutput } from "../components/helpers/output"
import { encodeFilePath } from "../components/helpers/media"
import { getActiveTimelinePlayback } from "../components/timeline/TimelinePlayback"
import { destinoRecusaTecla } from "./aliancaModo"
import { suspenderDesvio } from "./aliancaSoRetorno"
import { decidirAntesDoAr } from "./aliancaMidiaSumida"
import { chaveDeOffline } from "./aliancaMidiaSumidaLogica"
import { avisar, resolverAviso } from "./aliancaAvisos"
import { falhaAlta } from "./aliancaFalha"
import * as L from "./aliancaLogoLogica"

export const logoDaIgreja = writable<L.EstadoLogo>({ fase: "carregando" })

let carga: Promise<void> | null = null
/** cada carga/escolha ganha um numero: uma resposta velha nunca sobrescreve uma escolha mais nova */
let geracao = 0
let emCurso = false

const tempo = <T>(ms: number, valor: T) => new Promise<T>((r) => setTimeout(() => r(valor), ms))

/** a 1a chamada le o registro (e limpa copias velhas); `forcar` rele (Configuracoes › Visual ao abrir). Ninguem precisa esperar */
export function carregarLogo(forcar = false): Promise<void> {
    if (carga && !forcar) return carga
    const primeira = !carga
    const minha = ++geracao
    carga = (async () => {
        const r = await requestMain(Main.ALIANCA_LOGO, { acao: "ler", limparVelhas: primeira })
        await aplicar(r, minha)
    })().catch((e) => {
        falhaAlta("logo-ler", e)
        if (minha === geracao) logoDaIgreja.set({ fase: "invalido", motivo: String((e as any)?.message || e) })
    })
    return carga
}

type RespostaLogo = { ok: true; logo: L.Logo | null } | { ok: false; erro: string } | undefined

async function aplicar(r: RespostaLogo, minha: number): Promise<void> {
    const vale = () => minha === geracao
    if (!vale()) return
    if (!r) return logoDaIgreja.set({ fase: "invalido", motivo: "o programa não respondeu" })
    if (!r.ok) {
        logoDaIgreja.set({ fase: "invalido", motivo: r.erro })
        return avisar(L.textoInvalido(r.erro), "erro", L.CHAVE_INVALIDO)
    }
    resolverAviso(L.CHAVE_INVALIDO)
    if (!r.logo) return logoDaIgreja.set({ fase: "sem" })
    const logo = r.logo
    // existe? (pergunta sem cache; offline acende o aviso laranja `midia-offline:` e o X do botao). Com teto (A1)
    const existe = await Promise.race([decidirAntesDoAr(logo.caminho, "Logo (" + logo.nome + ")"), tempo(L.TETO_CARGA_MS, "tempo" as const)])
    if (!vale()) return
    if (existe === "tempo") {
        logoDaIgreja.set({ fase: "sumido", logo, motivo: "o disco não respondeu em " + L.TETO_CARGA_MS / 1000 + " s" })
        return avisar(L.textoCargaLenta(logo), "aviso", L.CHAVE_LENTO)
    }
    if (existe === "offline") return logoDaIgreja.set({ fase: "sumido", logo })
    // decodifica a COPIA uma vez (forca o OneDrive a baixar, ou acusa alto antes do culto)
    const d = await decodificar(logo.caminho, L.TETO_CARGA_MS)
    if (!vale()) return
    if (!d.ok) {
        logoDaIgreja.set({ fase: "ilegivel", logo, motivo: d.motivo })
        return avisar(L.textoIlegivel(logo, d.motivo), "aviso", L.chaveIlegivel(logo.caminho))
    }
    resolverAviso(L.chaveIlegivel(logo.caminho))
    resolverAviso(L.CHAVE_LENTO)
    logoDaIgreja.set({ fase: "pronto", logo })
}

/** o mesmo Chromium do telao: se nao decodifica aqui, nao desenha la */
export function decodificar(caminho: string, ms: number): Promise<{ ok: true; largura: number; altura: number } | { ok: false; motivo: string }> {
    let relogio: ReturnType<typeof setTimeout> | null = null
    const img = new Image()
    img.src = encodeFilePath(caminho)
    const limite = new Promise<{ ok: false; motivo: string }>((r) => {
        relogio = setTimeout(() => r({ ok: false, motivo: "o arquivo demorou mais de " + ms / 1000 + " s para abrir" }), ms)
    })
    const abre = img.decode().then(
        () => (L.decodificacaoOk({ largura: img.naturalWidth, altura: img.naturalHeight, svg: L.ehSvg(caminho) }) ? { ok: true as const, largura: img.naturalWidth, altura: img.naturalHeight } : { ok: false as const, motivo: "a imagem não tem tamanho" }),
        () => ({ ok: false as const, motivo: "o programa não consegue abrir esta imagem" })
    )
    return Promise.race([abre, limite]).finally(() => {
        if (relogio) clearTimeout(relogio)
    })
}

/** Configuracoes › Visual: a arte escolhida no dialogo. Recusa (com aviso) o que nao abre; nada muda */
export async function escolherLogo(origem: string): Promise<boolean> {
    try {
        if (!L.extensaoAceita(origem)) {
            avisar(`Formato não aceito para o logo. Use ${L.EXTENSOES_DO_LOGO.join(", ")}. Nada mudou.`, "aviso", "logo-escolha")
            return false
        }
        const d = await decodificar(origem, L.TETO_CARGA_MS)
        if (!d.ok) {
            avisar(`Esta imagem não abre no programa (${d.motivo}). Nada mudou.`, "aviso", "logo-escolha")
            return false
        }
        // revisao I3: imagem enorme decodificaria devagar a cada F6 (falso "demorou"); recusada aqui, com o tamanho dito
        if (L.grandeDemais({ largura: d.largura, altura: d.altura, svg: L.ehSvg(origem) })) {
            avisar(L.textoGrandeDemais(d.largura, d.altura), "aviso", "logo-escolha")
            return false
        }
        const r = await requestMain(Main.ALIANCA_LOGO, { acao: "guardar", origem })
        if (!r?.ok) {
            avisar(`O logo não foi guardado: ${(r as any)?.erro || "o programa não respondeu"}. Nada mudou.`, "erro", "logo-escolha")
            return false
        }
        resolverAviso("logo-escolha")
        const minha = ++geracao
        carga = Promise.resolve()
        await aplicar(r, minha)
        const agora = get(logoDaIgreja)
        if (agora.fase === "pronto") avisar("Logo guardado: " + agora.logo.nome, "info", "logo-escolha-ok")
        return agora.fase === "pronto"
    } catch (e) {
        falhaAlta("logo-escolher", e)
        return false
    }
}

/** Configuracoes › Visual: [Tirar]. Grava {"arquivo": null}; o botao volta a "sem logo" */
export async function tirarLogo(): Promise<boolean> {
    try {
        const r = await requestMain(Main.ALIANCA_LOGO, { acao: "tirar" })
        if (!r?.ok) {
            avisar(`O logo não foi tirado: ${(r as any)?.erro || "o programa não respondeu"}.`, "erro", "logo-escolha")
            return false
        }
        const antes = get(logoDaIgreja)
        geracao++
        carga = Promise.resolve()
        if ("logo" in antes) {
            resolverAviso(L.chaveIlegivel(antes.logo.caminho))
            // a arte tirada nao existe mais para o programa: o aviso "Midia offline... Logo (x)" nao fica aceso falando dela
            resolverAviso(chaveDeOffline(antes.logo.caminho))
        }
        resolverAviso(L.CHAVE_F6)
        resolverAviso(L.CHAVE_INVALIDO)
        resolverAviso(L.CHAVE_LENTO)
        resolverAviso("logo-escolha")
        logoDaIgreja.set({ fase: "sem" })
        return true
    } catch (e) {
        falhaAlta("logo-tirar", e)
        return false
    }
}

/**
 * existe + decodifica, tudo dentro do teto. Quem chega depois do teto e ignorado. No teto: se o disco ja disse que o arquivo existe e so a
 * decodificacao esta pendente, a resposta e "lento-abrir" (revisao I3: nao culpa o disco); senao, "tempo"
 */
async function conferirNoDisco(logo: L.Logo, ms: number): Promise<L.RespostaDoDisco> {
    let existeRespondeu: string | null = null
    const existeP = decidirAntesDoAr(logo.caminho, "Logo (" + logo.nome + ")").then((v) => {
        existeRespondeu = v
        return v
    })
    const confere = (async (): Promise<L.RespostaDoDisco> => {
        // o decode tem folga sobre o teto: quem decide "demorou" e o teto de fora
        const [existe, d] = await Promise.all([existeP, decodificar(logo.caminho, ms + 1000)])
        if (existe === "offline") return "offline"
        return d.ok ? "ao-ar" : "ilegivel"
    })()
    const teto = tempo(ms, "tempo" as const).then((): L.RespostaDoDisco => {
        if (existeRespondeu === "offline") return "offline"
        return existeRespondeu ? "lento-abrir" : "tempo"
    })
    return Promise.race([confere, teto])
}

export async function limparParaLogo(): Promise<void> {
    if (emCurso) return // A1: um F6 ja esta esperando o disco; este e ignorado (sem aviso falso de "a tela mudou")
    emCurso = true
    try {
        if (get(outLocked) || destinoRecusaTecla()) return
        // A1/A7: a assinatura do ar e tirada AGORA, antes de qualquer await
        const ids = getAllActiveOutputIds()
        const antes = L.assinaturaDoAr(get(outputs), ids)
        // A1: nunca espera a carga. Nao comecou: dispara e avisa (estado "carregando")
        if (!carga) void carregarLogo()
        const estado = get(logoDaIgreja)
        const caminho = "logo" in estado ? estado.logo.caminho : ""
        const a = L.decidirAntes({ estado, soLogo: L.soLogoNoAr(get(outputs), ids, get(overlays), caminho) })
        if (a.acao === "avisar") return avisar(a.aviso.texto, a.aviso.nivel, a.aviso.chave)
        if (a.acao !== "conferir") return
        // revisao I2: nenhuma saida ativa desenha a camada Fundo -> o logo nao apareceria e a letra sairia: avisa e nao muda nada
        if (!L.algumaSaidaMostraFundo(get(outputs), get(styles), ids)) return avisar(L.textoSemFundo(), "aviso", L.CHAVE_F6)

        const resposta = await conferirNoDisco(a.logo, L.TETO_F6_MS)
        const d = L.decidirDepois({ resposta, travada: get(outLocked), assinaturaAntes: antes, assinaturaAgora: L.assinaturaDoAr(get(outputs), getAllActiveOutputIds()) })
        const mesmaArte = () => {
            const s = get(logoDaIgreja)
            return "logo" in s && s.logo.caminho === a.logo.caminho
        }
        if (d.acao === "sumido") {
            if (mesmaArte()) logoDaIgreja.set({ fase: "sumido", logo: a.logo })
            return
        }
        if (d.acao === "ilegivel") {
            const motivo = "o programa não consegue abrir esta imagem agora"
            if (mesmaArte()) logoDaIgreja.set({ fase: "ilegivel", logo: a.logo, motivo })
            return avisar(L.textoIlegivel(a.logo, motivo), "aviso", L.chaveIlegivel(a.logo.caminho))
        }
        if (d.acao === "avisar") return avisar(d.aviso.texto, d.aviso.nivel, d.aviso.chave)
        if (d.acao !== "mostrar") return
        if (!mesmaArte()) return // a arte foi trocada ou tirada durante a espera: nao poe a velha
        // o Visual pode ter mudado durante a espera (a assinatura nao ve estilo): confere de novo
        if (!L.algumaSaidaMostraFundo(get(outputs), get(styles), getAllActiveOutputIds())) return avisar(L.textoSemFundo(), "aviso", L.CHAVE_F6)
        if (get(logoDaIgreja).fase === "sumido") {
            // o arquivo voltou (ou o disco, que estava lento, respondeu)
            logoDaIgreja.set({ fase: "pronto", logo: a.logo })
            resolverAviso(L.CHAVE_LENTO)
        }
        porNoAr(a.logo)
    } catch (e) {
        falhaAlta("logo-f6", e)
    } finally {
        emCurso = false
    }
}

/** tudo sincrono: o slide sai ANTES de o logo entrar (um quadro intermediario e preto, nunca letra sobre o logo) */
function porNoAr(logo: L.Logo) {
    const volta = suspenderDesvio() // decisao 9: age no telao como o Limpar tudo agia (so retorno incluso)
    try {
        if (destinoRecusaTecla()) return
        // A4: a mesma guarda do clearAll (tela limpa nao sobrescreve a foto: Esc por engano -> F6 -> Voltar ainda volta o slide)
        if (!isOutCleared(null)) {
            storeCache()
            // o logo nao para o audio: a foto nao leva audio (restaurar o que continua tocando o pausaria)
            outputCache.update((c) => {
                if (c) {
                    c.playingAudioData = []
                    c.playingMetronome = false
                }
                return c
            })
        }
        getActiveTimelinePlayback()?.stop()
        clearTimers()
        clearOverlays()
        clearSlide(false)
        setOutput("background", L.fundoDoLogo(logo))
    } finally {
        volta()
    }
}
