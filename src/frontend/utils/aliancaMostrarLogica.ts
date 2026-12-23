// Leva F (F2 e F3): a conta da tela Mostrar, sem Svelte nem stores (para o teste).
// - F2: o tamanho dos slides (colunas escolhidas pelo operador ou o automatico de sempre) e o modo de ver (Grade, So texto),
//   guardados POR MAQUINA (localStorage). Nunca em `special` (vai inteiro para a janela de saida) nem em `slidesOptions` (salvo e compartilhado).
// - F3: as teclas novas do Mostrar. Numero + Enter (o numero da miniatura, na ordem do arranjo), Q W E R T Y U I O P = 1a a 10a parte
//   (parte = slide-pai distinto, pela 1a aparicao no arranjo) e Z = proximo refrao. Por `e.code` (CapsLock, Shift e o ABNT2 nao mudam a
//   tecla), nunca com Ctrl/Alt/Meta (AltGr = Ctrl+Alt), nunca tecla segurada. O Esc NUNCA muda de sentido (continua limpando o telao): o
//   numero pendente some sozinho em 2 s. O Backspace tambem fica como esta (o atalho global dele apaga o slide selecionado).

// ---------------------------------------------------------------- F2: tamanho e modo

// Leva G (G5): o "Por partes" saiu. Quem tinha "partes" guardado abre no So texto (lerVista).
export type ModoMostrar = "grade" | "texto"
export const MODOS: { id: ModoMostrar; nome: string; dica: string }[] = [
    { id: "grade", nome: "Grade", dica: "Grade: as miniaturas dos slides" },
    { id: "texto", nome: "Só texto", dica: "Só texto: a letra corrida, um parágrafo por slide" }
]
export const CHAVE_VISTA = "aliancaShow.mostrar.vista"
export const COLUNAS_MIN = 3
export const COLUNAS_MAX = 10

/** `colunas` null = o automatico (`colunasDaGrade` pela largura). Leva G (G3): `letra` = tamanho da letra do So texto, null = automatico */
export type VistaMostrar = { colunas: number | null; modo: ModoMostrar; letra: number | null }
export const VISTA_PADRAO: VistaMostrar = { colunas: null, modo: "grade", letra: null }

const limitar = (n: number) => Math.min(COLUNAS_MAX, Math.max(COLUNAS_MIN, Math.round(n)))

export function lerVista(texto: string | null | undefined): VistaMostrar {
    if (!texto) return { ...VISTA_PADRAO }
    try {
        const v = JSON.parse(texto)
        const modo: ModoMostrar = v?.modo === "partes" ? "texto" : MODOS.some((m) => m.id === v?.modo) ? v.modo : "grade"
        const colunas = typeof v?.colunas === "number" && isFinite(v.colunas) ? limitar(v.colunas) : null
        const letra = typeof v?.letra === "number" && isFinite(v.letra) ? limitarLetra(v.letra) : null
        return { colunas, modo, letra }
    } catch {
        return { ...VISTA_PADRAO }
    }
}
export const gravarVista = (v: VistaMostrar): string => JSON.stringify({ colunas: v.colunas, modo: v.modo, letra: v.letra })

/** as colunas que a grade usa: a escolha do operador, ou o automatico de sempre */
export function colunasEfetivas(vista: VistaMostrar, automatico: number): number {
    return vista.colunas ?? automatico
}

/** "slides maiores" = menos colunas; "slides menores" = mais colunas. Parte do automatico na primeira vez (limitado a 3..10). */
export function mudarTamanho(vista: VistaMostrar, automatico: number, direcao: "maior" | "menor"): VistaMostrar {
    const atual = limitar(colunasEfetivas(vista, automatico))
    return { ...vista, colunas: limitar(atual + (direcao === "maior" ? -1 : 1)) }
}
export const podeMudar = (vista: VistaMostrar, automatico: number, direcao: "maior" | "menor"): boolean => {
    const atual = limitar(colunasEfetivas(vista, automatico))
    return direcao === "maior" ? atual > COLUNAS_MIN : atual < COLUNAS_MAX
}

