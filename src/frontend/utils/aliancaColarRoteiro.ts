// ----- AliançaShow · leva J, fatia 4 (André 14/dez): copiar e colar blocos e itens do roteiro, entre cultos -----
// "Copiar bloco" (cabeçalho) e "Copiar" (item) pelo botão direito, também em culto só leitura (copiar não escreve nada).
// "Colar depois deste bloco" / "Colar aqui" / "Colar bloco no fim do roteiro" pelo botão direito, e Ctrl+V / Ctrl+D pelo gancho
// `colarNoRoteiro` (clipboard.ts chama; registrado pela janela principal). A conta está em aliancaColarRoteiroLogica.ts.
// Regras que não se calam:
//   - a passagem da Bíblia é DUPLICADA (show novo, id novo): por referência os dois cultos editariam o mesmo show. Se a passagem não abre,
//     nada é colado e o aviso diz qual;
//   - depois de colar, o que não existe mais neste computador é avisado (o item entra assim mesmo);
//   - fora do Mostrar o roteiro não está na tela: Ctrl+V/Ctrl+D recusam e dizem por quê.
import { get } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../types/IPC/Main"
import { requestMain } from "../IPC/main"
import { clone } from "../components/helpers/array"
import { history } from "../components/helpers/history"
import { loadShows } from "../components/helpers/setShow"
import { activePage, activeProject, clipboard, editingProjectTemplate, effects, folders, overlays, projects, projectTemplates, selected, shows, showsCache } from "../stores"
import { newToast } from "./common"
import { falhaAlta } from "./aliancaFalha"
import { gravarNoDisco } from "./aliancaGravarShow"
import { destinoDoColar, indicesConferidos, itensDoBloco, nomeDoBloco, oQueConferir, prepararColagem, soSecoes, textoDoColado, textoDoCopiado, textoDosAusentes, type Conferir } from "./aliancaColarRoteiroLogica"
import { ehSecao, secaoDe } from "./aliancaRoteiroBlocosLogica"
import { getAccess } from "./profile"

/** o último bloco copiado (a MESMA lista que está no clipboard: o Ctrl+V reconhece o bloco por ela) */
let blocoCopiado: any[] | null = null

/** o clipboard tem um bloco copiado? (o menu mostra "Colar depois deste bloco") */
export function temBlocoCopiado(): boolean {
    const c = get(clipboard)
    return c.id === "show" && !!blocoCopiado && c.data === blocoCopiado
}
/** o clipboard tem itens do roteiro (não bloco)? (o menu mostra "Colar aqui") */
export function temItensCopiados(): boolean {
    const c = get(clipboard)
    return c.id === "show" && Array.isArray(c.data) && c.data.length > 0 && c.data !== blocoCopiado
}

const marca = (el: Element | null, nome: string) => (el as any)?.closest?.(`[${nome}]`)?.getAttribute?.(nome) ?? null

/** o item sob o botão direito, conferido pelo id: { lista, indice } (indice null = espaço vazio). `mudou` = a lista mudou com o menu aberto */
function lugarDoMenu(contextElem: Element | null, lista: any[]): { indice: number | null; mudou: boolean } {
    const bruto = marca(contextElem, "data-indice")
    if (bruto === null || bruto === "") return { indice: null, mudou: false }
    const indice = Number(bruto)
    const id = marca(contextElem, "data-id")
    if (!Number.isInteger(indice) || !id || lista[indice]?.id !== id) return { indice: null, mudou: true }
    return { indice, mudou: false }
}

/** o projeto que está na tela (o modelo, se ele está aberto) */
function aberto(): { id: string; modelo: boolean; projeto: any } | null {
    const modelo = get(editingProjectTemplate)
    if (modelo) {
        const p = (get(projectTemplates) as any)[modelo]
        return p ? { id: modelo, modelo: true, projeto: p } : null
    }
    const id = get(activeProject)
    const p = id ? (get(projects) as any)[id] : null
    return id && p ? { id, modelo: false, projeto: p } : null
}

/** o culto está numa pasta só leitura do perfil? (a mesma regra do roteiro: a pasta raiz manda) */
function soLeitura(projeto: any): boolean {
    const perfil: any = getAccess("projects")
    if (perfil.global === "read") return true
    const pastas: any = get(folders)
    let raiz = projeto?.parent
    for (let i = 0; raiz && pastas[raiz]?.parent && pastas[raiz].parent !== "/" && i < 50; i++) raiz = pastas[raiz].parent
    return !!raiz && perfil[raiz] === "read"
}

// ---------------------------------------------------------------- copiar

function guardar(data: any[], bloco: boolean) {
    blocoCopiado = bloco ? data : null
    clipboard.set({ id: "show", data })
}

