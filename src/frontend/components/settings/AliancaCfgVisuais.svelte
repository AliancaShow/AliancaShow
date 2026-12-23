<script lang="ts">
    // Configuracoes > Telas, cabecalho (leva 44): o Visual em uso e a janelinha que cuida da lista (novo, renomear, duplicar, apagar e mudar um
    // que nao esta em uso). Trocar o Visual aqui e o mesmo que trocar na pilula do topo.
    import { uid } from "uid"
    import { outputs, special, styles } from "../../stores"
    import { visualEmEdicao } from "../../utils/aliancaConfigSecao"
    import { aplicarVisualAtivo, ativarVisual, criarVisualNovo, gravarVisuais, mudarVisual, visualPendente } from "../../utils/aliancaVisualAplicador"
    import { COLUNAS, divergencias, duplicar, lerVisuais, saidasNormais, SLIDE, type Visual } from "../../utils/aliancaVisualLogica"
    import { clone } from "../helpers/array"
    import AliancaJanelinha from "../main/AliancaJanelinha.svelte"
    import AliancaCfgEscolha from "./AliancaCfgEscolha.svelte"

    const NOVO = "\u0001novo"
    $: lista = lerVisuais($special)
    $: ativoId = $special?.aliancaVisualAtivo || ""
    $: ativo = lista.find((v) => v.id === ativoId) || null
    $: if ($visualEmEdicao && ($visualEmEdicao === ativoId || !lista.some((v) => v.id === $visualEmEdicao))) visualEmEdicao.set("")
    $: editando = lista.find((v) => v.id === $visualEmEdicao) || null

    let botao: HTMLElement
    let aberto = false
    let apagando = ""
    let renomeando = ""
    $: if (!aberto) [apagando, renomeando] = ["", ""]

    function escolher(id: string) {
        if (id === NOVO) return novo()
        visualEmEdicao.set("")
        ativarVisual(id)
    }
    /** nasce como copia do que esta em uso (nada muda no telao) e abre para dar o nome */
    function novo() {
        const v = criarVisualNovo(lista, uid())
        gravarVisuais([...lista, v])
        visualEmEdicao.set(v.id)
        aberto = true
        renomeando = v.id
    }
    function duplicarEste(v: Visual) {
        const d = duplicar(v, lista, uid())
        gravarVisuais([...lista, d])
        renomeando = d.id
    }
    function renomear(v: Visual, e: Event) {
        const campo = e.currentTarget as HTMLInputElement
        const nome = campo.value.trim()
        if (nome && nome !== v.nome) mudarVisual({ ...v, nome })
        else campo.value = v.nome
        renomeando = ""
    }
    function apagar(v: Visual) {
        if (v.id === ativoId || lista.length < 2) return
        gravarVisuais(lista.filter((x) => x.id !== v.id))
        apagando = ""
    }
    function foco(no: HTMLInputElement) {
        no.focus()
        no.select()
    }

    // ---- a tela nao esta como o Visual diz (mudaram por fora): refazer ou guardar
    $: fora = ativo ? divergencias(ativo, $outputs, $styles, $visualPendente.chaves) : []
    function guardar() {
        if (!ativo) return
        const v = clone(ativo) as Visual
        for (const s of saidasNormais($outputs)) {
            const est: any = ($styles as any)[s.estilo]
            if (!est) continue
            v.saidas[s.id] = { ...(v.saidas[s.id] || {}) }
            for (const c of COLUNAS) v.saidas[s.id][c.id] = est[c.campo] || SLIDE
        }
        mudarVisual(v)
    }
</script>

