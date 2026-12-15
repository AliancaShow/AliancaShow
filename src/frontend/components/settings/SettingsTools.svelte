<script lang="ts">
    import { Main } from "../../../types/IPC/Main"
    import type { Popups } from "../../../types/Main"
    import { sendMain } from "../../IPC/main"
    import { activePopup, dataPath, outputs, popupData, settingsTab } from "../../stores"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { abrirPastaDoRegistro } from "../../utils/aliancaRegistroQuedaTela"

    $: openedTab = $settingsTab

    // OPEN

    function open(id: Popups) {
        popupData.set({})
        activePopup.set(id)
    }

    function openLog() {
        sendMain(Main.OPEN_LOG)
    }
    function openAppData() {
        sendMain(Main.OPEN_APPDATA)
    }
    function openUserData() {
        sendMain(Main.OPEN_FOLDER_PATH, $dataPath)
    }
</script>

{#if openedTab === "general"}
    <div class="bottom">
        <MaterialButton variant="outlined" icon="info" on:click={() => open("manage_metadata")} small>
            <T id="popup.manage_metadata" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="dynamic" on:click={() => open("manage_dynamic_values")} small>
            <T id="popup.manage_dynamic_values" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="emitter" on:click={() => open("manage_emitters")} small>
            <T id="popup.manage_emitters" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="star" on:click={() => open("manage_icons")} small>
            <T id="popup.manage_icons" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="color" on:click={() => open("manage_colors")} small>
            <T id="popup.manage_colors" />
        </MaterialButton>
    </div>
{:else if openedTab === "display_settings"}
    <div class="bottom">
        {#if Object.values($outputs).filter((o) => !o.invisible).length > 1}
            <MaterialButton variant="outlined" icon="screen" on:click={() => open("output_selector")} small>
                <T id="popup.output_selector" />
            </MaterialButton>
        {/if}
    </div>
{:else if openedTab === "other"}
    <div class="bottom">
        <MaterialButton variant="outlined" icon="document" on:click={openLog} small>
            <T id="actions.open_error_log" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="folder" on:click={openAppData} small>
            <T id="actions.open_app_data_folder" />
        </MaterialButton>
        <!-- leva K: sessao.json, quedas.log, main.log e dumps/ (registro de queda) -->
        <MaterialButton variant="outlined" icon="folder" on:click={abrirPastaDoRegistro} title="Abre a pasta registro: quedas.log, main.log, sessao.json e os minidumps" small>Abrir registro de quedas</MaterialButton>
        <!-- in settings>Files we can press "Open in system" on the user data folder, so we don't need this! - but it makes sense to have it next to "Open app data folder" -->
        <MaterialButton variant="outlined" icon="folder" on:click={openUserData} small>
            <T id="actions.open_user_data_folder" />
        </MaterialButton>
    </div>
{/if}

<style>
    /* C4: as ferramentas de cada pagina ficam numa fileira no pe da pagina (antes eram uma coluna a direita) */
    .bottom {
        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        gap: 8px;

        padding: 12px 32px 20px;
        border-top: 1px solid var(--luz-linha);
    }

    .bottom :global(button) {
        justify-content: left;
        box-shadow: none;
    }
</style>
