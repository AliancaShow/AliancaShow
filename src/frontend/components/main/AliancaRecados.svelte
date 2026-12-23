<script lang="ts">
    // Leva 44: Chamar (telao) e Recado ao palco (retorno) sao dois botoes; cada um abre a sua janelinha. As duas ficam MONTADAS mesmo fechadas (texto
    // digitado, chamada escolhida, vigia do NO AR). O que esta no ar toma o lugar do proprio botao, com o tempo e Tirar/Limpar: nada entra nem sai da
    // coluna. Clicar no nome abre a janelinha.
    import { onDestroy } from "svelte"
    import { overlays } from "../../stores"
    import { chamadaNoAr, tirarChamada } from "../../utils/aliancaChamadas"
    import { limparMensagemPalco } from "../../utils/aliancaMensagemPalco"
    import { mensagemViva } from "../../utils/aliancaMensagemPalcoLogica"
    import { mensagemDaCaixa } from "../../utils/aliancaMensagemPalcoVista"
    import { pilulasDosRecados, type AbaRecados } from "../../utils/aliancaRecadosLogica"
    import { sirvoAgora } from "../../utils/aliancaSirvo"
    import AliancaChamadas from "./AliancaChamadas.svelte"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import AliancaMensagemPalco from "./AliancaMensagemPalco.svelte"

    const BOTOES: { tipo: AbaRecados; rotulo: string; dica: string }[] = [
        { tipo: "chamadas", rotulo: "Chamar", dica: "Chamada no telão (Kids, estacionamento...)" },
        { tipo: "palco", rotulo: "Recado ao palco", dica: "Aparece só no monitor de retorno" }
    ]
    let aberta: AbaRecados | "" = ""
    let botoes: Record<string, HTMLElement> = {}
    const alternar = (t: AbaRecados) => (aberta = aberta === t ? "" : t)
    const fechou = (t: AbaRecados) => aberta === t && (aberta = "")

    // dois relogios: a chamada conta no relogio do PC; a mensagem do palco no do Sirvo (sirvoAgora). A pilula do palco vem para o do PC.
    let agora = Date.now()
    let agoraSirvo = sirvoAgora()
    const relogio = setInterval(() => {
        agora = Date.now()
        agoraSirvo = sirvoAgora()
    }, 500)
    onDestroy(() => clearInterval(relogio))

    $: palco = mensagemViva($mensagemDaCaixa, agoraSirvo)
    $: palcoNoPc = palco ? { texto: palco.texto, ateMs: palco.ateMs - agoraSirvo + agora } : null
    $: pilulas = pilulasDosRecados({ palco: palcoNoPc, chamada: $chamadaNoAr, nomeChamada: $chamadaNoAr ? ($overlays as any)[$chamadaNoAr.id]?.name : "", agoraMs: agora })

    let limpando = false
    async function agir(tipo: AbaRecados) {
        if (tipo === "chamadas") return $chamadaNoAr && tirarChamada($chamadaNoAr.id)
        if (limpando) return
        limpando = true
        await limparMensagemPalco()
        limpando = false
    }
</script>

<div class="recados" data-acao="recados">
    {#each BOTOES as b (b.tipo)}
        {@const p = pilulas.find((x) => x.tipo === b.tipo)}
        <div class="lugar" bind:this={botoes[b.tipo]}>
            {#if p}
                <span class="pilula" data-acao="pilula-{p.tipo}" title={p.titulo}>
                    <button type="button" class="nome" data-atravessa tabindex="-1" on:mousedown|preventDefault on:click={() => alternar(b.tipo)}
                        ><span class="n">{p.rotulo}</span>{#if p.tempo}<span class="tempo">{p.tempo}</span>{/if}</button
                    >
                    <button type="button" class="agir" data-atravessa tabindex="-1" data-acao="pilula-{p.tipo}-tirar" on:mousedown|preventDefault on:click={() => agir(p.tipo)}>{p.tipo === "palco" ? "Limpar" : "Tirar"}</button>
                </span>
            {:else}
                <button type="button" class="luz-bt abrir" data-atravessa class:on={aberta === b.tipo} tabindex="-1" data-acao="abrir-{b.tipo}" aria-haspopup="dialog" aria-expanded={aberta === b.tipo} data-title={aberta === b.tipo ? "" : b.dica} on:mousedown|preventDefault on:click={() => alternar(b.tipo)}>{b.rotulo}</button>
            {/if}
        </div>
    {/each}
</div>

<AliancaJanelinha cortina ancora={botoes.chamadas} aberto={aberta === "chamadas"} alinhar="esquerda" larguraMin={360} manterMontado acao="janela-chamadas" on:fechar={() => fechou("chamadas")}>
    <div class="dentro"><AliancaChamadas semTitulo on:foi={() => fechou("chamadas")} /></div>
</AliancaJanelinha>
<AliancaJanelinha cortina ancora={botoes.palco} aberto={aberta === "palco"} alinhar="direita" larguraMin={360} manterMontado acao="janela-palco" on:fechar={() => fechou("palco")}>
    <div class="dentro"><AliancaMensagemPalco semTitulo /></div>
</AliancaJanelinha>

<style>
    .recados {
        flex-shrink: 0;
        display: flex;
        gap: 8px;
    }
    .lugar {
        flex: 1 1 0;
        min-width: 0;
        height: 36px;
        display: flex;
    }
    .abrir {
        flex: 1;
        min-width: 0;
        height: 36px;
        justify-content: center;
    }
    .dentro {
        width: 360px;
        box-sizing: border-box;
        padding: 16px;
    }
    .pilula {
        flex: 1;
        min-width: 0;
        height: 36px;
        display: flex;
        align-items: center;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-vermelho);
        color: var(--luz-branco);
        font-size: 13px;
        font-weight: 600;
        overflow: hidden;
    }
    .pilula button {
        height: 100%;
        border: none;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
        white-space: nowrap;
    }
    .nome {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 12px;
    }
    .n {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .tempo {
        font-variant-numeric: tabular-nums;
    }
    .agir {
        padding: 0 12px;
        box-shadow: -1px 0 0 rgba(0, 0, 0, 0.25);
    }
    .agir:hover,
    .nome:hover {
        background: rgba(0, 0, 0, 0.15);
    }
</style>
