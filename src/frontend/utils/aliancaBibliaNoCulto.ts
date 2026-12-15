// AliancaShow (cabine 27/nov, "como eu ponho um capitulo ou uma serie de versiculos no culto?"): o botao "＋ roteiro" da Biblia.
// Monta um show com a selecao atual (com o modelo da Biblia) e o poe no FIM do roteiro, sem abrir nada e sem tocar no telao. O mesmo
// caminho do "Por no culto" das marcacoes (aliancaGaveta.porNoCulto): criar o show e por no culto sao 2 entradas do historico (o 1o
// Ctrl+Z tira do roteiro, o 2o apaga o show).
// Revisao 27/nov (02#3, 02#5): entra pela porta unica (aliancaPortaRoteiro: antes do rodape do Sirvo, sem abrir), um clique por vez
// (o segundo clique enquanto a Biblia monta e recusado, com aviso) e nada volta calado: culto que mudou ou show que nao montou viram aviso.
// Cabine 30/nov: o mesmo caminho atende o "＋ Adicionar ao roteiro" do botao direito (versiculos e capitulo inteiro) e o Enter da busca
// da Biblia, que antes criavam o show logo depois do item aberto (no Louvor) e o abriam (aliancaBibliaRoteiroLogica explica). Com a
// Biblia no ar a gaveta volta ao versiculo do ar no fim (o proximo "avancar" anda a partir da selecao da gaveta).
// Vigia de 10 s: a Biblia por API que nunca responde cancelava nada e prendia o pedido (e o andar) pelo resto do culto.
//
// Revisao 30/nov (3a, o capitulo pela raiz): o botao direito no numero do capitulo NAO abre mais o capitulo nem seleciona os versiculos (o
// FreeShow selecionava todos, e com a Biblia no ar o andar saia dessa selecao e mandava capitulos inteiros ao telao; cada tentativa de
// adivinhar no fecho do menu se o operador tinha escolhido outra coisa tinha um buraco). Agora o botao direito so GUARDA a marca (aba, Biblia,
// livro, capitulo) e abre o menu; Esc ou clique fora = nada aconteceu. O "＋" monta o capitulo SEM mexer na gaveta:
//   - getActiveScripturesContent/getScriptureShow (scripture.ts, fecho) leem livro e capitulos SO do store `activeScripture` (e a Biblia da
//     aba da gaveta); nenhum ajudante fora do fecho recebe livro/capitulo por parametro. A unica via fora do fecho e EMPRESTAR o store: troca
//     por um objeto `temp` com o capitulo inteiro durante a montagem e devolve o anterior no fim (sucesso, recusa, erro ou vigia), so se o store
//     ainda e o `temp` por identidade (qualquer troca do operador grava um objeto novo e fica). O Scripture.svelte le o store so ao montar a
//     gaveta (`referenciaAoMontarAGaveta` devolve a selecao anterior durante o emprestimo), entao a gaveta nao se mexe.
//   - Durante o emprestimo (`bibliaEmEspera`) tudo o que le o store e iria ao telao fica parado com aviso: o andar (setas, remoto, botoes,
//     no _moveSelection), Ctrl+R, Ctrl+Enter, Enter da busca, ▶, "Mostrar agora", o duplo clique na aba, o "Marcar" e o Ctrl+N.
//   - Limites conhecidos (fora do botao direito): o painel ScriptureInfo mostra o capitulo emprestado por um instante (so leitura); o Ctrl+N
//     com a gaveta da Biblia fechada (shortcuts.ts, fecho) leria o emprestimo; "Selecionar tudo" com a Biblia no ar anda em blocos do
//     capitulo (FreeShow).
//
// Aprovo 3 (Andre 30/nov): o que vai ao roteiro e um versiculo por slide. getScriptureShow(conteudo, true) (parametro novo em scripture.ts,
// fecho) pede 1 versiculo por slide sem "smart split" e SEM trocar o scriptureSettings (store persistido: um playScripture nessa janela
// usaria o agrupamento trocado). O ao vivo (playScripture, onlyOne) segue com os ajustes da Biblia do operador; arrastar a Biblia para o
// roteiro (dropActions.ts) tambem e um por slide.
import { get } from "svelte/store"
import { uid } from "uid"
import { getActiveScripturesContent, getScriptureShow, loadJsonBible } from "../components/drawer/bible/scripture"
import { history } from "../components/helpers/history"
import { activeProject, activeScripture, drawerTabsData, openScripture, scriptureHistory, scriptures } from "../stores"
import { newToast } from "./common"
import { classeDoMenu, conferirCapitulo, mesmaReferencia, pedidoDaBibliaNoMenu, versiculosDoCapitulo, voltaParaONoAr, type MarcaDoCapitulo, type RefDaGaveta } from "./aliancaBibliaRoteiroLogica"
import { bibliaNaSaidaDeLeitura } from "./aliancaBibliaSetas"
import { falhaAlta } from "./aliancaFalha"
import { motivoSemCulto } from "./aliancaGaveta"
import { gravarNoDisco } from "./aliancaGravarShow"
import { porNoBloco, type DestinoDoRoteiro } from "./aliancaPortaRoteiro"
import { escolherBloco } from "./aliancaEscolherBloco"

