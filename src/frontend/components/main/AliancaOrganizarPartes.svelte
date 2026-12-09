<script lang="ts">
    // Leva F (F4): a janela "Organizar partes das músicas". O operador escolhe (internet sim/nao, refazer as que ja tem partes) e roda;
    // as certeiras (confianca ALTA da internet) sao aplicadas sozinhas, o resto fica em "Para revisar" com o antes/depois e Aplicar / Pular /
    // Abrir. Ao fim: o resumo, "Desfazer este lote" e "Desfazer esta música". A conta e o lote: utils/aliancaPartesLogica, aliancaPartesLote.
    // Leva G (G1/G8): com a internet, rodadas de 20 ("Consultar as próximas 20" continua de onde parou); cada música diz o que a internet deu
    // (pela internet / a internet não achou / não respondeu / não consultada ainda); "Para revisar" acumula e volta ao reabrir.
    // Leva H: cada item mostra as partes como ficam ("Verso (4 slides) · Refrão (5)") e os repetidos com caixinha; o botão diz quantos saem.
    import { abrirMusica, aplicarUm, desfazer, esperaRevisao, esquecerConsultas, fecharOrganizarPartes, lotePartes, marcarRepetido, nomeDoRotulo, pararLote, pularUm, repetidosMarcados, rodarLote, RODADA_INTERNET, temOQueAplicar, totalNaMemoria, ultimoLote, type ItemDoLote } from "../../utils/aliancaPartesLote"
    import { NOMES_PT, seloDaConsulta } from "../../utils/aliancaPartesLogica"
    import { chaveDoRepetido, type Repetido } from "../../utils/aliancaPartesBlocos"

    function portal(no: HTMLElement) {
        document.body.appendChild(no)
        return { destroy: () => no.remove() }
    }

    $: e = $lotePartes
    $: ocupado = e.fase === "rodando" || e.fase === "aplicando"
    $: umaSo = !!e.ids && e.ids.length === 1
    $: revisar = e.itens.filter(esperaRevisao)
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
    // revisao 7: "faltam" conta so as que vao para a internet; as ainda nao lidas (rodada parada no meio) contam a parte
    $: proximas = e.fase === "fim" && e.internet && !e.ids && (e.faltam > 0 || e.naoLidas > 0)
    // "Esquecer as consultas": 2 cliques no proprio botao
    let naMemoria = 0
    $: if (e.aberto && e.fase === "pronto") naMemoria = totalNaMemoria()
    let esquecendo = false
    function esquecer() {
        if (!esquecendo) {
            esquecendo = true
            return
        }
        esquecerConsultas()
        esquecendo = false
        naMemoria = totalNaMemoria()
    }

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
        // guardado de antes, ainda sem as mudancas recalculadas: so o que vai ficar
        if (!linhas.length && (i.pendente || i.mudou)) Object.values(i.decisao.rotulos).forEach((g) => linhas.push({ antes: "", depois: rotulo(g) }))
        return linhas
    }
    const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
    const partesDe = (i: ItemDoLote) => (i.decisao.estrutura?.partes || []).map((p) => `${p.nome} (${plural(p.slides, "slide", "slides")})`).join(" · ")
    const repetidosDe = (i: ItemDoLote) => i.decisao.estrutura?.repetidos || []
    function textoDoRepetido(r: Repetido): string {
        const onde = r.noFim ? ", no fim" : r.depoisDe ? `, depois de ${r.depoisDe}` : ""
        return `${r.nome} de novo${onde} — ${plural(r.slides, "slide", "slides")} — “${r.linhas.join(" / ")}…”`
    }
    function textoDoAplicar(i: ItemDoLote, marcados: number): string {
        const n = plural(marcados, "repetido", "repetidos")
        if (i.soRepetidos) return `Tirar ${n}`
        return marcados ? `Aplicar e tirar ${n}` : "Aplicar"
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
                <p class="txt">Dá nome às partes dos slides (Verso, Refrão, Pré-refrão, Ponte…) pela repetição da própria letra e, se quiser, pela letra com as partes achada na internet (Genius e Ultimate Guitar). Com a internet, as linhas de uma mesma parte viram um bloco só (um “Refrão” com as linhas dentro). Nunca muda o texto nem a ordem. Só é aplicado sozinho o que a internet confirma com certeza; partes repetidas só saem se você marcar.</p>
                <p class="txt mudo">Ficam de fora: os rascunhos do Sirvo, {umaSo ? "e música no ar" : "a música aberta, as do roteiro aberto, o que está no ar"} e as que já têm partes (a não ser que marque abaixo). Antes de gravar, o app faz um backup automático.</p>
                <label class="op"><input type="checkbox" bind:checked={$lotePartes.internet} /> Consultar a internet ({RODADA_INTERNET} músicas por rodada; a próxima continua de onde parou)</label>
                <label class="op"><input type="checkbox" bind:checked={$lotePartes.refazer} /> Refazer também as que já têm partes</label>
                {#if e.aviso}<p class="aviso">{e.aviso}</p>{/if}
                <div class="acoes">
                    {#if anterior && musicasDoAnterior}<button type="button" class="sec" data-acao="desfazer-anterior" disabled={!!ocupadoItem} on:click={desfazerAnterior}>Desfazer o último lote ({dataDe(anterior.em)}, {musicasDoAnterior} {musicasDoAnterior === 1 ? "música" : "músicas"})</button>{/if}
                    {#if naMemoria && !umaSo}<button type="button" class="sec discreto" class:confirma={esquecendo} data-acao="esquecer-consultas" title="As músicas que a internet não achou voltam a ser consultadas. O “Para revisar” fica." on:click={esquecer} on:blur={() => (esquecendo = false)}>{esquecendo ? "Clique de novo para esquecer" : `Esquecer as consultas (${naMemoria})`}</button>{/if}
                    <span class="esp"></span>
                    <button type="button" class="primario" data-acao="rodar-organizar" disabled={!!ocupadoItem} on:click={rodarLote}>Organizar</button>
                </div>
            {:else}
                {#if ocupado}
                    <div class="prog">
                        <div class="barra"><div class="cheio" style="width: {e.total ? (e.feito / e.total) * 100 : 0}%"></div></div>
                        <span class="mudo">{e.fase === "aplicando" ? e.atual : e.internet && !e.ids ? `rodada ${e.rodada}: ${e.consultas} de ${RODADA_INTERNET} consultas${e.atual ? " · " + e.atual : ""}` : `${e.feito} de ${e.total}${e.atual ? " · " + e.atual : ""}`}</span>
                        <button type="button" class="sec" data-acao="parar-organizar" on:click={pararLote}>Parar</button>
                    </div>
                {/if}
                {#if e.resumo}<p class="resumo" data-acao="resumo-organizar">{e.resumo}</p>{/if}
                {#if e.aviso}<p class="aviso">{e.aviso}</p>{/if}
                {#if e.atual && !ocupado}<p class="mudo">{e.atual}</p>{/if}
            {/if}

            {#if revisar.length}
                <div class="sub">Para revisar ({revisar.length})</div>
                <div class="lista" data-acao="lista-revisar">
                    {#each revisar as i (i.showId)}
                        <div class="it">
                            <div class="cab">
                                <span class="nome">{i.nome}</span>
                                <span class="org" data-acao="selo-consulta">{seloDaConsulta(i.consulta, i.decisao.origem, i.soEsta)}</span>
                                <span class="rod">{i.rodada ? `rodada ${i.rodada}` : "de antes"}</span>
                                <span class="esp"></span>
                                <button type="button" class="sec" data-acao="aplicar-item" disabled={!!ocupadoItem || ocupado || i.mudou || (!i.pendente && !temOQueAplicar(i))} title={i.mudou ? "A música mudou depois da sugestão: rode só esta música" : ""} on:click={() => aplicar(i.showId)}>{textoDoAplicar(i, repetidosMarcados(i).length)}</button>
                                <button type="button" class="sec" data-acao="pular-item" disabled={!!ocupadoItem || ocupado} title={i.mudou ? "Dispensar: tira da lista sem gravar" : i.soRepetidos ? "Os repetidos ficam na música" : ""} on:click={() => pularUm(i.showId)}>{i.mudou ? "Dispensar" : i.soRepetidos ? "Deixar" : "Pular"}</button>
                                <button type="button" class="sec" disabled={ocupado} on:click={() => abrirMusica(i.showId)}>Abrir</button>
                            </div>
                            {#if i.soRepetidos}<div class="mot" data-acao="ja-organizada">Partes já organizadas em blocos. Falta só decidir os repetidos.</div>{/if}
                            {#if !i.soRepetidos}
                                <div class="ad">
                                    {#each antesDepois(i) as l}<span class="par"><s>{l.antes}</s> → <b>{l.depois}</b></span>{/each}
                                </div>
                            {/if}
                            {#if partesDe(i)}<div class="partes" data-acao="partes-item"><span class="mudo">Partes:</span> {partesDe(i)}</div>{/if}
                            {#if repetidosDe(i).length}
                                <div class="reps" data-acao="repetidos-item">
                                    <span class="mudo">Repetidos (os marcados saem da ordem; a letra original continua na música. No culto, volte à parte pela letra dela, Q a P, ou Z para o refrão):</span>
                                    {#each repetidosDe(i) as r (chaveDoRepetido(r))}
                                        <label class="rep">
                                            <input type="checkbox" checked={(i.marcados ?? repetidosDe(i).map(chaveDoRepetido)).includes(chaveDoRepetido(r))} disabled={!!ocupadoItem || ocupado || i.mudou} on:change={(ev) => marcarRepetido(i.showId, chaveDoRepetido(r), ev.currentTarget.checked)} />
                                            <span>{textoDoRepetido(r)} <i>{r.tipo === "referencia" ? "(mesmo refrão chamado de novo na ordem: sai só esta vez da ordem deste arranjo; a letra continua na música)" : "(cópia escrita de novo: sai da ordem de todos os arranjos e os slides repetidos são apagados; a letra original continua)"}</i></span>
                                        </label>
                                    {/each}
                                </div>
                            {/if}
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
                {#if e.internet && !e.ids && (e.naoConsultadas.length || e.naoLidas)}
                    <details class="ainda" data-acao="ainda-nao-consultadas">
                        <summary
                            >Ainda não consultadas na internet ({e.faltam}){#if e.naoLidas}
                                · {e.naoLidas} ainda não lidas{/if}</summary
                        >
                        <div class="nomes">
                            {#each e.naoConsultadas as n}<span>{n} <i>não consultada ainda (próxima rodada)</i></span>{/each}
                            {#if e.faltam > e.naoConsultadas.length}<span class="mudo">e mais {e.faltam - e.naoConsultadas.length}…</span>{/if}
                        </div>
                    </details>
                {/if}
                <div class="acoes">
                    {#if houveGravacao}<button type="button" class="sec" data-acao="desfazer-lote" disabled={!!ocupadoItem} on:click={desfazerTudo}>Desfazer este lote</button>{/if}
                    <span class="esp"></span>
                    {#if proximas}<button type="button" class="sec" data-acao="consultar-proximas" disabled={!!ocupadoItem} on:click={rodarLote}>Consultar as próximas {RODADA_INTERNET}</button>{/if}
                    <button type="button" class="primario" on:click={fecharOrganizarPartes}>Fechar</button>
                </div>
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
    .org,
    .rod {
        font-size: 11px;
        color: var(--luz-mudo);
    }
    .rod {
        padding: 0 6px;
        border-radius: var(--luz-raio-selo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
    }
    button.discreto {
        background: transparent;
        color: var(--luz-mudo);
    }
    button.discreto.confirma {
        color: var(--luz-texto);
        box-shadow: inset 0 0 0 1px var(--luz-laranja-borda);
    }
    .ainda summary {
        cursor: pointer;
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .nomes {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 200px;
        overflow-y: auto;
        padding: 6px 0 0 12px;
        font-size: 12px;
    }
    .nomes i {
        color: var(--luz-mudo);
        font-style: normal;
        font-size: 11px;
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
    .partes {
        font-size: 12px;
    }
    .reps {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 12px;
    }
    .rep {
        display: flex;
        align-items: flex-start;
        gap: 6px;
    }
    .rep i {
        color: var(--luz-mudo);
        font-style: normal;
        font-size: 11px;
    }
</style>
