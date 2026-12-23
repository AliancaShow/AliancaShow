<script lang="ts">
    // Leva K / leva 43 (segunda lingua): o EDITOR. A esquerda a letra original; a direita os slides PT, os repetidos uma vez so. Uma linha do
    // original entra na linha marcada (clique), ou onde a pessoa clicar/soltar/colar um trecho selecionado. So o lugar escolhido muda: nada
    // empurra os outros slides. Ctrl+Z desfaz aqui dentro. Nada e gravado ate "Gravar". A conta: utils/aliancaLinguaEditar.ts.
    // Revisao: cada resposta da internet/maquina leva a `sessao` em que foi pedida (fechar/abrir outra musica no meio descarta o resultado);
    // Gravar so regrava os cartoes mexidos (o "rev" dos outros fica).
    import { tick } from "svelte"
    import { showsCache } from "../../stores"
    import { lotePartes } from "../../utils/aliancaPartesLote"
    import Icon from "../helpers/Icon.svelte"
    import { loadShows } from "../helpers/setShow"
    import { avisar } from "../../utils/aliancaAvisos"
    import { escFechou } from "../../utils/aliancaToque"
    import { editorDaLingua, filaDaLingua } from "../../utils/aliancaLinguaEstado"
    import { FalhaDaMaquina, fecharEditorDaLingua, gravarLingua, internetDaLingua, irmaoDoProjetor, medirNaoCabe, tirarLingua } from "../../utils/aliancaLingua"
    import { CODIGOS_LINGUA, type CodigoLingua } from "../../utils/aliancaLinguaSaida"
    import { cartoesDoShow, linhasUsadas, porMaquina, rodape, secoesDoOriginal, secoesUnicas, selosDoCartao, vaziasParaMaquina, type Cartao, type SecaoOriginal } from "../../utils/aliancaLinguaAlinhar"
    import { aGravar, agruparIguais, doGrupo, escreverNoLugar, igualarGrupos, porNoLugar, proximoLugar, semBloco, type Grupo, type Lugar } from "../../utils/aliancaLinguaEditar"
    import { slidesCheios, sugerir } from "../../utils/aliancaLinguaSequencia"
    import { escolherResultado, lerOriginal, pareceOutraLingua, primeiroArtista } from "../../utils/aliancaLinguaOriginal"
    import { andarNaFila, ehAVezNaFila, esperarVezDaFila, fecharFila, marcarPedidoDaFila, podeGravarNaFila } from "../../utils/aliancaLinguaFila"
    import { NOMES_PT, type GrupoGlobal } from "../../utils/aliancaPartesLogica"

    function portal(no: HTMLElement) {
        document.body.appendChild(no)
        return { destroy: () => no.remove() }
    }

    const CORES: { [g: string]: string } = { verse: "#5b8def", chorus: "#e0a03a", bridge: "#a06ee0", pre_chorus: "#3fb7a6", intro: "#888", outro: "#888", tag: "#c46f9a" }
    const cor = (c: Cartao) => c.cor || CORES[c.rotulo || ""] || "#888"
    const nomeDaParte = (c: Cartao) => c.parte || (c.rotulo ? NOMES_PT[c.rotulo as GrupoGlobal] : "") || "Slide"
    const nomeDoRotulo = (s: SecaoOriginal) => (s.rotulo ? NOMES_PT[s.rotulo].toUpperCase() : "")

    let aberto: { showId: string; codigo: CodigoLingua } | null = null
    let codigo: CodigoLingua = "en"
    let cartoes: Cartao[] = []
    let secoes: SecaoOriginal[] = []
    let grupos: Grupo[] = []
    /** a linha que recebe o proximo clique na letra original */
    let alvo: Lugar = { g: 0, j: 0 }
    /** tudo cheio: nenhuma linha marcada, para o proximo clique nao trocar nada */
    const NENHUM: Lugar = { g: -1, j: 0 }
    /** o trecho selecionado a esquerda: o clique numa linha da direita poe ele ali */
    let trecho: string[] | null = null
    /** desfazer dentro do editor (o que ainda nao foi gravado); digitar na mesma linha conta uma vez */
    let passos: { cartoes: Cartao[]; grupos: Grupo[]; alvo: Lugar }[] = []
    /** o que Ctrl+Z tirou, para o Ctrl+Y (ou Ctrl+Shift+Z); escrever de novo esvazia */
    let refazeres: typeof passos = []
    let ultimaChave = ""
    let fonte = ""
    let origem: { titulo?: string; artista?: string; fonte?: string; url?: string } | null = null
    let painel: "" | "buscar" | "colar" = ""
    let mensagem = ""
    let erro = ""
    let ocupado = false
    let mexeu = false
    let naoCabem = new Set<string>()
    let titulo = ""
    let artista = ""
    let colado = ""
    let resultados: any[] = []

    /** a musica/lingua aberta agora: o que volta da internet depois de trocar (ou fechar) e descartado */
    let sessao = 0
    /** os cartoes como abriram (ou como foram gravados): Gravar so regrava os que mudaram */
    let abertura: Cartao[] = []
    /** os mesmos, com o bloco antigo arrumado linha a linha para a tela (arrumar nao e mexer: so grava onde a pessoa mudou) */
    let arrumada: Cartao[] = []
    let arrastandoDoCampo = false
    let confirmaTirar = false
    let confirmaLingua = ""
    const PAUSA_DA_MAQUINA = 350
    const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))
    $: loteRodando = $lotePartes.fase === "rodando" || $lotePartes.fase === "aplicando"

    $: abrir($editorDaLingua)
    async function abrir(e: typeof $editorDaLingua) {
        if (!e) {
            aberto = null
            sessao++
            ocupado = false
            return
        }
        if (aberto && aberto.showId === e.showId && aberto.codigo === e.codigo) return
        sessao++
        ocupado = false
        aberto = e
        codigo = e.codigo
        const minha = sessao
        esvaziar()
        await loadShows([e.showId])
        // leva 42: abriu outra (ou fechou) enquanto esta carregava
        if (minha !== sessao) return
        recarregar()
        // aberto por outro caminho: a fila acabou
        if (ehAVezNaFila(e.showId)) buscarSozinho()
        else fecharFila()
    }
    // ---- leva 42: a fila "Buscar as letras que faltam" (este editor, uma musica atras da outra; nada e gravado sem clique)
    $: fila = $filaDaLingua
    $: naFila = !!fila && !!aberto && fila.itens[fila.i]?.showId === aberto.showId && fila.codigo === codigo
    async function buscarSozinho() {
        painel = "buscar"
        const minha = sessao
        ocupado = true
        mensagem = "Buscando a letra original…"
        await esperarVezDaFila()
        if (minha !== sessao) return
        ocupado = false
        await buscar()
        if (minha !== sessao || erro) return
        if (mexeu) {
            mensagem = "Você já escreveu nesta música: a letra achada não entrou sozinha. Clique num resultado para usar."
            return
        }
        const certo = escolherResultado(resultados, titulo, artista)
        if (certo) {
            await pegar(certo)
        } else mensagem = "Nenhum resultado bate com o título e o artista: escolha um da lista, cole a letra ou pule."
    }
    function gravarEProxima() {
        if (!aberto) return
        const nome = show?.name || ""
        if (!gravar()) return
        if (naoCabem.size) avisar(`“${nome}”: ${naoCabem.size} slide(s) não cabem na caixa com a 2ª língua`, "aviso", `lingua-nao-cabe-${aberto.showId}`)
        andarNaFila()
    }
    $: show = aberto ? ($showsCache as any)[aberto.showId] : null
    /** nada da musica anterior fica na tela enquanto a outra carrega (ou se ela nao carregar) */
    function esvaziar() {
        cartoes = []
        abertura = []
        arrumada = []
        confirmaTirar = false
        confirmaLingua = ""
        grupos = []
        secoes = []
        passos = []
        refazeres = []
        ultimaChave = ""
        trecho = null
        alvo = { g: 0, j: 0 }
        mexeu = false
        resultados = []
        naoCabem = new Set()
        mensagem = ""
        erro = ""
    }
    function recarregar() {
        esvaziar()
        const s: any = aberto ? ($showsCache as any)[aberto.showId] : null
        if (!s) {
            erro = "A música não carregou."
            return
        }
        abertura = cartoesDoShow(s, codigo)
        arrumada = abertura.map(semBloco)
        grupos = agruparIguais(arrumada)
        cartoes = igualarGrupos(arrumada, grupos)
        mexeu = aGravar(abertura, arrumada, cartoes, grupos).length > 0
        alvo = primeiroVazio() || NENHUM
        const meta = s.meta?.aliancaLinguas?.[codigo] || {}
        // leva 42: sem titulo guardado, o EN abre com o original da musica (meta.original = "Título (Artista)")
        const original = codigo === "en" && !meta.titulo ? lerOriginal(s.meta?.original) : null
        titulo = meta.titulo || original?.titulo || ""
        artista = meta.artista || primeiroArtista(original?.artista || "")
        origem = meta.titulo || meta.fonte ? { ...meta } : null
        fonte = meta.fonte ? `${meta.fonte}${meta.titulo ? ` · “${meta.titulo}”` : ""}` : ""
        painel = ""
    }
    function trocarLingua(c: CodigoLingua) {
        if (c === codigo || !aberto) return
        // o que nao foi gravado se perde ao trocar: pede um segundo clique
        if (mexeu && confirmaLingua !== c) {
            confirmaLingua = c
            mensagem = `Há mudanças sem gravar. Clique em ${c.toUpperCase()} de novo para descartar.`
            return
        }
        sessao++
        ocupado = false
        codigo = c
        aberto = { ...aberto, codigo: c }
        recarregar()
    }
    /** a estrofe que o original repete aparece uma vez so */
    $: unicas = secoesUnicas(secoes)
    $: usadas = linhasUsadas(secoes, cartoes)
    $: textoRodape = rodape(cartoes, codigo, naoCabem.size)
    $: temTexto = slidesCheios(cartoes) > 0

    function primeiroVazio(): Lugar | null {
        for (const [g, grupo] of grupos.entries()) {
            const j = doGrupo(cartoes, grupo).trad.findIndex((t) => !t.trim())
            if (j >= 0) return { g, j }
        }
        return null
    }
    function mudar(novos: Cartao[], chave = "", novosGrupos = grupos) {
        if (novos === cartoes) return
        if (!chave || chave !== ultimaChave) passos = [...passos.slice(-99), { cartoes, grupos, alvo }]
        refazeres = []
        confirmaLingua = ""
        ultimaChave = chave
        cartoes = novos
        grupos = novosGrupos
        mexeu = aGravar(abertura, arrumada, cartoes, grupos).length > 0
        naoCabem = new Set()
    }
    function desfazer() {
        const p = passos[passos.length - 1]
        if (!p) {
            mensagem = "Nada a desfazer aqui. O que já foi gravado: feche o editor e use Ctrl+Z."
            return
        }
        passos = passos.slice(0, -1)
        refazeres = [...refazeres, { cartoes, grupos, alvo }]
        irPara(p)
    }
    function refazer() {
        const p = refazeres[refazeres.length - 1]
        if (!p) return
        refazeres = refazeres.slice(0, -1)
        passos = [...passos, { cartoes, grupos, alvo }]
        irPara(p)
    }
    function irPara(p: (typeof passos)[number]) {
        ultimaChave = ""
        cartoes = p.cartoes
        grupos = p.grupos
        alvo = p.alvo
        mexeu = aGravar(abertura, arrumada, cartoes, grupos).length > 0
        naoCabem = new Set()
    }

    // ---- por a letra no lugar: clique na linha, trecho selecionado, arrastar ou Ctrl+V
    async function colocar(linhas: string[], onde: Lugar = alvo) {
        if (!grupos[onde.g]) {
            mensagem = "Marque uma linha à direita."
            return
        }
        const r = porNoLugar(cartoes, grupos, onde, linhas)
        erro = ""
        mudar(r.cartoes)
        alvo = r.depois || NENHUM
        mensagem = r.sobrou ? `${r.sobrou} ${r.sobrou === 1 ? "linha ficou" : "linhas ficaram"} sem lugar no fim da música.` : ""
        await tick()
        campoDe(alvo)?.scrollIntoView({ block: "nearest" })
    }
    const emLinhas = (t: string) => t.split(/\r?\n/).filter((l) => l.trim())
    const selecionado = () => window.getSelection()?.toString() || ""
    function largouSelecao() {
        const s = window.getSelection()
        const dentro = !!s && !s.isCollapsed && !!s.anchorNode && !!document.querySelector('[data-acao="lingua-original"]')?.contains(s.anchorNode)
        trecho = dentro ? emLinhas(selecionado()) : null
        if (trecho && !trecho.length) trecho = null
    }
    /** com um trecho selecionado, o clique na linha da direita poe ele ali (em vez de so por o cursor) */
    function apertouNaLinha(e: MouseEvent, l: Lugar) {
        if (!trecho || e.button !== 0) return
        e.preventDefault()
        colocar(trecho, l)
        trecho = null
        window.getSelection()?.removeAllRanges()
    }
    function colouNaLinha(e: ClipboardEvent, l: Lugar) {
        const linhas = emLinhas(e.clipboardData?.getData("text/plain") || "")
        // uma linha so: o colar normal do campo (no ponto do cursor)
        if (linhas.length < 2) return
        e.preventDefault()
        colocar(linhas, l)
    }
    function soltouNaLinha(e: DragEvent, l: Lugar) {
        // arrastou de dentro de uma linha: vale o arrastar normal do campo
        if (arrastandoDoCampo) return
        const linhas = emLinhas(e.dataTransfer?.getData("text/plain") || "")
        if (!linhas.length) return
        e.preventDefault()
        trecho = null
        colocar(linhas, l)
    }

    // ---- original: colar e buscar
    function encaixar(texto: string, de: { fonte?: string; titulo?: string; artista?: string; url?: string } | null) {
        const s = secoesDoOriginal(texto)
        if (!s.length) {
            erro = "Nada de letra no texto."
            return
        }
        secoes = s
        if (de) {
            origem = { ...(origem || {}), ...de }
            fonte = `${de.fonte || "colada"}${de.titulo ? ` · “${de.titulo}”` : ""}`
        }
        painel = ""
        erro = ""
        mensagem = ""
        // musica que ja tem texto: a letra entra so a esquerda; o que esta nos slides nao e trocado sem pedir
        if (!temTexto) encaixarTudo()
        const outra = codigo === "en" ? pareceOutraLingua(texto) : null
        if (outra) erro = `Atenção: esta letra parece estar em ${outra}, não em inglês. Confira antes de gravar.`
    }
    /** a sugestao automatica em todos os slides (desfaz com Ctrl+Z) */
    function encaixarTudo() {
        const limpos = cartoes.map((c) => ({ ...c, trad: c.trad.map(() => ""), maquina: c.trad.map(() => false), bloco: false }))
        const novosGrupos = agruparIguais(limpos)
        const novos = igualarGrupos(sugerir(limpos, secoes).cartoes.map(semBloco), novosGrupos)
        mudar(novos, "", novosGrupos)
        alvo = primeiroVazio() || NENHUM
        mensagem = `${slidesCheios(novos)} de ${novos.length} slides preenchidos. Confira e complete.`
    }
    function limparTudo() {
        mudar(
            cartoes.map((c) => ({ ...c, trad: c.trad.map(() => ""), maquina: c.trad.map(() => false) })),
            "",
            agruparIguais(cartoes.map((c) => ({ ...c, trad: [] })))
        )
        alvo = { g: 0, j: 0 }
        mensagem = ""
    }
    function colar() {
        encaixar(colado, { fonte: "colada" })
        colado = ""
    }
    async function buscar() {
        if (ocupado) return
        if (!titulo.trim()) {
            erro = "Digite o título original (o nome em inglês da música)."
            return
        }
        if (loteRodando) {
            erro = "O “Organizar partes” está buscando letras agora: espere terminar (duas buscas juntas fazem os sites recusarem)."
            return
        }
        const minha = sessao
        ocupado = true
        erro = ""
        mensagem = "Buscando…"
        marcarPedidoDaFila()
        resultados = []
        try {
            const r = await internetDaLingua.perguntar({ acao: "buscar", titulo: titulo.trim(), artista: artista.trim() })
            if (minha !== sessao) return
            if (!r) erro = "A busca não respondeu (sem internet?). Cole a letra."
            else if (r.bloqueado) erro = "O site recusou a busca agora (muitas consultas). Tente daqui a pouco ou cole a letra."
            else {
                resultados = (r.resultados || []).slice(0, 6)
                if (!resultados.length) erro = r.respondeu ? "Nada encontrado com esse título. Confira o nome original ou cole a letra." : "As fontes não responderam (sem internet?). Cole a letra."
            }
            mensagem = ""
        } catch (e) {
            if (minha !== sessao) return
            erro = "A busca falhou: " + String((e as any)?.message || e)
            mensagem = ""
        }
        ocupado = false
    }
    async function pegar(res: any) {
        if (ocupado) return
        const minha = sessao
        ocupado = true
        erro = ""
        mensagem = "Trazendo a letra…"
        marcarPedidoDaFila()
        try {
            const r = await internetDaLingua.perguntar({ acao: "pegar", resultado: res })
            if (minha !== sessao) return
            if (!r?.texto) {
                erro = r?.bloqueado ? `${res.source || "O site"} recusou agora. Tente outro resultado ou cole a letra.` : `${res.source || "O site"} não trouxe a letra. Tente outro resultado ou cole.`
                mensagem = ""
            } else {
                encaixar(r.texto, { fonte: res.source || "internet", titulo: titulo.trim() || res.title, artista: artista.trim() || res.artist, url: res.url || res.key })
                resultados = []
            }
        } catch (e) {
            if (minha !== sessao) return
            erro = "Não deu para trazer a letra: " + String((e as any)?.message || e)
            mensagem = ""
        }
        ocupado = false
    }

    // ---- maquina (secundario): so linhas vazias. Uma linha por vez com pausa; o limite (429) para tudo; toda falha e dita
    async function rascunho() {
        // um slide por grupo: o refrao repetido vale pelo texto que ja existe em qualquer um deles (a maquina nunca passa por cima)
        const primeiros = new Set(grupos.map((g) => g.indices[0]))
        const vazias = vaziasParaMaquina(igualarGrupos(cartoes, grupos)).filter((v) => primeiros.has(v.i))
        if (!vazias.length) {
            mensagem = "Nenhuma linha vazia (o rascunho só preenche o que falta)."
            return
        }
        const minha = sessao
        ocupado = true
        erro = ""
        mensagem = `Rascunho automático: 0 de ${vazias.length}…`
        const respostas: { i: number; j: number; texto: string | null }[] = []
        let falhas = 0
        let motivo = ""
        let parou = false
        for (const [k, v] of vazias.entries()) {
            if (k > 0) await esperar(PAUSA_DA_MAQUINA)
            if (minha !== sessao) return
            try {
                respostas.push({ ...v, texto: await internetDaLingua.traduzir(v.pt, codigo) })
            } catch (e) {
                falhas++
                motivo = String((e as any)?.message || e)
                respostas.push({ ...v, texto: null })
                if (e instanceof FalhaDaMaquina && e.limite) parou = true
                else if (falhas >= 3 && respostas.every((r) => !r.texto)) parou = true
            }
            if (minha !== sessao) return
            mensagem = `Rascunho automático: ${k + 1} de ${vazias.length}…`
            if (parou) break
        }
        const feitas = respostas.filter((r) => r.texto && r.texto.trim()).length
        const semResposta = vazias.length - feitas
        if (feitas) mudar(igualarGrupos(porMaquina(igualarGrupos(cartoes, grupos), respostas), grupos))
        mensagem = feitas ? `Rascunho de máquina em ${feitas} ${feitas === 1 ? "linha" : "linhas"} (cinza, “máq”). Revise antes do culto.` : ""
        if (semResposta) erro = `${semResposta} ${semResposta === 1 ? "linha ficou" : "linhas ficaram"} sem rascunho${parou ? " (parou)" : ""}: ${motivo || "sem resposta"}.${feitas ? "" : " Nada mudou."}`
        ocupado = false
    }

    // ---- gravar
    function gravar(): boolean {
        if (!aberto) return false
        // musica no ar (ou bloqueada) nao e gravada: o tamanho do portugues poderia mudar no telao
        const motivo = podeGravarNaFila(aberto.showId)
        if (motivo) {
            erro = motivo
            mensagem = ""
            return false
        }
        cartoes = igualarGrupos(cartoes, grupos)
        const medidos = medirNaoCabe(cartoes, irmaoDoProjetor(aberto.showId))
        naoCabem = medidos
        const mexidos = aGravar(abertura, arrumada, cartoes, grupos)
        if (gravarLingua(aberto.showId, codigo, mexidos, origem, medidos.size)) {
            mexeu = false
            erro = ""
            const gravados = new Set(mexidos.map((c) => c.id))
            // o que foi gravado leva o PT de agora: o aviso "PT mudou" some sem precisar reabrir
            cartoes = cartoes.map((c) => (gravados.has(c.id) ? { ...c, base: c.trad.some((t) => t.trim()) ? [...c.pt] : null } : c))
            abertura = abertura.map((c, i) => (gravados.has(c.id) ? cartoes[i] : c))
            arrumada = abertura.map(semBloco)
            passos = []
            refazeres = []
            ultimaChave = ""
            mensagem = `Gravado${medidos.size ? ` · ${medidos.size} ${medidos.size === 1 ? "slide não cabe" : "slides não cabem"}` : ""}`
            return true
        }
        return false
    }
    function tirar() {
        if (!aberto) return
        const motivo = podeGravarNaFila(aberto.showId)
        if (motivo) {
            erro = motivo
            mensagem = ""
            return
        }
        if (!confirmaTirar) {
            confirmaTirar = true
            return
        }
        confirmaTirar = false
        if (tirarLingua(aberto.showId, codigo)) setTimeout(recarregar, 80)
        else mensagem = `Não há ${codigo.toUpperCase()} gravado nesta música.`
    }
    function fechar() {
        fecharFila()
        fecharEditorDaLingua()
    }

    // ---- teclado nas linhas: Enter vai para a proxima
    const campoDe = (l: Lugar) => document.querySelector(`[data-linha-trad="${l.g}:${l.j}"]`) as HTMLInputElement | null
    function teclaNaLinha(e: KeyboardEvent, l: Lugar) {
        if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault()
            const prox = proximoLugar(cartoes, grupos, l)
            if (prox) campoDe(prox)?.focus()
        }
        e.stopPropagation()
    }

    function teclaGlobal(e: KeyboardEvent) {
        if (!aberto) return
        if (e.key === "Escape") {
            e.preventDefault()
            e.stopImmediatePropagation()
            escFechou()
            if (painel) painel = ""
            else fechar()
            return
        }
        // o editor e modal: as teclas do telao (setas, espaco, F1...) nao passam enquanto ele esta aberto
        const el = e.target as HTMLElement
        const campo = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")
        // Ctrl+Z desfaz o ultimo passo DESTE editor (nos campos de busca/colar vale o desfazer do proprio campo); o historico do app nao anda
        const teclaDesfazer = (e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase())
        if (teclaDesfazer && (!campo || el.dataset?.linhaTrad)) {
            e.preventDefault()
            if (e.key.toLowerCase() === "y" || e.shiftKey) refazer()
            else desfazer()
        }
        if (!campo || teclaDesfazer) e.stopImmediatePropagation()
    }
