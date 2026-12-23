// Leiaute v2, fatia 6: o botao direito da biblioteca (Shows, Midia, Audio, Biblia, Sobreposicoes), dos itens do roteiro e dos blocos do roteiro.
// Registrado AQUI e nao em `contextMenus.ts`/`menuClick.ts`: os dois fazem parte do fecho de imports da janela de SAIDA (a ancora os vigia) e o operador
// so abre menu de contexto na janela principal. O registro e o mesmo de `aliancaMenusEditar.ts`: acrescenta itens e troca layouts nos mapas de
// `contextMenus.ts`; `ContextItem.svelte` chama `acaoDaBiblioteca` antes de `menuClick`.
//
// Cada layout trocado tem a lista do que SAIU do menu antigo e para onde foi (REMOVIDOS). Um item do layout antigo que nao esta no novo nem na lista
// acende a faixa de falha na hora (`falhaAlta`): nada some calado quando o upstream do FreeShow acrescenta um item.
import { get } from "svelte/store"
import { AudioPlayer } from "../../audio/audioPlayer"
import { playScripture } from "../drawer/bible/scripture"
import { activePopup, activeProject, contextActive, editingProjectTemplate, outLocked, overlays, projects, selected, showsCache } from "../../stores"
import { newToast } from "../../utils/common"
import { falhaAlta } from "../../utils/aliancaFalha"
import { porShowNoFim } from "../../utils/aliancaBiblioteca"
import { motivoSemCulto } from "../../utils/aliancaGaveta"
import { dispararNoAlvo } from "../../utils/aliancaGavetaToque"
import { blocosDe, criarAnteparo, criarEngolidor, itemContinuaLa, motivoDaTrava, moverBloco, moverItem, type AcaoDeBloco } from "../../utils/aliancaMenusBibliotecaLogica"
import { abrirItemDoRoteiro } from "../../utils/aliancaRoteiroClique"
import { MOTIVO_TRAVADA, tocarShowNoAr } from "../../utils/aliancaTocarNoAr"
import { deleteAction } from "../helpers/clipboard"
import { history } from "../helpers/history"
import { loadShows } from "../helpers/setShow"
import { swichProjectItem } from "../helpers/showActions"
import { getExtension, getMediaType } from "../helpers/media"
import { apagarDoComputador, tirarDaBiblioteca } from "../../utils/aliancaBibliotecaMidia"
import { caminhosDaSelecao, textoDaConfirmacao } from "../../utils/aliancaDestrutivoLogica"
import { porNoFimDoRoteiro, type RefDoRoteiro } from "../../utils/aliancaPortaRoteiro"
import { confirmCustom } from "../../utils/popup"
import { contextMenuItems, contextMenuLayouts, type ContextMenuItem } from "./contextMenus"
import { criarItensDaCategoria } from "./aliancaMenuCategoria"
import { criarItensDoCulto } from "./aliancaMenuCulto"
import { tela } from "../../utils/aliancaTela"
import { menuClick } from "./menuClick"

