// Configuracoes (C4, cabine 18/nov): foto das lojas de configuracao, contagem de alteracoes nao salvas e Descartar.
// A logica pura mora em aliancaConfigRascunhoLogica.ts; aqui so ha o que fala com as lojas do app.
//
// O que o rascunho cobre: tudo que as paginas de Configuracoes escrevem em loja de CONFIGURACAO (lista em lojasDeConfiguracao) e, por saida, as chaves de
// papel (CHAVES_DE_SAIDA). Fora, de proposito e dito na propria tela: criar/apagar saida, ligar/desligar saida/janela/NDI/RTMP/WebRTC/Blackmagic, mover de tela
// (valem na hora); `dataPath` (mover a pasta de dados mexe em arquivos no disco: nao ha como "desmover"); login de nuvem/Drive/OBS/provedores (conexao viva).
// A foto nasce UMA vez, ao abrir Configuracoes pela primeira vez, e so e renovada ao Salvar (o botao) ou ao Descartar: reabrir a pagina e o autosave nao a zeram.
// Leva B (I3): so conta (e so o Descartar desfaz) o que a PAGINA mexeu: o caminho cuja loja mudou ate 400 ms depois de um gesto no painel
// (marcarGestoNaPagina, AliancaCorpoPagina). O que muda sozinho, com a pagina aberta ou fechada, entra na foto.
import { get, writable, type Writable } from "svelte/store"
import { OUTPUT } from "../../types/Channels"
import { Main } from "../../types/IPC/Main"
import { clone } from "../components/helpers/array"
import { refreshOut } from "../components/helpers/output"
import { sendMain } from "../IPC/main"
import { alertUpdates, audioChannelsData, audioEffects, autoOutput, autosave, disabledServers, eqPresets, formatNewShow, fullColors, groupNumbers, labelsDisabled, language, maxConnections, outputs, ports, remotePassword, serverData, slidesOptions, special, splitLines, theme, themes, timeFormat, transitionData } from "../stores"
import { falhaAlta } from "./aliancaFalha"
import { aceitarCaminho, caminhosMudados, coberto, contarTocados, eDaPagina, filtroDeSaidas, juntarCaminhos, lojaDescartada, renovarForaDosTocados, restaurarSaidas, tocadosDiferentes, vistaDasSaidas, type Caminho, type Foto } from "./aliancaConfigRascunhoLogica"
import { setLanguage } from "./language"
import { send } from "./request"
import { getSyncedSettings } from "./save"
import { updateThemeValues } from "./updateSettings"

/** quantas alteracoes nao salvas ha (alimenta o cabecalho de Configuracoes) */
export const alteracoesNaoSalvas: Writable<number> = writable(0)

function lojasDeConfiguracao(): { [nome: string]: Writable<any> } {
    return {
        ...getSyncedSettings(),
        language,
        timeFormat,
        labelsDisabled,
        groupNumbers,
        fullColors,
        formatNewShow,
        splitLines,
        autosave,
        autoOutput,
        alertUpdates,
        ports,
        maxConnections,
        disabledServers,
        remotePassword,
        serverData,
        audioChannelsData,
        audioEffects,
        eqPresets,
        transitionData,
        slidesOptions,
        special,
        theme,
        themes
    }
}

function lerAgora(): Foto {
    const f: Foto = {}
    for (const [nome, loja] of Object.entries(lojasDeConfiguracao())) f[nome] = clone(get(loja))
    f.outputs = vistaDasSaidas(get(outputs))
    return f
}

let foto: Foto = {}
let temFoto = false
let paradas: (() => void)[] = []
let agenda: ReturnType<typeof setTimeout> | null = null
let ultimaVistaDeSaidas = ""
// leva B (I3)
let tocados: Caminho[] = []
let ultimaLeitura: Foto = {}
const notificadas = new Map<string, number>()
let ultimoGesto = -Infinity

/** um gesto dentro do painel de Configuracoes (input/change/click/keydown/pointerup): o que mudar ate 400 ms depois e da pagina */
export function marcarGestoNaPagina() {
    ultimoGesto = Date.now()
}

