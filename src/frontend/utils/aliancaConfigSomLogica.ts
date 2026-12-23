// Configuracoes > Audio (leva 44): "O que se ouve em cada lugar". A matriz e uma VISTA do mapa de som do FreeShow (entrada -> canal -> saida):
// uma casa ligada = existe canal com origem->canal e canal->destino. O que a matriz nao sabe dizer (canal para dois destinos, uma playlist so,
// caixa de som separada, Icecast...) e "personalizado": a casa mostra o que vale, mas so o mapa mexe. Parte pura: nada aqui importa loja.
import type { AudioRoutingConfig, AudioRoutingConnection } from "../../types/AudioRouting"

type SaidaDeSom = {
    id: string
    name?: string
    enabled?: boolean
    stageOutput?: string
    ndi?: boolean
    webrtc?: boolean
    rtmp?: boolean
    invisible?: boolean
    color?: string
}
export type Origem = "telao" | "drawer_audio" | "playlists_default" | "mic_default" | "metronome" | "desktop_default"
export type Destino = {
    id: string
    nome: string
    /** "" = as caixas de som; senao a saida de rede */ saida: string
    ligada: boolean
}
export type Casa = { ligada: boolean; personalizada: boolean }

export const ORIGENS: { id: Origem; nome: string; dica?: string }[] = [
    { id: "telao", nome: "Vídeos do telão" },
    { id: "drawer_audio", nome: "Músicas e áudios" },
    { id: "playlists_default", nome: "Playlists" },
    {
        id: "mic_default",
        nome: "Microfones",
        dica: "O microfone se liga na aba Áudio da biblioteca"
    },
    { id: "metronome", nome: "Metrônomo" },
    {
        id: "desktop_default",
        nome: "Som deste computador",
        dica: "Tudo que os outros programas tocam"
    }
]
const CAIXAS = "speaker_default"
const PREFIXOS_FILHOS: { [pai: string]: string } = {
    playlists_default: "playlist_sub_",
    mic_default: "mic_sub_",
    drawer_audio: "drawer_sub_"
}

const deRede = (o: SaidaDeSom) => !!(o.ndi || o.webrtc || o.rtmp)
const lista = (saidas: { [id: string]: any }): SaidaDeSom[] => Object.entries(saidas || {}).map(([id, o]) => ({ ...o, id }))

export function destinosDoSom(saidas: { [id: string]: any }): Destino[] {
    const redes = lista(saidas)
        .filter(deRede)
        .sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"))
    return [
        { id: CAIXAS, nome: "Caixas de som", saida: "", ligada: true },
        ...redes.map((o) => ({
            id: `network_sub_${o.id}`,
            nome: o.name || "Sem nome",
            saida: o.id,
            ligada: o.enabled !== false
        }))
    ]
}

/**
 * a tela cujo som de video vai para as caixas: a que ja esta ligada ao canal delas; senao a primeira de slides com janela, ligada (de
 * preferencia a que nao e tambem de rede: a de rede tem canal proprio)
 */
export function telaDasCaixas(cfg: AudioRoutingConfig, saidas: { [id: string]: any }): string {
    const deSlides = lista(saidas).filter((o) => !o.stageOutput)
    const canais = canaisPara(cfg, CAIXAS)
    const ja = deSlides.filter((o) => cfg.connections.some((c) => c.from === `output_win_sub_${o.id}` && canais.includes(c.to)))
    const comJanela = deSlides.filter((o) => !o.invisible)
    return (ja.find((o) => !deRede(o)) || ja[0] || comJanela.find((o) => o.enabled !== false && !deRede(o)) || comJanela.find((o) => o.enabled !== false) || comJanela[0] || deSlides[0])?.id || ""
}

function canaisPara(cfg: AudioRoutingConfig, destino: string): string[] {
    return [...new Set(cfg.connections.filter((c) => c.to === destino).map((c) => c.from))]
}
const saidasDoCanal = (cfg: AudioRoutingConfig, canal: string) => [...new Set(cfg.connections.filter((c) => c.from === canal).map((c) => c.to))]

