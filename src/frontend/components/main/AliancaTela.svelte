<script lang="ts">
    // Leiaute v2: a tela unica da janela principal (substitui MainLayout.svelte). Topo de 44 px + corpo (leva 44)
    //   [ (esquerda | centro) / biblioteca ] | direita
    // As larguras (esquerda, direita) e a altura (biblioteca) sao px, gravadas em `aliancaTela`; o centro absorve a sobra.
    // Em Editar (fatia 3) as colunas trocam de conteudo: slides do item (AliancaItemEditando) a esquerda, o editor (AliancaEditarCentro) no centro e as
    // propriedades (AliancaEditarFerramentas) a direita; a biblioteca, por baixo, so abre em Editar quando pedida.
    // Cada regiao leva `data-regiao` (topo, roteiro, centro, no-ar, biblioteca, corpo-pagina): a Prova do Culto e a de fidelidade usam.
    //
    // MOTOR (montado desde o primeiro dia e fora de qualquer {#if}): o Preview escondido (teclado do telao, temporizadores de slide),
    // AnteparoDeModo, ProfileChangerMenu e o disparo de show_opened. Nada disso tem markup visivel. As falhas altas (antes a FaixaDeFalha fixa
    // no pe) vao para a linha de avisos (AliancaAvisos), como ERRO: uma barra so (Andre, 23/nov).
    import { onDestroy, onMount } from "svelte"
    import { customActionActivation } from "../actions/actions"
    import { isOutCleared } from "../helpers/output"
    import Preview from "../output/preview/Preview.svelte"
    import { activePage, activeProfile, activeShow, outputs, saved, showChangeProfileMenu, special } from "../../stores"
    import { falhaAlta } from "../../utils/aliancaFalha"
    import { vigiarAjustesDeMidia } from "../../utils/aliancaMidiaSalva"
    import { vigiarConfiguracaoDasSaidas } from "../../utils/aliancaSaidasSalvas"
    import { iniciarVisual } from "../../utils/aliancaVisualAplicador"
    import { aplicarPadraoDaPartida } from "../../utils/aliancaTelaoPartida"
    import { soltarModelosDasCategorias, vigiarModeloDasCategorias } from "../../utils/aliancaModeloCategoria"
    import { interceptarValoresDinamicos, valoresAbertos } from "../../utils/aliancaValoresDinamicos"
    import AliancaValoresDinamicos from "./AliancaValoresDinamicos.svelte"
    import { ligarTravasDeToque } from "../../utils/aliancaToque"
    import { iniciarSpotifyParaComSom } from "../../utils/aliancaSpotifyComSom"
    import { iniciarAudioParaSpotify } from "../../utils/aliancaSpotifyParaAudio"
    import { iniciarSetasDaBiblia } from "../../utils/aliancaBibliaSetas"
    import { ligarQuedasNosAvisos } from "../../utils/aliancaQuedaAvisos"
    import { ligarMonitoresDasSaidas } from "../../utils/aliancaMonitorVigia"
    import { aliancaTela } from "../../utils/aliancaTelaEstado"
    import { arrastar, prender } from "../../utils/aliancaTelaLogica"
    import AliancaEditarCentro from "./AliancaEditarCentro.svelte"
    import AliancaEditarFerramentas from "./AliancaEditarFerramentas.svelte"
    import AliancaItemEditando from "./AliancaItemEditando.svelte"
    import AliancaCentro from "./AliancaCentro.svelte"
    import AliancaRoteiro from "./AliancaRoteiro.svelte"
    import AliancaBibliotecaPainel from "./AliancaBibliotecaPainel.svelte"
    import AliancaCorpoPagina from "./AliancaCorpoPagina.svelte"
    import AliancaDivisoria from "./AliancaDivisoria.svelte"
    import AliancaNoAr from "./AliancaNoAr.svelte"
    import AliancaTelaoMotor from "./AliancaTelaoMotor.svelte"
    import AliancaTopo from "./AliancaTopo.svelte"
    import AnteparoDeModo from "./AnteparoDeModo.svelte"
    import AliancaAvisos from "./AliancaAvisos.svelte"
    import { ligarFalhasNosAvisos } from "../../utils/aliancaAvisos"
    import { ligarGravacaoNosAvisos } from "../../utils/aliancaGravacaoAvisos"
    import ProfileChangerMenu from "./ProfileChangerMenu.svelte"
    import AliancaGaleriaModelos from "./AliancaGaleriaModelos.svelte"
    import AliancaLingua from "./AliancaLingua.svelte"
    import { bibliotecaNoEditar, galeria } from "../../utils/aliancaGaleria"
    import { iniciarLingua } from "../../utils/aliancaLingua"
    import { iniciarSoRetorno } from "../../utils/aliancaSoRetorno"
    import { luzDoFundo } from "../../utils/aliancaLuzAmbiente"

    // as duas travas de gesto da fatia 2 (Esc que fechou algo segura o seguinte 700 ms; clique repetido no mesmo item < 700 ms e engolido). Ligadas
    // AGORA (na criacao, antes dos filhos): o ouvinte de Esc tem de rodar na captura ANTES dos popovers, que tambem capturam.
    const soltarTravas = ligarTravasDeToque()
    onDestroy(soltarTravas)
    // 22/nov: ajuste de imagem/video (encaixe, filtros, espelhar, volume...) marca "nao salvo"; antes fechar o app perdia o ajuste
    onDestroy(vigiarAjustesDeMidia())
    // cabine 6 (1a): mudar tela/posicao/cadeado/recorte/estilo de uma saida marca "nao salvo"; antes fechar o app perdia a configuracao do LED
    onDestroy(vigiarConfiguracaoDasSaidas())
    // cabine 6 (V1): o Visual (migracao do "Culto padrao" na primeira carga e o vigia do "vale no proximo slide", D15)
    onDestroy(iniciarVisual())
    // cabine 6 (Andre, 23/nov): o app abre com o telao ligado. Uma vez por perfil liga "Mostrar tela de saida ao iniciar" (autoOutput do
    // FreeShow, que so age na partida). Agora, na criacao: AliancaTela so existe depois de `loaded` e a partida liga 2,5 s depois disso.
    aplicarPadraoDaPartida()
    // André, 24/nov: "modelo da categoria" virou "aplicar uma vez"; as categorias perdem o modelo fixo (o FreeShow recolava em toda abertura)
    soltarModelosDasCategorias()
    onDestroy(vigiarModeloDasCategorias())
    // fila de 24/nov: botao direito > Valores dinamicos abre a janela em portugues (o popup do FreeShow e do fecho e nao muda)
    onDestroy(interceptarValoresDinamicos())
    // cabine 6 (F1): a janela de uma saida caiu/travou/fora do ar -> ERRO na linha de avisos do pe (antes, uma faixa fixa por cima do conteudo)
    onDestroy(ligarQuedasNosAvisos())
    // cabine 6 ("aprovo monitor-desconectado", 23/nov): a saida presa ao MONITOR; monitor desconectado -> erro fixo na linha de avisos, volta sozinha
    onDestroy(ligarMonitoresDasSaidas())
    // cabine 6 (Andre, 23/nov: "tem 2 barras de alerta"): cada falha alta vira ERRO na mesma linha de avisos. Agora, na criacao; as falhas de antes
    // (a partida) estao guardadas em `falhas` e chegam todas na assinatura
    onDestroy(ligarFalhasNosAvisos())
    // revisao 27/nov ("aprovo dados-atomicos"): musica que nao foi gravada (disco, ou nome de outra musica) vira ERRO na mesma linha
    onDestroy(ligarGravacaoNosAvisos())

    $: pagina = $activePage
    $: paginaCorpo = (pagina === "stage" || pagina === "draw" ? pagina : "settings") as "settings" | "stage" | "draw"
    // de onde a pagina foi aberta: a ultima tela "normal" (Mostrar ou Editar) vista; o Fechar volta para ela
    let origem: "show" | "edit" = "show"
    $: if (pagina === "show" || pagina === "edit") origem = pagina
    $: emPagina = pagina === "settings" || pagina === "stage" || pagina === "draw"
    // pagina sem lugar na tela nova (scripture, calendar, reflow ou valor novo do upstream): corpo vazio com o nome, e a falha alta acende (na linha de avisos).
    // Nunca cai calado numa tela antiga e nunca "volta para show". (O guarda de activePage, commit 11, recusa a escrita antes de chegar aqui.)
    $: semLugar = !emPagina && pagina !== "show" && pagina !== "edit"
    $: if (semLugar) falhaAlta("pagina-sem-lugar", pagina)

    // ----- medidas do conteudo (o `main`) e divisorias -----
    let w = 1920
    let h = 1080
    $: valores = prender($aliancaTela, { w, h })

    let arrasto: { qual: "esq" | "dir" | "bib"; x: number; y: number; inicio: number } | null = null
    function pegar(qual: "esq" | "dir" | "bib") {
        return (e: CustomEvent<{ x: number; y: number }>) => {
            arrasto = { qual, x: e.detail.x, y: e.detail.y, inicio: valores[qual] }
        }
    }
    function mover(e: MouseEvent) {
        if (!arrasto) return
        const delta = arrasto.qual === "bib" ? e.clientY - arrasto.y : e.clientX - arrasto.x
        aliancaTela.set(arrastar(arrasto.qual, valores, arrasto.inicio, delta, { w, h }))
    }
    function soltar() {
        if (!arrasto) return
        arrasto = null
        // o valor preso e o que fica gravado: persiste ao fechar e abrir
        aliancaTela.set(valores)
        saved.set(false)
    }

    // ----- luz ambiente: acende quando ha fundo no ar -----
    $: luz = !isOutCleared("background", $outputs)

    // ----- show_opened (acao configurada pelo usuario) -----
    let anterior = ""
    $: if ($activeShow?.id !== anterior) showAberto()
    function showAberto() {
        if (!$activeShow?.id || $activeShow?.type !== "show") return
        setTimeout(() => customActionActivation("show_opened"), 50)
        anterior = $activeShow.id
    }

    let desligarSetasDaBiblia: (() => void) | null = null
    onDestroy(() => desligarSetasDaBiblia?.())
    onMount(() => {
        // leva 44: os servicos que moravam nos botoes do topo sobem aqui, para valer tambem em Editar e em Configuracoes (os botoes agora so existem em Mostrar)
        iniciarLingua()
        iniciarSoRetorno((m) => falhaAlta("so-retorno", m))
        // Cabine 4: o Spotify para sozinho quando midia com som entra no ar (AliancaTela so existe na janela principal; idempotente, vale em todas as paginas)
        iniciarSpotifyParaComSom()
        // cabine 27/nov: e o contrario: o Spotify comecar a tocar limpa o audio de arquivo (nunca os dois juntos)
        iniciarAudioParaSpotify()
        // cabine 27/nov: com a Biblia no ar, avancar anda o versiculo mesmo com a aba Biblia fechada
        desligarSetasDaBiblia = iniciarSetasDaBiblia()
        // dado salvo antigo ou fora dos limites: preso na carga
        try {
            aliancaTela.set(prender($aliancaTela, { w, h }))
        } catch (e) {
            falhaAlta("aliancaTela-carga", e)
        }
    })
