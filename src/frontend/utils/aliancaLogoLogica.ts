// "Limpar para logo" (botao Logo na faixa de camadas + F6, leva 31): a conta PURA. So tipos e funcoes, sem store, sem efeito de topo.
// Quem le stores, pergunta ao disco e manda ao ar e aliancaLogo.ts (so a janela principal o importa). A arte mora em <pasta de dados>/Logo
// (logo.json + a copia), gravada pelo processo principal (src/electron/data/aliancaLogoArquivoLogica.ts): nada aqui passa por `special`.

/** so imagem (decisao do dono). A MESMA lista do Electron (aliancaLogoArquivoLogica.ts); a guarda confere que as duas sao iguais */
export const EXTENSOES_DO_LOGO = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"] as const

export type Logo = { caminho: string; nome: string }
export type EstadoLogo = { fase: "carregando" } | { fase: "sem" } | { fase: "pronto"; logo: Logo } | { fase: "sumido"; logo: Logo; motivo?: string } | { fase: "ilegivel"; logo: Logo; motivo: string } | { fase: "invalido"; motivo: string }

export type Aviso = { texto: string; nivel: "info" | "aviso" | "erro"; chave: string }

export const CHAVE_INVALIDO = "logo-invalido"
export const CHAVE_CARREGANDO = "logo-carregando"
export const CHAVE_SEM = "logo-sem"
export const CHAVE_F6 = "logo-f6"
export const CHAVE_LENTO = "logo-lento"
export const chaveIlegivel = (caminho: string) => "logo-ilegivel:" + caminho

/** teto da pergunta ao disco (e da decodificacao) no F6; na partida e na escolha o teto e maior */
export const TETO_F6_MS = 1500
export const TETO_CARGA_MS = 10000
/** imagem maior que isso (largura x altura) e recusada na escolha: decodificar no F6 passaria do teto de 1,5 s (revisao I3). SVG nao conta */
export const LIMITE_PIXELS = 16_000_000

const extensaoDe = (caminho: string): string => {
    const nome = String(caminho || "")
        .split(/[\\/]/)
        .pop() as string
    const i = nome.lastIndexOf(".")
    return i > 0 ? nome.slice(i + 1).toLowerCase() : ""
}

export function extensaoAceita(caminho: string): boolean {
    return (EXTENSOES_DO_LOGO as readonly string[]).includes(extensaoDe(caminho))
}

export const ehSvg = (caminho: string): boolean => extensaoDe(caminho) === "svg"

/**
 * o que a decodificacao disse. SVG so com viewBox (sem width/height, comum em logo) pode vir com tamanho natural 0 e mesmo assim desenhar:
 * para SVG basta o decode() ter dado certo (A11); para as outras, tamanho > 0.
 */
/** a escolha recusa imagem grande demais (revisao I3): o F6 decodifica a arte de novo e tem de caber no teto */
export function grandeDemais(e: { largura: number; altura: number; svg: boolean }): boolean {
    if (e.svg) return false
    return e.largura * e.altura > LIMITE_PIXELS
}

export function decodificacaoOk(e: { largura: number; altura: number; svg: boolean }): boolean {
    if (e.svg) return true
    return e.largura > 0 && e.altura > 0
}

/** o fundo que vai ao ar. `fit: "contain"` vence o do estilo (a arte nunca e cortada); `aliancaLogo` e a marca que o output.ts procura */
export function fundoDoLogo(l: Logo) {
    return { path: l.caminho, name: l.nome, type: "image", fit: "contain", ignoreLayer: false, aliancaLogo: true }
}

export function ehLogo(fundo: unknown): boolean {
    return !!fundo && typeof fundo === "object" && (fundo as any).aliancaLogo === true
}

/** as camadas da saida, com a MESMA regra do Output.svelte (estilo da saida; sem estilo ou sem `layers` = as 3 camadas padrao) */
const CAMADAS_PADRAO = ["background", "slide", "overlays"]
function camadasDaSaida(output: any, styles: Record<string, any>): string[] {
    const estilo = output?.style ? styles?.[output.style] : null
    return Array.isArray(estilo?.layers) ? estilo.layers : CAMADAS_PADRAO
}

/**
 * revisao I2: alguma das saidas `ids` desenha a camada Fundo? Se nenhuma desenha, o F6 tiraria a letra e deixaria o telao preto sem
 * mostrar o logo; entao ele avisa e nao muda nada. Se so algumas desenham, segue (a saida sem Fundo fica sem logo, como hoje).
 */
export function algumaSaidaMostraFundo(outputs: Record<string, any>, styles: Record<string, any>, ids: string[]): boolean {
    return ids.some((id) => camadasDaSaida(outputs?.[id], styles).includes("background"))
}

/** resumo curto (hash) de um texto: a assinatura nao carrega o conteudo inteiro do slide */
function resumo(texto: string): string {
    let h = 5381
    for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0
    return (h >>> 0).toString(36) + ":" + texto.length
}

