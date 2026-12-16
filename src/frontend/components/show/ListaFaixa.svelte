<script lang="ts">
    // Leva K (Lista do Sirvo): a faixa no topo dos slides da Apresentação da Lista (mockup A, LISTA-desenho.md §2.3, §2.5, §1.4).
    // "Formandos 2026 · 24 entradas · Lista do Sirvo" | Ordem sua · Voltar à ordem do Sirvo | Avançar sozinho | Modelo ▾ · Editar modelo.
    // Cada gesto recompõe pelos metadados guardados nos slides (sem precisar do Sirvo) e entra no Ctrl+Z. Não pega foco.
    import { showsCache, templates } from "../../stores"
    import { AVANCOS, entradasDoShow, modelosDaLista } from "../../utils/aliancaListaLogica"
    import { definirAvancoDaLista, editarModeloDaLista, restaurarEntradasTiradas, trocarModeloDaLista, voltarOrdemDoSirvo } from "../../utils/aliancaSirvoLista"
    import { trocarTela } from "../../utils/aliancaTela"
    import { newToast } from "../../utils/common"

    export let showId: string

    $: show = $showsCache[showId] as any
    $: mem = show?.settings?.aliancaLista
    $: total = show ? entradasDoShow(show).length : 0
    $: modelos = Object.entries(modelosDaLista($templates as any)).sort(([, a], [, b]) => String(a?.name || "").localeCompare(String(b?.name || ""), "pt-BR"))
    $: modeloAtual = mem?.modelo || ""
    $: segundos = Number(mem?.avanco?.segundos) || 0
    $: voltar = !!mem?.avanco?.voltar
    $: tiradas = Array.isArray(mem?.tiradas) ? mem.tiradas.length : 0

    const avisar = (erro: string | null) => erro && newToast(erro)
    function escolherModelo(e: Event) {
        const id = (e.currentTarget as HTMLSelectElement).value
        if (id && id !== modeloAtual) avisar(trocarModeloDaLista(showId, id))
    }
    function escolherAvanco(e: Event) {
        avisar(definirAvancoDaLista(showId, { segundos: Number((e.currentTarget as HTMLSelectElement).value) || 0, voltar }))
    }
    function trocarVoltar(e: Event) {
        avisar(definirAvancoDaLista(showId, { segundos, voltar: (e.currentTarget as HTMLInputElement).checked }))
    }
</script>

{#if mem}
    <div class="listaFaixa" data-acao="lista-faixa">
        <span class="titulo" title={mem.titulo}>{mem.titulo}</span>
        <span class="mudo">· {total} {total === 1 ? "entrada" : "entradas"} · Lista do Sirvo</span>
        <span class="espaco" />
        {#if tiradas}
            <button class="btn" data-acao="lista-restaurar-tiradas" data-title="As entradas cujo slide você apagou voltam do Sirvo (Ctrl+Z desfaz)." tabindex="-1" on:mousedown|preventDefault on:click={() => avisar(restaurarEntradasTiradas(showId))}>Restaurar {tiradas === 1 ? "entrada tirada" : `${tiradas} entradas tiradas`}</button>
        {/if}
        {#if mem.ordemManual}
            <span class="mudo">Ordem sua</span>
            <button class="btn" data-acao="lista-voltar-ordem" data-title="A ordem dos slides volta a ser a do Sirvo (Ctrl+Z desfaz)." tabindex="-1" on:mousedown|preventDefault on:click={() => avisar(voltarOrdemDoSirvo(showId))}>Voltar à ordem do Sirvo</button>
        {/if}
        <label class="campo" data-title="Grava o tempo em cada slide; as entradas novas herdam.">
            <span class="mudo">Avançar sozinho</span>
            <select class="edit" data-acao="lista-avanco" value={String(segundos)} tabindex="-1" on:change={escolherAvanco}>
                {#each AVANCOS as s}<option value={String(s)}>{s ? `${s} s` : "não"}</option>{/each}
            </select>
        </label>
        {#if segundos}
            <label class="campo chk"><input type="checkbox" class="edit" data-acao="lista-voltar-inicio" checked={voltar} tabindex="-1" on:change={trocarVoltar} /><span class="mudo">Voltar ao início</span></label>
        {/if}
        <label class="campo" data-title="Trocar o modelo refaz todos os slides desta Apresentação (Ctrl+Z desfaz). Lista nova usa o último modelo escolhido.">
            <span class="mudo">Modelo</span>
            <select class="edit" data-acao="lista-modelo" value={modeloAtual} tabindex="-1" on:change={escolherModelo}>
                {#if !modelos.some(([id]) => id === modeloAtual)}<option value={modeloAtual} disabled>(modelo apagado)</option>{/if}
                {#each modelos as [id, m]}<option value={id}>{m?.name || id}</option>{/each}
            </select>
        </label>
        <button class="btn" data-acao="lista-editar-modelo" tabindex="-1" disabled={!modelos.some(([id]) => id === modeloAtual)} on:mousedown|preventDefault on:click={() => editarModeloDaLista(modeloAtual, () => trocarTela("edit", "botao-de-pagina"))}>Editar modelo</button>
    </div>
{/if}

<style>
    .listaFaixa {
        flex: none;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 14px;
        border-bottom: 1px solid var(--luz-linha);
        background: var(--luz-painel-opaco);
        font-size: 12px;
        color: var(--luz-texto);
        user-select: none;
        min-width: 0;
        white-space: nowrap;
    }
    .titulo {
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        min-width: 0;
    }
    .mudo {
        color: var(--luz-mudo);
    }
    .espaco {
        flex: 1;
    }
    .campo {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    select {
        height: 26px;
        padding: 0 6px;
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-botao);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }
    select option {
        background: var(--luz-pop-opaco);
    }
    .btn {
        height: 26px;
        padding: 0 10px;
        border-radius: var(--luz-raio-botao);
        border: 1px solid var(--luz-borda);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }
    .btn:hover:not(:disabled) {
        background: var(--luz-hover);
    }
    .btn:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .chk input {
        margin: 0;
        accent-color: var(--luz-texto);
    }
</style>
