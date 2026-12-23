<script lang="ts">
    // Leva 44: o Sirvo no cabecalho do roteiro e UMA bolinha na cor do estado (antes eram a pilula do topo e o SirvoSelo, lado a lado). Fatia 4: o clique abre um popover (surgir curto, fecha por
    // clique fora ou Esc) com o culto seguido, se a chave conduz, o material e o chat, mais o texto do estado; o botao do pe leva a
    // Configuracoes na conexao (antes o clique ia direto, e so com problema). Sem chave (`sem_chave`) a pilula NAO some: fica apagada ("○ Sirvo")
    // e o popover explica e leva as Configuracoes do Sirvo. Texto do Sirvo so por interpolacao {...}, nunca {@html}.
    import { onDestroy } from "svelte"
    import { settingsTab } from "../../stores"
    import { trocarTela } from "../../utils/aliancaTela"
    import { dicaSegura } from "../../utils/aliancaDica"
    import { sirvo } from "../../utils/aliancaSirvo"
    import { calcular, quando } from "../../utils/aliancaSirvoPilulaLogica"
    import { sirvoChat } from "../../utils/aliancaSirvoChat"
    import { sirvoMaterialEstado } from "../../utils/aliancaSirvoMaterial"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import { activeProject, projects } from "../../stores"
    import { sirvoMontagem } from "../../utils/aliancaSirvoMontar"
    import { pedirDesligarSirvo } from "../show/SirvoProjetoFaixa.svelte"

    let agoraMs = Date.now()
    const relogio = setInterval(() => (agoraMs = Date.now()), 2_000)
    onDestroy(() => clearInterval(relogio))

    // F5 (v5): ha quanto tempo a limpeza do material esta adiada (laranja depois de 7 dias)
    let adiadaDesde = 0
    function lerAdiadaDesde(): number {
        try {
            const salvo = Number(localStorage.getItem("sirvoLimpezaAdiadaDesde"))
            if (salvo) return salvo
            localStorage.setItem("sirvoLimpezaAdiadaDesde", String(Date.now()))
        } catch {}
        return Date.now()
    }
    $: if (!$sirvoMaterialEstado.disco?.limpeza?.adiada) {
        adiadaDesde = 0
        try {
            localStorage.removeItem("sirvoLimpezaAdiadaDesde")
        } catch {}
    } else if (!adiadaDesde) adiadaDesde = lerAdiadaDesde()

    $: culto = $sirvo.cultos.find((c) => c.event_id === $sirvo.cultoId) || null
    $: visual = calcular($sirvo, culto, agoraMs, $sirvoMaterialEstado, adiadaDesde)

    // o que o popover conta (so leitura do estado: nada aqui escreve no Sirvo)
    $: material = (() => {
        const m = $sirvoMaterialEstado
        if (m.falhas.length) return `${m.falhas.length} ${m.falhas.length === 1 ? "arquivo falhou" : "arquivos falharam"} (o Show tenta de novo sozinho)`
        if (m.baixando || m.naFila) return `baixando ${m.lote.feitos} de ${m.lote.total}`
        if (m.habilitado === false) return "desligado nesta chave"
        return m.baixados.length ? `${m.baixados.length} ${m.baixados.length === 1 ? "arquivo baixado" : "arquivos baixados"}` : "nada para baixar"
    })()
    $: chat = !$sirvo.cultoId ? "sem culto" : $sirvoChat.ligado ? ($sirvoChat.responde ? "ligado, a chave responde" : "ligado, só leitura") : $sirvoChat.congelado ? "desligado por um admin" : "desligado"
    $: escolha = culto ? ($sirvo.escolhaManual ? "escolhido à mão" : "escolhido automaticamente") : ""

    // o popover (fecha por clique fora ou Esc; o Esc e engolido para nao limpar o telao)
    let aberto = false
    function irParaConfig() {
        aberto = false
        settingsTab.set("connection")
        trocarTela("settings", "pilula-sirvo")
    }
    let botao: HTMLElement

    // o roteiro aberto esta ligado a um culto do Sirvo? (o que o SirvoSelo dizia). Desligar pergunta na faixa do roteiro (SirvoProjetoFaixa)
    $: projeto = $activeProject ? $projects[$activeProject] : null
    $: roteiroLigado = !!projeto?.sirvo?.eventId
    $: montagem = $activeProject && $sirvoMontagem.projetoId === $activeProject && projeto?.sirvo?.eventId === $sirvoMontagem.eventId ? $sirvoMontagem : null
    $: pendente = roteiroLigado && !!montagem?.pendente
    $: problema = !!visual && (visual.tom === "laranja" || visual.tom === "vermelho")
    $: tom = !visual ? "apagado" : visual.tom === "verde" && pendente ? "laranja" : visual.tom
    function desligarRoteiro() {
        aberto = false
        pedirDesligarSirvo.set(true)
    }