// o pedido que a Biblia esta montando (0 = nenhum). Numerado: o vigia cancela um pedido preso e a resposta atrasada dele nao age mais
let montagemViva = 0
let montagens = 0
/** quanto a montagem pode demorar antes de o vigia cancelar o pedido */
export const PRAZO_DA_MONTAGEM_MS = 10_000
/** o aviso do passo descartado sai no maximo uma vez neste intervalo (o remoto pode mandar varios passos seguidos) */
export const INTERVALO_DO_AVISO_MS = 3_000

export const AVISO_ANDAR = "A Bíblia está montando o capítulo; tente de novo em instantes."
export const AVISO_TOCAR = "A Bíblia está montando o capítulo para o roteiro; nada vai ao ar até terminar. Tente de novo em instantes."
export const AVISO_OCUPADO = "A Bíblia ainda está montando o anterior; tente de novo em instantes."
export const AVISO_SEM_MARCA = "Clique com o botão direito em cima do número do capítulo"

type Selecao = { id?: string; reference?: RefDaGaveta }
// o store `activeScripture` emprestado ao capitulo do "＋": `temp` e o objeto posto, `anterior` o que volta, `dono` a montagem que emprestou
let emprestimo: { dono: number; anterior: Selecao; temp: Selecao } | null = null

const abaDaGaveta = () => get(drawerTabsData).scripture?.activeSubTab || ""

/** com a Biblia no ar, a gaveta volta ao versiculo que esta no ar, sem tocar (o avancar le a selecao da gaveta) */
function voltarAoNoAr() {
    const reabrir = voltaParaONoAr({
        noAr: bibliaNaSaidaDeLeitura(),
        aba: abaDaGaveta(),
        ultimoTocado: get(scriptureHistory).at(-1),
        selecao: get(activeScripture).reference
    })
    if (reabrir) openScripture.set(reabrir)
}

/**
 * A Biblia esta montando um capitulo com o store emprestado? Enquanto sim, o andar e todo envio da gaveta ao telao esperam: eles leriam o
 * capitulo inteiro do emprestimo.
 */
export function bibliaEmEspera(): boolean {
    return emprestimo !== null
}

/** o store ainda e o objeto emprestado (o operador nao trocou a selecao)? O clique no versiculo troca a selecao antes de tocar; se nao trocou, nao toca */
export function selecaoEmprestada(): boolean {
    return !!emprestimo && get(activeScripture) === emprestimo.temp
}

