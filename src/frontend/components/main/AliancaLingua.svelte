<script lang="ts">
    // Leva K (segunda lingua, desenho v2 §6): o EDITOR DE ALINHAMENTO. A esquerda a letra original (buscada pela busca de letras que o app
    // ja usa para o PT, ou colada), cortada em secoes; a direita os slides PT na ordem do arranjo, sem repeticao, com a sugestao automatica
    // (secao com parte pelos blocos da leva H, depois linha com linha). Faixa de corte entre cartoes (arrastar ou ▲▼), Alt+↑/↓ move a linha,
    // clicar numa secao aplica no cartao marcado, "tentar linha a linha" desfaz um bloco. Rascunho de maquina so nas linhas vazias ("máq").
    // Nada e gravado ate "Gravar" (uma entrada de historico: Ctrl+Z desfaz, depois de fechar). A conta: utils/aliancaLinguaAlinhar.ts.
    // Revisao: cada resposta da internet/maquina leva a `sessao` em que foi pedida (fechar/abrir outra musica no meio descarta o resultado);
    // Gravar so regrava os cartoes mexidos (o "rev" dos outros fica).
    import { tick } from "svelte"
    import { showsCache } from "../../stores"
    import { lotePartes } from "../../utils/aliancaPartesLote"
    import { loadShows } from "../helpers/setShow"
    import { avisar } from "../../utils/aliancaAvisos"
    import { escFechou } from "../../utils/aliancaToque"
    import { editorDaLingua, filaDaLingua } from "../../utils/aliancaLinguaEstado"
    import { FalhaDaMaquina, fecharEditorDaLingua, gravarLingua, internetDaLingua, irmaoDoProjetor, medirNaoCabe, tirarLingua } from "../../utils/aliancaLingua"
    import { CODIGOS_LINGUA, type CodigoLingua } from "../../utils/aliancaLinguaSaida"
    import { aplicarSecao, cartoesDoShow, cartoesMudados, escreverBloco, escreverLinha, linhaALinha, linhasUsadas, moverCorte, moverLinha, porMaquina, rodape, secoesDoOriginal, selosDoCartao, vagas, vaziasParaMaquina, type Cartao, type SecaoOriginal } from "../../utils/aliancaLinguaAlinhar"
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
    let sobrando = new Set<number>()
    let marcado = 0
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
    function recarregar() {
        const s: any = aberto ? ($showsCache as any)[aberto.showId] : null
        if (!s) {
            erro = "A música não carregou."
            cartoes = []
            return
        }
        cartoes = cartoesDoShow(s, codigo)
        abertura = cartoes
        secoes = []
        sobrando = new Set()
        marcado = 0
        const meta = s.meta?.aliancaLinguas?.[codigo] || {}
        // leva 42: sem titulo guardado, o EN abre com o original da musica (meta.original = "Título (Artista)")
        const original = codigo === "en" && !meta.titulo ? lerOriginal(s.meta?.original) : null
        titulo = meta.titulo || original?.titulo || ""
        artista = meta.artista || primeiroArtista(original?.artista || "")
        origem = meta.titulo || meta.fonte ? { ...meta } : null
        fonte = meta.fonte ? `${meta.fonte}${meta.titulo ? ` · “${meta.titulo}”` : ""}` : ""
        painel = ""
        mensagem = ""
        erro = ""
        mexeu = false
        resultados = []
        naoCabem = new Set()
    }
    function trocarLingua(c: CodigoLingua) {
        if (c === codigo || !aberto) return
        sessao++
        ocupado = false
        codigo = c
        aberto = { ...aberto, codigo: c }
        recarregar()
    }
    $: partes = new Set(cartoes.map((c) => c.pai)).size
    $: usadas = linhasUsadas(secoes, cartoes)
    $: textoRodape = rodape(cartoes, codigo, naoCabem.size)

    function mudar(novos: Cartao[]) {
        cartoes = novos
        mexeu = true
        naoCabem = new Set()
    }

    // ---- original: colar e buscar
    function encaixar(texto: string, de: { fonte?: string; titulo?: string; artista?: string; url?: string } | null) {
        const s = secoesDoOriginal(texto)
        if (!s.length) {
            erro = "Nada de letra no texto."
            return
        }
        const r = sugerir(cartoes, s)
        secoes = s
        sobrando = new Set(r.sobrando)
        mudar(r.cartoes)
        if (de) {
            origem = { ...(origem || {}), ...de }
            fonte = `${de.fonte || "colada"}${de.titulo ? ` · “${de.titulo}”` : ""}`
        }
        painel = ""
        erro = ""
        const pares = r.pares.filter((p) => p.secao !== null).length
        // leva 42: sem partes no PT (tudo "Verso") o encaixe e pela ordem: um palpite, slide a slide
        if (r.pelaOrdem) mensagem = `Encaixei pela ordem da letra: ${slidesCheios(r.cartoes)} de ${r.cartoes.length} slides. Confira slide por slide antes de gravar.`
        else mensagem = `Sugestão aplicada: ${pares} de ${r.pares.length} partes encaixadas${r.sobrando.length ? ` · ${r.sobrando.length} seção(ões) sem parte no PT` : ""}. Confira e grave.`
        const outra = codigo === "en" ? pareceOutraLingua(texto) : null
        if (outra) erro = `Atenção: esta letra parece estar em ${outra}, não em inglês. Confira antes de gravar.`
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
        const vazias = vaziasParaMaquina(cartoes)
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
        if (feitas) mudar(porMaquina(cartoes, respostas))
        mensagem = feitas ? `Rascunho de máquina em ${feitas} ${feitas === 1 ? "linha" : "linhas"} (cinza, “máq”). Revise antes do culto.` : ""
        if (semResposta) erro = `${semResposta} ${semResposta === 1 ? "linha ficou" : "linhas ficaram"} sem rascunho${parou ? " (parou)" : ""}: ${motivo || "sem resposta"}.${feitas ? "" : " Nada mudou."}`
        ocupado = false
    }

    // ---- gravar
    function gravar(): boolean {
        if (!aberto) return false
        // na fila, a musica pode ter ido ao ar (ou sido bloqueada) enquanto se conferia: vale para os dois botoes de gravar
        const motivo = naFila ? podeGravarNaFila(aberto.showId) : null
        if (motivo) {
            erro = motivo
            return false
        }
        const medidos = medirNaoCabe(cartoes, irmaoDoProjetor(aberto.showId))
        naoCabem = medidos
        const mexidos = cartoesMudados(abertura, cartoes)
        if (gravarLingua(aberto.showId, codigo, mexidos, origem, medidos.size)) {
            mexeu = false
            erro = ""
            abertura = cartoes
            mensagem = `Gravado (${mexidos.length} ${mexidos.length === 1 ? "slide" : "slides"}). ${medidos.size ? `${medidos.size} ${medidos.size === 1 ? "slide passa" : "slides passam"} da caixa (selo “não cabe”).` : ""} Feche e use Ctrl+Z para desfazer.`
            return true
        }
        return false
    }
    function tirar() {
        if (!aberto) return
        if (tirarLingua(aberto.showId, codigo)) setTimeout(recarregar, 80)
    }
    function fechar() {
        fecharFila()
        fecharEditorDaLingua()
    }

    // ---- teclado nas linhas: Alt+↑/↓ move a linha; Enter/Tab vai para a proxima
    async function teclaNaLinha(e: KeyboardEvent, i: number, j: number) {
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault()
            e.stopPropagation()
            const r = moverLinha(cartoes, i, j, e.key === "ArrowUp" ? -1 : 1)
            if (r.cartoes === cartoes) return
            mudar(r.cartoes)
            await tick()
            focar(r.i, r.j)
            return
        }
        if (e.key === "Enter") {
            e.preventDefault()
            e.stopPropagation()
            const prox = cartoes[i].trad.length - 1 > j ? [i, j + 1] : [i + 1, 0]
            focar(prox[0], prox[1])
        }
        e.stopPropagation()
    }
    function focar(i: number, j: number) {
        const el = document.querySelector(`[data-linha-trad="${i}:${j}"]`) as HTMLInputElement | null
        el?.focus()
        marcado = i
    }

    // ---- faixa de corte: arrastar (24 px = uma linha) ou ▲▼
    let arrasto: { i: number; y: number } | null = null
    function comecarArrasto(e: MouseEvent, i: number) {
        e.preventDefault()
        arrasto = { i, y: e.clientY }
    }
    function moverArrasto(e: MouseEvent) {
        if (!arrasto) return
        const dy = e.clientY - arrasto.y
        if (Math.abs(dy) < 24) return
        const d = dy > 0 ? 1 : -1
        const novos = moverCorte(cartoes, arrasto.i, d)
        arrasto = { ...arrasto, y: arrasto.y + d * 24 }
        if (novos !== cartoes) mudar(novos)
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
        const alvo = e.target as HTMLElement
        const campo = alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA")
        // Ctrl+Z/Y do app (desfazer o historico) fica para depois de fechar: com o editor aberto os cartoes na tela nao seriam relidos.
        // Dentro de um campo o desfazer do proprio campo continua (nao ha preventDefault la)
        const desfazer = (e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase())
        if (desfazer && !campo) {
            e.preventDefault()
            mensagem = "Ctrl+Z desfaz o que foi gravado depois de fechar o editor."
        }
        if (!campo || desfazer) e.stopImmediatePropagation()
    }