/** "Copiar bloco": o cabeçalho e os itens dele (também em culto só leitura) */
export function copiarBloco(contextElem: Element | null) {
    const a = aberto()
    const lista: any[] = a?.projeto?.shows || []
    const { indice, mudou } = lugarDoMenu(contextElem, lista)
    if (mudou) return void newToast("O roteiro mudou. Abra o menu de novo.")
    if (indice === null) return void falhaAlta("roteiro-copiar", "Copiar bloco fora de um cabecalho")
    // a linha de aviso de música usa o menu do cabeçalho: copia o bloco dela
    const cab = ehSecao(lista[indice]) ? indice : secaoDe(lista, indice)
    if (cab < 0) return void newToast("Este item não está em um bloco.")
    const refs = clone(itensDoBloco(lista, cab))
    const nome = nomeDoBloco(lista[cab])
    guardar(refs, true)
    newToast(textoDoCopiado(nome, refs.length - 1, ""))
}

/** "Copiar": a seleção que contém o item clicado, ou só ele */
export function copiarItens(contextElem: Element | null) {
    const a = aberto()
    const lista: any[] = a?.projeto?.shows || []
    const { indice, mudou } = lugarDoMenu(contextElem, lista)
    if (mudou) return void newToast("O roteiro mudou. Abra o menu de novo.")
    if (indice === null) return void falhaAlta("roteiro-copiar", "Copiar fora de um item do roteiro")
    const sel = get(selected)
    const daSelecao = sel.id === "show" && Array.isArray(sel.data) && sel.data.some((d: any) => d?.index === indice) ? indicesConferidos(lista, sel.data as any[]) : null
    // revisão M3: a seleção é conferida pelo id; se a lista andou, recusa em vez de copiar outros itens
    if (daSelecao?.mudou) return void newToast("O roteiro mudou. Selecione de novo.")
    const indices: number[] = daSelecao ? daSelecao.indices : [indice]
    indices.sort((x, y) => x - y)
    const refs = clone(indices.map((i) => lista[i]))
    guardar(refs, false)
    newToast(textoDoCopiado(null, refs.length, String(refs[0]?.name || "item")))
}

// ---------------------------------------------------------------- colar

/** duplica as passagens da Bíblia (show novo para este culto; troca o id nas refs). null = alguma não abriu: nada entra. O E4 também usa. */
export async function duplicarBiblias(refs: any[]): Promise<{ id: string; show: any }[] | null> {
    const todos: any = get(shows)
    const ids = [...new Set(refs.filter((r) => (r.type || "show") === "show" && todos[r.id]?.category === "scripture").map((r) => r.id as string))]
    if (!ids.length) return []
    await loadShows(ids)
    const cache: any = get(showsCache)
    const faltam = ids.filter((id) => !cache[id])
    if (faltam.length) {
        falhaAlta("roteiro-colar", `a passagem da Biblia nao abriu para duplicar: ${faltam.join(", ")}`)
        const nome = todos[faltam[0]]?.name || "da Bíblia"
        newToast(`Nada entrou: a passagem “${nome}” não abriu neste computador.`)
        return null
    }
    const novos: { id: string; show: any }[] = []
    const troca = new Map<string, string>()
    for (const id of ids) {
        const novo = uid()
        troca.set(id, novo)
        novos.push({ id: novo, show: clone(cache[id]) })
    }
    for (const r of refs) if ((r.type || "show") === "show" && troca.has(r.id)) r.id = troca.get(r.id)
    return novos
}

/** o que não existe mais neste computador (show apagado, arquivo ausente, overlay/efeito apagado). Online não é conferido. */
async function ausentes(lista: Conferir[]): Promise<string[]> {
    const fora: string[] = []
    const s: any = get(shows)
    const o: any = get(overlays)
    const e: any = get(effects)
    await Promise.all(
        lista.map(async (c) => {
            if (c.tipo === "show" && !s[c.chave]) fora.push(c.nome)
            else if (c.tipo === "overlay" && !o[c.chave]) fora.push(c.nome)
            else if (c.tipo === "effect" && !e[c.chave]) fora.push(c.nome)
            else if (c.tipo === "arquivo") {
                try {
                    if (!(await requestMain(Main.FILE_INFO, c.chave))) fora.push(c.nome)
                } catch (erro) {
                    // revisão B4: não deu para conferir: falha alta (nunca calado) e o aviso conta como ausente
                    falhaAlta("roteiro-colar", `nao deu para conferir o arquivo ${c.chave}: ${erro}`)
                    fora.push(c.nome)
                }
            }
        })
    )
    return fora
}

