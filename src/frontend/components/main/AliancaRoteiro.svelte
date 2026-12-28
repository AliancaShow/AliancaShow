<script lang="ts">
    // Leiaute v2: a coluna do roteiro em Mostrar. Cabecalho de uma linha (leva 44): agenda e dia (SeletorDeCulto), avisos, Sirvo e ＋,
    // a linha reservada de 36 px para o aviso "o roteiro mudou" (D12), a lista em blocos com selo NO AR e o bloco ao vivo, e
    // "＋ Adicionar ao roteiro" (sem rotulo de atalho: Ctrl+K so existe na fatia 5; hoje abre a busca de Ctrl+G/F8). Marcacao nova; da lista de antes ficam a ordem, a selecao e o arrastar (SelectElem + DropArea), os
    // itens tirados (a linha "removido · N s" com Desfazer, que some sozinha) e a faixa do Sirvo do projeto (SirvoProjetoFaixa), sem mudar a regra de nenhum.
    //
    // Ouvintes de janela de Projects.svelte / ProjectContentList.svelte (conferidos ao portar):
    //  - Projects: `checkInput` (keydown): MORTO aqui (so tratava campos de renomear pasta/projeto, que nao existem mais);
    //    `keydown|capture handleKeydown` (Esc do menu de "novo"): MORTO (o menu de novo projeto nao existe; o "＋ Culto avulso" fica no
    //    popover do dia); `mousedown`, `dragenter`, `dragstart`, `dragend`, `drop`, `mouseup` (arrasto de projeto entre pastas): MORTOS (pastas de
    //    projeto acabam).
    //  - ProjectContentList: `mousedown` (limpar a selecao ao clicar fora) e `keydown|capture` (Esc/Delete na lista) tratam `selected`, que o
    //    SelectElem ja limpa sozinho; MORTOS aqui, sem perda de efeito (conferido: Delete so age com selecao e o clique fora limpa pelo SelectElem).
    import type { ProjectShowRef, Tree } from "../../../types/Projects"
    import { activeDrawerTab, activeProject, activeShow, categories, drawerTabsData, editingProjectTemplate, folders, outputState, outputs, projects, quickSearchActive, selected, shows, sorted } from "../../stores"
    import { avisoDoRoteiro, contarAvisos, ehAvisoDeMusica, showDoRascunho } from "../../utils/aliancaRoteiroAvisos"
    import { abrirEditorDoShow } from "../../utils/aliancaBiblioteca"
    import { loadShows } from "../helpers/setShow"
    import { CATEGORIA_NOVAS } from "../../utils/aliancaSirvoMusicas"
    import { soSemLetraNaBiblioteca, tipoDaBiblioteca } from "../../utils/aliancaBibliotecaEstado"
    import AliancaSirvoPilula from "./AliancaSirvoPilula.svelte"
    import { telaoLigadoEm } from "../../utils/aliancaAoVivoLogica"
    import { noAr } from "../../utils/aliancaModo"
    import { abrirItemDoRoteiro } from "../../utils/aliancaRoteiroClique"
    import { ABAS, CHAVE_ABA, montarArvoreDeCultos } from "../../utils/aliancaRoteiroLogica"
    import { sirvo, sirvoAvisos, sirvoRoteiro } from "../../utils/aliancaSirvo"
    import { cabecalhoTrancado, papelDoItem } from "../../utils/aliancaSirvoProjeto"
    import { alvoDoBloco } from "../../utils/aliancaSolteNoBlocoLogica"
    import { andaNoShow, destinoDoBloco, foraDoRoteiro, indiceDoRodape, ordemDoSirvoNoProjeto, porBlocoEm, type Fora } from "../../utils/aliancaRoteiroBlocosLogica"
    import { arrastandoBloco, arrastarBlocoNoSirvo, conferirPedidoMover, pedidoMover } from "../../utils/aliancaSirvoConduzir"
    import { newToast } from "../../utils/common"
    import { validateDrop } from "../helpers/drop"
    import { history } from "../helpers/history"
    import { novoBloco } from "../context/aliancaMenuRoteiro"
    import { cultoAtualDe } from "../../utils/aliancaCultoAtual"
    import { sufixoDoMenu } from "../../utils/aliancaCultoAtualLogica"
    import { CONTEXTOS_DO_CULTO_ANTERIOR } from "../context/aliancaMenusBibliotecaLayouts"
    import { desfazerTirado, tirados } from "../../utils/aliancaTirados"
    import { linhasPorPosicao, linhasTiradas } from "../../utils/aliancaTiradoPrazoLogica"
    import { afterUpdate, onDestroy } from "svelte"
    import { linguaDaCobertura } from "../../utils/aliancaLinguaEstado"
    import { abrirEditorDaLingua, coberturaDe } from "../../utils/aliancaLingua"
    import { resumoDoRoteiro, seloDaCobertura } from "../../utils/aliancaLinguaLogica"
    import { showsCache, special } from "../../stores"
    import { falhaAlta } from "../../utils/aliancaFalha"
    import { categoriasDeMusica } from "../../utils/aliancaSemLetraLogica"
    import { getAccess } from "../../utils/profile"
    import { getFileName, removeExtension } from "../helpers/media"
    import { simbolosDoShow } from "../../utils/aliancaListaLogica"
    import { dicaSegura } from "../../utils/aliancaDica"
    import Autoscroll from "../system/Autoscroll.svelte"
    import DropArea from "../system/DropArea.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import SeletorDeCulto from "../show/SeletorDeCulto.svelte"
    import SirvoProjetoFaixa from "../show/SirvoProjetoFaixa.svelte"
    import SirvoAviso from "./SirvoAviso.svelte"
    import AliancaBlocoVivo from "./AliancaBlocoVivo.svelte"
    import AliancaTiradoLinha from "./AliancaTiradoLinha.svelte"
    import AliancaSolteNoBloco from "./AliancaSolteNoBloco.svelte"

    const profile = getAccess("projects")
    const readOnly = profile.global === "read"

    // ----- agenda ativa (a mesma chave de antes) -----
    function lerAba(): string {
        try {
            const salva = localStorage.getItem(CHAVE_ABA)
            return ABAS.some((a) => a.id === salva) ? salva! : "todos"
        } catch {
            return "todos"
        }
    }
    let agendaAtiva = lerAba()
    function escolherAba(id: string) {
        agendaAtiva = id
        try {
            localStorage.setItem(CHAVE_ABA, id)
        } catch {
            // sem armazenamento: vale so ate fechar
        }
    }
    $: tree = montarArvoreDeCultos({ folders: $folders, projects: $projects, sorted: $sorted, profile: profile as any, agenda: agendaAtiva }) as Tree[]

    // ----- projeto aberto -----
    $: projetoId = $activeProject
    $: projeto = projetoId ? $projects[projetoId] : null
    $: if ($activeProject && !projeto) activeProject.set(null)
    $: itens = (projeto?.shows || []).filter((a) => typeof a === "object") as ProjectShowRef[]
    $: totalItens = itens.filter((a) => a.type !== "section" || ehAvisoDeMusica(a)).length

    // ----- leva K: cobertura da segunda lingua (so com a lingua ligada ou "Ver cobertura"; desligada nada aparece)
    const ehMusicaDoRoteiro = (item: ProjectShowRef, _deps?: unknown) => (item.type || "show") === "show" && musicas.has($shows[item.id]?.category || "")
    const lerCobertura = (id: string, codigo: any, _c: unknown, _s: unknown) => coberturaDe(id, codigo)
    $: seloLingua = (item: ProjectShowRef) => ($linguaDaCobertura && ehMusicaDoRoteiro(item, [$shows, musicas]) ? seloDaCobertura(lerCobertura(item.id, $linguaDaCobertura, $showsCache, $special), $linguaDaCobertura) : null)
    $: selosLingua = (item: ProjectShowRef) => {
        const x = seloLingua(item)
        return x ? [x] : []
    }
    $: resumoLingua = $linguaDaCobertura
        ? resumoDoRoteiro(
              itens.map((it) => ({ id: it.id, nome: "", ehMusica: ehMusicaDoRoteiro(it, [$shows, musicas]) })),
              (id) => lerCobertura(id, $linguaDaCobertura, $showsCache, $special),
              $linguaDaCobertura
          )
        : ""
    $: projetoSoLeitura = readOnly || profile[projeto?.parent || ""] === "read" || !!tree.find((a) => a.id === projeto?.parent)?.readOnly
    $: podeTirar = !projetoSoLeitura

    // ----- leva E (E4): o culto atual (o de hoje: o seguido do Sirvo, senao o de hora mais proxima). Olhando outro culto, o botao direito do item
    // ganha "Mostrar na biblioteca" e "Adicionar no culto atual" (o layout com sufixo; no culto so-leitura, so esses dois). O relogio de 1 min
    // reavalia quando a hora do proximo culto do dia passa.
    let minuto = 0
    const relogioDoCulto = setInterval(() => minuto++, 60_000)
    onDestroy(() => clearInterval(relogioDoCulto))
    const lerAtual = (todos: unknown, pastas: unknown, estado: unknown, _m: number) => cultoAtualDe(todos as any, pastas as any, estado as any)
    $: cultoAtual = lerAtual($projects, $folders, $sirvo, minuto)
    // revisao: aberto e atual entram como argumentos (o Svelte so redesenha a linha quando o que a expressao LE muda)
    const sufixo = (tipo: string | undefined, aberto: string | null, atual: string | null) => sufixoDoMenu({ contexto: contextoDe(tipo), aberto, atual, contextos: CONTEXTOS_DO_CULTO_ANTERIOR })
    // leva J (fatia 4): o item de culto só leitura sem sufixo também tem menu (Copiar)
    const classeDoMenu = (tipo: string | undefined, suf: string, soLeitura: boolean) => (soLeitura ? `context #project_leitura${suf}` : `context #project_${contextoDe(tipo)}${suf}`)

    // ----- itens tirados (André 30/nov: "tirar de verdade") -----
    // O item ja saiu do projeto na hora (Delete, Ctrl+X, Remover). No lugar dele fica, por PRAZO_TIRADO_MS (5 s), a linha
    // "removido · N s" com Desfazer; acabou o prazo, a linha some e o item esta fora de vez (Ctrl+Z continua desfazendo pelo historico).
    // O prazo e do rastro (`em`), nao desta lista: trocar de culto ou remontar nao recomeca a contagem.
    // `agoraAo` le o relogio a cada recalculo (projeto, rastros, shows ou tique): voltar a um projeto depois do prazo nao revive a linha.
    let tique = 0
    const agoraAo = (_deps?: unknown) => Date.now()
    $: linhas = linhasTiradas(projetoId || null, projeto, $tirados, $shows, !!projetoSoLeitura, agoraAo(tique))
    $: tiradasPorPos = linhasPorPosicao(linhas)

    // o tique so anda enquanto ha linha contando
    let relogio: ReturnType<typeof setInterval> | null = null
    function relogioLigado(ligar: boolean) {
        if (ligar && !relogio) relogio = setInterval(() => tique++, 250)
        else if (!ligar && relogio) {
            clearInterval(relogio)
            relogio = null
        }
    }
    $: relogioLigado(linhas.length > 0)
    onDestroy(() => relogioLigado(false))

    // ----- blocos: cada `section` abre um bloco; o que vem antes da primeira fica num bloco sem nome -----
    type Linha = { item: ProjectShowRef; index: number }
    type Bloco = { chave: string; cabecalho: Linha | null; linhas: Linha[] }
    $: blocos = ((): Bloco[] => {
        const saida: Bloco[] = []
        itens.forEach((item, index) => {
            // roteiro enxuto (26/nov): o aviso de musica do Sirvo e gravado como section, mas na lista e uma linha do bloco, nao abre bloco
            if (item.type === "section" && !ehAvisoDeMusica(item)) saida.push({ chave: item.id, cabecalho: { item, index }, linhas: [] })
            else {
                if (!saida.length) saida.push({ chave: "sem-bloco", cabecalho: null, linhas: [] })
                saida[saida.length - 1].linhas.push({ item, index })
            }
        })
        return saida
    })()

    $: r = $sirvoRoteiro
    $: roteiroVivo = !!r && !!r.iniciado_em && !r.encerrado_em ? r.bloco_no_ar : null
    const blocoDoSirvo = (b: Bloco): string | null => (b.cabecalho && !$editingProjectTemplate && cabecalhoTrancado(projeto, b.cabecalho.item) ? ((b.cabecalho.item as any).data?.sirvo?.blocoId ?? null) : null)
    const nomeBloco = (b: Bloco): string => (b.cabecalho?.item as any)?.name || ""
    /** leva J: onde o bloco acaba (a posição de entrada do "fim do bloco") */
    const fimDoBloco = (b: Bloco): number => (b.linhas.length ? b.linhas[b.linhas.length - 1].index + 1 : (b.cabecalho?.index ?? -1) + 1)
    const duracaoDoBloco = (b: Bloco): string => {
        const it = b.cabecalho?.item as any
        if (it?.data?.sirvo?.duracaoMin) return `${it.data.sirvo.duracaoMin} min`
        return it?.data?.time || ""
    }

    // ----- NO AR -----
    const lerNoAr = (_saidas: unknown) => noAr().ids
    $: noArIds = lerNoAr($outputs)
    $: telaoLigado = telaoLigadoEm($outputs, $outputState)
    $: musicas = categoriasDeMusica($categories as Parameters<typeof categoriasDeMusica>[0])
    // leva 44: o simbolo so aparece no que se comporta diferente de uma letra (toca, e Biblia), apagado, no fim da linha
    function tipoDe(item: ProjectShowRef): string {
        const t = (item.type || "show") as string
        if (t === "show") return ""
        if (t === "video" || t === "player") return "▶"
        if (t === "audio") return "♪"
        if (t === "scripture") return "✝"
        return ""
    }
    // leva K (Lista do Sirvo): a Apresentação da Lista mostra só símbolos (3✓ 1⏳ 1⚠), e nada quando tudo está ✓; o detalhe na dica
    function simbolosDe(item: ProjectShowRef, cache: any) {
        if ((item.type || "show") !== "show") return null
        const s = simbolosDoShow(cache?.[item.id])
        if (!s?.texto) return null
        return { ...s, dica: s.dica.split("\n").map(dicaSegura).join("<br>") }
    }
    function nomeDe(item: ProjectShowRef, _deps?: unknown): string {
        if ((item.type || "show") === "show") return $shows[item.id]?.name || item.name || "(sem nome)"
        return item.name || removeExtension(getFileName(item.id)) || "(sem nome)"
    }
    // ----- leva J (André 14/dez): o ⚠ do item fora do roteiro, o menu de cada tipo de cabeçalho, o "só no Show" e o "＋ Novo bloco" -----
    $: ligado = !!projeto?.sirvo?.eventId && !$editingProjectTemplate
    $: fora = $editingProjectTemplate ? new Map<number, Fora>() : foraDoRoteiro(itens)
    const TEXTO_FORA: Record<Fora, string> = {
        solto: "Fora do roteiro: este item está no culto, mas em nenhum bloco. Arraste para um bloco ou use o botão direito → Adicionar ao roteiro.",
        depois: "Fora do roteiro: este item está no culto, mas em nenhum bloco. Arraste para um bloco ou use o botão direito → Adicionar ao roteiro.",
        lapide: "O bloco deste item saiu do Sirvo. Arraste para outro bloco se ele ainda vai acontecer."
    }
    /** a classe de menu do cabeçalho: o do Sirvo e o rodapé têm menu próprio; no culto só leitura, nenhum */
    function menuDoCabecalho(item: ProjectShowRef, soLeitura: boolean): string {
        // leva J (fatia 4): no só leitura o cabeçalho só copia (o rodapé não tem o que copiar)
        if (soLeitura) return !$editingProjectTemplate && papelDoItem(item) === "rodape" ? "" : "context #project_leitura_section"
        const papel = $editingProjectTemplate ? null : papelDoItem(item)
        if (papel === "rodape") return "context #project_section_rodape"
        if (papel === "cabecalho" && cabecalhoTrancado(projeto, item)) return "context #project_section_sirvo"
        return "context #project_section"
    }
    const soNoShow = (item: ProjectShowRef, ehLigado: boolean) => ehLigado && !papelDoItem(item)
    // a linha "＋ Novo bloco": logo antes do rodapé (ou no fim). Some no só leitura e no modelo
    $: rodapeEm = indiceDoRodape(itens)
    $: mostrarSinal = !projetoSoLeitura && !$editingProjectTemplate
    // o espaço vazio do roteiro abre "Novo bloco" (B6: nunca no só leitura nem no modelo)
    $: menuDoVazio = !projetoSoLeitura && !$editingProjectTemplate ? "context #project_roteiro" : ""

    // ----- leva J, fatia 3: mover o bloco do Sirvo arrastando o cabeçalho (pede ao Sirvo; a ordem nova chega pelo roteiro) -----
    // O "pedindo ao Sirvo…" acaba quando a ordem pedida aparece aqui (conferirPedidoMover) ou, em 3 s, com aviso alto.
    $: conferirPedidoMover(ordemDoSirvoNoProjeto(itens))
    // só o culto que o Show segue no Sirvo arrasta (bloco de outro dia não); sem "conduz" arrasta e recusa com o motivo
    $: seguido = !!projeto?.sirvo?.eventId && projeto.sirvo.eventId === $sirvo.cultoId && !projetoSoLeitura && !$editingProjectTemplate
    let alvoDoArrasto: { id: string; lado: "antes" | "depois" } | null = null
    function iniciarArrasto(e: DragEvent, idSirvo: string) {
        // NB2: o arrasto do bloco não é de itens. `selected` vira um id que nenhuma área aceita (a seleção velha não se move) e o
        // dragstart não chega à janela (o DropArea e os alvos de soltar dos itens não acendem). Sem setData; o dragend segue normal.
        e.stopPropagation()
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"
        selected.set({ id: "bloco_sirvo" as any, data: [] })
        arrastandoBloco.set(idSirvo)
    }
    // ----- leva 45: o bloco criado à mão se arrasta do mesmo jeito, mas quem muda a ordem é o Show (nada vai ao Sirvo) -----
    // Anda inteiro, com os itens dele. A linha aparece onde ele vai entrar; em cima de um item ele vai para depois daquele bloco, nunca para dentro.
    $: moveNoShow = (item: ProjectShowRef) => !projetoSoLeitura && !$editingProjectTemplate && !projeto?.sectionsLocked && andaNoShow(item)
    let blocoLocal: { id: string; indice: number } | null = null
    let entradaLocal: number | null = null
    function iniciarArrastoLocal(e: DragEvent, item: ProjectShowRef, indice: number) {
        e.stopPropagation()
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"
        selected.set({ id: "bloco_sirvo" as any, data: [] })
        blocoLocal = { id: item.id, indice }
    }
    /** a posição do bloco arrastado, se o arrasto ainda é o dele e o roteiro não mudou embaixo da mão */
    function indiceDoArrastado(): number | null {
        if (!blocoLocal || ($selected as any)?.id !== "bloco_sirvo") return null
        return itens[blocoLocal.indice]?.id === blocoLocal.id ? blocoLocal.indice : null
    }
    function entradaDoArrasto(e: DragEvent): number | null {
        const de = indiceDoArrastado()
        if (de === null) return null
        const t = e.target as Element | null
        if (t?.closest?.("[data-acao=novo-bloco]")) return destinoDoBloco(itens, de, null)
        // o cabeçalho ou a linha sob o ponteiro (a área de soltar fica ao lado do botão, dentro do mesmo envoltório)
        const el = t?.closest?.("[data-indice]") || t?.closest?.(".selectElem")?.querySelector("[data-indice]")
        const sobre = Number(el?.getAttribute("data-indice") ?? NaN)
        if (!el || !Number.isInteger(sobre)) return null
        const caixa = el.getBoundingClientRect()
        return destinoDoBloco(itens, de, sobre, e.clientY >= caixa.top + caixa.height / 2)
    }
    function soltarLocal(e: DragEvent) {
        e.preventDefault()
        e.stopPropagation()
        const de = indiceDoArrastado()
        const pos = entradaDoArrasto(e)
        fimDoArrasto()
        if (de === null) newToast("O roteiro mudou. Arraste o bloco de novo.")
        else if (pos !== null && projetoId) history({ id: "UPDATE", newData: { key: "shows", data: porBlocoEm(itens, de, pos) }, oldData: { id: projetoId }, location: { page: "show", id: "project_key" } })
    }
    const marcaLocal = (b: Bloco, entrada: number | null) => (entrada === null ? "" : entrada === b.cabecalho?.index ? "antes" : entrada === itens.length && fimDoBloco(b) === entrada ? "depois" : "")

    function fimDoArrasto() {
        arrastandoBloco.set(null)
        alvoDoArrasto = null
        blocoLocal = null
        entradaLocal = null
    }
    /**
     * Revisão G2: o bloco arrastado, SÓ se o arrasto ainda é o do cabeçalho (o `selected` "bloco_sirvo" que o iniciarArrasto pôs). Um arrasto
     * que começou em outro lugar (música da biblioteca) troca o `selected`: o estado velho é jogado fora e nada é pedido ao Sirvo.
     */
    function blocoArrastado(): string | null {
        if (!$arrastandoBloco) return null
        if (($selected as any)?.id === "bloco_sirvo") return $arrastandoBloco
        fimDoArrasto()
        return null
    }
    // revisão G2: o botão de origem pode sair do DOM no meio do arrasto (o bloco entra no ar, seções travadas mudam): o dragend dele não chega.
    // A janela zera em captura: todo dragstart (o do cabeçalho põe de novo logo depois, na bolha), todo dragend, e o drop (depois deste drop)
    function arrastoNaJanela(e: DragEvent) {
        if (e.type === "drop") setTimeout(fimDoArrasto, 0)
        else fimDoArrasto()
    }
    onDestroy(fimDoArrasto)
    /** em captura, no envoltório da lista: enquanto um bloco é arrastado, nada embaixo recebe o arrasto */
    function sobreNaLista(e: DragEvent) {
        if (!blocoLocal) {
            sobreNoArrasto(e)
            return
        }
        e.preventDefault()
        e.stopPropagation()
        entradaLocal = entradaDoArrasto(e)
        if (e.dataTransfer) e.dataTransfer.dropEffect = entradaLocal === null ? "none" : "move"
    }
    function soltarNaLista(e: DragEvent) {
        if (blocoLocal) soltarLocal(e)
        else soltarNoArrasto(e)
    }
    function sobreNoArrasto(e: DragEvent) {
        if (!blocoArrastado()) return
        e.preventDefault()
        e.stopPropagation()
        const el = (e.target as Element | null)?.closest?.("[data-bloco-sirvo]")
        const id = el?.getAttribute("data-bloco-sirvo") || null
        if (!el || !id || id === blocoArrastado()) {
            alvoDoArrasto = null
            if (e.dataTransfer) e.dataTransfer.dropEffect = "none"
            return
        }
        const caixa = el.getBoundingClientRect()
        alvoDoArrasto = { id, lado: e.clientY < caixa.top + caixa.height / 2 ? "antes" : "depois" }
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move"
    }
    /**
     * Leva J: o que vem de fora do roteiro (biblioteca, mídia, arquivo) solto no VAZIO da lista caía no fim do culto, fora de qualquer bloco (e
     * depois de "Fora do roteiro"). Com blocos no roteiro, recusa e diz onde soltar. Sem blocos, segue como sempre. Reordenar ("show") não muda.
     */
    function soltouNoVazio(e: DragEvent): boolean {
        const deFora = validateDrop("project", ($selected as any)?.id) || !!e.dataTransfer?.types?.includes("Files")
        if (!deFora) return false
        // revisão B2: no cabeçalho da lápide ou do rodapé o item ficaria fora do roteiro (⚠ na hora): recusa
        const papel = (e.target as Element | null)?.closest?.(".selectElem")?.querySelector?.("[data-papel]")?.getAttribute("data-papel")
        if (papel === "lapide" || papel === "rodape") {
            e.preventDefault()
            e.stopPropagation()
            newToast(papel === "rodape" ? "Solte num bloco do roteiro, não em “Fora do roteiro”." : "Esse bloco saiu do Sirvo. Solte num bloco do roteiro.")
            return true
        }
        if ((e.target as Element | null)?.closest?.(".selectElem")) return false
        if (!itens.some((it) => it.type === "section" && !ehAvisoDeMusica(it))) return false
        e.preventDefault()
        e.stopPropagation()
        newToast("Solte em cima de um bloco ou de um item.")
        return true
    }
    function soltarNoArrasto(e: DragEvent) {
        const bloco = blocoArrastado()
        if (!bloco) {
            soltouNoVazio(e)
            return
        }
        e.preventDefault()
        e.stopPropagation()
        const alvo = alvoDoArrasto
        fimDoArrasto()
        if (!alvo) {
            const sobreSi = (e.target as Element | null)?.closest?.("[data-bloco-sirvo]")?.getAttribute("data-bloco-sirvo") === bloco
            if (!sobreSi) newToast("Solte em cima de outro bloco do Sirvo.")
            return
        }
        arrastarBlocoNoSirvo(bloco, alvo.id, alvo.lado).catch((erro) => falhaAlta("sirvo-mover", erro))
    }
    const ladoDoAlvo = (idSirvo: string | null, a: typeof alvoDoArrasto) => (idSirvo && a?.id === idSirvo ? a.lado : "")

    const contextoDe = (t: string | undefined) => ((t || "show") === "show" ? "show" : t === "video" || t === "image" ? "media" : t)
    const noArDe = (item: ProjectShowRef) => telaoLigado && (item.type || "show") === "show" && noArIds.has(item.id)

    // ----- roteiro enxuto (26/nov): avisos do Sirvo agrupados num selo do cabecalho -----
    $: avisos = contarAvisos(itens)
    function irParaNovas() {
        tipoDaBiblioteca.set("musicas")
        soSemLetraNaBiblioteca.set(false)
        activeDrawerTab.set("shows")
        drawerTabsData.update((a) => {
            a.shows = { ...a.shows, activeSubTab: CATEGORIA_NOVAS, enabled: a.shows?.enabled !== false }
            return a
        })
    }

    // o clique faz o mesmo que o ShowButton de antes (utils/aliancaRoteiroClique.ts): leiaute do item, ultimo do culto, conferido, editor
    // cabine 26/nov: clicar num rascunho (✎) abre a musica no Editar, com a faixa "Revisada"; falta criar/no PC so explica (dica)
    async function abrirRascunho(item: ProjectShowRef) {
        const id = showDoRascunho(item as any)
        if (!id || !$shows[id]) return
        await loadShows([id])
        activeShow.set({ id, type: "show" } as any)
        abrirEditorDoShow(id)
    }
    // 23/dez: em que borda da lista ainda ha itens escondidos (a borda esmaece em vez de cortar a linha ao meio)
    let area: HTMLElement | undefined
    let temAcima = false
    let temAbaixo = false
    function medirBordas() {
        const lista = area?.querySelector(".droparea")
        temAcima = !!lista && lista.scrollTop > 1
        temAbaixo = !!lista && lista.scrollHeight - lista.clientHeight - lista.scrollTop > 1
    }
    afterUpdate(medirBordas)
    const observador = new ResizeObserver(medirBordas)
    let areaVista: HTMLElement | undefined
    $: if (area !== areaVista) {
        observador.disconnect()
        areaVista = area
        if (area) observador.observe(area)
    }
    onDestroy(() => observador.disconnect())

    function abrir(item: ProjectShowRef, index: number, e?: MouseEvent) {
        abrirItemDoRoteiro(item as any, index, { ctrl: !!(e?.ctrlKey || e?.metaKey), shift: !!e?.shiftKey })
    }
