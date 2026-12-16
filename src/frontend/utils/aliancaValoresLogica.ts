// Valores dinamicos, leva 41 (aprovo André 16/dez, VALORES-mockup.html): o catalogo COMPLETO em portugues, numa lista com abas.
// Substitui a grade do FreeShow e o link "Todos os codigos (avancado)": tudo o que o FreeShow oferece esta aqui com nome claro.
// Conta pura (sem stores): a janela (AliancaValoresDinamicos.svelte) passa o contexto. A guarda em aliancaValoresLogica.test.ts
// le os codigos do FreeShow em showActions.ts e falha se aparecer um que este catalogo nao lista.

import { idDoCronometro } from "./aliancaTextoLigadoLogica"

export type Valor = {
    id: string
    rotulo: string
    /** o que entra na caixa */
    codigo: string
    /** para a previa quando o valor agora esta vazio */
    exemplo?: string
}
export type GrupoDeValores = { id: string; rotulo: string; fechadoDeInicio?: boolean; dica?: string; valores: Valor[] }

export type ContextoDosValores = {
    /** o editor esta num modelo de Biblia (so ai os valores de Biblia tem de onde vir) */
    emModeloDeBiblia: boolean
    /** o editor esta num modelo da Lista (ou na Apresentacao da Lista): so ai {lista_*} vira valor; a Lista vai para o topo */
    emModeloDaLista?: boolean
    cronometros?: string[]
    /** ids de getVariablesIds(true) e o nome de cada variavel pelo id do nome */
    variaveis?: { ids: string[]; nomes: { [nomeId: string]: string } }
    /** chaves de getCustomMetadata() */
    metadados?: string[]
    rss?: string[]
    /** os campos que a Lista mais recente trouxe (fichasDosCampos) */
    camposDaLista?: { campo: string; arquivo: boolean }[]
}

const v = (codigo: string, rotulo: string, exemplo = ""): Valor => ({ id: codigo, rotulo, codigo, ...(exemplo ? { exemplo } : {}) })

/** os codigos do FreeShow que ficam fora DE PROPOSITO (obsoletos: o FreeShow tambem nao lista; continuam funcionando nas caixas antigas) */
export const OBSOLETOS = ["show_name_next", "project_section_next", "project_section_time_next", "slide_group_next", "slide_group_next_color", "slide_notes_next", "slide_text_previous", "slide_text_current", "slide_text_next"]

const SLIDE: GrupoDeValores = {
    id: "slide",
    rotulo: "Slide e música",
    valores: [
        v("{show_name}", "Nome da música ou apresentação"),
        v("{show_name+1}", "Nome do próximo item do culto"),
        v("{slide_text}", "Texto do slide atual"),
        v("{slide_text+1}", "Texto do próximo slide"),
        v("{slide_text-1}", "Texto do slide anterior"),
        v("{slide_group}", "Grupo (Verso, Refrão…)", "Refrão"),
        v("{slide_group+1}", "Próximo grupo", "Verso 2"),
        v("{slide_group_upcoming}", "Próximo grupo diferente deste", "Ponte"),
        v("{slide_group_color}", "Cor do grupo"),
        v("{slide_group_upcoming_color}", "Cor do próximo grupo diferente"),
        v("{slide_group_text}", "Texto do grupo inteiro"),
        v("{show_text_full}", "Texto da música inteira"),
        v("{slide_number}", "Número do slide"),
        v("{layout_slides}", "Quantos slides tem"),
        v("{slide_notes}", "Anotações do slide"),
        v("{slide_notes+1}", "Anotações do próximo slide"),
        v("{layout_notes}", "Anotações da apresentação")
    ]
}

