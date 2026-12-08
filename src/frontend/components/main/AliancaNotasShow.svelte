<script lang="ts">
    // Leva F (F1): as notas do show numa janelinha (o ShowNotes recolhido de baixo nao aparece mais no Mostrar). Grava como o ShowNotes:
    // `notes` do leiaute ativo, pelo `_show().layouts("active").set`. O campo e `.edit`: o teclado do telao nao age enquanto se digita.
    import { activeShow, showsCache } from "../../stores"
    import { _show } from "../helpers/shows"
    import AliancaJanelinha from "./AliancaJanelinha.svelte"
    import { previewShortcuts } from "../../utils/shortcuts"
    import { pararSpotifyNoEsc } from "../../utils/aliancaSpotifyCartao"
    import { telaAtual } from "../../utils/aliancaTela"

    export let ancora: HTMLElement | null = null
    export let aberto = false

    $: showId = $activeShow?.id && ($activeShow.type || "show") === "show" ? $activeShow.id : ""
    $: atual = showId ? $showsCache[showId] : undefined
    $: if (!atual) aberto = false
    $: guardada = (atual?.layouts?.[atual?.settings?.activeLayout || ""]?.notes as string) || ""

    let texto = ""
    let deShow = ""
    $: if (aberto && deShow !== showId) {
        texto = guardada
        deShow = showId
    }
    $: if (!aberto) deShow = ""

    // revisao A3: no Mostrar o Esc sempre limpa o telao. Com o foco no campo das notas o Preview nao age (a tecla e do campo): a janelinha
    // fecha (soltarEsc) e o Esc faz aqui o mesmo que o Preview faria
    function teclaNoCampo(e: KeyboardEvent) {
        if (e.key !== "Escape" || telaAtual() !== "mostrar") return
        gravar()
        pararSpotifyNoEsc()
        previewShortcuts.Escape()
    }

    function gravar() {
        if (!showId || texto === guardada) return
        _show(showId).layouts("active").set({ key: "notes", value: texto })
    }
</script>

<AliancaJanelinha {ancora} bind:aberto larguraMin={360} acao="notas-do-show" soltarEsc on:fechar={gravar}>
    <div class="notas">
        <div class="tit">Notas do show</div>
        <!-- svelte-ignore a11y-autofocus -->
        <textarea class="edit" data-acao="notas-campo" rows="8" placeholder="Instruções para quem opera esta música (só aparece aqui)" bind:value={texto} on:blur={gravar} on:keydown={teclaNoCampo} autofocus></textarea>
    </div>
</AliancaJanelinha>

<style>
    .notas {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
    }
    .tit {
        font-size: 12px;
        font-weight: 700;
        color: var(--luz-mudo);
    }
    textarea {
        width: 100%;
        min-height: 140px;
        resize: vertical;
        padding: 8px 10px;
        border: 0;
        border-radius: var(--luz-raio-campo);
        background: var(--luz-campo);
        box-shadow: inset 0 0 0 1px var(--luz-linha);
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        line-height: 1.4;
    }
    textarea:focus {
        outline: none;
        box-shadow: inset 0 0 0 1px var(--luz-borda-forte);
    }
</style>