// ---------------------------------------------------------------- G3: o tamanho da letra do "So texto"

// Leva G (G3): no So texto o − / + muda a letra (de 2 em 2 px, de 18 a 48). Automatico = largura do centro / 38, entre 22 e 34 px
// (~30 px no centro de 1274 px). Na Grade o − / + continua mudando as colunas; cada modo guarda o seu valor.
export const LETRA_MIN = 18
export const LETRA_MAX = 48
export const LETRA_PASSO = 2
const LETRA_AUTO_MIN = 22
const LETRA_AUTO_MAX = 34
const LETRA_AUTO_DIVISOR = 38

function limitarLetra(n: number): number {
    return Math.min(LETRA_MAX, Math.max(LETRA_MIN, Math.round(n)))
}
export function letraAutomatica(largura: number): number {
    return Math.min(LETRA_AUTO_MAX, Math.max(LETRA_AUTO_MIN, Math.round(largura / LETRA_AUTO_DIVISOR)))
}
/** a letra que o So texto usa: a escolha do operador, ou o automatico pela largura */
export function letraEfetiva(vista: VistaMostrar, largura: number): number {
    return vista.letra ?? letraAutomatica(largura)
}
/** "maior"/"menor" de 2 em 2 px, a partir do automatico na primeira vez; para nas pontas */
export function mudarLetra(vista: VistaMostrar, largura: number, direcao: "maior" | "menor"): VistaMostrar {
    const atual = limitarLetra(letraEfetiva(vista, largura))
    return { ...vista, letra: limitarLetra(atual + (direcao === "maior" ? LETRA_PASSO : -LETRA_PASSO)) }
}
export function podeMudarLetra(vista: VistaMostrar, largura: number, direcao: "maior" | "menor"): boolean {
    const atual = limitarLetra(letraEfetiva(vista, largura))
    return direcao === "maior" ? atual < LETRA_MAX : atual > LETRA_MIN
}

// ---------------------------------------------------------------- F3: partes do arranjo

/** um item do arranjo como o `getLayoutRef` devolve (pai ou filho; inclui os desativados: o numero da miniatura e a posicao aqui + 1) */
export type ItemDoArranjo = { type: "parent" | "child"; id: string; parent?: { id: string } | null; data?: { disabled?: boolean; actions?: { slide_shortcut?: { key?: string } } } | null }
/** o que interessa de cada slide: nome do grupo (null = filho) e o grupo global */
export type SlideDaParte = { group?: string | null; globalGroup?: string | null }

export const LETRAS_DAS_PARTES = ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"]
export const TECLA_REFRAO = "Z"

/** nomes que nao dizem nada sobre a parte (genericos) */
const GENERICOS = new Set(["", "-", "—", "verso", "verse", "slide"])

