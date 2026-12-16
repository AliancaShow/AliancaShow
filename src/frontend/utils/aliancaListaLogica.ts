// ----- AliançaShow · leva K: a Lista do Sirvo vira Apresentação (só a conta, sem store) -----
//
// Desenho: Dev_AliancaShow/LISTA-desenho.md (v2, aprovado pelo André em 15/dez com D1–D4 como recomendado).
// A Lista é QUALQUER lista (formandos, crianças, homenageados…). Cada entrada vira UM slide (id fixo `li_<item.id>`)
// numa Apresentação (show `sl_<lista.id>`, categoria "presentation"). Os campos da entrada são METADADOS do slide
// (`slide.aliancaLista`); o visual vem todo do MODELO (um template do FreeShow com `settings.aliancaLista: true`).
//
// Os códigos `{lista_x}` têm a sintaxe do FreeShow, mas quem resolve é esta composição, ao gerar o slide (como o
// replaceScriptureValues faz com a Bíblia): o slide que sai daqui é um slide comum, sem `{…}` sobrando.
//   - caixa de texto com `{lista_nome}` (ou "Formando: {lista_nome}") recebe o valor no estilo da caixa;
//   - caixa cujo texto é SÓ `{lista_foto}` (qualquer campo de arquivo) vira item de imagem com a mesma geometria;
//   - caixa de campo ausente some; o modelo pode pedir outro "se faltar" (`settings.aliancaListaSeFaltar`).
//
// Regras deste arquivo: puro (sem store, sem Svelte), idempotente, nunca inventa valor (null/vazio = ausente),
// todo texto de fora passa por `textoExternoParaSlide`.

import { textoExternoParaSlide } from "./aliancaTextoExterno"

// ---------------------------------------------------------------- ids e nomes fixos

export const PREFIXO_SHOW = "sl_"
export const PREFIXO_SLIDE = "li_"
export const PREFIXO_LAYOUT = "ll_"
export const CODIGO = "lista_"
/** a marca do item do roteiro que aponta para a Apresentação da Lista */
export const MARCA_ROTEIRO = "sirvoLista"
/** o bloco para onde o Show levou o item ("" = nenhum) */
export const BLOCO_ROTEIRO = "sirvoBloco"
export const CATEGORIA_SHOW = "presentation"
export const CATEGORIA_MODELOS = "alianca_lista"
export const NOME_CATEGORIA_MODELOS = "Modelos da Lista"

export const idDoShow = (listaId: string) => `${PREFIXO_SHOW}${listaId}`
export const idDoSlide = (itemId: string) => `${PREFIXO_SLIDE}${itemId}`
export const idDoLayout = (listaId: string) => `${PREFIXO_LAYOUT}${listaId}`
export const itemDoSlide = (slideId: string) => (slideId.startsWith(PREFIXO_SLIDE) ? slideId.slice(PREFIXO_SLIDE.length) : null)

/** chaves de controle de `itens[]`: não viram campo. `chamado_em` também (RESPOSTA-SHOW-LISTA-2: "chamado fica só no Sirvo") */
export const CHAVES_DE_CONTROLE = new Set(["id", "ordem", "arquivo_id", "chamado_em"])

// ---------------------------------------------------------------- tipos

/** como o Sirvo manda (`blocos[].lista`) */
export type ListaBruta = { id: string; titulo?: string | null; rev?: number; itens?: any[] | null }

export type EstadoArquivo = "ok" | "baixando" | "falhou" | "sem_permissao"
export type ArquivoDaEntrada = { versao_id: string; caminho: string | null; estado: EstadoArquivo; detalhe?: string }

/** os metadados de uma entrada (o que fica em `slide.aliancaLista`, sem os campos de composição) */
export type Metadados = {
    item: string
    ordem: number
    campos: { [campo: string]: string }
    arquivos: { [campo: string]: ArquivoDaEntrada }
}

/** a situação da entrada para os símbolos: ✓ / ⏳ / ⚠ */
export type Situacao = { s: "ok" | "esp" | "fal"; dica: string }

export type MetadadosDoSlide = Metadados & {
    /** o modelo pedido (o da Apresentação ou o desta entrada) */
    modelo: string
    /** o modelo que compôs de fato (o "se faltar" pode trocar) */
    usado: string
    /** hash do que entrou na composição (metadados + modelo): igual = nada a recompor */
    chave: string
    /** hash dos itens que a composição gerou: diferente dos itens de agora = o operador editou à mão (✎) */
    gerado: string
    situacao: Situacao
}

export type AvancoDaLista = { segundos: number; voltar: boolean }

/** a memória da Apresentação (`show.settings.aliancaLista`) */
export type MemoriaDaLista = {
    eventId: string
    listaId: string
    blocoId: string
    titulo: string
    modelo: string
    modeloPorItem: { [itemId: string]: string }
    ordemManual: string[] | null
    /** a ordem das entradas que o Show escreveu por último (para saber se o operador arrastou) */
    ordemGravada: string[]
    avanco: AvancoDaLista
    /** o nome que o Show deu ao show (o operador renomeou = o Show não renomeia mais) */
    nomeGerado: string
    rev: number
    /** revisão M4: entradas cujo slide o operador apagou da Apresentação; não voltam até "Restaurar entradas tiradas" */
    tiradas?: string[]
}

/** o que se sabe do disco: versões baixadas (id → caminho), falhas (id → detalhe) e se a chave baixa material */
export type Disco = { baixados: Map<string, string>; falhas: Map<string, string>; habilitado: boolean | null }

export type ModeloDaLista = { name?: string; items: any[]; settings?: { [k: string]: any } | null; [k: string]: any }
export type Modelos = { [id: string]: ModeloDaLista | undefined }

// ---------------------------------------------------------------- utilidades

const ehTexto = (v: unknown): v is string | number => typeof v === "string" || (typeof v === "number" && Number.isFinite(v))
const ehObjeto = (v: unknown): v is { [k: string]: any } => !!v && typeof v === "object" && !Array.isArray(v)
/** um nome de campo que pode virar `{lista_x}` (o mesmo alfabeto do código) */
const nomeDeCampoValido = (k: string) => /^[a-z0-9_]{1,40}$/i.test(k)

function clonar<T>(x: T): T {
    return x === undefined ? x : JSON.parse(JSON.stringify(x))
}

/** JSON com chaves em ordem (hash estável) */
export function jsonEstavel(x: unknown): string {
    if (Array.isArray(x)) return "[" + x.map(jsonEstavel).join(",") + "]"
    if (ehObjeto(x))
        return (
            "{" +
            Object.keys(x)
                .filter((k) => x[k] !== undefined)
                .sort()
                .map((k) => JSON.stringify(k) + ":" + jsonEstavel(x[k]))
                .join(",") +
            "}"
        )
    return JSON.stringify(x ?? null)
}

