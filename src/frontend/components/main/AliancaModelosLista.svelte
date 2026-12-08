<script lang="ts">
    // Modelos dentro do Editar (desenho C, "Sim, Modelos no Editar" 24/nov): a coluna da esquerda no modo MODELOS.
    // Busca, categorias que o usuario cria (as mesmas templateCategories do FreeShow) e as miniaturas. Clicar abre o modelo no editor do centro.
    // Criar modelo e criar/renomear categoria passam pelo history do FreeShow (Ctrl+Z desfaz). Conta e filtro: utils/aliancaModelosLogica.ts.
    import { tick } from "svelte"
    import { uid } from "uid"
    import { activeEdit, activeRename, categories, groups, outputs, scriptureSettings, special, styles, templateCategories, templates } from "../../stores"
    import { categoriaDosModelos, ultimoModelo } from "../../utils/aliancaEditarEstado"
    import { TODOS, categoriaDoNovo, categoriasDaLista, copiaDoModelo, modelosDaLista, nomeLivre, usosDoModelo } from "../../utils/aliancaModelosLogica"
    import { saidaDoEditor } from "../../utils/aliancaSaidaDoEditorLogica"
    import { lerVisuais } from "../../utils/aliancaVisualLogica"
    import { abrirModelosDeRetorno } from "../../utils/aliancaModelosRetorno"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { clone } from "../helpers/array"
    import { deleteAction } from "../helpers/clipboard"
    import { history } from "../helpers/history"
    import { getResolution } from "../helpers/output"
    import TemplateSlide from "../drawer/pages/TemplateSlide.svelte"
    import { EMPTY_SLIDE } from "../../values/empty"

    let busca = ""
    $: cats = categoriasDaLista($templates as any, $templateCategories as any, (k) => translateText(k))
    $: if (!cats.some((c) => c.id === $categoriaDosModelos)) categoriaDosModelos.set(TODOS)
    $: lista = modelosDaLista($templates as any, $templateCategories as any, { categoria: $categoriaDosModelos, busca })
    $: aberto = $activeEdit.type === "template" ? $activeEdit.id || "" : ""

    const perfil = getAccess("templates")
    $: soLeitura = perfil.global === "read"

    function abrir(id: string) {
        ultimoModelo.set(id)
        activeEdit.set({ type: "template", id, items: [] } as any)
    }

    function novoModelo() {
        if (soLeitura) return
        const id = uid()
        const nome = nomeLivre(
            "Novo modelo",
            Object.values($templates || {}).map((t: any) => t?.name || "")
        )
        const data = { ...clone(EMPTY_SLIDE), name: nome, category: categoriaDoNovo($categoriaDosModelos, $templateCategories as any) }
        history({ id: "UPDATE", oldData: { id }, newData: { data }, location: { page: "drawer", id: "template" } })
        busca = ""
        abrir(id)
    }

    // ---- categoria nova / renomear (duplo clique)
    let criando = false
    let renomeando = ""
    let campo: HTMLInputElement | undefined
    async function comecarNova() {
        renomeando = ""
        criando = true
        await tick()
        campo?.focus()
    }
    async function comecarRenomear(id: string) {
        if (soLeitura || ($templateCategories as any)[id]?.default) return
        criando = false
        renomeando = id
        await tick()
        campo?.select()
    }
    function confirmar(e: Event) {
        const nome = (e.currentTarget as HTMLInputElement).value.trim()
        if (criando && nome) {
            const id = uid()
            history({ id: "UPDATE", oldData: { id }, newData: { data: { name: nome, icon: "templates" } }, location: { page: "drawer", id: "category_templates" } })
            // o updater do FreeShow liga o "renomear" da gaveta (escondida no leiaute Luz): desliga
            activeRename.set(null)
            categoriaDosModelos.set(id)
        } else if (renomeando && nome && nome !== ($templateCategories as any)[renomeando]?.name) {
            history({ id: "UPDATE", oldData: { id: renomeando }, newData: { key: "name", data: nome }, location: { page: "drawer", id: "category_templates" } })
        }
        cancelar()
    }
    // ---- apagar categoria (× no chip escolhido; confirma no proprio chip). Os modelos dela ficam em "Sem categoria"; Ctrl+Z traz de volta
    let apagando = ""
    function apagarCategoria(id: string) {
        apagando = ""
        if (soLeitura || ($templateCategories as any)[id]?.default) return
        history({ id: "UPDATE", newData: { id }, location: { page: "drawer", id: "category_templates" } })
        categoriaDosModelos.set(TODOS)
    }
    // ---- apagar modelo (André 25/nov: "temos como apagar modelos?"): × no cartao ou botao direito; confirma no proprio cartao; Ctrl+Z desfaz.
    // Em uso num Visual, estilo, outro modelo, Biblia padrao ou categoria: NAO apaga e diz onde (a saida ficaria apontando para nada).
    let apagandoModelo = ""
    let emUso: { id: string; usos: string[] } | null = null
    function pedirApagar(id: string) {
        if (soLeitura) return
        apagandoModelo = ""
        emUso = null
        const usos = usosDoModelo(id, { visuais: lerVisuais($special), estilos: $styles as any, modelos: $templates as any, bibliaPadrao: $scriptureSettings?.template, categoriasDeMusica: $categories as any, grupos: $groups as any })
        if (usos.length) emUso = { id, usos }
        else apagandoModelo = id
    }
    function apagarModelo(id: string) {
        apagandoModelo = ""
        if (soLeitura || !$templates[id]) return
        if (aberto === id) activeEdit.set({ items: [] } as any)
        deleteAction({ id: "template", data: [id] } as any)
    }
    // ---- leva G (G7a): menu proprio no botao direito do modelo: Duplicar e Apagar…
    // O menu do FreeShow fica de fora (os registros de menu sao TOPO/vigiados). Abre no ponto do clique, preso dentro da janela, recebe o foco
    // (o Esc para nele e nao chega ao atalho global, que tiraria a selecao do editor) e fecha com Esc, clique fora, rolagem ou a janela perdendo o foco.
    let menu: { id: string; x: number; y: number } | null = null
    let menuNo: HTMLElement | undefined
    let focoAntes: HTMLElement | null = null
    function portal(no: HTMLElement) {
        document.body.appendChild(no)
        return { destroy: () => no.remove() }
    }
    async function abrirMenu(e: MouseEvent, id: string) {
        apagandoModelo = ""
        emUso = null
        focoAntes = e.currentTarget as HTMLElement
        menu = { id, x: e.clientX, y: e.clientY }
        await tick()
        if (!menu || !menuNo) return
        const r = menuNo.getBoundingClientRect()
        menu = { ...menu, x: Math.max(4, Math.min(menu.x, window.innerWidth - r.width - 4)), y: Math.max(4, Math.min(menu.y, window.innerHeight - r.height - 4)) }
        menuNo.focus()
    }
    function fecharMenu(devolverFoco = false) {
        if (!menu) return
        menu = null
        if (devolverFoco) focoAntes?.focus?.()
        focoAntes = null
    }
    function teclaMenu(e: KeyboardEvent) {
        if (e.key !== "Escape") return
        e.preventDefault()
        e.stopPropagation()
        fecharMenu(true)
    }
    function foraDoMenu(e: MouseEvent) {
        if (menu && menuNo && !menuNo.contains(e.target as Node)) fecharMenu()
    }
    // o modelo sumiu com o menu aberto (Ctrl+Z, apagado pelo ×): fecha
    $: if (menu && !$templates[menu.id]) menu = null
    $: menuId = menu?.id || ""
    async function duplicar(id: string) {
        fecharMenu()
        const original = $templates[id]
        if (soLeitura || !original) return
        const novo = uid()
        const data = copiaDoModelo(
            original as any,
            Object.values($templates || {}).map((t: any) => t?.name || "")
        )
        history({ id: "UPDATE", oldData: { id: novo }, newData: { data }, location: { page: "drawer", id: "template" } })
        busca = ""
        abrir(novo)
        // o nome da copia ja selecionado no cabecalho, pronto para renomear
        await tick()
        ;(document.querySelector('[data-acao="modelo-nome"]') as HTMLInputElement | null)?.select()
    }
    function apagarDoMenu(id: string) {
        fecharMenu()
        if (!$templates[id]) return
        pedirApagar(id)
    }

    // a miniatura na proporcao do telao (a mesma do editor)
    $: res = getResolution(null, { $outputs, $styles }, false, saidaDoEditor($outputs, $special?.aliancaSaidaPrincipal))

    function cancelar() {
        criando = false
        renomeando = ""
    }
    function tecla(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur()
        else if (e.key === "Escape") {
            ;(e.currentTarget as HTMLInputElement).value = ""
            cancelar()
        }
    }
