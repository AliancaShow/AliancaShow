<script lang="ts">
    // Leva 44: mantem em dia a maquina do telao (AliancaTelaoPilula.svelte) em TODA tela, sem markup. Antes isto vivia no botao do topo; com o botao
    // so em Mostrar, o Ctrl+O em Editar deixaria o "So retorno" ligado e um telao que nao respondeu ficaria calado.
    import { onDestroy } from "svelte"
    import { get } from "svelte/store"
    import { activePage, drawSettings, drawTool, outputDisplay, outputState, outputs, paintCache } from "../../stores"
    import { avisar, resolverAviso } from "../../utils/aliancaAvisos"
    import { telaoVisivel } from "../../utils/aliancaSaidaMenuLogica"
    import { desligarSoRetorno, soRetorno } from "../../utils/aliancaSoRetorno"
    import { tela } from "../../utils/aliancaTela"
    import { estadoDoTelao, maquina, telaoNoArDesde } from "./AliancaTelaoPilula.svelte"

    const CHAVE_SEM_RESPOSTA = "telao-sem-resposta"
    $: ($outputDisplay, $outputs, $drawTool, $drawSettings, $paintCache, $activePage, $tela, maquina.mundoMudou())
    onDestroy(() => maquina.destruir())

    $: telaoNoArDesde.set($outputDisplay ? get(telaoNoArDesde) || Date.now() : 0)

    // o telao que nao liga nao abre janela por cima do culto: a linha de avisos guarda o motivo ate o estado sair de semResposta
    $: if ($estadoDoTelao === "semResposta") avisar("O telão não respondeu ao ligar. Confira a tela de saída e tente de novo.", "erro", CHAVE_SEM_RESPOSTA)
    else resolverAviso(CHAVE_SEM_RESPOSTA)

    // desligar o telao (pelo menu ou pelo Ctrl+O) desliga o "So retorno" junto. So o TELAO conta: `outputDisplay` soma todas as saidas (o retorno
    // incluido), por isso telaoVisivel. E so a PASSAGEM de ligado para desligado (nunca um telao que ja estava desligado quando o modo ligou)
    $: telaoNoAr = !!$outputDisplay || telaoVisivel($outputs as any, $outputState) === true
    let telaoAntes: boolean | null = null
    $: aoMudarTelao(telaoNoAr)
    function aoMudarTelao(agora: boolean) {
        if (telaoAntes === true && !agora && get(soRetorno)) desligarSoRetorno()
        telaoAntes = agora
    }
</script>
