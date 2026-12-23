<script lang="ts">
    // Configuracoes > Telas, coluna "Conteudo" (leva 44): o que ESTA tela mostra. Tudo aqui mora no Visual (o que vale, ou o que esta sendo
    // editado sem valer) e quem escreve e o aplicador: o modelo espera o proximo slide, camada e fundo valem na hora.
    import { outputs, special, stageShows, styles, templates } from "../../stores"
    import { ajusteAchado, visualEmEdicao } from "../../utils/aliancaConfigSecao"
    import { abrirGaleria } from "../../utils/aliancaGaleria"
    import { abrirModelosDeRetorno } from "../../utils/aliancaModelosRetorno"
    import { mudarCasa, mudarLinha, mudarVisual, visualPendente } from "../../utils/aliancaVisualAplicador"
    import { casaDe, CAMPO_LINGUA, COLUNAS, lerVisuais, linguaNaSaida, planoDeEscrita, saidaEhNdi, SLIDE, textoDoProblema, visualAtivo, type Coluna, type Visual } from "../../utils/aliancaVisualLogica"
    import TemplateSlide from "../drawer/pages/TemplateSlide.svelte"
    import { clone, keysToID } from "../helpers/array"
    import AliancaCfgChave from "./AliancaCfgChave.svelte"
    import AliancaCfgEscolha from "./AliancaCfgEscolha.svelte"
    import AliancaCfgGrupo from "./AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "./AliancaCfgLinha.svelte"

    export let id: string

    $: ativo = visualAtivo($special)
    $: v = (lerVisuais($special).find((x) => x.id === $visualEmEdicao) || ativo) as Visual | null
    $: valendo = !!v && v.id === ativo?.id
    $: saida = $outputs[id] as any
    $: retorno = !!saida?.stageOutput
    $: linha = (v?.saidas?.[id] || {}) as any
    $: ap = linha.aparencia || {}
    $: problemas = v ? planoDeEscrita(v, $outputs, $styles, $templates, $stageShows).problemas : []

    // ---- modelos
    const NOMES: { [c in Coluna]: { nome: string; ajuste: string; tipo: "letra" | "biblia"; neutra: string } } = {
        musica: { nome: "Modelo da letra", ajuste: "modelo-letra", tipo: "letra", neutra: "O de cada música" },
        biblia: { nome: "Modelo da Bíblia", ajuste: "modelo-biblia", tipo: "biblia", neutra: "O de cada passagem" }
    }
    const espera = (campo: string, p: { chaves: Set<string> }, estilo: string) => valendo && p.chaves.has(`estilo:${estilo}:${campo}`)
    const problemaDe = (c: Coluna, ps: any[]) => {
        const p = ps.find((x) => x.tipo === "modeloSumiu" && x.saida === id && x.coluna === c)
        return p ? textoDoProblema(p, { saida: (s: string) => ($outputs as any)[s]?.name || s }) : ""
    }
    function escolher(tipo: "letra" | "biblia", e: MouseEvent) {
        abrirGaleria({ tipo, saidaId: id, ancora: e.currentTarget as HTMLElement })
    }
    $: modelos = keysToID($templates || {})
        .map((t: any) => ({ value: t.id, label: t.name || "Sem nome" }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"))
    const opcoes = (neutra: string, ms: { value: string; label: string }[]) => [{ value: SLIDE as string, label: neutra }, ...ms]

    // ---- camadas e fundo
    const CAMADAS = [
        { id: "background", nome: "Fundo", ajuste: "camada-fundo", dica: "" },
        { id: "slide", nome: "Letra", ajuste: "camada-letra", dica: "" },
        { id: "overlays", nome: "Chamadas e avisos", ajuste: "camada-avisos", dica: "" }
    ]
    const TODAS = CAMADAS.map((c) => c.id)
    $: camadas = (Array.isArray(ap.layers) ? ap.layers : TODAS) as string[]
    function mudarAp(campo: string, valor: any) {
        if (!v) return
        mudarLinha(v.id, id, (l) => {
            const a = { ...(l.aparencia || {}) }
            if (valor === undefined) delete a[campo]
            else a[campo] = valor
            l.aparencia = a
        })
    }
    const camada = (c: string, ligar: boolean) =>
        mudarAp(
            "layers",
            TODAS.filter((x) => (x === c ? ligar : camadas.includes(x)))
        )
    let mais = false
    let maisDe = ""
    $: if (id !== maisDe) [mais, maisDe] = [false, id]
    $: if ($ajusteAchado === "cor-fundo") mais = true
    $: transparente = ap.background === "transparent"
    const arquivo = (c: string) =>
        String(c || "")
            .split(/[\\/]/)
            .pop()

    // ---- segunda lingua: a pilula do topo liga; aqui so se a tela participa. NDI nunca
    $: ndi = saidaEhNdi(saida)
    $: lingua = linguaNaSaida(v, id, saida)
    const mudarLingua = (sim: boolean) => v && !ndi && mudarLinha(v.id, id, (l) => (l.lingua = sim ? "sim" : "nao"))

    // ---- retorno
    $: palcos = keysToID($stageShows || {})
        .map((s: any) => ({ value: s.id, label: s.name || "Sem nome" }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"))
    $: palco = v?.retorno?.[id] || (valendo ? String(saida?.stageOutput || "") : "")
    function mudarPalco(novo: string) {
        if (!v) return
        const n = clone(v) as Visual
        n.retorno[id] = novo || null
        mudarVisual(n)
    }
</script>

<div class="col" data-acao="saida-conteudo">
    <AliancaCfgGrupo titulo="Conteúdo">
        <svelte:fragment slot="antes">
            {#if v && !valendo}<p class="nota" data-acao="visual-fora-do-ar">Mudando “{v.nome}”, que não está em uso</p>{/if}
        </svelte:fragment>
        {#if !v}
            <AliancaCfgLinha nome="Carregando…" />
        {:else if retorno}
            <AliancaCfgLinha nome="Modelo do palco" ajuste="modelo-palco" dica={$visualPendente.chaves.has(`retorno:${id}`) ? "Vale no próximo slide" : ""}>
                <AliancaCfgEscolha rotulo="Modelo do palco" acao="retorno-modelo" sumiu="Modelo apagado" valor={palco} opcoes={valendo ? palcos : [{ value: "", label: "Não muda" }, ...palcos]} on:muda={(e) => mudarPalco(e.detail)} />
                <button type="button" class="luz-bt" data-acao="retorno-editar" disabled={!$stageShows[palco]} on:click={() => abrirModelosDeRetorno(palco)}>Editar</button>
            </AliancaCfgLinha>
        {:else}
            {#each COLUNAS as c (c.id)}
                {@const n = NOMES[c.id]}
                {@const casa = casaDe(v, id, c.id)}
                {@const m = casa === SLIDE ? null : $templates[casa]}
                {@const ruim = problemaDe(c.id, problemas)}
                {#if valendo}
                    <div class="cfgLinha" class:achado={$ajusteAchado === n.ajuste} data-ajuste={n.ajuste}>
                        <button type="button" class="modelo" data-acao="modelo-{c.id}" aria-haspopup="dialog" on:click={(e) => escolher(n.tipo, e)}>
                            <span class="mini"
                                >{#if m}{#key casa}<TemplateSlide templateId={casa} template={m} preview />{/key}{/if}</span
                            >
                            <span class="tx">
                                {n.nome}
                                <small class:alerta={!!ruim}>{ruim || (m ? m.name || "Sem nome" : n.neutra)}</small>
                                {#if espera(c.campo, $visualPendente, saida?.style)}<small data-acao="modelo-espera">Vale no próximo slide</small>{/if}
                            </span>
                        </button>
                    </div>
                {:else}
                    <AliancaCfgLinha nome={n.nome} ajuste={n.ajuste} dica={ruim} alerta={!!ruim}>
                        <AliancaCfgEscolha rotulo={n.nome} acao="casa-{c.id}" valor={casa} opcoes={opcoes(n.neutra, modelos)} on:muda={(e) => v && mudarCasa(v.id, id, c.id, e.detail)} />
                    </AliancaCfgLinha>
                {/if}
            {/each}
            <AliancaCfgLinha nome="Segunda língua" ajuste="segunda-lingua" dica={ndi ? "Nunca vai na NDI" : espera(CAMPO_LINGUA, $visualPendente, saida?.style) ? "Vale no próximo slide" : ""}>
                <AliancaCfgChave rotulo="Segunda língua" acao="visual-lingua" ligada={lingua} travada={ndi} on:muda={(e) => mudarLingua(e.detail)} />
            </AliancaCfgLinha>
            {#each CAMADAS as c (c.id)}
                <AliancaCfgLinha nome={c.nome} ajuste={c.ajuste}>
                    <AliancaCfgChave rotulo={c.nome} acao="camada-{c.id}" ligada={camadas.includes(c.id)} on:muda={(e) => camada(c.id, e.detail)} />
                </AliancaCfgLinha>
            {/each}
            <AliancaCfgLinha nome="Cor do fundo" ajuste="cor-fundo">
                <button type="button" class="luz-bt" data-acao="visual-aparencia" aria-expanded={mais} on:click={() => (mais = !mais)}>{mais ? "Fechar" : "Mudar"}</button>
                <div slot="mais">
                    {#if mais}
                        <div class="dentro" data-aparencia={id}>
                            <AliancaCfgLinha nome="Cor" dica="Quando não há foto nem vídeo">
                                <input class="edit cor" type="color" aria-label="Cor do fundo" data-acao="fundo-cor" value={ap.background && !transparente ? ap.background : "#000000"} disabled={transparente} on:change={(e) => mudarAp("background", e.currentTarget.value)} />
                            </AliancaCfgLinha>
                            <AliancaCfgLinha nome="Transparente" dica="Para o OBS pôr a letra sobre a câmera">
                                <AliancaCfgChave rotulo="Fundo transparente" acao="fundo-transparente" ligada={transparente} on:muda={(e) => mudarAp("background", e.detail ? "transparent" : "#000000")} />
                            </AliancaCfgLinha>
                            <AliancaCfgLinha nome="Tirar o fundo quando há letra">
                                <AliancaCfgChave rotulo="Tirar o fundo quando há letra" acao="fundo-sem-letra" ligada={!!ap.clearStyleBackgroundOnText} on:muda={(e) => mudarAp("clearStyleBackgroundOnText", e.detail)} />
                            </AliancaCfgLinha>
                            {#if ap.backgroundImage}
                                <AliancaCfgLinha nome="Imagem de fundo" dica={arquivo(ap.backgroundImage)}>
                                    <button type="button" class="luz-bt" data-acao="fundo-imagem-tirar" on:click={() => mudarAp("backgroundImage", undefined)}>Tirar</button>
                                </AliancaCfgLinha>
                            {/if}
                        </div>
                    {/if}
                </div>
            </AliancaCfgLinha>
        {/if}
    </AliancaCfgGrupo>
</div>

<style>
    .col {
        min-width: 0;
    }
    .nota {
        white-space: normal;
        margin: 0 0 8px;
        padding: 10px 16px;
        border-radius: var(--luz-raio-cartao);
        background: var(--luz-ambar-lavagem);
        color: var(--luz-ambar);
        font-size: 13px;
        font-weight: 600;
    }
    .modelo {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 10px 12px 10px 16px;
        border: 0;
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        text-align: left;
        cursor: pointer;
    }
    .modelo:hover,
    .achado .modelo {
        background: var(--luz-hover);
    }
    .achado .modelo {
        background: var(--luz-gelo-lavagem);
    }
    .modelo:focus-visible {
        outline: 2px solid var(--luz-anel);
        outline-offset: -2px;
    }
    .mini {
        position: relative;
        width: 104px;
        aspect-ratio: 16 / 9;
        flex-shrink: 0;
        overflow: hidden;
        border-radius: var(--luz-raio-thumb);
        background: var(--luz-poco-opaco);
        box-shadow: var(--luz-imagem-sombra);
        pointer-events: none;
    }
    .tx {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .tx small {
        display: block;
        font-size: 13px;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .tx small.alerta {
        color: var(--luz-ambar);
    }
    .dentro {
        border-top: 1px solid var(--luz-linha);
        padding-left: 12px;
    }
    .cor {
        width: 44px;
        height: 28px;
        padding: 2px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-entrada);
        cursor: pointer;
    }
    .cor:disabled {
        opacity: 0.4;
    }
</style>
