// Leva 44, Editar: a CONTA dos ajustes do painel Texto. O que se usa o tempo todo (fonte, tamanho, cor, B I U, alinhar, posicao) fica sempre a vista;
// o resto so aparece quando esta em uso, e entra pelo botao unico "Adicionar ajuste". Nenhum campo some: o que nao tem nome aqui cai no proprio rotulo.
// Pura, sem store: aliancaEditarAjustesLogica.test.ts confere que todo campo dos valores do FreeShow tem casa.

export type CampoBruto = { id: string; key?: string; type?: string; hidden?: boolean; values?: { [k: string]: any } }
export type SecaoBruta = { inputs: CampoBruto[][]; expandAutoValue?: { [k: string]: any }; name?: string }
export type GrupoDeAjuste = "Texto" | "Caixa" | "Mídia" | "Filtros" | "Avançado"
/** ids null = a secao inteira */
export type Ajuste = { chave: string; secao: string; ids: string[] | null; rotulo: string; grupo: GrupoDeAjuste }
export type PlanoDeAjustes = { fixas: { secao: string; ids: string[] | null }[]; ajustes: Ajuste[] }

const idDe = (c: CampoBruto) => c.id + (c.key || "")

/** os nomes que o operador le; "origem:secao:campo" ou "origem:secao" (secao inteira) */
const NOMES: { [chave: string]: string } = {
    "box:default:textFit": "Tamanho automático",
    "box:text:styleletter-spacing": "Espaço entre letras",
    "box:text:styleword-spacing": "Espaço entre palavras",
    "box:text:styletext-transform": "Maiúsculas e minúsculas",
    "box:text:nowrap": "Não quebrar linha",
    "box:lines:styleline-height": "Altura da linha",
    "box:lines:specialStyle.lineGap": "Espaço entre linhas",
    "box:lines:fundo": "Fundo da linha",
    "box:list": "Lista com marcadores",
    "box:outline": "Contorno",
    "box:shadow": "Sombra do texto",
    "box:chords": "Acordes no telão",
    "box:scrolling": "Rolagem",
    "box:CSS": "CSS do texto",
    "item:default:stylebackground-color": "Cor da caixa",
    "item:default:stylepadding": "Respiro da caixa",
    "item:default:styleborder-radius": "Cantos arredondados",
    "item:transform:styleopacity": "Opacidade",
    "item:transform:transformrotate": "Girar",
    "item:transform:transformscaleX": "Espelhar",
    "item:transform:inclinar": "Inclinar",
    "item:border": "Borda",
    "item:shadow": "Sombra da caixa",
    "item:CSS": "CSS da caixa",
    "media:cropping": "Recortar",
    "media:default:flipped": "Espelhar na horizontal",
    "media:default:flippedY": "Espelhar na vertical",
    "media:default:blend": "Mistura",
    "media:default:muted": "Sem som",
    "media:default:loop": "Repetir",
    "media:default:speed": "Velocidade"
}

/** campos que andam juntos num ajuste so */
const JUNTOS: { [origemSecao: string]: { [nome: string]: string[] } } = {
    "box:lines": { fundo: ["specialStyle.lineBg", "specialStyle.lineRadius"] },
    "item:transform": { inclinar: ["transformrotateX", "transformperspective"] }
}

/** o que fica sempre a vista: `true` = a secao inteira */
const FIXAS: { [origem: string]: { [secao: string]: true | string[] } } = {
    box: { default: ["stylefont-family", "stylefont-size", "stylecolor", "stylefont-weight", "stylefont-style", "styletext-decoration"], align: true },
    item: { position: true },
    media: { default: ["src", "fit"] }
}

function grupoDe(origem: string, secao: string): GrupoDeAjuste {
    if (secao === "CSS" || secao === "special" || secao === "scrolling") return "Avançado"
    if (secao === "filters" || secao === "backdrop_filters") return "Filtros"
    if (origem === "media") return "Mídia"
    return origem === "item" ? "Caixa" : "Texto"
}

/** null = tipo sem plano (relogio, camera...): o painel mostra as secoes inteiras, como sempre */
export function planoDeAjustes(origem: "box" | "item", tipo: string, secoes: { [id: string]: SecaoBruta }, nomeDe: (rotulo: string) => string = (r) => r): PlanoDeAjustes | null {
    const quem = origem === "item" ? "item" : tipo === "media" ? "media" : tipo === "text" ? "box" : ""
    if (!quem) return null
    const fixas: PlanoDeAjustes["fixas"] = []
    const ajustes: Ajuste[] = []

    for (const [secao, s] of Object.entries(secoes || {})) {
        const campos = (s.inputs || []).flat().filter((c) => c.type !== "tip")
        if (!campos.length) continue
        const regra = FIXAS[quem]?.[secao]
        if (regra === true) {
            fixas.push({ secao, ids: null })
            continue
        }
        const grupo = grupoDe(quem, secao)
        const inteira = !!s.expandAutoValue || secao === "CSS" || secao === "cropping"
        if (inteira) {
            ajustes.push({ chave: `${quem}:${secao}`, secao, ids: null, rotulo: NOMES[`${quem}:${secao}`] || nomeDe(s.name || "edit." + secao), grupo })
            continue
        }
        const presentes = [...new Set(campos.map(idDe))]
        const daVista = (regra || []).filter((id) => presentes.includes(id))
        if (daVista.length) fixas.push({ secao, ids: daVista })
        const juntos = JUNTOS[`${quem}:${secao}`] || {}
        const feitos = new Set(daVista)
        for (const id of presentes) {
            if (feitos.has(id)) continue
            const par = Object.entries(juntos).find(([, ids]) => ids.includes(id))
            const ids = par ? par[1].filter((x) => presentes.includes(x)) : [id]
            ids.forEach((x) => feitos.add(x))
            const chave = `${quem}:${secao}:${par ? par[0] : id}`
            ajustes.push({ chave, secao, ids, rotulo: NOMES[chave] || nomeDe(campos.find((c) => idDe(c) === id)?.values?.label || id), grupo })
        }
    }
    return { fixas, ajustes }
}

const semAcento = (t: string) =>
    t
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()

const ORDEM: GrupoDeAjuste[] = ["Texto", "Caixa", "Mídia", "Filtros", "Avançado"]
/** a lista do "Adicionar ajuste": so o que ainda nao esta em uso, filtrada pela busca, por grupo */
export function gruposDaBusca<T extends { rotulo: string; grupo: GrupoDeAjuste; emUso: boolean }>(lista: T[], busca: string): { grupo: GrupoDeAjuste; itens: T[] }[] {
    const q = semAcento(busca.trim())
    const livres = lista.filter((a) => !a.emUso && (!q || semAcento(a.rotulo).includes(q) || semAcento(a.grupo).includes(q)))
    return ORDEM.map((grupo) => ({ grupo, itens: livres.filter((a) => a.grupo === grupo) })).filter((g) => g.itens.length)
}
