<script lang="ts">
    // Leva K (segunda lingua, desenho v2 §4). Leva 44: a pilula fica no cabecalho do centro, com ou sem musica aberta: ela vale para o PROJETOR, nao para
    // a musica. O indice de cobertura e o editor sobem em AliancaTela.
    //   desligada: tracejada e apagada, "EN" (a ultima usada). Nenhum aviso.
    //   ligada e ok: ambar.
    //   ligada e faltando: vermelha + icone de alerta; o mouse no icone explica (musica por musica, do item no ar ate o fim). Sem faixa de texto.
    // Clique: o menu "SEGUNDA LÍNGUA NO PROJETOR" (Desligada / Inglês / Español / Ver cobertura). Ligar com slide no ar entra no proximo slide (D15).
    // Nunca escreve em `outputs`: quem escreve no estilo das saidas e o aplicador do Visual (aliancaVisualAplicador.ts).
    import { activeShow, shows } from "../../stores"
    import { visualPendente } from "../../utils/aliancaVisualAplicador"
    import { abrirEditorDaLingua, alternarCobertura, contagemPorLingua, criarIrmaosQueFaltam, estadoDaPilula, ligarLingua } from "../../utils/aliancaLingua"
    import { segundaLingua, ultimaLingua, verCobertura } from "../../utils/aliancaLinguaEstado"
    import { CODIGOS_LINGUA, NOMES_LINGUA, type CodigoLingua } from "../../utils/aliancaLinguaSaida"
    import { abrirFilaDaLingua } from "../../utils/aliancaLinguaFila"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"

    let raiz: HTMLElement
    let alerta: HTMLElement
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
</script>

<div class="lingua" bind:this={raiz} data-acao="lingua">
    <button class="pil {tom}" data-acao="lingua-pilula" data-tom={tom} data-codigo={codigo || ""} aria-haspopup="menu" aria-expanded={menuAberto} aria-label={titulo} data-title={menuAberto ? "" : titulo} tabindex="-1" on:mousedown|preventDefault on:click={() => ((menuAberto = !menuAberto), (dicaAberta = false))}>{texto}</button>
    {#if falta}
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <span class="alerta" bind:this={alerta} data-acao="lingua-alerta" aria-label="Faltando {texto}" on:mouseenter={() => (dicaAberta = true)} on:mouseleave={() => (dicaAberta = false)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 14.6 13.5H1.4Z" /><path d="M8 6.2v3.6M8 11.5v.2" stroke-linecap="round" /></svg>
        </span>
    {/if}
</div>
<AliancaJanelinha cortina ancora={raiz} bind:aberto={menuAberto} larguraMin={296} papel="menu" acao="lingua-menu">
    <div class="menuL">
        <div class="tit">Segunda língua no projetor</div>
        <button role="menuitemradio" aria-checked={!codigo} class="mi" class:h={!codigo} data-item="lingua-desligada" tabindex="-1" on:mousedown|preventDefault on:click={() => escolher(null)}><span class="marca">{!codigo ? "✓" : ""}</span>Desligada</button>
        {#each CODIGOS_LINGUA as c}
            <button role="menuitemradio" aria-checked={codigo === c} class="mi" class:h={codigo === c} data-item="lingua-{c}" tabindex="-1" on:mousedown|preventDefault on:click={() => escolher(c)}><span class="marca">{codigo === c ? "✓" : ""}</span>{NOMES_LINGUA[c]} · {c.toUpperCase()}<small>{$contagemPorLingua[c]} {$contagemPorLingua[c] === 1 ? "música" : "músicas"}</small></button>
        {/each}
        <hr />
        <button role="menuitemcheckbox" aria-checked={$verCobertura || !!codigo} class="mi" data-item="lingua-cobertura" aria-disabled={!!codigo} class:inerte={!!codigo} tabindex="-1" on:mousedown|preventDefault on:click={() => !codigo && cobertura()}><span class="marca">{$verCobertura || codigo ? "✓" : ""}</span>Ver cobertura no roteiro</button>
        {#if showAberto}
            <button role="menuitem" class="mi" data-item="lingua-editar" tabindex="-1" on:mousedown|preventDefault on:click={editarEsta}><span class="marca" />Segunda língua desta música…</button>
        {/if}
        <button role="menuitem" class="mi" data-item="lingua-fila" tabindex="-1" on:mousedown|preventDefault on:click={buscarQueFaltam}><span class="marca" />Buscar as letras que faltam…</button>
        {#if codigo && $estadoDaPilula.problema}
            <div class="prob" data-acao="lingua-problema">{$estadoDaPilula.problema}</div>
            <button role="menuitem" class="mi" data-item="lingua-criar-modelo" tabindex="-1" on:mousedown|preventDefault on:click={criarModelos}><span class="marca" />Criar o modelo da 2ª língua</button>
        {/if}
        {#if esperando}<div class="espera" data-acao="lingua-espera">Entra no próximo slide</div>{/if}
    </div>
</AliancaJanelinha>
<AliancaJanelinha ancora={alerta} aberto={dicaAberta && !menuAberto && falta} larguraMin={300} papel="tooltip" acao="lingua-dica" soltarEsc on:fechar={() => (dicaAberta = false)}>
    <div class="dica">
        <div class="tit">Sem {codigo === "es" ? "espanhol" : "inglês"} no que vem</div>
        {#if $estadoDaPilula.problema}<div class="m"><span>{$estadoDaPilula.problema}</span></div>{/if}
        {#each $estadoDaPilula.linhas as l (l.id)}
            <div class="m" class:agora={l.noAr}><span>{l.nome}</span><span>{l.motivo}</span></div>
        {/each}
        <div class="pe">{$estadoDaPilula.linhas.some((l) => l.noAr) ? "● = no ar. " : ""}Saem só em português.</div>
    </div>
</AliancaJanelinha>

<style>
    .lingua {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
    }
    .pil {
        height: 28px;
        min-width: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 8px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-weight: 650;
        font-size: 12px;
        cursor: pointer;
    }
    .pil:hover {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    .pil.on {
        background: var(--luz-ambar-lavagem);
        color: var(--luz-ambar);
    }
    .pil.falta {
        background: var(--luz-vermelho-lavagem);
        color: var(--luz-vermelho-claro);
    }
    .alerta {
        width: 24px;
        height: 28px;
        display: grid;
        place-items: center;
        color: var(--luz-vermelho-claro);
        cursor: help;
    }
    .dica {
        width: 300px;
        box-sizing: border-box;
        padding: 12px;
        font-size: 13px;
    }
    .tit {
        padding: 0 0 4px;
        font-size: 12px;
        font-weight: 500;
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
        width: 296px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 8px;
    }
    .menuL .tit {
        padding: 4px 12px;
    }
    .mi {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        padding: 0 12px 0 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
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