const ITENS: { [id: string]: ContextMenuItem } = {
    alianca_roteiro: { label: "＋ Adicionar ao roteiro", translate: false },
    // leva K (menus): sem o vermelho, que e estado "no ar" e nao acao de por no ar; o rotulo curto cabe na linha de 28 px
    alianca_agora: { label: "Mostrar agora", icon: "play", translate: false },
    alianca_agora_item: { label: "Mostrar agora", icon: "play", translate: false },
    alianca_subir: { label: "Mover para cima", icon: "up", iconColor: "#93f190", translate: false },
    alianca_descer: { label: "Mover para baixo", icon: "down", iconColor: "#93f190", translate: false },
    alianca_tirar: { label: "Tirar do roteiro", icon: "delete", iconColor: "#ff6b54", translate: false },
    alianca_titulo: { label: "Editar título", icon: "rename", iconColor: "#6effbe", translate: false },
    alianca_novo_bloco: { label: "Novo bloco", icon: "section", iconColor: "var(--secondary)", translate: false },
    // cabine-5: os 3 tipos foram para a raiz do menu da pasta de midia; sem o titulo "Tipo" do submenu, o rotulo diz o que e
    type_default: { label: "Tipo: Padrão", icon: "autofill", translate: false },
    type_background: { label: "Tipo: Plano de fundo", icon: "type_background", translate: false },
    type_foreground: { label: "Tipo: Primeiro plano", icon: "type_foreground", translate: false },
    // cabine-5: some do programa; o arquivo fica no computador (Ctrl+Z desfaz). "Apagar do computador" espera o aprovo do fecho (IPC da Lixeira)
    // leva 33 (B2): no Mostrar os dois somem de verdade (o ContextMenu so filtra itens com submenu: o getter `style` esconde a linha)
    alianca_tirar_bib: {
        label: "Tirar da biblioteca",
        icon: "remove",
        iconColor: "#ff6b54",
        translate: false,
        get style() {
            return get(tela) === "mostrar" ? "display: none;" : ""
        }
    },
    // cabine-5 (aprovado 19/nov): Lixeira do Windows, com a caixa de confirmacao nativa (leva 33: uma caixa so para o lote)
    alianca_apagar_pc: {
        label: "Apagar do computador",
        icon: "delete",
        iconColor: "#ff6b54",
        translate: false,
        get style() {
            return get(tela) === "mostrar" ? "display: none;" : ""
        },
        // leva K (menus): texto vermelho-claro so no que o Ctrl+Z nao desfaz (vai para a Lixeira do Windows)
        color: "var(--luz-vermelho-claro)"
    },
    // cabine 26/nov ("achei uma musica sem letra, queria apagar o show assim como apago midia"): pergunta antes (JanelaApagarShow); Ctrl+Z desfaz
    alianca_apagar_show: { label: "Apagar da biblioteca", icon: "delete", iconColor: "#ff6b54", translate: false }
}

import { NOVOS, REMOVIDOS, semDestinoPorLayout, type Layout } from "./aliancaMenusBibliotecaLayouts"
export { NOVOS, REMOVIDOS, semDestinoPorLayout }

// o alvo do botao direito (o listener mais abaixo o preenche); os itens da categoria de midia leem a categoria dele (leva 33)
let ultimoAlvo: Element | null = null

const antigos: Layout = {}
for (const k of Object.keys(NOVOS)) if (contextMenuLayouts[k]) antigos[k] = [...contextMenuLayouts[k]]
Object.assign(
    contextMenuItems,
    ITENS,
    criarItensDaCategoria(() => ultimoAlvo),
    // leva E (E4): "Mostrar na biblioteca" e "Adicionar no culto atual" no item de um culto anterior (aliancaMenuCulto.ts, livre, sem efeito de topo)
    criarItensDoCulto(() => ultimoAlvo)
)
Object.assign(contextMenuLayouts, NOVOS)
const sobras = semDestinoPorLayout(antigos)
for (const [layout, itens] of Object.entries(sobras)) falhaAlta("menu-biblioteca", `o menu "${layout}" tinha ${itens.join(", ")}, que o menu novo nao tem nem declarou (REMOVIDOS)`)

// ---------------------------------------------------------------- o alvo do botao direito

if (typeof window !== "undefined") {
    // captura: roda antes do `contextmenu` do ContextMenu.svelte. O alvo e o elemento mais interno (o que o clique do "Mostrar agora" refaz).
    window.addEventListener(
        "contextmenu",
        (e) => {
            const t = e.target instanceof Element ? e.target : null
            if (t && !t.closest(".contextMenu")) ultimoAlvo = t
        },
        true
    )
}

// ---------------------------------------------------------------- o anteparo (revisao da fatia 6, achado 2)