/**
 * ids das saidas normais ativas, sem efeito colateral (o getAllActiveOutputIds pode ligar uma saida): para o `$:` do botao. Sem nenhuma
 * ativa, a 1a saida normal por nome (A-Z, numeros em ordem), que e a que o getAllActiveOutputIds liga e usa no clique (revisao M4)
 */
export function idsAtivos(outputs: Record<string, any>): string[] {
    const normais = Object.entries(outputs || {}).filter(([, o]) => o && o.enabled && !o.stageOutput)
    const ativas = normais
        .filter(([, o]) => o.active)
        .map(([id]) => id)
        .sort()
    if (ativas.length || !normais.length) return ativas
    const primeira = normais.filter(([, o]) => typeof o.name === "string").sort(([, a], [, b]) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }))[0]
    return primeira ? [primeira[0]] : []
}

/**
 * o que esta no ar nas saidas `ids`, numa string: slide por id|layout|index|line|revealCount|resumo do tempItems (A7: avancar uma linha e mudar a tela;
 * projectIndex e foto nao contam), fundo por path||id, sobreposicoes e efeitos ordenados. Saida fora de `ids` nao conta.
 */
export function assinaturaDoAr(outputs: Record<string, any>, ids: string[]): string {
    return [...ids]
        .sort()
        .map((id) => {
            const out = outputs?.[id]?.out || {}
            const s = out.slide
            // revisao I1: o slide "temp" (Biblia, texto solto) nao tem layout nem index; o que muda de um versiculo para outro e o tempItems
            const conteudo = s && s.tempItems !== undefined ? resumo(JSON.stringify([s.tempItems, s.attributionString ?? ""])) : ""
            const slide = s ? [s.id, s.layout, s.index, s.line, s.revealCount, conteudo].map((v) => (v === undefined || v === null ? "" : String(v))).join("|") : ""
            const b = out.background
            const fundo = b ? String(b.path || b.id || "") : ""
            const sobre = Array.isArray(out.overlays) ? [...out.overlays].map(String).sort().join(",") : ""
            const efeitos = Array.isArray(out.effects) ? [...out.effects].map(String).sort().join(",") : ""
            return [id, slide, fundo, sobre, efeitos].join("\u0001")
        })
        .join("\u0002")
}

/**
 * so o logo no ar: TODAS as saidas `ids` com o fundo de logo (e, com `caminho`, com ESTA arte: A6), sem slide, sem efeito, so sobreposicoes
 * travadas. E a mesma regra para o botao aceso e para o clique "nada" (A5).
 */
export function soLogoNoAr(outputs: Record<string, any>, ids: string[], overlays: Record<string, { locked?: boolean }>, caminho = ""): boolean {
    if (!ids.length) return false
    return ids.every((id) => {
        const out = outputs?.[id]?.out
        if (!out || !ehLogo(out.background)) return false
        if (caminho && out.background.path !== caminho) return false
        if (out.slide) return false
        if (Array.isArray(out.effects) && out.effects.length) return false
        const soltas = Array.isArray(out.overlays) ? out.overlays.filter((o: string) => !overlays?.[o]?.locked) : []
        return !soltas.length
    })
}

export function algumLogoNoAr(outputs: Record<string, any>, ids: string[]): boolean {
    return ids.some((id) => ehLogo(outputs?.[id]?.out?.background))
}

// ---------------------------------------------------------------- textos

export const textoSemLogo = (): string => "Nenhum logo escolhido. Escolha a arte em Configurações › Preferências. O telão não mudou; o Esc deixa preto."
export const textoCarregando = (): string => "O logo ainda está carregando. O telão não mudou; o Esc deixa preto."
export const textoIlegivel = (l: Logo, motivo: string): string => `O logo não abre no programa (${motivo}): ${l.caminho}. O telão não mudou; o Esc deixa preto. Escolha a arte de novo em Configurações › Preferências.`
export const textoInvalido = (erro: string): string => `O registro do logo está com problema (${erro}). O F6 não muda o telão; escolha a arte de novo em Configurações › Preferências.`
export const textoDiscoDemorou = (): string => "O logo não entrou: o disco demorou. O telão ficou como estava; o Esc deixa preto."
export const textoImagemDemorou = (): string => "O logo não entrou: a imagem demorou para abrir (arte grande demais?). O telão ficou como estava; o Esc deixa preto. Se repetir, escolha uma arte menor em Configurações › Preferências."
export const textoSemFundo = (): string => "O logo não entrou: nenhuma saída ativa mostra a camada Fundo no Visual atual. O telão não mudou; o Esc deixa preto."
export const textoGrandeDemais = (largura: number, altura: number): string => `Esta imagem é grande demais para o logo (${largura} × ${altura}; o limite é ${LIMITE_PIXELS / 1_000_000} megapixels): o F6 não conseguiria abri-la a tempo. Diminua a arte e escolha de novo. Nada mudou.`
export const textoTelaMudou = (): string => "O logo não entrou: a tela mudou enquanto o disco respondia. O telão ficou como estava."
export const textoCargaLenta = (l: Logo): string => `O disco demorou para responder sobre o logo (${l.caminho}). O F6 confere de novo na hora.`