/** a selecao com que o Scripture.svelte comeca ao montar (a gaveta remontada durante o emprestimo nao nasce no capitulo emprestado) */
export function referenciaAoMontarAGaveta(): RefDaGaveta | undefined {
    return emprestimo ? emprestimo.anterior.reference : get(activeScripture).reference
}

let ultimoAvisoDoAndar = -Infinity
/** o passo do andar (seta, remoto, botoes) foi descartado pela espera? Avisa no maximo uma vez a cada INTERVALO_DO_AVISO_MS */
export function andarEmEspera(): boolean {
    if (!bibliaEmEspera()) return false
    const agora = Date.now()
    if (agora - ultimoAvisoDoAndar >= INTERVALO_DO_AVISO_MS) {
        ultimoAvisoDoAndar = agora
        newToast(AVISO_ANDAR)
    }
    return true
}

/** o envio direto ao telao (Ctrl+R, Ctrl+Enter, ▶, "Mostrar agora"...) foi recusado pela espera? Avisa sempre: foi um clique do operador */
export function tocarEmEspera(): boolean {
    if (!bibliaEmEspera()) return false
    newToast(AVISO_TOCAR)
    return true
}

// um toque do versiculo (agendado pelo andar ou pelo openVerse) recusado durante o emprestimo: a gaveta ja andou e o telao nao (revisao 30/nov, 4a)
let toqueRecusado = false
/**
 * O toque do versiculo encontrou o store ainda emprestado? Recusa com aviso e marca: na devolucao a gaveta volta ao versiculo do ar,
 * senao a proxima seta pularia o versiculo recusado no telao.
 */
export function toqueNoEmprestimo(): boolean {
    if (!selecaoEmprestada()) return false
    toqueRecusado = true
    newToast(AVISO_TOCAR)
    return true
}

/** devolve o store emprestado pela montagem `dono` (so se ninguem o trocou: a selecao nova do operador fica) */
function devolverSelecao(dono: number) {
    const e = emprestimo
    if (!e || e.dono !== dono) return
    emprestimo = null
    if (get(activeScripture) === e.temp) activeScripture.set(e.anterior)
    if (toqueRecusado) {
        toqueRecusado = false
        voltarAoNoAr()
    }
}

/**
 * Por que o pedido nao entrou, quando importa para quem chamou: "semCulto" e "ocupado" voltam antes de montar (a selecao nao foi tocada);
 * "mudou" = o operador fez uma selecao nova enquanto a Biblia montava (ela fica: nao e descartada pela volta ao versiculo do ar).
 * null = montou (entrando ou nao no roteiro) ou falhou no meio.
 */
type Recusa = "semCulto" | "ocupado" | "mudou" | null
type Resultado = { id: string | null; recusa: Recusa }
const NADA: Resultado = { id: null, recusa: null }

// Leva J (André 14/dez): a passagem entra no FIM DO BLOCO escolhido. Sem bloco dado (o botão "＋ roteiro" e o Enter da busca, no Scripture.svelte,
// que não muda) o seletor "Adicionar em qual bloco?" abre ANTES de montar: o prazo de 10 s da montagem só começa depois da escolha.
const ehDestino = (x: unknown): x is DestinoDoRoteiro => !!x && typeof x === "object" && ("cabecalhoId" in (x as any) || "semBlocos" in (x as any))

/** pergunta o bloco (a não ser que já venha); null = cancelou ou não dá */
async function destinoDaBiblia(dado: unknown, oQue: string): Promise<DestinoDoRoteiro | null> {
    if (ehDestino(dado)) return dado
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        return null
    }
    if (montagemViva) {
        newToast(AVISO_OCUPADO)
        return null
    }
    return (await escolherBloco({ subtitulo: oQue }))?.destino || null
}

