// Leva 44: o que se faz com um modelo (criar, duplicar, apagar, mudar de categoria, editar e voltar), numa implementacao so para a galeria
// (AliancaGaleriaModelos) e a coluna de Modelos do Editar (AliancaModelosLista). Tudo pelo history do FreeShow (Ctrl+Z desfaz).
import { get, writable } from "svelte/store"
import { uid } from "uid"
import { clone } from "../components/helpers/array"
import { deleteAction } from "../components/helpers/clipboard"
import { history } from "../components/helpers/history"
import { activeEdit, activePage, activeRename, activeShow, categories, groups, refreshEditSlide, scriptureSettings, special, styles, templates } from "../stores"
import { EMPTY_SLIDE } from "../values/empty"
import { modoDoEditar, ultimoModelo } from "./aliancaEditarEstado"
import { fecharGaleria, type TipoDeModelo } from "./aliancaGaleria"
import { tipoDoModelo } from "./aliancaGaleriaLogica"
import { copiaDoModelo, nomeLivre, usosDoModelo } from "./aliancaModelosLogica"
import { trocarTela } from "./aliancaTela"
import { lerVisuais } from "./aliancaVisualLogica"

const nomes = () => Object.values(get(templates) || {}).map((t: any) => t?.name || "")
const gravar = (id: string, data: any) => history({ id: "UPDATE", oldData: { id }, newData: { data }, location: { page: "drawer", id: "template" } })

/**
 * Modelo novo. Na Letra nasce em branco, na `categoria` dada. Na Biblia e nas Listas nasce como copia de `base` (ou do primeiro que houver):
 * em branco ele nao teria as caixas do versiculo ou da ficha, e nada apareceria no telao.
 */
export function novoModelo(tipo: TipoDeModelo, opcoes: { categoria?: string | null; base?: string } = {}): string {
    const todos: any = get(templates)
    const id = uid()
    const name = nomeLivre("Novo modelo", nomes())
    const serve = (i: string | undefined) => !!i && tipoDoModelo(todos[i]) === tipo
    const base = tipo === "letra" ? "" : serve(opcoes.base) ? opcoes.base! : Object.keys(todos).find(serve) || ""
    gravar(id, base ? { ...copiaDoModelo(todos[base], []), name } : { ...clone(EMPTY_SLIDE), name, category: tipo === "biblia" ? "scripture" : tipo === "listas" ? "alianca_lista" : opcoes.categoria || null })
    return id
}

export function duplicarModelo(id: string): string | null {
    const original: any = get(templates)[id]
    if (!original) return null
    const novo = uid()
    gravar(novo, copiaDoModelo(original, nomes()))
    return novo
}

/** onde o modelo esta em uso agora (vazio = pode apagar) */
export const usosAgora = (id: string): string[] =>
    usosDoModelo(id, {
        visuais: lerVisuais(get(special)),
        estilos: get(styles) as any,
        modelos: get(templates) as any,
        bibliaPadrao: get(scriptureSettings)?.template,
        categoriasDeMusica: get(categories) as any,
        grupos: get(groups) as any
    })

export function apagarModelo(id: string) {
    if (!get(templates)[id]) return
    const edit: any = get(activeEdit)
    if (edit?.type === "template" && edit.id === id) activeEdit.set({ items: [] } as any)
    deleteAction({ id: "template", data: [id] } as any)
}

export function moverModelo(id: string, categoria: string | null) {
    history({ id: "UPDATE", oldData: { id }, newData: { key: "category", data: categoria }, location: { page: "drawer", id: "template_category" } })
}

// ---- categorias (as templateCategories do FreeShow)
const LUGAR = { page: "drawer", id: "category_templates" } as const
export function criarCategoriaDeModelo(nome: string): string {
    const id = uid()
    history({ id: "UPDATE", oldData: { id }, newData: { data: { name: nome, icon: "templates" } }, location: { ...LUGAR } })
    // o updater do FreeShow liga o "renomear" da gaveta dele (que nao existe aqui): desliga
    activeRename.set(null)
    return id
}
export const renomearCategoriaDeModelo = (id: string, nome: string) => history({ id: "UPDATE", oldData: { id }, newData: { key: "name", data: nome }, location: { ...LUGAR } })
export const apagarCategoriaDeModelo = (id: string) => history({ id: "UPDATE", newData: { id }, location: { ...LUGAR } })

// ---- editar e voltar para onde estava

/** de onde se abriu o modelo: a tela e o que estava aberto no Editar */
export const voltaDoModelo = writable<{ pagina: string; edit: any } | null>(null)

export function editarModelo(id: string) {
    if (!get(templates)[id]) return
    const edit: any = get(activeEdit)
    const pagina = get(activePage) as string
    const jaEmModelo = pagina === "edit" && edit?.type === "template"
    // de um modelo para outro: a volta continua sendo a do primeiro
    if (!jaEmModelo) voltaDoModelo.set({ pagina, edit: edit?.type === "template" ? null : clone(edit) })
    ultimoModelo.set(id)
    modoDoEditar.set("modelos")
    fecharGaleria()
    activeEdit.set({ type: "template", id, items: [] } as any)
    if (pagina !== "edit") trocarTela("edit", "botao-de-pagina")
}

export function voltarDoModelo() {
    const v = get(voltaDoModelo)
    voltaDoModelo.set(null)
    modoDoEditar.set("slides")
    const aberto: any = get(activeShow)
    const doShow = aberto?.id && (aberto.type || "show") === "show" ? { type: "show", slide: 0, items: [], showId: aberto.id } : { items: [] }
    const temAlgo = v?.edit && (v.edit.id || v.edit.showId || typeof v.edit.slide === "number")
    activeEdit.set((temAlgo ? clone(v!.edit) : doShow) as any)
    refreshEditSlide.set(true)
    if (v?.pagina === "show") trocarTela("show", "voltar-de-pagina")
    else if (v?.pagina === "settings") trocarTela("settings", "voltar-de-pagina")
}