</script>

<svelte:window on:mousedown|capture={foraDoMenu} on:scroll|capture={() => fecharMenu()} on:resize={() => fecharMenu()} on:blur={() => fecharMenu()} />

<div class="modelos" data-acao="modelos-lista">
    <!-- 25/nov ("aprovo papeis-saida"): Modelos de slides e Modelos de retorno moram juntos; Retorno abre o editor de retorno -->
    <div class="tiposModelo" role="tablist" data-acao="modelos-tipo">
        <button type="button" role="tab" aria-selected="true" class="on" tabindex="-1" data-tipo="slides">Slides</button>
        <button type="button" role="tab" aria-selected="false" tabindex="-1" data-tipo="retorno" title="Os modelos do monitor de retorno (palco)" on:click={() => abrirModelosDeRetorno()}>Retorno</button>
    </div>
    <input class="busca edit" type="search" placeholder="Buscar modelo" bind:value={busca} on:keydown|stopPropagation data-acao="modelos-busca" />

    <div class="cats" data-acao="modelos-categorias">
        {#each cats as c (c.id)}
            {#if renomeando === c.id}
                <input class="chip campo edit" bind:this={campo} value={c.nome} on:blur={confirmar} on:keydown={tecla} />
            {:else if apagando === c.id}
                <span class="chip confirma" data-acao="modelos-apagar-confirma" title={c.total ? `Os ${c.total} modelos dela vão para Sem categoria (nenhum modelo é apagado)` : ""}>
                    Apagar “{c.nome}”?
                    <button type="button" class="sim" tabindex="-1" data-acao="modelos-apagar-sim" on:click={() => apagarCategoria(c.id)}>Apagar</button>
                    <button type="button" class="nao" tabindex="-1" on:click={() => (apagando = "")}>Não</button>
                </span>
            {:else}
                <button type="button" class="chip" class:on={$categoriaDosModelos === c.id} title={c.fixa ? "" : "Duplo clique: renomear"} tabindex="-1" on:click={() => categoriaDosModelos.set(c.id)} on:dblclick={() => comecarRenomear(c.id)}>
                    {c.nome}<small>{c.total}</small>
                    {#if !c.fixa && !soLeitura && $categoriaDosModelos === c.id}
                        <span class="x" role="button" tabindex="-1" title="Apagar esta categoria" data-acao="modelos-apagar-categoria" on:click|stopPropagation={() => (apagando = c.id)} on:keydown={() => {}}>×</span>
                    {/if}
                </button>
            {/if}
        {/each}
        {#if criando}
            <input class="chip campo edit" bind:this={campo} placeholder="Nome da categoria" on:blur={confirmar} on:keydown={tecla} />
        {:else if !soLeitura}
            <button type="button" class="chip mais" tabindex="-1" data-acao="modelos-nova-categoria" on:click={comecarNova}>+ Categoria</button>
        {/if}
    </div>

    <div class="grade" data-acao="modelos-grade">
        {#each lista as m (m.id)}
            {@const t = $templates[m.id]}
            <div class="celula">
                <button type="button" class="card" class:on={aberto === m.id} title={m.nome} tabindex="-1" data-modelo={m.id} on:click={() => abrir(m.id)} on:contextmenu|preventDefault|stopPropagation={(e) => abrirMenu(e, m.id)}>
                    <span class="mini" style="aspect-ratio: {res.width} / {res.height}"
                        >{#if t}<TemplateSlide templateId={m.id} template={t} preview />{/if}</span
                    >
                    <span class="nome">{m.nome}</span>
                </button>
                {#if apagandoModelo === m.id}
                    <div class="aviso confirma" data-acao="modelo-apagar-confirma">
                        <span>Apagar “{m.nome}”?</span>
                        <div class="botoes">
                            <button type="button" class="sim" tabindex="-1" data-acao="modelo-apagar-sim" on:click={() => apagarModelo(m.id)}>Apagar</button>
                            <button type="button" class="nao" tabindex="-1" on:click={() => (apagandoModelo = "")}>Não</button>
                        </div>
                    </div>
                {:else if emUso?.id === m.id}
                    <div class="aviso" data-acao="modelo-em-uso">
                        <span>Em uso: {emUso.usos.join(", ")}. Troque lá antes de apagar.</span>
                        <div class="botoes"><button type="button" class="nao" tabindex="-1" on:click={() => (emUso = null)}>Ok</button></div>
                    </div>
                {:else if !soLeitura}
                    <button type="button" class="apagar" tabindex="-1" title="Apagar este modelo" data-acao="modelo-apagar" on:click={() => pedirApagar(m.id)}>×</button>
                {/if}
            </div>
        {:else}
            <p class="vazio">{busca ? "Nenhum modelo com esse nome." : "Nenhum modelo nesta categoria."}</p>
        {/each}
    </div>
</div>

{#if menu}
    <div class="menuModelo" use:portal bind:this={menuNo} role="menu" tabindex="-1" data-acao="modelo-menu" style="left: {menu.x}px; top: {menu.y}px" on:keydown={teclaMenu} on:contextmenu|preventDefault>
        <button type="button" role="menuitem" tabindex="-1" disabled={soLeitura} data-acao="modelo-menu-duplicar" on:click={() => duplicar(menuId)}>Duplicar</button>
        <button type="button" role="menuitem" tabindex="-1" disabled={soLeitura} data-acao="modelo-menu-apagar" on:click={() => apagarDoMenu(menuId)}>Apagar…</button>
    </div>
{/if}

{#if !soLeitura}
    <button type="button" class="novo" data-acao="modelos-novo" on:click={novoModelo}>＋ Modelo</button>
{/if}

<style>
    .modelos {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 0 12px;
    }
    .tiposModelo {
        display: flex;
        gap: 2px;
        flex-shrink: 0;
        padding: 2px;
        border-radius: 7px;
        background: var(--luz-trilho);
    }
    .tiposModelo button {
        flex: 1 1 0;
        height: 26px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
    }
    .tiposModelo button.on {
        background: var(--luz-texto);
        color: var(--luz-tinta);
        cursor: default;
    }
    .busca {
        height: 32px;
        flex-shrink: 0;
        padding: 0 10px;
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-campo);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 12.5px;
    }
    .busca:focus {
        outline: none;
        border-color: var(--luz-borda-forte);
    }
    .cats {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        flex-shrink: 0;
    }
    .chip {
        height: 24px;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 0 8px;
        border: 0;
        border-radius: 12px;
        background: var(--luz-campo);
        color: var(--luz-texto-80);
        font: inherit;
        font-size: 11.5px;
        white-space: nowrap;
        cursor: pointer;
    }
    .chip small {
        font-size: 10px;
        color: var(--luz-mudo);
        font-variant-numeric: tabular-nums;
    }
    .chip:hover {
        background: var(--luz-hover);
    }
    .chip.on {
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font-weight: 600;
    }
    .chip.on small {
        color: var(--luz-tinta);
        opacity: 0.6;
    }
    .chip .x {
        margin: 0 -3px 0 1px;
        padding: 0 3px;
        border-radius: 8px;
        font-size: 13px;
        line-height: 1;
        opacity: 0.6;
    }
    .chip .x:hover {
        opacity: 1;
        background: rgba(0, 0, 0, 0.15);
    }
    .chip.confirma {
        cursor: default;
        background: var(--luz-vermelho-lavagem);
        color: var(--luz-texto);
        box-shadow: inset 0 0 0 1px var(--luz-vermelho);
    }
    .confirma button {
        height: 18px;
        padding: 0 6px;
        border: 0;
        border-radius: 9px;
        font: inherit;
        font-size: 11px;
        cursor: pointer;
    }
    .confirma .sim {
        background: var(--luz-vermelho);
        color: #fff;
        font-weight: 600;
    }
    .confirma .nao {
        background: transparent;
        color: var(--luz-texto-80);
    }
    .chip.mais {
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--luz-borda);
        color: var(--luz-mudo);
    }
    .chip.campo {
        width: 130px;
        cursor: text;
        box-shadow: inset 0 0 0 1px var(--luz-borda-forte);
        outline: none;
    }
    .grade {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-content: start;
        gap: 8px;
        padding-bottom: 8px;
    }
    .celula {
        position: relative;
        min-width: 0;
    }
    .apagar {
        position: absolute;
        top: 8px;
        right: 8px;
        width: 22px;
        height: 22px;
        border: 0;
        border-radius: 11px;
        background: rgba(0, 0, 0, 0.6);
        color: #fff;
        font: inherit;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        opacity: 0;
        transition: opacity 120ms;
    }
    .celula:hover .apagar {
        opacity: 1;
    }
    .apagar:hover {
        background: var(--luz-vermelho);
    }
    .aviso {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 6px;
        padding: 8px;
        border-radius: 8px;
        background: var(--luz-pop-opaco);
        box-shadow: inset 0 0 0 1px var(--luz-borda-forte);
        color: var(--luz-texto);
        font-size: 11.5px;
        line-height: 1.3;
    }
    .aviso.confirma {
        background: var(--luz-vermelho-lavagem);
        box-shadow: inset 0 0 0 1px var(--luz-vermelho);
    }
    .aviso .botoes {
        display: flex;
        gap: 6px;
    }
    .aviso button {
        height: 22px;
        padding: 0 10px;
        border: 0;
        border-radius: 11px;
        font: inherit;
        font-size: 11px;
        cursor: pointer;
    }
    .aviso .sim {
        background: var(--luz-vermelho);
        color: #fff;
        font-weight: 600;
    }
    .aviso .nao {
        background: var(--luz-campo);
        color: var(--luz-texto);
    }
    .card {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        padding: 4px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .card:hover {
        background: var(--luz-hover);
    }
    .card.on {
        background: var(--luz-hover);
        box-shadow: inset 0 0 0 2px var(--luz-texto);
    }
    .mini {
        position: relative;
        display: block;
        width: 100%;
        aspect-ratio: 16 / 9;
        border-radius: 4px;
        overflow: hidden;
        background: #000;
        pointer-events: none;
    }
    .mini :global(.slide) {
        position: absolute !important;
        inset: 0;
    }
    .nome {
        padding: 0 2px;
        font-size: 12px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .vazio {
        grid-column: 1 / -1;
        margin: 16px 0;
        color: var(--luz-mudo);
        font-size: 12px;
        text-align: center;
    }
    .menuModelo {
        position: fixed;
        z-index: 8500;
        min-width: 160px;
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        background: var(--luz-pop-opaco);
        border-radius: var(--luz-raio-menu);
        box-shadow:
            inset 0 0 0 1px var(--luz-borda-forte),
            var(--luz-sombra-pop);
        outline: none;
    }
    .menuModelo button {
        height: 32px;
        padding: 0 10px;
        border: 0;
        border-radius: var(--luz-raio-campo);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .menuModelo button:hover:not(:disabled) {
        background: var(--luz-hover);
    }
    .menuModelo button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    .novo {
        margin: 8px;
        flex-shrink: 0;
        height: 40px;
        border: 1px dashed var(--luz-borda-forte);
        border-radius: 8px;
        background: var(--luz-campo);
        font: inherit;
        font-size: 13px;
        color: var(--luz-texto);
        cursor: pointer;
    }
</style>