/** a selecao da gaveta no roteiro (o botao "＋ roteiro", o Enter da busca e o "＋" dos versiculos). O botao chama com o evento do clique: pergunta o bloco */
export async function bibliaNoRoteiro(destino?: unknown): Promise<string | null> {
    const onde = await destinoDaBiblia(destino, "Versículos selecionados da Bíblia")
    if (!onde) return null
    const r = await porNoRoteiro(null, onde)
    // a selecao e a do operador: so volta ao versiculo do ar depois de montar com ela (recusado antes, ou trocada por ele no meio, fica)
    if (r.recusa === null) voltarAoNoAr()
    return r.id
}

/** o capitulo inteiro do botao direito no bloco, sem mexer na gaveta (nada a voltar no fim) */
export async function capituloNoRoteiro(marca: MarcaDoCapitulo, destino?: DestinoDoRoteiro): Promise<string | null> {
    const onde = await destinoDaBiblia(destino, `Capítulo ${marca.capitulo} inteiro`)
    if (!onde) return null
    return (await porNoRoteiro(marca, onde)).id
}

async function porNoRoteiro(marca: MarcaDoCapitulo | null, destino: DestinoDoRoteiro): Promise<Resultado> {
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        return { id: null, recusa: "semCulto" }
    }
    // clique repetido enquanto a Biblia monta: o primeiro pedido segue, este nao vira um segundo show (e o operador sabe)
    if (montagemViva) {
        newToast(AVISO_OCUPADO)
        return { id: null, recusa: "ocupado" }
    }
    const minha = ++montagens
    montagemViva = minha
    const selecao = get(activeScripture).reference
    let vigia: ReturnType<typeof setTimeout> | undefined
    const prazo = new Promise<Resultado>((fim) => {
        vigia = setTimeout(() => {
            if (montagemViva !== minha) return
            montagemViva = 0
            falhaAlta("biblia-roteiro", `a Biblia nao respondeu em ${PRAZO_DA_MONTAGEM_MS / 1000} s (pedido cancelado)`)
            newToast("Não entrou no roteiro: a Bíblia não respondeu. As setas da Bíblia voltaram a andar; tente de novo.")
            // a selecao trocada pelo operador nesse meio tempo fica (como no "mudou" da montagem)
            fim({
                id: null,
                recusa: marca || mesmaReferencia(selecao, get(activeScripture).reference) ? null : "mudou"
            })
        }, PRAZO_DA_MONTAGEM_MS)
    })
    try {
        return await Promise.race([marca ? montarCapitulo(minha, marca, destino) : montarSelecao(minha, selecao, destino), prazo])
    } catch (erro) {
        falhaAlta("biblia-roteiro", erro)
        newToast("Não entrou no roteiro: a Bíblia falhou (veja a faixa de falha)")
        return NADA
    } finally {
        clearTimeout(vigia)
        if (montagemViva === minha) montagemViva = 0
        // o capitulo: o store emprestado volta em qualquer fim (sucesso, recusa, erro, vigia)
        devolverSelecao(minha)
    }
}

/** a selecao da gaveta (botao "＋ roteiro", Enter da busca, "＋" dos versiculos) */
async function montarSelecao(minha: number, selecao: RefDaGaveta | undefined, destino: DestinoDoRoteiro): Promise<Resultado> {
    // o vigia ja cancelou este pedido: a resposta atrasada da Biblia nao vira show nem entra no roteiro
    const cancelado = () => montagemViva !== minha
    const aba = abaDaGaveta()
    const projetoId = get(activeProject)
    const conteudo = await getActiveScripturesContent()
    if (cancelado()) return NADA
    if (!conteudo?.[0]?.activeVerses?.[0]?.length) {
        newToast("selecione os versículos primeiro")
        return NADA
    }
    // um versiculo por slide no roteiro (aprovo 3); o ao vivo segue com os ajustes da Biblia
    const show = await getScriptureShow(conteudo, true)
    if (cancelado()) return NADA
    if (!show) return naoMontou()
    // a Biblia le o livro e o capitulo da gaveta (e a Biblia da aba) durante a montagem: outro clique ou outra aba misturaria duas passagens
    if (!mesmaReferencia(selecao, get(activeScripture).reference) || abaDaGaveta() !== aba) {
        newToast("Não entrou no roteiro: a seleção da Bíblia mudou enquanto montava. Clique de novo.")
        return { id: null, recusa: "mudou" }
    }
    return gravarNoRoteiro(show, projetoId, destino)
}