const BIBLIA: GrupoDeValores = {
    id: "biblia",
    rotulo: "Bíblia",
    valores: [
        v("{scripture_number} {scripture_text}", "Versículo (com número)", "16 Porque Deus amou o mundo…"),
        v("{scripture_text}", "Versículo (só o texto)", "Porque Deus amou o mundo…"),
        v("{scripture_number}", "Número do versículo (só junto do versículo)", "16"),
        v("{scripture_reference}", "Referência", "João 3:16"),
        v("{scripture_reference_full}", "Referência completa (todos os slides)", "João 3:16-18"),
        v("{scripture_reference_last}", "Referência só no último slide", "João 3:16-18"),
        v("{scripture_book}", "Livro", "João"),
        v("{scripture_book_abbr}", "Livro abreviado", "Jo"),
        v("{scripture_chapter}", "Capítulo", "3"),
        v("{scripture_verses}", "Versículos", "16-18"),
        v("{scripture_name}", "Versão", "ARA"),
        v("{scripture_red_jesus}", "Palavras de Jesus em vermelho (só junto do versículo)")
    ]
}

const HORA: GrupoDeValores = {
    id: "hora",
    rotulo: "Data e hora",
    valores: [v("{time_hours}:{time_minutes}", "Hora (19:30)"), v("{time_hours}:{time_minutes}:{time_seconds}", "Hora com segundos (19:30:05)"), v("{time_date}/{time_month}/{time_year}", "Data (16/12/2026)"), v("{time_str_day}", "Dia da semana"), v("{time_date}", "Dia"), v("{time_month}", "Mês (número)"), v("{time_str_month}", "Mês por extenso"), v("{time_year}", "Ano"), v("{time_hours}", "Horas"), v("{time_minutes}", "Minutos"), v("{time_seconds}", "Segundos")]
}

const CULTO: GrupoDeValores = {
    id: "culto",
    rotulo: "Culto (roteiro)",
    valores: [v("{project_section}", "Parte atual do culto", "Louvor"), v("{project_section+1}", "Próxima parte do culto", "Batismo"), v("{project_section_time}", "Horário da parte atual", "20:00"), v("{project_section_time+1}", "Horário da próxima parte", "20:30"), v("{project_section_time_until_next}", "Quanto falta para a próxima parte", "08:56")]
}

const MIDIA: GrupoDeValores = {
    id: "midia",
    rotulo: "Vídeo e áudio",
    valores: [
        v("{video_time}", "Vídeo: tempo passado"),
        v("{video_countdown}", "Vídeo: tempo que falta"),
        v("{video_duration}", "Vídeo: duração"),
        v("{audio_title}", "Áudio: música tocando"),
        v("{audio_artist}", "Áudio: artista"),
        v("{audio_album}", "Áudio: álbum"),
        v("{audio_subtitle}", "Áudio: subtítulo"),
        v("{audio_genre}", "Áudio: gênero"),
        v("{audio_year}", "Áudio: ano"),
        v("{audio_time}", "Áudio: tempo passado"),
        v("{audio_countdown}", "Áudio: tempo que falta"),
        v("{audio_duration}", "Áudio: duração"),
        v("{audio_volume}", "Áudio: volume")
    ]
}

const EXIF: GrupoDeValores = {
    id: "exif",
    rotulo: "Foto da câmera (EXIF)",
    fechadoDeInicio: true,
    dica: "Dados gravados pela câmera na imagem de fundo.",
    valores: [
        v("{exif_datetime}", "Data da foto"),
        v("{exif_device}", "Câmera"),
        v("{exif_lens}", "Lente"),
        v("{exif_lensmodel}", "Modelo da lente"),
        v("{exif_aperture}", "Abertura"),
        v("{exif_fnumber}", "Número f"),
        v("{exif_shutterspeed}", "Velocidade do obturador"),
        v("{exif_exposure}", "Exposição"),
        v("{exif_iso}", "ISO"),
        v("{exif_focallength}", "Distância focal"),
        v("{exif_flash}", "Flash"),
        v("{exif_brightness}", "Brilho"),
        v("{exif_lightsource}", "Fonte de luz"),
        v("{exif_gps}", "GPS"),
        v("{exif_software}", "Programa"),
        v("{exif_interopoffset}", "Interop offset")
    ]
}

const INTERACAO: GrupoDeValores = {
    id: "interacao",
    rotulo: "Interação (votação)",
    fechadoDeInicio: true,
    valores: [v("{interaction_question}", "Pergunta"), v("{interaction_input_options}", "Opções"), v("{interaction_option_percentages}", "Porcentagem de cada opção"), v("{interaction_answer}", "Resposta certa"), v("{interaction_players}", "Participantes"), v("{interaction_players_count}", "Quantos participantes"), v("{interaction_player_answers}", "Respostas"), v("{interaction_player_answer_latest}", "Última resposta"), v("{interaction_leaderboard}", "Placar"), v("{interaction_time}", "Tempo")]
}