function recontar() {
    if (agenda) clearTimeout(agenda)
    agenda = null
    const agora = lerAgora()
    if (paradas.length) {
        for (const c of caminhosMudados(ultimaLeitura, agora, Object.keys(foto))) {
            if (eDaPagina(notificadas.get(c[0]), ultimoGesto) || coberto(c, tocados)) tocados = juntarCaminhos(tocados, [c])
            else aceitarCaminho(foto, agora, c)
        }
        ultimaLeitura = agora
        notificadas.clear()
    }
    const n = contarTocados(foto, agora, tocados)
    alteracoesNaoSalvas.set(n)
    return n
}
function pedirRecontagem() {
    if (agenda) return
    agenda = setTimeout(recontar, 150)
}

/**
 * cabine-5: uma loja mudada FORA de Configuracoes, por algo que se grava sozinho (a migracao da biblioteca de midia mexe em `mediaTags`),
 * entra na foto: nao e "alteracao nao salva" e o Descartar nao pode desfaze-la. So com Configuracoes fechada (quem chama confere).
 */
export function aceitarNaFoto(nome: string) {
    if (!temFoto) return
    const loja = lojasDeConfiguracao()[nome]
    if (!loja) return falhaAlta("config-rascunho", `aceitarNaFoto: loja desconhecida "${nome}"`)
    foto[nome] = clone(get(loja))
}

/**
 * cabine 6 (Visual, V1): o Visual vale na hora, inclusive com Configuracoes aberta. Cada caminho escrito por ele ([loja, chave, ...], ex.
 * ["styles", id, "template"], ["outputs", id, "stageOutput"], ["special", "aliancaVisuais"]) entra na foto: nao conta como "nao salvo" e o
 * Descartar nao o desfaz. So o caminho: o resto da loja continua no rascunho.
 */
export function aceitarCaminhosNaFoto(caminhos: string[][]) {
    if (!temFoto) return
    const todas = lojasDeConfiguracao()
    const agora: Foto = {}
    for (const c of caminhos) {
        const loja = c[0]
        if (loja in agora) continue
        if (loja === "outputs") agora.outputs = vistaDasSaidas(get(outputs))
        else if (todas[loja]) agora[loja] = get(todas[loja])
        else return falhaAlta("config-rascunho", `aceitarCaminhosNaFoto: loja desconhecida "${loja}"`)
    }
    for (const c of caminhos) aceitarCaminho(foto, agora, c)
    // o Visual vale na hora: o caminho que ele escreveu nao e da pagina, mesmo que tenha vindo logo depois de um clique no painel
    if (paradas.length) {
        recontar()
        tocados = tocadosDiferentes(foto, lerAgora(), tocados)
        alteracoesNaoSalvas.set(contarTocados(foto, lerAgora(), tocados))
    }
}

/** tira a foto do estado de agora (a primeira vez que Configuracoes abre, e depois de cada Salvar confirmado ou Descartar que desfez tudo) */
export function tirarFoto(f: Foto = lerAgora()) {
    foto = f
    temFoto = true
    // o que ficou igual a foto deixa de ser tocado (o Salvar guarda a foto do clique: o que mudou depois segue contando)
    const agora = lerAgora()
    tocados = tocadosDiferentes(foto, agora, tocados)
    alteracoesNaoSalvas.set(contarTocados(foto, agora, tocados))
}

/** o estado de agora, para ser a foto SE o Salvar confirmar (o que estava no disco e o do momento do clique, nao o da confirmacao) */
export function fotoParaSalvar(): Foto {
    return lerAgora()
}