/** a posição de referência da seleção (o último item selecionado do roteiro), conferida pelo id (revisão M3) */
function lugarDaSelecao(dados: any[] | null, lista: any[]): { lugar: number | null; mudou: boolean } {
    const sel = dados || (get(selected).id === "show" ? (get(selected).data as any[]) : [])
    const { indices, mudou } = indicesConferidos(lista, sel)
    return { lugar: indices.length ? Math.max(...indices) : null, mudou }
}

async function colar(data: any[], bloco: boolean, lugar: number | null) {
    const a = aberto()
    if (!a) return void newToast("Nada foi colado: abra um culto primeiro.")
    if (!a.modelo && soLeitura(a.projeto)) return void newToast("Nada foi colado: este culto é só leitura.")
    if (a.projeto.sectionsLocked) return void newToast("Nada foi colado: o roteiro está travado.")
    const lista: any[] = a.projeto.shows || []
    const destino = destinoDoColar(lista, bloco, lugar)
    if ("recusa" in destino) return void newToast(destino.recusa)
    const novos = prepararColagem(clone(data), () => uid(5))
    if (!novos.length) return void newToast("Nada foi colado: não há o que colar.")
    const biblias = await duplicarBiblias(novos)
    if (!biblias) return
    // a lista pode ter mudado enquanto a Bíblia abria
    const agora = aberto()
    if (!agora || agora.id !== a.id || (agora.projeto.shows || []) !== lista) return void newToast("Nada foi colado: o roteiro mudou durante a preparação. Cole de novo.")
    if (biblias.length) {
        history({
            id: "SHOWS",
            newData: { data: biblias, semLimpar: true },
            location: { page: "show" }
        })
        for (const b of biblias) gravarNoDisco(b.id)
    }
    const nova = [...lista.slice(0, destino.indice), ...novos, ...lista.slice(destino.indice)]
    history({
        id: "UPDATE",
        newData: { key: "shows", data: nova },
        oldData: { id: a.id },
        location: {
            page: "show",
            id: a.modelo ? "project_template" : "project_key"
        }
    })
    const s = secaoDe(nova, destino.indice - 1)
    const onde = bloco ? (destino.indice > 0 && s >= 0 ? nomeDoBloco(nova[s]) : null) : s >= 0 ? nomeDoBloco(nova[s]) : null
    let aviso = textoDoColado(bloco ? nomeDoBloco(novos[0]) : null, novos.length, onde)
    if (!bloco && soSecoes(novos)) aviso += " · Para levar os itens junto, use botão direito → Copiar bloco."
    // a passagem duplicada acabou de nascer: não confere
    const criados = new Set(biblias.map((b) => b.id))
    const faltam = await ausentes(oQueConferir(novos).filter((c) => !criados.has(c.chave)))
    if (faltam.length) {
        falhaAlta("roteiro-colar", `colado com itens que nao existem neste computador: ${faltam.join(", ")}`)
        aviso += ` · ${textoDosAusentes(faltam)}`
    }
    newToast(aviso)
}

/** os itens de colar do botão direito */
export function colarPeloMenu(contextElem: Element | null, como: "bloco" | "aqui" | "fim") {
    const c = get(clipboard)
    if (c.id !== "show" || !Array.isArray(c.data) || !c.data.length) return void newToast("Não há nada copiado do roteiro.")
    const a = aberto()
    const lista: any[] = a?.projeto?.shows || []
    const { indice, mudou } = como === "fim" ? { indice: null, mudou: false } : lugarDoMenu(contextElem, lista)
    if (mudou) return void newToast("O roteiro mudou. Abra o menu de novo.")
    colar(c.data, como !== "aqui" && temBlocoCopiado(), indice).catch((erro) => falhaAlta("roteiro-colar", erro))
}

/**
 * Ctrl+V (`modo` "colar", `data` = o clipboard) e Ctrl+D (`modo` "duplicar", `data` = a seleção) no roteiro. Gancho de clipboard.ts:
 * troca o "põe no fim do projeto" do FreeShow. Com bloco copiado, cola o bloco depois do bloco da seleção; itens vão para o fim do bloco
 * da seleção.
 */
export function colarNoRoteiro(data: any[], modo: "colar" | "duplicar"): void {
    if (get(activePage) !== "show") return void newToast("Abra o Mostrar para colar no roteiro.")
    if (!Array.isArray(data) || !data.length) return
    const bloco = modo === "colar" && temBlocoCopiado() && data === get(clipboard).data
    const { lugar, mudou } = lugarDaSelecao(modo === "duplicar" ? data : null, aberto()?.projeto?.shows || [])
    if (mudou) return void newToast("O roteiro mudou. Selecione de novo.")
    colar(data, bloco, lugar).catch((erro) => falhaAlta("roteiro-colar", erro))
}
