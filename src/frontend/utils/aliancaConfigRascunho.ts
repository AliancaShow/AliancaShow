// Configuracoes (leva 44): "Voltar como estava". Cada ajuste vale na hora e vai ao disco sozinho (aliancaSalvarLogo); nao ha Salvar nem
// Descartar. Ao ABRIR a pagina uma foto nova e tirada (copia); so conta o que a pagina mexeu: o caminho da LISTA (aliancaConfigRascunhoLogica)
// cuja loja mudou ate 400 ms depois de um gesto na pagina ou numa janela que ela abriu. O que muda sozinho (Sirvo, migracoes, a pilula do
// topo) entra na foto e nunca e desfeito.
// O Visual volta pelo aplicador (quem chama passa a funcao: importar o aplicador daqui faria um ciclo). O som volta ligacao por ligacao.
import { get, writable, type Writable } from "svelte/store"
import { NDI, OUTPUT } from "../../types/Channels"
import { Main } from "../../types/IPC/Main"
import type { AudioRoutingConfig } from "../../types/AudioRouting"
import { sendMain } from "../IPC/main"
import { audioChannelsData, audioRouting, autoOutput, autosave, companion, disabledServers, fullColors, labelsDisabled, language, maxConnections, obsData, outputs, ports, profiles, remotePassword, serverData, special, timeFormat, transitionData } from "../stores"
import { falhaAlta } from "./aliancaFalha"
import { aceitarCaminho, aindaDiferentes, caminhosMudados, CHAVES_DA_TRAVA, copiar, eDaPagina, juntarCaminhos, LISTA, naLista, porNoCaminho, restaurarSaidas, trocaDePapel, valorNoCaminho, vistaDasSaidas, visuaisDeVolta, type Caminho, type Foto } from "./aliancaConfigRascunhoLogica"
import { desfazerDiferenca, semDiferenca, somarDiferenca, vaziaADiferenca, type DiferencaDoSom } from "./aliancaConfigSomLogica"
import { setLanguage } from "./language"
import { send } from "./request"

/** quantos ajustes a pagina mudou desde que abriu (0 = o botao nao aparece) */
export const alteracoesNaoSalvas: Writable<number> = writable(0)

const LOJAS: { [nome: string]: Writable<any> } = {
    language,
    timeFormat,
    labelsDisabled,
    fullColors,
    transitionData,
    autosave,
    autoOutput,
    ports,
    maxConnections,
    disabledServers,
    remotePassword,
    serverData,
    companion,
    obsData,
    audioChannelsData,
    profiles,
    special
}

/** copia do estado de agora: so o que esta na LISTA */
function lerAgora(): Foto {
    const f: Foto = {}
    for (const [nome, loja] of Object.entries(LOJAS)) {
        const v = get(loja)
        const chaves = LISTA[nome]
        f[nome] = chaves === true ? copiar(v) : Object.fromEntries((chaves as readonly string[]).filter((k) => v?.[k] !== undefined).map((k) => [k, copiar(v[k])]))
    }
    f.outputs = vistaDasSaidas(get(outputs))
    return f
}

let foto: Foto = {}
let ultimaLeitura: Foto = {}
let tocados: Caminho[] = []
let aberta = false
let ultimoGesto = -Infinity
const notificadas = new Map<string, number>()
let paradas: (() => void)[] = []
let agenda: ReturnType<typeof setTimeout> | null = null
let ultimaVistaDeSaidas = ""
let ultimoSom: AudioRoutingConfig | null = null
let som: DiferencaDoSom = semDiferenca()
let idsDaAbertura = new Set<string>()

/** um gesto na pagina (ou numa janela que ela abriu): o que mudar ate 400 ms depois e dela */
export function marcarGestoNaPagina() {
    ultimoGesto = Date.now()
}

