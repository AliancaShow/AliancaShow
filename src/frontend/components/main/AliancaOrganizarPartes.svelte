<script lang="ts">
    // Leva F (F4): a janela "Organizar partes das músicas". O operador escolhe (internet sim/nao, refazer as que ja tem partes) e roda;
    // as certeiras (confianca ALTA da internet) sao aplicadas sozinhas, o resto fica em "Para revisar" com o antes/depois e Aplicar / Pular /
    // Abrir. Ao fim: o resumo, "Desfazer este lote" e "Desfazer esta música". A conta e o lote: utils/aliancaPartesLogica, aliancaPartesLote.
    import { abrirMusica, aplicarUm, desfazer, fecharOrganizarPartes, lotePartes, nomeDoRotulo, pararLote, pularUm, rodarLote, TETO_INTERNET, ultimoLote, type ItemDoLote } from "../../utils/aliancaPartesLote"
    import { NOMES_PT } from "../../utils/aliancaPartesLogica"

    function portal(no: HTMLElement) {
        document.body.appendChild(no)
        return { destroy: () => no.remove() }
    }

    $: e = $lotePartes
    $: ocupado = e.fase === "rodando" || e.fase === "aplicando"
    $: umaSo = !!e.ids && e.ids.length === 1
    $: revisar = e.itens.filter((i) => i.estado === "revisar")
    $: aplicadas = e.itens.filter((i) => i.estado === "aplicada" || i.estado === "aplicada-a-mao")
    // revisao M4: o ultimo lote gravado continua desfazivel depois de fechar e abrir a janela
    let anterior: ReturnType<typeof ultimoLote> = null
    $: if (e.aberto && e.fase === "pronto") anterior = ultimoLote()
    $: musicasDoAnterior = anterior ? new Set(anterior.entradas.map((x) => x.showId)).size : 0
    const dataDe = (t: number) => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    async function desfazerAnterior() {
        if (!anterior) return
        ocupadoItem = "*"
        await desfazer(anterior.id)
        anterior = ultimoLote()
        ocupadoItem = ""
    }
    $: houveGravacao = e.itens.some((i) => i.estado === "aplicada" || i.estado === "aplicada-a-mao")

    const rotulo = (g: string | null | undefined) => (g ? nomeDoRotulo(g) || NOMES_PT[g as keyof typeof NOMES_PT] || g : "—")
    function antesDepois(i: ItemDoLote): { antes: string; depois: string }[] {
        const mapa = new Map(i.mudancas.map((m) => [m.slideId, m]))
        const linhas: { antes: string; depois: string }[] = []
        // a ordem dos pais da musica, como a decisao viu
        Object.keys(i.decisao.rotulos).forEach((id) => {
            const m = mapa.get(id)
            if (!m) return
            linhas.push({ antes: m.antes.globalGroup ? rotulo(m.antes.globalGroup) : m.antes.group || "—", depois: rotulo(m.depois.globalGroup) })
        })
        return linhas
    }
    let ocupadoItem = ""
    async function aplicar(id: string) {
        ocupadoItem = id
        await aplicarUm(id)
        ocupadoItem = ""
    }
    async function desfazerTudo() {
        ocupadoItem = "*"
        await desfazer(e.loteId)
        ocupadoItem = ""
    }
    async function desfazerUma(id: string) {
        ocupadoItem = id
        await desfazer(e.loteId, id)
        ocupadoItem = ""
    }
    function tecla(ev: KeyboardEvent) {
        // revisao A3: fecha mas deixa o Esc seguir (no Mostrar o Esc sempre limpa o telao)
        if (!e.aberto || ev.key !== "Escape" || ocupado) return
        fecharOrganizarPartes()
    }
</script>

<svelte:window on:keydown|capture={tecla} />

