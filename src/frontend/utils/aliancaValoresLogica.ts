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
        v("{show_name}", "Nome da música ou apresentação", "Bondade de Deus"),
        v("{show_name+1}", "Nome do próximo item do culto", "Grande é o Senhor"),
        v("{slide_text}", "Texto do slide atual", "Tua bondade me alcançou"),
        v("{slide_text+1}", "Texto do próximo slide", "Eu te louvarei"),
        v("{slide_text-1}", "Texto do slide anterior", "Em todo o tempo"),
        v("{slide_group}", "Grupo (Verso, Refrão…)", "Refrão"),
        v("{slide_group+1}", "Próximo grupo", "Verso 2"),
        v("{slide_group_upcoming}", "Próximo grupo diferente deste", "Ponte"),
        v("{slide_group_color}", "Cor do grupo", "#e94b3c"),
        v("{slide_group_upcoming_color}", "Cor do próximo grupo diferente", "#4b8be9"),
        v("{slide_group_text}", "Texto do grupo inteiro", "Refrão inteiro…"),
        v("{show_text_full}", "Texto da música inteira", "A música inteira…"),
        v("{slide_number}", "Número do slide", "3"),
        v("{layout_slides}", "Quantos slides tem", "12"),
        v("{slide_notes}", "Anotações do slide", "Repetir 2x"),
        v("{slide_notes+1}", "Anotações do próximo slide", "Só violão"),
        v("{layout_notes}", "Anotações da apresentação", "Tom: G")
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
        v("{scripture_red_jesus}", "Palavras de Jesus em vermelho (só junto do versículo)", "(marca as palavras de Jesus)")
    ]
}

const HORA: GrupoDeValores = {
    id: "hora",
    rotulo: "Data e hora",
    valores: [
        v("{time_hours}:{time_minutes}", "Hora (19:30)", "19:30"),
        v("{time_hours}:{time_minutes}:{time_seconds}", "Hora com segundos (19:30:05)", "19:30:05"),
        v("{time_date}/{time_month}/{time_year}", "Data (16/12/2026)", "16/12/2026"),
        v("{time_str_day}", "Dia da semana", "Domingo"),
        v("{time_date}", "Dia", "16"),
        v("{time_month}", "Mês (número)", "12"),
        v("{time_str_month}", "Mês por extenso", "Dezembro"),
        v("{time_year}", "Ano", "2026"),
        v("{time_hours}", "Horas", "19"),
        v("{time_minutes}", "Minutos", "30"),
        v("{time_seconds}", "Segundos", "05")
    ]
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
        v("{video_time}", "Vídeo: tempo passado", "01:24"),
        v("{video_countdown}", "Vídeo: tempo que falta", "02:36"),
        v("{video_duration}", "Vídeo: duração", "04:00"),
        v("{audio_title}", "Áudio: música tocando", "Nome da faixa"),
        v("{audio_artist}", "Áudio: artista", "Artista"),
        v("{audio_album}", "Áudio: álbum", "Álbum"),
        v("{audio_subtitle}", "Áudio: subtítulo", "Subtítulo"),
        v("{audio_genre}", "Áudio: gênero", "Gospel"),
        v("{audio_year}", "Áudio: ano", "2024"),
        v("{audio_time}", "Áudio: tempo passado", "01:10"),
        v("{audio_countdown}", "Áudio: tempo que falta", "03:05"),
        v("{audio_duration}", "Áudio: duração", "04:15"),
        v("{audio_volume}", "Áudio: volume", "100")
    ]
}

