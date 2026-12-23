<script lang="ts">
    // Leva 44: o topo (44 px) so tem marca com menu do app, segmentado Mostrar | Editar e relogio. Sirvo foi para o roteiro, a segunda lingua para o
    // cabecalho da musica e o telao para a coluna da direita (os servicos deles sobem em AliancaTela).
    // O segmentado e o unico gesto (com o "Editar" do botao direito) que troca Mostrar <-> Editar. Sem atalho de teclado, de proposito.
    // Mostrar e Editar passam pela porta `trocarTela` (chegar em Mostrar arma o anteparo antes de escrever).
    // Fatia 4: sem titulo nativo nem barra de menus. O topo e a area de arrastar a janela (o que e botao nao arrasta) e, no Windows, deixa
    // livre o canto direito onde o Electron desenha minimizar, maximizar e fechar (titleBarOverlay, 44 px de altura, o mesmo do topo).
    import { onMount } from "svelte"
    import { activePage, os } from "../../stores"
    import { iniciarEspelhoDaMensagem } from "../../utils/aliancaMensagemPalcoEspelho"
    import { tela, trocarTela } from "../../utils/aliancaTela"
    import { marcadoDoSegmentado } from "../../utils/aliancaSegmentadoLogica"
    import StatusIndicator from "./StatusIndicator.svelte"
    import Clock from "../system/Clock.svelte"
    import AliancaMenuApp from "./AliancaMenuApp.svelte"
    import AliancaTelaoPilula from "./AliancaTelaoPilula.svelte"

    // A2: a mensagem pro palco viva alimenta a variavel do layout de palco (sobe uma vez, com a janela principal)
    onMount(() => iniciarEspelhoDaMensagem())

    // a aba acesa e a da `tela` (a mesma regra que o teclado obedece)
    $: marcado = marcadoDoSegmentado($tela)

    function irMostrar() {
        trocarTela("show", "segmentado")
    }
    function irEditar() {
        trocarTela("edit", "segmentado")
    }
</script>

<div class="topo" class:comControles={$os.platform === "win32"} data-regiao="topo">
    <AliancaMenuApp />
    <!-- indicador de salvando/salvo: largura zero, ao lado da marca (no vazio do centro), nunca sobre o logo -->
    <div class="estado"><StatusIndicator /></div>

    <!-- a area de arrastar a janela vem ANTES dos botoes: o Windows soma as areas na ordem da pagina, e a que vem depois cobria Mostrar e Editar
         (o clique de verdade virava "arrastar a janela"; 23/dez) -->
    <span class="vao" />
    <div class="centro">
        <div class="luz-seg seg" role="tablist" aria-label="O que o centro mostra" data-acao="segmentado">
            <button role="tab" class="aba" class:on={marcado === "mostrar"} aria-selected={marcado === "mostrar"} data-aba="mostrar" tabindex="-1" on:mousedown|preventDefault on:click={irMostrar}>Mostrar</button>
            <button role="tab" class="aba" class:on={marcado === "editar"} aria-selected={marcado === "editar"} data-aba="editar" tabindex="-1" on:mousedown|preventDefault on:click={irEditar}>Editar</button>
        </div>
    </div>

    <!-- telao congelado, desligado, so retorno ou sem resposta: em Mostrar a coluna da direita diz; nas outras telas, aqui -->
    {#if $activePage !== "show"}<AliancaTelaoPilula vista="excecao" />{/if}
    <div class="relogio"><Clock style={false} seconds={false} /></div>
</div>

<style>
    .topo {
        position: relative;
        z-index: 3;
        height: 44px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 0 4px;
    }
    .topo.comControles {
        /* a medida real dos botoes nativos (varia com a versao do Windows e a escala): o que sobra do titlebar-area a direita. Sem env(): 140 px */
        /* teto de 200 px: os botoes nativos nunca passam disso; sem o teto, uma janela real mais estreita que a area desenhada empurrava o botao do telao para o meio */
        padding-right: min(200px, calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, calc(100vw - 140px))));
    }
    .topo {
        -webkit-app-region: drag;
    }
    .topo > :global(*) {
        -webkit-app-region: no-drag;
    }
    .estado {
        position: relative;
        width: 0;
        height: 0;
        align-self: center;
    }
    .centro {
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
        -webkit-app-region: drag !important;
    }
    .seg {
        -webkit-app-region: no-drag;
    }
    .seg > .aba {
        padding: 0 20px;
    }
    .vao {
        flex: 1;
        align-self: stretch;
        -webkit-app-region: drag !important;
    }
    .relogio {
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--luz-medio);
        display: flex;
    }
    .relogio :global(.clock),
    .relogio :global(*) {
        font-size: inherit;
    }
</style>
