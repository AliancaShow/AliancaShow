<script lang="ts">
    import { gavetaNaoToca } from "../../../utils/aliancaGavetaToque"
    import { soRetornoLigado } from "../../../utils/aliancaSoRetorno"
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { outLocked, outputs } from "../../../stores"
    import { getFirstActiveOutput, setOutput } from "../../helpers/output"
    import { clearBackground } from "../../output/clear"
    import Card from "../Card.svelte"
    import { tocavel } from "../tocavel"
    import Capture from "./Capture.svelte"
    import { avisar } from "../../../utils/aliancaAvisos"
    import { pedirCabine } from "../../../utils/aliancaCabine"
    import { TEXTO_CABINE_DESCONHECIDA } from "../../../utils/aliancaSaidasLogica"

    // leva J (TELAS): a tela da CABINE (onde esta o AliancaShow) vem marcada pelo processo principal (getScreens -> cabine) e e RECUSADA aqui:
    // no telao ela mostraria a si mesma sem fim (a previa dentro da previa). Revisao:
    //   - M4: o clique no cartao, o ▶ e o "Mostrar agora" (que clica no ▶) dizem o porque na linha de avisos; nunca recusa calada;
    //   - B11: o cartao da cabine NAO captura a tela ao vivo (era uma previa dentro da previa na propria cabine): cartao parado, marcado;
    //   - B3: a cabine e lida de novo no clique (a janela principal pode ter mudado de monitor com a gaveta aberta).
    const TEXTO_CABINE = "Esta é a tela do AliançaShow (a cabine): no telão ela mostraria a si mesma sem fim. Escolha outra tela."
    let screens: { name: string; id: string; display_id?: string; cabine?: boolean }[] = []
    export let streams: MediaStream[]

    onMount(async () => {
        screens = (await requestMain(Main.GET_SCREENS)) || []
    })

    $: currentOutput = getFirstActiveOutput($outputs)

    /** a cabine agora: remarca os cartoes; devolve o texto da recusa para `screen`, ou null */
    async function recusaAgora(screen: { display_id?: string }): Promise<string | null> {
        const c = await pedirCabine()
        if (!c || c.cabine === null) return TEXTO_CABINE_DESCONHECIDA
        screens = screens.map((s) => ({ ...s, cabine: !!s.display_id && String(s.display_id) === String(c.cabine) }))
        return screen.display_id && String(screen.display_id) === String(c.cabine) ? TEXTO_CABINE : null
    }

    // o clique so seleciona; o ▶ (e o "Mostrar agora" do botao direito) manda a tela ao fundo da saida (revisao da fatia 6, achado 4)
    async function tocar(screen: { id: string; display_id?: string; cabine?: boolean }) {
        if (screen.cabine) return avisar(TEXTO_CABINE, "aviso", "tela-cabine")
        // a guarda da gaveta vale no instante do gesto (antes de esperar a resposta da cabine)
        if (gavetaNaoToca() || $outLocked) return
        const recusa = await recusaAgora(screen)
        if (recusa) return avisar(recusa, "aviso", "tela-cabine")
        if (!soRetornoLigado() && currentOutput?.out?.background?.id === screen.id) clearBackground()
        else setOutput("background", { id: screen.id, type: "screen" })
    }
</script>

{#each screens as screen (screen.id)}
    {#if screen.cabine}
        <!-- a cabine: cartao parado (sem captura), sem arrasto; clique, ▶ e "Mostrar agora" explicam na linha de avisos -->
        <div style="display: contents;" data-cabine="sim" use:tocavel={{ aoTocar: () => tocar(screen), titulo: "Tela do AliançaShow: não vai ao telão" }}>
            <Card class="context #screen_card" label={screen.name + " · cabine (AliançaShow)"} title={TEXTO_CABINE} icon="screen" on:click={() => tocar(screen)}>
                <div class="cabine" title={TEXTO_CABINE}>Tela do AliançaShow<br />não vai ao telão</div>
            </Card>
        </div>
    {:else}
        <div style="display: contents;" use:tocavel={{ aoTocar: () => tocar(screen), titulo: "Mandar a tela ao ar" }}>
            <Capture bind:streams {screen} />
        </div>
    {/if}
{/each}

<style>
    .cabine {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        color: var(--luz-mudo);
        border: 1px dashed var(--luz-mudo);
        border-radius: var(--luz-raio);
    }
</style>
