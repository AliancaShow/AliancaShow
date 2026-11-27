<script lang="ts">
    // Leiaute v2, roteiro: a linha do BLOCO AO VIVO (bolinha, nome, regressivo, botao do relogio) e o popover do tempo do bloco:
    // -5 / -1 / +1 / +5 minutos, "Segure pra encerrar o bloco" (inerte 3 s, gesto continuo) e o Desfazer de 30 s depois de encerrar.
    // A regra (encerrar, desfazer, tempo) mora em utils/aliancaSirvoConduzir.ts (+Logica): aqui so desenha. O Show pede, o Sirvo decide, o
    // resultado chega pelo roteiro. Esta linha e a dona do Encerrar/Desfazer do bloco no ar: a faixa (SirvoConduzir) nao repete. Sem chave que
    // conduz, so o nome e o regressivo aparecem (o botao some). Texto do Sirvo so por interpolacao {...}, nunca {@html}.
    import { onDestroy } from "svelte"
    import { escFechou } from "../../utils/aliancaToque"
    import { porQueNaoConduz, sirvo, sirvoAgora, sirvoRoteiro } from "../../utils/aliancaSirvo"
    import { ajustarDuracao, blocosVivosNaTela, desfazerUltimo, encerrarBloco, registrarBlocoVivo, ultimoEncerrado } from "../../utils/aliancaSirvoConduzir"
    import { desfazerVisivel, estourou as estourouTxt, restanteDoBloco } from "../../utils/aliancaSirvoConduzirLogica"
    import SirvoSegurar from "../show/SirvoSegurar.svelte"

    export let blocoId: string
    export let nome = ""

    let agoraMs = Date.now()
    const relogio = setInterval(() => (agoraMs = Date.now()), 500)
    onDestroy(() => clearInterval(relogio))

    // a linha viva no roteiro e a dona do Encerrar/Desfazer do bloco: a faixa (SirvoConduzir) nao repete (aliancaSirvoConduzir.ts)
    let soltar = registrarBlocoVivo(blocoId)
    let registrado = blocoId
    $: if (blocoId !== registrado) {
        soltar()
        soltar = registrarBlocoVivo(blocoId)
        registrado = blocoId
    }
    onDestroy(() => soltar())

    $: r = $sirvoRoteiro
    $: motivo = porQueNaoConduz($sirvo)
    $: bloco = r?.blocos.find((b) => b.id === blocoId) || null
    const restanteAgora = (fim: string, _t: number) => restanteDoBloco(fim, sirvoAgora())
    $: restante = bloco ? restanteAgora(bloco.fim_previsto, agoraMs) : ""
    $: estourou = estourouTxt(restante)
    // um so Desfazer na tela: o da primeira linha viva registrada
    $: mostraDesfazer = $blocosVivosNaTela[0] === blocoId
    $: desfazer = mostraDesfazer ? desfazerVisivel($ultimoEncerrado, agoraMs, r) : null
    $: pode = !!r && !!bloco && !motivo && $sirvo.podeConduzir

    let aberto = false
    let botao: HTMLElement
    let pos = { x: 0, y: 0 }
    function alternar(e: MouseEvent) {
        e.stopPropagation()
        if (!aberto) {
            const rect = botao.getBoundingClientRect()
            pos = { x: Math.max(8, Math.min(rect.left - 8, window.innerWidth - 300)), y: rect.bottom + 6 }
        }
        aberto = !aberto
    }
    function fora(e: MouseEvent) {
        if (aberto && !(e.target as HTMLElement).closest?.("[data-bloco-pop], [data-acao='tempo-bloco']")) aberto = false
    }
    function tecla(e: KeyboardEvent) {
        if (aberto && e.key === "Escape") {
            e.preventDefault()
            e.stopImmediatePropagation()
            escFechou()
            aberto = false
        }
    }
    if (typeof window !== "undefined") window.addEventListener("keydown", tecla, true)
    onDestroy(() => typeof window !== "undefined" && window.removeEventListener("keydown", tecla, true))

    function ajustar(delta: number) {
        if (!pode || !bloco) return
        ajustarDuracao(blocoId, bloco.duracao_min, delta)
    }
    async function encerrar() {
        if (!pode || !bloco) return
        // o bloco que o operador VIU, capturado antes do pedido (nunca relido depois do await)
        if (await encerrarBloco(bloco)) aberto = false
    }
