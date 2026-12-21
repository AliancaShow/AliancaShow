<script lang="ts">
    // Leva K (segunda lingua, desenho v2 §4): a pilula da lingua no topo, a esquerda da do telao, mesma forma.
    //   desligada: tracejada e apagada, "EN" (a ultima usada). Nenhum aviso.
    //   ligada e ok: ambar.
    //   ligada e faltando: vermelha + icone de alerta; o mouse no icone explica (musica por musica, do item no ar ate o fim). Sem faixa de texto.
    // Clique: o menu "SEGUNDA LÍNGUA NO PROJETOR" (Desligada / Inglês / Español / Ver cobertura). Ligar com slide no ar entra no proximo slide (D15).
    // Nunca escreve em `outputs`: quem escreve no estilo das saidas e o aplicador do Visual (aliancaVisualAplicador.ts).
    import { activeShow, shows } from "../../stores"
    import { visualPendente } from "../../utils/aliancaVisualAplicador"
    import { escFechou } from "../../utils/aliancaToque"
    import { abrirEditorDaLingua, alternarCobertura, contagemPorLingua, criarIrmaosQueFaltam, estadoDaPilula, iniciarLingua, ligarLingua } from "../../utils/aliancaLingua"
    import { segundaLingua, ultimaLingua, verCobertura } from "../../utils/aliancaLinguaEstado"
    import { CODIGOS_LINGUA, NOMES_LINGUA, type CodigoLingua } from "../../utils/aliancaLinguaSaida"
    import { onDestroy, onMount } from "svelte"
    import { abrirFilaDaLingua } from "../../utils/aliancaLinguaFila"
    import AliancaLingua from "./AliancaLingua.svelte"

    // o indice de cobertura (special.aliancaLinguasIndice) sobe com a janela principal (o topo existe em toda tela)
    onMount(() => iniciarLingua())

    let raiz: HTMLElement
    let menuAberto = false
    let dicaAberta = false

    $: codigo = $segundaLingua
    $: texto = (codigo || $ultimaLingua).toUpperCase()
    $: falta = !!codigo && $estadoDaPilula.vermelho
    $: tom = !codigo ? "off" : falta ? "falta" : "on"
    $: esperando = !!codigo && [...$visualPendente.chaves].some((k) => k.endsWith(":aliancaLingua"))
    $: titulo = !codigo ? "Segunda língua desligada" : falta ? `${NOMES_LINGUA[codigo]} ligado no projetor: falta em músicas que vêm (passe o mouse no alerta)` : `${NOMES_LINGUA[codigo]} ligado no projetor`
    $: showAberto = $activeShow && ($activeShow.type || "show") === "show" && $shows[$activeShow.id] ? $activeShow.id : ""

    function escolher(c: CodigoLingua | null) {
        menuAberto = false
        ligarLingua(c)
    }
    function cobertura() {
        menuAberto = false
        alternarCobertura()
    }
    function criarModelos() {
        menuAberto = false
        criarIrmaosQueFaltam()
    }
    function buscarQueFaltam() {
        menuAberto = false
        abrirFilaDaLingua("en")
    }
    function editarEsta() {
        menuAberto = false
        if (showAberto) abrirEditorDaLingua(showAberto)
    }
    function fora(e: MouseEvent) {
        if (menuAberto && !raiz?.contains(e.target as Node)) menuAberto = false
    }
    function tecla(e: KeyboardEvent) {
        if (menuAberto && e.key === "Escape") {
            e.preventDefault()
            e.stopImmediatePropagation()
            escFechou()
            menuAberto = false
        }
    }
    if (typeof window !== "undefined") window.addEventListener("keydown", tecla, true)
    onDestroy(() => typeof window !== "undefined" && window.removeEventListener("keydown", tecla, true))
</script>

<svelte:window on:mousedown={fora} />