</script>

<div class="sirvoRaiz" bind:this={botao}>
    <button class="sirvo {tom}" class:aberto class:problema data-acao="sirvo" data-estado={visual ? undefined : "sem_chave"} aria-haspopup="dialog" aria-expanded={aberto} aria-label={`Sirvo: ${visual ? visual.texto : "sem chave"}`} data-title={aberto ? "" : visual ? dicaSegura(`Sirvo: ${visual.texto}. ${visual.dica}`) : "Sirvo: sem chave"} tabindex="-1" on:mousedown|preventDefault on:click={() => (aberto = !aberto)}>
        <span class="ponto" />{#if problema || !visual}Sirvo{/if}
    </button>
</div>
<AliancaJanelinha cortina ancora={botao} bind:aberto larguraMin={320} acao="sirvo-pop">
    <div class="pop">
        {#if visual}
            <div class="secao">Culto do Sirvo</div>
            {#if culto}
                <div class="culto">{culto.titulo}</div>
                <div class="txt">{quando(culto.comeca_em)} · {escolha}</div>
            {:else}
                <div class="txt">Nenhum culto por perto.</div>
            {/if}
            <div class="linha">
                <span>Conduz o culto</span>
                <span class="chip" class:on={$sirvo.podeConduzir} data-acao="sirvo-conduz">{$sirvo.podeConduzir ? "sim" : "só lê"}</span>
            </div>
            <div class="txt">Material: {material}</div>
            <div class="txt">Chat: {chat}</div>
            {#if problema}<div class="txt estado" data-acao="sirvo-problema">{visual.texto}. {visual.dica}</div>{/if}
        {:else}
            <div class="culto">Sirvo desconectado</div>
            <div class="txt">Falta a chave. Sem ela não há roteiro, avisos nem chat.</div>
        {/if}
        {#if roteiroLigado}
            <div class="txt" data-acao="sirvo-roteiro">
                Este roteiro segue {montagem?.titulo ? `“${montagem.titulo}”` : "um culto do Sirvo"}{#if montagem?.blocos}, {montagem.blocos} {montagem.blocos === 1 ? "bloco" : "blocos"}{/if}{#if pendente}. Há mudança para aplicar{/if}.
            </div>
            <button class="luz-bt" data-acao="selo-sirvo" tabindex="-1" on:mousedown|preventDefault on:click={desligarRoteiro}>Desligar este roteiro do Sirvo</button>
        {/if}
        <button class="luz-bt" data-acao="sirvo-configurar" tabindex="-1" on:mousedown|preventDefault on:click={irParaConfig}>{visual ? "Abrir Conexão do Sirvo" : "Abrir Configurações do Sirvo"}</button>
    </div>
</AliancaJanelinha>

<style>
    .sirvoRaiz {
        flex-shrink: 0;
    }
    .sirvo {
        min-width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 0 8px;
        border: none;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        color: var(--luz-mudo);
    }
    .sirvo:hover,
    .sirvo.aberto {
        background: var(--luz-hover);
    }
    .ponto {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--luz-mudo);
    }
    .apagado .ponto {
        background: transparent;
        box-shadow: inset 0 0 0 1.5px var(--luz-mudo);
    }
    .verde .ponto {
        background: var(--luz-verde);
    }
    .laranja {
        color: var(--luz-laranja);
    }
    .laranja .ponto {
        background: var(--luz-laranja);
    }
    .vermelho {
        color: var(--luz-vermelho-claro);
    }
    .vermelho .ponto {
        background: var(--luz-vermelho);
    }
    .pop {
        width: 320px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 16px;
        font-size: 13px;
    }
    .secao {
        font-size: 12px;
        font-weight: 500;
        color: var(--luz-mudo);
    }
    .culto {
        font-size: 15px;
        font-weight: 650;
    }
    .linha {
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    .chip {
        padding: 2px 8px;
        border-radius: var(--luz-raio-selo);
        font-size: 12px;
        font-weight: 600;
        background: var(--luz-campo);
        color: var(--luz-mudo);
    }
    .chip.on {
        background: var(--luz-verde-lavagem);
        color: var(--luz-verde);
    }
    .estado {
        padding-top: 8px;
        border-top: 1px solid var(--luz-linha);
    }
    .txt {
        line-height: 1.4;
        color: var(--luz-medio);
    }
    .pop .luz-bt {
        justify-content: center;
    }
</style>
