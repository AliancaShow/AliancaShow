// Configuracoes (C4, cabine 18/nov): a parte pura do "N alteracoes nao salvas" e do "Descartar".
// As configuracoes valem na hora (o app e ao vivo); "rascunho" aqui e a diferenca entre o estado de agora e a FOTO tirada quando a pagina abriu
// (ou quando o ultimo "Salvar" confirmou). Contar = quantas coisas diferem; Descartar = devolver cada uma ao que a foto guardou.

export type Foto = { [loja: string]: any }

/**
 * chaves de uma saida que entram no rascunho: so configuracao de papel (nome, cor, estilo, layout de palco, sempre-no-topo e os dados de NDI/RTMP/WebRTC).
 * Fora, de proposito: criar/apagar saida, ligar/desligar saida/janela/NDI/RTMP/WebRTC/Blackmagic, `transparent`/`invisible` (recriam a janela), tela e limites
 * (o mapa tem o seu Desfazer), Blackmagic e `forcedResolution` (amarrados a placa) e `cropping`. Tudo isso vale NA HORA, nao conta e o Descartar nao toca.
 */
export const CHAVES_DE_SAIDA = ["name", "color", "style", "aliancaTelaFisica", "stageOutput", "alwaysOnTop", "ndiData", "rtmpData", "webrtcData"] as const

/** dentro de rtmpData/webrtcData, `streaming` e estado vivo da transmissao (nao e configuracao) */
const SEM_VIVO = ["rtmpData", "webrtcData"]

const ehObjeto = (v: unknown): v is { [k: string]: any } => !!v && typeof v === "object" && !Array.isArray(v)
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** a vista das saidas que conta: so as chaves de papel de cada saida, sem o estado vivo da transmissao */
export function vistaDasSaidas(outs: { [id: string]: any } | null | undefined): { [id: string]: any } {
    const r: { [id: string]: any } = {}
    for (const [id, o] of Object.entries(outs || {})) {
        const v: { [k: string]: any } = {}
        for (const k of CHAVES_DE_SAIDA) {
            if (!o || o[k] === undefined) continue
            if (SEM_VIVO.includes(k) && ehObjeto(o[k])) {
                const { streaming: _vivo, ...resto } = o[k]
                v[k] = resto
            } else v[k] = o[k]
        }
        r[id] = v
    }
    return r
}

/** saida criada ou apagada depois da foto vale na hora: so as saidas que existem nos dois lados entram na conta */
function saidasEmComum(antes: unknown, depois: unknown): [unknown, unknown] {
    if (!ehObjeto(antes) || !ehObjeto(depois)) return [antes, depois]
    const ids = Object.keys(antes).filter((id) => id in depois)
    return [Object.fromEntries(ids.map((id) => [id, antes[id]])), Object.fromEntries(ids.map((id) => [id, depois[id]]))]
}
const parDaLoja = (loja: string, foto: Foto, agora: Foto): [unknown, unknown] => (loja === "outputs" ? saidasEmComum(foto[loja], agora[loja]) : [foto[loja], agora[loja]])

/** o que mudou numa loja: objeto simples conta chave por chave (inclusive entrada nova e apagada); o resto conta 1 se for diferente */
export function mudancasDaLoja(antes: unknown, depois: unknown): string[] {
    if (igual(antes, depois)) return []
    if (ehObjeto(antes) && ehObjeto(depois)) {
        const chaves = new Set([...Object.keys(antes), ...Object.keys(depois)])
        return [...chaves].filter((k) => !igual(antes[k], depois[k]))
    }
    return [""]
}

/** quantas alteracoes ha entre a foto e o estado atual (cada loja soma as suas) */
export function contarMudancas(foto: Foto, agora: Foto): number {
    let n = 0
    for (const loja of Object.keys(foto)) n += mudancasDaLoja(...parDaLoja(loja, foto, agora)).length
    return n
}

/**
 * "2 alterações nesta página" / "1 alteração nesta página" / "" (nada). Leva B: com o salvar logo a configuracao ja vai ao disco em ~3 s,
 * entao "nao salva" deixou de ser verdade; o numero e o que o Descartar desfaz. Texto provisorio (pergunta ao Andre).
 */
export function textoDeAlteracoes(n: number): string {
    if (!n) return ""
    return n === 1 ? "1 alteração nesta página" : `${n} alterações nesta página`
}

