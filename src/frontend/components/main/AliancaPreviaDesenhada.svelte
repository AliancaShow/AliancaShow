<script lang="ts">
    // Cabine 6, fatia A (opcao b): a previa DESENHADA (Output mirror, como antes da captura) para quando a saida esta desligada ou nao tem
    // janela visivel. Liga o contexto `previaSemVideo`: dentro dela todo video (fundo e item de video do slide) vira a miniatura parada.
    // So a janela principal monta este componente.
    // Leva 44: a previa e montada A PARTE, sem a marcacao do Svelte. Ela traz os fades do telao, e quem a fechava (a pagina, o Mostrar) esperava esses
    // fades acabarem; um fade cortado no meio nunca avisa que acabou, e a pagina fechada seguia viva: engolia o Esc (o telao nao limpava mais) e
    // aparecia por dentro da tela seguinte ("mostrar-dentro-do-editar"). Montada assim, sai na hora com quem a contem.
    import { getAllContexts, onDestroy, onMount } from "svelte"
    import { ligarPreviaSemVideo } from "../../utils/aliancaPreviaSemVideo"
    import PreviewOutput from "../output/preview/PreviewOutput.svelte"

    export let outputId: string
    ligarPreviaSemVideo()
    const contexto = getAllContexts()

    let lugar: HTMLDivElement
    let previa: PreviewOutput | null = null
    $: previa?.$set({ outputId })
    onMount(() => {
        previa = new PreviewOutput({ target: lugar, props: { outputId }, context: contexto as any })
    })
    onDestroy(() => {
        previa?.$destroy()
        previa = null
    })
</script>

<div class="lugar" bind:this={lugar}></div>

<style>
    .lugar {
        display: contents;
    }
</style>
