<script lang="ts">
    // Leva 44: a coluna da direita em Mostrar ("o que a igreja ve"). UMA tela por vez (o nome abre a lista das telas), as camadas, Chamar e Recado ao
    // palco, o que esta tocando (so quando toca) e o chat, preso ao pe. A ordem e fixa e quem cede altura e o chat: nada anda debaixo do mouse. O
    // estado fora do normal (congelado, desligado, so retorno, recusa) aparece no cabecalho, no lugar vazio entre o nome e o ⋯.
    // O `Preview` antigo continua montado e escondido em AliancaTela: e ele que escuta o teclado.
    import { onDestroy, onMount } from "svelte"
    import { get } from "svelte/store"
    import { outLocked, outputDisplay, outputs, special, styles } from "../../stores"
    import { falhas } from "../../utils/aliancaFalha"
    import { RECUSA_MS, estadoDaTarja, nomeDaRecusa, recusaNova, vezesJaVistas } from "../../utils/aliancaTarjaLogica"
    import { consumirTentativa, ligarTentativas } from "../../utils/aliancaTentativa"
    import { desligarSoRetorno, soRetorno } from "../../utils/aliancaSoRetorno"
    import { ROTULO_FAIXA } from "../../utils/aliancaSoRetornoLogica"
    import { itemDesabilitado, rotuloCurtoDoTelao } from "../../utils/aliancaSaidaMenuLogica"
    import { telaQueSeVe, telaVista } from "../../utils/aliancaVerTela"
    import { saidasDasAbas } from "../../utils/aliancaTransporteLogica"
    import { getResolution } from "../helpers/output"
    import AliancaCaptura from "../output/AliancaCaptura.svelte"
    import AliancaPreviaDesenhada from "./AliancaPreviaDesenhada.svelte"
    import AliancaCamadas from "./AliancaCamadas.svelte"
    import AliancaChat from "./AliancaChat.svelte"
    import AliancaRecados from "./AliancaRecados.svelte"
    import AliancaEscolherTela from "./AliancaEscolherTela.svelte"
    import AliancaTelaoPilula, { estadoDoTelao, maquina } from "./AliancaTelaoPilula.svelte"
    import AliancaTransporte from "./AliancaTransporte.svelte"

    // saidas habilitadas; a primeira com janela e a principal ("Telao") e a que a faixa de transporte controla (`saidasHabilitadas`), as demais viram abas
    // (A1, cabine 18/nov: a saida de rede, NDI, tambem vira aba: `saidasDasAbas`)
    $: abas = saidasDasAbas($outputs, $special?.aliancaSaidaPrincipal)
    $: principal = abas.principal
    $: ids = principal ? [principal, ...abas.outras] : abas.outras
    // olhar outra tela e so olhar; ao voltar para Mostrar a coluna mostra a principal de novo (ninguem le o retorno achando que e o telao)
    telaVista.set("")
    $: vendo = telaQueSeVe($telaVista, ids, principal)
    $: resolucao = vendo ? getResolution(null, [$outputs, $styles], false, vendo) : { width: 1920, height: 1080 }
    // congelado, desligado, sem resposta...: o mesmo rotulo do ⋯, com o gesto que resolve ao lado
    $: curto = rotuloCurtoDoTelao($estadoDoTelao, $outLocked, $soRetorno)
    $: podeLigar = curto.tom === "desligado" || curto.tom === "erro"
    $: rotuloResolver = curto.tom === "congelado" ? "Descongelar" : podeLigar ? ($estadoDoTelao === "semTela" ? "Configurar" : "Ligar") : ""
    function resolver() {
        if (curto.tom === "congelado") return outLocked.set(false)
        if (!podeLigar) return
        // "Nao respondeu": le o estado de novo antes (o mesmo que abrir o ⋯ faz). Se o telao ja esta ligado nao ha o que fazer: este botao nunca desliga
        if ($estadoDoTelao === "semResposta") maquina.abrir()
        const agora = get(estadoDoTelao)
        if (agora !== "ligado" && !itemDesabilitado(agora)) maquina.cliqueNoItem()
    }
    // C3: a recusa do modo (falha `so-retorno-recusa`, que a linha de avisos nao mostra) escreve na tarja por 5 s; outra recusa nesse intervalo reinicia a conta e troca o nome
    let recusa: { nome: string; n: number } | null = null
    // achado 2 (PR #40): a tarja nasce vendo o contador de agora; recusa que ja existia (voltou de Editar) nao pisca de novo
    let vistas = vezesJaVistas(get(falhas))
    let relogio: ReturnType<typeof setTimeout> | undefined
    $: aviso = $falhas.find((f) => f.origem === "so-retorno-recusa")
    $: if (aviso && recusaNova(aviso.vezes, vistas)) {
        vistas = aviso.vezes
        // achado 1 (PR #40): o nome vem da tentativa gravada no clique (a recusa e sincrona); sem ela, so a 1a recusa da sessao tem mensagem confiavel
        recusa = { nome: nomeDaRecusa(consumirTentativa(), Date.now(), aviso.vezes, aviso.mensagem), n: vistas }
        clearTimeout(relogio)
        relogio = setTimeout(() => (recusa = null), RECUSA_MS)
    }
    $: if (!$soRetorno && recusa) {
        recusa = null
        clearTimeout(relogio)
    }
    let desligarTentativas = () => {}
    onMount(() => {
        desligarTentativas = ligarTentativas()
    })
    onDestroy(() => {
        clearTimeout(relogio)
        desligarTentativas()
    })
    $: estado = estadoDaTarja($soRetorno, !!recusa)