/** o capitulo inteiro, com o store emprestado (o cabecalho explica por que e a unica via fora do fecho) */
async function montarCapitulo(minha: number, marca: MarcaDoCapitulo, destino: DestinoDoRoteiro): Promise<Resultado> {
    const cancelado = () => montagemViva !== minha
    const outraBiblia = (): Resultado => {
        newToast("Não entrou no roteiro: a Bíblia aberta na gaveta mudou. Clique de novo no número do capítulo.")
        return { id: null, recusa: "mudou" }
    }
    if (abaDaGaveta() !== marca.aba) return outraBiblia()
    const projetoId = get(activeProject)

    // quantos versiculos tem o capitulo: da mesma Biblia que o getActiveScripturesContent le primeiro (a 1a da colecao; loadJsonBible
    // devolve null para a colecao). O getActiveScripturesContent expande sozinho os versiculos partidos.
    const primeira = get(scriptures)[marca.aba]?.collection?.versions?.[0] || marca.aba
    let versiculos: number[] = []
    try {
        const biblia = await loadJsonBible(primeira)
        const livro = await biblia?.getBook(marca.livro as number)
        const capitulo = await livro?.getChapter(Number(marca.capitulo))
        versiculos = versiculosDoCapitulo(capitulo?.data?.verses)
    } catch (erro) {
        console.error("AliancaShow: capitulo da Biblia nao carregou", erro)
    }
    if (cancelado()) return NADA
    if (!versiculos.length) {
        newToast("Não entrou no roteiro: não consegui ler esse capítulo da Bíblia.")
        return NADA
    }
    if (abaDaGaveta() !== marca.aba) return outraBiblia()

    // o emprestimo: daqui ate o finally do porNoRoteiro o store e o capitulo inteiro (sincrono desde o `cancelado` acima: o vigia nao corre no meio)
    const temp: Selecao = {
        id: marca.biblia,
        reference: {
            book: marca.livro,
            chapters: [marca.capitulo],
            verses: [versiculos]
        }
    }
    emprestimo = { dono: minha, anterior: get(activeScripture), temp }
    toqueRecusado = false
    activeScripture.set(temp)
    const mexeu = (): Resultado | null => {
        if (abaDaGaveta() !== marca.aba) return outraBiblia()
        if (get(activeScripture) === temp) return null
        // o operador trocou a selecao (ou a gaveta remontou) no meio: a Biblia pode ter lido a selecao nova; a dele fica
        newToast("Não entrou no roteiro: a seleção da Bíblia mudou enquanto montava o capítulo. Clique de novo.")
        return { id: null, recusa: "mudou" }
    }

    const conteudo = await getActiveScripturesContent()
    if (cancelado()) return NADA
    const antes = mexeu()
    if (antes) return antes
    const falta = conferirCapitulo({
        conteudo: conteudo?.[0],
        livro: marca.livro,
        capitulo: marca.capitulo,
        versiculos: versiculos.length
    })
    if (falta) {
        newToast(falta)
        return NADA
    }
    // um versiculo por slide no roteiro (aprovo 3); o ao vivo segue com os ajustes da Biblia
    const show = await getScriptureShow(conteudo, true)
    if (cancelado()) return NADA
    const depois = mexeu()
    if (depois) return depois
    if (!show) return naoMontou()
    devolverSelecao(minha)
    return gravarNoRoteiro(show, projetoId, destino)
}

function naoMontou(): Resultado {
    falhaAlta("biblia-roteiro", "a Biblia nao montou o show dos versiculos selecionados")
    newToast("Não entrou no roteiro: não consegui montar os versículos")
    return NADA
}