/** decide de quem e cada mudanca: da pagina (conta e volta) ou de fora (entra na foto) */
function separar(caminhos: Caminho[], agora: Foto, daPagina: (c: Caminho) => boolean) {
    for (const c of caminhos) {
        const minha = daPagina(c) && !trocaDePapel(c, foto, agora)
        if (minha) tocados = juntarCaminhos(tocados, [c])
        else if (!tocados.some((t) => t.join("\u0001") === c.join("\u0001")) || trocaDePapel(c, foto, agora)) aceitarCaminho(foto, agora, c)
    }
}
function publicar(agora: Foto) {
    const n = aindaDiferentes(foto, agora, tocados).length + (vaziaADiferenca(som) ? 0 : 1)
    alteracoesNaoSalvas.set(n)
    return n
}
function recontar() {
    if (agenda) clearTimeout(agenda)
    agenda = null
    const agora = lerAgora()
    if (aberta) {
        separar(caminhosMudados(ultimaLeitura, agora), agora, (c) => eDaPagina(notificadas.get(c[0]), ultimoGesto))
        // saida criada com a pagina aberta: a partir de agora ela tem foto propria
        for (const id of Object.keys(agora.outputs)) if (!foto.outputs[id]) foto.outputs[id] = copiar(agora.outputs[id])
        if (notificadas.has("audioRouting")) {
            const s = copiar(get(audioRouting))
            if (eDaPagina(notificadas.get("audioRouting"), ultimoGesto)) som = somarDiferenca(som, ultimoSom, s)
            ultimoSom = s
        }
        ultimaLeitura = agora
        notificadas.clear()
    }
    return publicar(agora)
}
function mudouA(nome: string) {
    // dentro da janela de um gesto a primeira notificacao vence (uma segunda, tardia, nao tira a mudanca da pagina)
    const agora = Date.now()
    const antes = notificadas.get(nome)
    if (antes === undefined || !eDaPagina(antes, ultimoGesto)) notificadas.set(nome, agora)
    if (!agenda) agenda = setTimeout(recontar, 150)
}

/** uma loja mudada por algo que se grava sozinho. Com a pagina fechada nao ha foto; fora da LISTA nunca volta */
export function aceitarNaFoto(nome: string) {
    if (!aberta || !LISTA[nome]) return
    const agora = lerAgora()
    foto[nome] = copiar(agora[nome])
    ultimaLeitura[nome] = copiar(agora[nome])
}

/**
 * caminhos escritos por quem vale na hora (o Visual, a tela principal, Chamadas). Se veio de um gesto NESTA pagina, e dela e volta; se veio de
 * fora (a pilula do topo, a migracao), entra na foto. O que nao esta na LISTA (ex.: `styles`, resultado do Visual) nao entra em lugar nenhum.
 */
export function aceitarCaminhosNaFoto(caminhos: string[][]) {
    if (!aberta) return
    const meus = caminhos.filter(naLista)
    if (!meus.length) return
    const agora = lerAgora()
    separar(
        meus.filter((c) => caminhosMudados(ultimaLeitura, agora).some((m) => m.join("\u0001") === c.join("\u0001"))),
        agora,
        () => eDaPagina(Date.now(), ultimoGesto)
    )
    for (const c of meus) aceitarCaminho(ultimaLeitura, agora, c)
    publicar(agora)
}

/** a pagina abriu: foto nova, nada mexido */
export function iniciarRascunho() {
    pararRascunho()
    foto = lerAgora()
    ultimaLeitura = lerAgora()
    tocados = []
    som = semDiferenca()
    ultimoSom = copiar(get(audioRouting))
    ultimaVistaDeSaidas = JSON.stringify(foto.outputs)
    idsDaAbertura = new Set(Object.keys(foto.outputs))
    aberta = true
    const ouvir = (loja: Writable<any>, aoMudar: (v: any) => void) => {
        let primeira = true
        paradas.push(loja.subscribe((v) => (primeira ? void (primeira = false) : aoMudar(v))))
    }
    for (const [nome, loja] of Object.entries(LOJAS)) ouvir(loja, () => mudouA(nome))
    ouvir(audioRouting, () => mudouA("audioRouting"))
    // `outputs` muda a cada slide que vai ao ar: so contar quando a vista reduzida mudou
    ouvir(outputs, (o) => {
        const v = JSON.stringify(vistaDasSaidas(o))
        if (v === ultimaVistaDeSaidas) return
        ultimaVistaDeSaidas = v
        mudouA("outputs")
    })
    alteracoesNaoSalvas.set(0)
}

export function pararRascunho() {
    paradas.forEach((p) => p())
    paradas = []
    if (agenda) clearTimeout(agenda)
    agenda = null
    notificadas.clear()
    ultimoGesto = -Infinity
    aberta = false
    alteracoesNaoSalvas.set(0)
}

export type Voltar = {
    /** repoe a lista de Visuais e o que vale, pelo aplicador (que escreve estilo e retorno) */
    visual: (lista: any, ativo: string | undefined) => void
    /** a tela esta no ar e travada? as chaves do bloco Saida dela ficam como estao */
    travada: (saida: string) => boolean
    /** refaz o relogio do salvar sozinho e o Remote Clicker (importa-los daqui puxaria o Firebase para dentro do aplicador do Visual) */
    relogioDeSalvar: () => void
    clicker: (ligado: boolean) => void
}

/**
 * devolve o que a pagina mudou ao que era quando ela abriu E refaz o efeito que o controle faria. `presos` = quantos nao voltaram porque a
 * tela esta no ar e travada.
 */
