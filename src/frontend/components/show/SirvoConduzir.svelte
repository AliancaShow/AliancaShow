<script lang="ts">
    // Linha de conduzir o culto na faixa do Sirvo (F2, SHOW-DESIGN.md §13.4).
    //
    // Só aparece quando a chave CONDUZ e o projeto é o do culto seguido.
    // - "Encerrar <bloco>" fica sempre à esquerda; o tempo do bloco ao lado.
    //   Parado de "enviando" até o roteiro voltar, e todo rótulo novo nasce
    //   inerte 3 s: senão "Encerrar Louvor" vira "Encerrar Palavra" no mesmo
    //   pixel e o segundo toque é o 09/ago.
    // - "Desfazer" (30 s) fica na PONTA DIREITA, nunca no pixel do encerrar.
    // - Iniciar, encerrar e reabrir o CULTO: só segurando (SirvoSegurar).
    // - O Show pede; o Sirvo decide; o resultado chega pelo roteiro. Nada aqui
    //   muda o estado antes da resposta.
    // Texto do Sirvo só por interpolação {…}, nunca {@html}.
    // Revisão 27/nov (03#10/03#11): a regra (carência, encerrar com o bloco capturado antes do pedido, Desfazer que só some no ok,
    // tempo) mora em utils/aliancaSirvoConduzir.ts (+Logica); aqui só desenha. Quando a linha AO VIVO do bloco está no roteiro
    // (AliancaBlocoVivo), ela é a dona do Encerrar/Desfazer do bloco: esta linha não repete (um só Encerrar, um só Desfazer).
    import { onDestroy } from "svelte"
    import { dicaSegura } from "../../utils/aliancaDica"
    import { porQueNaoConduz, sirvo, sirvoAgora, sirvoRoteiro } from "../../utils/aliancaSirvo"
    import { blocosVivosNaTela, conduzirCulto, desfazerUltimo, encerrarBloco, ultimoEncerrado } from "../../utils/aliancaSirvoConduzir"
    import { carencia, desfazerVisivel, donoDosControles, estourou as estourouTxt, INERTE_MS, restanteDoBloco, segundosDoDesfazer } from "../../utils/aliancaSirvoConduzirLogica"
    import SirvoSegurar from "./SirvoSegurar.svelte"

    let agoraMs = Date.now()
    const relogio = setInterval(() => (agoraMs = Date.now()), 500)
    onDestroy(() => clearInterval(relogio))

    $: r = $sirvoRoteiro
    $: motivo = porQueNaoConduz($sirvo)
    $: semConexao = $sirvo.status !== "conectado"
    $: fase = !r ? "nada" : r.encerrado_em ? "encerrado" : !r.iniciado_em ? "antes" : r.bloco_no_ar ? "bloco" : "todos"
    $: idNoAr = r?.bloco_no_ar || null
    $: blocoNoAr = (idNoAr && r?.blocos.find((b) => b.id === idNoAr)) || null
    $: dono = donoDosControles($blocosVivosNaTela, blocoNoAr?.id || null)

    // carência: o rótulo do encerrar mudou -> inerte por 3 s
    let estadoCarencia = { visto: null as string | null, inerteAte: Date.now() + INERTE_MS }
    $: estadoCarencia = carencia(estadoCarencia, blocoNoAr?.id || null, Date.now())
    $: inerte = agoraMs < estadoCarencia.inerteAte

    const restanteAgora = (fim: string, _t: number) => restanteDoBloco(fim, sirvoAgora())
    $: tempo = blocoNoAr ? restanteAgora(blocoNoAr.fim_previsto, agoraMs) : ""
    $: estourou = estourouTxt(tempo)

    $: desfazer = dono.faixaDesfaz ? desfazerVisivel($ultimoEncerrado, agoraMs, r) : null

    function encerrar() {
        if (!blocoNoAr || inerte || motivo) return
        // o bloco que o operador VIU, capturado antes do pedido; o botão volta a ficar inerte enquanto pede
        const bloco = blocoNoAr
        estadoCarencia = { ...estadoCarencia, inerteAte: Date.now() + INERTE_MS }
        encerrarBloco(bloco)
    }

    const culto = (funcao: "show_iniciar" | "show_encerrar" | "show_reabrir") => () => {
        if (!r || motivo) return
        conduzirCulto(funcao)
    }
</script>

{#if $sirvo.podeConduzir && r && fase !== "nada"}
    <div class="linha conduzir" class:fora={semConexao}>
        {#if fase === "bloco" && blocoNoAr && dono.faixaEncerra}
            <button class="principal" tabindex="-1" disabled={!!motivo || inerte} data-title={motivo || dicaSegura(`Encerrar ${blocoNoAr.titulo} no Sirvo: o bloco seguinte entra no ar`)} on:mousedown|preventDefault on:click={encerrar}>
                Encerrar <span class="nome">{blocoNoAr.titulo}</span>
            </button>
            <span class="tempo" class:estourou>{tempo}</span>
        {:else if fase === "bloco"}
            <span class="texto">Culto em andamento</span>
        {:else if fase === "todos"}
            <span class="texto">Todos os blocos encerrados</span>
        {:else if fase === "antes"}
            <span class="texto">O culto ainda não começou</span>
        {:else}
            <span class="texto">Culto encerrado</span>
        {/if}

        <span class="espaco" />

        {#if semConexao}
            <span class="texto fraco" data-title={motivo}>Sem Sirvo: conduza pela régia</span>
        {:else if desfazer}
            <button class="fraco" tabindex="-1" disabled={!!motivo} data-title={dicaSegura(`Volta ${desfazer.titulo} para o ar`)} on:mousedown|preventDefault on:click={desfazerUltimo}>
                Desfazer · {segundosDoDesfazer(desfazer, agoraMs)}s
            </button>
        {:else if fase === "antes"}
            <SirvoSegurar rotulo="Iniciar culto" dica="Segure para iniciar o culto no Sirvo. O relógio do primeiro bloco começa a contar." desabilitado={!!motivo} on:feito={culto("show_iniciar")} />
        {:else if fase === "encerrado"}
            <SirvoSegurar rotulo="Reabrir culto" dica="Segure para reabrir o culto no Sirvo." desabilitado={!!motivo} on:feito={culto("show_reabrir")} />
        {:else}
            <SirvoSegurar rotulo="Encerrar culto" dica="Segure para encerrar o culto no Sirvo. Dá para reabrir." perigo desabilitado={!!motivo} on:feito={culto("show_encerrar")} />
        {/if}
    </div>
{/if}

<style>
    .linha {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 26px;
        min-width: 0;
        padding-inline-start: 15px;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }
    .fora {
        opacity: 0.6;
    }
    .espaco {
        flex: 1;
    }
    .texto {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        opacity: 0.7;
    }
    .tempo {
        flex: none;
        font-variant-numeric: tabular-nums;
        opacity: 0.8;
    }
    .tempo.estourou {
        color: var(--luz-vermelho-claro);
        opacity: 1;
    }

    button {
        flex: none;
        max-width: 60%;
        padding: 3px 10px;
        border: 0;
        border-radius: var(--luz-raio);
        font-family: inherit;
        font-size: 12px;
        cursor: pointer;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .principal {
        background: var(--luz-laranja-lavagem);
        color: var(--luz-laranja);
        font-weight: 600;
    }
    .principal:hover:not(:disabled) {
        box-shadow: inset 0 0 0 1px var(--luz-laranja-borda);
    }
    .fraco {
        background: var(--luz-campo);
        color: var(--luz-texto);
    }
    .fraco:hover:not(:disabled) {
        background: var(--luz-hover);
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }
</style>
