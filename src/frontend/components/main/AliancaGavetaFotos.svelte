<script lang="ts">
    // Leva 44: a gaveta de fotos do Editar. Mora dentro do centro (AliancaEditarCentro monta uma), por cima do slide; quem manda e o store
    // `gaveta` (aliancaGaleria.ts). As pastas sao as MESMAS da aba Midia da biblioteca (etiquetas-pasta, mais "Do Sirvo"), com a conta de cada
    // uma, e a busca vale em todas. Clicar escolhe, e a ordem dos cliques e a ordem dos slides. Nada aqui escreve em `outputs`.
    // Conta: utils/aliancaFotosLogica.ts; quem grava (um desfazer por gesto): utils/aliancaFotos.ts.
    import { onDestroy } from "svelte"
    import { get } from "svelte/store"
    import { uid } from "uid"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../IPC/main"
    import { activeEdit, activePopup, activeShow, media, mediaTags, outputs, selected, showsCache, special, styles } from "../../stores"
    import { importarCaminhos } from "../../utils/aliancaBibliotecaMidia"
    import { categoriaDe, chaveNoMedia, ehVideoOuImagem, naBiblioteca, tipoNaBiblioteca } from "../../utils/aliancaBibliotecaMidiaLogica"
    import { falhaAlta } from "../../utils/aliancaFalha"
    import { arrastarDaGaveta, comoFoto, criarSlidesDeFotos, usarNoSlide } from "../../utils/aliancaFotos"
    import { ajusteAceso, alternarNaOrdem, fotosDaGaveta, lerAjuste, pastasDaGaveta, SEM_PASTA, TODAS, type AjusteDaFoto, type FotoDaGaveta } from "../../utils/aliancaFotosLogica"
    import { galeria, gaveta } from "../../utils/aliancaGaleria"
    import { saidaDoEditor } from "../../utils/aliancaSaidaDoEditorLogica"
    import { listarPastas, PASTA_SIRVO } from "../../utils/aliancaPastasMidiaLogica"
    import { escFechou } from "../../utils/aliancaToque"
    import { mediaExtensions } from "../../values/extensions"
    import { encodeFilePath, getMedia, getMediaStyle, mediaSize, removeExtension } from "../helpers/media"
    import { getLayoutRef } from "../helpers/show"

    let pasta = TODAS
    let busca = ""
    let escolha: string[] = []
    let doSirvo: string[] = []
    let erroDoSirvo = ""

    $: showId = ($activeShow?.type || "show") === "show" ? $activeShow?.id || $activeEdit.showId || "" : ""
    $: show = showId ? $showsCache[showId] : null
    $: total = show ? getLayoutRef(showId, show).length : 0
    $: atual = typeof $activeEdit.slide === "number" && $activeEdit.slide < total ? $activeEdit.slide : null

    // abrir comeca do zero (a pasta e a escolha de antes nao voltam)
    let aberta = false
    $: if (!!$gaveta !== aberta) {
        aberta = !!$gaveta
        if (aberta) comecar()
    }
    function comecar() {
        // o cursor sai do texto do slide: digitar com a gaveta aberta nao pode escrever na letra por baixo
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        pasta = TODAS
        busca = ""
        escolha = []
        lerDoSirvo()
    }
    const fechar = () => gaveta.set(null)
    // a gaveta e da musica aberta: trocou de musica, fecha
    let musica = ""
    $: if (showId !== musica) {
        if (musica && $gaveta) fechar()
        musica = showId
    }

    const nomeDe = (c: string) => removeExtension(c.split(/[\\/]/).pop() || c)
    $: pastas = listarPastas($mediaTags).map((p) => ({ id: p.id, nome: p.tag.name || "Pasta" }))
    $: fotos = $gaveta ? juntar($media, $mediaTags, pastas, doSirvo) : []
    function juntar(m: any, tags: any, lista: { id: string; nome: string }[], sirvo: string[]): FotoDaGaveta[] {
        const nomes = new Map(lista.map((p) => [p.id, p.nome]))
        const r: FotoDaGaveta[] = []
        for (const [path, dados] of Object.entries(m || {}) as [string, any][]) {
            const cat = categoriaDe(dados?.tags, tags)
            if ((!cat && !naBiblioteca(dados?.tags)) || !ehVideoOuImagem(path)) continue
            r.push({ path, nome: nomeDe(path), pasta: cat || SEM_PASTA, nomeDaPasta: cat ? nomes.get(cat) || "" : "" })
        }
        const ja = new Set(r.map((f) => f.path))
        for (const path of sirvo) if (!ja.has(path)) r.push({ path, nome: nomeDe(path), pasta: PASTA_SIRVO, nomeDaPasta: "Do Sirvo" })
        return r
    }
    $: colunaDePastas = pastasDaGaveta(fotos, [...pastas, { id: PASTA_SIRVO, nome: "Do Sirvo" }])
    $: lista = fotosDaGaveta(fotos, pasta, busca)

    // "Do Sirvo" le a pasta do material no disco, como a aba Midia; falha de leitura nao vira pasta vazia calada
    let carga = 0
    async function lerDoSirvo() {
        const minha = ++carga
        erroDoSirvo = ""
        try {
            const raiz = ((await requestMain(Main.ALIANCA_PASTA_ONLINE, undefined as any)) || "") as string
            if (!raiz) throw new Error("o programa nao respondeu onde fica a pasta do material do Sirvo")
            const data = await requestMain(Main.READ_FOLDER, { path: raiz + (raiz.includes("\\") ? "\\" : "/") + "Sirvo", depth: 3 })
            if (!data) throw new Error("a pasta do Sirvo nao respondeu")
            if (minha !== carga) return
            doSirvo = Object.values(data)
                .filter((a: any) => !a.isFolder && ehVideoOuImagem(a.path))
                .map((a: any) => a.path)
        } catch (erro) {
            if (minha !== carga) return
            doSirvo = []
            erroDoSirvo = "Não consegui ler a pasta do Sirvo."
            falhaAlta("gaveta-do-sirvo", erro)
        }
    }

    // ----- do computador: entra na biblioteca (na pasta aberta) e ja fica escolhida
    const CANAL = "ALIANCA_GAVETA"
    const PEDIDO = uid()
    const doComputador = () => sendMain(Main.OPEN_FILE, { channel: CANAL, id: PEDIDO, title: "Escolher fotos", filter: { name: "Fotos e vídeos", extensions: mediaExtensions }, multiple: true })
    const ouvinte = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.channel !== CANAL || data.id !== PEDIDO || !data.files?.length) return
        const novos = [...data.files].filter(ehVideoOuImagem).sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), "pt-BR", { numeric: true }))
        importarCaminhos(novos, get(mediaTags)[pasta]?.aliancaPasta ? pasta : null)
        busca = ""
        escolha = [...new Set([...escolha, ...novos.map((c) => chaveNoMedia(get(media), c))])]
    })
    onDestroy(() => destroyMain(ouvinte))

    // ----- foto inteira ou preenchendo: lembra a ultima escolha. Quem nunca escolheu fica com o de hoje (o da pasta ou o da tela), so aceso
    const CHAVE_AJUSTE = "alianca-gaveta-ajuste"
    const AJUSTES: { id: AjusteDaFoto; nome: string }[] = [
        { id: "contain", nome: "Foto inteira" },
        { id: "cover", nome: "Preencher" }
    ]
    let ajuste: AjusteDaFoto | "" = lembrado()
    function lembrado() {
        try {
            return lerAjuste(localStorage.getItem(CHAVE_AJUSTE))
        } catch {
            return ""
        }
    }
    function escolherAjuste(a: AjusteDaFoto) {
        ajuste = a
        try {
            localStorage.setItem(CHAVE_AJUSTE, a)
        } catch {
            // sem lugar para guardar: vale ate fechar o programa
        }
    }
    $: estiloDaTela = ($styles as any)[($outputs as any)[saidaDoEditor($outputs, $special?.aliancaSaidaPrincipal)]?.style || ""]
    $: deHoje = (escolha.length ? escolha : [""]).map((c) => getMediaStyle(($media as any)[c], estiloDaTela || {}).fit || "")
    $: aceso = ajusteAceso(ajuste, deHoje)
    $: mudaOutros = !!ajuste && !!escolha.length && deHoje.some((f) => f !== ajuste)

    // ----- escolher e usar
    const midia = (path: string) => ({ path, name: nomeDe(path), type: tipoNaBiblioteca(path) })
    function criar() {
        if (!escolha.length || !showId) return
        const onde = atual === null ? total : atual + 1
        const n = criarSlidesDeFotos(
            showId,
            onde,
            escolha.map((c) => comoFoto(midia(c), escolha.length > 1)),
            ajuste
        )
        if (n) fechar()
    }
    function usar() {
        if (escolha.length !== 1 || atual === null) return
        if (usarNoSlide(showId, atual, comoFoto(midia(escolha[0]), false), ajuste)) fechar()
    }

    // arrastar para a lista de slides: a escolha inteira, na ordem, se a foto pega esta nela (edit/Slides decide onde cai)
    function pegar(e: DragEvent, path: string) {
        const vao = escolha.includes(path) ? escolha : [path]
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "copyMove"
        selected.set({ id: "media", data: vao.map(midia) })
        arrastarDaGaveta({ caminhos: vao, ajuste })
    }
    function largou(e: DragEvent) {
        arrastarDaGaveta(null)
        if (e.dataTransfer?.dropEffect !== "none") escolha = []
        selected.set({ id: null, data: [] })
    }

    // Esc fecha so a gaveta: em captura e parado aqui, para nunca limpar o telao
    function tecla(e: KeyboardEvent) {
        if (!$gaveta || e.key !== "Escape" || $activePopup || $galeria) return
        e.preventDefault()
        e.stopImmediatePropagation()
        escFechou()
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        fechar()
    }
    onDestroy(() => window.removeEventListener("keydown", tecla, true))
    $: if (typeof window !== "undefined") {
        window.removeEventListener("keydown", tecla, true)
        if ($gaveta) window.addEventListener("keydown", tecla, true)
    }

    // ----- miniaturas: so as que estao a vista pedem (a fila do programa faz uma por vez)
    let sumidas: { [path: string]: boolean } = {}
    let fotosProntas: { [path: string]: string } = {}
    let grade: HTMLElement
    function miniatura(no: HTMLElement, path: string) {
        let vivo = true
        const olho = new IntersectionObserver(
            async (vistos) => {
                if (!vistos.some((v) => v.isIntersecting)) return
                olho.disconnect()
                const m = await getMedia(path, mediaSize.drawerSize)
                if (!vivo) return
                if (m) fotosProntas = { ...fotosProntas, [path]: encodeFilePath(m.thumbnail) }
                else sumidas = { ...sumidas, [path]: true }
            },
            { root: grade, rootMargin: "200px" }
        )
        olho.observe(no)
        return {
            destroy() {
                vivo = false
                olho.disconnect()
            }
        }
    }
