<script lang="ts">
    // AliancaShow (26/nov, "janelas nossas"): escolher o monitor de uma saida em cartoes "2 · DELL U2415 · 1920×1080 · Painel LED ✓",
    // no lugar do mapa de retangulos do FreeShow (settings/Screens.svelte, fecho). Mesma logica: GET_DISPLAYS, trocar bounds/screen,
    // ligar a saida, UPDATE_BOUNDS, travar, identificar. Recorte e mesclagem ficam no "Avancado", que desenha o miolo antigo.
    import { onMount } from "svelte"
    import { OUTPUT } from "../../../../types/Channels"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { activePopup, currentOutputSettings, outputs, popupData } from "../../../stores"
    import { send } from "../../../utils/request"
    import { pedirCabine } from "../../../utils/aliancaCabine"
    import { recusaDaCabine, TEXTO_CABINE_DESCONHECIDA } from "../../../utils/aliancaSaidasLogica"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import { toggleOutputs } from "../../helpers/output"
    import Screens from "../../settings/Screens.svelte"

    // leva J (revisao B2): o ramo "error.display" saiu: o processo principal nao manda mais esse alerta (o toggle nunca esconde pela cabine)
    const ativar = !!$popupData.activateOutput
    popupData.set({})
    // leva J (TELAS, B2 da 2a critica): "Valores manuais" (o botao daqui e o do Avancado, Screens.svelte) recebe a recusa da cabine pelo
    // popupData, que nao e limpo ao trocar de popup. Sem ela, ChangeOutputValues recusa alto (saida com janela). Revisao B3: le a cabine DE NOVO
    // a cada pedido (o popup pode estar aberto quando a principal muda de monitor, e esta janela ja pode ter fechado).
    popupData.set({ recusarCabine: async (s: any, bounds: { x: number; y: number; width: number; height: number }) => {
        const c = await pedirCabine()
        if (!c || c.cabine === null) return TEXTO_CABINE_DESCONHECIDA
        return recusaDaCabine(s || {}, { bounds }, c.telas as any, c.cabine)
    } })

    $: lista = sortByName(keysToID($outputs))
    $: if (lista.length && (!$currentOutputSettings || !$outputs[$currentOutputSettings])) currentOutputSettings.set(lista[0].id)
    $: saidaId = $currentOutputSettings || ""
    $: saida = ($outputs[saidaId] || {}) as any
    $: travada = !!saida.boundsLocked || !!saida.forcedResolution

    type Monitor = { id: number; label?: string; internal?: boolean; bounds: { x: number; y: number; width: number; height: number } }
    let monitores: Monitor[] = []
    let carregando = true
    /** leva J: a cabine vem do processo principal; null = nao sei (sem resposta: falha alta ja dada) = o gesto e recusado com texto */
    let cabineId: string | null = null
    let recusa = ""
    /** revisao B3: a cabine e as telas lidas de novo no clique (nao so ao abrir) */
    async function lerCabine() {
        const c = await pedirCabine()
        cabineId = c ? c.cabine : null
        const d: Monitor[] = ((c?.telas as Monitor[]) || (await requestMain(Main.GET_DISPLAYS)) || []) as Monitor[]
        monitores = d.sort((a, b) => a.bounds.x - b.bounds.x).sort((a, b) => Number(!!b.internal) - Number(!!a.internal))
    }
    onMount(async () => {
        await lerCabine()
        carregando = false
    })

    const mesmo = (a: any, b: any) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
    // saida sem "screen" gravado: acha pelo retangulo (igual ao Screens)
    // leva J (M1): abrir o popup nunca grava `screen` = cabine (nem quando nao se sabe a cabine)
    $: if (saidaId && !saida.screen && monitores.length) {
        const m = monitores.find((a) => mesmo(a.bounds, saida.bounds))
        if (m && !recusaDaCabine(saida, { monitorId: m.id }, monitores, cabineId)) outputs.update((a: any) => ((a[saidaId].screen = m.id.toString()), a))
    }
    $: escolhido = saida.screen ? String(saida.screen) : monitores.find((a) => mesmo(a.bounds, saida.bounds))?.id?.toString() || ""

    // quem mais usa cada monitor (as outras saidas ligadas)
    function usadoPor(m: Monitor, _o: any): string[] {
        return lista.filter((o: any) => o.id !== saidaId && o.enabled && !o.stageOutput && !o.ndi && (String(o.screen || "") === m.id.toString() || mesmo(o.bounds, m.bounds))).map((o: any) => o.name)
    }

    const ehCabine = (m: Monitor, _c: string | null) => cabineId !== null && String(m.id) === cabineId
    /** o Avancado (Screens.svelte) pergunta antes de gravar; a cabine e lida de novo (revisao B3) */
    const recusarTela = async (tela: Monitor) => {
        await lerCabine()
        return recusaDaCabine(saida, { monitorId: tela.id }, monitores, cabineId)
    }

    async function escolher(m: Monitor) {
        if (travada || !saidaId) return
        // leva J: a cabine e recusada ANTES de gravar, com o motivo na tela; revisao B3: a cabine lida de novo no clique
        await lerCabine()
        recusa = recusaDaCabine(saida, { monitorId: m.id }, monitores, cabineId) || ""
        if (recusa) return
        const jaEra = escolhido === m.id.toString()
        const b = m.bounds
        outputs.update((a: any) => {
            if (!a[saidaId]) return a
            a[saidaId].bounds = { x: b.x, y: b.y, width: b.width, height: b.height }
            a[saidaId].screen = m.id.toString()
            return a
        })
        setTimeout(() => {
            toggleOutputs([saidaId], { state: true })
            send(OUTPUT, ["UPDATE_BOUNDS"], { id: saidaId, ...$outputs[saidaId] })
        }, 100)
        if (ativar || jaEra) activePopup.set(null)
    }

    function travar() {
        if (!saidaId) return
        outputs.update((a: any) => {
            if (a[saidaId]) a[saidaId].boundsLocked = !a[saidaId].boundsLocked
            return a
        })
    }
    const identificar = () => send(OUTPUT, ["IDENTIFY_SCREENS"], monitores)

    let avancado = false