{#if fora.length}
    <span class="fora" data-acao="visual-divergencia" title="Alguém mudou o modelo de uma tela por fora do Visual">
        Uma tela mudou
        <button type="button" class="luz-bt" on:click={aplicarVisualAtivo}>Refazer</button>
        <button type="button" class="luz-bt" on:click={guardar}>Guardar assim</button>
    </span>
{/if}
<span class="vis" data-ajuste="visual" data-acao="visual-pagina">
    Visual
    <AliancaCfgEscolha rotulo="Visual em uso" acao="visual-lista" valor={ativoId} opcoes={[...lista.map((v) => ({ value: v.id, label: v.nome })), { value: NOVO, label: "Novo visual…" }]} on:muda={(e) => escolher(e.detail)} />
    <button type="button" class="luz-ic" class:on={aberto} aria-label="Cuidar dos visuais" data-title={aberto ? "" : "Cuidar dos visuais"} aria-haspopup="dialog" aria-expanded={aberto} data-acao="visual-gerir" bind:this={botao} on:click={() => (aberto = !aberto)}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></g></svg>
    </button>
</span>
{#if editando}<button type="button" class="luz-bt on" data-acao="visual-sair" on:click={() => visualEmEdicao.set("")}>Voltar ao que está em uso</button>{/if}

<AliancaJanelinha ancora={botao} bind:aberto alinhar="direita" larguraMin={360} acao="cfg-visuais">
    <div class="lista">
        {#each lista as v (v.id)}
            <div class="v" data-visual={v.id}>
                {#if apagando === v.id}
                    <span class="nome">Apagar “{v.nome}”?</span>
                    <button type="button" class="luz-bt" data-acao="visual-apagar-mesmo" on:click={() => apagar(v)}>Apagar</button>
                    <button type="button" class="luz-bt" on:click={() => (apagando = "")}>Cancelar</button>
                {:else}
                    {#if renomeando === v.id}
                        <input class="luz-entrada edit" value={v.nome} aria-label="Nome do visual" data-acao="visual-nome" use:foco on:change={(e) => renomear(v, e)} on:blur={(e) => renomear(v, e)} on:keydown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
                    {:else}
                        <span class="nome"
                            >{v.nome}{#if v.id === ativoId}<small>Em uso</small>{:else if v.id === $visualEmEdicao}<small>Mudando</small>{/if}</span
                        >
                    {/if}
                    <span class="bts">
                        {#if v.id !== ativoId}
                            <button type="button" class="luz-bt" data-acao="visual-usar" on:click={() => escolher(v.id)}>Usar</button>
                            <button type="button" class="luz-bt" data-acao="visual-mudar" data-title="Mudar sem usar: nada muda no telão" on:click={() => ((aberto = false), visualEmEdicao.set(v.id))}>Mudar</button>
                        {/if}
                        <button type="button" class="luz-ic" aria-label="Renomear" data-title="Renomear" data-acao="visual-renomear" on:click={() => (renomeando = v.id)}><svg viewBox="0 0 16 16" width="16" height="16"><path d="m3 13 .6-2.6L10.8 3.2l2 2L5.6 12.4zM9.3 4.7l2 2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /></svg></button>
                        <button type="button" class="luz-ic" aria-label="Duplicar" data-title="Duplicar" data-acao="visual-duplicar" on:click={() => duplicarEste(v)}><svg viewBox="0 0 16 16" width="16" height="16"><g fill="none" stroke="currentColor" stroke-width="1.3"><rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5" /><path d="M10.5 3.5V3H3v7.5h.5" /></g></svg></button>
                        {#if v.id !== ativoId}
                            <button type="button" class="luz-ic" aria-label="Apagar" data-title="Apagar" data-acao="visual-apagar" on:click={() => (apagando = v.id)}><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
                        {/if}
                    </span>
                {/if}
            </div>
        {/each}
        <button type="button" class="luz-bt novo" data-acao="visual-novo" on:click={novo}>Novo visual</button>
    </div>
</AliancaJanelinha>

<style>
    .vis,
    .fora {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        color: var(--luz-medio);
        white-space: nowrap;
    }
    .fora {
        color: var(--luz-ambar);
        margin-right: 8px;
    }
    .lista {
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .v {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        padding: 0 4px 0 8px;
    }
    .v .luz-entrada {
        flex: 1;
        min-width: 0;
    }
    .nome {
        flex: 1;
        min-width: 0;
        font-size: 14px;
        font-weight: 600;
        color: var(--luz-texto);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .nome small {
        margin-left: 8px;
        font-size: 13px;
        font-weight: 400;
        color: var(--luz-verde);
    }
    .bts {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }
    .novo {
        margin: 8px 8px 4px;
        align-self: flex-start;
    }
</style>
