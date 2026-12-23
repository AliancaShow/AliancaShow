<script context="module" lang="ts">
    // Leva 44: UMA maquina de ligar/desligar para a janela inteira, viva em toda tela. O componente e so a vista dela (o ⋯ da coluna da direita em
    // Mostrar; a pilula de excecao no topo em Editar e Configuracoes). Quem a mantem em dia e a AliancaTelaoMotor.svelte, sempre montada.
    import { get, writable } from "svelte/store"
    import { activePage, drawSettings, drawTool, outputDisplay, outputs, paintCache, settingsTab } from "../../stores"
    import { algoNoAr } from "../../utils/aliancaModo"
    import { desenhoAtivo } from "../../utils/aliancaPilulaLogica"
    import { criarMaquinaDaSaida, temSaidaHabilitada, type EstadoSaida } from "../../utils/aliancaSaidaMenuLogica"
    import { trocarTela } from "../../utils/aliancaTela"
    import { toggleOutputs } from "../helpers/output"

    export const estadoDoTelao = writable<EstadoSaida>("desligado")
    /** quando a saida entrou no ar (ms); 0 = fora do ar */
    export const telaoNoArDesde = writable<number>(0)
    export const maquina = criarMaquinaDaSaida({
        ligar: () => toggleOutputs(null, { state: true }),
        desligar: () => toggleOutputs(null, { state: false }),
        abrirConfig: () => {
            settingsTab.set("display_settings")
            trocarTela("settings", "pilula-telao")
        },
        fecharMenu: () => {},
        ler: () => {
            const mostrar = get(activePage) === "show"
            return { outputDisplay: !!get(outputDisplay), semTelaFisica: false, temSaida: temSaidaHabilitada(get(outputs) as any), noAr: mostrar ? false : algoNoAr(), desenho: mostrar ? false : desenhoAtivo(get(drawTool), get(drawSettings), get(paintCache) as any) }
        },
        aoMudar: (s) => estadoDoTelao.set(s)
    })
</script>