</script>

<svelte:window on:keydown|capture={teclaGlobal} on:mouseup={() => aberto && setTimeout(largouSelecao)} on:copy={() => (trecho = null)} />

{#if aberto}
    <div class="fundo" use:portal data-acao="lingua-editor" role="presentation">
        <div class="editor" role="dialog" aria-label="Segunda língua">
            <div class="ecab">
                <span class="tt">{show?.name || "Música"}</span>
                <div class="segL" role="tablist">
                    {#each CODIGOS_LINGUA as c}
                        <button type="button" role="tab" class:on={codigo === c} aria-selected={codigo === c} data-acao="lingua-aba-{c}" tabindex="-1" on:click={() => trocarLingua(c)}>{c.toUpperCase()}</button>
                    {/each}
                </div>
                <div class="esp" />
                <button type="button" class="bt" class:on={painel === "buscar"} data-acao="lingua-buscar" disabled={ocupado} on:click={() => (painel = painel === "buscar" ? "" : "buscar")}><Icon id="search" size={0.9} white />Buscar</button>
                <button type="button" class="bt" class:on={painel === "colar"} data-acao="lingua-colar" disabled={ocupado} on:click={() => (painel = painel === "colar" ? "" : "colar")}><Icon id="paste" size={0.9} white />Colar</button>
                <button type="button" class="bt sec" data-acao="lingua-maquina" disabled={ocupado || !cartoes.length} data-title="Traduz só as linhas vazias" on:click={rascunho}>Traduzir vazias</button>
                <button type="button" class="bt pri" data-acao="lingua-gravar" disabled={ocupado || !mexeu} on:click={gravar}>Gravar</button>
                <button type="button" class="bt sec x" data-acao="lingua-fechar" data-title={mexeu ? "Fechar sem gravar" : "Fechar"} aria-label="Fechar" on:click={fechar}><Icon id="close" size={0.9} white /></button>
            </div>

            {#if naFila && fila}
                <div class="fila" data-acao="lingua-fila">
                    <b>{fila.i + 1} de {fila.itens.length}</b>
                    <span class="esp" />
                    <button type="button" class="bt sec" data-acao="lingua-fila-pular" on:click={andarNaFila}>Pular</button>
                    <button type="button" class="bt pri" data-acao="lingua-fila-gravar" disabled={ocupado || !mexeu} on:click={gravarEProxima}>Gravar e próxima</button>
                </div>
            {/if}
            {#if painel === "buscar"}
                <div class="painel" data-acao="lingua-painel-buscar">
                    <input class="edit campo" placeholder="Título original (ex.: I Surrender)" bind:value={titulo} data-acao="lingua-titulo" on:keydown={(e) => (e.stopPropagation(), e.key === "Enter" && buscar())} />
                    <input class="edit campo curto" placeholder="Artista (ex.: Hillsong)" bind:value={artista} data-acao="lingua-artista" on:keydown={(e) => (e.stopPropagation(), e.key === "Enter" && buscar())} />
                    <button type="button" class="bt pri" disabled={ocupado || loteRodando} title={loteRodando ? "O “Organizar partes” está buscando letras agora: espere terminar" : ""} data-acao="lingua-buscar-ir" on:click={buscar}>Buscar</button>
                    {#if resultados.length}
                        <div class="resultados" data-acao="lingua-resultados">
                            {#each resultados as r}
                                <button type="button" class="res" disabled={ocupado} on:click={() => pegar(r)}><b>{r.title || "?"}</b> <span class="mudo">{r.artist || ""} · {r.source || ""}</span></button>
                            {/each}
                        </div>
                    {/if}
                </div>
            {:else if painel === "colar"}
                <div class="painel col" data-acao="lingua-painel-colar">
                    <textarea class="edit campo area" rows="8" placeholder="Letra original" bind:value={colado} data-acao="lingua-texto" on:keydown|stopPropagation />
                    <div class="linha">
                        <button type="button" class="bt pri" disabled={!colado.trim()} data-acao="lingua-encaixar" on:click={colar}>Usar</button>
                    </div>
                </div>
            {/if}
            {#if erro}<div class="msg erro" data-acao="lingua-erro">{erro}</div>{/if}{#if mensagem}<div class="msg" data-acao="lingua-msg">{mensagem}</div>{/if}

            <div class="ecorpo">
                <div class="orig" data-acao="lingua-original">
                    {#if secoes.length}
                        <div class="fonte">
                            <span class="nomeF" data-title={fonte}>{fonte}</span>
                            <button type="button" class="bt sec mini2" data-acao="lingua-encaixar-tudo" data-title="Preenche todos os slides com um palpite" on:click={encaixarTudo}>Encaixar tudo</button>
                        </div>
                        {#each unicas as i (i)}
                            {@const s = secoes[i]}
                            <div class="sec-o" style="--cor:{CORES[s.rotulo || ''] || '#888'}" data-secao={i}>
                                <div class="r">
                                    {nomeDoRotulo(s) || s.cabecalho || "—"}
                                    <button type="button" class="todas" data-acao="lingua-estrofe" data-title="Pôr a estrofe a partir da linha marcada" aria-label="Pôr a estrofe" on:click={() => colocar(s.linhas)}>→</button>
                                </div>
                                <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
                                {#each s.linhas as l, j}<div class="lo" class:usada={usadas.has(`${i}:${j}`)} data-linha-original="{i}:{j}" on:click={() => !selecionado() && colocar([l])}>{l}</div>{/each}
                            </div>
                        {/each}
                    {:else}
                        <p class="mudo">{fonte || "Sem letra original"}</p>
                    {/if}
                </div>
                <div class="slides" class:colando={!!trecho} data-acao="lingua-cartoes">
                    {#each grupos as g, gi (cartoes[g.indices[0]].id)}
                        {@const c = doGrupo(cartoes, g)}
                        {@const selos = selosDoCartao(
                            c,
                            g.indices.some((i) => naoCabem.has(cartoes[i].id))
                        ).filter((s) => ["mudou", "maquina", "naoCabe"].includes(s.tipo))}
                        <div class="card" style="--cor:{cor(c)}" data-cartao={c.id}>
                            <div class="ch">
                                <span class="g" /><span class="nome">{g.indices[0] + 1} · {nomeDaParte(c)}</span>
                                {#if g.indices.length > 1}<span class="vezes" data-title="Repete nos slides {g.indices.map((i) => i + 1).join(', ')}">×{g.indices.length}</span>{/if}
                                <span class="esp" />
                                {#each selos as s}<span class="selo {s.tipo}" data-selo={s.tipo}>{s.texto}</span>{/each}
                            </div>
                            {#each c.pt.filter((p) => p.trim()) as p, j}
                                {@const mudouAqui = !!c.base && (c.base.filter((b) => b.trim())[j] || "").trim().toLowerCase() !== p.trim().toLowerCase()}
                                <div class="par" class:alvo={alvo.g === gi && alvo.j === j}>
                                    <div class="p">{p}</div>
                                    <input
                                        class="edit e"
                                        class:vazio={!c.trad[j]?.trim()}
                                        class:maq={c.maquina[j]}
                                        class:mudou={mudouAqui}
                                        value={c.trad[j] || ""}
                                        data-linha-trad="{gi}:{j}"
                                        on:mousedown={(e) => apertouNaLinha(e, { g: gi, j })}
                                        on:focus={() => (alvo = { g: gi, j })}
                                        on:paste={(e) => colouNaLinha(e, { g: gi, j })}
                                        on:dragstart={() => (arrastandoDoCampo = true)}
                                        on:dragend={() => (arrastandoDoCampo = false)}
                                        on:dragover={(e) => !arrastandoDoCampo && e.preventDefault()}
                                        on:drop={(e) => soltouNaLinha(e, { g: gi, j })}
                                        on:keydown={(e) => teclaNaLinha(e, { g: gi, j })}
                                        on:input={(e) => mudar(escreverNoLugar(cartoes, grupos, { g: gi, j }, e.currentTarget.value), `${gi}:${j}`)}
                                    />
                                </div>
                            {/each}
                        </div>
                    {/each}
                </div>
            </div>
            <div class="erod">
                <span data-acao="lingua-rodape">{textoRodape}</span>
                <span class="esp" />
                <button type="button" class="bt sec mini2" data-acao="lingua-desfazer" data-title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!passos.length} on:click={desfazer}><Icon id="undo" size={0.8} white /></button>
                <button type="button" class="bt sec mini2" data-acao="lingua-limpar" disabled={!temTexto} data-title="Esvazia as linhas (Ctrl+Z desfaz)" on:click={limparTudo}>Limpar</button>
                <button type="button" class="bt sec mini2" data-acao="lingua-tirar" disabled={ocupado} data-title="Apaga o {codigo.toUpperCase()} gravado nesta música" aria-label="Tirar o {codigo.toUpperCase()}" on:click={tirar} on:mouseleave={() => (confirmaTirar = false)}><Icon id="delete" size={0.8} white />{#if confirmaTirar}Tirar mesmo?{/if}</button>
            </div>
        </div>
    </div>
{/if}

<style>
    .fundo {
        position: fixed;
        inset: 0;
        z-index: 8000;
        display: flex;
        align-items: center;
        justify-content: center;
        background: color-mix(in srgb, var(--luz-fundo) 75%, transparent);
        -webkit-app-region: no-drag;
    }
    .editor {
        width: min(1240px, 96vw);
        height: min(860px, 92vh);
        display: flex;
        flex-direction: column;
        background: var(--luz-painel-opaco);
        border: 1px solid var(--luz-borda);
        border-radius: 12px;
        overflow: hidden;
        color: var(--luz-texto);
        font-size: 13px;
    }
    .fila {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 14px;
        border-bottom: 1px solid var(--luz-linha);
    }
    .ecab {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 14px;
        border-bottom: 1px solid var(--luz-linha);
    }
    .tt {
        font-size: 15px;
        font-weight: 700;
    }
    .mudo {
        color: var(--luz-mudo);
    }
    .esp {
        flex: 1;
    }
    .bt {
        height: 32px;
        padding: 0 12px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border-radius: var(--luz-raio-acao);
        border: 1px solid var(--luz-borda);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
    }
    .bt:disabled {
        opacity: 0.45;
        cursor: default;
    }
    .bt.on {
        background: var(--luz-hover);
    }
    .bt.pri {
        background: var(--luz-texto);
        color: var(--luz-tinta);
        border-color: transparent;
    }
    .bt.sec {
        background: transparent;
        color: var(--luz-mudo);
        font-weight: 500;
    }
    .bt.mini2 {
        height: 22px;
        padding: 0 8px;
        font-size: 11.5px;
    }
    .segL {
        display: flex;
        padding: 3px;
        gap: 2px;
        background: var(--luz-trilho);
        border-radius: 9px;
    }
    .segL button {
        padding: 4px 10px;
        border: 0;
        border-radius: 6px;
        font: inherit;
        font-weight: 700;
        font-size: 12px;
        color: var(--luz-mudo);
        background: transparent;
        cursor: pointer;
    }
    .segL button.on {
        background: var(--luz-ambar);
        color: var(--luz-tinta);
    }
    .painel {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding: 10px 14px;
        border-bottom: 1px solid var(--luz-linha);
    }
    .painel.col {
        flex-direction: column;
        align-items: stretch;
    }
    .painel .linha {
        display: flex;
        gap: 10px;
        align-items: center;
    }
    .campo {
        height: 32px;
        padding: 0 10px;
        min-width: 300px;
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-campo, 8px);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
    }
    .campo.curto {
        min-width: 180px;
    }
    .campo.area {
        height: auto;
        padding: 8px 10px;
        resize: vertical;
        font-family: inherit;
    }
    .resultados {
        width: 100%;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .res {
        padding: 6px 10px;
        border: 1px solid var(--luz-borda);
        border-radius: 8px;
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        cursor: pointer;
    }
    .msg {
        padding: 6px 14px;
        font-size: 12.5px;
        color: var(--luz-ambar);
        border-bottom: 1px solid var(--luz-linha);
    }
    .msg.erro {
        color: var(--luz-vermelho-claro);
    }
    .ecorpo {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 330px 1fr;
    }
    .orig {
        border-right: 1px solid var(--luz-linha);
        padding: 12px 14px;
        overflow: auto;
    }
    .fonte {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: var(--luz-mudo);
        margin-bottom: 8px;
    }
    .nomeF {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .sec-o {
        margin-bottom: 10px;
        padding: 4px 0 4px 8px;
        border-left: 3px solid var(--cor);
    }
    .sec-o .r {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11px;
        font-weight: 700;
        color: var(--cor);
        letter-spacing: 0.04em;
        user-select: none;
    }
    .todas {
        width: 24px;
        height: 20px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        cursor: pointer;
    }
    .todas:hover {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    .lo {
        padding: 2px 6px;
        border-radius: 4px;
        font-size: 13px;
        line-height: 1.5;
        color: var(--luz-texto);
        user-select: text;
        cursor: pointer;
    }
    .lo:hover {
        background: var(--luz-hover);
    }
    .lo::selection {
        background: var(--luz-ambar);
        color: var(--luz-tinta);
    }
    .lo.usada {
        color: var(--luz-fraco);
    }
    .slides {
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow: auto;
    }
    .card {
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-cartao);
        overflow: hidden;
        flex-shrink: 0;
    }
    .vezes {
        color: var(--luz-mudo);
        font-weight: 600;
    }
    .par.alvo {
        box-shadow: inset 0 0 0 2px var(--luz-ambar);
    }
    .colando input.e {
        cursor: copy;
    }
    .colando input.e:hover {
        background: rgba(241, 210, 120, 0.25);
    }
    .ch {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;
        background: rgba(255, 255, 255, 0.03);
        border-bottom: 1px solid var(--luz-linha);
        font-size: 12px;
    }
    .g {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        background: var(--cor);
    }
    .nome {
        font-weight: 700;
    }
    .selo {
        font-size: var(--luz-fs-selo);
        font-weight: 700;
        letter-spacing: 0.04em;
        padding: 1px 6px;
        border-radius: var(--luz-raio-selo);
        white-space: nowrap;
    }
    .selo.naoCabe {
        color: var(--luz-vermelho-claro);
        background: var(--luz-vermelho-lavagem);
    }
    .selo.maquina {
        color: var(--luz-mudo);
        background: var(--luz-campo);
    }
    .selo.mudou {
        color: var(--luz-ambar);
        border: 1px dashed rgba(241, 210, 120, 0.5);
    }
    .par {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }
    .par > * {
        padding: 6px 10px;
        font-size: 13px;
        border: 0;
        border-bottom: 1px solid var(--luz-linha);
    }
    .p {
        font-weight: 700;
        text-transform: uppercase;
        font-size: 12.5px;
        letter-spacing: 0.02em;
    }
    input.e {
        font: inherit;
        font-style: italic;
        color: rgb(255 236 179 / 0.92);
        background: rgba(241, 210, 120, 0.04);
        border-left: 1px solid var(--luz-linha);
        outline: none;
    }
    input.e:focus {
        background: rgba(241, 210, 120, 0.1);
    }
    input.e.vazio {
        background: var(--luz-vermelho-lavagem);
    }
    input.e.maq {
        color: var(--luz-mudo);
    }
    input.e.mudou {
        box-shadow: inset 3px 0 0 var(--luz-ambar);
    }
    .erod {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        border-top: 1px solid var(--luz-linha);
        color: var(--luz-mudo);
        font-size: 12px;
    }
</style>
