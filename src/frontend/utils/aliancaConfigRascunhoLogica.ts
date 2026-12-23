// Configuracoes (leva 44): a parte pura do "Voltar como estava". Nada espera Salvar: cada ajuste vale na hora e vai ao disco sozinho. O botao
// so aparece quando a PAGINA mudou alguma coisa desde que abriu, e devolve exatamente os caminhos da lista abaixo, um a um.
// A lista e FECHADA de proposito: `variables`, `timers` e as chaves de `special` que o Sirvo escreve nunca entram, nem a ligacao viva das telas.

export type Foto = { [loja: string]: any }
/** ["language"], ["special", "hideCursor"], ["outputs", id, "name"] */
export type Caminho = string[]

/**
 * chaves de uma saida que voltam. Fora, de proposito: criar/apagar, ligar/desligar (janela, NDI, RTMP, WebRTC, Blackmagic), monitor, posicao e
 * recorte (o mapa tem o seu Desfazer), `transparent` (recria a janela) e `style` (resultado da Tela + Visual: quem escreve e o aplicador).
 */
export const CHAVES_DE_SAIDA = ["name", "color", "aliancaTelaFisica", "stageOutput", "alwaysOnTop", "ndiData", "rtmpData", "webrtcData"] as const
/** as do bloco Saida: com a tela no ar e travada nao se mexe nelas, nem para voltar */
export const CHAVES_DA_TRAVA: readonly string[] = ["ndiData", "rtmpData", "webrtcData"]

/** o que a pagina escreve e volta: loja inteira (true) ou so estas chaves */
export const LISTA: { [loja: string]: true | readonly string[] } = {
    language: true,
    timeFormat: true,
    labelsDisabled: true,
    fullColors: true,
    transitionData: ["media"],
    autosave: true,
    autoOutput: true,
    ports: true,
    maxConnections: true,
    disabledServers: true,
    remotePassword: true,
    serverData: true,
    companion: ["enabled"],
    obsData: ["enabled", "ip", "port"],
    audioChannelsData: true,
    profiles: true,
    special: ["nextItemOnLastSlide", "hideCursor", "rtmpEncoder", "autoBackup", "showClosePopup", "icecast", "remoteController", "aliancaSaidaPrincipal", "aliancaVisuais", "aliancaVisualAtivo"],
    outputs: true
}
/** em objetos de coisas (telas, perfis) so conta o que existe nos dois lados: criar e apagar valem na hora */
const SO_EM_COMUM = ["outputs", "profiles"]

/** dentro de rtmpData/webrtcData, `streaming` e estado vivo da transmissao (nao e configuracao) */
const SEM_VIVO = ["rtmpData", "webrtcData"]

const ehObjeto = (v: unknown): v is { [k: string]: any } => !!v && typeof v === "object" && !Array.isArray(v)
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
export const copiar = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))

/** a vista das saidas que conta: copia so as chaves da lista, sem o estado vivo (a pagina muda `ndiData` no lugar: sem copia a foto mudaria junto) */
export function vistaDasSaidas(outs: { [id: string]: any } | null | undefined): { [id: string]: any } {
    const r: { [id: string]: any } = {}
    for (const [id, o] of Object.entries(outs || {})) {
        const v: { [k: string]: any } = {}
        for (const k of CHAVES_DE_SAIDA) {
            if (!o || o[k] === undefined) continue
            const valor = copiar(o[k])
            if (SEM_VIVO.includes(k) && ehObjeto(valor)) delete valor.streaming
            v[k] = valor
        }
        r[id] = v
    }
    return r
}

/** o caminho esta na lista? */
export function naLista(c: Caminho): boolean {
    const l = LISTA[c[0]]
    if (!l) return false
    if (c[0] === "outputs") return c.length === 3 && (CHAVES_DE_SAIDA as readonly string[]).includes(c[2])
    return l === true || (c.length > 1 && l.includes(c[1]))
}

/** virar Retorno (ou deixar de ser) vale na hora, como criar tela: so a TROCA do modelo do palco volta */
export function trocaDePapel(c: Caminho, antes: Foto, depois: Foto): boolean {
    return c[0] === "outputs" && c[2] === "stageOutput" && !!valorNoCaminho(antes, c) !== !!valorNoCaminho(depois, c)
}

function chavesDiferentes(a: any, b: any): string[] {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !igual(a[k], b[k]))
}