/** o id de entrada que a casa usa: video do telao depende da coluna (cada rede leva o video dela mesma) */
export function entradaDaCasa(origem: Origem, destino: Destino, cfg: AudioRoutingConfig, saidas: { [id: string]: any }): string {
    if (origem !== "telao") return origem
    const id = destino.saida || telaDasCaixas(cfg, saidas)
    return id ? `output_win_sub_${id}` : ""
}

export function lerCasa(origem: Origem, destino: Destino, cfg: AudioRoutingConfig, saidas: { [id: string]: any }): Casa {
    const entrada = entradaDaCasa(origem, destino, cfg, saidas)
    const canais = canaisPara(cfg, destino.id)
    const ligadas = cfg.connections.filter((c) => canais.includes(c.to))
    const por = [...new Set(ligadas.filter((c) => c.from === entrada).map((c) => c.to))]
    const filhos = PREFIXOS_FILHOS[origem]
    const porFilho = !!filhos && ligadas.some((c) => c.from.startsWith(filhos))
    // video de OUTRA tela chegando neste destino (ligacao de tela que ja foi apagada nao conta)
    const outroVideo = origem === "telao" && ligadas.some((c) => c.from.startsWith("output_win_sub_") && c.from !== entrada && !!saidas?.[c.from.slice("output_win_sub_".length)])
    // caixa de som separada (speaker_sub_) recebendo esta origem: e som nas caixas que a coluna nao sabe dizer
    const avulsa = destino.id === CAIXAS && cfg.connections.some((c) => c.to.startsWith("speaker_sub_") && cfg.connections.some((x) => x.to === c.from && x.from === entrada))
    const naChave = origem !== "desktop_default" || !!cfg.desktopAudioEnabled
    const canalDividido = por.some((c) => saidasDoCanal(cfg, c).length > 1)
    return {
        ligada: (por.length > 0 || porFilho || avulsa) && naChave,
        personalizada: porFilho || outroVideo || avulsa || por.length > 1 || canalDividido
    }
}

/** ha som passando por algo que a matriz nao mostra? (Icecast, caixa separada, canal extra) */
export function temPersonalizado(cfg: AudioRoutingConfig, saidas: { [id: string]: any }): boolean {
    const destinos = destinosDoSom(saidas)
    if (cfg.connections.some((c) => c.to === "icecast" || c.to.startsWith("speaker_sub_"))) return true
    return ORIGENS.some((o) => destinos.some((d) => lerCasa(o.id, d, cfg, saidas).personalizada))
}

/** o canal que leva ao destino e so a ele; "" = nao ha (quem chama cria o da saida de rede) */
function canalDoDestino(cfg: AudioRoutingConfig, origem: Origem, destino: Destino): string {
    const proprio = destino.saida ? `channel_${destino.saida}` : origem === "metronome" ? "channel_metronome" : "main"
    if (cfg.channels.some((c) => c.id === proprio)) return proprio
    if (!destino.saida) return "main"
    return ""
}

const copia = (cfg: AudioRoutingConfig): AudioRoutingConfig => JSON.parse(JSON.stringify(cfg))

/**
 * liga/desliga uma casa. Devolve a configuracao nova (a de entrada nao muda) ou null quando a casa e do mapa (personalizada) ou nao ha entrada.
 * Desligar tira so a ligacao origem->canal: volumes, canais e as outras casas ficam como estavam.
 */
export function mudarCasa(origem: Origem, destino: Destino, ligar: boolean, atual: AudioRoutingConfig, saidas: { [id: string]: any }): AudioRoutingConfig | null {
    const entrada = entradaDaCasa(origem, destino, atual, saidas)
    const casa = lerCasa(origem, destino, atual, saidas)
    if (!entrada || casa.personalizada) return null
    const cfg = copia(atual)
    if (ligar) {
        let canal = canalDoDestino(cfg, origem, destino)
        if (!canal) {
            const o = saidas[destino.saida]
            canal = `channel_${destino.saida}`
            cfg.channels.push({
                id: canal,
                name: o?.name || destino.nome,
                color: o?.color,
                outputLink: destino.saida
            })
        }
        // o canal proprio ja leva a outro lugar: ligar por ele mandaria o som para os dois
        if (saidasDoCanal(cfg, canal).some((d) => d !== destino.id)) return null
        juntar(cfg, { from: canal, to: destino.id })
        juntar(cfg, { from: entrada, to: canal })
        if (origem === "desktop_default") cfg.desktopAudioEnabled = true
        return cfg
    }
    const canais = canaisPara(cfg, destino.id)
    cfg.connections = cfg.connections.filter((c) => !(c.from === entrada && canais.includes(c.to)))
    if (origem === "desktop_default" && !cfg.connections.some((c) => c.from === entrada)) cfg.desktopAudioEnabled = false
    return cfg
}
function juntar(cfg: AudioRoutingConfig, n: AudioRoutingConnection) {
    if (!cfg.connections.some((c) => c.from === n.from && c.to === n.to)) cfg.connections.push(n)
}