</script>

{#if avancado}
    <div class="avancado">
        <button class="jb fantasma voltar" on:click={() => (avancado = false)}><Icon id="back" size={0.85} white /> Voltar</button>
        <Screens activateOutput={ativar} recusar={recusarTela} />
    </div>
{:else}
    <div class="pergunta" data-janela="monitor">
        <h3>Em qual monitor fica {saida.name ? `a saída "${saida.name}"` : "esta saída"}?</h3>
        {#if saida.boundsLocked}
            <p>A posição está travada. Destrave para trocar de monitor.</p>
        {/if}
        {#if recusa}
            <p class="erro" data-acao="monitor-recusa">{recusa}</p>
        {/if}

        <div class="cartoes">
            {#if carregando}
                <p class="nada">Procurando monitores…</p>
            {:else}
                {#each monitores as m, i (m.id)}
                    {@const outros = usadoPor(m, $outputs)}
                    {@const cab = ehCabine(m, cabineId)}
                    <button class="cartao" class:escolhido={escolhido === m.id.toString()} class:cabine={cab} disabled={travada} data-acao="monitor-{i + 1}" data-cabine={cab ? "sim" : undefined} on:click={() => escolher(m)}>
                        <span class="num">{i + 1}</span>
                        <span class="nome">{m.label || (m.internal ? "Tela do PC" : "Monitor")}{m.internal ? " · este PC" : ""}{cab ? " · cabine (AliançaShow)" : ""}</span>
                        <span class="det">{m.bounds.width}×{m.bounds.height}{outros.length ? ` · ${outros.join(", ")}` : ""}</span>
                        {#if escolhido === m.id.toString()}<Icon id="check" size={0.85} white />{/if}
                    </button>
                {/each}
            {/if}
        </div>

        <div class="rodape">
            <button class="jb fantasma" data-title="Mostra o número de cada monitor nas próprias telas" on:click={identificar}><Icon id="search" size={0.8} white /> Identificar</button>
            {#if !ativar}
                <button class="jb fantasma" disabled={!!saida.boundsLocked} data-title="Posição e tamanho em pixels" on:click={() => activePopup.set("change_output_values")}>Valores manuais</button>
                <button class="jb fantasma" data-title="Recorte e mesclagem de bordas" on:click={() => (avancado = true)}>Avançado</button>
            {/if}
            <span class="vao" />
            {#if !ativar}
                <button class="jb fantasma trava" class:ligada={saida.boundsLocked} data-title={saida.boundsLocked ? "Destravar a posição" : "Travar a posição desta saída"} on:click={travar}>
                    <Icon id={saida.boundsLocked ? "locked" : "unlocked"} size={0.85} white />
                </button>
            {/if}
        </div>
    </div>
{/if}

<style>
    .erro {
        color: var(--luz-laranja) !important;
    }
    .cartoes {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 10px;
    }
    .cartao {
        display: flex;
        align-items: center;
        gap: 12px;
        height: 40px;
        padding: 0 12px;
        border: 1px solid var(--luz-borda);
        border-radius: 6px;
        background: transparent;
        color: var(--luz-texto);
        font-family: inherit;
        font-size: 13px;
        text-align: start;
        cursor: pointer;
    }
    .cartao:hover:not(:disabled) {
        background: var(--luz-hover);
    }
    .cartao.escolhido {
        border-color: var(--luz-texto);
        background: var(--luz-campo);
    }
    /* leva J: o monitor da cabine (onde esta o AliancaShow): clicar explica a recusa */
    .cartao.cabine {
        border-style: dashed;
        color: var(--luz-mudo);
    }
    .cartao:disabled {
        cursor: default;
        opacity: 0.55;
    }
    .num {
        width: 14px;
        font-weight: 600;
    }
    .nome {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .det {
        margin-inline-start: auto;
        color: var(--luz-mudo);
        font-size: 12px;
        white-space: nowrap;
    }
    .nada {
        color: var(--luz-mudo);
        font-size: 12px;
    }
    .rodape {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-top: 14px;
    }
    .rodape :global(.jb) {
        height: 28px;
        padding: 0 10px;
        gap: 6px;
        font-size: 12px;
    }
    .rodape :global(.jb:disabled) {
        opacity: 0.4;
        cursor: default;
    }
    .vao {
        flex: 1;
    }
    .trava.ligada {
        color: var(--luz-vermelho-claro);
    }
    .avancado {
        display: flex;
        flex-direction: column;
    }
    .voltar {
        align-self: flex-start;
        gap: 6px;
        margin-bottom: 8px;
    }
</style>