</script>

<svelte:window on:keydown|capture={teclaGlobal} on:mousemove={moverArrasto} on:mouseup={() => (arrasto = null)} />

{#if aberto}
    <div class="fundo" use:portal data-acao="lingua-editor" role="presentation">
        <div class="editor" role="dialog" aria-label="Segunda língua">
            <div class="ecab">
                <span class="tt">{show?.name || "Música"}</span>
                <span class="sub">· {cartoes.length} slides · {partes} partes</span>
                <div class="segL" role="tablist">
                    {#each CODIGOS_LINGUA as c}
                        <button type="button" role="tab" class:on={codigo === c} aria-selected={codigo === c} data-acao="lingua-aba-{c}" tabindex="-1" on:click={() => trocarLingua(c)}>{c.toUpperCase()}</button>
                    {/each}
                </div>
                <div class="esp" />
                <button type="button" class="bt" class:on={painel === "buscar"} data-acao="lingua-buscar" disabled={ocupado} on:click={() => (painel = painel === "buscar" ? "" : "buscar")}>⌕ Buscar original na web</button>
                <button type="button" class="bt" class:on={painel === "colar"} data-acao="lingua-colar" disabled={ocupado} on:click={() => (painel = painel === "colar" ? "" : "colar")}>Colar letra</button>
                <button type="button" class="bt sec" data-acao="lingua-maquina" disabled={ocupado || !cartoes.length} title="Preenche só as linhas vazias com tradução automática (marcadas “máq”, cinza)" on:click={rascunho}>Rascunho automático</button>
                <button type="button" class="bt pri" data-acao="lingua-gravar" disabled={ocupado || !cartoes.length} on:click={gravar}>Gravar</button>
                <button type="button" class="bt sec x" data-acao="lingua-fechar" title={mexeu ? "Fechar sem gravar (o que não foi gravado se perde)" : "Fechar"} on:click={fechar}>✕</button>
            </div>

            {#if naFila && fila}
                <div class="fila" data-acao="lingua-fila">
                    <b>{fila.i + 1} de {fila.itens.length}</b>
                    <span class="mudo">Confira a letra. Só grava quando você clicar.</span>
                    <span class="esp" />
                    <button type="button" class="bt sec" data-acao="lingua-fila-pular" title="Vai para a próxima sem gravar esta" on:click={andarNaFila}>Pular</button>
                    <button type="button" class="bt pri" data-acao="lingua-fila-gravar" disabled={ocupado || !mexeu} on:click={gravarEProxima}>Gravar e próxima</button>
                </div>
            {/if}
            {#if painel === "buscar"}
                <div class="painel" data-acao="lingua-painel-buscar">
                    <input class="edit campo" placeholder="Título original (ex.: I Surrender)" bind:value={titulo} data-acao="lingua-titulo" on:keydown={(e) => (e.stopPropagation(), e.key === "Enter" && buscar())} />
                    <input class="edit campo curto" placeholder="Artista (ex.: Hillsong)" bind:value={artista} data-acao="lingua-artista" on:keydown={(e) => (e.stopPropagation(), e.key === "Enter" && buscar())} />
                    <button type="button" class="bt pri" disabled={ocupado || loteRodando} title={loteRodando ? "O “Organizar partes” está buscando letras agora: espere terminar" : ""} data-acao="lingua-buscar-ir" on:click={buscar}>Buscar</button>
                    <span class="mudo">a mesma busca de letras do app (Genius e Ultimate Guitar)</span>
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
                    <textarea class="edit campo area" rows="8" placeholder="Cole a letra original inteira (com [Verse], [Chorus]… se tiver). Cifras saem sozinhas." bind:value={colado} data-acao="lingua-texto" on:keydown|stopPropagation />
                    <div class="linha">
                        <button type="button" class="bt pri" disabled={!colado.trim()} data-acao="lingua-encaixar" on:click={colar}>Encaixar nos slides</button>
                        <span class="mudo">substitui a sugestão atual; nada é gravado até “Gravar”</span>
                    </div>
                </div>
            {/if}
            {#if erro}<div class="msg erro" data-acao="lingua-erro">{erro}</div>{:else if mensagem}<div class="msg" data-acao="lingua-msg">{mensagem}</div>{/if}

            <div class="ecorpo">
                <div class="orig" data-acao="lingua-original">
                    <div class="fonte">{fonte || "Letra original: busque na web ou cole"}</div>
                    {#each secoes as s, i}
                        <button type="button" class="sec-o" class:sobra={sobrando.has(i)} style="--cor:{CORES[s.rotulo || ''] || '#888'}" title="Clique para usar esta seção no cartão marcado" data-secao={i} on:click={() => mudar(aplicarSecao(cartoes, marcado, s.linhas))}>
                            <div class="r">[{s.cabecalho || "sem rótulo"}]{nomeDoRotulo(s) ? ` → ${nomeDoRotulo(s)}` : ""}{sobrando.has(i) ? " → sem parte no PT" : ""}</div>
                            {#each s.linhas as l, j}<div class="lo" class:usada={usadas.has(`${i}:${j}`)}>{l}</div>{/each}
                        </button>
                    {/each}
                    {#if !secoes.length}<p class="mudo">O título original fica guardado na música (vale para buscar de novo).</p>{/if}
                </div>
                <div class="slides" data-acao="lingua-cartoes">
                    {#each cartoes as c, i (c.id)}
                        {@const selos = selosDoCartao(c, naoCabem.has(c.id))}
                        {#if i > 0 && cartoes[i - 1].pai === c.pai}
                            <div class="corte" data-corte={i - 1}>
                                <!-- svelte-ignore a11y-no-static-element-interactions -->
                                <div class="alca" title="Arraste para mover linhas entre os slides" on:mousedown={(e) => comecarArrasto(e, i - 1)}>
                                    <b>corte ⇕</b>
                                    <button type="button" class="mini" title="Sobe o corte (a linha de cima desce)" data-acao="corte-sobe" on:click={() => mudar(moverCorte(cartoes, i - 1, -1))}>▲</button>
                                    <button type="button" class="mini" title="Desce o corte (a linha de baixo sobe)" data-acao="corte-desce" on:click={() => mudar(moverCorte(cartoes, i - 1, 1))}>▼</button>
                                </div>
                            </div>
                        {/if}
                        <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
                        <div class="card" class:marcado={marcado === i} style="--cor:{cor(c)}" data-cartao={c.id} on:click={() => (marcado = i)}>
                            <div class="ch">
                                <span class="g" /><span class="nome">{nomeDaParte(c)} · slide {i + 1}</span><span class="esp" />
                                {#each selos as s}<span class="selo {s.tipo}" data-selo={s.tipo}>{s.texto}</span>{/each}
                                {#if c.bloco}<button type="button" class="bt sec mini2" data-acao="linha-a-linha" on:click|stopPropagation={() => mudar(linhaALinha(cartoes, i))}>tentar linha a linha</button>{/if}
                            </div>
                            {#if c.bloco}
                                {#each c.pt as p}{#if p.trim()}<div class="par">
                                            <div class="p">{p}</div>
                                            <div class="e" />
                                        </div>{/if}{/each}
                                <textarea class="edit blocoE" rows={Math.max(2, c.trad.length)} value={c.trad.join("\n")} data-bloco={i} on:keydown|stopPropagation on:input={(e) => mudar(escreverBloco(cartoes, i, e.currentTarget.value))} />
                            {:else}
                                {#each c.pt.filter((p) => p.trim()) as p, j}
                                    {@const mudouAqui = !!c.base && (c.base.filter((b) => b.trim())[j] || "").trim().toLowerCase() !== p.trim().toLowerCase()}
                                    <div class="par">
                                        <div class="p">{p}</div>
                                        <input class="edit e" class:vazio={!c.trad[j]?.trim()} class:maq={c.maquina[j]} class:mudou={mudouAqui} placeholder="vazio: sai só PT" value={c.trad[j] || ""} data-linha-trad="{i}:{j}" on:focus={() => (marcado = i)} on:keydown={(e) => teclaNaLinha(e, i, j)} on:input={(e) => mudar(escreverLinha(cartoes, i, j, e.currentTarget.value))} />
                                    </div>
                                {/each}
                                {#if vagas(c) === 0}<div class="mudo pad">sem letra</div>{/if}
                            {/if}
                        </div>
                    {/each}
                </div>
            </div>
            <div class="erod">
                <span data-acao="lingua-rodape">{textoRodape}</span>
                <button type="button" class="bt sec mini2" data-acao="lingua-tirar" title="Apaga só esta língua desta música (Ctrl+Z desfaz)" on:click={tirar}>Tirar o {codigo.toUpperCase()} desta música</button>
                <span class="esp" />
                <span class="kbd">Enter: próxima linha · Alt+↑/↓: mover a linha para o slide vizinho · Ctrl+Z (depois de fechar) desfaz o que foi gravado</span>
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
    .sub,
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
        font-size: 12px;
        color: var(--luz-mudo);
        margin-bottom: 8px;
    }
    .sec-o {
        display: block;
        width: 100%;
        text-align: left;
        margin-bottom: 10px;
        padding: 6px 8px;
        border: 0;
        border-radius: 6px;
        border-left: 3px solid var(--cor);
        background: rgba(255, 255, 255, 0.025);
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    .sec-o:hover {
        background: var(--luz-hover);
    }
    .sec-o.sobra {
        opacity: 0.7;
    }
    .sec-o .r {
        font-size: 11px;
        font-weight: 700;
        color: var(--cor);
        letter-spacing: 0.04em;
        margin-bottom: 2px;
    }
    .lo {
        font-size: 13px;
        color: var(--luz-texto-80);
        line-height: 1.55;
    }
    .lo.usada {
        color: var(--luz-mudo);
        text-decoration: line-through rgba(248, 248, 240, 0.25);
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
    .card.marcado {
        border-color: var(--luz-ambar);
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
    .selo.ok {
        color: var(--luz-ambar);
        background: rgba(241, 210, 120, 0.14);
    }
    .selo.falta,
    .selo.sem,
    .selo.naoCabe {
        color: var(--luz-vermelho-claro);
        background: var(--luz-vermelho-lavagem);
    }
    .selo.bloco,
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
    input.e.vazio::placeholder {
        color: var(--luz-vermelho-claro);
        font-style: normal;
    }
    input.e.maq {
        color: var(--luz-mudo);
    }
    input.e.mudou {
        box-shadow: inset 3px 0 0 var(--luz-ambar);
    }
    .blocoE {
        width: 100%;
        box-sizing: border-box;
        padding: 8px 10px;
        border: 0;
        font: inherit;
        font-style: italic;
        color: rgb(255 236 179 / 0.92);
        background: rgba(241, 210, 120, 0.04);
        line-height: 1.55;
        resize: vertical;
        outline: none;
    }
    .pad {
        padding: 6px 10px;
    }
    .corte {
        position: relative;
        height: 0;
    }
    .alca {
        position: absolute;
        left: 50%;
        right: 0;
        top: -9px;
        height: 18px;
        display: flex;
        align-items: center;
        gap: 6px;
        padding-left: 10px;
        cursor: ns-resize;
        z-index: 2;
    }
    .alca::before {
        content: "";
        flex: 1;
        border-top: 2px dashed var(--luz-ambar);
        order: 1;
    }
    .alca b {
        font-size: 10.5px;
        font-weight: 700;
        color: var(--luz-tinta);
        background: var(--luz-ambar);
        padding: 1px 6px;
        border-radius: 4px;
    }
    .mini {
        order: 2;
        height: 16px;
        padding: 0 4px;
        border: 0;
        border-radius: 3px;
        font-size: 9px;
        background: var(--luz-ambar);
        color: var(--luz-tinta);
        cursor: pointer;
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
    .kbd {
        font-size: 11px;
        color: var(--luz-fraco);
    }
</style>