</script>

<svelte:window on:mousemove={mover} on:mouseup={soltar} />

<div class="tela" class:arrastando={!!arrasto} class:otimizado={$special.optimizedMode} bind:clientWidth={w} bind:clientHeight={h} data-tela="luz">
    <div class="ambiente" class:acesa={luz && !!$luzDoFundo} style={$luzDoFundo ? `--c1: ${$luzDoFundo[0]}; --c2: ${$luzDoFundo[1]}` : ""} aria-hidden="true" />

    <AliancaTopo />

    {#if semLugar}
        <div class="corpo" data-regiao="corpo-pagina" data-pagina={pagina}>
            <div class="painel semLugar" style="flex: 1; min-width: 0">Página sem lugar: {pagina}</div>
        </div>
    {:else if emPagina}
        <div class="corpo" data-regiao="corpo-pagina" data-pagina={pagina}>
            <!-- sem painel em volta: cada pagina tem os seus, direto no fundo, como em Mostrar e Editar -->
            <div class="paginaCheia">
                <AliancaCorpoPagina pagina={paginaCorpo} {origem} esq={valores.esq} dir={valores.dir} />
            </div>
        </div>
    {:else}
        <div class="corpo">
            <div class="area">
                <div class="faixaCima">
                    <section class="painel col" data-regiao="roteiro" style="width: {valores.esq}px">
                        {#if pagina === "edit"}<AliancaItemEditando />{:else}<AliancaRoteiro />{/if}
                    </section>
                    <AliancaDivisoria eixo="v" on:pegar={pegar("esq")} />
                    <section class="painel centro" data-regiao="centro">
                        {#if pagina === "edit"}<AliancaEditarCentro />{:else}<AliancaCentro />{/if}
                    </section>
                </div>
                <!-- leva 44: em Editar a mesa fica com a altura toda; o botao Biblioteca, no pe do editor, abre e fecha esta parte -->
                {#if pagina !== "edit" || $bibliotecaNoEditar}
                    <AliancaDivisoria eixo="h" on:pegar={pegar("bib")} />
                    <section class="painel bibliotecaPainel" data-regiao="biblioteca" style="height: {valores.bib}px">
                        <AliancaBibliotecaPainel esq={valores.esq} />
                    </section>
                {/if}
            </div>
            <AliancaDivisoria eixo="v" on:pegar={pegar("dir")} />
            <aside class="painel dir" data-regiao="no-ar" style="width: {valores.dir}px">
                {#if pagina === "edit"}<AliancaEditarFerramentas />{:else}<AliancaNoAr />{/if}
            </aside>
        </div>
    {/if}
    <!-- cabine 6: os avisos (o antigo toast) moram aqui, no pe, com lugar proprio -->
    <AliancaAvisos />
</div>

<!-- motor: sem markup visivel, sempre montado -->
<Preview escondida />
<AnteparoDeModo />
<AliancaTelaoMotor />
<!-- leva K: o editor da segunda lingua e leva 44: a galeria unica de modelos -->
<AliancaLingua />
{#if $galeria}
    <AliancaGaleriaModelos />
{/if}
{#if $valoresAbertos}
    <AliancaValoresDinamicos />
{/if}
{#if $showChangeProfileMenu && $activeProfile !== null}
    <ProfileChangerMenu />
{/if}

<style>
    .tela {
        position: relative;
        height: 100%;
        width: 100%;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        padding: 0 8px 8px;
        overflow: hidden;
        background: var(--luz-fundo);
        color: var(--luz-texto);
        font-family: var(--luz-fonte);
        font-size: 13px;
    }
    .tela.arrastando {
        user-select: none;
    }
    .ambiente {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
    }
    .ambiente {
        opacity: 0;
        transition: opacity 400ms;
        background: radial-gradient(46% 62% at 86% 22%, var(--c1, transparent), transparent 72%), radial-gradient(60% 60% at 48% 40%, var(--c2, transparent), transparent 75%), radial-gradient(60% 50% at 12% 100%, var(--c1, transparent), transparent 70%);
    }
    .ambiente.acesa {
        opacity: 0.95;
    }
    .corpo {
        position: relative;
        z-index: 1;
        flex: 1;
        display: flex;
        min-height: 0;
    }
    /* cabine-5: no Svelte 3 a transicao de saida e global (fade do que esta no ar na previa do No ar),
       entao o corpo antigo fica no DOM ate o fade acabar e o novo ja monta depois dele; os dois
       dividiam a altura (Configuracoes na metade de baixo). O corpo que sai nunca e o ultimo div. */
    .tela > .corpo:not(:last-of-type) {
        display: none;
    }
    .paginaCheia {
        flex: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .area {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }
    .faixaCima {
        flex: 1;
        /* cabine 18/nov (A10): a faixa de cima NUNCA colapsa, mesmo que a altura medida (`h`) esteja velha: o cabecalho do roteiro (AO VIVO, ROTEIRO,
           seletor, ＋ Adicionar) saia empilhado em cima da biblioteca. O minimo e o mesmo de `prender` (FAIXA_MIN_ALTURA); quem cede e a biblioteca. */
        min-height: 240px;
        display: flex;
    }
    .painel {
        background: var(--luz-superficie);
        border-radius: var(--luz-raio);
        box-shadow: var(--luz-superficie-sombra);
        display: flex;
        flex-direction: column;
        min-height: 0;
        position: relative;
    }
    .col,
    .dir {
        flex-shrink: 0;
    }
    .semLugar {
        align-items: center;
        justify-content: center;
        color: var(--luz-mudo);
    }
    .centro {
        flex: 1;
        min-width: 0;
        overflow: hidden;
    }
    .bibliotecaPainel {
        /* cede ate o minimo da divisoria (LIMITES.bib[0]) quando a faixa de cima precisa do espaco */
        flex-shrink: 1;
        min-height: 140px;
        overflow: hidden;
    }
    .dir {
        padding: 0 12px 12px;
        gap: 12px;
        box-sizing: border-box;
        overflow: auto;
    }
</style>
