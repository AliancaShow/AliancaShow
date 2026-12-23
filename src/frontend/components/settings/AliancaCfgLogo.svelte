<script lang="ts">
    // Logo (F6), leva 31: a arte do "Limpar para logo". Um logo para a igreja toda. Escolher COPIA a imagem para <pasta de dados>/Logo e grava
    // logo.json no mesmo clique (processo principal): vale na hora e o "Voltar como estava" nao desfaz.
    // Dialogo com canal proprio e UM arquivo (A3). Ao abrir esta pagina o logo e relido (a pasta de dados pode ter mudado).
    import { onDestroy, onMount } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, sendMain } from "../../IPC/main"
    import { carregarLogo, escolherLogo, logoDaIgreja, tirarLogo } from "../../utils/aliancaLogo"
    import { EXTENSOES_DO_LOGO } from "../../utils/aliancaLogoLogica"
    import { encodeFilePath } from "../helpers/media"
    import AliancaCfgLinha from "./AliancaCfgLinha.svelte"

    const LOGO_CANAL = "ALIANCA_LOGO"
    const LOGO_PICK = uid()
    let logoOcupado = false
    onMount(() => void carregarLogo(true))
    function escolherImagemDoLogo() {
        if (logoOcupado) return
        sendMain(Main.OPEN_FILE, { channel: LOGO_CANAL, id: LOGO_PICK, title: "Escolher o logo", filter: { name: "Imagem", extensions: [...EXTENSOES_DO_LOGO] }, multiple: false })
    }
    const ouvinteDoLogo = receiveToMain(ToMain.OPEN_FILE2, async (data) => {
        if (data.channel !== LOGO_CANAL || data.id !== LOGO_PICK) return
        const origem = data.files?.[0]
        if (!origem) return // cancelou
        logoOcupado = true
        try {
            await escolherLogo(origem)
        } finally {
            logoOcupado = false
        }
    })
    onDestroy(() => destroyMain(ouvinteDoLogo))
    async function tirarOLogo() {
        if (logoOcupado) return
        logoOcupado = true
        try {
            await tirarLogo()
        } finally {
            logoOcupado = false
        }
    }
    $: logoAtual = "logo" in $logoDaIgreja ? $logoDaIgreja.logo : null
    $: logoRuim = ["sumido", "ilegivel", "invalido"].includes($logoDaIgreja.fase)
    $: logoAviso =
        $logoDaIgreja.fase === "carregando"
            ? "Carregando…"
            : $logoDaIgreja.fase === "sem"
              ? "Sem logo, o F6 não muda o telão"
              : $logoDaIgreja.fase === "sumido"
                ? "O arquivo não foi encontrado" + ($logoDaIgreja.motivo ? " (" + $logoDaIgreja.motivo + ")" : "") + ": " + $logoDaIgreja.logo.caminho
                : $logoDaIgreja.fase === "ilegivel"
                  ? "O logo não abre no programa (" + $logoDaIgreja.motivo + "). Escolha a arte de novo"
                  : $logoDaIgreja.fase === "invalido"
                    ? "O registro do logo está com problema (" + $logoDaIgreja.motivo + "). Escolha a arte de novo"
                    : "Aparece no telão com F6"
</script>

<div class="logo" data-acao="visual-logo" data-fase={$logoDaIgreja.fase}>
    <AliancaCfgLinha nome="Logo" ajuste="logo" dica={logoAviso} alerta={logoRuim}>
        {#if $logoDaIgreja.fase === "pronto" && logoAtual}<span class="logoMini" data-acao="visual-logo-nome" title={logoAtual.nome}><img src={encodeFilePath(logoAtual.caminho)} alt={logoAtual.nome} /></span>{/if}
        <button type="button" class="luz-bt" data-acao="visual-logo-escolher" disabled={logoOcupado} on:click={escolherImagemDoLogo}>{logoAtual ? "Trocar imagem" : "Escolher imagem"}</button>
        {#if $logoDaIgreja.fase !== "sem" && $logoDaIgreja.fase !== "carregando"}<button type="button" class="luz-bt" data-acao="visual-logo-tirar" disabled={logoOcupado} on:click={tirarOLogo}>Tirar</button>{/if}
    </AliancaCfgLinha>
</div>

<style>
    /* a linha mora num invólucro proprio: o fio entre as linhas vem daqui */
    .logo {
        border-top: 1px solid var(--luz-linha);
    }
    .logoMini {
        width: 96px;
        height: 54px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border-radius: var(--luz-raio-thumb);
        background: var(--luz-poco-opaco);
        box-shadow: var(--luz-imagem-sombra);
    }
    .logoMini img {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }
</style>
