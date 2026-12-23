<script lang="ts">
    // Configuracoes > Backup e sistema (leva 44): este computador e comecar do zero.
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, alertMessage, dataPath, special } from "../../../stores"
    import { abrirPastaDoRegistro } from "../../../utils/aliancaRegistroQuedaTela"
    import AliancaCfgChave from "../AliancaCfgChave.svelte"
    import AliancaCfgGrupo from "../AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "../AliancaCfgLinha.svelte"

    // "Usar a placa de video" e o contrario de disableHardwareAcceleration (guardado fora das lojas: vale ao abrir de novo)
    let semPlaca = false
    let lido = false
    onMount(() => {
        requestMain(Main.GET_STORE_VALUE, { file: "config", key: "disableHardwareAcceleration" }, (value) => {
            semPlaca = !!value
            lido = true
        })
    })
    function mudarPlaca(usar: boolean) {
        semPlaca = !usar
        sendMain(Main.SET_STORE_VALUE, { file: "config", key: "disableHardwareAcceleration", value: semPlaca })
        alertMessage.set("settings.restart_for_change")
        activePopup.set("alert")
    }
    function mudarAviso(ligar: boolean) {
        special.update((a) => {
            if (ligar) a.showClosePopup = true
            else delete a.showClosePopup
            return a
        })
    }

    let registro = false
</script>

<AliancaCfgGrupo titulo="Este computador">
    <AliancaCfgLinha nome="Perguntar antes de sair" ajuste="sair">
        <AliancaCfgChave rotulo="Perguntar antes de sair" acao="sis-sair" ligada={!!$special.showClosePopup} on:muda={(e) => mudarAviso(e.detail)} />
    </AliancaCfgLinha>
    <AliancaCfgLinha nome="Usar a placa de vídeo" ajuste="placa-video" dica="Desligue só se a imagem travar">
        <AliancaCfgChave rotulo="Usar a placa de vídeo" acao="sis-placa" ligada={!semPlaca} travada={!lido} on:muda={(e) => mudarPlaca(e.detail)} />
    </AliancaCfgLinha>
    <AliancaCfgLinha nome="Registro de erros" ajuste="registro">
        <button type="button" class="luz-bt" class:on={registro} data-acao="sis-registro" aria-expanded={registro} on:click={() => (registro = !registro)}>{registro ? "Fechar" : "Abrir"}</button>
        <div slot="mais">
            {#if registro}
                <div class="bts">
                    <button type="button" class="luz-bt" data-acao="sis-erros" on:click={() => sendMain(Main.OPEN_LOG)}>Arquivo de erros</button>
                    <!-- leva K: sessao.json, quedas.log, main.log e dumps/ -->
                    <button type="button" class="luz-bt" data-acao="sis-quedas" on:click={abrirPastaDoRegistro}>Pasta das quedas</button>
                    <button type="button" class="luz-bt" data-acao="sis-programa" on:click={() => sendMain(Main.OPEN_APPDATA)}>Pasta do programa</button>
                    <button type="button" class="luz-bt" data-acao="sis-dados" on:click={() => sendMain(Main.OPEN_FOLDER_PATH, $dataPath)}>Pasta dos dados</button>
                </div>
            {/if}
        </div>
    </AliancaCfgLinha>
</AliancaCfgGrupo>
<AliancaCfgGrupo titulo="Começar do zero">
    <AliancaCfgLinha nome="Apagar todas as configurações" ajuste="apagar-tudo" dica="Pede confirmação">
        <button type="button" class="luz-bt" data-acao="sis-apagar-tudo" on:click={() => activePopup.set("reset_all")}>Redefinir</button>
    </AliancaCfgLinha>
</AliancaCfgGrupo>

<style>
    .bts {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 0 12px 12px 16px;
    }
</style>