</script>

{#if $gaveta && showId}
    <section class="gaveta luz-janela" data-acao="gaveta-fotos" data-modo={$gaveta.modo} aria-label="Fotos">
        <header>
            <input class="luz-entrada busca edit" type="text" placeholder="Buscar em todas as pastas" aria-label="Buscar em todas as pastas" bind:value={busca} data-acao="gaveta-busca" />
            <button type="button" class="luz-bt" tabindex="-1" data-acao="gaveta-computador" on:mousedown|preventDefault on:click={doComputador}>Do computador</button>
            <span class="folga"></span>
            <button type="button" class="luz-ic" tabindex="-1" aria-label="Fechar" data-title="Fechar" data-acao="gaveta-fechar" on:mousedown|preventDefault on:click={fechar}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
            </button>
        </header>
        <div class="meio">
            <nav class="pastas" aria-label="Pastas">
                {#each colunaDePastas as p (p.id)}
                    <button
                        type="button"
                        class="pasta"
                        class:on={!busca.trim() && pasta === p.id}
                        tabindex="-1"
                        data-pasta={p.id}
                        title={p.nome}
                        on:mousedown|preventDefault
                        on:click={() => {
                            pasta = p.id
                            busca = ""
                        }}><span>{p.nome}</span><small>{p.total}</small></button
                    >
                {/each}
            </nav>
            <div class="fotos luz-poco" bind:this={grade} data-acao="gaveta-grade">
                {#each lista as f (f.path)}
                    {@const n = escolha.indexOf(f.path)}
                    <button type="button" class="foto" class:on={n >= 0} class:sumida={sumidas[f.path]} disabled={sumidas[f.path]} draggable={!sumidas[f.path]} aria-pressed={n >= 0} tabindex="-1" title={sumidas[f.path] ? "Arquivo não encontrado: " + f.path : f.nome} data-foto={f.path} on:dragstart={(e) => pegar(e, f.path)} on:dragend={largou} on:click={() => (escolha = alternarNaOrdem(escolha, f.path))}>
                        <i use:miniatura={f.path}>
                            {#if fotosProntas[f.path]}<img src={fotosProntas[f.path]} alt="" draggable="false" />{/if}
                            {#if n >= 0}<b>{n + 1}</b>{/if}
                            {#if tipoNaBiblioteca(f.path) === "video"}<svg class="video" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" /></svg>{/if}
                            {#if sumidas[f.path]}<em>Não encontrada</em>{/if}
                        </i>
                        <span>{f.nome}</span>
                        {#if busca.trim() && f.nomeDaPasta}<small>{f.nomeDaPasta}</small>{/if}
                    </button>
                {:else}
                    <p class="nada">{busca.trim() ? "Nada com esse nome" : pasta === PASTA_SIRVO && erroDoSirvo ? erroDoSirvo : "Nenhuma foto aqui"}</p>
                {/each}
            </div>
        </div>
        <footer>
            <span class="conta" data-acao="gaveta-conta">{escolha.length ? `${escolha.length} ${escolha.length === 1 ? "escolhida" : "escolhidas, nesta ordem"}` : "Clique na ordem em que elas entram"}</span>
            {#if escolha.length}<button type="button" class="limpar" tabindex="-1" data-acao="gaveta-limpar" on:mousedown|preventDefault on:click={() => (escolha = [])}>Limpar</button>{/if}
            <span class="folga recado" data-acao="gaveta-ajuste-recado">{mudaOutros ? "Muda a foto em todo slide que a usa" : ""}</span>
            <div class="luz-seg" data-acao="gaveta-ajuste">
                {#each AJUSTES as a (a.id)}
                    <button type="button" class:on={aceso === a.id} aria-pressed={aceso === a.id} tabindex="-1" data-ajuste={a.id} on:mousedown|preventDefault on:click={() => escolherAjuste(a.id)}>{a.nome}</button>
                {/each}
            </div>
            {#if atual !== null && (escolha.length === 1 || $gaveta.modo === "fundo")}
                <button type="button" class="luz-bt" class:forte={$gaveta.modo === "fundo"} disabled={escolha.length !== 1} tabindex="-1" data-acao="gaveta-usar" on:mousedown|preventDefault on:click={usar}>Usar neste slide</button>
            {/if}
            <button type="button" class="luz-bt" class:forte={$gaveta.modo === "novos" || atual === null} disabled={!escolha.length} tabindex="-1" data-acao="gaveta-criar" on:mousedown|preventDefault on:click={criar}>{escolha.length > 1 ? `Criar ${escolha.length} slides` : "Criar slide"}</button>
        </footer>
    </section>
{/if}

<style>
    .gaveta {
        position: absolute;
        left: 8px;
        right: 8px;
        bottom: 8px;
        /* acima das caixas do editor (elas tem z-index proprio), abaixo da galeria e das janelas do app */
        z-index: 3000;
        height: min(480px, calc(100% - 16px));
        padding: 0;
        display: flex;
        flex-direction: column;
        animation: subir 0.14s ease-out;
    }
    @keyframes subir {
        from {
            transform: translateY(12px);
            opacity: 0;
        }
    }
    header,
    footer {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 12px;
    }
    .busca {
        width: 320px;
        min-width: 0;
        flex-shrink: 1;
    }
    .folga {
        flex: 1;
    }
    .recado {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--luz-mudo);
        font-size: 11px;
        text-align: right;
    }
    .meio {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: 200px minmax(0, 1fr);
        gap: 12px;
        padding: 0 12px;
    }
    .pastas {
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .pasta {
        flex-shrink: 0;
        height: 32px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 8px;
        border: 0;
        border-radius: var(--luz-raio-selo);
        background: transparent;
        color: var(--luz-medio);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .pasta span {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .pasta small {
        color: var(--luz-mudo);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
    }
    .pasta:hover,
    .pasta.on {
        background: var(--luz-hover);
        color: var(--luz-texto);
    }
    .pasta.on {
        font-weight: 600;
    }
    .fotos {
        min-height: 0;
        overflow-y: auto;
        padding: 12px;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        gap: 12px;
        align-content: start;
    }
    .foto {
        min-width: 0;
        display: block;
        padding: 0;
        border: 0;
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .foto i {
        position: relative;
        display: block;
        aspect-ratio: 16 / 9;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-entrada);
        box-shadow: var(--luz-imagem-sombra);
        font-style: normal;
        pointer-events: none;
    }
    .foto img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: inherit;
    }
    .foto:hover:not(:disabled) i {
        box-shadow: 0 0 0 2px var(--luz-mudo);
    }
    .foto.on i,
    .foto.on:hover i {
        box-shadow: 0 0 0 3px var(--luz-texto);
    }
    .foto b {
        position: absolute;
        right: 6px;
        top: 6px;
        min-width: 22px;
        height: 22px;
        box-sizing: border-box;
        padding: 0 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 11px;
        background: var(--luz-texto);
        color: var(--luz-tinta);
        font-size: 13px;
    }
    .foto em {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--luz-mudo);
        font-size: 11px;
        font-style: normal;
    }
    .foto > span,
    .foto > small {
        display: block;
        padding-top: 4px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 11px;
    }
    .foto > small {
        padding-top: 0;
        color: var(--luz-mudo);
    }
    .sumida {
        cursor: default;
    }
    .video {
        position: absolute;
        left: 6px;
        bottom: 6px;
        width: 16px;
        height: 16px;
        fill: var(--luz-texto);
    }
    .nada {
        grid-column: 1 / -1;
        margin: 24px 0;
        color: var(--luz-mudo);
        text-align: center;
    }
    footer {
        color: var(--luz-medio);
    }
    .limpar {
        padding: 0;
        border: 0;
        background: none;
        color: var(--luz-medio);
        font: inherit;
        text-decoration: underline;
        cursor: pointer;
    }
    .limpar:hover {
        color: var(--luz-texto);
    }
    header svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
    }
</style>