/** o show montado entra na biblioteca e no fim do bloco escolhido (pela porta unica) */
function gravarNoRoteiro(show: NonNullable<Awaited<ReturnType<typeof getScriptureShow>>>, projetoId: string | null, destino: DestinoDoRoteiro): Resultado {
    // o culto pode ter mudado enquanto a Biblia montava
    const depois = motivoSemCulto()
    if (depois) {
        newToast(`Não entrou no roteiro: ${depois}`)
        return NADA
    }
    if (get(activeProject) !== projetoId) {
        newToast("Não entrou no roteiro: o culto aberto mudou enquanto a Bíblia montava. Clique de novo.")
        return NADA
    }

    const id = uid()
    const nome = show.name || "Bíblia"
    history({
        id: "SHOWS",
        newData: { data: [{ id, show }], semLimpar: true },
        location: { page: "show" }
    })
    gravarNoDisco(id)
    const r = porNoBloco([{ id, type: "show", name: nome }], destino)
    // a porta ja disse o motivo; o show criado fica na biblioteca e isso tambem nao pode ser calado
    if (!r.entrou) newToast(`O show "${nome}" ficou só na biblioteca (Ctrl+Z apaga)`)
    return { id: r.entrou ? id : null, recusa: null }
}

// a marca do numero do capitulo em que o botao direito foi dado (Scripture.svelte, no `contextmenu` da lista de capitulos). null = o clique nao
// foi num numero (ou o livro ainda carregava): o "＋" so avisa.
let capituloDoMenu: MarcaDoCapitulo | null = null

/** Scripture.svelte, no `contextmenu` da lista de capitulos: so guarda a marca. Nao seleciona nada nem para o andar (nao ha o que desfazer) */
export function marcarCapituloDoMenu(marca: MarcaDoCapitulo | null) {
    capituloDoMenu = marca
}

/**
 * Leva J: "Adicionar ao roteiro → bloco" do botão direito da Bíblia (o submenu; aliancaMenuRoteiro chama). true = era da Bíblia e foi tratado.
 */
export function bibliaNoBloco(contextElem: HTMLElement | null, destino: DestinoDoRoteiro): boolean {
    const classe = classeDoMenu(contextElem?.classList)
    const pedido = pedidoDaBibliaNoMenu("alianca_roteiro", classe)
    if (!pedido) return false
    if (pedido === "selecao") {
        void bibliaNoRoteiro(destino)
        return true
    }
    const marca = capituloDoMenu
    capituloDoMenu = null
    if (!marca) newToast(AVISO_SEM_MARCA)
    else void capituloNoRoteiro(marca, destino)
    return true
}

/**
 * O clique num item da Biblia no botao direito (aliancaMenusItens.acaoDoMenuAlianca, antes da biblioteca, que nao tem destino para versiculos).
 * true = tratado aqui. "＋" nos versiculos: a selecao da tela (o botao direito num versiculo fora dela ja a trocou por ele); no capitulo: o
 * capitulo marcado inteiro. "Mostrar agora" durante a montagem do capitulo: recusado com aviso (o playScripture leria o emprestimo).
 */
export function bibliaNoMenu(chamada: { id: string; contextElem: HTMLElement | null }): boolean {
    const classe = classeDoMenu(chamada.contextElem?.classList)
    if (chamada.id === "alianca_agora" && classe.startsWith("#scripture")) return tocarEmEspera()
    const pedido = pedidoDaBibliaNoMenu(chamada.id, classe)
    if (!pedido) return false
    if (pedido === "selecao") {
        void bibliaNoRoteiro()
        return true
    }
    const marca = capituloDoMenu
    capituloDoMenu = null
    if (!marca) newToast(AVISO_SEM_MARCA)
    else void capituloNoRoteiro(marca)
    return true
}