/** lojas que diferem (para o Descartar saber o que devolver) */
export function lojasMudadas(foto: Foto, agora: Foto): string[] {
    return Object.keys(foto).filter((loja) => mudancasDaLoja(...parDaLoja(loja, foto, agora)).length > 0)
}

export type EfeitosDeSaida = {
    estilo: boolean
    sempreNoTopo: { id: string; valor: boolean }[]
}

/**
 * devolve, DENTRO de `atual` (as saidas vivas), cada chave de papel ao que a foto guardou. So mexe em saida que existe nos dois lados
 * (saida criada ou apagada depois da foto vale na hora) e preserva o estado vivo da transmissao. Devolve o que a UI precisa refazer.
 */
export function restaurarSaidas(atual: { [id: string]: any }, fotoSaidas: { [id: string]: any }, filtro?: { [id: string]: string[] | null }): EfeitosDeSaida {
    const efeitos: EfeitosDeSaida = { estilo: false, sempreNoTopo: [] }
    for (const [id, v] of Object.entries(fotoSaidas || {})) {
        const o = atual[id]
        if (!o) continue
        // leva B (I3): com filtro, so as saidas/chaves que a pagina mexeu (null = a saida inteira)
        if (filtro && !(id in filtro)) continue
        const soEstas = filtro?.[id]
        for (const k of CHAVES_DE_SAIDA) {
            if (soEstas && !soEstas.includes(k)) continue
            const guardado = (v as any)[k]
            const viva = vistaDasSaidas({ [id]: o })[id][k]
            if (igual(guardado, viva)) continue
            if (guardado === undefined) delete o[k]
            else if (SEM_VIVO.includes(k) && ehObjeto(guardado))
                o[k] = {
                    ...JSON.parse(JSON.stringify(guardado)),
                    ...(ehObjeto(o[k]) && o[k].streaming !== undefined ? { streaming: o[k].streaming } : {})
                }
            else o[k] = JSON.parse(JSON.stringify(guardado))
            if (k === "style") efeitos.estilo = true
            if (k === "alwaysOnTop") efeitos.sempreNoTopo.push({ id, valor: guardado !== false })
        }
    }
    return efeitos
}

/**
 * cabine 6 (Visual, V1): copia para a FOTO o valor de agora num caminho ([loja, chave, ...]). Serve para o que vale na hora mesmo com
 * Configuracoes aberta (trocar o Visual escreve em `special`, `styles` e `outputs[id].stageOutput/style`): so aquele caminho deixa de contar
 * como "nao salvo" e o Descartar nao o desfaz; o resto da loja (o que o operador mexeu a mao) continua no rascunho.
 * Em `outputs` a foto e a vista reduzida: saida que nao esta na foto (criada depois) fica de fora, como ja e a regra.
 */
export function aceitarCaminho(foto: Foto, agora: Foto, caminho: string[]): void {
    const [loja, ...resto] = caminho
    if (!loja || !(loja in foto)) return
    if (!resto.length) {
        foto[loja] = agora[loja] === undefined ? undefined : JSON.parse(JSON.stringify(agora[loja]))
        return
    }
    let f: any = foto[loja]
    let a: any = agora[loja]
    if (!ehObjeto(f)) return
    for (const k of resto.slice(0, -1)) {
        a = ehObjeto(a) ? a[k] : undefined
        if (!ehObjeto(f[k])) {
            if (loja === "outputs") return
            f[k] = {}
        }
        f = f[k]
    }
    const ult = resto[resto.length - 1]
    const v = ehObjeto(a) ? a[ult] : undefined
    if (v === undefined) delete f[ult]
    else f[ult] = JSON.parse(JSON.stringify(v))
}

// ----- leva B (I3): descartar so o que a PAGINA mexeu -----
// Antes, tudo que mudava com Configuracoes aberta contava e o Descartar desfazia, inclusive o que o app escreve sozinho (migracoes, Sirvo,
// biblioteca de midia, backup automatico). Agora so conta como "tocado" o caminho cuja loja mudou ate JANELA_DA_PAGINA_MS depois de um
// gesto no painel de Configuracoes; o resto entra na foto. Se errar, erra para o lado seguro: algo da pagina que demora mais que a janela
// nao pode ser descartado, mas ja esta gravado (salvar logo). Nunca o contrario.

/** ["language"], ["special", "aliancaX"], ["styles", id], ["outputs", id, "style"] */
export type Caminho = string[]