// O 1o toque num item fecha o menu; o 2o toque de um duplo clique cairia no que estava embaixo (um slide, o ▶ de outra linha: o mesmo desenho do
// incidente de 09/ago). Por ~250 ms, so sobre o retangulo que o menu ocupava, o toque e engolido. Transparente: nao desenha nada, nao fica no caminho
// de um clique fora do retangulo nem depois do prazo. Os toques que ainda caem no menu em fade tambem sao engolidos (a acao nao roda 2x).
const anteparo = criarAnteparo(250)
const GESTOS_DE_TOQUE = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick"]
if (typeof window !== "undefined") {
    window.addEventListener(
        "click",
        (e) => {
            const menu = e.target instanceof Element ? e.target.closest(".contextMenu") : null
            if (menu) anteparo.armar(menu.getBoundingClientRect(), performance.now())
        },
        true
    )
    for (const tipo of GESTOS_DE_TOQUE)
        window.addEventListener(
            tipo,
            (e) => {
                const me = e as MouseEvent
                if (me.button !== 0 || !anteparo.engole({ x: me.clientX, y: me.clientY }, performance.now())) return
                const noMenu = e.target instanceof Element && !!e.target.closest(".contextMenu")
                if (noMenu && get(contextActive)) return // o menu segue aberto: o toque e dele
                e.preventDefault()
                e.stopImmediatePropagation()
                e.stopPropagation()
            },
            true
        )
}

// ---------------------------------------------------------------- as acoes

type Sel = { id?: string | null; data: any[] } | null
type Chamada = { id: string; menu: ContextMenuItem; contextElem: HTMLElement | null; sel: Sel }

const engolir = criarEngolidor(400)
const classeDoMenu = (el: HTMLElement | null): string => [...(el?.classList || [])].find((c) => c.startsWith("#")) || ""
const marca = (el: HTMLElement | null, nome: string) => (el as any)?.closest?.(`[${nome}]`)?.getAttribute?.(nome) ?? null

/**
 * o item de roteiro em que o botao direito foi dado: pela marca `data-indice` do botao, nunca pela selecao (com varios selecionados age no clicado).
 * Confere tambem o `data-id`: se o roteiro mudou com o menu aberto (Sirvo, outro PC, Ctrl+Z) a posicao pode ser de OUTRO item; entao recusa com um aviso.
 */
function itemDoRoteiro(contextElem: HTMLElement | null) {
    const bruto = marca(contextElem, "data-indice")
    const indice = bruto === null || bruto === "" ? NaN : Number(bruto)
    const idMarcado = marca(contextElem, "data-id")
    const projetoId = get(activeProject)
    const lista: any[] = (projetoId && get(projects)[projetoId]?.shows) || []
    if (!idMarcado || !Number.isInteger(indice)) {
        falhaAlta("menu-roteiro", `o botao do item do roteiro nao traz data-indice/data-id (${bruto}/${idMarcado})`)
        return null
    }
    if (!itemContinuaLa(lista, indice, idMarcado)) {
        newToast("O roteiro mudou. Abra o menu de novo.")
        return null
    }
    return { projetoId: projetoId!, lista, indice, item: lista[indice] }
}

function roteiroTravado(projetoId: string, item: any, acao: AcaoDeBloco = "estrutura"): string {
    return motivoDaTrava(get(projects)[projetoId], item, acao, !!get(editingProjectTemplate))
}

function gravarLista(projetoId: string, nova: any[]) {
    history({ id: "UPDATE", newData: { key: "shows", data: nova }, oldData: { id: projetoId }, location: { page: "show", id: "project_key" } })
}

