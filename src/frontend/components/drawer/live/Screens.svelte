<script lang="ts">
    import { gavetaNaoToca } from "../../../utils/aliancaGavetaToque"
    import { soRetornoLigado } from "../../../utils/aliancaSoRetorno"
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { outLocked, outputs } from "../../../stores"
    import { getFirstActiveOutput, setOutput } from "../../helpers/output"
    import { clearBackground } from "../../output/clear"
    import { tocavel } from "../tocavel"
    import Capture from "./Capture.svelte"
    import { avisar } from "../../../utils/aliancaAvisos"

    // leva J (TELAS): a tela da CABINE (onde esta o AliancaShow) vem marcada pelo processo principal (getScreens -> cabine) e e RECUSADA aqui:
    // no telao ela mostraria a si mesma sem fim (a previa dentro da previa). Vale para o clique no ▶, o "Mostrar agora" e o arrasto.
    const TEXTO_CABINE = "Esta é a tela do AliançaShow (a cabine): no telão ela mostraria a si mesma sem fim. Escolha outra tela."
    let screens: { name: string; id: string; cabine?: boolean }[] = []
    export let streams: MediaStream[]

    onMount(async () => {
        screens = (await requestMain(Main.GET_SCREENS)) || []
    })

    $: currentOutput = getFirstActiveOutput($outputs)

    // o clique so seleciona; o ▶ (e o "Mostrar agora" do botao direito) manda a tela ao fundo da saida (revisao da fatia 6, achado 4)
    function tocar(screen: { id: string; cabine?: boolean }) {
        if (screen.cabine) return avisar(TEXTO_CABINE, "aviso", "tela-cabine")
        if (gavetaNaoToca() || $outLocked) return
        if (!soRetornoLigado() && currentOutput?.out?.background?.id === screen.id) clearBackground()
        else setOutput("background", { id: screen.id, type: "screen" })
    }
</script>

{#each screens as screen}
    {#if screen.cabine}
        <!-- a cabine: sem ▶, sem arrasto; o clique/"Mostrar agora" explica -->
        <div
            style="display: contents;"
            data-cabine="sim"
            use:tocavel={{ aoTocar: () => tocar(screen), titulo: "Tela do AliançaShow: não vai ao telão", desligado: true }}
            on:dragstart|capture={(e) => {
                e.preventDefault()
                e.stopPropagation()
                tocar(screen)
            }}
        >
            <Capture bind:streams screen={{ ...screen, name: screen.name + " · cabine (AliançaShow)" }} />
        </div>
    {:else}
        <div style="display: contents;" use:tocavel={{ aoTocar: () => tocar(screen), titulo: "Mandar a tela ao ar" }}>
            <Capture bind:streams {screen} />
        </div>
    {/if}
{/each}