<script lang="ts">
    // O botao UNICO do telao (cabine 6, pedido do Andre 23/nov: "o programa tem que iniciar com o telao ligado; e dai
    // escolhemos congelar ou desligar. E nesse mesmo botao aparecer de forma abreviada o visual selecionado").
    //   botao:  ponto + estado curto ("No ar" / "Congelado" / "Desligado") + " · " + o Visual que esta valendo + ▾. Clique abre o menu.
    //   menu:   Congelar/Descongelar (outLocked: nada muda no telao ate descongelar), Ligar/Desligar, Voltar o que foi limpo; depois a lista
    //           de Visuais (check no que vale) e "Editar visuais…".
    // Liga e desliga pela maquina de aliancaSaidaMenuLogica (1 s inerte, 3 s de janela, 0,8 s de trava); desligar continua pedindo
    // confirmacao num segundo botao ("Desligar mesmo"). So mouse: Enter e Espaco nao ligam nem desligam. Ctrl+O (liga/desliga) e Ctrl+L
    // (congela) continuam como estao (shortcuts.ts). A partida com o telao ligado e o `autoOutput` do FreeShow (aliancaTelaoPartida.ts).
    // Trocar o Visual muda todas as saidas de uma vez; o que esta no ar nao pula (D15), mas isso nao e anunciado aqui. Ponto laranja so
    // para problema de verdade do Visual (modelo ou leiaute apagado, saida fora do Visual).
    // Leva E (E5, Andre 6/dez): o "So retorno" mora neste menu (saiu da aba Palco de Recados): mesmo estado (aliancaSoRetorno.ts), inerte com
    // motivo com o telao desligado ou congelado e sem retorno; desligar o TELAO (nao a janela do retorno) desliga o modo. O rotulo curto diz "Só retorno" (Desligado >
    // Congelado · So retorno > So retorno). O botao ficou do tamanho dos outros do topo: o vermelho e so o ponto, a borda e discreta.
    import { onDestroy } from "svelte"
    import { outLocked, outputCache, playingAudio, playingMetronome, special, stageShows, styles, templates } from "../../stores"
    import { configSecao } from "../../utils/aliancaConfigSecao"
    import { motivoVoltarLimpo } from "../../utils/aliancaVoltarLimpoLogica"
    import { itemDesabilitado, motivoDoSoRetorno, ROTULO_DESLIGAR_MESMO, ROTULOS, rotuloCurtoDoTelao } from "../../utils/aliancaSaidaMenuLogica"
    import { ativarVisual, aplicarVisualAtivo, visualPendente } from "../../utils/aliancaVisualAplicador"
    import { divergencias, lerVisuais, planoDeEscrita, visualAtivo } from "../../utils/aliancaVisualLogica"
    import { isOutCleared } from "../helpers/output"
    import { clearAll, restoreOutput } from "../output/clear"
    import { pararSpotifyComoAudio } from "../../utils/aliancaSpotifyCartao"
    import { spotifyNaCamadaAudio } from "../../utils/aliancaSpotifyCartaoLogica"
    import { spotifyState } from "../output/preview/SpotifyManager"
    import { limparTudoInerte } from "../../utils/aliancaCamadasLogica"
    import { desligarSoRetorno, ligarSoRetorno, porQueNaoLigarSoRetorno, soRetorno } from "../../utils/aliancaSoRetorno"
    import { newToast } from "../../utils/common"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"

    /** "menu" = o ⋯ da coluna da direita (Mostrar); "excecao" = so aparece quando o telao NAO esta normal (Editar e Configuracoes) */
    export let vista: "menu" | "excecao" = "menu"

    $: estado = $estadoDoTelao
    let botao: HTMLElement
    // cronometro "no ar ha mm:ss" (na dica do botao)
    let tempoNoAr = "00:00"
    const cronometro = setInterval(atualizar, 1000)
    onDestroy(() => clearInterval(cronometro))
    $: ($telaoNoArDesde, atualizar())
    function atualizar() {
        const total = $telaoNoArDesde ? Math.floor((Date.now() - $telaoNoArDesde) / 1000) : 0
        const h = Math.floor(total / 3600)
        const m = Math.floor((total % 3600) / 60)
        tempoNoAr = (h ? h + ":" : "") + `${m}`.padStart(2, "0") + ":" + `${total % 60}`.padStart(2, "0")
    }

    $: pergunta = estado === "perguntando" || estado === "armado"
    $: ligado = estado === "ligado" || pergunta || estado === "desligando"
    $: curto = rotuloCurtoDoTelao(estado, $outLocked, $soRetorno)
    $: dicaDoEstado = estado === "desligadoNoAr" || estado === "desligadoDesenho" ? ROTULOS[estado].replace("pelo Culto", "em Mostrar") : estado === "semResposta" ? ROTULOS[estado].replace("o botão do Culto", "o botão de Mostrar").replace("Use o botão do Culto.", "Tente de novo em Mostrar.") : ROTULOS[estado]
    $: ligarDesabilitado = itemDesabilitado(estado) && estado !== "semResposta"
    $: rotuloLigar = ligado ? "Desligar telão" : estado === "semTela" ? "Configurar a tela de saída" : estado === "ligando" ? "Ligando…" : "Ligar telão"
    $: subLigar = ligarDesabilitado ? dicaDoEstado : ligado ? "a tela fica preta até ligar de novo" : estado === "semTela" ? "nenhuma saída habilitada" : "o telão volta a mostrar o que está no ar"

    // o Visual que esta valendo (antes era a pilula separada "Visual: X")
    $: visuais = lerVisuais($special)
    $: ativo = visualAtivo($special)
    $: fora = ativo ? divergencias(ativo, $outputs, $styles, $visualPendente.chaves) : []
    // reativo: modelo ou leiaute apagado aparece na hora (nunca calado)
    $: problemas = ativo ? planoDeEscrita(ativo, $outputs, $styles, $templates, $stageShows).problemas : []
    $: nProblemas = problemas.length + (fora.length ? 1 : 0)
    $: avisoVisual = visuais.length > 0 && (nProblemas > 0 || !ativo)

    $: dica = curto.tom === "noAr" ? `Telão no ar há ${tempoNoAr}` : curto.tom === "congelado" ? "Telão congelado: nada muda nele até descongelar" : curto.tom === "soRetorno" ? "Só retorno: o que você mandar ao ar vai só para o monitor de retorno; o telão não muda" : dicaDoEstado

    // ---------- So retorno (leva E, E5)
    // o motivo depende dos retornos configurados (a loja de saidas): reativo a $outputs, senao o item nao acorda quando o retorno e ligado
    const lerMotivoRetorno = (_o: unknown) => porQueNaoLigarSoRetorno()
    $: motivoSoRetorno = motivoDoSoRetorno({ ligado: estado === "ligado" || pergunta, congelado: $outLocked, soRetorno: $soRetorno, motivoRetorno: lerMotivoRetorno($outputs) })
    $: subSoRetorno = motivoSoRetorno || ($soRetorno ? "o telão volta a receber o que você manda" : "o que você mandar vai só para o retorno")
    function alternarSoRetorno() {
        if (motivoSoRetorno) return
        menuAberto = false
        if ($soRetorno) return desligarSoRetorno()
        const r = ligarSoRetorno()
        if (!r.ok) newToast(r.motivo)
    }

    let menuAberto = false
    // Restaurar so vale 1 s depois de limpar (a mesma carencia do botao antigo de ClearButtons: o clique que limpou nao restaura)
    let restauraPronto = false
    let tRestaura: ReturnType<typeof setTimeout> | null = null
    $: if ($outputCache) {
        restauraPronto = false
        if (tRestaura) clearTimeout(tRestaura)
        tRestaura = setTimeout(() => (restauraPronto = true), 1000)
    } else {
        restauraPronto = false
    }
    onDestroy(() => tRestaura && clearTimeout(tRestaura))
    // aviso de desenho ativo (Preencher, zoom ou tracos): o telao pode estar coberto e nada mais no topo avisaria. Era o botao vermelho de Top.svelte.
    const lerDesenho = (_a: unknown, _b: unknown, _c: unknown) => desenhoAtivo(get(drawTool), get(drawSettings), get(paintCache) as any)
    $: desenho = lerDesenho($drawTool, $drawSettings, $paintCache)
    $: podeRestaurar = !$outLocked && !!$outputCache && restauraPronto
    $: motivoRestaurar = motivoVoltarLimpo({ travada: $outLocked, haCache: !!$outputCache, pronto: restauraPronto })
    $: if (pergunta) menuAberto = false

    function abrirOuFechar() {
        if (pergunta) return maquina.cancelar()
        if (!menuAberto) maquina.abrir()
        menuAberto = !menuAberto
    }
    function congelar() {
        outLocked.set(!$outLocked)
        menuAberto = false
    }
    function ligarOuDesligar() {
        if (ligarDesabilitado) return
        // "Desligar" abre a pergunta "Desligar mesmo" no lugar do menu; "Ligar" liga; sem tela abre Configuracoes
        menuAberto = false
        maquina.cliqueNoItem()
    }
    // Limpar tudo (preto): o "Limpar tudo" que saiu da faixa quando o Logo entrou no lugar dele (leva B). Mesmo efeito do botao antigo:
    // clearAll(true) (guarda o "Voltar o que foi limpo") e para o Spotify que esta como audio.
    $: limparInerte = limparTudoInerte({
        telaoLimpo: isOutCleared(null, $outputs),
        audioSemMicrofoneLimpo: !Object.values($playingAudio || {}).some((a: any) => !a?.isMic) && !$playingMetronome,
        travada: $outLocked,
        spotifyTocando: spotifyNaCamadaAudio($activePage, $spotifyState)
    })
    $: subLimpar = $outLocked ? "o telão está congelado" : limparInerte ? "o telão já está limpo" : "tira tudo do telão, como o Esc"
    function limparTudo() {
        if (limparInerte) return
        menuAberto = false
        clearAll(true)
        pararSpotifyComoAudio()
    }
    function restaurar() {
        if (!podeRestaurar) return
        restoreOutput()
        menuAberto = false
    }
    function trocarVisual(id: string) {
        menuAberto = false
        if (id !== ativo?.id) ativarVisual(id)
    }
    function reaplicar() {
        menuAberto = false
        aplicarVisualAtivo()
    }
    function editarVisuais() {
        menuAberto = false
        settingsTab.set("styles")
        configSecao.set("visual")
        trocarTela("settings", "botao-de-pagina")
    }

    function fora_(e: MouseEvent) {
        if (pergunta && !(e.target as HTMLElement)?.closest?.('[data-acao="telao-pergunta"]')) maquina.cancelar()
    }
    // o desenho ativo pode estar cobrindo o telao: avisa em qualquer tela
    $: excecao = curto.tom !== "noAr" || desenho