export function normalizarNome(t: string | null | undefined): string {
    return (t || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
}
const semNumero = (t: string) => t.replace(/\s*\d+$/, "")

/** refrao = globalGroup "chorus" ou o nome ("Refrão", "Refrão 2", "Coro", "Chorus") */
export function ehRefrao(s: SlideDaParte | undefined): boolean {
    if (!s) return false
    if (s.globalGroup === "chorus") return true
    return /^(refrao|coro|chorus)$/.test(semNumero(normalizarNome(s.group)))
}

export type ParteDoArranjo = { slideId: string; indice: number; nome: string; letra: string | null; refrao: boolean }

/**
 * As partes na ordem do arranjo: cada slide-pai DISTINTO conta uma vez, na 1a aparicao (as repeticoes nao ganham letra nova, entao as letras
 * nao mudam de sentido com o arranjo). Sem nenhum nome de parte de verdade (todos genericos e iguais, comum nas importadas: cada slide seria uma
 * "parte") as letras ficam desligadas. `ocupadas` = letras que uma acao (keypressActivate) ou um atalho posto a mao ja usa: a parte fica sem letra.
 */
export function partesDoArranjo(arranjo: ItemDoArranjo[], slides: { [id: string]: SlideDaParte | undefined }, ocupadas: Set<string> = new Set()): ParteDoArranjo[] {
    const vistos = new Set<string>()
    const partes: ParteDoArranjo[] = []
    arranjo.forEach((item, indice) => {
        // aparicao desativada nao conta (a letra iria a um slide desativado): vale a 1a aparicao ATIVA do pai
        if (item.type !== "parent" || vistos.has(item.id) || item.data?.disabled) return
        const s = slides[item.id]
        if (!s || s.group === null) return
        vistos.add(item.id)
        partes.push({ slideId: item.id, indice, nome: s.group || "", letra: null, refrao: ehRefrao(s) })
    })
    if (!temNomesDePartes(partes.map((p) => slides[p.slideId]))) return partes
    let n = 0
    partes.forEach((p) => {
        const letra = LETRAS_DAS_PARTES[n++]
        if (letra && !ocupadas.has(letra)) p.letra = letra
    })
    return partes
}

/** ha pelo menos um nome de parte de verdade (ou um grupo global diferente de verso) */
export function temNomesDePartes(slides: (SlideDaParte | undefined)[]): boolean {
    return slides.some((s) => !!s && ((s.globalGroup && s.globalGroup !== "verse") || !GENERICOS.has(semNumero(normalizarNome(s.group)))))
}

/** as posicoes do arranjo onde comeca um refrao (toda aparicao, inclusive as repeticoes do mesmo pai) */
export function indicesDosRefroes(arranjo: ItemDoArranjo[], slides: { [id: string]: SlideDaParte | undefined }): number[] {
    const r: number[] = []
    arranjo.forEach((item, i) => {
        if (item.type === "parent" && !item.data?.disabled && ehRefrao(slides[item.id])) r.push(i)
    })
    return r
}

/** Z: o proximo refrao depois da posicao atual; sem posicao (o show aberto nao e o do ar) ou sem refrao depois, o primeiro */
export function proximoRefrao(refroes: number[], atual: number | null): number | null {
    if (!refroes.length) return null
    if (atual === null) return refroes[0]
    return refroes.find((i) => i > atual) ?? refroes[0]
}

/** o indice do arranjo para o numero digitado (1 = primeiro). Fora do arranjo ou slide desativado: null */
export function indiceDoNumero(numero: number, arranjo: ItemDoArranjo[]): number | null {
    const i = numero - 1
    if (!Number.isInteger(i) || i < 0 || i >= arranjo.length) return null
    if (arranjo[i]?.data?.disabled) return null
    return i
}

/** as letras/digitos que ja tem dono: acoes com tecla (keypressActivate, comparacao em maiuscula) e atalhos postos a mao num slide */
export function teclasOcupadas(acoes: (string | undefined | null | unknown)[], arranjo: ItemDoArranjo[]): Set<string> {
    const s = new Set<string>()
    acoes.forEach((k) => {
        if (typeof k === "string" && k.trim()) s.add(k.trim().toUpperCase())
    })
    arranjo.forEach((item) => {
        const k = item.data?.actions?.slide_shortcut?.key
        if (typeof k === "string" && k.trim()) s.add(k.trim().toUpperCase())
    })
    return s
}

/** os selos de cada miniatura: a letra da parte (1o slide dela, so na 1a aparicao), o Z nos refroes e o atalho posto a mao */
export function selosDasMiniaturas(arranjo: ItemDoArranjo[], partes: ParteDoArranjo[], refroesComZ: boolean): { [indice: number]: string[] } {
    const selos: { [indice: number]: string[] } = {}
    const por = (i: number, t: string) => (selos[i] = [...(selos[i] || []), t])
    partes.forEach((p) => p.letra && por(p.indice, p.letra))
    if (refroesComZ) partes.filter((p) => p.refrao).forEach((p) => por(p.indice, TECLA_REFRAO))
    arranjo.forEach((item, i) => {
        const k = item.data?.actions?.slide_shortcut?.key
        if (typeof k === "string" && k.trim()) por(i, k.trim().toUpperCase())
    })
    return selos
}

// ---------------------------------------------------------------- F3: a tecla

export type TeclaMostrar = { tipo: "digito"; digito: string } | { tipo: "enter" } | { tipo: "parte"; n: number } | { tipo: "refrao" } | { tipo: "segurada" }
export type EventoDeTecla = { code?: string; key?: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; shiftKey?: boolean; repeat?: boolean }

/**
 * O que a tecla e para o Mostrar (null = nao e nossa: segue o caminho de sempre). `numeroPendente` = ha um numero digitado esperando o Enter
 * (sem ele, o Enter fica como esta). Shift + letra e inerte (nao herda o "Shift = parte anterior" dos grupos do FreeShow).
 */
export function teclaDoMostrar(e: EventoDeTecla, numeroPendente: boolean): TeclaMostrar | null {
    if (e.ctrlKey || e.altKey || e.metaKey) return null
    const code = e.code || ""
    const key = e.key || ""
    let t: TeclaMostrar | null = null
    // NumLock desligado: o Numpad chega como End/Home/setas (o teclado do telao de sempre): nao e numero
    if (/^(Digit|Numpad)[0-9]$/.test(code) && /^[0-9]$/.test(key) && !e.shiftKey) t = { tipo: "digito", digito: key }
    else if (key === "Enter" && numeroPendente && !e.shiftKey) t = { tipo: "enter" }
    else if (/^Key[A-Z]$/.test(code) && !e.shiftKey) {
        const letra = code.slice(3)
        const n = LETRAS_DAS_PARTES.indexOf(letra)
        if (n >= 0) t = { tipo: "parte", n }
        else if (letra === TECLA_REFRAO) t = { tipo: "refrao" }
    }
    if (t && e.repeat) return { tipo: "segurada" }
    return t
}

// ---------------------------------------------------------------- F3: o numero pendente

/**
 * Qualquer outra tecla (Esc, setas, Espaco, letras, F1-F5...) cancela o numero pendente, SEM deixar de fazer o que ela faz (o Esc continua
 * limpando o telao). So os digitos, o Enter e as teclas de modificador sozinhas (Shift, Ctrl, Alt...) nao cancelam.
 */
export function cancelaNumero(e: EventoDeTecla): boolean {
    const key = e.key || ""
    if (["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "NumLock", "Dead", "Unidentified"].includes(key)) return false
    if (!e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && (/^[0-9]$/.test(key) || key === "Enter")) return false
    return true
}

export const PRAZO_NUMERO_MS = 2000
export const DIGITOS_MAX = 3
export type NumeroPendente = { texto: string; ate: number } | null

export function vivo(n: NumeroPendente, agora: number): NumeroPendente {
    return n && n.ate > agora ? n : null
}
export function digitar(n: NumeroPendente, digito: string, agora: number): NumeroPendente {
    const atual = vivo(n, agora)?.texto || ""
    let texto = (atual + digito).replace(/^0+/, "")
    if (texto.length > DIGITOS_MAX) texto = texto.slice(-DIGITOS_MAX)
    if (!texto) return null
    return { texto, ate: agora + PRAZO_NUMERO_MS }
}
/** Enter: o numero (1 = primeiro) e o pendente some; sem numero vivo, null */
export function confirmar(n: NumeroPendente, agora: number): number | null {
    const v = vivo(n, agora)
    return v ? Number(v.texto) : null
}

// ---------------------------------------------------------------- F1: a folha "?" dos atalhos

export type LinhaDeAtalho = { teclas: string; faz: string }

/** A folha do "?": montada da mesma tabela que o codigo usa (letras das partes, Z, numero + Enter), sem as teclas que uma acao ocupa. */
export function folhaDeAtalhos(ocupadas: Set<string>): LinhaDeAtalho[] {
    const letras = LETRAS_DAS_PARTES.filter((l) => !ocupadas.has(l))
    const digitosLivres = !"0123456789".split("").some((d) => ocupadas.has(d))
    const linhas: LinhaDeAtalho[] = [
        { teclas: "Clique", faz: "põe o slide no ar" },
        { teclas: "→  ←  Espaço  PgDn  PgUp", faz: "próximo / anterior" },
        { teclas: "Esc", faz: "limpa o telão (com uma janelinha aberta, o primeiro só fecha ela)" },
        { teclas: "F1  F2  F3  F4", faz: "limpa fundo / letra / sobreposições / áudio" },
        { teclas: "F6", faz: "limpa para o logo" }
    ]
    if (digitosLivres) linhas.push({ teclas: "número + Enter", faz: "vai ao slide com esse número (some sozinho em 2 s; o NumLock tem que estar ligado)" })
    if (letras.length) linhas.push({ teclas: letras.join(" "), faz: "1ª, 2ª, 3ª… parte da música (o selo aparece na miniatura)" })
    if (!ocupadas.has(TECLA_REFRAO)) linhas.push({ teclas: TECLA_REFRAO, faz: "próximo refrão" })
    linhas.push({ teclas: "Atalho do slide", faz: "o atalho posto à mão num slide e as ações com tecla vencem as letras" })
    return linhas
}

// ---------------------------------------------------------------- F2: o modo "So texto"

export type SlideDaVista = SlideDaParte & { color?: string | null }
export type LinhaDaVista = { indice: number; numero: number; slideId: string; desativado: boolean; pai: boolean }
export type Faixa = { indice: number; slideId: string; nome: string; cor: string | null; linhas: LinhaDaVista[] }

/**
 * As faixas do modo "So texto" (nome e cor da parte a esquerda): cada aparicao de um pai no arranjo abre uma faixa com ele e os filhos, na ordem do
 * arranjo (parte repetida aparece de novo). O nome segue o FreeShow: pais DISTINTOS com o mesmo nome ganham " 1", " 2" (o mesmo pai repetido
 * fica com o mesmo nome). O numero de cada slide e a posicao no arranjo + 1 (filhos e desativados contam), o mesmo da miniatura.
 */
export function faixasDoArranjo(arranjo: ItemDoArranjo[], slides: { [id: string]: SlideDaVista | undefined }, numerar = true): Faixa[] {
    const nomeBase = (id: string) => slides[id]?.group || "—"
    const distintos: string[] = []
    arranjo.forEach((item) => item.type === "parent" && !distintos.includes(item.id) && distintos.push(item.id))
    const nomes: { [id: string]: string } = {}
    const contagem: { [nome: string]: number } = {}
    distintos.forEach((id) => {
        const base = nomeBase(id)
        const total = distintos.filter((d) => nomeBase(d) === base).length
        contagem[base] = (contagem[base] || 0) + 1
        nomes[id] = numerar && total > 1 ? `${base} ${contagem[base]}` : base
    })
    const faixas: Faixa[] = []
    arranjo.forEach((item, indice) => {
        const linha: LinhaDaVista = { indice, numero: indice + 1, slideId: item.id, desativado: !!item.data?.disabled, pai: item.type === "parent" }
        if (item.type === "parent" || !faixas.length) {
            const paiId = item.type === "parent" ? item.id : item.parent?.id || item.id
            faixas.push({ indice, slideId: paiId, nome: nomes[paiId] || nomeBase(paiId), cor: slides[paiId]?.color || null, linhas: [linha] })
        } else faixas[faixas.length - 1].linhas.push(linha)
    })
    return faixas
}

// ---------------------------------------------------------------- G4: a lista do "So texto" rola sozinha

export const MARGEM_ROLAGEM = 12

/**
 * Leva G (G4): o `scrollTop` que traz o paragrafo no ar a vista DENTRO da lista (que e o proprio rolador), ou null se ele ja esta inteiro
 * na faixa visivel. `topo` = posicao do paragrafo no conteudo da lista; `vistaTopo`/`vistaAltura` = a faixa visivel (scrollTop e clientHeight).
 * Maior que a faixa: alinha o topo. Nunca negativo.
 */
export function rolagemPara(topo: number, altura: number, vistaTopo: number, vistaAltura: number, margem = MARGEM_ROLAGEM): number | null {
    const fim = topo + altura
    if (topo >= vistaTopo && fim <= vistaTopo + vistaAltura) return null
    if (topo < vistaTopo || altura + margem * 2 > vistaAltura) return Math.max(0, topo - margem)
    return Math.max(0, fim - vistaAltura + margem)
}
