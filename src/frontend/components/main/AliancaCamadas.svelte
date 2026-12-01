<script lang="ts">
    // Leiaute v2, coluna No ar: a faixa de icones colada na tela (sobreposicao F3, texto F2, fundo F1, audio F4) e o Logo (F6), no lugar do
    // antigo "Limpar tudo" (leva 31, decisao do dono): preto continua pelo Esc, "." e F1-F4.
    // NAO le nem escreve o estado do Preview (autoChange/activeClear): deriva dos mesmos stores (aliancaCamadasLogica) e chama os mesmos
    // limpadores que as teclas F1-F4 de `previewShortcuts`. Respeita `outLocked`. O Logo chama o mesmo `limparParaLogo` do F6.
    import { onMount } from "svelte"
    import { clearAudio } from "../../audio/audioFading"
    import { activePage, outLocked, outputs, overlays, playingAudio, playingMetronome, timelineRecordingAction } from "../../stores"
    import { camadasDoNoAr, COR_DA_CAMADA, type IdCamada } from "../../utils/aliancaCamadasLogica"
    import { clearBackground, clearOverlays, clearSlide } from "../output/clear"
    import { isOutCleared } from "../helpers/output"
    import { spotifyState } from "../output/preview/SpotifyManager"
    import { pararSpotifyComoAudio } from "../../utils/aliancaSpotifyCartao"
    import { spotifyNaCamadaAudio } from "../../utils/aliancaSpotifyCartaoLogica"
    import { carregarLogo, limparParaLogo, logoDaIgreja } from "../../utils/aliancaLogo"
    import { estadoDoBotaoLogo, idsAtivos, soLogoNoAr } from "../../utils/aliancaLogoLogica"
    import { midiasOffline } from "../../utils/aliancaMidiaSumida"

    // D9: o Spotify e midia so de audio: tocando, acende a camada Audio; F4/Audio tambem o param (fade curto)
    $: spotifyTocando = spotifyNaCamadaAudio($activePage, $spotifyState)

    $: audioLimpo = !Object.keys($playingAudio).length && !$playingMetronome
    $: entrada = {
        fundoLimpo: isOutCleared("background", $outputs),
        textoLimpo: isOutCleared("slide", $outputs),
        // sem contar as sobreposicoes TRAVADAS (checkLocked=false): com so uma travada no ar o icone fica apagado, como o botao antigo (`lockedOverlay`)
        sobreposicaoLimpa: isOutCleared("overlays", $outputs, false),
        efeitosLimpos: isOutCleared("effects", $outputs, true),
        audioLimpo,
        travada: $outLocked,
        spotifyTocando
    }
    $: camadas = camadasDoNoAr(entrada)

    // ----- Logo (F6): a carga comeca na montagem (o operador fica sabendo de arquivo sumido ANTES do culto); o F6 nunca espera por ela
    onMount(() => void carregarLogo())
    $: caminhoDoLogo = "logo" in $logoDaIgreja ? $logoDaIgreja.logo.caminho : ""
    // aceso pela MESMA regra do clique (A5/A6): so o logo no ar, e com esta arte. Conta pura sobre $outputs (A13: sem efeito colateral no `$:`)
    $: botaoLogo = estadoDoBotaoLogo({
        travada: $outLocked,
        estado: $logoDaIgreja,
        offline: !!caminhoDoLogo && $midiasOffline.has(caminhoDoLogo),
        logoNoAr: soLogoNoAr($outputs, idsAtivos($outputs), $overlays, caminhoDoLogo)
    })

    const ICONES: Record<IdCamada | "logo", string> = {
        sobre: "M5.5 2.5h8v6h-8z M2.5 6.5v7h8",
        texto: "M3.5 3.5h9 M8 3.5v9.5",
        fundo: "M2.5 3.5h11v9h-11z M2.5 10.5l3.5-3 2.5 2 2-1.5 3 2.5",
        audio: "M6 11.5v-8l7-1.5v8 M6 11.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0 M13 10a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0",
        logo: "M2.5 3.5h11v9h-11z M8 5.6l.8 1.7 1.9.2-1.4 1.3.4 1.9L8 9.8l-1.7.9.4-1.9-1.4-1.3 1.9-.2z"
    }

    function limpar(id: IdCamada) {
        if ($outLocked) return
        if (id === "fundo") {
            clearBackground()
            timelineRecordingAction.set({ id: "clear_background" })
        } else if (id === "texto") {
            clearSlide()
            timelineRecordingAction.set({ id: "clear_slide" })
        } else if (id === "sobre") {
            // `clearOverlays` MANTEM as sobreposicoes travadas e passa por `destinoRecusaTecla()`, como o botao de antes
            clearOverlays()
            timelineRecordingAction.set({ id: "clear_overlays" })
        } else {
            clearAudio("", { clearPlaylist: true, clearMicrophones: true, commonClear: true })
            timelineRecordingAction.set({ id: "clear_audio" })
            pararSpotifyComoAudio()
        }
    }
</script>

<div class="faixa" data-acao="camadas">
    {#each camadas as c (c.id)}
        <button class="ic" class:limpo={!c.noAr} style="--cor: {COR_DA_CAMADA[c.id]}" disabled={c.desabilitada} aria-label={c.rotulo} data-title={c.rotulo} data-camada={c.id} tabindex="-1" on:mousedown|preventDefault on:click={() => limpar(c.id)}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONES[c.id]} /></svg>
        </button>
    {/each}
    <button class="ic logo" class:aceso={botaoLogo.aceso} class:pendente={botaoLogo.marca === "pendente"} class:problema={botaoLogo.marca === "problema"} disabled={botaoLogo.desabilitada} aria-label={botaoLogo.rotulo} data-title={botaoLogo.rotulo} data-camada="logo" data-marca={botaoLogo.marca} data-aceso={botaoLogo.aceso ? "1" : "0"} tabindex="-1" on:mousedown|preventDefault on:click={() => limparParaLogo()}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONES.logo} /></svg>
        {#if botaoLogo.marca === "problema"}
            <svg class="x" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8 M12 4l-8 8" /></svg>
        {/if}
    </button>
</div>

<style>
    .faixa {
        width: 30px;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
        user-select: none;
        -webkit-touch-callout: none;
    }
    .ic {
        position: relative;
        flex: 1 1 0;
        min-height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border-radius: 5px;
        cursor: pointer;
        overflow: hidden;
        border: 1px solid var(--luz-borda);
        background: var(--luz-campo);
        color: var(--cor);
    }
    .ic.limpo {
        border-color: var(--luz-linha);
        color: rgba(248, 248, 240, 0.2);
    }
    .ic:disabled {
        cursor: default;
    }
    /* Logo (F6): so tokens --luz-* (cores e raio) */
    .logo {
        margin-top: 4px;
        border-radius: var(--luz-raio-thumb);
        border-color: var(--luz-gelo);
        color: var(--luz-gelo);
    }
    .logo.aceso {
        background: var(--luz-gelo-lavagem);
    }
    .logo.pendente {
        border-style: dashed;
        border-color: var(--luz-linha);
        color: var(--luz-mudo);
    }
    .logo.problema {
        border-color: var(--luz-laranja);
        color: var(--luz-laranja);
    }
    .logo:disabled {
        border-style: solid;
        border-color: var(--luz-linha);
        color: var(--luz-fraco);
    }
    .logo .x {
        position: absolute;
        inset: 0;
        margin: auto;
    }
    svg {
        position: relative;
    }
</style>