/** comeca a contar (a pagina abriu). Reabrir NAO renova a foto: so a primeira abertura (ou depois de um Salvar/Descartar) a tira. */
export function iniciarRascunho() {
    pararRascunho()
    // leva B (I3): reabrir nao renova a foto inteira, mas o que mudou FORA da pagina (nao tocado) entra nela
    if (!temFoto) tirarFoto()
    else renovarForaDosTocados(foto, lerAgora(), tocados)
    ultimaLeitura = lerAgora()
    notificadas.clear()
    ultimaVistaDeSaidas = JSON.stringify(vistaDasSaidas(get(outputs)))
    paradas = Object.entries(lojasDeConfiguracao()).map(([nome, loja]) => {
        let primeira = true
        return loja.subscribe(() => {
            if (primeira) return (primeira = false)
            notificadas.set(nome, Date.now())
            pedirRecontagem()
        })
    })
    // `outputs` muda a cada slide que vai ao ar: so recontar quando a vista reduzida (as chaves de papel) mudou
    let primeiraSaida = true
    paradas.push(
        outputs.subscribe((o) => {
            if (primeiraSaida) return (primeiraSaida = false)
            const v = JSON.stringify(vistaDasSaidas(o))
            if (v === ultimaVistaDeSaidas) return
            ultimaVistaDeSaidas = v
            notificadas.set("outputs", Date.now())
            pedirRecontagem()
        })
    )
    recontar()
}

export function pararRascunho() {
    // a recontagem pendente roda antes de soltar: o que a pagina mexeu nos ultimos 150 ms nao pode virar "de fora" ao reabrir
    if (paradas.length && agenda) recontar()
    paradas.forEach((p) => p())
    paradas = []
    if (agenda) clearTimeout(agenda)
    agenda = null
    notificadas.clear()
    ultimoGesto = -Infinity
}

const mudou = (nomes: string[], ...lojas: string[]) => lojas.some((l) => nomes.includes(l))

/**
 * devolve cada loja mudada ao que a foto guardou E refaz o efeito que a aba faria (idioma, tema, servidores, Companion, estilo e sempre-no-topo da saida).
 * Devolve quantas lojas voltaram e quantas alteracoes seguem pendentes (se alguma nao pode ser desfeita, a foto fica e o aviso diz isso).
 */
export function descartarAlteracoes(): { desfeitas: number; restantes: number } {
    // o que a pagina mexeu nos ultimos 150 ms entra antes (a recontagem e adiada)
    if (paradas.length) recontar()
    const agora = lerAgora()
    // leva B (I3): so as lojas com caminho TOCADO e diferente; dentro delas, so os caminhos tocados voltam
    const validos = tocadosDiferentes(foto, agora, tocados)
    const mudadas = [...new Set(validos.map((c) => c[0]))]
    const todas = lojasDeConfiguracao()
    let efeitosDeSaida = { estilo: false, sempreNoTopo: [] as { id: string; valor: boolean }[] }
    for (const nome of mudadas) {
        if (nome === "outputs") {
            outputs.update((a: any) => {
                efeitosDeSaida = restaurarSaidas(a, foto.outputs || {}, filtroDeSaidas(validos))
                return a
            })
        } else if (nome === "language") setLanguage(foto.language)
        else if (todas[nome]) todas[nome].set(clone(lojaDescartada(foto, agora, nome, validos)))
    }
    // efeitos que as abas disparam ao mudar (a loja sozinha nao os refaz)
    if (efeitosDeSaida.estilo) setTimeout(refreshOut)
    for (const { id, valor } of efeitosDeSaida.sempreNoTopo) if (get(outputs)[id]?.enabled) send(OUTPUT, ["SET_VALUE"], { id, key: "alwaysOnTop", value: valor })
    if (mudou(mudadas, "theme", "themes")) updateThemeValues((get(themes) as any)[get(theme)] || (get(themes) as any).default)
    if (mudou(mudadas, "disabledServers", "ports", "maxConnections", "serverData")) sendMain(Main.START, { ports: get(ports), max: get(maxConnections), disabled: get(disabledServers), data: get(serverData) })
    if (mudou(mudadas, "companion")) {
        if (get(todas.companion)?.enabled) sendMain(Main.WEBSOCKET_START, get(ports).companion)
        else sendMain(Main.WEBSOCKET_STOP)
    }
    // as escritas do proprio Descartar nao viram tocado novo
    ultimaLeitura = lerAgora()
    notificadas.clear()
    if (agenda) clearTimeout(agenda)
    agenda = null
    const restantes = recontar()
    if (!restantes) {
        tocados = []
        tirarFoto()
    }
    return { desfeitas: mudadas.length, restantes }
}