export function hashTexto(t: string): string {
    let h1 = 0xdeadbeef
    let h2 = 0x41c6ce57
    for (let i = 0; i < t.length; i++) {
        const c = t.charCodeAt(i)
        h1 = Math.imul(h1 ^ c, 2654435761)
        h2 = Math.imul(h2 ^ c, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")
}

// O Textbox grava o tamanho calculado (`autoFontSize`) no próprio item ao desenhar: não é edição do operador
const CHAVES_VOLATEIS = new Set(["autoFontSize", "previewAutoFontSize"])
function semVolateis(items: any[]): any[] {
    return (items || []).map((i) => {
        if (!ehObjeto(i)) return i
        const c: any = {}
        for (const k of Object.keys(i)) if (!CHAVES_VOLATEIS.has(k)) c[k] = i[k]
        return c
    })
}
/** hash dos itens do slide sem o que o FreeShow escreve sozinho */
export const hashDosItens = (items: any[]) => hashTexto(jsonEstavel(semVolateis(items)))

/** o texto visível de uma caixa (sem tags, entidades de espaço viram espaço) */
export function textoDaCaixa(item: any): string {
    const partes: string[] = []
    for (const l of Array.isArray(item?.lines) ? item.lines : []) for (const r of Array.isArray(l?.text) ? l.text : []) partes.push(String(r?.value ?? ""))
    return partes
        .join("")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<[^>]*>/g, "")
        .replace(/&nbsp;|&#160;/g, " ")
}

const RE_CODIGO = /\{lista_([a-z0-9_]{1,40})\}/gi
/** os campos citados numa caixa (`{lista_x}` → "x") */
export function codigosDaCaixa(item: any): string[] {
    const t = textoDaCaixa(item)
    const achados: string[] = []
    for (const m of t.matchAll(RE_CODIGO)) {
        const c = m[1].toLowerCase()
        if (!achados.includes(c)) achados.push(c)
    }
    return achados
}
/** os campos que um modelo usa (todas as caixas) */
export function codigosDoModelo(m: ModeloDaLista | undefined | null): string[] {
    const todos: string[] = []
    for (const i of m?.items || []) for (const c of codigosDaCaixa(i)) if (!todos.includes(c)) todos.push(c)
    return todos
}
/** a caixa é SÓ um código (é assim que a caixa vira foto): devolve o campo, senão null */
export function campoUnicoDaCaixa(item: any): string | null {
    const t = textoDaCaixa(item).trim()
    const m = /^\{lista_([a-z0-9_]{1,40})\}$/i.exec(t)
    return m ? m[1].toLowerCase() : null
}

// ---------------------------------------------------------------- metadados

/**
 * Os metadados de uma linha do Sirvo. Genérico: o que não é de controle vira campo (texto/número → `campos`,
 * objeto com `versao_id` → `arquivos`). null/vazio/só espaço = AUSENTE (a chave nem aparece).
 * `anterior`: os metadados que o slide já tinha. Foto trocada que ainda não baixou fica com o caminho ANTERIOR (⏳).
 */
export function metadadosDaLinha(bruto: any, disco: Disco, anterior?: Metadados | null): Metadados | null {
    if (!ehObjeto(bruto) || typeof bruto.id !== "string" || !bruto.id.trim()) return null
    // revisão D1: Number(null) e Number("") são 0; sem ordem de verdade, a entrada vai para o fim
    const ordem = typeof bruto.ordem === "number" || (typeof bruto.ordem === "string" && bruto.ordem.trim()) ? Number(bruto.ordem) : NaN
    const campos: Metadados["campos"] = {}
    const arquivos: Metadados["arquivos"] = {}
    for (const k of Object.keys(bruto)) {
        if (CHAVES_DE_CONTROLE.has(k) || !nomeDeCampoValido(k)) continue
        const chave = k.toLowerCase()
        const v = bruto[k]
        if (ehTexto(v)) {
            const t = String(v).trim()
            if (t) campos[chave] = textoExternoParaSlide(t)
        } else if (ehObjeto(v) && typeof v.versao_id === "string" && v.versao_id.trim()) {
            const versao = v.versao_id.trim().toLowerCase()
            const caminho = disco.baixados.get(versao) || null
            let estado: EstadoArquivo = "ok"
            let detalhe: string | undefined
            if (!caminho) {
                if (disco.falhas.has(versao)) {
                    estado = "falhou"
                    detalhe = disco.falhas.get(versao) || ""
                } else if (disco.habilitado === false) estado = "sem_permissao"
                else estado = "baixando"
            }
            const ant = anterior?.arquivos?.[chave]
            // foto trocada: até a nova chegar, o slide fica com a anterior, em TODAS as passadas (revisão M1: na 2ª passada o
            // `ant.versao_id` já é a nova e a condição antiga soltava a foto, e o slide caía no "sem foto")
            const segura = !caminho && ant?.caminho ? ant.caminho : null
            arquivos[chave] = { versao_id: versao, caminho: caminho || segura, estado, ...(detalhe !== undefined ? { detalhe } : {}) }
        }
    }
    return { item: bruto.id, ordem: Number.isFinite(ordem) ? ordem : Number.MAX_SAFE_INTEGER, campos, arquivos }
}

/** as linhas válidas, sem id repetido (a primeira vale) */
export function metadadosDaLista(lista: ListaBruta, disco: Disco, anteriores: { [itemId: string]: Metadados | undefined } = {}): Metadados[] {
    const vistos = new Set<string>()
    const saida: Metadados[] = []
    for (const b of Array.isArray(lista?.itens) ? lista.itens : []) {
        const m = metadadosDaLinha(b, disco, anteriores[b?.id])
        if (!m || vistos.has(m.item)) continue
        vistos.add(m.item)
        saida.push(m)
    }
    return saida
}

/** a Lista é utilizável (id e itens) */
export function listaValida(l: unknown): l is ListaBruta {
    return ehObjeto(l) && typeof l.id === "string" && !!l.id.trim() && (l.itens === undefined || l.itens === null || Array.isArray(l.itens))
}

/** o campo está presente na entrada (texto com valor, ou arquivo com caminho) */
export const campoPresente = (m: Metadados, campo: string) => !!m.campos[campo] || !!m.arquivos[campo]?.caminho

/** o nome como está no slide (HTML escapado; nunca "null"; sem nome = null) */
export const nomeDaEntrada = (m: Pick<Metadados, "campos">): string | null => (m.campos.nome ? m.campos.nome : null)
/** o nome em texto puro, para o operador (sem nome = null) */
export const nomeParaMostrar = (m: Pick<Metadados, "campos">): string | null => (m.campos.nome ? htmlParaTexto(m.campos.nome) : null)

// ---------------------------------------------------------------- ordem (D1)

/** a ordem do Sirvo: `ordem`, empate pelo id */
export function ordemDoSirvo(metas: Pick<Metadados, "item" | "ordem">[]): string[] {
    return [...metas].sort((a, b) => a.ordem - b.ordem || (a.item < b.item ? -1 : a.item > b.item ? 1 : 0)).map((m) => m.item)
}

/**
 * D1: sem ordem manual, a do Sirvo. Com ela, a do operador vence: a entrada tirada sai, a reordenação do Sirvo é
 * ignorada e a entrada nova entra logo DEPOIS da que a antecede na ordem do Sirvo (sem antecessor presente: no começo).
 */
export function ordemFinal(sirvo: string[], manual: string[] | null | undefined): string[] {
    if (!manual) return [...sirvo]
    const existe = new Set(sirvo)
    const saida = manual.filter((id, i) => existe.has(id) && manual.indexOf(id) === i)
    for (let i = 0; i < sirvo.length; i++) {
        const id = sirvo[i]
        if (saida.includes(id)) continue
        let antes = -1
        for (let j = i - 1; j >= 0; j--) {
            const k = saida.indexOf(sirvo[j])
            if (k >= 0) {
                antes = k
                break
            }
        }
        saida.splice(antes + 1, 0, id)
    }
    return saida
}

/**
 * O operador arrastou? Compara a ordem das entradas no layout de agora com a que o Show escreveu por último
 * (só as que estão nas duas). Devolve a ordem nova (manual) ou null.
 */
export function ordemArrastada(noLayout: string[], gravada: string[] | null | undefined): string[] | null {
    if (!gravada || !gravada.length) return null
    const g = new Set(gravada)
    const l = new Set(noLayout)
    const a = noLayout.filter((id) => g.has(id))
    const b = gravada.filter((id) => l.has(id))
    return a.length === b.length && a.every((x, i) => x === b[i]) ? null : [...noLayout]
}

// ---------------------------------------------------------------- composição

/** o modelo que vale para a entrada: o pedido e, campo a campo, o "se faltar" (até 4 saltos, sem laço) */
export function modeloParaEntrada(modelos: Modelos, pedido: string, meta: Metadados): string {
    let atual = pedido
    const vistos = new Set<string>([atual])
    for (let salto = 0; salto < 4; salto++) {
        const seFaltar = modelos[atual]?.settings?.aliancaListaSeFaltar
        if (!ehObjeto(seFaltar)) break
        let proximo: string | null = null
        for (const [campo, alvo] of Object.entries(seFaltar)) {
            if (typeof alvo !== "string" || !alvo || !modelos[alvo] || vistos.has(alvo)) continue
            if (!campoPresente(meta, campo.toLowerCase())) {
                proximo = alvo
                break
            }
        }
        if (!proximo) break
        vistos.add(proximo)
        atual = proximo
    }
    return atual
}

/** a caixa da foto vira item de imagem: mesma geometria, raio e sombra; recorta no raio */
function itemDeImagem(caixa: any, caminho: string): any {
    const estilo = String(caixa?.style || "")
    const fit = caixa?.fit === "contain" ? "contain" : "cover"
    const item: any = { type: "media", src: caminho, fit, style: /overflow\s*:/.test(estilo) ? estilo : estilo.replace(/;?\s*$/, ";") + "overflow: hidden;" }
    if (caixa?.id) item.id = caixa.id
    if (caixa?.actions) item.actions = clonar(caixa.actions)
    return item
}

/** troca os códigos em cada pedaço de texto; ausente vira "" */
function trocarCodigos(caixa: any, meta: Metadados): any {
    const c = clonar(caixa)
    for (const l of Array.isArray(c.lines) ? c.lines : [])
        for (const r of Array.isArray(l?.text) ? l.text : []) {
            if (typeof r?.value !== "string") continue
            r.value = r.value.replace(RE_CODIGO, (_t: string, campo: string) => meta.campos[campo.toLowerCase()] ?? "")
        }
    return c
}

export type Composicao = { items: any[]; usado: string; cor: string | null }

/**
 * `comporSlide`: 1. escolhe o modelo (o "se faltar" pode trocar); 2. copia os itens; 3. troca os códigos;
 * 4. tira a caixa de campo ausente e a de arquivo sem arquivo; 5. o resto (arte fixa, texto fixo) fica.
 */
export function comporSlide(modelos: Modelos, pedido: string, meta: Metadados): Composicao {
    const usado = modeloParaEntrada(modelos, pedido, meta)
    const m = modelos[usado]
    const items: any[] = []
    for (const original of m?.items || []) {
        if (!ehObjeto(original)) continue
        const caixa = semVolateis([original])[0]
        const codigos = codigosDaCaixa(caixa)
        if (!codigos.length) {
            items.push(clonar(caixa))
            continue
        }
        const unico = campoUnicoDaCaixa(caixa)
        if (unico) {
            const arq = meta.arquivos[unico]
            if (arq?.caminho) items.push(itemDeImagem(caixa, arq.caminho))
            else if (meta.campos[unico]) items.push(trocarCodigos(caixa, meta))
            continue // ausente: a caixa some
        }
        if (!codigos.some((c) => !!meta.campos[c])) continue // todos os campos da caixa ausentes: some
        const trocada = trocarCodigos(caixa, meta)
        if (!textoDaCaixa(trocada).trim()) continue
        items.push(trocada)
    }
    const cor = typeof m?.settings?.backgroundColor === "string" && m.settings.backgroundColor ? m.settings.backgroundColor : null
    return { items, usado, cor }
}

// ---------------------------------------------------------------- situação (✓ ⏳ ⚠)

const NOME_DO_CAMPO: { [c: string]: string } = { foto: "a foto", nome: "o nome", extra: "o extra" }
const rotuloDoCampo = (c: string) => NOME_DO_CAMPO[c] || `o campo ${c}`
const MOTIVO_FALHA: { [d: string]: string } = { tamanho: "tamanho diferente", etag: "arquivo diferente do esperado", rede: "sem rede", tempo: "demorou demais", disco_cheio: "disco cheio" }

/**
 * ✓ = a entrada tem tudo o que o modelo usa; ⏳ = arquivo baixando; ⚠ = faltou algo que o modelo usa (foto falhou,
 * chave sem download, campo ausente sem modelo "se faltar"). Campo que NENHUMA entrada da Lista traz não conta.
 * Desvio do desenho (fumaça t43, 15/dez): texto secundário ausente (extra, turma…) NÃO é ⚠: a caixa some, como o modelo manda, e a
 * Lista real tem extra vazio em várias entradas. Só a falta de nome ou de arquivo (foto) sem "se faltar" vira ⚠.
 */
const faltaImporta = (campo: string, meta: Metadados) => campo === "nome" || campo in meta.arquivos || campo === "foto"
export function situacaoDaEntrada(modelos: Modelos, pedido: string, usado: string, meta: Metadados, camposDaLista: Set<string>): Situacao {
    const usa = new Set([...codigosDoModelo(modelos[pedido]), ...codigosDoModelo(modelos[usado])])
    const fal: string[] = []
    const esp: string[] = []
    for (const [campo, a] of Object.entries(meta.arquivos)) {
        if (!usa.has(campo)) continue
        if (a.estado === "falhou") fal.push(`${rotuloDoCampo(campo)} não baixou${a.detalhe ? ` (${MOTIVO_FALHA[a.detalhe] || a.detalhe})` : ""}`)
        else if (a.estado === "sem_permissao") fal.push(`${rotuloDoCampo(campo)} não baixa: esta chave do Sirvo não baixa material`)
        else if (a.estado === "baixando") esp.push(a.caminho ? `${rotuloDoCampo(campo)} nova está baixando; até chegar, fica a anterior` : `${rotuloDoCampo(campo)} está baixando`)
    }
    const trocouPorFalta = usado !== pedido
    for (const campo of codigosDoModelo(modelos[usado])) {
        if (campoPresente(meta, campo) || meta.arquivos[campo] || !camposDaLista.has(campo) || !faltaImporta(campo, meta)) continue
        fal.push(`sem ${rotuloDoCampo(campo).replace(/^(a|o) /, "")}`)
    }
    // a entrada sem o campo que o modelo pedido usa, e sem "se faltar" que cubra: também ⚠
    if (!trocouPorFalta)
        for (const campo of codigosDoModelo(modelos[pedido])) {
            if (campoPresente(meta, campo) || meta.arquivos[campo] || !camposDaLista.has(campo) || !faltaImporta(campo, meta)) continue
            const t = `sem ${rotuloDoCampo(campo).replace(/^(a|o) /, "")}`
            if (!fal.includes(t)) fal.push(t)
        }
    if (fal.length) return { s: "fal", dica: fal.join("; ") }
    if (esp.length) return { s: "esp", dica: esp.join("; ") }
    return { s: "ok", dica: "" }
}

/** todos os campos que alguma entrada da Lista traz (texto ou arquivo) */
export function camposDaLista(metas: Metadados[]): Set<string> {
    const s = new Set<string>()
    for (const m of metas) {
        for (const c of Object.keys(m.campos)) s.add(c)
        for (const c of Object.keys(m.arquivos)) s.add(c)
    }
    return s
}

export type ResumoDeSimbolos = { ok: number; esp: number; fal: number; texto: string; dica: string }

/** "21✓ 2⏳ 1⚠": só o que não é zero, e NADA quando tudo está ✓ */
export function simbolosDaLista(slides: { nome: string | null; situacao: Situacao | undefined }[]): ResumoDeSimbolos {
    let ok = 0
    const esp: string[] = []
    const fal: string[] = []
    for (const s of slides) {
        const quem = s.nome || "(sem nome)"
        if (s.situacao?.s === "fal") fal.push(`${quem}: ${s.situacao.dica}`)
        else if (s.situacao?.s === "esp") esp.push(quem)
        else ok++
    }
    if (!esp.length && !fal.length) return { ok, esp: 0, fal: 0, texto: "", dica: "" }
    const partes = [ok ? `${ok}✓` : "", esp.length ? `${esp.length}⏳` : "", fal.length ? `${fal.length}⚠` : ""].filter(Boolean)
    const dica = [esp.length ? `⏳ ${esp.join(", ")}` : "", ...fal.map((f) => `⚠ ${f}`)].filter(Boolean).join("\n")
    return { ok, esp: esp.length, fal: fal.length, texto: partes.join(" "), dica }
}

/** lê os símbolos direto da Apresentação (os metadados guardados nos slides), na ordem do layout */
export function simbolosDoShow(show: any): ResumoDeSimbolos | null {
    if (!show?.settings?.aliancaLista) return null
    return simbolosDaLista(entradasDoShow(show).map((e) => ({ nome: nomeParaMostrar(e.meta), situacao: e.meta.situacao })))
}

/** as entradas da Apresentação na ordem do layout ativo */
export function entradasDoShow(show: any): { slideId: string; meta: MetadadosDoSlide }[] {
    const layout = show?.layouts?.[show?.settings?.activeLayout]?.slides || []
    const saida: { slideId: string; meta: MetadadosDoSlide }[] = []
    for (const ref of layout) {
        const s = show?.slides?.[ref?.id]
        if (s?.aliancaLista && itemDoSlide(ref.id)) saida.push({ slideId: ref.id, meta: s.aliancaLista })
    }
    return saida
}

/** o slide foi editado à mão (✎): os itens de agora não são os que a composição gerou */
export const slideEditado = (slide: any) => !!slide?.aliancaLista?.gerado && hashDosItens(slide.items || []) !== slide.aliancaLista.gerado

// ---------------------------------------------------------------- a Apresentação

export const AVANCO_PADRAO: AvancoDaLista = { segundos: 0, voltar: false }
export const AVANCOS = [0, 5, 8, 12]

export function memoriaNova(o: { eventId: string; listaId: string; blocoId: string; titulo: string; modelo: string; nome: string }): MemoriaDaLista {
    return { eventId: o.eventId, listaId: o.listaId, blocoId: o.blocoId, titulo: o.titulo, modelo: o.modelo, modeloPorItem: {}, ordemManual: null, ordemGravada: [], avanco: { ...AVANCO_PADRAO }, nomeGerado: o.nome, rev: 0 }
}

/** o título da Lista como nome (nunca "null"; sem título: "Lista do Sirvo") */
export const tituloDaLista = (l: ListaBruta) => {
    const t = typeof l?.titulo === "string" ? l.titulo.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : ""
    return (t || "Lista do Sirvo").slice(0, 80)
}

export type NoAr = { itens: Set<string> } | null

export type OpcoesMontar = {
    /** a Apresentação no ar: `itens` = as entradas que alguma saída mostra */
    noAr?: NoAr
    /** "Aplicar" (ou o gesto do operador): passa por cima da trava do no ar */
    forcar?: boolean
    /** troca de modelo: recompõe TODOS (inclusive o editado à mão) */
    recomporTudo?: boolean
    /** "Refazer slide": estas entradas recompõem mesmo editadas à mão */
    refazer?: string[]
    /** os metadados vieram dos slides (gesto do operador), não do Sirvo: as tiradas que já não têm slide continuam lembradas */
    guardados?: boolean
    agora?: number
}

export type ResultadoMontar = {
    show: any
    mudou: boolean
    /** havia mudança que o no ar segurou (espera o Aplicar ou a saída do ar) */
    pendente: boolean
    /** o que mudou ou espera ("entrou Ana · foto nova de João") */
    resumo: string[]
}

/** a impressão digital do que entra na composição */
function chaveDaComposicao(meta: Metadados, pedido: string, modelos: Modelos, usado: string, camposLista: Set<string>): string {
    // o Textbox grava `autoFontSize` no próprio modelo ao desenhar a miniatura: isso não é editar o modelo
    const doModelo = (m: ModeloDaLista | undefined) => (m ? { i: semVolateis(m.items || []), s: m.settings || null } : null)
    return hashTexto(jsonEstavel({ c: meta.campos, a: meta.arquivos, p: pedido, mp: doModelo(modelos[pedido]), mu: doModelo(modelos[usado]), l: [...camposLista].sort() }))
}

function slideComposto(meta: Metadados, pedido: string, modelos: Modelos, camposLista: Set<string>): any {
    const comp = comporSlide(modelos, pedido, meta)
    const situacao = situacaoDaEntrada(modelos, pedido, comp.usado, meta, camposLista)
    const dados: MetadadosDoSlide = { ...clonar(meta), modelo: pedido, usado: comp.usado, chave: chaveDaComposicao(meta, pedido, modelos, comp.usado, camposLista), gerado: hashDosItens(comp.items), situacao }
    return { group: nomeDaEntrada(meta) ? htmlParaTexto(nomeDaEntrada(meta)!) : "(sem nome)", color: null, settings: comp.cor ? { color: comp.cor } : {}, notes: "", items: comp.items, aliancaLista: dados }
}

/** o grupo do slide é texto puro (o nome já veio escapado para HTML) */
function htmlParaTexto(t: string): string {
    return desescapar(t)
}
const desescapar = (t: string) =>
    t
        .replace(/&#123;/g, "{")
        .replace(/&#125;/g, "}")
        .replace(/&lt;/g, "‹")
        .replace(/&gt;/g, "›")
        .replace(/&amp;/g, "&")

/** o show vazio, no formato do ShowObj (sem o modelo do FreeShow: `settings.template = null`) */
export function showNovo(nome: string, memoria: MemoriaDaLista, agora: number): any {
    const layoutId = idDoLayout(memoria.listaId)
    return {
        name: nome,
        private: false,
        category: CATEGORIA_SHOW,
        settings: { activeLayout: layoutId, template: null, aliancaLista: memoria },
        timestamps: { created: agora, modified: agora, used: null },
        quickAccess: {},
        meta: {},
        slides: {},
        layouts: { [layoutId]: { name: "Lista", notes: "", slides: [] } },
        media: {}
    }
}

/** a ref do layout de uma entrada, com o avanço sozinho da Apresentação (o ajuste do operador na ref fica) */
function refDoLayout(id: string, anterior: any, avanco: AvancoDaLista, ultimo: boolean): any {
    const r: any = anterior ? clonar(anterior) : { id }
    if (avanco.segundos > 0) r.nextTimer = avanco.segundos
    else delete r.nextTimer
    if (ultimo && avanco.voltar) r.end = true
    else delete r.end
    return r
}

/** o que comparar para dizer "mudou": tudo menos as datas */
const semDatas = (s: any) => jsonEstavel({ ...s, timestamps: undefined })

/**
 * Monta a Apresentação a partir dos metadados (vindos do Sirvo ou guardados nos slides).
 * - entrada com a mesma chave fica com o MESMO slide; a que mudou recompõe, menos a editada à mão (✎), que só
 *   atualiza os metadados;
 * - ordem: D1 (`ordemFinal`); o arrasto do operador vira `ordemManual`;
 * - slides do operador (sem `li_`) ficam presos à entrada que vinham depois;
 * - no ar e sem `forcar` (D2): só entram as mudanças de conteúdo de entradas que NÃO estão no ar, sem mudar posição.
 *   O resto fica pendente.
 */
export function montarApresentacao(atual: any, metasDoSirvo: Metadados[], memoria: MemoriaDaLista, modelos: Modelos, nome: string, o: OpcoesMontar = {}): ResultadoMontar {
    const agora = o.agora ?? Date.now()
    const base = atual ? clonar(atual) : showNovo(nome, memoria, agora)
    const layoutId = base.settings?.activeLayout && base.layouts?.[base.settings.activeLayout] ? base.settings.activeLayout : idDoLayout(memoria.listaId)
    if (!base.layouts) base.layouts = {}
    if (!base.layouts[layoutId]) base.layouts[layoutId] = { name: "Lista", notes: "", slides: [] }
    const refsAntes: any[] = Array.isArray(base.layouts[layoutId].slides) ? base.layouts[layoutId].slides : []
    const slidesAntes: { [id: string]: any } = base.slides || {}

    // 1. o operador arrastou desde a última escrita?
    const noLayout = refsAntes.map((r) => itemDoSlide(String(r?.id || ""))).filter((x): x is string => !!x)
    const mem: MemoriaDaLista = { ...clonar(memoria) }
    const arrastada = ordemArrastada(noLayout, mem.ordemGravada)
    if (arrastada) mem.ordemManual = arrastada

    // 1b. revisão M4: o operador apagou (ou tirou do layout) o slide de uma entrada que o Show tinha escrito: fica tirada, e a
    // passada seguinte não a recria. Só no layout da Lista de um show que já existia (layout trocado pelo operador não conta)
    const noLayoutSet = new Set(noLayout)
    const doSirvo = new Set(metasDoSirvo.map((m) => m.item))
    const tiradas = new Set((mem.tiradas || []).filter((it) => o.guardados || doSirvo.has(it)))
    if (atual && layoutId === idDoLayout(mem.listaId)) for (const it of mem.ordemGravada || []) if (!noLayoutSet.has(it) && doSirvo.has(it)) tiradas.add(it)
    if (tiradas.size) mem.tiradas = [...tiradas]
    else delete mem.tiradas
    const metas = tiradas.size ? metasDoSirvo.filter((m) => !tiradas.has(m.item)) : metasDoSirvo

    // 2. a ordem
    const porItem = new Map(metas.map((m) => [m.item, m]))
    const ordem = ordemFinal(ordemDoSirvo(metas), mem.ordemManual)
    // com a ordem do operador valendo, a entrada nova fica onde entrou (a próxima reordenação do Sirvo não a leva)
    if (mem.ordemManual) mem.ordemManual = [...ordem]
    const camposLista = camposDaLista(metas)

    // 3. os slides de cada entrada
    const refazer = new Set(o.refazer || [])
    const novosSlides: { [id: string]: any } = {}
    const resumo: string[] = []
    const conteudoMudou = new Set<string>()
    for (const itemId of ordem) {
        const meta = porItem.get(itemId)!
        const sid = idDoSlide(itemId)
        const antes = slidesAntes[sid]
        const pedido = mem.modeloPorItem[itemId] && modelos[mem.modeloPorItem[itemId]] ? mem.modeloPorItem[itemId] : mem.modelo
        const chave = antes?.aliancaLista ? chaveDaComposicao(meta, pedido, modelos, modeloParaEntrada(modelos, pedido, meta), camposLista) : ""
        if (antes?.aliancaLista && antes.aliancaLista.chave === chave && !refazer.has(itemId) && !o.recomporTudo) {
            novosSlides[sid] = antes
            continue
        }
        const nomeR = nomeDaEntrada(meta) ? htmlParaTexto(nomeDaEntrada(meta)!) : null
        if (!antes) {
            resumo.push(`entrou ${nomeR || "uma entrada"}`)
        } else {
            const fotoNova = Object.keys(meta.arquivos).some((c) => meta.arquivos[c].versao_id !== antes.aliancaLista?.arquivos?.[c]?.versao_id || meta.arquivos[c].caminho !== antes.aliancaLista?.arquivos?.[c]?.caminho)
            resumo.push(fotoNova ? `foto nova de ${nomeR || "uma entrada"}` : `${nomeR || "uma entrada"} mudou`)
            conteudoMudou.add(itemId)
        }
        if (antes?.aliancaLista && slideEditado(antes) && !refazer.has(itemId) && !o.recomporTudo) {
            // editado à mão: os itens ficam; os metadados andam (a chave nova não é gravada: o ✎ continua oferecendo "Refazer")
            const comp = comporSlide(modelos, pedido, meta)
            novosSlides[sid] = { ...antes, aliancaLista: { ...antes.aliancaLista, ...clonar(meta), modelo: pedido, situacao: situacaoDaEntrada(modelos, pedido, comp.usado, meta, camposLista) } }
            continue
        }
        const novo = slideComposto(meta, pedido, modelos, camposLista)
        // o que o operador ajustou no slide e não é da composição (notas, cor do grupo) fica
        if (antes) {
            if (typeof antes.notes === "string") novo.notes = antes.notes
            if (antes.color) novo.color = antes.color
        }
        novosSlides[sid] = novo
    }
    const sairam = Object.keys(slidesAntes).filter((id) => itemDoSlide(id) && !doSirvo.has(itemDoSlide(id)!))
    for (const id of sairam) {
        const n = slidesAntes[id]?.aliancaLista?.campos?.nome
        resumo.push(`saiu ${n ? htmlParaTexto(n) : "uma entrada"}`)
    }

    // 4. o layout: as entradas na ordem; os slides do operador presos à entrada que vinham depois
    const presos = new Map<string, any[]>() // itemId ("" = início) → refs do operador
    let ancora = ""
    const vivosAntes = new Set(ordem)
    for (const r of refsAntes) {
        const it = itemDoSlide(String(r?.id || ""))
        if (it) {
            if (vivosAntes.has(it)) ancora = it
            continue
        }
        if (!presos.has(ancora)) presos.set(ancora, [])
        presos.get(ancora)!.push(r)
    }
    const refPorItem = new Map<string, any>()
    for (const r of refsAntes) {
        const it = itemDoSlide(String(r?.id || ""))
        if (it && !refPorItem.has(it)) refPorItem.set(it, r)
    }
    const refs: any[] = [...(presos.get("") || [])]
    ordem.forEach((it, i) => {
        refs.push(refDoLayout(idDoSlide(it), refPorItem.get(it), mem.avanco || AVANCO_PADRAO, i === ordem.length - 1))
        refs.push(...(presos.get(it) || []))
    })
    const ordemMudou = ordem.length !== noLayout.length || ordem.some((x, i) => x !== noLayout[i])
    if (ordemMudou && atual && !resumo.some((r) => r.startsWith("entrou") || r.startsWith("saiu"))) resumo.push("nova ordem")

    // 5. o show completo
    const slides: { [id: string]: any } = {}
    for (const [id, s] of Object.entries(slidesAntes)) if (!itemDoSlide(id)) slides[id] = s // os do operador
    Object.assign(slides, novosSlides)
    mem.ordemGravada = [...ordem]
    const completo = clonar(base)
    completo.slides = slides
    completo.layouts[layoutId] = { ...completo.layouts[layoutId], slides: refs }
    completo.settings = { ...completo.settings, activeLayout: layoutId, template: null, aliancaLista: mem }
    completo.category = completo.category || CATEGORIA_SHOW

    if (!atual) return { show: { ...completo, timestamps: { ...completo.timestamps, modified: agora } }, mudou: true, pendente: false, resumo }

    // 6. D2: no ar, só o conteúdo de quem não está no ar, sem mudar posição
    let final = completo
    let pendente = false
    if (o.noAr && !o.forcar) {
        const parcial = clonar(base)
        // a memória: só o que não mexe no telão (o arrasto do operador é dele)
        const memParcial: MemoriaDaLista = { ...clonar(memoria), ordemManual: mem.ordemManual }
        if (mem.tiradas) memParcial.tiradas = [...mem.tiradas]
        else delete memParcial.tiradas
        parcial.settings = { ...parcial.settings, template: null, aliancaLista: memParcial }
        for (const it of conteudoMudou) {
            if (o.noAr.itens.has(it)) continue
            parcial.slides[idDoSlide(it)] = novosSlides[idDoSlide(it)]
        }
        // a situação (✓ ⏳ ⚠) e os metadados de quem não mudou de conteúdo andam junto, se nada mais muda
        final = parcial
        pendente = semDatas(parcial) !== semDatas(completo)
    }
    const mudou = semDatas(final) !== semDatas(atual)
    if (mudou) final = { ...final, timestamps: { ...(final.timestamps || {}), modified: agora } }
    return { show: mudou ? final : atual, mudou, pendente, resumo: mudou || pendente ? resumo : [] }
}

/** os metadados guardados nos slides (para os gestos do operador sem precisar do Sirvo) */
export function metadadosGuardados(show: any): Metadados[] {
    const saida: Metadados[] = []
    for (const [id, s] of Object.entries<any>(show?.slides || {})) {
        const it = itemDoSlide(id)
        const a = s?.aliancaLista
        if (!it || !a) continue
        saida.push({ item: a.item || it, ordem: Number.isFinite(a.ordem) ? a.ordem : Number.MAX_SAFE_INTEGER, campos: clonar(a.campos || {}), arquivos: clonar(a.arquivos || {}) })
    }
    return saida
}

/** as entradas guardadas de cada slide (anteriores para a foto segurada) */
export function anterioresDoShow(show: any): { [itemId: string]: Metadados } {
    const m: { [itemId: string]: Metadados } = {}
    for (const meta of metadadosGuardados(show)) m[meta.item] = meta
    return m
}

// ---------------------------------------------------------------- o item no roteiro

export type ItemDoRoteiro = { id: string; type?: string; name?: string; data?: any; [k: string]: any }
export type ListaNoBloco = { blocoId: string; listaId: string }

export const marcaDaLista = (i: ItemDoRoteiro | null | undefined): string | null => {
    const m = i?.data?.[MARCA_ROTEIRO]
    return typeof m === "string" && m ? m : null
}

/** as Listas do roteiro (bloco → lista válida; a mesma Lista em dois blocos: vale o primeiro) */
export function listasDoRoteiro(blocos: { id: string; lista?: unknown }[] | null | undefined): ListaNoBloco[] {
    const vistas = new Set<string>()
    const saida: ListaNoBloco[] = []
    for (const b of blocos || []) {
        if (!b?.id || !listaValida(b.lista) || vistas.has(b.lista.id)) continue
        vistas.add(b.lista.id)
        saida.push({ blocoId: b.id, listaId: b.lista.id })
    }
    return saida
}

export type OpcoesRoteiro = {
    /** onde entra o item da Lista (índice de inserção) num bloco; -1 = o bloco não está no projeto */
    ondeNoBloco: (lista: ItemDoRoteiro[], blocoId: string) => number
    /** a mudança de ordem alcança um ponteiro vivo (a trava do momento protegido, a mesma do material) */
    alcancaPonteiro: (antes: ItemDoRoteiro[], depois: ItemDoRoteiro[]) => boolean
    /** posições com ponteiro vivo (aberto, foco, saída) */
    ativos: number[]
    protegido: boolean
    forcar: boolean
    /** a Apresentação existe na biblioteca */
    existeShow: (showId: string) => boolean
    /** Listas que o Show já pôs neste projeto (o operador tirou = não volta) */
    jaPostas: Set<string>
}

export type ResultadoRoteiro = { itens: ItemDoRoteiro[]; mudouCampos: boolean; pendente: boolean; postas: string[]; tiradas: string[]; texto: string }

/**
 * O item `{id: sl_<lista>, type: "show", data: {sirvoLista, sirvoBloco}}` dentro do bloco, sob a MESMA trava do material:
 * entra/muda de bloco só se não alcança um ponteiro vivo (senão pendente, até o Aplicar); sai só sem uso.
 */
export function conciliarListasNoRoteiro(itens: ItemDoRoteiro[], listas: ListaNoBloco[], o: OpcoesRoteiro): ResultadoRoteiro {
    const ativos = new Set(o.ativos)
    const querido = new Map(listas.map((l) => [l.listaId, l]))
    let mudouCampos = false
    const tiradas: string[] = []
    const postas: string[] = []
    let pendente = false
    const textos: string[] = []

    // marca repetida (copiar e colar): a primeira é a oficial
    const vistas = new Set<string>()
    for (const i of itens) {
        const m = marcaDaLista(i)
        if (!m) continue
        if (!vistas.has(m)) {
            vistas.add(m)
            continue
        }
        const { [MARCA_ROTEIRO]: _m, [BLOCO_ROTEIRO]: _b, ...resto } = i.data
        i.data = resto
        mudouCampos = true
    }

    // sai: a Lista tirada do bloco (o show fica na biblioteca), só sem uso
    const sai = new Set<ItemDoRoteiro>()
    itens.forEach((i, idx) => {
        const m = marcaDaLista(i)
        if (!m || querido.has(m)) return
        if (ativos.has(idx)) return
        if (o.protegido && !o.forcar && [...ativos].some((a) => a > idx)) {
            pendente = true
            textos.push("Lista saiu do roteiro")
            return
        }
        sai.add(i)
        tiradas.push(m)
    })
    const base = sai.size ? itens.filter((i) => !sai.has(i)) : itens

    // entra / muda de bloco
    type Mover = { item: ItemDoRoteiro; existente: boolean; bloco: string; lista: string }
    const mover: Mover[] = []
    const atuais = new Map<string, ItemDoRoteiro>()
    for (const i of base) {
        const m = marcaDaLista(i)
        if (m && !atuais.has(m)) atuais.set(m, i)
    }
    for (const l of listas) {
        const showId = idDoShow(l.listaId)
        const atual = atuais.get(l.listaId)
        if (atual) {
            if ((atual.data?.[BLOCO_ROTEIRO] ?? "") === l.blocoId) continue
            if (ativos.has(itens.indexOf(atual))) continue
            if (o.ondeNoBloco(base, l.blocoId) < 0) continue
            mover.push({ item: atual, existente: true, bloco: l.blocoId, lista: l.listaId })
            continue
        }
        if (o.jaPostas.has(l.listaId) || !o.existeShow(showId)) continue
        // o operador já tem a Apresentação no roteiro (arrastou da biblioteca): não duplica
        if (base.some((i) => i?.id === showId)) continue
        if (o.ondeNoBloco(base, l.blocoId) < 0) continue
        mover.push({ item: { id: showId, type: "show", data: { [MARCA_ROTEIRO]: l.listaId, [BLOCO_ROTEIRO]: l.blocoId } }, existente: false, bloco: l.blocoId, lista: l.listaId })
    }

    let depois = base
    if (mover.length) {
        const montar = (escolhidos: Mover[]) => {
            const saem = new Set(escolhidos.filter((m) => m.existente).map((m) => m.item))
            const lista = saem.size ? base.filter((i) => !saem.has(i)) : [...base]
            for (const m of escolhidos) lista.splice(o.ondeNoBloco(lista, m.bloco), 0, m.item)
            return lista
        }
        const trava = o.protegido && !o.forcar
        const aceitos: Mover[] = []
        for (const m of mover) {
            if (trava && o.alcancaPonteiro(base, montar([...aceitos, m]))) {
                pendente = true
                textos.push(m.existente ? "Lista mudou de bloco" : "Lista nova no roteiro")
            } else aceitos.push(m)
        }
        if (aceitos.length) {
            depois = montar(aceitos)
            for (const m of aceitos) {
                if (m.existente) {
                    m.item.data = { ...m.item.data, [BLOCO_ROTEIRO]: m.bloco }
                    mudouCampos = true
                } else postas.push(m.lista)
            }
        }
    }
    if (depois === itens) return { itens, mudouCampos, pendente, postas: [], tiradas: [], texto: textos.join(" · ") }
    return { itens: depois, mudouCampos, pendente, postas, tiradas, texto: textos.join(" · ") }
}

// ---------------------------------------------------------------- os modelos que nascem prontos (1920×1080)

export const MODELO_FOTO_TEXTOS = "alianca_lista_foto_textos"
export const MODELO_SEM_FOTO = "alianca_lista_sem_foto"
export const MODELO_SEM_NOME = "alianca_lista_sem_nome"
export const MODELO_ARTE = "alianca_lista_arte"
export const MODELO_PADRAO = MODELO_FOTO_TEXTOS

const caixa = (style: string, valor: string, estiloTexto: string, extra: { [k: string]: any } = {}) => ({ style, align: "", ...extra, lines: [{ align: extra.alinhar || "", text: [{ value: valor, style: estiloTexto }] }] })
const limparAlinhar = (i: any) => {
    delete i.alinhar
    return i
}
// as caixas de enfeite (fundo, traço) levam um espaço: vazias, o editor mostra "Digite algo" no meio do modelo
const FUNDO = "top:0px;left:0px;width:1920px;height:1080px;background: radial-gradient(ellipse 1100px 900px at 20% 50%, #1b1b20 0%, #0d0d0f 70%);"
const NOME = "font-family: CMGSans;font-weight: 700;font-size: 104px;color: #f8f8f0;line-height: 1.04;letter-spacing: -0.01em;"
const EXTRA = "font-family: CMGSans;font-weight: 500;font-size: 54px;color: rgba(248, 248, 240, 0.62);line-height: 1.2;"
const VAGA = "font-family: CMGSans;font-weight: 700;font-size: 56px;color: rgba(124, 200, 255, 0.9);"
const SOMBRA = "border-radius: 28px;overflow: hidden;box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55), 0 0 0 2px rgba(248, 248, 240, 0.13);"

/** os quatro modelos de fábrica ("Foto e textos" e os irmãos "sem foto" / "sem nome", e "Arte em tela cheia") */
export function modelosDeFabrica(): { [id: string]: ModeloDaLista & { color: string | null; category: string } } {
    const base = (name: string, items: any[], seFaltar: { [c: string]: string } | null, fundo = "#0d0d0f") => ({
        name,
        color: null,
        category: CATEGORIA_MODELOS,
        settings: { aliancaLista: true, backgroundColor: fundo, ...(seFaltar ? { aliancaListaSeFaltar: seFaltar } : {}) },
        items: items.map(limparAlinhar)
    })
    return {
        [MODELO_FOTO_TEXTOS]: base(
            "Foto e textos",
            [
                caixa(FUNDO, " ", ""),
                caixa(`top:150px;left:170px;width:660px;height:780px;${SOMBRA}`, "{lista_foto}", VAGA, { fit: "cover", alinhar: "text-align: center;" }),
                caixa("top:470px;left:930px;width:96px;height:6px;background-color: #f1d278;border-radius: 3px;", " ", ""),
                caixa("top:500px;left:930px;width:820px;height:260px;", "{lista_nome}", NOME, { align: "align-items: flex-start;", textFit: "shrinkToFit", alinhar: "text-align: left;" }),
                caixa("top:770px;left:930px;width:820px;height:140px;", "{lista_extra}", EXTRA, { align: "align-items: flex-start;", textFit: "shrinkToFit", alinhar: "text-align: left;" })
            ],
            { foto: MODELO_SEM_FOTO, nome: MODELO_SEM_NOME }
        ),
        [MODELO_SEM_FOTO]: base(
            "Foto e textos · sem foto",
            [
                caixa(FUNDO.replace("20% 50%", "50% 50%"), " ", ""),
                caixa("top:380px;left:912px;width:96px;height:6px;background-color: #f1d278;border-radius: 3px;", " ", ""),
                caixa("top:410px;left:160px;width:1600px;height:140px;", "{lista_nome}", NOME.replace("104px", "120px"), { align: "align-items: flex-start;", textFit: "shrinkToFit", alinhar: "text-align: center;" }),
                caixa("top:560px;left:160px;width:1600px;height:120px;", "{lista_extra}", EXTRA, { align: "align-items: flex-start;", textFit: "shrinkToFit", alinhar: "text-align: center;" })
            ],
            null
        ),
        [MODELO_SEM_NOME]: base("Foto e textos · sem nome", [caixa(FUNDO.replace("20% 50%", "50% 40%"), " ", ""), caixa(`top:70px;left:580px;width:760px;height:830px;${SOMBRA}`, "{lista_foto}", VAGA, { fit: "cover", alinhar: "text-align: center;" }), caixa("top:935px;left:0px;width:1920px;height:110px;", "{lista_extra}", EXTRA, { textFit: "shrinkToFit", alinhar: "text-align: center;" })], { foto: MODELO_SEM_FOTO }),
        [MODELO_ARTE]: base("Arte em tela cheia", [caixa("top:0px;left:0px;width:1920px;height:1080px;background-color: #000000;", "{lista_foto}", VAGA, { fit: "contain", alinhar: "text-align: center;" })], { foto: MODELO_SEM_FOTO }, "#000000")
    }
}

/** os modelos da Lista (template com `settings.aliancaLista`) */
/** modelo da Lista = marcado (os de fabrica e as copias deles) OU guardado na categoria "Modelos da Lista" (um "Novo modelo" que o operador poe la) */
export const ehModeloDaLista = (t: any): boolean => !!t && Array.isArray(t.items) && (t.settings?.aliancaLista === true || t.category === CATEGORIA_MODELOS)

export function modelosDaLista(templates: { [id: string]: any } | null | undefined): Modelos {
    const m: Modelos = {}
    for (const [id, t] of Object.entries(templates || {})) if (ehModeloDaLista(t)) m[id] = t
    return m
}

/** os campos para as fichas do editor: quantas entradas trazem cada um; `novo` = fora de foto/nome/extra */
export function fichasDosCampos(metas: Metadados[]): { campo: string; arquivo: boolean; conta: number; novo: boolean }[] {
    const conta = new Map<string, { arquivo: boolean; n: number }>()
    for (const m of metas) {
        for (const c of Object.keys(m.campos)) conta.set(c, { arquivo: conta.get(c)?.arquivo || false, n: (conta.get(c)?.n || 0) + 1 })
        for (const c of Object.keys(m.arquivos)) conta.set(c, { arquivo: true, n: (conta.get(c)?.n || 0) + 1 })
    }
    const fixos = ["foto", "nome", "extra"]
    return [...conta.entries()].map(([campo, v]) => ({ campo, arquivo: v.arquivo, conta: v.n, novo: !fixos.includes(campo) })).sort((a, b) => (fixos.indexOf(a.campo) + 1 || 99) - (fixos.indexOf(b.campo) + 1 || 99) || a.campo.localeCompare(b.campo))
}

/** "Nome", "Foto", "Curso": o rótulo da ficha */
export const rotuloDaFicha = (campo: string) => campo.charAt(0).toUpperCase() + campo.slice(1).replace(/_/g, " ")