</script>

<div class="topo" data-acao="topo-no-ar" data-estado={estado}>
    <div class="qual"><AliancaEscolherTela {ids} {principal} {vendo} on:ver={(e) => telaVista.set(e.detail)} /></div>
    {#if estado === "recusa" || (estado !== "desligado" && curto.tom !== "congelado")}
        {#key recusa?.n ?? 0}
            <div class="tarja" class:rec={estado === "recusa"} class:vai={estado === "recusa"} role={estado === "recusa" ? "alert" : "status"} data-acao="faixa-so-retorno">
                {#if estado === "recusa"}
                    <b class="tt">Não foi ao ar:</b><span class="ts" data-acao="tarja-recusa" title={recusa?.nome}>{recusa?.nome}</span>
                {:else}
                    <b class="tt">{ROTULO_FAIXA}</b><span class="ts" data-acao="retorno-mostra">telão parado</span>
                {/if}
                <button type="button" class="tb" tabindex="-1" data-acao="desligar-so-retorno" title="Volta a mandar para o telão" on:mousedown|preventDefault on:click={desligarSoRetorno}>Desligar</button>
            </div>
        {/key}
    {:else if curto.tom !== "noAr"}
        <div class="excecao {curto.tom}" role="status" data-acao="telao-excecao">
            <span class="ponto" /><span class="ts">{curto.texto}</span>
            {#if rotuloResolver}<button type="button" class="tb" tabindex="-1" data-acao="telao-resolver" on:mousedown|preventDefault on:click={resolver}>{rotuloResolver}</button>{/if}
        </div>
    {/if}
    <AliancaTelaoPilula />
</div>

<div class="quadro">
    <div class="programa" class:ligado={$outputDisplay && vendo === principal} class:gelo={$outputDisplay && $outLocked} style="--r: {resolucao.width / resolucao.height}" data-acao="tela-principal" data-saida={vendo}>
        {#if vendo}
            <!-- cabine 6 (fatia A, D3): captura ao vivo da janela do telao, sem decodificar o video de novo; desligado = desenho com o video em miniatura (b) -->
            {#key vendo}<div class="vista"><AliancaCaptura outputId={vendo} proporcao="{resolucao.width}/{resolucao.height}"><AliancaPreviaDesenhada outputId={vendo} /></AliancaCaptura></div>{/key}
        {:else}
            <span class="vazio">Sem saída habilitada</span>
        {/if}
    </div>
</div>

<AliancaCamadas />

<AliancaRecados />

<AliancaTransporte />

<AliancaChat />

<style>
    .topo {
        flex-shrink: 0;
        height: 48px;
        margin: 0 -8px 0 0;
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .qual {
        flex: 1 1 0;
        min-width: 72px;
        display: flex;
    }
    .excecao {
        min-width: 0;
        height: 32px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 4px 0 12px;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-campo);
        font-size: 13px;
        font-weight: 600;
        box-sizing: border-box;
    }
    .excecao.congelado {
        background: var(--luz-gelo-lavagem);
        color: var(--luz-gelo);
    }
    .excecao.erro {
        background: var(--luz-vermelho-lavagem);
        color: var(--luz-vermelho-claro);
    }
    .excecao .ts {
        padding-right: 8px;
        font-weight: 600;
        opacity: 1;
    }
    .excecao .tb {
        background: var(--luz-texto);
        color: var(--luz-tinta);
    }
    .ponto {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        background: currentColor;
    }
    .tarja {
        flex: 0 1 auto;
        min-width: 0;
        height: 32px;
        padding: 0 4px 0 12px;
        border-radius: var(--luz-raio-botao);
        display: flex;
        align-items: center;
        gap: 8px;
        background: var(--luz-laranja);
        color: var(--luz-tinta);
        font-size: 13px;
        font-weight: 700;
        box-sizing: border-box;
    }
    .tt {
        flex-shrink: 0;
        font-weight: 700;
    }
    .ts {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 500;
        opacity: 0.85;
    }
    .tb {
        flex-shrink: 0;
        height: 24px;
        padding: 0 10px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-tinta);
        color: var(--luz-laranja);
        font: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
    }
    /* recusa: invertida (fundo escuro, letra e contorno laranja); pisca duas vezes em 0,9 s ao chegar */
    .tarja.rec {
        background: var(--luz-tinta);
        color: var(--luz-laranja);
        box-shadow: inset 0 0 0 2px var(--luz-laranja);
    }
    .tarja.rec .ts {
        opacity: 1;
        font-weight: 600;
    }
    .tarja.rec .tb {
        background: var(--luz-laranja);
        color: var(--luz-tinta);
    }
    .tarja.vai {
        animation: pisca 0.9s steps(1, end) 1;
    }
    @keyframes pisca {
        0%,
        40%,
        80% {
            background: var(--luz-laranja);
            color: var(--luz-tinta);
        }
        20%,
        60%,
        100% {
            background: var(--luz-tinta);
            color: var(--luz-laranja);
        }
    }
    /* o poco da tela: altura fixa (16:9 da coluna padrao), a tela com a proporcao real dentro; a moldura abraca a imagem, nao a caixa */
    .quadro {
        flex: 0 0 min(241px, 26vh); /* nunca encolhe: os botoes de baixo ficam parados quando algo comeca a tocar */
        container-type: size;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-poco);
        box-shadow: var(--luz-poco-sombra);
        overflow: hidden;
    }
    .programa {
        width: min(100cqw - 6px, (100cqh - 6px) * var(--r));
        aspect-ratio: var(--r);
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--luz-thumb);
        border-radius: 3px;
        box-shadow: 0 0 0 2px var(--luz-borda);
    }
    .programa.ligado {
        box-shadow: 0 0 0 3px var(--luz-vermelho);
    }
    .programa.gelo {
        box-shadow: 0 0 0 3px var(--luz-gelo);
    }
    .vista {
        width: 100%;
        height: 100%;
        border-radius: 3px;
        overflow: hidden;
    }
    /* Svelte 3: a previa que sai fica no DOM ate os fades dela acabarem; so a ultima aparece */
    .vista:not(:last-child) {
        display: none;
    }
    .vazio {
        font-size: 12px;
        color: var(--luz-mudo);
    }
</style>