/** o item da biblioteca para o roteiro: a porta unica do "+ roteiro" (revisao 27/nov, 02#3), o mesmo caminho do ＋ de cada cartao e da linha */
function paraORoteiro(classe: string, contextElem: HTMLElement | null, sel: Sel) {
    const motivo = motivoSemCulto()
    if (motivo) return newToast(`Não entrou no roteiro: ${motivo}`)
    if (classe === "#show_drawer") {
        const id = marca(contextElem, "data-show")
        if (!id) return falhaAlta("menu-biblioteca", "a linha de show nao tem data-show")
        const r = porShowNoFim(id)
        if (!r.entrou && r.motivo) newToast(`Não entrou no roteiro: ${r.motivo}`)
        return
    }
    const dados = (sel?.data || []).filter((d) => d !== null && d !== undefined)
    // a selecao e lida na hora do clique no item do menu: se a lista se refez nesse meio tempo nao ha nada selecionado, e isso e normal (achado 10)
    if (!dados.length) return void newToast("A seleção mudou. Abra o menu de novo.")
    const refs: RefDoRoteiro[] = []
    for (const d of dados) {
        if (classe === "#media_card") {
            const path: string = d.path || ""
            refs.push({ id: path, name: d.name, type: getMediaType(getExtension(path)) })
        } else if (classe.startsWith("#audio_button")) {
            refs.push({ id: d.path || "", name: d.name, type: "audio" })
        } else if (classe.startsWith("#overlay_card")) {
            refs.push({ id: d, name: get(overlays)[d]?.name || "", type: "overlay" })
        } else return falhaAlta("menu-biblioteca", `${classe}: sem destino para ＋ roteiro`)
    }
    // todos juntos: uma entrada de historico, antes do rodape do Sirvo, sem abrir o ultimo
    porNoFimDoRoteiro(refs)
}

/**
 * O elemento do ITEM da biblioteca que recebe o clique de "Mostrar agora": o proprio `.context` quando ele e o cartao (`.card`) ou o botao da linha;
 * quando o `.context` e um envoltorio (sobreposicao, acao) o cartao/botao de dentro. Nunca um icone interno.
 */
const TOCAR = '[data-acao="tocar-ao-ar"]'
function alvoDoItem(contextElem: HTMLElement | null): HTMLElement | null {
    if (!contextElem) return null
    // as portas com ▶ (`TocarAgora`) tocam pelo ▶: e o caminho unico do gesto deliberado, dentro do item ou na linha que o envolve
    const tocar = (contextElem.querySelector(TOCAR) || contextElem.closest("[data-tocavel]")?.querySelector(TOCAR)) as HTMLElement | null
    if (tocar) return tocar
    if (contextElem.matches(".card, button")) return contextElem
    return (contextElem.querySelector(".card") as HTMLElement | null) || (contextElem.querySelector("button") as HTMLElement | null) || contextElem
}

/** "Mostrar agora" (sem pôr no roteiro): o que o clique da biblioteca fazia antes da fatia 6, sem tocar no roteiro */
function mostrarAgora(classe: string, contextElem: HTMLElement | null) {
    if (get(outLocked)) return void newToast(MOTIVO_TRAVADA)
    if (classe === "#show_drawer") {
        const id = marca(contextElem, "data-show")
        if (!id) return falhaAlta("menu-biblioteca", "a linha de show nao tem data-show")
        if (engolir("agora:" + id, performance.now())) return
        void tocarShowNoAr(id, { entrarNoRoteiro: false })
        return
    }
    const alvo = ultimoAlvo
    const item = alvoDoItem(contextElem)
    if (item && engolir("agora:" + classe + ":" + ((item.closest(".main, .action") || item).textContent || "").trim().slice(0, 80), performance.now())) return
    // versiculo: nao se refaz gesto (com a Biblia ja no ar o duplo clique devolve false e nada ia ao ar: revisao da fatia 6, achado 1). A selecao ja
    // andou para o versiculo do botao direito; `playScripture` poe a selecao no telao, no ar ou nao.
    if (classe.startsWith("#scripture")) {
        if (!alvo?.closest?.(".verse")) return void newToast("Clique com o botão direito em cima de um versículo")
        void playScripture()
        return
    }
    // idempotente (revisao da fatia 6, achado 9): o clique do cartao ALTERNA (no ar -> tira); "Mostrar agora" repetido nao pode tirar do ar o que
    // o operador acabou de mandar. O cartao (Card.svelte) marca `.main.active` quando o item esta numa saida.
    if (item?.closest(".main.active")) return void newToast("Já está no ar")
    // o clique vai no ITEM (o cartao, a linha), nunca no elemento mais interno sob o ponteiro: um botao direito em cima da estrela/tag/filtro do
    // cartao refazia o clique do ICONE (tirava o favorito) e nada ia ao ar (revisao da fatia 6, achado 6)
    if (!dispararNoAlvo(item, "click") && item) newToast("A lista mudou. Abra o menu de novo.")
}

