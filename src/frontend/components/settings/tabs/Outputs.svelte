<script lang="ts">
    // Configuracoes > Telas (leva 44): a tela escolhida em tres colunas: Conteudo (o que mostra, no Visual), Saida (por onde sai) e Ajustes (o
    // fisico da tela). A coluna Saida trava enquanto ESTA tela esta no ar; Destravar vale so nesta visita a pagina.
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import { BLACKMAGIC, NDI, OUTPUT } from "../../../../types/Channels"
    import { Main } from "../../../../types/IPC/Main"
    import type { Option } from "../../../../types/Main"
    import type { Output, RtmpDestination } from "../../../../types/Output"
    import { AudioAnalyser } from "../../../audio/audioAnalyser"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, alertMessage, currentOutputSettings, ndiData, outputDisplay, outputs, popupData, rtmpStatus, saved, special, toggleOutputEnabled } from "../../../stores"
    import { ajusteAchado, telasDestravadas } from "../../../utils/aliancaConfigSecao"
    import { lugarDaTela, telasDoSistema } from "../../../utils/aliancaConfigTelas"
    import { newToast } from "../../../utils/common"
    import { destroy, receive, send } from "../../../utils/request"
    import { clone } from "../../helpers/array"
    import { addRtmpDestination, checkFFmpeg, refreshOut, removeRtmpDestination, startRtmpStreaming, startStreaming, stopRtmpStreaming, stopStreaming, toggleOutput, updateOutputRtmpData, updateOutputWebrtcData, updateRtmpDestination } from "../../helpers/output"
    import { hasStreamableDestination } from "../../helpers/rtmpDestinations"
    import { estadoDaSaida, telaTrava, resumoDeRede } from "../../../utils/aliancaSaidasLogica"
    import { mudarPapel, papelDe, primeiroModeloDeRetorno } from "../../../utils/aliancaPapelDaSaida"
    import AliancaCfgAjustes from "../AliancaCfgAjustes.svelte"
    import AliancaCfgCampo from "../AliancaCfgCampo.svelte"
    import AliancaCfgChave from "../AliancaCfgChave.svelte"
    import AliancaCfgConteudo from "../AliancaCfgConteudo.svelte"
    import AliancaCfgEscolha from "../AliancaCfgEscolha.svelte"
    import AliancaCfgGrupo from "../AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "../AliancaCfgLinha.svelte"
    import AliancaMapaTelas from "../AliancaMapaTelas.svelte"

    /** o perfil ativo ve o Visual? ve as saidas? */
    export let verConteudo = true
    export let verSaida = true

    let currentOutput: Output | null = null
    $: if ($currentOutputSettings) currentOutput = clone({ id: $currentOutputSettings, ...$outputs[$currentOutputSettings] })

    $: if (currentOutput?.blackmagic) send(BLACKMAGIC, ["GET_DEVICES"])

    function updateOutput(key: string, value: any, outputId = "") {
        if (!outputId) outputId = currentOutput?.id || ""
        if (!outputId || !$outputs[outputId]) return

        if (key === "style") setTimeout(refreshOut)

        outputs.update((a: any) => {
            const out = a[outputId]
            if (!out) return a

            // Update value
            if (key.includes(".")) {
                let [p1, p2] = key.split(".")
                out[p1][p2] = value
                if (p2 === "lines" && !Number(value)) delete out[p1][p2]
            } else {
                out[key] = value
            }

            // IPC
            if (key === "enabled") {
                if (value) {
                    enableOutput(out)
                } else {
                    send(OUTPUT, ["REMOVE"], { id: outputId })
                    updateOutput("hideFromPreview", false, outputId)

                    ndiData.update((n) => {
                        delete n[outputId]
                        return n
                    })

                    AudioAnalyser.recorderDeactivate()
                }
            }

            if (out.enabled) {
                const ipcKeys = ["alwaysOnTop", "transparent", "invisible", "ndi", "webrtc", "rtmp"]
                if (key === "transparent") {
                    send(OUTPUT, ["CREATE"], { id: outputId, ...out })
                } else if (key === "blackmagic" || ipcKeys.includes(key)) {
                    send(OUTPUT, ["SET_VALUE"], { id: outputId, key, value: key === "blackmagic" ? out : value })
                }
            }

            return a
        })

        async function enableOutput(out: Output) {
            if (out.rtmp) await checkFFmpeg()
            send(OUTPUT, ["CREATE"], { ...out, id: outputId })
            AudioAnalyser.recorderActivate()
        }
    }

    function _toggleOutput(state: boolean) {
        toggleOutputEnabled.set(true) // disable preview output transitions (to prevent visual svelte bug)
        setTimeout(() => {
            updateOutput("enabled", state)
            if ($outputDisplay) toggleOutput(currentOutput?.id || "")
        }, 100)
    }

    // o que esta tela mostra (Slides ou Retorno): qualquer tela vira retorno e volta
    $: papel = papelDe(currentOutput)
    let avisoPapel = ""
    $: if (currentOutput?.id) avisoPapel = ""
    function trocarPapel(p: "slides" | "retorno") {
        avisoPapel = ""
        if (!currentOutput?.id || p === papel) return
        if (p === "retorno" && !primeiroModeloDeRetorno()) {
            avisoPapel = "Crie primeiro um modelo do palco, em Modelos"
            return
        }
        mudarPapel(currentOutput.id, p)
    }

    // ndi
    function updateNdiData(e: any, key: string) {
        let id = currentOutput?.id
        if (!id) return

        let newData = $outputs[id]?.ndiData
        if (!newData) newData = {}

        let value = e?.detail?.id ?? e

        newData[key] = value

        updateOutput("ndiData", newData)

        send(NDI, ["NDI_DATA"], { id, ...newData })

        if (key === "name" || key === "groups") {
            alertMessage.set("settings.restart_for_change")
            activePopup.set("alert")
            saved.set(false)
        }
    }

    // webrtc
    function updateWebrtcData(e: any, key: string) {
        let id = currentOutput?.id
        if (!id) return

        let value = e?.detail?.id ?? e
        const updated = updateOutputWebrtcData(id, key, value)
        if (!updated) return

        saved.set(false)
    }

    // RTMP

    function updateRtmpData(value: any, key: string) {
        if (!currentOutput?.id) return
        updateOutputRtmpData(currentOutput.id, key, value)
    }

    function extractPlatformName(urlString: string | undefined): string | null {
        if (!urlString) return null
        try {
            const normalizedUrl = urlString.replace(/^rtmp(s)?:\/\//i, "http$1://")
            const parsedUrl = new URL(normalizedUrl)
            const match = parsedUrl.hostname.toLowerCase().match(/([^.]+)\.[^.]+$/)
            return match ? match[1] : null
        } catch {
            return null
        }
    }

    // RTMP encoder

    let encoderOptions: { value: string; label: string; data?: string; disabled?: boolean }[] = [{ value: "auto", label: "Auto" }]
    // let detectingEncoders = false
    async function loadEncoders(force = false) {
        // detectingEncoders = true
        try {
            const detection = await requestMain(Main.ENCODER_DETECT, { force })
            const encoders = (detection?.encoders || []).sort((a, b) => a.label.localeCompare(b.label)).sort((a, b) => (a.available === b.available ? 0 : a.available ? -1 : 1))
            // .filter((a) => a.available) // should we hide unavailable encoders?
            const recommended = encoders.find((e) => e.id === detection?.recommended)
            encoderOptions = [{ value: "auto", label: "Auto", data: recommended?.label || "" }, ...encoders.map((e) => ({ value: e.id, label: e.label, data: e.available ? "" : e.reason, disabled: !e.available }))]
        } finally {
            // detectingEncoders = false
        }
    }

    function setEncoder(encoder: string) {
        special.update((a) => ({ ...a, rtmpEncoder: encoder }))
        sendMain(Main.SET_RTMP_ENCODER, { encoder })
        saved.set(false)
    }

    $: if (currentOutput?.rtmp && encoderOptions.length === 1) loadEncoders()

    // RTMP destinations

    function addDestination() {
        if (currentOutput?.id) addRtmpDestination(currentOutput.id)
    }
    function updateDestination(destinationId: string, key: keyof RtmpDestination, value: any) {
        if (currentOutput?.id) updateRtmpDestination(currentOutput.id, destinationId, key, value)
    }
    function removeDestination(destinationId: string) {
        if (currentOutput?.id) removeRtmpDestination(currentOutput.id, destinationId)
    }

    // Frame rates

    const framerates = [
        { value: "10", label: "10 fps" },
        { value: "12", label: "12 fps" },
        { value: "24", label: "24 fps" },
        { value: "25", label: "25 fps" },
        { value: "30", label: "30 fps" },
        { value: "48", label: "48 fps" },
        { value: "50", label: "50 fps" },
        { value: "60", label: "60 fps" }
    ]

    // blackmagic
    let blackmagicDevices: Option[] = []
    function getUsedBlackmagicDeviceIds(excludeId = "") {
        return Object.entries($outputs)
            .filter(([id, o]: any) => id !== excludeId && o.blackmagic && o.blackmagicData?.deviceId)
            .map(([_id, o]: any) => String(o.blackmagicData.deviceId))
    }

    function updateBlackmagicData(e: any, key: string) {
        let id = currentOutput?.id
        if (!id) return

        let newData = $outputs[id]?.blackmagicData
        if (!newData) newData = {}
        let value = e?.detail?.id || e?.detail?.name || e

        if (key === "deviceId") {
            const usedIds = getUsedBlackmagicDeviceIds(id)
            if (usedIds.includes(String(value))) {
                newToast("Device already in use by another output.")
                return
            }
        }

        newData[key] = value

        updateOutput("blackmagicData", newData)
        // send(NDI, ["NDI_DATA"], { id, ...newData })

        // wait for current value to update
        setTimeout(() => {
            if (key === "deviceId") {
                let device = blackmagicDevices.find((a) => a.id === value)
                if (!device) return

                let displayModes = device.data?.displayModes || []
                updateBlackmagicData(displayModes, "displayModes")
                if (displayModes.length) {
                    // try setting to "preferred" modes, or set to first available
                    updateBlackmagicData(displayModes.find((a) => a.name === "1080i59.94" || a.name === "1080p29.97")?.name || displayModes[0]?.name, "displayMode")
                }
            } else if (key === "displayMode") {
                let device = blackmagicDevices.find((a) => a.id === currentOutput?.blackmagicData?.deviceId)
                if (!device) return

                let displayModes = device.data?.displayModes || []
                let modeData = displayModes.find((a) => a.name === value) || {}
                if (!modeData.width) return

                // pixel format
                let pixelFormats = (modeData.videoModes || []).map((format) => ({ name: format }))
                updateBlackmagicData(pixelFormats, "pixelFormats")
                updateBlackmagicData(pixelFormats[0]?.name, "pixelFormat")

                // force resolution & update framerate
                updateOutput("forcedResolution", { width: modeData.width, height: modeData.height })
                updateBlackmagicData(modeData.frameRate, "framerate")
                // updateBlackmagicData(modeData.videoModes, "pixelFormats")

                // allow data to update first
                setTimeout(() => {
                    if (newData.displayMode && newData.pixelFormat) send(OUTPUT, ["SET_VALUE"], { id: currentOutput?.id, key: "blackmagic", value: currentOutput })
                })
            } else if (key === "pixelFormat" || key === "alphaKey" || key === "sdr") {
                if (key === "alphaKey") updateOutput("transparent", value)
                setTimeout(() => {
                    if (newData.displayMode && newData.pixelFormat) send(OUTPUT, ["SET_VALUE"], { id: currentOutput?.id, key: "blackmagic", value: currentOutput })
                })
            }

            saved.set(false)
        })
    }

    $: activeOutputs = Object.values($outputs).filter((a) => !a.stageOutput && a.enabled && a.active === true)

    // RECEIVE BLACKMAGIC DEVICES

    let listenerId = uid()
    onDestroy(() => destroy(BLACKMAGIC, listenerId))
    const receiveBMD = {
        GET_DEVICES: (data) => {
            const parsedData = JSON.parse(data)
            blackmagicDevices = parsedData.map((a) => ({
                id: a.deviceHandle,
                name: a.displayName || a.modelName,
                data: {
                    displayModes: a.outputDisplayModes || a.inputDisplayModes,
                    supportsInternalKeying: a.supportsInternalKeying || false,
                    supportsExternalKeying: a.supportsExternalKeying || false
                }
            }))
            // auto-select first available device (not in use)
            if (blackmagicDevices.length && (!currentOutput?.blackmagicData?.deviceId || !currentOutput?.blackmagicData?.displayModes?.length)) {
                const usedIds = getUsedBlackmagicDeviceIds(currentOutput?.id)
                const availableDevice = blackmagicDevices.find((d) => !usedIds.includes(String(d.id || "")))
                if (availableDevice) updateBlackmagicData({ detail: { id: availableDevice.id } }, "deviceId")
            }
        }
    }
    receive(BLACKMAGIC, receiveBMD, listenerId)

    // Check if alpha keying is supported by the device
    function isAlphaSupported(): boolean {
        const device = blackmagicDevices.find((a) => a.id === currentOutput?.blackmagicData?.deviceId)
        if (!device) return false
        return device.data?.supportsInternalKeying || device.data?.supportsExternalKeying || false
    }

    $: resolucao = currentOutput?.blackmagicData?.displayMode || `${currentOutput?.bounds?.width || 1920} × ${currentOutput?.bounds?.height || 1080}`

    // C4: ligar/desligar o envio por rede de DENTRO da propria secao (o mesmo updateOutput do fluxo de criacao).
    // Desligar com a saida NO AR (transmitindo por RTMP/WebRTC, ou mostrando conteudo) pede confirmacao inline: a mesma trava `isStreaming` do "Habilitada".
    let confirmaDesligar: { id: string; chave: "ndi" | "blackmagic" | "webrtc" | "rtmp" } | null = null
    $: if (confirmaDesligar && confirmaDesligar.id !== currentOutput?.id) confirmaDesligar = null
    $: transmitindo = !!(currentOutput?.webrtcData?.streaming || currentOutput?.rtmpData?.streaming)
    $: noAr = !!currentOutput && estadoDaSaida(currentOutput as any, $outputDisplay) === "ar"

    function alternarRede(chave: "ndi" | "blackmagic" | "webrtc" | "rtmp", ligar: boolean) {
        if (!ligar && currentOutput?.id && (transmitindo || noAr)) {
            confirmaDesligar = { id: currentOutput.id, chave }
            return
        }
        aplicarRede(chave, ligar)
    }
    async function aplicarRede(chave: "ndi" | "blackmagic" | "webrtc" | "rtmp", ligar: boolean) {
        confirmaDesligar = null
        const id = currentOutput?.id || ""
        if (ligar && chave === "rtmp" && !(await checkFFmpeg())) {
            return
        }
        updateOutput(chave, ligar)
        // RTMP nasce com um destino em branco (antes ele era escrito so de abrir a pagina)
        if (ligar && chave === "rtmp" && id && !($outputs[id] as any)?.rtmpData?.destinations?.length) addRtmpDestination(id)
        // desligar a placa devolve a resolucao do telao (a resolucao forcada so existe enquanto a placa esta em uso)
        if (!ligar && chave === "blackmagic" && id) {
            outputs.update((a: any) => {
                if (a[id]) delete a[id].forcedResolution
                return a
            })
        }
        if (ligar && chave !== "blackmagic") newToast("toast.output_capture_enabled")
        if (ligar) aberta = chave === "rtmp" || chave === "webrtc" ? "rede" : chave
    }
    $: placas = blackmagicDevices.length
    $: nomeNaRede = currentOutput?.ndiData?.name || `AliancaShow NDI${currentOutput?.name ? ` - ${currentOutput.name}` : ""}`

    // ---- a trava: so a coluna Saida, so enquanto ESTA tela mostra conteudo
    $: id = currentOutput?.id || ""
    $: travada = telaTrava(currentOutput as any, $outputDisplay) && !$telasDestravadas[id]
    $: saidaPorRede = !currentOutput?.stageOutput || !!(currentOutput?.ndi || currentOutput?.webrtc || currentOutput?.rtmp || currentOutput?.blackmagic)
    // tem de sobrar uma tela de slides, e a que esta transmitindo nao se desliga
    $: naoDesliga = !!currentOutput?.enabled && (transmitindo || (!currentOutput.stageOutput && activeOutputs.length < 2))
    $: lugar = currentOutput ? lugarDaTela(currentOutput as any, $telasDoSistema.telas, $telasDoSistema.cabine, $outputs as any) : { texto: "", problema: false }

    // ---- uma linha aberta por vez
    type Linha = "" | "monitor" | "ndi" | "rede" | "blackmagic"
    let aberta: Linha = ""
    let abertaDe = ""
    $: if (id !== abertaDe) {
        aberta = ""
        abertaDe = id
    }
    const ACHADOS: { [a: string]: Linha } = { monitor: "monitor", ndi: "ndi", transmissao: "rede", blackmagic: "blackmagic" }
    $: if (ACHADOS[$ajusteAchado]) aberta = ACHADOS[$ajusteAchado]
    $: if (travada) {
        aberta = ""
        confirmaDesligar = null
    }
    const abre = (l: Linha) => (aberta = aberta === l ? "" : l)

    function abrirMonitor() {
        popupData.set({ active: resolucao, trigger: () => null })
        activePopup.set("choose_screen")
    }
    $: comJanela = Object.values($outputs).filter((o) => !o.invisible).length
    function verTodas() {
        popupData.set({})
        activePopup.set("output_selector")
    }
    const NOMES_DE_REDE = { ndi: "a NDI", blackmagic: "a placa", webrtc: "a transmissão", rtmp: "a transmissão" }
    $: usadas = getUsedBlackmagicDeviceIds(id)
</script>

{#if currentOutput && $outputs[id]}
    <div class="det" data-acao="saidas-conteudo">
        {#if verConteudo}<AliancaCfgConteudo {id} />{/if}
        {#if verSaida}
            <div class="col">
                <AliancaCfgGrupo titulo="Saída">
                    <svelte:fragment slot="antes">
                        {#if travada}
                            <div class="trava" data-acao="saida-trava">
                                <span>{currentOutput.stageOutput ? "Travado: o palco está vendo esta tela" : "Travado: esta tela está no ar"}</span>
                                <button type="button" class="luz-bt" data-acao="saida-destravar" on:click={() => telasDestravadas.update((a) => ({ ...a, [id]: true }))}>Destravar</button>
                            </div>
                        {/if}
                    </svelte:fragment>
                    <!-- o nome nao muda nada no ar: fica fora da trava -->
                    <AliancaCfgLinha nome="Nome" ajuste="nome-tela" acao="saida-nome"><AliancaCfgCampo rotulo="Nome da tela" valor={currentOutput.name || ""} on:muda={(e) => updateOutput("name", e.detail)} /></AliancaCfgLinha>
                    <div class:travada inert={travada || undefined} data-acao="saida-miolo">
                        <AliancaCfgLinha nome="Mostra" ajuste="papel" acao="saida-papel" dica={avisoPapel} alerta>
                            <div class="luz-seg" role="tablist">
                                <button type="button" role="tab" class:on={papel === "slides"} class:a={papel === "slides"} aria-selected={papel === "slides"} data-papel="slides" on:click={() => trocarPapel("slides")}>Slides</button>
                                <button type="button" role="tab" class:on={papel === "retorno"} class:a={papel === "retorno"} aria-selected={papel === "retorno"} data-papel="retorno" on:click={() => trocarPapel("retorno")}>Palco</button>
                            </div>
                        </AliancaCfgLinha>
                        <AliancaCfgLinha nome="Ligada" ajuste="ligada">
                            <AliancaCfgChave rotulo="Ligada" acao="saida-ligada" ligada={!!currentOutput.enabled} travada={naoDesliga} dica={naoDesliga ? (transmitindo ? "Pare a transmissão antes" : "Precisa ficar uma tela ligada") : ""} on:muda={(e) => _toggleOutput(e.detail)} />
                        </AliancaCfgLinha>
                        {#if !currentOutput.invisible}
                            <AliancaCfgLinha nome="Monitor" ajuste="monitor" dica={lugar.texto} alerta={lugar.problema}>
                                <button type="button" class="luz-bt" class:on={aberta === "monitor"} data-acao="saida-monitor" aria-expanded={aberta === "monitor"} on:click={() => abre("monitor")}>{aberta === "monitor" ? "Fechar" : "Trocar"}</button>
                                <div slot="mais">
                                    {#if aberta === "monitor"}
                                        <div class="dentro mapa">
                                            <AliancaMapaTelas />
                                            <button type="button" class="luz-bt" data-acao="saida-monitor-mais" on:click={abrirMonitor}>Tamanho, posição e cortes</button>
                                            {#if comJanela > 1}<button type="button" class="luz-bt" data-acao="saidas-selecionar" on:click={verTodas}>Ver todas nos monitores</button>{/if}
                                        </div>
                                    {/if}
                                </div>
                            </AliancaCfgLinha>
                        {/if}
                        {#if currentOutput.invisible && !currentOutput.blackmagic}
                            <AliancaCfgLinha nome="Tamanho" acao="saida-tamanho" dica={resolucao}>
                                <button
                                    type="button"
                                    class="luz-bt"
                                    data-acao="saida-tamanho-mudar"
                                    on:click={() => {
                                        popupData.set({ active: resolucao, trigger: () => null })
                                        activePopup.set("change_output_values")
                                    }}>Mudar</button
                                >
                            </AliancaCfgLinha>
                        {/if}
                        {#if saidaPorRede}
                            <AliancaCfgLinha nome="NDI" ajuste="ndi" acao="saida-ndi" dica={currentOutput.ndi ? `Nome na rede: ${nomeNaRede}` : ""}>
                                {#if currentOutput.ndi}<button type="button" class="luz-bt" class:on={aberta === "ndi"} data-acao="saida-ndi-mais" aria-expanded={aberta === "ndi"} on:click={() => abre("ndi")}>{aberta === "ndi" ? "Fechar" : "Ajustar"}</button>{/if}
                                <AliancaCfgChave rotulo="Enviar por NDI" ligada={!!currentOutput.ndi} on:muda={(e) => alternarRede("ndi", e.detail)} />
                                <div slot="mais">
                                    {#if confirmaDesligar?.chave === "ndi"}<div class="desliga" data-acao="saida-desligar-confirma" role="alertdialog"><span>Desligar {NOMES_DE_REDE["ndi"]} com a tela no ar?</span><button type="button" class="luz-bt" data-acao="saida-desligar-sim" on:click={() => aplicarRede("ndi", false)}>Desligar</button><button type="button" class="luz-bt" data-acao="saida-desligar-nao" on:click={() => (confirmaDesligar = null)}>Cancelar</button></div>{/if}
                                    {#if currentOutput.ndi && aberta === "ndi"}<div class="dentro">
                                            <AliancaCfgLinha nome="Nome na rede"><AliancaCfgCampo rotulo="Nome na rede" acao="ndi-nome" valor={nomeNaRede} on:muda={(e) => updateNdiData(e.detail, "name")} /></AliancaCfgLinha>
                                            <AliancaCfgLinha nome="Grupo" dica="Mais de um, separe por vírgula"><AliancaCfgCampo rotulo="Grupo" acao="ndi-grupo" valor={currentOutput.ndiData?.groups || ""} exemplo="public" vazio largura={140} on:muda={(e) => updateNdiData(e.detail, "groups")} /></AliancaCfgLinha>
                                            <AliancaCfgLinha nome="Quadros por segundo"><AliancaCfgEscolha rotulo="Quadros por segundo" acao="ndi-quadros" valor={String(currentOutput.ndiData?.framerate || "30")} opcoes={framerates} on:muda={(e) => updateNdiData(e.detail, "framerate")} /></AliancaCfgLinha>
                                            <AliancaCfgLinha nome="Fundo transparente"><AliancaCfgChave rotulo="Fundo transparente na NDI" acao="ndi-transparente" ligada={!!currentOutput.transparent} on:muda={(e) => updateOutput("transparent", e.detail)} /></AliancaCfgLinha>
                                        </div>{/if}
                                </div>
                            </AliancaCfgLinha>
                            <AliancaCfgLinha nome="Transmissão pela internet" ajuste="transmissao" acao="saida-rede" dica={[currentOutput.rtmp && "RTMP " + resumoDeRede("rtmp", currentOutput), currentOutput.webrtc && "WebRTC " + resumoDeRede("webrtc", currentOutput)].filter(Boolean).join(" · ")}>
                                <button type="button" class="luz-bt" class:on={aberta === "rede"} data-acao="saida-rede-mais" aria-expanded={aberta === "rede"} on:click={() => abre("rede")}>{aberta === "rede" ? "Fechar" : "Ajustar"}</button>
                                <div slot="mais">
                                    {#if aberta === "rede"}<div class="dentro">
                                            <AliancaCfgLinha nome="RTMP" dica="YouTube, Facebook e outros" acao="saida-rtmp">
                                                <AliancaCfgChave rotulo="Enviar por RTMP" ligada={!!currentOutput.rtmp} on:muda={(e) => alternarRede("rtmp", e.detail)} />
                                                <div slot="mais">
                                                    {#if confirmaDesligar?.chave === "rtmp"}<div class="desliga" data-acao="saida-desligar-confirma" role="alertdialog"><span>Desligar {NOMES_DE_REDE["rtmp"]} com a tela no ar?</span><button type="button" class="luz-bt" data-acao="saida-desligar-sim" on:click={() => aplicarRede("rtmp", false)}>Desligar</button><button type="button" class="luz-bt" data-acao="saida-desligar-nao" on:click={() => (confirmaDesligar = null)}>Cancelar</button></div>{/if}
                                                </div>
                                            </AliancaCfgLinha>
                                            {#if currentOutput.rtmp}
                                                {#each currentOutput.rtmpData?.destinations || [] as destination, i (destination.id)}
                                                    {@const status = $rtmpStatus[id]?.[destination.id]}
                                                    {@const varios = (currentOutput?.rtmpData?.destinations || []).length > 1}
                                                    <div class="destino" data-destino={destination.id}>
                                                        <AliancaCfgLinha nome={`Destino ${i + 1}`} dica={[extractPlatformName(destination.url), status?.error || (status?.restarts ? `Reconectou ${status.restarts}×${status.lastIssue ? `: ${status.lastIssue}` : ""}` : "")].filter(Boolean).join(" · ")} alerta={!!(status?.error || status?.restarts)}>
                                                            <span class="dot {status?.state || 'idle'}" title={status?.error || status?.state || "parado"}></span>
                                                            {#if varios || destination.enabled === false}
                                                                {#if !destination.enabled || !destination.url}<button type="button" class="luz-bt" data-acao="rtmp-tirar" on:click={() => removeDestination(destination.id)}>Tirar</button>{/if}
                                                                <AliancaCfgChave rotulo={`Usar o destino ${i + 1}`} acao="rtmp-usar" ligada={destination.enabled !== false} on:muda={(e) => updateDestination(destination.id, "enabled", e.detail)} />
                                                            {/if}
                                                        </AliancaCfgLinha>
                                                        <AliancaCfgLinha nome="Endereço"><AliancaCfgCampo rotulo="Endereço" acao="rtmp-url" valor={destination.url || ""} exemplo="rtmp://…" vazio on:muda={(e) => updateDestination(destination.id, "url", e.detail)} /></AliancaCfgLinha>
                                                        <AliancaCfgLinha nome="Chave"><AliancaCfgCampo rotulo="Chave" acao="rtmp-chave" valor={destination.key || ""} tipo="password" vazio on:muda={(e) => updateDestination(destination.id, "key", e.detail)} /></AliancaCfgLinha>
                                                    </div>
                                                {/each}
                                                <AliancaCfgLinha nome="Mais um destino"><button type="button" class="luz-bt" data-acao="rtmp-novo" disabled={(currentOutput?.rtmpData?.destinations || []).some((a) => !a.url)} on:click={addDestination}>Pôr destino</button></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Quadros por segundo"><AliancaCfgEscolha rotulo="Quadros por segundo" acao="rtmp-quadros" valor={String(currentOutput.rtmpData?.fps || "30")} opcoes={framerates} on:muda={(e) => updateRtmpData(e.detail, "fps")} /></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Qualidade"><AliancaCfgCampo rotulo="Qualidade" acao="rtmp-taxa" valor={String(currentOutput.rtmpData?.bitrate || "4000")} largura={80} unidade="kbps" on:muda={(e) => updateRtmpData(e.detail, "bitrate")} /></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Codificador" dica="Vale para todas as telas"><AliancaCfgEscolha rotulo="Codificador" acao="rtmp-codificador" valor={$special.rtmpEncoder || "auto"} opcoes={encoderOptions} on:muda={(e) => setEncoder(e.detail)} /></AliancaCfgLinha>
                                                {#if currentOutput.enabled && hasStreamableDestination(currentOutput.rtmpData)}<div class="vai"><button type="button" class="luz-bt" class:forte={!currentOutput.rtmpData?.streaming} data-acao="rtmp-transmitir" on:click={() => (currentOutput?.rtmpData?.streaming ? stopRtmpStreaming(id, true) : startRtmpStreaming(id))}>{currentOutput.rtmpData?.streaming ? "Parar a transmissão" : "Começar a transmitir"}</button></div>{/if}
                                            {/if}
                                            <AliancaCfgLinha nome="WebRTC" dica="Pouco atraso" acao="saida-webrtc">
                                                <AliancaCfgChave rotulo="Enviar por WebRTC" ligada={!!currentOutput.webrtc} on:muda={(e) => alternarRede("webrtc", e.detail)} />
                                                <div slot="mais">
                                                    {#if confirmaDesligar?.chave === "webrtc"}<div class="desliga" data-acao="saida-desligar-confirma" role="alertdialog">
                                                            <span>Desligar {NOMES_DE_REDE["webrtc"]} com a tela no ar?</span><button type="button" class="luz-bt" data-acao="saida-desligar-sim" on:click={() => aplicarRede("webrtc", false)}>Desligar</button><button type="button" class="luz-bt" data-acao="saida-desligar-nao" on:click={() => (confirmaDesligar = null)}>Cancelar</button>
                                                        </div>{/if}
                                                </div>
                                            </AliancaCfgLinha>
                                            {#if currentOutput.webrtc}
                                                <AliancaCfgLinha nome="Endereço WHIP"><AliancaCfgCampo rotulo="Endereço WHIP" acao="webrtc-url" valor={currentOutput.webrtcData?.url || ""} exemplo="https://…" vazio on:muda={(e) => updateWebrtcData(e.detail, "url")} /></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Código de acesso" dica="Só se o serviço pedir"><AliancaCfgCampo rotulo="Código de acesso" acao="webrtc-token" valor={currentOutput.webrtcData?.token || ""} tipo="password" vazio on:muda={(e) => updateWebrtcData(e.detail, "token")} /></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Quadros por segundo"><AliancaCfgEscolha rotulo="Quadros por segundo" acao="webrtc-quadros" valor={String(currentOutput.webrtcData?.fps || "30")} opcoes={framerates} on:muda={(e) => updateWebrtcData(e.detail, "fps")} /></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Qualidade"><AliancaCfgCampo rotulo="Qualidade" acao="webrtc-taxa" valor={String(currentOutput.webrtcData?.bitrate || "4000")} largura={80} unidade="kbps" on:muda={(e) => updateWebrtcData(e.detail, "bitrate")} /></AliancaCfgLinha>
                                                {#if currentOutput.enabled && currentOutput.webrtcData?.url}<div class="vai"><button type="button" class="luz-bt" class:forte={!currentOutput.webrtcData?.streaming} data-acao="webrtc-transmitir" on:click={() => (currentOutput?.webrtcData?.streaming ? stopStreaming(id, true) : startStreaming(id))}>{currentOutput.webrtcData?.streaming ? "Parar a transmissão" : "Começar a transmitir"}</button></div>{/if}
                                            {/if}
                                        </div>{/if}
                                </div>
                            </AliancaCfgLinha>
                            <AliancaCfgLinha nome="Placa Blackmagic" ajuste="blackmagic" acao="saida-blackmagic" dica={currentOutput.blackmagic ? resumoDeRede("blackmagic", currentOutput, placas) : ""}>
                                {#if currentOutput.blackmagic}<button type="button" class="luz-bt" class:on={aberta === "blackmagic"} data-acao="saida-blackmagic-mais" aria-expanded={aberta === "blackmagic"} on:click={() => abre("blackmagic")}>{aberta === "blackmagic" ? "Fechar" : "Ajustar"}</button>{/if}
                                <AliancaCfgChave rotulo="Enviar pela placa Blackmagic" ligada={!!currentOutput.blackmagic} on:muda={(e) => alternarRede("blackmagic", e.detail)} />
                                <div slot="mais">
                                    {#if confirmaDesligar?.chave === "blackmagic"}<div class="desliga" data-acao="saida-desligar-confirma" role="alertdialog">
                                            <span>Desligar {NOMES_DE_REDE["blackmagic"]} com a tela no ar?</span><button type="button" class="luz-bt" data-acao="saida-desligar-sim" on:click={() => aplicarRede("blackmagic", false)}>Desligar</button><button type="button" class="luz-bt" data-acao="saida-desligar-nao" on:click={() => (confirmaDesligar = null)}>Cancelar</button>
                                        </div>{/if}
                                    {#if currentOutput.blackmagic && aberta === "blackmagic"}<div class="dentro">
                                            <AliancaCfgLinha nome="Placa" dica={placas ? "" : "Nenhuma placa encontrada"}
                                                ><AliancaCfgEscolha rotulo="Placa" acao="placa-qual" valor={String(currentOutput.blackmagicData?.deviceId || "")} opcoes={blackmagicDevices.map((d) => ({ value: String(d.id || ""), label: usadas.includes(String(d.id || "")) ? `${d.name} (em uso)` : d.name, disabled: usadas.includes(String(d.id || "")) }))} on:muda={(e) => updateBlackmagicData(e.detail, "deviceId")} /></AliancaCfgLinha
                                            >
                                            {#if currentOutput.blackmagicData?.deviceId}
                                                <AliancaCfgLinha nome="Formato"><AliancaCfgEscolha rotulo="Formato" acao="placa-formato" valor={currentOutput.blackmagicData?.displayMode || ""} opcoes={(currentOutput.blackmagicData?.displayModes || []).map((m) => ({ value: m.name, label: m.name }))} on:muda={(e) => updateBlackmagicData(e.detail, "displayMode")} /></AliancaCfgLinha>
                                                <AliancaCfgLinha nome="Formato de cor"><AliancaCfgEscolha rotulo="Formato de cor" acao="placa-cor" valor={currentOutput.blackmagicData?.pixelFormat || ""} opcoes={(currentOutput.blackmagicData?.pixelFormats || []).map((m) => ({ value: m.name, label: m.name }))} on:muda={(e) => updateBlackmagicData(e.detail, "pixelFormat")} /></AliancaCfgLinha>
                                                {#if currentOutput.blackmagicData?.pixelFormat?.includes("YUV")}
                                                    <AliancaCfgLinha nome="Cor comum (SDR)" dica="Rec. 709"><AliancaCfgChave rotulo="Cor comum (SDR)" acao="placa-sdr" ligada={currentOutput.blackmagicData?.sdr !== false} on:muda={(e) => updateBlackmagicData(e.detail, "sdr")} /></AliancaCfgLinha>
                                                {/if}
                                                {#if isAlphaSupported()}
                                                    <AliancaCfgLinha nome="Fundo transparente"><AliancaCfgChave rotulo="Fundo transparente na placa" acao="placa-alpha" ligada={!!currentOutput.blackmagicData?.alphaKey} on:muda={(e) => updateBlackmagicData(e.detail, "alphaKey")} /></AliancaCfgLinha>
                                                {/if}
                                            {/if}
                                        </div>{/if}
                                </div>
                            </AliancaCfgLinha>
                        {/if}
                    </div>
                </AliancaCfgGrupo>
            </div>
            <AliancaCfgAjustes {id} mudar={updateOutput} />
        {/if}
    </div>
{/if}

<style>
    .det {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 20px;
        align-items: start;
    }
    /* perfil que so ve uma coluna: a linha nao estica a tela inteira */
    .det > :global(:only-child) {
        max-width: 820px;
    }
    .col {
        min-width: 0;
    }
    .trava,
    .desliga {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 48px;
        padding: 6px 8px 6px 16px;
        box-sizing: border-box;
        background: var(--luz-ambar-lavagem);
        color: var(--luz-ambar);
        font-size: 14px;
        font-weight: 600;
    }
    .trava {
        margin-bottom: 8px;
        border-radius: var(--luz-raio-cartao);
    }
    .trava span,
    .desliga span {
        flex: 1;
        min-width: 0;
    }
    .travada {
        opacity: 0.45;
    }
    .dentro {
        border-top: 1px solid var(--luz-linha);
        padding-left: 12px;
    }
    .mapa {
        padding: 12px 12px 12px 16px;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
    }
    .destino {
        border-top: 1px solid var(--luz-linha);
        padding-left: 12px;
    }
    .vai {
        padding: 8px 12px 12px 16px;
        border-top: 1px solid var(--luz-linha);
    }
    .dot {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--luz-fraco);
    }
    .dot.live {
        background: var(--luz-verde);
    }
    .dot.connecting,
    .dot.reconnecting {
        background: var(--luz-ambar);
    }
    .dot.error {
        background: var(--luz-vermelho);
    }
</style>