export function voltarComoEstava({ visual, travada, relogioDeSalvar, clicker }: Voltar): { voltaram: number; presos: number } {
    if (!aberta) return { voltaram: 0, presos: 0 }
    recontar()
    const agora = lerAgora()
    const todos = aindaDiferentes(foto, agora, tocados)
    const presos = todos.filter((c) => c[0] === "outputs" && CHAVES_DA_TRAVA.includes(c[2]) && travada(c[1]))
    const voltam = todos.filter((c) => !presos.includes(c))
    const mexeu = (loja: string, chave?: string) => voltam.some((c) => c[0] === loja && (!chave || c[1] === chave))
    const doVisual = (c: Caminho) => c[0] === "special" && (c[1] === "aliancaVisuais" || c[1] === "aliancaVisualAtivo")
    const erros: unknown[] = []
    const tentar = (f: () => void) => {
        try {
            f()
        } catch (e) {
            erros.push(e)
        }
    }

    for (const [nome, loja] of Object.entries(LOJAS)) {
        const meus = voltam.filter((c) => c[0] === nome && !doVisual(c))
        if (!meus.length) continue
        tentar(() => {
            if (nome === "language") return void setLanguage(foto.language)
            const alvo: Foto = { [nome]: copiar(get(loja)) }
            for (const c of meus) porNoCaminho(alvo, c, valorNoCaminho(foto, c))
            loja.set(alvo[nome])
        })
    }
    const deSaida = voltam.filter((c) => c[0] === "outputs")
    if (deSaida.length)
        tentar(() => {
            let efeitos: ReturnType<typeof restaurarSaidas> = {
                porCima: [],
                ndi: []
            }
            outputs.update((a: any) => {
                efeitos = restaurarSaidas(a, foto.outputs, deSaida)
                return a
            })
            const o: any = get(outputs)
            for (const { id, valor } of efeitos.porCima) if (o[id]?.enabled) send(OUTPUT, ["SET_VALUE"], { id, key: "alwaysOnTop", value: valor })
            for (const id of efeitos.ndi) send(NDI, ["NDI_DATA"], { id, ...(o[id]?.ndiData || {}) })
        })
    // por ultimo o Visual: o aplicador compoe o estilo com a Tela ja devolvida. Sempre que algo de tela voltou, para o estilo acompanhar
    if (voltam.some(doVisual) || deSaida.length)
        tentar(() => {
            const sp: any = get(special)
            const v = visuaisDeVolta(foto.special.aliancaVisuais, sp?.aliancaVisuais, foto.special.aliancaVisualAtivo, sp?.aliancaVisualAtivo)
            visual(v.lista, v.ativo)
        })
    const doSom = !vaziaADiferenca(som)
    if (doSom)
        tentar(() => {
            const s = get(audioRouting)
            if (s) audioRouting.set(desfazerDiferenca(s, som, (id) => !idsDaAbertura.has(id)))
        })

    // efeitos que os controles disparam ao mudar (a loja sozinha nao os refaz)
    if (mexeu("autosave")) tentar(relogioDeSalvar)
    if (mexeu("special", "rtmpEncoder"))
        tentar(() =>
            sendMain(Main.SET_RTMP_ENCODER, {
                encoder: get(special).rtmpEncoder || "auto"
            })
        )
    if (mexeu("special", "remoteController")) tentar(() => clicker(!!get(special).remoteController))
    if (mexeu("disabledServers") || mexeu("ports") || mexeu("maxConnections") || mexeu("serverData"))
        tentar(() =>
            sendMain(Main.START, {
                ports: get(ports),
                max: get(maxConnections),
                disabled: get(disabledServers),
                data: get(serverData)
            })
        )
    if (mexeu("companion") || (mexeu("ports", "companion") && get(companion)?.enabled)) tentar(() => (get(companion)?.enabled ? sendMain(Main.WEBSOCKET_START, get(ports).companion) : sendMain(Main.WEBSOCKET_STOP)))

    // o que foi escrito agora nao e mudanca nova
    notificadas.clear()
    if (agenda) clearTimeout(agenda)
    agenda = null
    som = semDiferenca()
    ultimoSom = copiar(get(audioRouting))
    ultimaLeitura = lerAgora()
    ultimaVistaDeSaidas = JSON.stringify(ultimaLeitura.outputs)
    ultimoGesto = -Infinity
    tocados = aindaDiferentes(foto, ultimaLeitura, tocados)
    publicar(ultimaLeitura)
    for (const e of erros) falhaAlta("config-voltar", e)
    return {
        voltaram: voltam.length + (doSom ? 1 : 0) - erros.length,
        presos: presos.length
    }
}
