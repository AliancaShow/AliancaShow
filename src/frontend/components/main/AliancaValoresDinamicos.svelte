<script lang="ts">
    // Valores dinamicos, leva 41 (aprovo André 16/dez, VALORES-mockup.html): UMA janela, em lista, com o catalogo completo em portugues.
    // Abas a esquerda filtram; "Tudo" mostra os grupos que abrem e fecham (lembra como ficou). A busca procura em tudo.
    // Cada linha: nome, previa ao vivo e o codigo. Clique poe no cursor da caixa; Ctrl + clique poe e continua. Enter poe o primeiro; Esc fecha.
    // A grade do FreeShow e o "Todos os codigos (avancado)" sairam: o catalogo (aliancaValoresLogica.ts) lista tudo, com guarda em teste.
    import { onDestroy, onMount, tick } from "svelte"
    import { activeEdit, activePage, activePopup, activeShow, customMetadata, showsCache, special, templates, timers, variables } from "../../stores"
    import { inserirValor, valoresAbertos } from "../../utils/aliancaValoresDinamicos"
    import { ABA_TUDO, catalogoDeValores, fechadosIniciais, filtrarValores, previaDaLista, primeiroValor, type GrupoDeValores, type Valor } from "../../utils/aliancaValoresLogica"
    import { ehModeloDaLista, fichasDosCampos, metadadosGuardados } from "../../utils/aliancaListaLogica"
    import { ultimaListaRecebida } from "../../utils/aliancaSirvoLista"
    import { getVariableNameId, getVariablesIds, replaceDynamicValues } from "../helpers/showActions"
    import { getCustomMetadata } from "../helpers/show"
    import { _show } from "../helpers/shows"

    const CHAVE_FECHADOS = "aliancaValoresFechados"
    const CHAVE_ABA = "aliancaValoresAba"

    const modelo: any = $activeEdit.type === "template" ? ($templates as any)[$activeEdit.id || ""] : null
    const modo: null | "scripture" = $activePage === "edit" && modelo && (modelo.settings?.mode === "scripture" || modelo.category === "scripture") ? "scripture" : null
    const ref = { showId: $activeShow?.id, layoutId: _show().get("settings.activeLayout"), slideIndex: $activeEdit.slide, type: $activePage === "stage" ? "stage" : $activeEdit.type || "show", id: $activeEdit.id, mode: modo }

    // os campos da Lista: da Apresentação da Lista aberta; sem ela, da última Lista recebida (como o painel "Campos desta Lista")
    $: aberta = $activeShow?.id ? ($showsCache as any)[$activeShow.id] : null
    $: metas = [...(aberta?.settings?.aliancaLista ? metadadosGuardados(aberta) : $ultimaListaRecebida?.metas || [])].sort((a: any, b: any) => (a?.ordem ?? 0) - (b?.ordem ?? 0))
    // {lista_*} so vira valor no modelo da Lista (e na Apresentacao da Lista): ai a Lista vai para o topo; no resto fica no fim
    const naLista = ehModeloDaLista(modelo) || (!modelo && $activePage === "edit" && !!($activeShow?.id && ($showsCache as any)[$activeShow.id]?.settings?.aliancaLista))

    function montar(_t: any, _v: any, _m: any, _s: any, m: any[]): GrupoDeValores[] {
        const vars = Object.values(($variables as any) || {}).filter((x: any) => x?.name)
        let meta: string[] = []
        try {
            meta = Object.keys(getCustomMetadata())
        } catch {
            meta = []
        }
        return catalogoDeValores({
            emModeloDeBiblia: modo === "scripture",
            emModeloDaLista: naLista,
            cronometros: Object.values(($timers as any) || {}).map((x: any) => x?.name),
            variaveis: { ids: getVariablesIds(true), nomes: Object.fromEntries(vars.map((x: any) => [getVariableNameId(x.name), x.name])) },
            metadados: meta,
            rss: (($special as any)?.dynamicRSS || []).map((x: any) => x?.name),
            camposDaLista: fichasDosCampos(m)
        })
    }
    $: catalogo = montar($timers, $variables, $customMetadata, $special, metas)

    const ler = (chave: string) => {
        try {
            return JSON.parse(localStorage.getItem(chave) || "null")
        } catch {
            return null
        }
    }
    const gravar = (chave: string, valor: unknown) => {
        try {
            localStorage.setItem(chave, JSON.stringify(valor))
        } catch {
            /* sem disco: so nao lembra */
        }
    }

    // `catalogo` e reativo (so existe depois do 1o ciclo): o guardado entra no 1o ciclo, e a aba que nao existe mais volta a "Tudo"
    let fechados: { [id: string]: boolean } | null = null
    $: if (!fechados) fechados = fechadosIniciais(catalogo, ler(CHAVE_FECHADOS))
    const abaGuardada = ler(CHAVE_ABA)
    let aba: string = typeof abaGuardada === "string" && abaGuardada ? abaGuardada : ABA_TUDO
    let busca = ""
    let campo: HTMLInputElement | undefined
    let aviso = ""

    $: if (aba !== ABA_TUDO && !catalogo.some((g) => g.id === aba)) aba = ABA_TUDO
    $: buscando = busca.trim().length >= 2
    $: mostrados = filtrarValores(catalogo, aba, busca)
    $: total = catalogo.reduce((n, g) => n + g.valores.length, 0)
    const fechado = (g: GrupoDeValores, f: typeof fechados, a: string, b: boolean) => !b && a === ABA_TUDO && !!f?.[g.id]

    function escolherAba(id: string) {
        aba = id
        gravar(CHAVE_ABA, id)
        campo?.focus()
    }
    function alternar(id: string) {
        fechados = { ...(fechados || {}), [id]: !fechados?.[id] }
        gravar(CHAVE_FECHADOS, fechados)
    }

    // previa ao vivo (hora, video...) a cada segundo
    let tique = 0
    const relogio = setInterval(() => tique++, 1000)
    onDestroy(() => clearInterval(relogio))
    function previaDe(x: Valor, _t: number, m: any[]): { html: boolean; texto: string } {
        if (x.codigo.startsWith("{lista_")) return { html: false, texto: previaDaLista(x.codigo, m[0]) }
        try {
            return { html: true, texto: replaceDynamicValues(x.codigo, ref, _t, true) }
        } catch {
            return { html: false, texto: "" }
        }
    }
    const vazio = (t: string) =>
        !String(t || "")
            .replace(/<[^>]*>/g, "")
            .trim()

    onMount(async () => {
        await tick()
        campo?.focus()
    })

    function por(x: Valor, manter: boolean) {
        const ok = inserirValor(x.codigo, manter)
        if (!ok) aviso = "Não deu para pôr o valor: clique com o botão direito dentro da caixa de texto e tente de novo."
        else if (manter) aviso = `“${x.rotulo}” posto. Ctrl + clique põe mais um.`
        if (manter) campo?.focus()
    }
    function fechar() {
        valoresAbertos.set(null)
    }
    function abrirOpcoes() {
        valoresAbertos.set(null)
        activePopup.set("manage_dynamic_values")
    }
    function teclar(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Escape") {
            e.preventDefault()
            fechar()
            return
        }
        if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault()
            const primeiro = primeiroValor(mostrados, fechados || {}, aba, busca)
            if (primeiro) por(primeiro, e.ctrlKey)
        }
    }