<div class="lingua" bind:this={raiz} data-acao="lingua">
    <button class="pil {tom}" data-acao="lingua-pilula" data-tom={tom} data-codigo={codigo || ""} aria-haspopup="menu" aria-expanded={menuAberto} aria-label={titulo} data-title={menuAberto ? "" : titulo} tabindex="-1" on:mousedown|preventDefault on:click={() => ((menuAberto = !menuAberto), (dicaAberta = false))}>{texto}</button>
    {#if falta}
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <span class="alerta" data-acao="lingua-alerta" aria-label="Faltando {texto}" on:mouseenter={() => (dicaAberta = true)} on:mouseleave={() => (dicaAberta = false)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 14.6 13.5H1.4Z" /><path d="M8 6.2v3.6M8 11.5v.2" stroke-linecap="round" /></svg>
            {#if dicaAberta && !menuAberto}
                <div class="dica" data-acao="lingua-dica" role="tooltip">
                    <div class="tit">SEM {codigo === "es" ? "ESPANHOL" : "INGLÊS"} NO QUE VEM</div>
                    {#if $estadoDaPilula.problema}<div class="m"><span>{$estadoDaPilula.problema}</span></div>{/if}
                    {#each $estadoDaPilula.linhas as l (l.id)}
                        <div class="m" class:agora={l.noAr}><span>{l.nome}</span><span>{l.motivo}</span></div>
                    {/each}
                    <div class="pe">{$estadoDaPilula.linhas.some((l) => l.noAr) ? "● = no ar. " : ""}Esses slides saem só em português. Clique na música no roteiro e use “Segunda língua…” para completar.</div>
                </div>
            {/if}
        </span>
    {/if}
    {#if menuAberto}
        <div class="menuL" role="menu" data-acao="lingua-menu">
            <div class="tit">SEGUNDA LÍNGUA NO PROJETOR</div>
            <button role="menuitemradio" aria-checked={!codigo} class="mi" class:h={!codigo} data-item="lingua-desligada" tabindex="-1" on:mousedown|preventDefault on:click={() => escolher(null)}><span class="marca">{!codigo ? "✓" : ""}</span>Desligada</button>
            {#each CODIGOS_LINGUA as c}
                <button role="menuitemradio" aria-checked={codigo === c} class="mi" class:h={codigo === c} data-item="lingua-{c}" tabindex="-1" on:mousedown|preventDefault on:click={() => escolher(c)}
                    ><span class="marca">{codigo === c ? "✓" : ""}</span>{NOMES_LINGUA[c]} · {c.toUpperCase()}<small>{$contagemPorLingua[c]} {$contagemPorLingua[c] === 1 ? "música" : "músicas"}</small></button
                >
            {/each}
            <hr />
            <button role="menuitemcheckbox" aria-checked={$verCobertura || !!codigo} class="mi" data-item="lingua-cobertura" aria-disabled={!!codigo} class:inerte={!!codigo} tabindex="-1" on:mousedown|preventDefault on:click={() => !codigo && cobertura()}
                ><span class="marca">{$verCobertura || codigo ? "✓" : ""}</span>Ver cobertura no roteiro<small>{codigo ? "ligada: já aparece" : "sem ligar"}</small></button
            >
            {#if showAberto}
                <button role="menuitem" class="mi" data-item="lingua-editar" tabindex="-1" on:mousedown|preventDefault on:click={editarEsta}><span class="marca" />Segunda língua desta música…</button>
            {/if}
            <button role="menuitem" class="mi" data-item="lingua-fila" tabindex="-1" on:mousedown|preventDefault on:click={buscarQueFaltam}><span class="marca" />Buscar as letras que faltam…<small>uma a uma</small></button>
            {#if codigo && $estadoDaPilula.problema}
                <div class="prob" data-acao="lingua-problema">{$estadoDaPilula.problema}</div>
                <button role="menuitem" class="mi" data-item="lingua-criar-modelo" tabindex="-1" on:mousedown|preventDefault on:click={criarModelos}><span class="marca" />Criar o modelo da 2ª língua</button>
            {/if}
            {#if esperando}<div class="espera" data-acao="lingua-espera">Ligou com slide no ar: entra no próximo slide</div>{/if}
        </div>
    {/if}
</div>

<AliancaLingua />

<style>
    .lingua {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
    }
    .pil {
        height: 32px;
        min-width: 46px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 10px;
        border-radius: var(--luz-raio);
        border: 1px solid var(--luz-borda);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-weight: 700;
        font-size: 13px;
        letter-spacing: 0.04em;
        cursor: pointer;
    }
    .pil.off {
        background: transparent;
        border-style: dashed;
        color: var(--luz-fraco);
    }
    .pil.on {
        background: var(--luz-ambar-lavagem, rgba(241, 210, 120, 0.14));
        border-color: var(--luz-ambar-borda, rgba(241, 210, 120, 0.5));
        color: var(--luz-ambar);
    }
    .pil.falta {
        background: var(--luz-vermelho-lavagem);
        border-color: var(--luz-vermelho);
        color: var(--luz-vermelho-claro);
    }
    .pil:hover {
        filter: brightness(1.15);
    }
    .alerta {
        width: 26px;
        height: 26px;
        display: grid;
        place-items: center;
        border-radius: 13px;
        color: var(--luz-vermelho);
        cursor: help;
        position: relative;
    }
    .alerta:hover {
        background: var(--luz-vermelho-lavagem);
    }
    .dica {
        position: absolute;
        top: 34px;
        right: -8px;
        z-index: 40;
        width: 300px;
        padding: 10px 12px;
        background: var(--luz-pop);
        border: 1px solid var(--luz-borda);
        border-radius: 12px;
        box-shadow: var(--luz-sombra-pop);
        font-size: 12.5px;
        font-weight: 400;
        color: var(--luz-texto);
        cursor: default;
    }
    .tit {
        padding: 0 0 6px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.05em;
        color: var(--luz-mudo);
    }
    .m {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        padding: 3px 0;
    }
    .m span:first-child {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .m span:last-child {
        color: var(--luz-vermelho-claro);
        white-space: nowrap;
    }
    .m.agora span:first-child::before {
        content: "● ";
        color: var(--luz-vermelho);
    }
    .pe {
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid var(--luz-linha);
        font-size: 11.5px;
        color: var(--luz-mudo);
    }
    .menuL {
        position: absolute;
        z-index: 40;
        top: 40px;
        right: 0;
        width: 290px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 6px;
        background: var(--luz-pop);
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-menu, 12px);
        box-shadow:
            inset 0 0 0 1px var(--luz-borda),
            var(--luz-sombra-pop);
        backdrop-filter: var(--luz-vidro, none);
    }
    .menuL .tit {
        padding: 6px 10px 4px;
    }
    .mi {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        text-align: left;
        cursor: pointer;
    }
    .mi:hover,
    .mi.h {
        background: var(--luz-hover);
    }
    .mi.h {
        font-weight: 600;
    }
    .mi.inerte {
        cursor: default;
        opacity: 0.7;
    }
    .mi small {
        margin-left: auto;
        color: var(--luz-mudo);
        font-size: 12px;
    }
    .marca {
        width: 14px;
        flex-shrink: 0;
    }
    hr {
        border: 0;
        border-top: 1px solid var(--luz-linha);
        margin: 4px 6px;
    }
    .prob {
        padding: 4px 10px;
        font-size: 12px;
        color: var(--luz-vermelho-claro);
    }
    .espera {
        padding: 4px 10px 6px;
        font-size: 12px;
        color: var(--luz-ambar);
    }
</style>
