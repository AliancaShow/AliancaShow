<script lang="ts">
    // Configuracoes > Telas (leva 44): um cartao por tela, com o que ela mostra agora. Criar, renomear, duplicar e apagar (botao direito) valem
    // na hora. A previa e a mesma captura do Mostrar (nunca decodifica o video de novo).
    import { tick } from "svelte"
    import { OUTPUT } from "../../../../types/Channels"
    import type { ClickEvent } from "../../../../types/Main"
    import type { Output } from "../../../../types/Output"
    import { AudioAnalyser } from "../../../audio/audioAnalyser"
    import { checkPrimaryOutputRouting, createOutputAudioChannel } from "../../../audio/routing/audioRoutingInit"
    import { activeRename, activeTriggerFunction, currentOutputSettings, outputDisplay, outputs, special, styles } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { estadoDaSaida } from "../../../utils/aliancaSaidasLogica"
    import { lugarDaTela, telasDoSistema } from "../../../utils/aliancaConfigTelas"
    import { telaPrincipal } from "../../../utils/aliancaSaidaDoEditorLogica"
    import { waitForPopupData } from "../../../utils/popup"
    import { send } from "../../../utils/request"
    import { clone, keysToID, sortByName, sortObject } from "../../helpers/array"
    import { addOutput, addRtmpDestination, checkFFmpeg, getResolution, refreshOut } from "../../helpers/output"
    import AliancaPreviaDesenhada from "../../main/AliancaPreviaDesenhada.svelte"
    import AliancaCaptura from "../../output/AliancaCaptura.svelte"
    import SelectElem from "../../system/SelectElem.svelte"

    // prevent "resetting" rename if output changed while renaming
    $: updatedOutputs = $outputs
    let currentOutputs = clone($outputs)
    $: {
        let newOutputs = clone(updatedOutputs)
        Object.values(newOutputs).map((a) => {
            delete a.out
            return a
        })
        let currOutputs = clone(currentOutputs)
        Object.values(currOutputs).map((a) => {
            delete a.out
            return a
        })

        if (JSON.stringify(newOutputs) !== JSON.stringify(currOutputs)) {
            currentOutputs = clone(updatedOutputs)
        }
    }

    ///

    let outputsList: Output[] = []
    $: outputsList = sortObject(sortByName(keysToID(currentOutputs)), "stageOutput")

    $: if (outputsList.length && (!$currentOutputSettings || !currentOutputs[$currentOutputSettings])) currentOutputSettings.set(outputsList.find((a) => a.enabled)?.id || outputsList[0].id || "")

    let currentOutput: Output | null = null
    $: if ($currentOutputSettings) currentOutput = { id: $currentOutputSettings, ...currentOutputs[$currentOutputSettings] }

    function updateOutput(key: string, value: any, outputId = currentOutput?.id || "") {
        if (!outputId || !$outputs[outputId]) return

        if (key === "style") setTimeout(refreshOut)

        outputs.update((a: any) => {
            const out = a[outputId]

            // Update value
            if (key.includes(".")) {
                const [p1, p2] = key.split(".")
                out[p1][p2] = value
                if (p2 === "lines" && !Number(value)) delete out[p1][p2]
            } else {
                out[key] = value
            }

            if (key === "enabled" && value) {
                send(OUTPUT, ["CREATE"], { ...out, id: outputId })
                // checkWindowCapture()
                AudioAnalyser.recorderActivate()
            }

            const captureTypeKeys = ["blackmagic", "ndi", "webrtc", "rtmp"]
            const ipcKeys = ["alwaysOnTop", "transparent", "invisible"]
            if (out.enabled && (captureTypeKeys.includes(key) || ipcKeys.includes(key))) {
                if (value && captureTypeKeys.includes(key)) newToast("toast.output_capture_enabled")
                send(OUTPUT, ["SET_VALUE"], { id: outputId, key, value: key === "blackmagic" ? out : value })
            }

            return a
        })
    }

    // CREATE

    $: if ($activeTriggerFunction === "create_output") createOutput()
    async function createOutput(e?: ClickEvent) {
        const skipPopup = e?.detail.ctrl
        // output type (local/network)
        let setup = { localType: "window", networkType: "" }
        if (!skipPopup) {
            // leva 44: fechar a pergunta (X, Esc) CANCELA. Antes criava assim mesmo uma janela de tela cheia, por cima do operador
            const resposta = await waitForPopupData("choose_output_type")
            if (!resposta) return
            setup = resposta
        }
        const { localType, networkType } = setup

        // FFmpeg check for RTMP
        if (networkType === "rtmp" && !(await checkFFmpeg())) return

        // create
        let name = ""
        if (networkType && !localType) {
            if (networkType === "ndi") name = "NDI"
            else if (networkType === "webrtc") name = "WebRTC"
            else if (networkType === "rtmp") name = "RTMP"
        }

        // 25/nov ("aprovo papeis-saida"): toda tela nasce de slides, sem estilo: o aplicador do Visual da um so dela
        const outputId = addOutput(false, "", false, name)

        // apply settings
        if (!skipPopup) {
            if (localType !== "window") {
                updateOutput("invisible", true, outputId)
                if (!localType && networkType === "ndi") updateOutput("transparent", true, outputId)
            }

            if (localType === "blackmagic") updateOutput("blackmagic", true, outputId)
            if (networkType === "ndi") updateOutput("ndi", true, outputId)
            else if (networkType === "webrtc") updateOutput("webrtc", true, outputId)
            else if (networkType === "rtmp") {
                updateOutput("rtmp", true, outputId)
                addRtmpDestination(outputId)
            }

            updateOutput("enabled", true, outputId)

            if (networkType) createOutputAudioChannel(outputId)
            else checkPrimaryOutputRouting()
        }
        currentOutputSettings.set(outputId)
    }

    // C4: saidas criadas depois que esta pagina abriu levam o selo NOVO (ambar) ate a pagina fechar
    const iniciais = new Set(Object.keys($outputs))
    $: novas = outputsList.filter((o) => !iniciais.has(o.id || "")).map((o) => o.id || "")

    // vermelho = a saida esta mostrando conteudo AGORA (janela ligada e algo no ar); verde = habilitada; sem ponto = desligada
    const estado = (tab: Output, janelasLigadas: boolean) => estadoDaSaida(tab as any, janelasLigadas)

    // "Renomear" do menu de contexto da aba: leva ao campo Nome desta pagina (a aba e so um botao, nao um campo)
    $: if (typeof $activeRename === "string" && $activeRename.startsWith("output_")) renomearPeloCampo($activeRename.slice("output_".length))
    async function renomearPeloCampo(id: string) {
        activeRename.set(null)
        if (!$outputs[id]) return
        currentOutputSettings.set(id)
        await tick()
        await new Promise((r) => setTimeout(r, 80))
        const campo = document.querySelector("[data-acao=saida-nome] input") as HTMLInputElement | null
        campo?.focus()
        campo?.select()
    }

    /** o botao "Nova tela" mora no cabecalho da pagina (Ctrl pula as perguntas) */
    export function criar(e: MouseEvent) {
        createOutput({ detail: { ctrl: e.ctrlKey } } as unknown as ClickEvent)
    }

    // 25/nov ("aprovo papeis-saida"): a SAIDA PRINCIPAL (tela grande do No ar, a que a faixa de video comanda, o formato do editor)
    $: principal = telaPrincipal($outputs, $special?.aliancaSaidaPrincipal)
    const resDe = (id: string, ..._deps: unknown[]) => getResolution(null, [$outputs, $styles], false, id) || { width: 1920, height: 1080 }
    $: colunas = Math.max(4, Math.min(6, outputsList.length))
