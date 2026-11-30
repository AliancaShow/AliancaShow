import { get, writable } from "svelte/store"
import { uid } from "uid"
import type { ProjectShowRef } from "../../types/Projects"
import { clone } from "../components/helpers/array"
import { history } from "../components/helpers/history"
import { outputs, projects } from "../stores"
import { sirvoRoteiro } from "./aliancaSirvo"
import { lerDispensas } from "./aliancaSirvoDispensar"
import { linhasDoRoteiro, tirarMarca } from "./aliancaSirvoMusicas"
import { desfazendoAgora, limitar, novosRastros, podar, posicaoDoRastro, semDormindoRepetido, type Tirado } from "./aliancaTiradosLogica"

// ----- AliancaShow · o item que o operador tirou (tirar de verdade, André 30/nov) -----
//
// A conta e aliancaTiradosLogica.ts; a linha "removido · N s" que a lista mostra e aliancaTiradoPrazoLogica.ts. Aqui ficam a
// memoria (so a desta janela: NUNCA em `projects`), o gancho do `deleteActions.show`, a poda quando a lista muda e o "Desfazer"
// do botao, que e uma entrada do historico do FreeShow (como o Delete): Ctrl+Z depois dele tira o item de novo.

/** os rastros por projeto (memoria da janela principal; fecha o app, some: a musica do Sirvo tirada continua fora pela dispensa) */
export const tirados = writable<{ [projetoId: string]: Tirado[] }>({})

function guardar(projetoId: string, lista: Tirado[]) {
    tirados.update((a) => {
        const nova = { ...a }
        if (lista.length) nova[projetoId] = lista
        else delete nova[projetoId]
        return nova
    })
}

// ---------------------------------------------------------------- nascer

/** estava no ar nesta posição? (sem `projectIndex` na saída, vale o id) */
function estavaNoAr(item: ProjectShowRef, indice: number): boolean {
    return Object.values(get(outputs) || {}).some((o: any) => {
        const s = o?.out?.slide
        if (!o?.enabled || !s || s.id !== item.id) return false
        return typeof s.projectIndex !== "number" || s.projectIndex === indice
    })
}

/**
 * `deleteActions.show` chama ANTES de escrever: um rastro por item que o operador vai tirar.
 * `itens` é a lista de agora (ainda com eles).
 */
export function registrarTirados(projetoId: string, itens: ProjectShowRef[], indexes: number[]) {
    try {
        if (!projetoId || !indexes.length) return
        const agora = Date.now()
        const novos = novosRastros(projetoId, itens, indexes, { agora, chaves: () => uid(8), noAr: estavaNoAr })
        if (!novos.length) return
        guardar(projetoId, limitar([...semDormindoRepetido(get(tirados)[projetoId] || [], novos), ...novos], agora))
    } catch (erro) {
        console.error("Preparar: falha ao guardar o rastro do item tirado", erro)
    }
}

// ---------------------------------------------------------------- a poda (a lista do projeto mudou)

projects.subscribe((todos) => {
    try {
        const atual = get(tirados)
        const ids = Object.keys(atual)
        if (!ids.length) return
        const desfazendo = desfazendoAgora()
        const agora = Date.now()
        let mudou = false
        const nova = { ...atual }
        for (const id of ids) {
            const r = podar(atual[id], todos[id]?.shows || null, desfazendo, agora)
            if (!r.mudou) continue
            mudou = true
            if (r.lista.length) nova[id] = r.lista
            else delete nova[id]
        }
        if (mudou) tirados.set(nova)
    } catch (erro) {
        console.error("Preparar: falha ao podar os rastros", erro)
    }
})

// ---------------------------------------------------------------- Desfazer (o botão)

/**
 * "Desfazer" do rastro: põe o item de volta onde estava, como uma entrada do histórico.
 * Não chama `undo()`: ele só desfaz a ÚLTIMA entrada, e este rastro pode ser antigo.
 */
export function desfazerTirado(chave: string) {
    try {
        const entrada = Object.entries(get(tirados)).find(([, l]) => l.some((r) => r.chave === chave))
        if (!entrada) return
        const [projetoId, lista] = entrada
        const r = lista.find((x) => x.chave === chave)!
        const projeto = get(projects)[projetoId]
        if (!projeto) return
        const vivos = projeto.shows || []

        const item: ProjectShowRef = clone(r.item)
        if (r.rmId) {
            // a marca só vale se o Sirvo ainda quer a linha (ou há dispensa dela esperando): senão vira item do operador
            const eventId = projeto.sirvo?.eventId
            const roteiro = get(sirvoRoteiro)
            const dispensaViva = lerDispensas().some((d) => d.rmId === r.rmId && d.eventId === eventId)
            const linhaViva = !!roteiro && roteiro.event_id === eventId && linhasDoRoteiro(roteiro.blocos).has(r.rmId)
            if (!dispensaViva && !linhaViva) tirarMarca(item, () => uid(5))
        }

        const pos = posicaoDoRastro(vivos, r)
        const nova = [...vivos]
        nova.splice(pos, 0, item)
        history({ id: "UPDATE", newData: { key: "shows", data: nova }, oldData: { id: projetoId }, location: { page: "show", id: "project_key" } })
    } catch (erro) {
        console.error("Preparar: falha ao desfazer o item tirado", erro)
    }
}
