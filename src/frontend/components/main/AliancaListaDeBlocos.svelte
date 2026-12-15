<script lang="ts">
    // Leva J, fatia 2: a lista "em qual bloco?" (o seletor na janela "confirm" e o "Várias músicas"). A conta em utils/aliancaRoteiroBlocosLogica.ts.
    // O teclado anda por ESTADO (o índice marcado), nunca pelo foco: o App tira o foco de todo botão a cada tecla (shortcuts.ts).
    //   teclado="janela" (seletor): ouvinte de janela em CAPTURA enquanto aberto, como o Ctrl+K:
    //     ↑ ↓ Home End andam; Enter põe (Enter segurado não conta); Esc fecha na 1ª vez;
    //     todo o resto é engolido (Espaço, ← →, Delete, Backspace, Ctrl+Z…: nada chega ao telão nem ao roteiro); F1–F6 e "." passam (emergência
    //     da cabine). A Bíblia no ar (captura registrada antes) lê `seletorAberto` (aliancaSeletorAberto.ts) e não age.
    //   teclado="foco" (Várias): só age com o foco dentro da lista (aí engole igual, menos Tab); Enter põe; a caixa de texto digita normal.
    import { createEventDispatcher } from "svelte"
    import { andarNaLista, passaPeloSeletor, type OpcaoBloco } from "../../utils/aliancaRoteiroBlocosLogica"

    export let opcoes: OpcaoBloco[] = []
    export let marcada: number | null = null
    export let teclado: "janela" | "foco" = "janela"
    /** o seletor: o Esc fecha a janela (quem usa trata o evento "fechar") */
    export let aviso = ""

    const disparar = createEventDispatcher<{ escolher: number; fechar: void; marcar: number }>()
    let lista: HTMLDivElement

    function marcar(i: number | null) {
        if (i === null) return
        marcada = i
        disparar("marcar", i)
        lista?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" })
    }
    function escolher() {
        if (marcada === null || !opcoes[marcada]) {
            aviso = "Escolha um bloco"
            return
        }
        disparar("escolher", marcada)
    }

    const engolir = (e: KeyboardEvent) => {
        e.preventDefault()
        e.stopImmediatePropagation()
    }
    function tecla(e: KeyboardEvent) {
        // "foco" (Várias): só com o foco DENTRO da lista; aí, como no seletor, nada chega ao telão (revisão M5)
        if (teclado === "foco" && !lista?.contains(document.activeElement)) return
        if (e.isComposing) return
        const anda = andarNaLista(marcada, e.key, opcoes.length)
        if (anda !== null) {
            engolir(e)
            aviso = ""
            marcar(anda)
            return
        }
        if (e.key === "Enter") {
            engolir(e)
            // o Enter que abriu o seletor, segurado, não escolhe sozinho
            if (!e.repeat) escolher()
            return
        }
        if (e.key === "Escape" && teclado === "janela") {
            engolir(e)
            disparar("fechar")
            return
        }
        // Tab sai da lista no Várias
        if (teclado === "foco" && e.key === "Tab") return
        // revisão M2: todo o resto é engolido (Delete/Backspace, Espaço, setas, Ctrl+Z…), menos F1–F6 e "."
        if (!passaPeloSeletor(e.key)) engolir(e)
    }
</script>

<svelte:window on:keydown|capture={tecla} />

<div class="blocos" bind:this={lista} role="listbox" tabindex={teclado === "foco" ? 0 : -1} data-acao="lista-de-blocos">
    {#each opcoes as o, i}
        <button
            class="bloco"
            class:sel={marcada === i}
            data-i={i}
            data-cabecalho={o.cabecalhoId || ""}
            role="option"
            aria-selected={marcada === i}
            tabindex="-1"
            on:mousedown|preventDefault
            on:click={() => {
                marcar(i)
                // no Várias o clique só marca (o botão da janela põe); no seletor, clicar escolhe
                if (teclado === "janela") escolher()
            }}
        >
            <span class="nome">{o.nome}</span>
            {#if o.rotulo !== o.nome}<span class="extra">{o.rotulo.slice(o.nome.length).replace(/^ · /, "")}</span>{/if}
        </button>
    {/each}
</div>
{#if aviso}<p class="aviso" data-acao="escolha-um-bloco">{aviso}</p>{/if}

<style>
    .blocos {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 50vh;
        overflow-y: auto;
        outline: none;
        border: 1px solid var(--luz-linha);
        border-radius: var(--luz-raio-campo);
        padding: 4px;
        background: var(--luz-campo);
    }
    .blocos:focus-visible {
        box-shadow: var(--luz-halo-foco);
    }
    .bloco {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 30px;
        padding: 0 10px;
        border: none;
        border-radius: var(--luz-raio-item);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .bloco:hover {
        background: var(--luz-hover);
    }
    .bloco.sel {
        background: var(--luz-hover);
        box-shadow: inset 2px 0 0 var(--luz-texto);
        font-weight: 600;
    }
    .nome {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .extra {
        flex: none;
        font-size: 11px;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .aviso {
        margin: 6px 0 0;
        font-size: 12px;
        color: var(--luz-ambar);
    }
</style>