</script>

<div class="tls" role="tablist" data-acao="saidas-abas" style="--n: {colunas}">
    {#each outputsList as tab (tab.id)}
        {@const id = tab.id || ""}
        {@const vivo = $outputs[id] || tab}
        {@const est = estado(vivo, $outputDisplay)}
        {@const r = resDe(id, $outputs, $styles)}
        {@const lugar = lugarDaTela(vivo, $telasDoSistema.telas, $telasDoSistema.cabine, currentOutputs)}
        <SelectElem id="output" data={{ id }} fill>
            <button type="button" role="tab" aria-selected={$currentOutputSettings === id} class="tl context #output_screen{tab.stageOutput ? '_stage' : ''}" class:on={$currentOutputSettings === id} class:des={vivo.enabled === false} data-saida={id} on:click={() => currentOutputSettings.set(id)}>
                <span class="cena"><span class="mini" style="--p: {r.width / r.height}"><AliancaCaptura outputId={id} proporcao="{r.width}/{r.height}"><AliancaPreviaDesenhada outputId={id} /></AliancaCaptura></span></span>
                <b>
                    {#if tab.color}<i class="cor" data-acao="saida-cor" style="--color: {tab.color}"></i>{/if}
                    <span class="nome">{tab.name || "Sem nome"}</span>
                    {#if id === principal}<em>principal</em>{/if}
                    {#if novas.includes(id)}<em data-acao="saida-nova">nova</em>{/if}
                    {#if lugar.problema}<i class="al" title={lugar.texto}></i>{:else if est === "ar"}<i class="ar" data-estado="ar" title="No ar"></i>{/if}
                </b>
                <small class:alerta={lugar.problema}>{lugar.texto}</small>
            </button>
        </SelectElem>
    {/each}
</div>

<style>
    .tls {
        display: grid;
        grid-template-columns: repeat(var(--n), minmax(0, 1fr));
        gap: 16px;
        margin-bottom: 24px;
    }
    @media (max-width: 1500px) {
        .tls {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 8px;
            margin-bottom: 16px;
        }
    }
    .tl {
        display: block;
        width: 100%;
        min-width: 0;
        padding: 10px;
        border: 0;
        border-radius: var(--luz-raio-cartao);
        background: transparent;
        color: var(--luz-texto);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .tl:hover {
        background: var(--luz-hover);
    }
    .tl.on {
        background: var(--luz-bt);
        box-shadow: var(--luz-bt-sombra);
    }
    .tl:focus-visible {
        outline: 2px solid var(--luz-anel);
    }
    .cena {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 180px;
        padding: 10px;
        margin-bottom: 10px;
        box-sizing: border-box;
        border-radius: var(--luz-raio-botao);
        background: var(--luz-poco);
        box-shadow: var(--luz-poco-sombra);
        container-type: size;
    }
    @media (max-width: 1500px), (max-height: 860px) {
        .cena {
            height: 124px;
        }
    }
    /* a maior caixa do formato da tela que cabe na cena */
    .mini {
        display: block;
        width: min(100cqw, 100cqh * var(--p));
        pointer-events: none;
        box-shadow: var(--luz-imagem-sombra);
    }
    .des .mini {
        opacity: 0.3;
    }
    b {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 15px;
        font-weight: 650;
    }
    .nome {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    em {
        flex-shrink: 0;
        padding: 2px 8px;
        border-radius: var(--luz-raio-selo);
        background: var(--luz-bt-fundo);
        color: var(--luz-medio);
        font-size: 11px;
        font-style: normal;
        font-weight: 600;
    }
    b i {
        flex-shrink: 0;
        width: 8px;
        height: 8px;
        border-radius: 50%;
    }
    /* etiqueta quadrada: bolinha e so para "no ar" */
    b .cor {
        border-radius: 2px;
        background: var(--color);
    }
    .al {
        margin-left: auto;
        background: var(--luz-ambar);
    }
    .ar {
        margin-left: auto;
        background: var(--luz-vermelho);
    }
    small {
        display: block;
        font-size: 13px;
        color: var(--luz-mudo);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .on small {
        color: var(--luz-medio);
    }
    small.alerta {
        color: var(--luz-ambar);
    }
</style>