/** caminhos que mudaram: loja simples -> [loja]; objeto -> [loja, chave]; outputs (vista) -> [outputs, id, chave], so ids nos dois lados */
export function caminhosMudados(antes: Foto, depois: Foto, lojas?: string[]): Caminho[] {
    const r: Caminho[] = []
    for (const loja of lojas || Object.keys(antes)) {
        if (loja === "outputs") {
            const [a, d] = saidasEmComum(antes[loja], depois[loja])
            if (!ehObjeto(a) || !ehObjeto(d)) {
                if (!igual(a, d)) r.push([loja])
                continue
            }
            for (const id of Object.keys(a)) for (const k of mudancasDaLoja(a[id], d[id])) r.push(k ? [loja, id, k] : [loja, id])
            continue
        }
        for (const k of mudancasDaLoja(antes[loja], depois[loja])) r.push(k ? [loja, k] : [loja])
    }
    return r
}

export function valorNoCaminho(f: Foto, c: Caminho): unknown {
    let v: any = f
    for (const k of c) {
        if (!ehObjeto(v)) return undefined
        v = v[k]
    }
    return v
}

const mesmoCaminho = (a: Caminho, b: Caminho) => a.length === b.length && a.every((k, i) => k === b[i])
const prefixo = (curto: Caminho, longo: Caminho) => curto.length <= longo.length && curto.every((k, i) => k === longo[i])
/** o caminho esta coberto por algum tocado (um e prefixo do outro) */
export function coberto(c: Caminho, tocados: Caminho[]): boolean {
    return tocados.some((t) => prefixo(t, c) || prefixo(c, t))
}

/** junta sem repetir */
export function juntarCaminhos(a: Caminho[], b: Caminho[]): Caminho[] {
    const r = [...a]
    for (const c of b) if (!r.some((x) => mesmoCaminho(x, c))) r.push(c)
    return r
}

/** ao reabrir a pagina: o que mudou fora dela (nao tocado) entra na foto */
export function renovarForaDosTocados(foto: Foto, agora: Foto, tocados: Caminho[]): void {
    for (const c of caminhosMudados(foto, agora)) if (!coberto(c, tocados)) aceitarCaminho(foto, agora, c)
}

/** quantas alteracoes da pagina ha: so caminho tocado e diferente da foto */
export function contarTocados(foto: Foto, agora: Foto, tocados: Caminho[]): number {
    return caminhosMudados(foto, agora).filter((c) => coberto(c, tocados)).length
}

/** tocados que ainda diferem da foto (o resto pode sair da lista) */
export function tocadosDiferentes(foto: Foto, agora: Foto, tocados: Caminho[]): Caminho[] {
    return tocados.filter((t) => caminhosMudados(foto, agora, [t[0]]).some((c) => prefixo(t, c) || prefixo(c, t)))
}

/** valor da loja com os tocados devolvidos ao que a foto guardou (apaga a chave se a foto nao a tinha) */
export function lojaDescartada(foto: Foto, agora: Foto, loja: string, tocados: Caminho[]): unknown {
    const alvo: Foto = { [loja]: agora[loja] === undefined ? undefined : JSON.parse(JSON.stringify(agora[loja])) }
    for (const c of tocados) if (c[0] === loja) aceitarCaminho(alvo, foto, c)
    return alvo[loja]
}

/** filtro do restaurarSaidas a partir dos tocados de `outputs` (null = a saida inteira) */
export function filtroDeSaidas(tocados: Caminho[]): { [id: string]: string[] | null } | undefined {
    const doOut = tocados.filter((c) => c[0] === "outputs")
    if (doOut.some((c) => c.length === 1)) return undefined
    const f: { [id: string]: string[] | null } = {}
    for (const [, id, k] of doOut) {
        if (!k) f[id] = null
        else if (f[id] !== null) f[id] = [...(f[id] || []), k]
    }
    return f
}

/** a mudanca e da pagina? a loja notificou ate JANELA_DA_PAGINA_MS depois do ultimo gesto no painel */
export const JANELA_DA_PAGINA_MS = 400
export function eDaPagina(notificouEm: number | undefined, ultimoGesto: number): boolean {
    if (notificouEm === undefined) return false
    const d = notificouEm - ultimoGesto
    return d >= 0 && d <= JANELA_DA_PAGINA_MS
}
