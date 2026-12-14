<script lang="ts">
    import { enterEDeOutroBotao } from "../../../utils/aliancaJanelaTeclasLogica"
    // AliancaShow (26/nov, "janelas nossas"): confirmar (Sim/Nao) e perguntar um texto, como pergunta curta sem cabecalho.
    // Mesmo contrato do Confirm do FreeShow (utils/popup.ts confirmCustom/promptCustom): grava popupData { id: "confirm", value }
    // ou chama popupData.trigger. O Confirm original segue intacto no fecho.
    import { onMount } from "svelte"
    import { activePopup, popupData } from "../../../stores"
    import { escFechou } from "../../../utils/aliancaToque"
    import type { PedidoDeBloco } from "../../../utils/aliancaEscolherBloco"
    import AliancaListaDeBlocos from "../AliancaListaDeBlocos.svelte"
    // leva J, fatia 2: o modo LISTA ("Adicionar em qual bloco?", utils/aliancaEscolherBloco.ts). O teclado é o da lista (captura, por estado);
    // o Enter desta janela não age nesse modo
    const blocos: PedidoDeBloco | null = $popupData.blocos || null
    let marcada: number | null = blocos ? blocos.marcada : null

    const prompt: string = $popupData.prompt || ""
    const inputType: string = $popupData.inputType || ""
    const message: string = $popupData.message || ""

    let texto = ""
    let campo: HTMLInputElement
    let principal: HTMLButtonElement
    // no modo lista o foco sai do campo de quem abriu (as letras não digitam lá por baixo); volta ao fechar (aliancaEscolherBloco)
    onMount(() => setTimeout(() => (blocos ? (document.activeElement as HTMLElement | null)?.blur?.() : inputType ? campo?.focus() : principal?.focus()), 30))

    function fechar() {
        popupData.set({})
        activePopup.set(null)
    }
    function confirmar() {
        if ($popupData.trigger) {
            $popupData.trigger(texto)
            activePopup.set(null)
        } else {
            popupData.set({ ...$popupData, id: "confirm", value: inputType ? texto : true })
        }
    }
    function escolherBloco(i: number) {
        // primeiro a resposta, depois fechar (fechar sem resposta = cancelou)
        $popupData.trigger?.(i)
        activePopup.set(null)
    }
    function fecharLista() {
        escFechou()
        fechar()
    }
    function keydown(e: KeyboardEvent) {
        if (blocos) return
        if (e.key === "Enter") {
            if (enterEDeOutroBotao(e.target, principal)) return
            e.preventDefault()
            confirmar()
        }
    }
</script>

<svelte:window on:keydown={keydown} />

<div class="pergunta" data-janela={blocos ? "escolher-bloco" : "confirmar"}>
    {#if blocos}
        <h3>{blocos.titulo}</h3>
        {#if blocos.subtitulo}<p class="oQue">{blocos.subtitulo}</p>{/if}
        <AliancaListaDeBlocos opcoes={blocos.opcoes} bind:marcada teclado="janela" on:escolher={(e) => escolherBloco(e.detail)} on:fechar={fecharLista} />
        <p class="teclas">↑↓ escolhe · Enter põe · Esc cancela</p>
    {:else if inputType}
        <h3>{@html prompt || "Confirmar"}</h3>
        {#if message}<p>{@html message}</p>{/if}
        <input class="jcampo edit" type={inputType} bind:this={campo} on:input={(e) => (texto = e.currentTarget.value)} />
        <div class="acoes">
            <button class="jb fantasma" on:click={fechar}>Cancelar</button>
            <button class="jb principal" bind:this={principal} on:click={confirmar}>Confirmar</button>
        </div>
    {:else}
        <h3>{@html prompt || "Tem certeza?"}</h3>
        <div class="acoes">
            <button class="jb fantasma" data-title="[Esc]" on:click={fechar}>Não</button>
            <button class="jb principal" bind:this={principal} data-title="[Enter]" on:click={confirmar}>Sim</button>
        </div>
    {/if}
</div>

<style>
    .oQue {
        margin: 0 0 8px;
        font-size: 12px;
        color: var(--luz-mudo);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .teclas {
        margin: 8px 0 0;
        font-size: 11px;
        color: var(--luz-mudo);
    }
</style>