</script>

<svelte:window on:mousedown={fora} />

<div class="vivo" data-acao="bloco-vivo">
    <span class="ponto" />
    <span class="nome">{nome}</span>
    <span class="restante" class:estourou>{restante}</span>
    {#if $sirvo.podeConduzir}
        <button bind:this={botao} class="relogio" class:on={aberto} data-acao="tempo-bloco" aria-label="Tempo do bloco: mais, menos ou encerrar" data-title="Tempo do bloco" tabindex="-1" on:mousedown|preventDefault on:click={alternar}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8.5" r="5.5" /><path d="M8 5.5v3l2 1.5" /><path d="M6.5 1.5h3" /></svg>
        </button>
    {/if}
</div>

{#if aberto && bloco}
    <div class="pop" data-bloco-pop style="left: {pos.x}px; top: {pos.y}px" role="dialog" aria-label="Tempo do bloco">
        <div class="tit">{nome}</div>
        <div class="linha">
            {#each [-5, -1, 1, 5] as d (d)}
                <button class="passo" disabled={!pode} tabindex="-1" on:mousedown|preventDefault on:click={() => ajustar(d)}>{d > 0 ? "+" : "−"}{Math.abs(d)}</button>
            {/each}
        </div>
        <div class="dur">{bloco.duracao_min} min no plano</div>
        <SirvoSegurar rotulo="Segure pra encerrar o bloco" dica="Encerrar {nome} no Sirvo: o bloco seguinte entra no ar" desabilitado={!pode} perigo on:feito={encerrar} />
    </div>
{/if}

{#if desfazer}
    <div class="desfazer">
        <span>{desfazer.titulo} encerrado.</span>
        <button class="refaz" tabindex="-1" on:mousedown|preventDefault disabled={!!motivo} data-title={motivo} on:click={desfazerUltimo}>Desfazer</button>
    </div>
{/if}

<style>
    .vivo {
        margin-top: 4px;
        height: 32px;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 0 0 8px;
    }
    .ponto {
        width: 6px;
        height: 6px;
        border-radius: 3px;
        background: var(--luz-vermelho);
        flex-shrink: 0;
    }
    .nome {
        font-size: 12px;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .restante {
        margin-left: auto;
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--luz-vermelho);
    }
    .restante.estourou {
        color: var(--luz-vermelho-claro);
    }
    .relogio {
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 1px solid var(--luz-linha);
        border-radius: 6px;
        background: var(--luz-campo);
        cursor: pointer;
        color: rgba(248, 248, 240, 0.7);
    }
    .relogio.on {
        border-color: var(--luz-vermelho);
        background: var(--luz-vermelho-lavagem);
        color: var(--luz-vermelho-claro);
    }
    .pop {
        position: fixed;
        z-index: 50;
        width: 280px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;
        box-sizing: border-box;
        background: var(--luz-pop);
        border: 1px solid var(--luz-borda);
        border-radius: 12px;
        box-shadow: inset 0 0 0 1px var(--luz-borda), var(--luz-sombra-pop);
        transform-origin: top left;
        animation: luz-surgir 140ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .tit {
        font-size: 13px;
        font-weight: 600;
    }
    .linha {
        display: flex;
        gap: 6px;
    }
    .passo {
        flex: 1;
        height: 36px;
        border: 1px solid var(--luz-borda);
        border-radius: 8px;
        background: var(--luz-campo);
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-texto);
        cursor: pointer;
    }
    .passo:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }
    .dur {
        font-size: 11px;
        color: var(--luz-mudo);
    }
    .desfazer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 4px 8px;
        font-size: 12px;
        color: var(--luz-mudo);
    }
    .refaz:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }
    .refaz {
        border: 1px solid var(--luz-borda);
        border-radius: 6px;
        background: var(--luz-campo);
        font: inherit;
        font-size: 12px;
        color: var(--luz-texto);
        cursor: pointer;
    }
</style>
