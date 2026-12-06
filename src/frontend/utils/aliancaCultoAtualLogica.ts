// Leva E (E4, culto de 6/dez): olhando um culto anterior no roteiro, o botao direito num item oferece "Mostrar na biblioteca" e
// "Adicionar no culto atual". So a CONTA, sem store nem componente (os efeitos estao em aliancaCultoAtual.ts).
//
// "Culto atual" (decisao do Andre, 6/dez): (1) o projeto do culto seguido do Sirvo, se houver e for de hoje; (2) senao, o culto de hoje cuja hora
// e a mais proxima de agora (o primeiro com hora >= agora; se todos ja passaram, o ultimo de hoje); (3) sem culto hoje, nao ha culto atual e o
// "Adicionar no culto atual" nao aparece.

export type CandidatoAoCultoAtual = {
    id: string
    /** "AAAA-MM-DD" do culto (cultoDoProjeto); null = nao e culto de agenda */
    cultoId: string | null
    /** "10h", "19h30" (horaDoNomeDoProjeto); "" = o nome nao leva hora (dia com um culto so) */
    hora: string
    /** o eventId do Sirvo ligado ao projeto, se houver */
    eventId?: string | null
}

/** "19h30" -> 1170; "10h" -> 600; "" ou torto -> null */
export function horaEmMinutos(hora: string | null | undefined): number | null {
    const m = /^([01]?\d|2[0-3])h([0-5]\d)?$/.exec(String(hora ?? "").trim())
    return m ? Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0) : null
}

/**
 * O projeto do culto atual, ou null. `agoraMin` = minutos desde a meia-noite. Culto de hoje sem hora no nome conta como o comeco do dia (so e
 * escolhido quando todos ja passaram e ele e o ultimo, ou quando e o unico). Empate de hora: a ordem de entrada.
 */
export function escolherCultoAtual(e: { candidatos: CandidatoAoCultoAtual[]; hoje: string; agoraMin: number; eventIdSeguido: string | null }): string | null {
    const deHoje = e.candidatos.filter((c) => !!c.cultoId && c.cultoId === e.hoje)
    if (e.eventIdSeguido) {
        const doSirvo = deHoje.find((c) => c.eventId === e.eventIdSeguido)
        if (doSirvo) return doSirvo.id
    }
    if (!deHoje.length) return null
    if (deHoje.length === 1) return deHoje[0].id
    const ordem = deHoje.map((c, i) => ({ c, i, min: horaEmMinutos(c.hora) ?? -1 })).sort((a, b) => a.min - b.min || a.i - b.i)
    const proximo = ordem.find((o) => o.min >= e.agoraMin)
    return (proximo || ordem[ordem.length - 1]).c.id
}

// ---------------------------------------------------------------- bloco de mesmo nome

export type ItemDoRoteiro = { id: string; type?: string; name?: string; data?: any; [k: string]: any }