const EXIF: GrupoDeValores = {
    id: "exif",
    rotulo: "Foto da câmera (EXIF)",
    fechadoDeInicio: true,
    dica: "Dados gravados pela câmera na imagem de fundo.",
    valores: [
        v("{exif_datetime}", "Data da foto", "16/12/2026 19:30"),
        v("{exif_device}", "Câmera", "Canon EOS R6"),
        v("{exif_lens}", "Lente", "RF 24-105"),
        v("{exif_lensmodel}", "Modelo da lente", "RF24-105mm F4 L"),
        v("{exif_aperture}", "Abertura", "f/4"),
        v("{exif_fnumber}", "Número f", "4"),
        v("{exif_shutterspeed}", "Velocidade do obturador", "1/125"),
        v("{exif_exposure}", "Exposição", "0"),
        v("{exif_iso}", "ISO", "800"),
        v("{exif_focallength}", "Distância focal", "50 mm"),
        v("{exif_flash}", "Flash", "Não"),
        v("{exif_brightness}", "Brilho", "5"),
        v("{exif_lightsource}", "Fonte de luz", "Luz do dia"),
        v("{exif_gps}", "GPS", "-23.55, -46.63"),
        v("{exif_software}", "Programa", "Lightroom"),
        v("{exif_interopoffset}", "Interop offset", "36864")
    ]
}

const INTERACAO: GrupoDeValores = {
    id: "interacao",
    rotulo: "Interação (votação)",
    fechadoDeInicio: true,
    valores: [
        v("{interaction_question}", "Pergunta", "Qual a sua cor favorita?"),
        v("{interaction_input_options}", "Opções", "A, B, C"),
        v("{interaction_option_percentages}", "Porcentagem de cada opção", "A 40% · B 60%"),
        v("{interaction_answer}", "Resposta certa", "B"),
        v("{interaction_players}", "Participantes", "Ana, João"),
        v("{interaction_players_count}", "Quantos participantes", "12"),
        v("{interaction_player_answers}", "Respostas", "Ana: B"),
        v("{interaction_player_answer_latest}", "Última resposta", "João: A"),
        v("{interaction_leaderboard}", "Placar", "1. Ana"),
        v("{interaction_time}", "Tempo", "00:30")
    ]
}

const FIXOS_DA_LISTA = [
    { campo: "foto", arquivo: true, rotulo: "Foto", exemplo: "(a foto da pessoa)" },
    { campo: "nome", arquivo: false, rotulo: "Nome", exemplo: "Maria Souza" },
    { campo: "extra", arquivo: false, rotulo: "Informação secundária", exemplo: "Batizada por Pr. João" }
]

const rotuloDoCampo = (campo: string) => campo.charAt(0).toUpperCase() + campo.slice(1).replace(/_/g, " ")

function grupoDaLista(campos: { campo: string; arquivo: boolean }[]): GrupoDeValores {
    const valores: Valor[] = FIXOS_DA_LISTA.map((f) => v(`{lista_${f.campo}}`, f.rotulo, f.exemplo))
    const vistos = new Set(FIXOS_DA_LISTA.map((f) => f.campo))
    for (const c of campos) {
        if (!c?.campo || vistos.has(c.campo) || !/^[a-z0-9_]+$/i.test(c.campo)) continue
        vistos.add(c.campo)
        valores.push(v(`{lista_${c.campo}}`, rotuloDoCampo(c.campo) + (c.arquivo ? " (arquivo)" : ""), c.arquivo ? "(o arquivo do Sirvo)" : "(o valor que vier do Sirvo)"))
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
        valores: ids.map((id) => v(`{${id}}`, rotuloDaVariavel(id, c.variaveis?.nomes || {}), "(o valor da variável)"))
    })

    grupos.push(MIDIA)

    const metas = (c.metadados || []).filter((k) => typeof k === "string" && k.trim())
    if (metas.length) grupos.push({ id: "metadados", rotulo: "Dados da música (metadados)", valores: metas.map((k) => v(`{meta_${k.replaceAll(" ", "_").toLowerCase()}}`, NOMES_DOS_METADADOS[k] || k, "(o dado da música)")) })

    const rss = (c.rss || []).filter((n) => typeof n === "string" && n.trim())
    if (rss.length) grupos.push({ id: "rss", rotulo: "Notícias (RSS)", valores: rss.map((n) => v(`{rss_${n.toLowerCase().trim().replaceAll(" ", "_")}}`, n, "(a notícia do momento)")) })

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
