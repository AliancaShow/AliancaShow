<script lang="ts">
    // Configuracoes (leva 44, desenho 6): cinco secoes a esquerda, a pagina a direita. Tudo vale na hora e vai ao disco sozinho: nao ha Salvar
    // nem Descartar. "Voltar como estava" (AliancaCfgPagina) so aparece quando a pagina mudou algo desde que abriu.
    // Quem abre de fora segue escrevendo `settingsTab` (as chaves de antes) e `configSecao`; aliancaConfigSecao diz em que secao cada uma mora.
    import { onDestroy, onMount, setContext, tick } from "svelte"
    import { writable } from "svelte/store"
    import type { SettingsTabs } from "../../../types/Tabs"
    import { activePopup, activeProfile, contextActive, currentOutputSettings, outputDisplay, outputs, profiles, quickSearchActive, selected, settingsTab, styles, topContextActive } from "../../stores"
    import { buscarAjustes, type Ajuste } from "../../utils/aliancaConfigBusca"
    import { iniciarRascunho, marcarGestoNaPagina, pararRascunho, voltarComoEstava } from "../../utils/aliancaConfigRascunho"
    import { ajusteAchado, chaveLiberada, configSecao, secaoDaAba, secoesDoPerfil, SECOES, telasDestravadas, visualEmEdicao, type Secao } from "../../utils/aliancaConfigSecao"
    import { lerTelasDoSistema, telasDoSistema } from "../../utils/aliancaConfigTelas"
    import { galeria } from "../../utils/aliancaGaleria"
    import { telaTrava, monitorDesconectado } from "../../utils/aliancaSaidasLogica"
    import { sirvo } from "../../utils/aliancaSirvo"
    import { escFechou } from "../../utils/aliancaToque"
    import { aplicarVisualAtivo, cancelarPendenciasDoVisual, gravarVisuais, limparOQueSobrou, pedidoDasTelas } from "../../utils/aliancaVisualAplicador"
    import { startAutosave } from "../../utils/common"
    import { startRemoteController, stopRemoteController } from "../../utils/remoteController"
    import { clone } from "../helpers/array"
    import AliancaCfgAudio from "./AliancaCfgAudio.svelte"
    import AliancaCfgSistema from "./AliancaCfgSistema.svelte"
    import AliancaCfgTelas from "./AliancaCfgTelas.svelte"
    import Connection from "./tabs/Connection.svelte"
    import General from "./tabs/General.svelte"

    export let fechar: () => void

    // ---- secoes e perfil
    $: acesso = $activeProfile ? ($profiles[$activeProfile]?.access?.settings as { [k: string]: string } | undefined) : undefined
    let mostrarPerfis = false
    $: visiveis = secoesDoPerfil(acesso)
    // perfil que esconde tudo: sobra so "Quem usa", para dar para trocar de perfil (como antes)
    $: lista = visiveis.length && !mostrarPerfis ? visiveis : SECOES.filter((s) => s.id === "sistema" || visiveis.includes(s))
    $: pedida = secaoDaAba($settingsTab)
    $: secao = (lista.some((s) => s.id === pedida) ? pedida : lista[0].id) as Secao
    $: soPerfis = !visiveis.length || mostrarPerfis

    function ir(id: Secao) {
        const s = SECOES.find((x) => x.id === id)!
        configSecao.set("")
        settingsTab.set(s.aba)
    }
    // pedido de fora ("visual"): a secao Telas ja mostra; "sirvo" e "remote" quem consome e Conexoes
    $: if ($configSecao === "visual") configSecao.set("")

    // ---- pontos de aviso
    $: telasRuins = Object.values($outputs).some((o: any) => o?.enabled !== false && monitorDesconectado(o, $telasDoSistema.telas, $outputs as any, $telasDoSistema.cabine))
    $: sirvoRuim = $sirvo.status === "caido" || $sirvo.status === "chave_invalida"
    const ruim = (id: Secao, telas: boolean, sv: boolean) => (id === "telas" && telas) || (id === "conexoes" && sv)

    // ---- busca
    let texto = ""
    let campo: HTMLInputElement
    let tAchado: ReturnType<typeof setTimeout> | null = null
    $: achados = buscarAjustes(texto, (a) => chaveLiberada(acesso, a.chave) && lista.some((s) => s.id === a.secao))
    async function abrirAjuste(a: Ajuste) {
        texto = ""
        const serve = (o: any) => !!o && (!a.papel || (a.papel === "retorno") === !!o.stageOutput) && (!a.janela || !o.invisible)
        if ((a.papel || a.janela) && !serve($outputs[$currentOutputSettings || ""])) {
            const id = Object.entries($outputs).find(([, o]) => serve(o) && o.enabled !== false)?.[0] || Object.entries($outputs).find(([, o]) => serve(o))?.[0]
            if (id) currentOutputSettings.set(id)
            else dizer(a.papel === "retorno" ? "Nenhuma tela mostra o retorno" : "Nenhuma tela tem esse ajuste", 5000)
        }
        ir(a.secao)
        ajusteAchado.set("")
        await tick()
        ajusteAchado.set(a.ajuste)
        if (tAchado) clearTimeout(tAchado)
        tAchado = setTimeout(() => ajusteAchado.set(""), 4000)
    }

    // ---- Voltar como estava
    const aviso = writable("")
    let tAviso: ReturnType<typeof setTimeout> | null = null
    function dizer(t: string, ms = 4000) {
        aviso.set(t)
        if (tAviso) clearTimeout(tAviso)
        tAviso = setTimeout(() => aviso.set(""), ms)
    }
    let estilosDaAbertura: { [id: string]: any } = {}
    function voltar() {
        const antes = pedidoDasTelas()
        const { presos } = voltarComoEstava({
            visual: (visuais, ativo) => {
                // o que esperava o proximo slide sai da fila e volta a ser pedido pelo aplicador: nada pula para o telao
                cancelarPendenciasDoVisual()
                if (visuais) gravarVisuais(visuais, ativo)
                aplicarVisualAtivo()
                limparOQueSobrou(antes, estilosDaAbertura)
            },
            travada: (id) => telaTrava($outputs[id] as any, $outputDisplay) && !$telasDestravadas[id],
            relogioDeSalvar: startAutosave,
            clicker: (ligado) => void (ligado ? startRemoteController() : stopRemoteController())
        })
        visualEmEdicao.set("")
        dizer(presos ? "Voltou, menos a saída da tela que está no ar: destrave primeiro" : "Voltou como estava", presos ? 7000 : 4000)
    }
    setContext("aliancaConfig", { voltar, fechar, aviso, dizer })

    // ---- so conta o gesto feito aqui ou numa janela que a pagina abriu; nunca a barra do topo e as janelinhas dela
    const DAQUI = '[data-acao="config-painel"], [data-acao^="cfg-"], [data-acao^="galeria"], .popup, .contextMenu, .menuEsc'
    function gesto(e: Event) {
        const alvo = e.target instanceof Element ? e.target : null
        if (alvo?.closest(DAQUI)) marcarGestoNaPagina()
    }

    // ---- teclas
    const emCampo = (e: Event) => !!(e.target as Element | null)?.closest?.('.edit, select, input, textarea, [contenteditable="true"]')
    function aoEsc(e: KeyboardEvent) {
        if (e.key !== "Escape" || $activePopup || $galeria || $contextActive || $topContextActive || $quickSearchActive || document.querySelector(".luz-janelinha:not(.fechada), .luz-janela, .menuEsc")) return
        // um Esc = uma coisa: no campo, limpa a busca e solta o cursor; fora dele, fecha. Nunca chega ao telao
        e.preventDefault()
        e.stopImmediatePropagation()
        const foco = document.activeElement as HTMLElement | null
        if (foco && emCampo({ target: foco } as any)) {
            if (foco === campo) texto = ""
            foco.blur()
        } else {
            // a pagina fechou: o Esc seguinte espera a trava de 700 ms, para nunca limpar o telao
            fechar()
            escFechou(true)
        }
    }
    function tecla(e: KeyboardEvent) {
        if (emCampo(e) || e.ctrlKey || e.metaKey || $activePopup || $galeria || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return
        e.preventDefault()
        const i = lista.findIndex((s) => s.id === secao)
        const n = i + (e.key === "ArrowDown" ? 1 : -1)
        if (n >= lista.length && !chaveLiberada(acesso, "profiles")) mostrarPerfis = true
        ir(lista[Math.max(0, Math.min(lista.length - 1, n))].id)
    }

    const EVENTOS = ["input", "change", "click", "keydown", "pointerup"]
    let relogio: ReturnType<typeof setInterval> | null = null
    onMount(() => {
        telasDestravadas.set({})
        visualEmEdicao.set("")
        estilosDaAbertura = clone($styles)
        iniciarRascunho()
        EVENTOS.forEach((n) => window.addEventListener(n, gesto, true))
        window.addEventListener("keydown", aoEsc, true)
        lerTelasDoSistema()
        relogio = setInterval(lerTelasDoSistema, 4000)
    })
    onDestroy(() => {
        // o cartao da tela fica selecionado ao clicar; levado para Mostrar, faria o Esc e o F2 soltarem a selecao em vez de limpar o telao
        if ($selected.id === "output") selected.set({ id: null, data: [] })
        EVENTOS.forEach((n) => window.removeEventListener(n, gesto, true))
        window.removeEventListener("keydown", aoEsc, true)
        if (relogio) clearInterval(relogio)
        if (tAviso) clearTimeout(tAviso)
        if (tAchado) clearTimeout(tAchado)
        ajusteAchado.set("")
        visualEmEdicao.set("")
        configSecao.set("")
        pararRascunho()
    })

    const ICONES: { [s in Secao]: string } = {
        telas: '<rect x="2" y="3" width="14" height="9" rx="1"/><path d="M6 15h6M9 12v3"/>',
        audio: '<path d="M3 7v4h3l4 3V4L6 7zM13 6.5a4 4 0 0 1 0 5"/>',
        conexoes: '<path d="M7 11l4-4M6 8 4 10a2.8 2.8 0 0 0 4 4l2-2M12 10l2-2a2.8 2.8 0 0 0-4-4L8 6"/>',
        preferencias: '<path d="M3 5h7M14 5h1M3 13h1M8 13h7"/><circle cx="12" cy="5" r="2"/><circle cx="6" cy="13" r="2"/>',
        sistema: '<path d="M3 5v8c0 1.1 2.7 2 6 2s6-.9 6-2V5"/><ellipse cx="9" cy="5" rx="6" ry="2"/>'
    }
    const abaDe = (s: { aba: SettingsTabs }) => s.aba
</script>

<svelte:window on:keydown={tecla} />

<div class="conf" data-acao="config-painel">
    <aside class="painel esq">
        <h2>Configurações</h2>
        <div class="busca">
            <input class="luz-entrada edit" type="search" placeholder="Buscar ajuste" aria-label="Buscar ajuste" data-acao="config-busca" spellcheck="false" bind:this={campo} bind:value={texto} on:keydown={(e) => e.key === "Enter" && achados[0] && abrirAjuste(achados[0])} />
        </div>
        {#if texto.trim()}
            <div class="itens" data-acao="config-achados">
                {#each achados as a (a.ajuste)}
                    <button type="button" class="achado" data-vai={a.ajuste} on:click={() => abrirAjuste(a)}>{a.nome}<small>{SECOES.find((s) => s.id === a.secao)?.nome}</small></button>
                {:else}
                    <p>Nada com esse nome</p>
                {/each}
            </div>
        {:else}
            <nav class="itens" data-acao="config-lista">
                {#each lista as s (s.id)}
                    <button type="button" class="it" class:on={secao === s.id} data-aba={abaDe(s)} data-secao={s.id} aria-current={secao === s.id ? "page" : undefined} on:click={() => ir(s.id)}>
                        <svg viewBox="0 0 18 18" aria-hidden="true">{@html ICONES[s.id]}</svg>
                        {s.nome}
                        {#if ruim(s.id, telasRuins, sirvoRuim)}<i title={s.id === "telas" ? "Uma tela está sem o monitor dela" : "O Sirvo está sem conexão"}></i>{/if}
                    </button>
                {/each}
            </nav>
        {/if}
    </aside>
    <main class="painel dir" data-secao={secao}>
        {#if secao === "telas"}
            <AliancaCfgTelas {acesso} />
        {:else if secao === "audio"}
            <AliancaCfgAudio />
        {:else if secao === "conexoes"}
            <Connection />
        {:else if secao === "preferencias"}
            <General />
        {:else}
            <AliancaCfgSistema {acesso} {soPerfis} />
        {/if}
    </main>
</div>

<style>
    .conf {
        flex: 1;
        min-width: 0;
        min-height: 0;
        display: grid;
        grid-template-columns: 320px minmax(0, 1fr);
        gap: 8px;
        color: var(--luz-texto);
        font-size: 14px;
    }
    @media (max-width: 1500px) {
        .conf {
            grid-template-columns: 232px minmax(0, 1fr);
        }
    }
    .painel {
        min-height: 0;
        min-width: 0;
        display: flex;
        flex-direction: column;
        border-radius: var(--luz-raio-cartao);
        background: var(--luz-superficie);
        box-shadow: var(--luz-superficie-sombra);
        overflow: hidden;
    }
    h2 {
        margin: 0;
        padding: 16px 16px 12px;
        font-size: 15px;
        font-weight: 650;
        color: var(--luz-texto);
    }
    .busca {
        padding: 0 16px 12px;
    }
    .busca input {
        width: 100%;
        height: 36px;
        box-sizing: border-box;
    }
    .busca input::-webkit-search-cancel-button {
        display: none;
    }
    .itens {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 0 8px 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .it,
    .achado {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        min-height: 40px;
        padding: 0 12px;
        border: 0;
        border-radius: var(--luz-raio-botao);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
    }
    .achado {
        min-height: 36px;
        font-weight: 500;
    }
    .it:hover,
    .achado:hover {
        background: var(--luz-hover);
    }
    .it.on {
        background: var(--luz-bt);
        box-shadow: var(--luz-bt-sombra);
    }
    .it:focus-visible,
    .achado:focus-visible {
        outline: 2px solid var(--luz-anel);
        outline-offset: -2px;
    }
    .it svg {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linecap: round;
        stroke-linejoin: round;
        color: var(--luz-medio);
    }
    .it i {
        margin-left: auto;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--luz-ambar);
    }
    .achado small {
        margin-left: auto;
        font-size: 13px;
        font-weight: 400;
        color: var(--luz-mudo);
        white-space: nowrap;
    }
    p {
        margin: 0;
        padding: 8px 12px;
        color: var(--luz-mudo);
    }
</style>
