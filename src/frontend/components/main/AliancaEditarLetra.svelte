<script lang="ts">
    // Leva 44: a FOLHA da letra, a vista Letra do Editar. A musica inteira numa pagina: cada parte uma vez (repetida diz "2×"), cada linha um campo.
    // Clique e escreva. Enter parte a linha, Backspace no comeco cola na de cima, Ctrl+Enter corta o slide. Entre as linhas, "Cortar aqui"; entre os
    // slides da mesma parte, "Juntar". O nome da parte a esquerda troca a parte. Com EN ligado, o ingles vai ao lado, linha a linha (a mesma gravacao do
    // editor da lingua). Cada gesto e um Ctrl+Z. Nada aqui escreve em `outputs`.
    import { onDestroy, tick } from "svelte"
    import { activeEdit, groups, outputs, showsCache } from "../../stores"
    import { enNaLetra } from "../../utils/aliancaEditarEstado"
    import { colarNaDeCima, cortarNoCursorDaFolha, cortarSlide, escreverLinha, juntarNoDeCima, mudarParte, partirNoCursor } from "../../utils/aliancaEditarLetra"
    import { caixasDaFolha, motivoDeNaoEscrever } from "../../utils/aliancaEditarLetraLogica"
    import { gravarLingua, irmaoDoProjetor, medirNaoCabe } from "../../utils/aliancaLingua"
    import { cartoesDoShow, type Cartao } from "../../utils/aliancaLinguaAlinhar"
    import { aGravar, agruparIguais, escreverNoLugar, semBloco } from "../../utils/aliancaLinguaEditar"
    import { segundaLingua, ultimaLingua } from "../../utils/aliancaLinguaEstado"
    import { podeGravarNaFila } from "../../utils/aliancaLinguaFila"
    import { indiceDaLetra } from "../../utils/aliancaLinguaSaida"
    import { dadosDoFilhoNoLayout, gruposDaVista, textoDaLinha } from "../../utils/aliancaTesouraLogica"
    import { translateText } from "../../utils/language"
    import { sortByName } from "../helpers/array"
    import { undo } from "../helpers/history"
    import { getLayoutRef, isSlideLocked } from "../helpers/show"
    import { changeSlideGroups } from "../../show/slides"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"

    export let showId: string
    export let travado = false

    $: show = $showsCache[showId] as any
    $: ref = show ? getLayoutRef(showId, show) : []
    $: partes = show ? gruposDaVista(show, show.settings?.activeLayout || "") : []
    $: atualId = typeof $activeEdit.slide === "number" ? ref[$activeEdit.slide]?.id : ""

    // ----- nomes das partes -----
    const nomeGlobal = (id: string, g: any) => (g?.default ? translateText("groups." + g.name) : g?.name) || id
    function nomeDaParte(s: any): string {
        return s?.group || (s?.globalGroup && $groups[s.globalGroup] ? nomeGlobal(s.globalGroup, $groups[s.globalGroup]) : "") || "Sem nome"
    }
    const corDaParte = (s: any): string => s?.color || $groups[s?.globalGroup]?.color || ""
    $: opcoesDeParte = sortByName(Object.entries($groups).map(([id, g]: [string, any]) => ({ id, name: nomeGlobal(id, g), cor: (g.color || null) as string | null })))

    // ----- o cursor e o slide atual andam juntos -----
    let folha: HTMLElement
    let rolei = ""
    function noSlide(slideId: string) {
        if (slideId === atualId) return
        const i = ref.findIndex((r) => r.id === slideId)
        if (i < 0) return
        rolei = slideId
        activeEdit.set({ ...($activeEdit as any), type: "show", slide: i, items: [], showId })
    }
    // escolheu na lista da esquerda: a folha rola ate ele
    $: if (atualId && atualId !== rolei && folha) irAte(atualId)
    async function irAte(id: string) {
        rolei = id
        await tick()
        folha?.querySelector(`[data-slide="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    }

    async function focar(slideId: string, caixa: number, linha: number, pos: number | null) {
        await tick()
        sincronizar()
        mexendo = false
        const c = folha?.querySelector<HTMLInputElement>(`input[data-pt="${slideId}:${caixa}:${linha}"]`)
        if (!c) return
        c.focus()
        const p = pos === null ? c.value.length : pos
        c.setSelectionRange(p, p)
    }

    // ----- escrever -----
    // enquanto um gesto troca as linhas de lugar, o `change` do campo que perde o cursor nao pode gravar (ele ja aponta para outra linha)
    let mexendo = false
    /** o campo mostra o que esta gravado (o Svelte nao repoe um valor que, para ele, nao mudou) */
    function sincronizar() {
        folha?.querySelectorAll<HTMLInputElement>("input[data-pt]").forEach((c) => {
            const [id, caixa, linha] = (c.dataset.pt || "").split(":")
            const v = gravado(id, Number(caixa), Number(linha))
            if (c.value !== v) c.value = v
        })
    }
    const gravado = (slideId: string, caixa: number, linha: number) => textoDaLinha(show?.slides?.[slideId]?.items?.[caixa]?.lines?.[linha])
    function confirmar(e: Event, slideId: string, caixa: number, linha: number) {
        if (!mexendo) escreverLinha(showId, slideId, caixa, linha, (e.currentTarget as HTMLInputElement).value)
    }
    function vizinho(campo: HTMLElement, d: number, seletor: string): boolean {
        const todos = Array.from(folha.querySelectorAll<HTMLInputElement>(seletor))
        const prox = todos[todos.indexOf(campo as HTMLInputElement) + d]
        if (!prox) return false
        prox.focus()
        return true
    }
    function desfazerDaFolha(campo: HTMLInputElement) {
        // o `undo` do app se cala com um campo em foco (o Ctrl+Z e do campo): a folha solta o campo, desfaz e devolve o cursor
        const chave = campo.dataset.pt
        campo.blur()
        undo()
        void tick().then(() => {
            sincronizar()
            folha?.querySelector<HTMLInputElement>(`input[data-pt="${chave}"]`)?.focus()
        })
    }
    function tecla(e: KeyboardEvent, slideId: string, caixa: number, linha: number) {
        const campo = e.currentTarget as HTMLInputElement
        const pos = campo.selectionStart ?? campo.value.length
        const semSelecao = campo.selectionStart === campo.selectionEnd
        const ctrl = e.ctrlKey || e.metaKey
        const mudou = campo.value !== gravado(slideId, caixa, linha)
        if (ctrl && e.key.toLowerCase() === "z" && !e.shiftKey && !mudou) {
            e.preventDefault()
            e.stopPropagation()
            desfazerDaFolha(campo)
            return
        }
        if (e.key === "Enter") {
            e.preventDefault()
            e.stopPropagation()
            if (e.repeat) return
            mexendo = true
            if (ctrl) {
                const novo = cortarNoCursorDaFolha(showId, slideId, caixa, linha, campo.value, pos)
                if (novo) {
                    void focar(novo, caixa, 0, 0)
                    return
                }
            } else if (partirNoCursor(showId, slideId, caixa, linha, campo.value, pos)) {
                void focar(slideId, caixa, linha + 1, 0)
                return
            }
            mexendo = false
        } else if (e.key === "Backspace" && pos === 0 && semSelecao && linha > 0) {
            e.preventDefault()
            mexendo = true
            const onde = colarNaDeCima(showId, slideId, caixa, linha, campo.value)
            if (onde !== null) {
                void focar(slideId, caixa, linha - 1, onde)
                return
            }
            mexendo = false
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (vizinho(campo, e.key === "ArrowDown" ? 1 : -1, "input[data-pt]")) e.preventDefault()
        } else if (e.key === "Escape") {
            campo.value = gravado(slideId, caixa, linha)
            campo.blur()
        }
    }
    function colar(e: ClipboardEvent, slideId: string, caixa: number, linha: number) {
        const texto = e.clipboardData?.getData("text/plain") || ""
        if (!/\r?\n/.test(texto.trim())) return
        e.preventDefault()
        const campo = e.currentTarget as HTMLInputElement
        const ini = campo.selectionStart ?? campo.value.length
        const linhas = texto.trim().split(/\r?\n/)
        const fim = campo.value.slice(campo.selectionEnd ?? ini)
        const inicio = campo.value.slice(0, ini) + linhas[0]
        const ultima = linhas[linhas.length - 1]
        // a primeira entra no cursor, a ultima leva o resto da linha
        mexendo = true
        if (partirNoCursor(showId, slideId, caixa, linha, inicio + ultima + fim, inicio.length, linhas.slice(1, -1))) {
            void focar(slideId, caixa, linha + linhas.length - 1, ultima.length)
            return
        }
        mexendo = false
    }

    // ----- cortar e juntar -----
    let confirmando = ""
    let relogio: ReturnType<typeof setTimeout> | undefined
    onDestroy(() => clearTimeout(relogio))
    /** o que esta sendo digitado grava ANTES de cortar ou juntar (os botoes nao tiram o cursor do campo, e o texto novo se perderia com ele) */
    function soltarCampo() {
        const c = document.activeElement as HTMLElement | null
        if (c && folha?.contains(c)) c.blur()
    }
    function juntar(slideId: string) {
        // fundo, audio ou acoes proprios do slide de baixo se perdem: pede o segundo clique, no mesmo lugar
        if (confirmando !== slideId && dadosDoFilhoNoLayout(show, slideId)) {
            confirmando = slideId
            clearTimeout(relogio)
            relogio = setTimeout(() => (confirmando = ""), 4000)
            return
        }
        confirmando = ""
        soltarCampo()
        const ficou = juntarNoDeCima(showId, slideId)
        if (ficou) noSlide(ficou)
    }
    async function cortar(slideId: string, caixa: number, linha: number) {
        soltarCampo()
        const novo = cortarSlide(showId, slideId, caixa, linha)
        if (!novo) return
        await tick()
        noSlide(novo)
    }

    // ----- trocar a parte -----
    let menuDaParte: { paiId: string; slideId: string; vezes: number } | null = null
    let ancoraDaParte: HTMLElement | null = null
    let parteAberta = false
    function abrirParte(e: MouseEvent, paiId: string, slideId: string, vezes: number) {
        ancoraDaParte = e.currentTarget as HTMLElement
        menuDaParte = { paiId, slideId, vezes }
        parteAberta = true
    }
    function escolherParte(o: { id: string; name: string; cor: string | null }) {
        parteAberta = false
        const m = menuDaParte
        if (!m) return
        if (m.slideId === m.paiId) {
            mudarParte(showId, m.paiId, { id: o.id, nome: o.name, cor: o.cor })
            return
        }
        // deste slide ate o fim da parte vira outra parte (a mesma conta do menu "Grupo" da grade)
        const cadeia = [m.paiId, ...(show.slides[m.paiId]?.children || [])]
        const daqui = cadeia.slice(cadeia.indexOf(m.slideId))
        const data = ref.map((r, index) => ({ index, id: r.id })).filter((r) => daqui.includes(r.id))
        if (data.length) changeSlideGroups({ sel: { data }, menu: { id: o.id } })
    }

    // ----- ingles ao lado -----
    $: codigo = $segundaLingua || $ultimaLingua
    $: cartoes = $enNaLetra && show ? cartoesDoShow(show, codigo) : ([] as Cartao[])
    $: abertos = cartoes.map(semBloco)
    $: gruposEN = agruparIguais(abertos)
    $: motivoEN = $enNaLetra && show ? (void $outputs, travado ? "Está bloqueada" : podeGravarNaFila(showId, show)) : null
    /** a posicao da linha entre as que tem texto (as vazias nao tem ingles) */
    const vagaDe = (c: Cartao | undefined, linha: number): number => (c && String(c.pt[linha] || "").trim() ? c.pt.slice(0, linha).filter((t) => String(t).trim()).length : -1)
    function gravarEN(e: Event, slideId: string, j: number) {
        const i = abertos.findIndex((c) => c.id === slideId)
        const g = gruposEN.findIndex((x) => x.indices.includes(i))
        const texto = (e.currentTarget as HTMLInputElement).value.trim()
        if (g < 0 || (abertos[i].trad[j] || "") === texto) return
        const novos = escreverNoLugar(abertos, gruposEN, { g, j } as any, texto)
        const mexidos = aGravar(cartoes, abertos, novos, gruposEN)
        if (mexidos.length) gravarLingua(showId, codigo, mexidos, null, medirNaoCabe(novos, irmaoDoProjetor(showId)).size)
    }
    function teclaEN(e: KeyboardEvent, valor: string) {
        const campo = e.currentTarget as HTMLInputElement
        if (e.key === "Enter" || e.key === "ArrowDown") {
            e.preventDefault()
            e.stopPropagation()
            if (!vizinho(campo, 1, "input[data-en]")) campo.blur()
        } else if (e.key === "ArrowUp") {
            e.preventDefault()
            vizinho(campo, -1, "input[data-en]")
        } else if (e.key === "Escape") {
            campo.value = valor
            campo.blur()
        }
    }
</script>

<div class="rola" bind:this={folha} data-acao="letra-folha">
    <div class="folha" class:comEN={$enNaLetra}>
        {#if $enNaLetra && motivoEN}<p class="motivo" data-acao="letra-en-motivo">{motivoEN}</p>{/if}
        {#each partes as p (p.paiId)}
            {@const pai = show.slides[p.paiId]}
            {#each p.slides as s, k (s.id)}
                {@const slide = show.slides[s.id]}
                {@const caixas = caixasDaFolha(slide)}
                {@const parado = travado || isSlideLocked(showId, s.id, show) ? "Está bloqueado" : motivoDeNaoEscrever(show, s.id)}
                {@const cartao = abertos.find((c) => c.id === s.id)}
                {@const letra = indiceDaLetra(slide.items)}
                {#if k > 0}
                    <div class="entre">
                        {#if !s.motivoJuntar && !travado}
                            <button type="button" class="faixa" tabindex="-1" data-acao="letra-juntar" data-junta={s.id} class:perigo={confirmando === s.id} on:mousedown|preventDefault on:click={() => juntar(s.id)}><span>{confirmando === s.id ? "O fundo ou as ações deste slide se perdem. Clique de novo" : "Juntar com o de cima"}</span></button>
                        {/if}
                    </div>
                {/if}
                <div class="slide" class:atual={atualId === s.id} class:escondido={s.escondido} data-slide={s.id}>
                    {#if k === 0}
                        <button type="button" class="parte" tabindex="-1" disabled={travado} style={corDaParte(pai) ? `color: color-mix(in srgb, ${corDaParte(pai)} 62%, white);` : ""} title={p.ocorrencias > 1 ? `Aparece ${p.ocorrencias} vezes: o que mudar aqui muda em todas` : "Trocar a parte"} data-acao="letra-parte" on:click={(e) => abrirParte(e, p.paiId, p.paiId, p.ocorrencias)}
                            >{nomeDaParte(pai)}{#if p.ocorrencias > 1}<small>{p.ocorrencias}×</small>{/if}</button
                        >
                    {:else}
                        <button type="button" class="parte nova" tabindex="-1" disabled={travado || p.ocorrencias > 1} title={p.ocorrencias > 1 ? "Esta parte se repete na música: troque pela lista de slides" : "Daqui em diante é outra parte"} data-acao="letra-parte-nova" on:click={(e) => abrirParte(e, p.paiId, s.id, p.ocorrencias)}>Nova parte</button>
                    {/if}
                    <div class="linhas">
                        {#each caixas as caixa, c (caixa)}
                            {@const linhas = slide.items[caixa].lines?.length ? slide.items[caixa].lines : [null]}
                            {#if c > 0}<div class="outra">Outra caixa</div>{/if}
                            {#each linhas as l, i (i)}
                                {@const texto = l ? textoDaLinha(l) : ""}
                                {@const vaga = caixa === letra ? vagaDe(cartao, i) : -1}
                                {#if i > 0}
                                    <div class="corte">
                                        {#if !s.motivoCortar && !travado}<button type="button" class="faixa" tabindex="-1" data-acao="letra-cortar" data-corte="{s.id}:{i}" on:mousedown|preventDefault on:click={() => cortar(s.id, caixa, i)}><span>Cortar aqui</span></button>{/if}
                                    </div>
                                {/if}
                                <div class="par">
                                    <input class="pt edit" value={texto} disabled={!!parado} title={parado || ""} spellcheck="false" placeholder={linhas.length === 1 ? "Escreva aqui" : ""} data-pt="{s.id}:{caixa}:{i}" on:focus={() => noSlide(s.id)} on:change={(e) => confirmar(e, s.id, caixa, i)} on:keydown={(e) => tecla(e, s.id, caixa, i)} on:paste={(e) => colar(e, s.id, caixa, i)} />
                                    {#if $enNaLetra}
                                        {#if vaga >= 0 && cartao}
                                            <input class="en edit" value={cartao.trad[vaga] || ""} disabled={!!motivoEN} spellcheck="false" lang={codigo} data-en="{s.id}:{vaga}" on:focus={() => noSlide(s.id)} on:change={(e) => gravarEN(e, s.id, vaga)} on:keydown={(e) => teclaEN(e, cartao.trad[vaga] || "")} />
                                        {:else}<span></span>{/if}
                                    {/if}
                                </div>
                            {/each}
                        {:else}
                            <button type="button" class="semTexto" tabindex="-1" on:click={() => noSlide(s.id)}>{slide.items?.length ? "Sem texto" : "Slide vazio"}</button>
                        {/each}
                    </div>
                </div>
            {/each}
        {:else}
            <p class="motivo">Nenhum slide ainda.</p>
        {/each}
    </div>
</div>

<AliancaJanelinha ancora={ancoraDaParte} bind:aberto={parteAberta} alinhar="esquerda" larguraMin={200} alturaLimite={420} papel="menu" acao="letra-partes">
    <div class="lista">
        {#each opcoesDeParte as o (o.id)}
            <button type="button" class="op" tabindex="-1" data-parte={o.id} on:click={() => escolherParte(o)}><i style="background: {o.cor || 'transparent'};"></i>{o.name}</button>
        {/each}
    </div>
</AliancaJanelinha>

<style>
    .rola {
        position: absolute;
        inset: 0;
        overflow: auto;
        padding: 24px 32px;
        box-sizing: border-box;
    }
    .folha {
        max-width: 880px;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
    }
    .slide {
        display: grid;
        grid-template-columns: 96px minmax(0, 1fr);
        gap: 16px;
        padding: 4px 8px 4px 0;
        border-radius: var(--luz-raio-cartao);
    }
    .slide + .slide {
        margin-top: 24px;
    }
    .slide.atual {
        background: var(--luz-campo);
    }
    .slide.escondido {
        opacity: 0.5;
    }
    .parte {
        height: 34px;
        padding: 0 0 0 4px;
        border: 0;
        background: transparent;
        color: var(--luz-medio);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        text-align: right;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
    }
    .parte:hover:not(:disabled) {
        text-decoration: underline;
        text-underline-offset: 3px;
    }
    .parte:disabled {
        cursor: default;
    }
    .parte small {
        margin-left: 4px;
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .parte.nova {
        opacity: 0;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .slide:hover .parte.nova:not(:disabled) {
        opacity: 1;
    }
    .linhas {
        min-width: 0;
        display: flex;
        flex-direction: column;
    }
    .par {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 16px;
    }
    .comEN .par {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
    .par input {
        width: 100%;
        height: 34px;
        padding: 0 8px;
        box-sizing: border-box;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 17px;
        font-weight: 550;
    }
    .par input.en {
        color: var(--luz-ambar);
        font-weight: 400;
    }
    .par input:hover:not(:disabled) {
        background: var(--luz-campo);
    }
    .par input:focus {
        outline: none;
        background: var(--luz-entrada);
        box-shadow: var(--luz-entrada-sombra);
    }
    .par input::placeholder {
        color: var(--luz-fraco);
    }
    .comEN .par input {
        font-size: 15px;
    }
    .comEN .par input.en:not(:disabled):not(:focus) {
        background: var(--luz-ambar-lavagem);
    }
    .corte {
        height: 4px;
        position: relative;
    }
    .entre {
        height: 14px;
        margin-left: 112px;
        position: relative;
    }
    .corte .faixa {
        position: absolute;
        z-index: 1;
        left: 0;
        right: 0;
        top: -5px;
    }
    .faixa {
        width: 100%;
        height: 14px;
        padding: 0;
        border: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        background: transparent;
        opacity: 0;
        cursor: pointer;
    }
    .faixa::before,
    .faixa::after {
        content: "";
        flex: 1;
        border-top: 1px dashed var(--luz-borda-forte);
    }
    .faixa span {
        height: 22px;
        padding: 0 8px;
        display: inline-flex;
        align-items: center;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
    }
    .faixa:hover,
    .faixa.perigo {
        opacity: 1;
    }
    .faixa.perigo span {
        background: var(--luz-laranja);
    }
    .outra {
        padding: 12px 8px 4px;
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .semTexto {
        height: 34px;
        padding: 0 8px;
        border: 0;
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .motivo {
        margin: 0 0 16px;
        font-size: 13px;
        color: var(--luz-mudo);
        white-space: normal;
    }
    .lista {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .op {
        height: 32px;
        padding: 0 8px;
        display: flex;
        align-items: center;
        gap: 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .op:hover {
        background: var(--luz-hover);
    }
    .op i {
        width: 10px;
        height: 10px;
        border-radius: var(--luz-raio-selo);
    }
</style>