{#if e.aberto}
    <div class="fundo" use:portal role="presentation">
        <div class="janela" role="dialog" aria-label="Organizar partes das músicas" data-acao="janela-organizar-partes">
            <div class="topo">
                <span class="tit">{umaSo ? "Organizar partes desta música" : "Organizar partes das músicas"}</span>
                <button type="button" class="x" aria-label="Fechar" disabled={ocupado} on:click={fecharOrganizarPartes}>✕</button>
            </div>

            {#if e.fase === "pronto"}
                <p class="txt">
                    Dá nome às partes dos slides (Verso, Refrão, Pré-refrão, Ponte…) pela repetição da própria letra e, se quiser, pela letra com as partes achada na internet (Genius e Ultimate Guitar). Nunca muda o texto, a ordem nem divide slides.
                    Só é aplicado sozinho o que a internet confirma com certeza; o resto fica para você revisar.
                </p>
                <p class="txt mudo">Ficam de fora: os rascunhos do Sirvo, {umaSo ? "e música no ar" : "a música aberta, as do roteiro aberto, o que está no ar"} e as que já têm partes (a não ser que marque abaixo). Antes de gravar, o app faz um backup automático.</p>
                <label class="op"><input type="checkbox" bind:checked={$lotePartes.internet} /> Consultar a internet (até {TETO_INTERNET} músicas por vez, uma de cada vez)</label>
                <label class="op"><input type="checkbox" bind:checked={$lotePartes.refazer} /> Refazer também as que já têm partes</label>
                {#if e.aviso}<p class="aviso">{e.aviso}</p>{/if}
                <div class="acoes">
                    {#if anterior && musicasDoAnterior}<button type="button" class="sec" data-acao="desfazer-anterior" disabled={!!ocupadoItem} on:click={desfazerAnterior}>Desfazer o último lote ({dataDe(anterior.em)}, {musicasDoAnterior} {musicasDoAnterior === 1 ? "música" : "músicas"})</button>{/if}
                    <span class="esp"></span>
                    <button type="button" class="primario" data-acao="rodar-organizar" disabled={!!ocupadoItem} on:click={rodarLote}>Organizar</button>
                </div>
            {:else}
                {#if ocupado}
                    <div class="prog">
                        <div class="barra"><div class="cheio" style="width: {e.total ? (e.feito / e.total) * 100 : 0}%"></div></div>
                        <span class="mudo">{e.fase === "aplicando" ? e.atual : `${e.feito} de ${e.total}${e.atual ? " · " + e.atual : ""}`}</span>
                        <button type="button" class="sec" data-acao="parar-organizar" on:click={pararLote}>Parar</button>
                    </div>
                {/if}
                {#if e.resumo}<p class="resumo" data-acao="resumo-organizar">{e.resumo}</p>{/if}
                {#if e.aviso}<p class="aviso">{e.aviso}</p>{/if}
                {#if e.atual && !ocupado}<p class="mudo">{e.atual}</p>{/if}

                {#if revisar.length}
                    <div class="sub">Para revisar ({revisar.length})</div>
                    <div class="lista" data-acao="lista-revisar">
                        {#each revisar as i (i.showId)}
                            <div class="it">
                                <div class="cab">
                                    <span class="nome">{i.nome}</span>
                                    <span class="org">{i.decisao.origem === "internet" ? "pela internet" : "pela letra"}</span>
                                    <span class="esp"></span>
                                    <button type="button" class="sec" disabled={!!ocupadoItem || ocupado || !i.mudancas.length} on:click={() => aplicar(i.showId)}>Aplicar</button>
                                    <button type="button" class="sec" disabled={!!ocupadoItem || ocupado} on:click={() => pularUm(i.showId)}>Pular</button>
                                    <button type="button" class="sec" disabled={ocupado} on:click={() => abrirMusica(i.showId)}>Abrir</button>
                                </div>
                                <div class="ad">
                                    {#each antesDepois(i) as l}<span class="par"><s>{l.antes}</s> → <b>{l.depois}</b></span>{/each}
                                </div>
                                {#if i.decisao.motivos.length || i.decisao.avisos.length}<div class="mot">{[...i.decisao.motivos, ...i.decisao.avisos].join(" · ")}</div>{/if}
                            </div>
                        {/each}
                    </div>
                {/if}

                {#if aplicadas.length}
                    <div class="sub">Organizadas ({aplicadas.length})</div>
                    <div class="lista curta">
                        {#each aplicadas as i (i.showId)}
                            <div class="it linha">
                                <span class="nome">{i.nome}</span>
                                <span class="esp"></span>
                                <button type="button" class="sec" disabled={!!ocupadoItem || ocupado} on:click={() => desfazerUma(i.showId)}>Desfazer esta música</button>
                            </div>
                        {/each}
                    </div>
                {/if}

                {#if e.fase === "fim"}
                    <div class="acoes">
                        {#if houveGravacao}<button type="button" class="sec" data-acao="desfazer-lote" disabled={!!ocupadoItem} on:click={desfazerTudo}>Desfazer este lote</button>{/if}
                        <span class="esp"></span>
                        <button type="button" class="primario" on:click={fecharOrganizarPartes}>Fechar</button>
                    </div>
                {/if}
            {/if}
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
        background: var(--luz-fundo);
        background: color-mix(in srgb, var(--luz-fundo) 70%, transparent);
    }
    .janela {
        width: min(760px, 92vw);
        max-height: 86vh;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 16px 18px;
        border-radius: var(--luz-raio-menu);
        background: var(--luz-pop-opaco);
        box-shadow:
            var(--luz-sombra-pop),
            inset 0 0 0 1px var(--luz-borda);
        color: var(--luz-texto);
    }
    .topo {
        display: flex;
        align-items: center;
    }
    .tit {
        flex: 1;
        font-size: 16px;
        font-weight: 700;
    }
    .x {
        width: 28px;
        height: 28px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-mudo);
        cursor: pointer;
    }
    .txt {
        margin: 0;
        font-size: 13px;
        line-height: 1.45;
    }
    .mudo {
        color: var(--luz-mudo);
        font-size: 12px;
    }
    .op {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
    }
    .aviso {
        margin: 0;
        padding: 8px 10px;
        border-radius: var(--luz-raio-campo);
        background: var(--luz-laranja-lavagem);
        box-shadow: inset 0 0 0 1px var(--luz-laranja-borda);
        font-size: 12.5px;
    }
    .resumo {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
    }
    .acoes {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 4px;
    }
    .esp {
        flex: 1;
    }
    button.primario,
    button.sec {
        height: 30px;
        padding: 0 12px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        font: inherit;
        font-size: 12.5px;
        cursor: pointer;
    }
    button.primario {
        background: var(--luz-texto);
        color: var(--luz-fundo);
        font-weight: 600;
    }
    button.sec {
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
        color: var(--luz-texto);
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .prog {
        display: flex;
        align-items: center;
        gap: 10px;
    }
    .barra {
        flex: 1;
        height: 6px;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-barra-fundo);
        overflow: hidden;
    }
    .cheio {
        height: 100%;
        background: var(--luz-barra-cheio);
    }
    .sub {
        margin-top: 6px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: var(--luz-tracking-micro);
        text-transform: uppercase;
        color: var(--luz-mudo);
    }
    .lista {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .it {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px 10px;
        border-radius: var(--luz-raio-campo);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
    }
    .it.linha,
    .cab {
        flex-direction: row;
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .nome {
        font-size: 13px;
        font-weight: 600;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .org {
        font-size: 11px;
        color: var(--luz-mudo);
    }
    .ad {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        font-size: 12px;
    }
    .ad s {
        color: var(--luz-mudo);
    }
    .mot {
        font-size: 11.5px;
        color: var(--luz-mudo);
    }
</style>
