<script lang="ts">
    import { enterEDeOutroBotao } from "../../../utils/aliancaJanelaTeclasLogica"
    // AliancaShow (26/nov, "janelas nossas"): fechar o programa como pergunta curta, sem cabecalho. Mesma logica do Unsaved do FreeShow
    // (Esc/N cancela, Y ou Enter salva e sai); o Unsaved original segue intacto no fecho.
    // Leva B: "Sair sem salvar" perdeu o atalho Q (uma tecla perdia tudo desde o ultimo save); so o clique no botao. Um segundo clique
    // enquanto o primeiro ainda fecha nao conta (N1: fechar duas vezes rodava a nuvem e o CLOSE duas vezes).
    import { onDestroy, onMount } from "svelte"
    import { avisarFecharCancelado } from "../../../utils/aliancaRegistroQuedaTela"
    import { activePopup, errorHasOccurred, saved } from "../../../stores"
    import { mostrarEsperaDoFechar } from "../../../utils/aliancaSalvarLogo"
    import { closeApp, fecharParouNoTeto, save, saveComplete } from "../../../utils/save"

    let fechando = false
    // a gravacao falhou durante a espera (save.ts volta `saved` a false e reabre esta janela): os botoes voltam a valer
    $: if (!$saved) fechando = false
    const cancelar = () => activePopup.set(null)
    // leva K (registro de queda): saiu da janela sem sair (Cancelar, N, Esc, clique fora): o pedido de fechar do X deixa de valer
    onDestroy(() => {
        if (!fechando) avisarFecharCancelado()
    })
    function salvarESair() {
        if (fechando) return
        fechando = true
        if ($saved) {
            // N2: com save em voo o fechar espera ate 10 s; mostra "Fechando..." em vez de ficar parado
            mostrarEsperaDoFechar()
            saveComplete({ closeWhenFinished: true })
        } else save(true)
    }
    function sairSemSalvar() {
        if (fechando) return
        fechando = true
        closeApp()
    }

    const atalhos: Record<string, () => void> = { n: cancelar, y: salvarESair, Enter: salvarESair }
    function keydown(e: KeyboardEvent) {
        const f = atalhos[e.key]
        if (!f) return
        // Tab ate outro botao + Enter aciona aquele botao, nao "Salvar e sair"
        if (e.key === "Enter" && enterEDeOutroBotao(e.target, principal)) return
        e.preventDefault()
        f()
    }

    let principal: HTMLButtonElement
    onMount(() => principal?.focus())
</script>

<svelte:window on:keydown={keydown} />

<div class="pergunta" data-janela="sair">
    <h3>{$saved ? "Sair do AliançaShow?" : "Sair com mudanças não salvas?"}</h3>
    <p>{$saved ? "Tudo já está salvo." : "Há alterações que ainda não foram salvas."}</p>
    {#if $errorHasOccurred}<p>Houve um erro nesta sessão; por isso o programa pergunta antes de fechar.</p>{/if}
    {#if $fecharParouNoTeto && !$saved}<p>O último salvamento não respondeu em 20 segundos. As mudanças podem não estar gravadas. “Salvar e sair” tenta de novo; “Sair sem salvar” fecha sem garantia.</p>{/if}
    <div class="acoes">
        <button class="jb fantasma" data-title="Cancelar [N / Esc]" on:click={cancelar}>Cancelar</button>
        {#if !$saved}
            <button class="jb" data-title="Sair sem salvar" on:click={sairSemSalvar}>Sair sem salvar</button>
        {/if}
        <button class="jb principal" bind:this={principal} data-title="[Enter / Y]" on:click={salvarESair}>{$saved ? "Sair" : "Salvar e sair"}</button>
    </div>
</div>