</script>

<!-- leva 44: uma linha so. O dia (e quantos itens ha em cada culto) e a agenda no seletor; avisos do Sirvo so quando existem; Sirvo e ＋ -->
<div class="cab" data-acao="roteiro-cabecalho">
    <div class="seletor" data-acao="seletor-culto" data-itens={totalItens}>
        <SeletorDeCulto {tree} abas={ABAS} {agendaAtiva} on:agenda={(e) => escolherAba(e.detail)} />
    </div>
    {#if avisos.rascunhos}
        <button class="selo rasc" data-acao="selo-rascunhos" data-title="{avisos.rascunhos} {avisos.rascunhos === 1 ? 'música é rascunho' : 'músicas são rascunho'}: a letra veio do Sirvo e ainda não foi revisada. Clique para abrir Novas do Sirvo." tabindex="-1" on:mousedown|preventDefault on:click={irParaNovas}>✎ {avisos.rascunhos}</button>
    {/if}
    {#if avisos.faltas}
        <span class="selo falta" data-title="{avisos.faltas} {avisos.faltas === 1 ? 'música do Sirvo ainda não existe' : 'músicas do Sirvo ainda não existem'} na biblioteca deste computador.">⚠ {avisos.faltas}</span>
    {/if}
    <AliancaSirvoPilula />
    <button class="luz-ic" data-acao="adicionar-ao-roteiro" data-title="Adicionar ao roteiro (Ctrl+K)" aria-label="Adicionar ao roteiro" tabindex="-1" on:mousedown|preventDefault on:click={() => quickSearchActive.set(true)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg></button>
</div>
{#if resumoLingua}<div class="linguaResumo" data-acao="lingua-resumo-roteiro">{resumoLingua}</div>{/if}

<!-- lugar (36 px) do aviso do Sirvo. Cabine 27/nov: so existe enquanto ha aviso; antes ficava sempre reservado e virava um vao vazio -->
{#if $sirvoAvisos.linhas.length > 0 || $sirvoAvisos.anteriores}
    <div class="avisoLugar"><SirvoAviso /></div>
{/if}

<svelte:window on:dragstart|capture={arrastoNaJanela} on:dragend|capture={arrastoNaJanela} on:drop|capture={arrastoNaJanela} />

{#if projetoId && projeto}
    <div class="lista" data-acao="lista-roteiro">
        <SirvoProjetoFaixa />
        <div class="areaRoteiro {menuDoVazio}" class:arrastandoBloco={!!$arrastandoBloco || !!blocoLocal} class:temAcima class:temAbaixo bind:this={area} on:scroll|capture={medirBordas} data-acao="area-roteiro" data-menu-titulo="Roteiro" on:dragenter|capture={sobreNaLista} on:dragover|capture={sobreNaLista} on:drop|capture={soltarNaLista}>
            <Autoscroll timeout={150}>
                <DropArea id="project" selectChildren hoverTimeout={150} file let:fileOver>
                    <!-- o item que era o primeiro da lista volta na posicao 0: a linha dele fica no topo -->
                    {#each tiradasPorPos.get(0) || [] as t (t.chave)}
                        <div class="nocontext"><AliancaTiradoLinha linha={t} aindaNoAr={t.noAr && telaoLigado && noArIds.has(t.itemId)} on:desfazer={(e) => desfazerTirado(e.detail)} /></div>
                    {/each}
                    {#each blocos as b (b.chave)}
                        {#if b.cabecalho}
                            {@const cab = b.cabecalho}
                            {#if mostrarSinal && cab.index === rodapeEm}
                                <button class="novoBloco nocontext" data-acao="novo-bloco" tabindex="-1" on:mousedown|preventDefault on:click={() => novoBloco(null)}>＋ Novo bloco</button>
                            {/if}
                            {@const idSirvo = blocoDoSirvo(b)}
                            {@const alvo = alvoDoBloco({ papel: papelDoItem(cab.item), trancado: !!(projeto?.sectionsLocked || idSirvo), noAr: !!idSirvo && idSirvo === roteiroVivo, vazio: !b.linhas.length })}
                            <!-- leva E (E2): cabecalho trancado ou no ar = um alvo so (o item entra no topo do bloco); bloco vazio ganha a faixa "Solte aqui" -->
                            {#if idSirvo && idSirvo === roteiroVivo}
                                <AliancaSolteNoBloco item={cab.item} cabecalho={cab.index} {fileOver}>
                                    <!-- leva J (B6): o bloco no ar tem o menu do cabeçalho do Sirvo (nunca o do espaço vazio) -->
                                    <div class="vivoAlvo {projetoSoLeitura ? 'context #project_leitura_section' : 'context #project_section_sirvo'} {ladoDoAlvo(idSirvo, alvoDoArrasto)} {marcaLocal(b, entradaLocal)}" data-indice={cab.index} data-id={cab.item.id} data-bloco-sirvo={idSirvo} data-menu-titulo={nomeBloco(b) || "Bloco"}>
                                        <AliancaBlocoVivo blocoId={idSirvo} nome={nomeBloco(b)} />
                                    </div>
                                </AliancaSolteNoBloco>
                            {:else if alvo.cobrir}
                                <AliancaSolteNoBloco item={cab.item} cabecalho={cab.index} {fileOver}>
                                    <SelectElem id="show" data={{ ...cab.item, index: cab.index }} {fileOver} borders="edges" trigger="column" draggable={false} selectable={false}>
                                        <button
                                            class="bloco {menuDoCabecalho(cab.item, !!projetoSoLeitura)} {ladoDoAlvo(idSirvo, alvoDoArrasto)} {marcaLocal(b, entradaLocal)}"
                                            class:pedindo={!!idSirvo && $pedidoMover?.blocoId === idSirvo}
                                            data-indice={cab.index}
                                            data-id={cab.item.id}
                                            data-bloco-sirvo={idSirvo}
                                            data-menu-titulo={nomeBloco(b) || "Bloco"}
                                            draggable={!!idSirvo && seguido}
                                            tabindex="-1"
                                            on:dragstart={(e) => idSirvo && seguido && iniciarArrasto(e, idSirvo)}
                                            on:dragend={fimDoArrasto}
                                            on:click={(e) => abrir(cab.item, cab.index, e)}
                                        >
                                            <span>{nomeBloco(b) || "(sem nome)"}</span>{#if soNoShow(cab.item, ligado)}<span class="soShow" data-acao="so-no-show" data-title="Bloco só deste computador: não vai para o Sirvo.">só no Show</span>{/if}<span class="tempo">{idSirvo && $pedidoMover?.blocoId === idSirvo ? "pedindo ao Sirvo…" : duracaoDoBloco(b)}</span>
                                        </button>
                                    </SelectElem>
                                </AliancaSolteNoBloco>
                            {:else}
                                <!-- leva J (decisão 5): cabeçalho comum = o que vem de fora do roteiro (biblioteca, mídia, arquivo) entra no FIM do bloco -->
                                {@const papel = papelDoItem(cab.item)}
                                <!-- revisão B2: lápide e rodapé não recebem (sem alvo; o soltar ali é recusado em soltouNoVazio) -->
                                <AliancaSolteNoBloco item={cab.item} cabecalho={cab.index} {fileOver} noFim={fimDoBloco(b)} semAlvo={papel === "lapide" || papel === "rodape"}>
                                    <SelectElem id="show" data={{ ...cab.item, index: cab.index }} {fileOver} borders="edges" trigger="column" draggable={!!$editingProjectTemplate} selectable={true}>
                                        <button class="bloco {menuDoCabecalho(cab.item, !!projetoSoLeitura)} {marcaLocal(b, entradaLocal)}" draggable={moveNoShow(cab.item)} on:dragstart={(e) => moveNoShow(cab.item) && iniciarArrastoLocal(e, cab.item, cab.index)} on:dragend={fimDoArrasto} data-papel={papel || undefined} data-indice={cab.index} data-id={cab.item.id} data-menu-titulo={nomeBloco(b) || "Bloco"} tabindex="-1" on:click={(e) => abrir(cab.item, cab.index, e)}>
                                            <span>{nomeBloco(b) || "(sem nome)"}</span>{#if soNoShow(cab.item, ligado)}<span class="soShow" data-acao="so-no-show" data-title="Bloco só deste computador: não vai para o Sirvo.">só no Show</span>{/if}<span class="tempo">{duracaoDoBloco(b)}</span>
                                        </button>
                                    </SelectElem>
                                </AliancaSolteNoBloco>
                            {/if}
                            {#each tiradasPorPos.get(b.cabecalho.index + 1) || [] as t (t.chave)}
                                <div class="nocontext"><AliancaTiradoLinha linha={t} aindaNoAr={t.noAr && telaoLigado && noArIds.has(t.itemId)} on:desfazer={(e) => desfazerTirado(e.detail)} /></div>
                            {/each}
                            {#if alvo.faixa}
                                <AliancaSolteNoBloco item={cab.item} cabecalho={cab.index} {fileOver} faixa />
                            {/if}
                        {/if}
                        {#each b.linhas as l (l.item.id + ":" + l.index)}
                            {@const trava = projeto?.sectionsLocked}
                            {@const suf = sufixo(l.item.type, projetoId || null, cultoAtual)}
                            {@const av = avisoDoRoteiro(l.item)}
                            {#if av}
                                {@const travaAviso = !!(projeto?.sectionsLocked || cabecalhoTrancado(projeto, l.item))}
                                <SelectElem id="show" data={{ ...l.item, index: l.index }} {fileOver} borders="edges" trigger="column" draggable={!travaAviso} selectable={!travaAviso}>
                                    <button class="item aviso {projetoSoLeitura ? 'context #project_leitura_section' : 'context #project_section'}" data-indice={l.index} data-id={l.item.id} data-menu-titulo={av.nome} data-title={av.dica} data-acao={av.tipo === "rascunho" ? "roteiro-rascunho" : null} tabindex="-1" on:click={(e) => (av.tipo === "rascunho" ? abrirRascunho(l.item) : abrir(l.item, l.index, e))}>
                                        <span class="tipo marca {av.tipo}">{av.marca}</span>
                                        <span class="nome">{av.nome}</span>
                                    </button>
                                </SelectElem>
                            {:else}
                                <SelectElem id="show" dropAbove={false} triggerOnHover data={{ ...l.item, name: nomeDe(l.item, $shows), index: l.index }} {fileOver} borders={l.item.type === "show_placeholder" ? "all" : "edges"} trigger="column" draggable={!trava} selectable={!trava}>
                                    <button class="item {classeDoMenu(l.item.type, suf, !!projetoSoLeitura)}" data-indice={l.index} data-id={l.item.id} data-show={(l.item.type || "show") === "show" ? l.item.id : undefined} data-menu-titulo={nomeDe(l.item, $shows)} class:sel={$activeShow?.index === l.index && $activeShow?.id === l.item.id} tabindex="-1" on:click={(e) => abrir(l.item, l.index, e)}>
                                        <span class="nome">{nomeDe(l.item, $shows)}</span>
                                        {#each selosLingua(l.item) as sl}
                                            <span class="seloL {sl.tipo}" role="none" data-acao="lingua-selo" data-tipo={sl.tipo} data-title="{sl.dica}. Clique para abrir a segunda língua." on:click|stopPropagation={() => abrirEditorDaLingua(l.item.id, $linguaDaCobertura || undefined)}>{sl.texto}</span>
                                            {#each sl.extras as x}<span class="seloL {x.tipo}" data-title={x.dica}>{x.texto}</span>{/each}
                                        {/each}
                                        {#if simbolosDe(l.item, $showsCache)}
                                            {@const sl = simbolosDe(l.item, $showsCache)}
                                            <span class="simbLista" data-acao="lista-simbolos" data-title={sl?.dica}
                                                >{#if sl?.ok}<span class="ok">{sl.ok}✓</span>{/if}{#if sl?.esp}<span class="esp">{sl.esp}⏳</span>{/if}{#if sl?.fal}<span class="fal">{sl.fal}⚠</span>{/if}</span
                                            >
                                        {/if}
                                        {#if tipoDe(l.item)}<span class="tipo" aria-hidden="true">{tipoDe(l.item)}</span>{/if}
                                        {#if fora.has(l.index)}<span class="fora" data-acao="fora-do-roteiro" data-title={TEXTO_FORA[fora.get(l.index) || "solto"]}>⚠</span>{/if}
                                        {#if noArDe(l.item)}<span class="noar">NO AR</span>{/if}
                                        {#if podeTirar}<span class="x" role="none" />{/if}
                                    </button>
                                </SelectElem>
                            {/if}
                            {#each tiradasPorPos.get(l.index + 1) || [] as t (t.chave)}
                                <div class="nocontext"><AliancaTiradoLinha linha={t} aindaNoAr={t.noAr && telaoLigado && noArIds.has(t.itemId)} on:desfazer={(e) => desfazerTirado(e.detail)} /></div>
                            {/each}
                        {/each}
                    {/each}
                    {#if !itens.length}<p class="vazio">{ligado ? "O Sirvo ainda não mandou blocos." : "Roteiro vazio. Arraste itens da biblioteca ou aperte Ctrl+K."}</p>{/if}
                    {#if mostrarSinal && rodapeEm < 0}
                        <button class="novoBloco nocontext" data-acao="novo-bloco" tabindex="-1" on:mousedown|preventDefault on:click={() => novoBloco(null)}>＋ Novo bloco</button>
                    {/if}
                </DropArea>
            </Autoscroll>
        </div>
    </div>
{:else}
    <div class="lista"><p class="vazio">Nenhum culto aberto. Escolha o dia acima.</p></div>
{/if}

<style>
    .cab {
        flex-shrink: 0;
        height: 48px;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 8px;
    }
    .seletor {
        flex: 1;
        min-width: 0;
    }
    .linguaResumo {
        flex-shrink: 0;
        padding: 0 16px 8px;
        font-size: 12px;
        font-weight: 600;
        color: var(--luz-ambar);
    }
    .avisoLugar {
        position: relative;
        flex-shrink: 0;
        height: 36px;
        margin: 0 8px;
    }
    .avisoLugar :global(.sirvoAviso) {
        position: absolute;
        z-index: 15;
        left: 0;
        right: 0;
        top: 0;
        margin: 0;
        background: var(--luz-pop);
    }
    .lista {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        padding: 0 8px 8px;
    }
    .lista :global(.autoscroll),
    .lista :global(.scroll) {
        min-height: 0;
    }
    /* a lista some aos poucos na borda em que ainda ha itens, em vez de cortar a linha ao meio (André 23/dez). Sem rolagem, nada esmaece.
       A segunda camada da mascara deixa a barra de rolagem inteira. */
    .areaRoteiro :global(.droparea) {
        --cima: 0px;
        --baixo: 0px;
        -webkit-mask-image: linear-gradient(#000, #000), linear-gradient(to bottom, transparent, #000 var(--cima), #000 calc(100% - var(--baixo)), transparent);
        -webkit-mask-size:
            8px 100%,
            100% 100%;
        -webkit-mask-position: right top;
        -webkit-mask-repeat: no-repeat;
    }
    .areaRoteiro.temAcima :global(.droparea) {
        --cima: 28px;
    }
    .areaRoteiro.temAbaixo :global(.droparea) {
        --baixo: 28px;
    }
    /* leva 44: o nome do bloco e texto apagado, menor, com um fio ate o tempo e respiro em cima; o item e uma linha de 32 px; o item aberto salta */
    .bloco {
        width: 100%;
        height: 24px;
        margin-top: 12px;
        padding: 0 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        color: var(--luz-mudo);
        background: transparent;
        border: none;
        border-radius: var(--luz-raio-selo);
        cursor: pointer;
        text-align: left;
    }
    .bloco > span:first-child {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    /* o fio que separa o nome do bloco dos itens (pedido do Andre, 23/dez) */
    .bloco::before {
        content: "";
        order: 1;
        flex: 1;
        min-width: 8px;
        height: 1px;
        background: var(--luz-borda);
    }
    .bloco:hover {
        background: var(--luz-hover);
    }
    .tempo {
        order: 2;
        flex: none;
        color: var(--luz-mudo);
        font-size: 12px;
        font-weight: 400;
    }
    .item {
        width: 100%;
        min-height: 32px;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 8px;
        border: none;
        border-radius: var(--luz-raio-botao);
        text-align: left;
        font: inherit;
        font-size: 13px;
        cursor: pointer;
        color: var(--luz-texto);
        background: transparent;
    }
    .item:hover {
        background: var(--luz-campo);
    }
    .item.sel {
        background: var(--luz-bt);
        box-shadow: var(--luz-bt-sombra);
        font-weight: 600;
    }
    .tipo {
        flex: none;
        width: 16px;
        color: var(--luz-mudo);
        font-size: 11px;
        opacity: 0.7;
    }
    .item.aviso .nome {
        color: var(--luz-texto-80, var(--luz-texto));
    }
    .marca {
        opacity: 1;
        color: var(--luz-laranja);
    }
    .marca.falta_criar,
    .marca.falta_pc {
        color: var(--luz-vermelho-claro);
    }
    .selo {
        display: inline-flex;
        align-items: center;
        height: 20px;
        padding: 0 6px;
        border: 0;
        border-radius: 4px;
        font: inherit;
        font-size: 11px;
        font-weight: 600;
        background: transparent;
    }
    .selo.rasc {
        color: var(--luz-laranja);
        background: var(--luz-laranja-lavagem);
        cursor: pointer;
    }
    .selo.rasc:hover {
        background: var(--luz-hover);
    }
    .selo.falta {
        color: var(--luz-vermelho-claro);
        background: var(--luz-vermelho-lavagem);
        cursor: default;
    }
    .nome {
        flex-grow: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    /* leva K: selos da segunda lingua (ambar = completa; cinza = parcial/sem/maquina; tracejado = rev) */
    .seloL {
        flex: none;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        padding: 1px 6px;
        border-radius: 4px;
        white-space: nowrap;
        cursor: pointer;
    }
    .seloL.tem {
        color: var(--luz-ambar);
        background: rgba(241, 210, 120, 0.14);
    }
    /* revisao 15: aviso (vermelho) so na pilula; no roteiro o que falta e cinza */
    .seloL.parcial {
        color: var(--luz-texto-80);
        background: var(--luz-campo);
    }
    .seloL.sem {
        color: var(--luz-mudo);
        border: 1px dashed var(--luz-borda);
    }
    .seloL.rev {
        color: var(--luz-ambar);
        border: 1px dashed rgba(241, 210, 120, 0.5);
        cursor: default;
    }
    .seloL.cinza {
        color: var(--luz-mudo);
        background: var(--luz-campo);
        cursor: default;
    }
    /* leva K: os símbolos da Lista do Sirvo (só o que não é zero) */
    .simbLista {
        flex: none;
        display: flex;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    .simbLista .ok {
        color: var(--luz-verde);
    }
    .simbLista .esp {
        color: var(--luz-ambar);
    }
    .simbLista .fal {
        color: var(--luz-vermelho-claro);
    }
    .noar {
        font-size: 10px;
        font-weight: 700;
        color: #fff;
        background: var(--luz-vermelho);
        border-radius: 4px;
        padding: 2px 6px;
    }
    .x {
        display: none;
    }
    /* leva J: o espaço vazio do roteiro (menu "Novo bloco") ocupa o resto da coluna */
    .areaRoteiro {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .fora {
        flex: none;
        font-size: 11px;
        color: var(--luz-ambar);
        opacity: 0.55;
    }
    .item:hover .fora {
        opacity: 1;
    }
    .soShow {
        flex: none;
        margin-left: auto;
        font-size: 10px;
        font-weight: 400;
        letter-spacing: 0;
        text-transform: none;
        color: var(--luz-mudo);
    }
    /* leva J, fatia 3: o lugar onde o bloco arrastado vai entrar (linha antes/depois do cabeçalho alvo) */
    .bloco.antes,
    .vivoAlvo.antes {
        box-shadow: inset 0 2px 0 var(--luz-texto);
    }
    .bloco.depois,
    .vivoAlvo.depois {
        box-shadow: inset 0 -2px 0 var(--luz-texto);
    }
    .bloco.pedindo .tempo {
        color: var(--luz-ambar);
    }
    .bloco[draggable="true"] {
        cursor: grab;
    }
    .novoBloco {
        width: 100%;
        height: 28px;
        margin: 12px 0 0;
        padding: 0 8px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        text-align: left;
        font: inherit;
        font-size: 12px;
        color: var(--luz-mudo);
        cursor: pointer;
    }
    .novoBloco:hover {
        color: var(--luz-texto);
        background: var(--luz-hover);
    }
    .vazio {
        margin: 12px 8px;
        font-size: 12px;
        color: var(--luz-mudo);
    }
</style>