/** "Mostrar agora" de um item que JA esta no roteiro (nao mexe no roteiro) */
function mostrarAgoraDoItem(contextElem: HTMLElement | null, sel: Sel) {
    const r = itemDoRoteiro(contextElem)
    if (!r) return
    if (get(outLocked)) return void newToast(MOTIVO_TRAVADA)
    if (engolir("agora-item:" + r.projetoId + ":" + r.indice, performance.now())) return
    const tipo = (r.item.type || "show") as string
    if (tipo === "show") {
        // o item do roteiro tem o SEU leiaute gravado e o centro tem que mostrar ESSE item (a mesma musica duas vezes, com arranjos diferentes): aplica o
        // leiaute do item, abre o item e so entao manda ao ar (revisao da fatia 6, achado 11)
        const { indice, item } = r
        // a promessa e acompanhada (revisao 27/nov, 02#5): o try/catch de `acaoDaBiblioteca` nao alcanca o que falha depois do primeiro await
        ;(async () => {
            await loadShows([item.id])
            if (get(showsCache)[item.id]) swichProjectItem(indice, item.id)
            abrirItemDoRoteiro(item, indice)
            await tocarShowNoAr(item.id, { entrarNoRoteiro: false })
        })().catch((erro) => {
            falhaAlta("menu-roteiro", erro)
            newToast("Não foi ao ar: o item do roteiro falhou ao abrir (veja a faixa de falha)")
        })
        return
    }
    if (tipo === "audio") return void AudioPlayer.start(r.item.id, { name: r.item.name })
    if (tipo === "video" || tipo === "image") return menuClick("play", false, contextMenuItems.play, contextElem as any, null, { id: "show", data: [{ id: r.item.id, type: tipo, index: r.indice }] } as any)
    falhaAlta("menu-roteiro", `"Mostrar agora" nao existe para itens do tipo ${tipo}`)
    void sel
}

/**
 * "Tirar da biblioteca" e "Apagar do computador" (revisao 27/nov, 02#6): so a SELECAO que o operador ve (nunca os marcados de outras categorias
 * fora da tela, que `alvosDoMenu` junta). O "Tirar" confirma aqui, na tela, com quantos e quais. O "Apagar" (leva 33) confirma numa caixa so do
 * Windows, no processo principal, para o lote inteiro (sem a confirmacao da tela antes). No Mostrar nenhum dos dois roda.
 */
function destrutivo(acao: "tirar" | "apagar", sel: Sel) {
    if (get(tela) === "mostrar") return void newToast("Em Mostrar a biblioteca não muda. No Editar, abra Biblioteca, embaixo.")
    const caminhos = caminhosDaSelecao(sel?.data)
    if (!caminhos.length) return void newToast("A seleção mudou. Abra o menu de novo.")
    const pedir = acao === "apagar" ? Promise.resolve(true) : confirmCustom(textoDaConfirmacao(acao, caminhos))
    pedir
        .then(async (sim) => {
            if (!sim) return
            // revisao M6: a tela pode ter ido para o Mostrar com a confirmacao aberta; um aviso so, o mesmo da entrada
            if (get(tela) === "mostrar") return void newToast("Em Mostrar a biblioteca não muda. No Editar, abra Biblioteca, embaixo.")
            if (acao === "tirar") {
                if (!tirarDaBiblioteca(caminhos)) newToast("Nada foi tirado: esses arquivos já não estavam na biblioteca")
            } else await apagarDoComputador(caminhos)
        })
        .catch((erro) => falhaAlta("menu-biblioteca", erro))
}

function mover(contextElem: HTMLElement | null, delta: -1 | 1) {
    const r = itemDoRoteiro(contextElem)
    if (!r) return
    const trava = roteiroTravado(r.projetoId, r.item)
    if (trava) return void newToast(trava)
    const nova = r.item.type === "section" ? moverBloco(r.lista, r.indice, delta) : moverItem(r.lista, r.indice, delta)
    if (!nova) return void newToast(delta < 0 ? "já está no começo" : "já está no fim")
    gravarLista(r.projetoId, nova)
}