const FIXOS_DA_LISTA = [
    { campo: "foto", arquivo: true, rotulo: "Foto" },
    { campo: "nome", arquivo: false, rotulo: "Nome" },
    { campo: "extra", arquivo: false, rotulo: "Informação secundária" }
]

const rotuloDoCampo = (campo: string) => campo.charAt(0).toUpperCase() + campo.slice(1).replace(/_/g, " ")

function grupoDaLista(campos: { campo: string; arquivo: boolean }[]): GrupoDeValores {
    const valores: Valor[] = FIXOS_DA_LISTA.map((f) => v(`{lista_${f.campo}}`, f.rotulo))
    const vistos = new Set(FIXOS_DA_LISTA.map((f) => f.campo))
    for (const c of campos) {
        if (!c?.campo || vistos.has(c.campo) || !/^[a-z0-9_]+$/i.test(c.campo)) continue
        vistos.add(c.campo)
        valores.push(v(`{lista_${c.campo}}`, rotuloDoCampo(c.campo) + (c.arquivo ? " (arquivo)" : "")))
    }
    return {
        id: "lista",
        rotulo: "Lista do Sirvo",
        dica: "Só viram valor nos modelos da Lista (categoria “Modelos da Lista”). Uma caixa só com um campo de arquivo (como a foto) vira imagem. Campo novo que o Sirvo mandar aparece aqui sozinho.",
        valores
    }
}

const NOMES_DOS_METADADOS: { [k: string]: string } = { number: "Número", title: "Título", artist: "Artista", author: "Autor", composer: "Compositor", publisher: "Editora", copyright: "Direitos (copyright)", CCLI: "CCLI", year: "Ano", key: "Tom" }

function rotuloDaVariavel(id: string, nomes: { [nomeId: string]: string }): string {
    if (id.startsWith("variable_set_")) {
        const n = id.slice(13)
        return `${nomes[n] || n} (nome do conjunto sorteado)`
    }
    const semCifrao = id.replace(/^\$/, "")
    if (nomes[semCifrao]) return nomes[semCifrao]
    if (semCifrao.endsWith("_history") && nomes[semCifrao.slice(0, -8)]) return `${nomes[semCifrao.slice(0, -8)]} (números já sorteados)`
    const i = semCifrao.indexOf("__")
    if (i > 0 && nomes[semCifrao.slice(0, i)]) return `${nomes[semCifrao.slice(0, i)]} · ${semCifrao.slice(i + 2).replace(/_/g, " ")}`
    return semCifrao
}