// ---------------------------------------------------------------- decisoes

export function decidirAntes(e: { estado: EstadoLogo; soLogo: boolean }): { acao: "nada" } | { acao: "avisar"; aviso: Aviso } | { acao: "conferir"; logo: Logo } {
    const s = e.estado
    if (s.fase === "carregando") return { acao: "avisar", aviso: { texto: textoCarregando(), nivel: "aviso", chave: CHAVE_CARREGANDO } }
    if (s.fase === "sem") return { acao: "avisar", aviso: { texto: textoSemLogo(), nivel: "aviso", chave: CHAVE_SEM } }
    if (s.fase === "ilegivel") return { acao: "avisar", aviso: { texto: textoIlegivel(s.logo, s.motivo), nivel: "aviso", chave: chaveIlegivel(s.logo.caminho) } }
    if (s.fase === "invalido") return { acao: "avisar", aviso: { texto: textoInvalido(s.motivo), nivel: "erro", chave: CHAVE_INVALIDO } }
    if (s.fase === "pronto" && e.soLogo) return { acao: "nada" }
    return { acao: "conferir", logo: s.logo }
}

/** "lento-abrir": o disco respondeu que o arquivo existe, mas a decodificacao passou do teto (revisao I3: mensagem propria) */
export type RespostaDoDisco = "ao-ar" | "offline" | "ilegivel" | "tempo" | "lento-abrir"

/** ordem das guardas: tempo > lento-abrir > offline > ilegivel > travada > assinatura */
export function decidirDepois(e: { resposta: RespostaDoDisco; travada: boolean; assinaturaAntes: string; assinaturaAgora: string }): { acao: "nada" } | { acao: "avisar"; aviso: Aviso } | { acao: "sumido" } | { acao: "ilegivel" } | { acao: "mostrar" } {
    if (e.resposta === "tempo") return { acao: "avisar", aviso: { texto: textoDiscoDemorou(), nivel: "aviso", chave: CHAVE_F6 } }
    if (e.resposta === "lento-abrir") return { acao: "avisar", aviso: { texto: textoImagemDemorou(), nivel: "aviso", chave: CHAVE_F6 } }
    if (e.resposta === "offline") return { acao: "sumido" }
    if (e.resposta === "ilegivel") return { acao: "ilegivel" }
    if (e.travada) return { acao: "nada" }
    if (e.assinaturaAntes !== e.assinaturaAgora) return { acao: "avisar", aviso: { texto: textoTelaMudou(), nivel: "aviso", chave: CHAVE_F6 } }
    return { acao: "mostrar" }
}

export type BotaoLogo = { desabilitada: boolean; aceso: boolean; marca: "pronto" | "pendente" | "problema"; rotulo: string }

/** `logoNoAr` = soLogoNoAr com o caminho da arte atual (a mesma regra do clique, A5/A6) */
export function estadoDoBotaoLogo(e: { travada: boolean; estado: EstadoLogo; offline: boolean; logoNoAr: boolean }): BotaoLogo {
    const s = e.estado
    if (e.travada) return { desabilitada: true, aceso: false, marca: "pronto", rotulo: "Telão congelado" }
    if (s.fase === "carregando") return { desabilitada: false, aceso: false, marca: "pendente", rotulo: "Logo carregando… · F6" }
    if (s.fase === "sem") return { desabilitada: false, aceso: false, marca: "pendente", rotulo: "Sem logo: escolha a arte em Configurações › Preferências" }
    if (s.fase === "invalido") return { desabilitada: false, aceso: false, marca: "problema", rotulo: `Logo com problema (${s.motivo}) · escolha a arte de novo em Configurações › Preferências` }
    if (s.fase === "ilegivel") return { desabilitada: false, aceso: false, marca: "problema", rotulo: `O logo não abre (${s.motivo}): ${s.logo.caminho}` }
    if (s.fase === "sumido" && s.motivo && !e.offline) return { desabilitada: false, aceso: false, marca: "problema", rotulo: `Logo sem resposta do disco (${s.motivo}): ${s.logo.caminho} · F6 confere de novo` }
    if (s.fase === "sumido" || e.offline) return { desabilitada: false, aceso: false, marca: "problema", rotulo: `Logo não encontrado: ${s.logo.caminho} · F6 confere de novo` }
    if (e.logoNoAr) return { desabilitada: false, aceso: true, marca: "pronto", rotulo: "Logo no ar · F6" }
    return { desabilitada: false, aceso: false, marca: "pronto", rotulo: "Limpar para logo · F6" }
}