function tirar(contextElem: HTMLElement | null) {
    const r = itemDoRoteiro(contextElem)
    if (!r) return
    const trava = roteiroTravado(r.projetoId, r.item)
    if (trava) return void newToast(trava)
    // a MESMA porta do Delete e do x da lista (revisao da fatia 6, achado 3): mantem o rodape "Fora do roteiro", avisa o Sirvo da musica tirada,
    // deixa o rastro "tirado · Desfazer" e nao tira show privado. De bloco sai so o cabecalho; os itens ficam e passam ao bloco de cima.
    deleteAction({ id: "show", data: [{ index: r.indice }] })
}

const ACOES: { [id: string]: (c: Chamada) => void } = {
    alianca_roteiro: ({ contextElem, sel }) => paraORoteiro(classeDoMenu(contextElem), contextElem, sel),
    alianca_agora: ({ contextElem }) => mostrarAgora(classeDoMenu(contextElem), contextElem),
    alianca_agora_item: ({ contextElem, sel }) => mostrarAgoraDoItem(contextElem, sel),
    alianca_subir: ({ contextElem }) => mover(contextElem, -1),
    alianca_descer: ({ contextElem }) => mover(contextElem, 1),
    alianca_tirar: ({ contextElem }) => tirar(contextElem),
    alianca_tirar_bib: ({ sel }) => destrutivo("tirar", sel),
    alianca_apagar_pc: ({ sel }) => destrutivo("apagar", sel),
    alianca_apagar_show: ({ contextElem }) => {
        const id = marca(contextElem, "data-show")
        if (!id) return falhaAlta("menu-biblioteca", "a linha de show nao tem data-show")
        selected.set({ id: "show_drawer", data: [{ id }] })
        activePopup.set("delete_show")
    },
    alianca_titulo: ({ contextElem }) => {
        const r = itemDoRoteiro(contextElem)
        if (!r) return
        const trava = roteiroTravado(r.projetoId, r.item)
        if (trava) return void newToast(trava)
        // o editor do bloco e o do centro (Section.svelte): abre o bloco e poe o cursor no titulo
        abrirItemDoRoteiro(r.item, r.indice)
        let tentativas = 0
        const focar = () => {
            const campo = document.getElementById("sectionTitle")?.querySelector("input") as HTMLInputElement | null
            if (campo) return void (campo.focus(), campo.select())
            if (++tentativas < 10) return void setTimeout(focar, 60)
            falhaAlta("menu-roteiro", "o editor do bloco nao abriu no centro (sem campo de titulo)")
        }
        setTimeout(focar, 60)
    },
    alianca_novo_bloco: ({ contextElem }) => {
        const r = itemDoRoteiro(contextElem)
        if (!r) return
        const trava = roteiroTravado(r.projetoId, r.item, "novo")
        if (trava) return void newToast(trava)
        // o novo bloco entra logo DEPOIS do bloco clicado (depois do ultimo item dele), nao no meio dele
        const { lead, blocos } = blocosDe(r.lista)
        let fim = lead.length
        for (const b of blocos) {
            fim += b.length
            if (b[0] === r.item) break
        }
        // a mesma entrada de historico do "nova secao" do FreeShow; o `select` dela abre o bloco novo no centro e poe o cursor no titulo
        history({ id: "UPDATE", newData: { key: "shows", index: fim }, oldData: { id: r.projetoId }, location: { page: "show", id: "section" } })
    }
}

/** true = o clique era de um item daqui e foi tratado; false = segue para `menuClick` (ou para o `aliancaMenusEditar`) */
export function acaoDaBiblioteca(chamada: Chamada): boolean {
    const acao = ACOES[chamada.id]
    if (!acao) return false
    try {
        acao(chamada)
    } catch (erro) {
        falhaAlta("menu-biblioteca", erro)
    }
    return true
}