// ---------------------------------------------------------------- "Voltar como estava": so o que a PAGINA ligou/desligou volta
export type DiferencaDoSom = {
    mais: AudioRoutingConnection[]
    menos: AudioRoutingConnection[]
    canaisMais: any[]
    canaisMenos: any[]
    computador: boolean | null
}
export const semDiferenca = (): DiferencaDoSom => ({
    mais: [],
    menos: [],
    canaisMais: [],
    canaisMenos: [],
    computador: null
})

const chave = (c: AudioRoutingConnection) => `${c.from}>${c.to}:${c.channelIndex ?? 0}`
function faltam<T>(a: T[], b: T[], k: (x: T) => string): T[] {
    const tem = new Set(b.map(k))
    return a.filter((x) => !tem.has(k(x)))
}

/** soma ao acumulado o que mudou de `antes` para `depois` (ligar e desligar a mesma casa se anulam) */
export function somarDiferenca(acc: DiferencaDoSom, antes: AudioRoutingConfig | null, depois: AudioRoutingConfig | null): DiferencaDoSom {
    if (!antes || !depois) return acc
    const idc = (c: any) => c.id
    const mais = faltam(depois.connections, antes.connections, chave)
    const menos = faltam(antes.connections, depois.connections, chave)
    const cMais = faltam(depois.channels, antes.channels, idc)
    const cMenos = faltam(antes.channels, depois.channels, idc)
    const mudouPc = !!antes.desktopAudioEnabled !== !!depois.desktopAudioEnabled
    return {
        mais: [...faltam(acc.mais, menos, chave), ...faltam(mais, acc.menos, chave)],
        menos: [...faltam(acc.menos, mais, chave), ...faltam(menos, acc.mais, chave)],
        canaisMais: [...faltam(acc.canaisMais, cMenos, idc), ...faltam(cMais, acc.canaisMenos, idc)],
        canaisMenos: [...faltam(acc.canaisMenos, cMais, idc), ...faltam(cMenos, acc.canaisMais, idc)],
        computador: !mudouPc ? acc.computador : acc.computador === null ? !!antes.desktopAudioEnabled : null
    }
}
export const vaziaADiferenca = (d: DiferencaDoSom) => !d.mais.length && !d.menos.length && !d.canaisMais.length && !d.canaisMenos.length && d.computador === null

/** desfaz a diferenca sobre a configuracao de AGORA; o que e de uma tela criada nesta visita (`nova`) fica */
export function desfazerDiferenca(atual: AudioRoutingConfig, d: DiferencaDoSom, nova: (saida: string) => boolean = () => false): AudioRoutingConfig {
    const cfg = copia(atual)
    const deNova = (id: string) => ["channel_", "network_sub_", "output_win_sub_"].some((p) => id.startsWith(p) && nova(id.slice(p.length)))
    const tirarCanais = new Set(d.canaisMais.map((c) => c.id).filter((id) => !deNova(id)))
    const tirar = new Set(d.mais.filter((c) => !deNova(c.from) && !deNova(c.to)).map(chave))
    for (const c of d.canaisMenos) if (!cfg.channels.some((x) => x.id === c.id)) cfg.channels.push(JSON.parse(JSON.stringify(c)))
    cfg.channels = cfg.channels.filter((c) => !tirarCanais.has(c.id))
    cfg.connections = cfg.connections.filter((c) => !tirar.has(chave(c)) && !tirarCanais.has(c.from) && !tirarCanais.has(c.to))
    for (const c of d.menos) if (!cfg.connections.some((x) => chave(x) === chave(c))) cfg.connections.push({ ...c })
    if (d.computador !== null) cfg.desktopAudioEnabled = d.computador
    return cfg
}