/** minusculas, sem acento, espacos colapsados */
export function nomeComparavel(nome: string | null | undefined): string {
    return String(nome ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim()
}

const PREFIXO_LAPIDE = "sirvo_x_"
const ID_RODAPE = "sirvo_fim"
/** a linha que e section mas nao abre bloco (o aviso de musica do Sirvo) e decidida por quem chama (`ehLinha`) */
const abreBloco = (it: ItemDoRoteiro | null | undefined, ehLinha: (it: ItemDoRoteiro) => boolean) => !!it && it.type === "section" && !ehLinha(it)

/** o nome do bloco em que o item `indice` esta (o cabecalho mais proximo acima dele); null = antes de qualquer bloco */
export function blocoDoItem(lista: ItemDoRoteiro[], indice: number, ehLinha: (it: ItemDoRoteiro) => boolean = () => false): string | null {
    for (let i = Math.min(indice, lista.length) - 1; i >= 0; i--) if (abreBloco(lista[i], ehLinha)) return lista[i].name || ""
    return null
}

/**
 * Onde o item entra no culto atual: no FIM do bloco de mesmo nome (sem acento/maiusculas; o primeiro que bater; lapides `sirvo_x_` e o rodape
 * "Fora do roteiro" nunca contam como bloco de destino). Sem bloco igual: no fim do roteiro, mas ANTES do rodape "Fora do roteiro".
 */
export function posicaoNoCulto(lista: ItemDoRoteiro[], nomeDoBloco: string | null, ehLinha: (it: ItemDoRoteiro) => boolean = () => false): { indice: number; bloco: string | null } {
    const alvo = nomeComparavel(nomeDoBloco)
    const rodape = lista.findIndex((it) => it?.type === "section" && it.id === ID_RODAPE)
    const fimDoRoteiro = rodape >= 0 ? rodape : lista.length
    if (alvo) {
        const cab = lista.findIndex((it) => abreBloco(it, ehLinha) && it.id !== ID_RODAPE && !String(it.id).startsWith(PREFIXO_LAPIDE) && nomeComparavel(it.name) === alvo)
        if (cab >= 0) {
            let fim = cab + 1
            while (fim < lista.length && !abreBloco(lista[fim], ehLinha)) fim++
            return { indice: fim, bloco: lista[cab].name || "" }
        }
    }
    return { indice: fimDoRoteiro, bloco: null }
}

/** a copia que entra no culto atual: sem as marcas do Sirvo (material de musica e `data.sirvo`), nada compartilhado com o original */
export function copiaDoItem(item: ItemDoRoteiro): ItemDoRoteiro {
    const c: ItemDoRoteiro = JSON.parse(JSON.stringify(item))
    if (c.data && typeof c.data === "object") {
        const { sirvoMusica: _m, sirvoFalta: _f, sirvo: _s, ...resto } = c.data
        if (Object.keys(resto).length) c.data = resto
        else delete c.data
    }
    return c
}

/** o aviso curto depois de adicionar */
export function avisoDeAdicionado(bloco: string | null): string {
    return (bloco ? `Adicionado em ${bloco}` : "Adicionado no fim do roteiro") + " do culto atual · Ctrl+Z desfaz"
}

// ---------------------------------------------------------------- o ponteiro do que esta no ar

/**
 * O culto atual pode estar no ar sem estar aberto (o operador olha o anterior). `projectIndex` nao guarda de qual projeto o slide veio, e o
 * reapontamento de sempre (aliancaPonteiros) so cuida do projeto ABERTO: inserir antes da posicao no ar deixaria o "proximo" pulando um item.
 * Devolve a posicao nova do ponteiro depois de inserir em `k`, ou null (nao mexe). So mexe quando o item no ar e mesmo do culto atual (o id bate
 * na lista dele) e NAO bate tambem no culto aberto (ai nao da para saber de qual veio: nao mexe).
 */
export function ponteiroDepoisDeInserir(p: { index?: number | null; id?: string | null } | null | undefined, k: number, idsDoAtual: string[], idsDoAberto: string[]): number | null {
    if (!p || typeof p.index !== "number" || !p.id) return null
    const i = p.index
    if (idsDoAtual[i] !== p.id) return null
    if (idsDoAberto[i] === p.id) return null
    return i >= k ? i + 1 : null
}

// ---------------------------------------------------------------- mostrar na biblioteca

/** o tipo do item do roteiro para o "Mostrar na biblioteca": musica/apresentacao, midia (video/imagem) ou nada */
export function tipoNaBiblioteca(tipo: string | null | undefined): "show" | "midia" | null {
    const t = tipo || "show"
    if (t === "show") return "show"
    if (t === "video" || t === "image") return "midia"
    return null
}

/**
 * O sufixo do layout do menu do item no roteiro (aliancaMenusBibliotecaLayouts): "" = o menu de sempre (o culto aberto e o atual, ou o item nao
 * tem os itens novos); "_outro" = ha culto atual e o aberto nao e ele; "_biblioteca" = nao ha culto hoje (so "Mostrar na biblioteca", em musica
 * e midia).
 */
export function sufixoDoMenu(e: { contexto: string | undefined; aberto: string | null; atual: string | null; contextos: string[] }): "" | "_outro" | "_biblioteca" {
    const c = e.contexto || "show"
    if (!e.aberto || e.aberto === e.atual || !e.contextos.includes(c)) return ""
    if (e.atual) return "_outro"
    return c === "show" || c === "media" ? "_biblioteca" : ""
}
