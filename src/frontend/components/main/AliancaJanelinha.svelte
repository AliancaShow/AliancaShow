<script lang="ts">
    // AliancaShow (cabine 27/nov, "geral de codigo"): a janelinha da pele Luz presa a um campo (paleta de cor, menu de escolha). Uma so,
    // no lugar de cada componente posicionar a sua: vai para o <body> (position: fixed, nunca cortada pela rolagem do painel), abre a
    // `vao` px do campo, alinhada a direita (cresce para dentro do painel) ou a esquerda, e vira para cima quando falta espaco embaixo
    // (aliancaJanelinhaLogica). Fecha com clique fora, Esc ou quando o campo some; rolar ou redimensionar reposiciona.
    // Clique dentro de uma janela do app (ex.: "Escolher personalizacao" da paleta abre a janela de cor) nao fecha: quem abriu continua vivo
    // para receber a resposta.
    import { createEventDispatcher, onDestroy, tick } from "svelte"
    import { get } from "svelte/store"
    import { activePopup } from "../../stores"
    import { escFechou } from "../../utils/aliancaToque"
    import { posicionarJanelinha, type Alinhamento } from "../../utils/aliancaJanelinhaLogica"

    export let ancora: HTMLElement | null = null
    export let aberto = false
    export let alinhar: Alinhamento = "direita"
    export let vao = 6
    /** largura minima (px); 0 = a do conteudo */
    export let larguraMin = 0
    /** teto de altura (px) alem do espaco da janela; null = so o espaco da janela */
    export let alturaLimite: number | null = null
    export let papel = "dialog"
    export let acao = ""
    /** leva F (revisao A3): fecha no Esc mas DEIXA o Esc seguir (no Mostrar ele tambem limpa o telao). So as janelinhas novas da leva F ligam */
    export let soltarEsc = false
    /** leva 44: fechada, o conteudo continua montado (escondido): texto digitado, contagens e vigias seguem vivos */
    export let manterMontado = false
    /** leva 44 (revisao): o clique fora SO fecha, nunca chega ao que esta embaixo (em Mostrar seria um slide no ar). Uma camada transparente recebe o clique;
     * ela tambem pega o topo vazio, que e regiao de arrastar e nao entrega `mousedown`. Com uma janela do app aberta por cima, a camada sai */
    export let cortina = false

    const dispatch = createEventDispatcher<{ fechar: void }>()
    let caixa: HTMLDivElement | undefined
    let estilo = ""

    function portal(no: HTMLElement) {
        document.body.appendChild(no)
        return { destroy: () => no.remove() }
    }

    function posicionar() {
        if (!caixa || !ancora) return
        if (!ancora.isConnected) return fechar()
        const r = ancora.getBoundingClientRect()
        const largura = Math.max(larguraMin, caixa.offsetWidth)
        const alturaNatural = alturaLimite ? Math.min(caixa.scrollHeight, alturaLimite) : caixa.scrollHeight
        const p = posicionarJanelinha(r, { w: largura, h: alturaNatural }, { w: window.innerWidth, h: window.innerHeight }, { vao, alinhar })
        const alturaMax = alturaLimite ? Math.min(alturaLimite, p.alturaMax) : p.alturaMax
        estilo = `left:${p.left}px;top:${p.top}px;max-height:${alturaMax}px;${larguraMin ? `min-width:${larguraMin}px;` : ""}`
    }

    function fechar() {
        if (!aberto) return
        aberto = false
        // o cursor nao fica preso num campo escondido (o espaco tem de voltar a passar slide)
        const foco = document.activeElement as HTMLElement | null
        if (foco && caixa?.contains(foco)) foco.blur()
        dispatch("fechar")
    }

    function fora(e: MouseEvent) {
        const alvo = e.target as Element | null
        if (!alvo || caixa?.contains(alvo) || ancora?.contains(alvo)) return
        if (get(activePopup) || alvo.closest?.(".popup")) return
        if (cortina && alvo.closest?.('[data-acao="cortina"]')) return // a cortina resolve (cliqueNaCortina)
        fechar()
    }
    // de uma janelinha para a vizinha (Chamar / Recado ao palco) e um clique so: esses botoes se marcam com `data-atravessa`. Nada mais atravessa
    function cliqueNaCortina(e: MouseEvent) {
        const alvo = document
            .elementsFromPoint(e.clientX, e.clientY)
            .map((el) => el.closest<HTMLElement>("button[data-atravessa]"))
            .find((b) => b && !ancora?.contains(b))
        fechar()
        if (alvo && e.button === 0) alvo.click()
    }
    function tecla(e: KeyboardEvent) {
        if (e.key !== "Escape") return
        if (!soltarEsc) {
            // o Esc e so da janelinha: nao chega aos atalhos do telao, e o seguinte espera a trava de 700 ms (aliancaToque)
            e.preventDefault()
            e.stopImmediatePropagation()
            escFechou()
        }
        fechar()
    }

    let ligado = false
    function ligar() {
        if (ligado) return
        ligado = true
        window.addEventListener("mousedown", fora, true)
        window.addEventListener("keydown", tecla, true)
        window.addEventListener("resize", posicionar)
        window.addEventListener("scroll", posicionar, true)
    }
    function desligar() {
        if (!ligado) return
        ligado = false
        window.removeEventListener("mousedown", fora, true)
        window.removeEventListener("keydown", tecla, true)
        window.removeEventListener("resize", posicionar)
        window.removeEventListener("scroll", posicionar, true)
    }

    $: if (aberto) abrir()
    else sair()
    function sair() {
        desligar()
        // some na hora: miniaturas dentro dela tem saida suave propria e a segurariam na tela
        if (caixa && !manterMontado) caixa.style.display = "none"
    }
    async function abrir() {
        ligar()
        if (caixa) caixa.style.display = ""
        await tick()
        posicionar()
    }

    onDestroy(desligar)
</script>

{#if aberto && cortina && !$activePopup}
    <div class="cortina" role="none" data-acao="cortina" use:portal on:mousedown|preventDefault|stopPropagation={cliqueNaCortina} />
{/if}
{#if aberto || manterMontado}
    <div class="luz-janelinha" class:fechada={!aberto} role={papel} data-acao={acao || null} style={estilo} bind:this={caixa} use:portal on:introstart={posicionar}>
        <slot {fechar} />
    </div>
{/if}

<style>
    .luz-janelinha {
        position: fixed;
        z-index: 9000;
        overflow-y: auto;
        border-radius: var(--luz-raio-menu);
        background: var(--luz-pop-opaco);
        box-shadow: var(--luz-janela-sombra);
        color: var(--luz-texto);
    }
    .cortina {
        position: fixed;
        inset: 0;
        z-index: 8999;
        -webkit-app-region: no-drag;
    }
    .luz-janelinha.fechada {
        display: none;
    }
</style>