</script>

<svelte:window on:mousedown|capture={fora_} />

<div class="raiz">
    {#if vista === "menu" || excecao}
        <button class="telao {curto.tom}" class:pontos={vista === "menu"} class:aberto={menuAberto || pergunta} data-acao="telao-menu" data-estado={estado} data-tom={curto.tom} aria-haspopup="menu" aria-expanded={menuAberto} aria-label={`Telão: ${curto.texto}${ativo ? ` · Visual ${ativo.nome}` : ""}`} data-title={menuAberto ? "" : `${dica}${ativo ? ` · Visual ${ativo.nome}` : ""}`} tabindex="-1" bind:this={botao} on:mousedown|preventDefault|stopPropagation on:click={abrirOuFechar}>
            {#if vista === "menu"}
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h.01M8 8h.01M13 8h.01" /></svg>
            {:else}
                <span class="ponto" /><span class="estado">{curto.texto}</span>
            {/if}
            {#if avisoVisual}<span class="avisoVis" data-acao="visual-problema" title="Problema no Visual" />{/if}
            {#if desenho}<span class="aviso" data-acao="desenho-ativo" data-title="Ferramentas de desenho ativas no telão (Preencher, zoom ou traços)" />{/if}
        </button>
    {/if}
    <AliancaJanelinha cortina ancora={botao} bind:aberto={menuAberto} larguraMin={264} papel="menu" acao="telao-menu-pop">
        <div class="pop">
            <div class="tit">Telão · <span data-acao="telao">{curto.texto}</span></div>
            <button role="menuitem" class="item" data-item="travar" class:gelo={$outLocked} title={$outLocked ? "O telão volta a seguir o que você manda" : "Nada muda no telão até descongelar"} tabindex="-1" on:mousedown|preventDefault on:click={congelar}><span class="it">{$outLocked ? "Descongelar" : "Congelar"}<kbd>Ctrl+L</kbd></span></button>
            <button role="menuitem" class="item" data-item={ligado ? "desligar" : "ligar"} aria-disabled={ligarDesabilitado} class:inerte={ligarDesabilitado} title={subLigar} tabindex="-1" on:mousedown|preventDefault on:click={ligarOuDesligar}
                ><span class="it">{rotuloLigar}<kbd>Ctrl+O</kbd></span>{#if ligarDesabilitado}<span class="sub motivo">{subLigar}</span>{/if}</button
            >
            <button role="menuitem" class="item" data-item="so-retorno" data-acao="modo-so-retorno" class:retorno={$soRetorno} data-ligado={$soRetorno} aria-disabled={!!motivoSoRetorno} class:inerte={!!motivoSoRetorno} title={subSoRetorno} tabindex="-1" on:mousedown|preventDefault on:click={alternarSoRetorno}
                ><span class="it">{$soRetorno ? "Desligar Só retorno" : "Só retorno"}</span>{#if motivoSoRetorno}<span class="sub motivo">{subSoRetorno}</span>{/if}</button
            >
            <button role="menuitem" class="item" data-item="limpar-tudo" aria-disabled={limparInerte} class:inerte={limparInerte} title={subLimpar} tabindex="-1" on:mousedown|preventDefault on:click={limparTudo}
                ><span class="it">Limpar tudo (preto)</span>{#if limparInerte}<span class="sub motivo">{subLimpar}</span>{/if}</button
            >
            <button role="menuitem" class="item" data-item="restaurar" aria-disabled={!podeRestaurar} class:inerte={!podeRestaurar} title={motivoRestaurar} tabindex="-1" on:mousedown|preventDefault on:click={restaurar}
                ><span class="it">Voltar o que foi limpo</span>{#if !podeRestaurar}<span class="sub motivo">{motivoRestaurar}</span>{/if}</button
            >
            {#if visuais.length}
                <hr />
                <div class="tit">Visual</div>
                {#each visuais as v (v.id)}
                    <button role="menuitemradio" aria-checked={v.id === ativo?.id} class="mi" class:h={v.id === ativo?.id} data-visual={v.id} tabindex="-1" on:mousedown|preventDefault on:click={() => trocarVisual(v.id)}>
                        <span class="marca">{v.id === ativo?.id ? "✓" : ""}</span><span class="miNome">{v.nome}</span>
                    </button>
                {/each}
                {#if nProblemas}
                    <div class="prob" data-acao="visual-problemas-menu">{nProblemas === 1 ? "1 problema" : `${nProblemas} problemas`} no Visual</div>
                    {#if fora.length}<button role="menuitem" class="mi" tabindex="-1" on:mousedown|preventDefault on:click={reaplicar}><span class="marca" />Reaplicar o Visual</button>{/if}
                {/if}
                <button role="menuitem" class="mi" data-acao="visual-editar" tabindex="-1" on:mousedown|preventDefault on:click={editarVisuais}><span class="marca" />Editar visuais…</button>
            {/if}
        </div>
    </AliancaJanelinha>
    <AliancaJanelinha cortina ancora={botao} aberto={pergunta} larguraMin={220} papel="dialog" acao="telao-pergunta" on:fechar={() => maquina.cancelar()}>
        <div class="pergunta">
            <div class="titulo">Desligar o telão?</div>
            <button class="mesmo" class:inerte={estado === "perguntando"} data-item="desligar-mesmo" aria-disabled={estado === "perguntando"} tabindex="-1" on:mousedown|preventDefault on:click={() => maquina.cliqueDesligarMesmo()}>{ROTULO_DESLIGAR_MESMO}</button>
        </div>
    </AliancaJanelinha>
</div>

<style>
    .raiz {
        position: relative;
        flex-shrink: 0;
        display: flex;
        align-items: center;
    }
    .telao {
        position: relative;
        height: 28px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 12px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-bt);
        box-shadow: var(--luz-bt-sombra);
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
    }
    .telao.pontos {
        width: 28px;
        padding: 0;
        justify-content: center;
        background: transparent;
        box-shadow: none;
        color: var(--luz-medio);
    }
    .telao.pontos:hover,
    .telao.pontos.aberto {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    .telao svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
        stroke-linecap: round;
    }
    .ponto,
    .avisoVis,
    .aviso {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--luz-mudo);
    }
    .avisoVis,
    .aviso {
        background: var(--luz-laranja);
    }
    .pontos .avisoVis,
    .pontos .aviso {
        position: absolute;
        top: 2px;
        right: 2px;
    }
    .pontos .aviso {
        top: auto;
        bottom: 2px;
    }
    .telao.congelado .ponto {
        background: var(--luz-gelo);
    }
    .telao.congelado .estado {
        color: var(--luz-gelo);
    }
    .telao.soRetorno .ponto {
        background: var(--luz-laranja);
    }
    .telao.soRetorno .estado {
        color: var(--luz-laranja);
    }
    .telao.erro .ponto {
        background: var(--luz-vermelho);
    }
    .telao.erro .estado {
        color: var(--luz-vermelho-claro);
    }
    .pop {
        width: 264px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 8px;
    }
    .pergunta {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
    }
    .tit {
        padding: 4px 12px;
        font-size: 12px;
        font-weight: 500;
        color: var(--luz-mudo);
    }
    .item {
        min-height: 32px;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: center;
        gap: 2px;
        padding: 6px 12px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .item:hover {
        background: var(--luz-hover);
    }
    .item.gelo {
        background: var(--luz-gelo-lavagem);
    }
    .item.gelo .it {
        color: var(--luz-gelo);
    }
    .item.retorno {
        background: var(--luz-laranja-lavagem);
    }
    .item.retorno .it {
        color: var(--luz-laranja);
    }
    .item.inerte {
        cursor: not-allowed;
    }
    .item.inerte .it {
        opacity: 0.5;
    }
    .item .it {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        font-size: 13px;
        font-weight: 500;
    }
    kbd {
        font: inherit;
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .item .sub {
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .item .sub.motivo {
        color: var(--luz-ambar);
    }
    .mi {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        padding: 0 12px;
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
    .miNome {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .marca {
        width: 14px;
        flex-shrink: 0;
    }
    .prob {
        padding: 4px 10px;
        font-size: 12px;
        color: var(--luz-laranja);
    }
    hr {
        border: 0;
        border-top: 1px solid var(--luz-linha);
        margin: 4px 6px;
    }
    .titulo {
        font-size: 13px;
        font-weight: 600;
    }
    .mesmo {
        height: 40px;
        border: 1px solid var(--luz-vermelho);
        border-radius: var(--luz-raio-acao);
        background: var(--luz-vermelho);
        color: var(--luz-branco);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
    }
    .mesmo.inerte {
        opacity: 0.35;
        cursor: not-allowed;
    }
</style>