</script>

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="fundo" data-acao="valores-dinamicos" on:mousedown|self={fechar} on:keydown|stopPropagation>
    <div class="janela" role="dialog" aria-label="Valores dinâmicos">
        <div class="topo">
            <span class="titulo">Valores dinâmicos</span>
            <input bind:this={campo} class="edit busca" type="search" placeholder="Procurar em tudo (ex.: hora, próximo, nome, lista_foto)" bind:value={busca} on:keydown={teclar} data-acao="valores-busca" />
            <button type="button" class="x" title="Fechar (Esc)" data-acao="valores-fechar" on:click={fechar}>×</button>
        </div>
        <div class="meio">
            <div class="abas" role="tablist">
                <button type="button" role="tab" class="aba" class:on={aba === ABA_TUDO && !buscando} data-acao="valores-aba" data-aba={ABA_TUDO} tabindex="-1" on:mousedown|preventDefault on:click={() => escolherAba(ABA_TUDO)}>
                    <span>Tudo</span><i>{total}</i>
                </button>
                <span class="sep" />
                {#each catalogo as g (g.id)}
                    <button type="button" role="tab" class="aba" class:on={aba === g.id && !buscando} data-acao="valores-aba" data-aba={g.id} tabindex="-1" on:mousedown|preventDefault on:click={() => escolherAba(g.id)}>
                        <span>{g.rotulo}</span><i>{g.valores.length}</i>
                    </button>
                {/each}
            </div>
            <div class="corpo">
                {#if buscando}<p class="buscou">Procurando em tudo</p>{/if}
                {#each mostrados as g (g.id)}
                    {@const f = fechado(g, fechados, aba, buscando)}
                    <div class="grupo" data-grupo={g.id}>
                        <button type="button" class="cab" data-acao="valores-grupo" data-grupo={g.id} tabindex="-1" disabled={aba !== ABA_TUDO || buscando} on:mousedown|preventDefault on:click={() => alternar(g.id)}>
                            {#if aba === ABA_TUDO && !buscando}<span class="seta">{f ? "▸" : "▾"}</span>{/if}
                            <span>{g.rotulo}</span><i>{g.valores.length}</i>
                        </button>
                        {#if !f}
                            {#each g.valores as x (x.id)}
                                {@const previa = previaDe(x, tique, metas)}
                                <button type="button" class="linha" data-acao="valor-pt" data-valor={x.codigo} title="Clique: põe na caixa, no lugar do cursor. Ctrl + clique: põe e continua aqui." on:mousedown|preventDefault on:click={(e) => por(x, e.ctrlKey || e.metaKey)}>
                                    <span class="rotulo">{x.rotulo}</span>
                                    <span class="previa">
                                        {#if !vazio(previa.texto)}{#if previa.html}{@html previa.texto}{:else}{previa.texto}{/if}{:else if x.exemplo}<i>ex.: {x.exemplo}</i>{:else}<i class="nada">—</i>{/if}
                                    </span>
                                    <code>{x.codigo}</code>
                                </button>
                            {/each}
                            {#if g.dica}<p class="dica">{g.dica}</p>{/if}
                        {/if}
                    </div>
                {:else}
                    <p class="vazio">Nada com esse nome.</p>
                {/each}
            </div>
        </div>
        <div class="pe">
            <span>{aviso || "Clique: põe e fecha · Ctrl + clique: põe e continua · Enter: põe o primeiro da busca · Esc: fecha"}</span>
            <button type="button" class="link" data-acao="valores-rss" on:click={abrirOpcoes}>Notícias (RSS)…</button>
        </div>
    </div>
</div>

<style>
    .fundo {
        position: fixed;
        inset: 0;
        z-index: 5000;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.45);
    }
    .janela {
        width: min(1000px, calc(100vw - 40px));
        height: min(680px, calc(100vh - 60px));
        display: flex;
        flex-direction: column;
        border-radius: var(--luz-raio-menu, 10px);
        background: var(--luz-pop-opaco, #222);
        box-shadow:
            var(--luz-sombra-pop, 0 10px 40px rgba(0, 0, 0, 0.5)),
            inset 0 0 0 1px var(--luz-borda, #444);
        color: var(--luz-texto, #fff);
        overflow: hidden;
    }
    .topo {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 14px;
        border-bottom: 1px solid var(--luz-linha, #333);
    }
    .titulo {
        font-size: 15px;
        font-weight: 650;
        white-space: nowrap;
    }
    .busca {
        flex: 1;
        min-width: 0;
        height: 32px;
        padding: 0 10px;
        border: 1px solid var(--luz-borda, #444);
        border-radius: 8px;
        background: var(--luz-campo, transparent);
        color: var(--luz-texto, #fff);
        font: inherit;
        font-size: 13px;
    }
    .busca:focus {
        outline: none;
        border-color: var(--luz-texto, #fff);
    }
    .x {
        width: 28px;
        height: 28px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--luz-texto, #fff);
        font-size: 20px;
        cursor: pointer;
    }
    .meio {
        display: flex;
        flex: 1;
        min-height: 0;
    }
    .abas {
        display: flex;
        flex-direction: column;
        width: 210px;
        flex: 0 0 210px;
        padding: 6px 0;
        overflow-y: auto;
        border-right: 1px solid var(--luz-linha, #333);
    }
    .aba {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 14px;
        border: 0;
        border-left: 3px solid transparent;
        background: transparent;
        color: var(--luz-mudo, #bbb);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .aba.on {
        border-left-color: var(--luz-texto, #fff);
        background: var(--luz-hover, rgba(255, 255, 255, 0.08));
        color: var(--luz-texto, #fff);
    }
    .aba i,
    .cab i {
        font-style: normal;
        font-size: 11px;
        color: var(--luz-mudo, #888);
        opacity: 0.8;
    }
    .sep {
        height: 1px;
        margin: 6px 0;
        background: var(--luz-linha, #333);
    }
    .corpo {
        display: block;
        flex: 1;
        min-width: 0;
        overflow-y: auto;
        padding-bottom: 10px;
    }
    .grupo {
        border-bottom: 1px solid var(--luz-linha, #333);
    }
    .cab {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 8px 14px;
        border: 0;
        background: var(--luz-pop-opaco, #222);
        color: var(--luz-mudo, #aaa);
        font: inherit;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        text-align: left;
        cursor: pointer;
    }
    .cab:disabled {
        cursor: default;
        opacity: 1;
    }
    .cab i {
        text-transform: none;
        letter-spacing: 0;
    }
    .seta {
        width: 10px;
    }
    .linha {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 220px) minmax(0, 250px);
        gap: 12px;
        align-items: center;
        width: 100%;
        padding: 6px 14px 6px 32px;
        border: 0;
        background: transparent;
        color: var(--luz-texto, #fff);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .x:hover,
    .aba:hover,
    .linha:hover {
        background: var(--luz-hover, rgba(255, 255, 255, 0.08));
    }
    .rotulo,
    .previa,
    code {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
    }
    .previa {
        display: block;
        font-size: 12px;
        color: var(--luz-mudo, #bbb);
    }
    .previa :global(*) {
        display: inline !important;
        background: none !important;
        color: inherit !important;
        font-size: inherit !important;
        padding: 0 !important;
    }
    .nada {
        opacity: 0.5;
    }
    code {
        font-family: Consolas, monospace;
        font-size: 11.5px;
        color: var(--luz-mudo, #999);
    }
    .dica,
    .buscou,
    .vazio {
        margin: 0;
        padding: 4px 14px 10px 32px;
        font-size: 12px;
        color: var(--luz-mudo, #aaa);
    }
    .buscou {
        padding: 8px 14px 0;
    }
    .vazio {
        padding: 30px 14px;
        text-align: center;
    }
    .pe {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: 0;
        padding: 8px 14px;
        border-top: 1px solid var(--luz-linha, #333);
        font-size: 12px;
        color: var(--luz-mudo, #aaa);
    }
    .link {
        border: 0;
        background: none;
        color: var(--luz-mudo, #aaa);
        font: inherit;
        font-size: 12px;
        text-decoration: underline;
        cursor: pointer;
        white-space: nowrap;
    }
</style>