/** os caminhos da lista que diferem entre duas fotos */
export function caminhosMudados(antes: Foto, depois: Foto): Caminho[] {
    const r: Caminho[] = []
    for (const loja of Object.keys(LISTA)) {
        const a = antes[loja]
        const d = depois[loja]
        if (igual(a, d)) continue
        if (!ehObjeto(a) || !ehObjeto(d)) {
            if (LISTA[loja] === true) r.push([loja])
            continue
        }
        for (const k of chavesDiferentes(a, d)) {
            // Visual criado ou apagado na pagina nao conta: so o conteudo dos que ja existiam
            if (k === "aliancaVisuais" && igual(visuaisDeVolta(a[k], d[k]).lista, d[k])) continue
            if (SO_EM_COMUM.includes(loja) && !(k in a && k in d)) continue
            if (loja === "outputs") for (const campo of chavesDiferentes(a[k], d[k])) r.push([loja, k, campo])
            else r.push([loja, k])
        }
    }
    return r.filter(naLista)
}

export function valorNoCaminho(f: Foto, c: Caminho): unknown {
    let v: any = f
    for (const k of c) {
        if (!ehObjeto(v)) return undefined
        v = v[k]
    }
    return v
}

/** escreve um valor (copiado) num caminho; undefined apaga a chave. Nao cria saida que nao existe */
export function porNoCaminho(f: Foto, c: Caminho, valor: unknown): void {
    if (c.length === 1) {
        f[c[0]] = copiar(valor)
        return
    }
    let onde: any = f
    for (const k of c.slice(0, -1)) {
        if (!ehObjeto(onde[k])) {
            if (c[0] === "outputs") return
            onde[k] = {}
        }
        onde = onde[k]
    }
    const ult = c[c.length - 1]
    if (valor === undefined) delete onde[ult]
    else onde[ult] = copiar(valor)
}
/**
 * a lista de Visuais que volta: so o CONTEUDO dos que existiam ao abrir. Criar e apagar valem na hora, como nas telas: o criado aqui fica, o
 * apagado nao ressuscita. O ativo de antes, se foi apagado, da lugar ao de agora.
 */
export function visuaisDeVolta<V extends { id: string }>(antes: V[] | undefined, agora: V[] | undefined, ativoAntes?: string, ativoAgora?: string): { lista: V[]; ativo: string | undefined } {
    const velhos = new Map((antes || []).map((v) => [v.id, v]))
    const lista = (agora || []).map((v) => copiar(velhos.get(v.id) || v))
    return { lista, ativo: lista.some((v) => v.id === ativoAntes) ? ativoAntes : ativoAgora }
}

/** o valor de agora entra na foto (nao foi a pagina que mudou, ou vale na hora) */
export const aceitarCaminho = (foto: Foto, agora: Foto, c: Caminho) => porNoCaminho(foto, c, valorNoCaminho(agora, c))

export const mesmoCaminho = (a: Caminho, b: Caminho) => a.length === b.length && a.every((k, i) => k === b[i])
/** junta sem repetir */
export function juntarCaminhos(a: Caminho[], b: Caminho[]): Caminho[] {
    const r = [...a]
    for (const c of b) if (!r.some((x) => mesmoCaminho(x, c))) r.push(c)
    return r
}
/** dos caminhos mexidos pela pagina, os que ainda diferem da foto (mexer e voltar a mao nao conta) */
export function aindaDiferentes(foto: Foto, agora: Foto, tocados: Caminho[]): Caminho[] {
    const mudados = caminhosMudados(foto, agora)
    return tocados.filter((t) => mudados.some((c) => mesmoCaminho(c, t)))
}

/** devolve DENTRO de `atual` (as saidas vivas) as chaves pedidas; preserva o `streaming` vivo. Diz de quais o Electron precisa saber */
export function restaurarSaidas(atual: { [id: string]: any }, foto: { [id: string]: any }, caminhos: Caminho[]): { porCima: { id: string; valor: boolean }[]; ndi: string[] } {
    const efeitos: { porCima: { id: string; valor: boolean }[]; ndi: string[] } = { porCima: [], ndi: [] }
    for (const [loja, id, k] of caminhos) {
        const o = atual[id]
        if (loja !== "outputs" || !o || !foto[id]) continue
        const guardado = copiar(foto[id][k])
        const vivo = SEM_VIVO.includes(k) && ehObjeto(o[k]) ? o[k].streaming : undefined
        if (guardado === undefined && vivo === undefined) delete o[k]
        else o[k] = vivo === undefined ? guardado : { ...(guardado || {}), streaming: vivo }
        if (k === "alwaysOnTop") efeitos.porCima.push({ id, valor: guardado !== false })
        if (k === "ndiData") efeitos.ndi.push(id)
    }
    return efeitos
}

/** a mudanca e da pagina? a loja notificou ate JANELA_DA_PAGINA_MS depois do ultimo gesto na pagina (ou nas janelinhas que ela abriu) */
export const JANELA_DA_PAGINA_MS = 400
export function eDaPagina(notificouEm: number | undefined, ultimoGesto: number): boolean {
    if (notificouEm === undefined) return false
    const d = notificouEm - ultimoGesto
    return d >= 0 && d <= JANELA_DA_PAGINA_MS
}