/** o catalogo inteiro, na ordem das abas */
export function catalogoDeValores(c: ContextoDosValores): GrupoDeValores[] {
    const lista = grupoDaLista(c.camposDaLista || [])
    const grupos: GrupoDeValores[] = c.emModeloDaLista ? [lista, SLIDE] : [SLIDE]
    if (c.emModeloDeBiblia) grupos.push(BIBLIA)
    grupos.push(HORA, CULTO)

    const crons = [...new Set((c.cronometros || []).filter((n) => typeof n === "string" && n.trim()))]
    if (crons.length)
        grupos.push({
            id: "cronometros",
            rotulo: "Cronômetros",
            valores: crons.flatMap((n) => {
                const id = idDoCronometro(n).slice(6)
                return [v(`{timer_${id}}`, `${n}`, "05:00"), v(`{timer_m_${id}}`, `${n}: só os minutos`, "5"), v(`{timer_s_${id}}`, `${n}: só os segundos`, "0"), v(`{timer_mp_${id}}`, `${n}: minutos com 2 dígitos`, "05"), v(`{timer_sp_${id}}`, `${n}: segundos com 2 dígitos`, "00")]
            })
        })

    const ids = (c.variaveis?.ids || []).filter((x) => typeof x === "string" && x)
    grupos.push({
        id: "variaveis",
        rotulo: "Variáveis",
        dica: ids.length ? "" : "Nenhuma variável criada.",
        valores: ids.map((id) => v(`{${id}}`, rotuloDaVariavel(id, c.variaveis?.nomes || {})))
    })

    grupos.push(MIDIA)

    const metas = (c.metadados || []).filter((k) => typeof k === "string" && k.trim())
    if (metas.length) grupos.push({ id: "metadados", rotulo: "Dados da música (metadados)", valores: metas.map((k) => v(`{meta_${k.replaceAll(" ", "_").toLowerCase()}}`, NOMES_DOS_METADADOS[k] || k)) })

    const rss = (c.rss || []).filter((n) => typeof n === "string" && n.trim())
    if (rss.length) grupos.push({ id: "rss", rotulo: "Notícias (RSS)", valores: rss.map((n) => v(`{rss_${n.toLowerCase().trim().replaceAll(" ", "_")}}`, n)) })

    if (!c.emModeloDaLista) grupos.push(lista)
    grupos.push(EXIF, INTERACAO)
    // codigo repetido (cronometros "Culto" e "culto ", variavel "x_history" ao lado do sorteio "x"): uma linha so (a chave do each e o codigo)
    return grupos.map((g) => {
        const vistos = new Set<string>()
        return { ...g, valores: g.valores.filter((x) => !vistos.has(x.codigo) && !!vistos.add(x.codigo)) }
    })
}

export const ABA_TUDO = "tudo"

const semAcento = (s: string) =>
    String(s || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()

/**
 * O que a lista mostra: a aba escolhida (ou todas em "Tudo") e a busca, que procura em TUDO (ignora a aba) pelo nome,
 * pelo nome do grupo e pelo codigo. Busca de 1 letra nao filtra (cada tecla reorganizaria a lista).
 */
export function filtrarValores(grupos: GrupoDeValores[], aba: string, busca: string): GrupoDeValores[] {
    const q = semAcento(busca).trim()
    if (q.length < 2) return aba === ABA_TUDO ? grupos : grupos.filter((g) => g.id === aba)
    const partes = q.split(/\s+/)
    return grupos.map((g) => ({ ...g, valores: g.valores.filter((x) => partes.every((p) => semAcento(`${x.rotulo} ${g.rotulo} ${x.codigo}`).includes(p))) })).filter((g) => g.valores.length)
}

/** o primeiro valor da lista mostrada (Enter) */
export const primeiroValor = (grupos: GrupoDeValores[], fechados: { [id: string]: boolean }, aba: string, busca: string): Valor | null => {
    const buscando = semAcento(busca).trim().length >= 2
    // Enter de reflexo em "Tudo" sem busca nao poe nada (o FreeShow tambem so punha com busca)
    if (!buscando && aba === ABA_TUDO) return null
    for (const g of grupos) {
        if (!buscando && aba === ABA_TUDO && fechados[g.id]) continue
        if (g.valores[0]) return g.valores[0]
    }
    return null
}

/** fechados de inicio + o que o operador mudou (guardado) */
export function fechadosIniciais(grupos: GrupoDeValores[], guardado: unknown): { [id: string]: boolean } {
    const r: { [id: string]: boolean } = {}
    for (const g of grupos) r[g.id] = !!g.fechadoDeInicio
    if (guardado && typeof guardado === "object") for (const [k, x] of Object.entries(guardado as object)) if (typeof x === "boolean") r[k] = x
    return r
}

/** previa de um codigo da Lista a partir da 1a entrada (texto puro; arquivo mostra o estado) */
export function previaDaLista(codigo: string, meta: { campos: { [c: string]: string }; arquivos: { [c: string]: { caminho: string | null; estado: string } } } | null | undefined): string {
    const m = /^\{lista_([a-z0-9_]+)\}$/i.exec(codigo)
    if (!m || !meta) return ""
    const campo = m[1]
    const arq = meta.arquivos?.[campo]
    if (arq) return arq.caminho ? `(${arq.caminho.split(/[\\/]/).pop()})` : "(arquivo ainda não baixado)"
    return meta.campos?.[campo] ?? ""
}
