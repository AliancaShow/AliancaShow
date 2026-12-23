<script lang="ts">
    // Configuracoes > Conexoes (leva 44): o que fala com o AliancaShow. Abrir a pagina nao grava nada (antes o endereco do OBS era regravado).
    import { onMount } from "svelte"
    import type { ContentProviderId } from "../../../../electron/contentProviders/base/types"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, activeShow, activeTriggerFunction, cloudSyncData, companion, connections, contentProviderData, disabledServers, maxConnections, notFound, obsData, outputs, popupData, ports, projectTemplates, providerConnections, serverData, special } from "../../../stores"
    import { contentProviderSync } from "../../../utils/startup"
    import { keysToID, sortByName } from "../../helpers/array"
    import { checkWindowCapture } from "../../helpers/output"
    import { startRemoteController, stopRemoteController } from "../../../utils/remoteController"
    import { configSecao } from "../../../utils/aliancaConfigSecao"
    import { sirvo } from "../../../utils/aliancaSirvo"
    import { observarEstado, type EstadoRemote } from "../../../utils/aliancaRemote"
    import AliancaCfgCampo from "../AliancaCfgCampo.svelte"
    import AliancaCfgChave from "../AliancaCfgChave.svelte"
    import AliancaCfgEscolha from "../AliancaCfgEscolha.svelte"
    import AliancaCfgGrupo from "../AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "../AliancaCfgLinha.svelte"
    import AliancaCfgPagina from "../AliancaCfgPagina.svelte"
    import AliancaRemote from "../AliancaRemote.svelte"
    import AliancaSirvo from "../AliancaSirvo.svelte"

    let ip = "localhost"

    onMount(async () => {
        ip = ((await requestMain(Main.IP)) || ["localhost"])[0]
    })

    function toggleServer(value: boolean, id: string) {
        disabledServers.update((a) => {
            a[id] = !value
            return a
        })

        if (value) {
            popupData.set({ ip, id })
            activePopup.set("connect")
        }

        if (id === "output_stream") {
            if ($serverData?.output_stream?.outputId && !$outputs[$serverData.output_stream.outputId]) {
                serverData.update((a) => {
                    delete a.output_stream.outputId
                    return a
                })
            }

            if (value) checkWindowCapture()
        }
    }

    function toggleCompanion(value: boolean) {
        companion.update((a) => {
            a.enabled = value
            return a
        })

        if (value) sendMain(Main.WEBSOCKET_START, $ports.companion)
        else sendMain(Main.WEBSOCKET_STOP)
    }

    function restart() {
        sendMain(Main.START, { ports: $ports, max: $maxConnections, disabled: $disabledServers, data: $serverData })
    }

    // restart servers on toggle on/off
    let initial = true
    $: {
        $disabledServers
        if (initial) initial = false
        else restart()
    }

    $: if ($activeTriggerFunction.includes("open_connection_") && ip !== "localhost") openConnection()
    function openConnection() {
        const id = $activeTriggerFunction.slice(16)
        popupData.set({ ip, id })
        activePopup.set("connect")
        activeTriggerFunction.set("")
    }

    // `original` = o nome que aparece no celular e nos manuais
    const servers = [
        { id: "remote", nome: "Controlar pelo celular", original: "RemoteShow", padrao: true },
        { id: "stage", nome: "Retorno em tablet ou TV", original: "StageShow", padrao: true },
        { id: "output_stream", nome: "Ver o telão no navegador", original: "OutputShow", padrao: false },
        { id: "controller", nome: "Mesa de controle no navegador", original: "ControlShow", padrao: false }
    ]
    const ligadoServidor = (s: { id: string; padrao: boolean }, d: any) => (s.padrao ? d[s.id] !== true : d[s.id] === false)
    const quantos = (id: string, c: any) => Object.keys(c[id.toUpperCase()] || {}).length
    const dicaDe = (s: { id: string; original: string }, c: any, dados: any) => [s.original, quantos(s.id, c) && `${quantos(s.id, c)} ligado${quantos(s.id, c) > 1 ? "s" : ""} agora`, s.id === "output_stream" && dados?.output_stream?.sendAudio && "com som"].filter(Boolean).join(" · ")
    /** endereco, codigo QR, senha e porta de cada um */
    function verComoLigar(id: string) {
        popupData.set(id === "clicker" ? { remoteController: true } : { ip, id })
        activePopup.set("connect")
    }

    $: cloudOnly = { churchApps: !!$special.churchAppsCloudOnly }
    function contentProviderConnect(providerId: ContentProviderId) {
        if (!$providerConnections[providerId] || cloudOnly[providerId]) {
            if (providerId === "churchApps") {
                special.update((a) => {
                    delete a.churchAppsCloudOnly
                    return a
                })

                if ($cloudSyncData.enabled === undefined) {
                    cloudSyncData.set({ enabled: false, id: "churchApps" })
                }
            }

            sendMain(Main.PROVIDER_LOAD_SERVICES, { providerId, cloudOnly: cloudOnly[providerId] || false })
        } else {
            if ($cloudSyncData.enabled && providerId === $cloudSyncData.id) {
                // should remain connected to cloud
                special.update((a) => {
                    a.churchAppsCloudOnly = true
                    return a
                })
                return
            }

            requestMain(Main.PROVIDER_DISCONNECT, { providerId }, (a) => {
                if (!a?.success) return
                providerConnections.update((c) => {
                    c[providerId] = false
                    return c
                })
            })
        }
    }

    function syncContentProvider() {
        contentProviderSync()

        activeShow.set(null)
        notFound.set({ show: [], bible: [] })
    }

    function updateProvider(id: ContentProviderId, key: string, value: any) {
        contentProviderData.update((a) => {
            if (!a[id]) a[id] = {}
            a[id][key] = value
            return a
        })
    }

    $: projectTemplateOptions = [{ value: "", label: "Nenhum" }, ...sortByName(keysToID($projectTemplates)).map(({ id, name }) => ({ value: id, label: name }))]

    const ORIGEM = [
        { value: "", label: "Perguntar" },
        { value: "local", label: "Usar a deste computador" },
        { value: "online", label: "Usar a da internet" }
    ]
    const SERVICOS: { id: ContentProviderId; nome: string; site?: string }[] = [
        { id: "planningcenter", nome: "Planning Center", site: "https://planningcenter.com" },
        { id: "churchApps", nome: "ChurchApps", site: "https://b1.church" },
        { id: "amazinglife", nome: "APlay" }
    ]
    $: servico = SERVICOS.find((s) => $providerConnections[s.id] && !cloudOnly[s.id]) || null

    // Remote Control

    function toggleRemoteController(value: boolean) {
        special.update((a) => ({ ...a, remoteController: value }))

        if (value) {
            popupData.set({ remoteController: true })
            activePopup.set("connect")
            if ($special.remoteControllerId) startRemoteController()
        } else {
            stopRemoteController()
        }
    }

    // Sirvo e celular da equipe: abrem dentro da linha (a pilula do topo pede por `configSecao`)
    let aberta: "" | "sirvo" | "remote" | "obs" | "servicos" = ""
    $: if ($configSecao === "sirvo" || $configSecao === "remote") {
        aberta = $configSecao
        configSecao.set("")
    }
    const abre = (l: typeof aberta) => (aberta = aberta === l ? "" : l)
    let celular: EstadoRemote = { ligado: false, entrando: false, email: "", erro: "", ultimaSync: 0, baixando: 0 }
    onMount(() => observarEstado((e) => (celular = e)))
    const SIRVO: { [s: string]: string } = { sem_chave: "Desligado", conectando: "Conectando…", conectado: "Conectado", caido: "Sem conexão", chave_invalida: "Chave inválida" }
</script>

<AliancaCfgPagina titulo="Conexões">
    <AliancaCfgGrupo titulo="Da igreja">
        <AliancaCfgLinha nome="Sirvo" ajuste="sirvo" dica="Roteiro, músicas e chat do culto" acao="conexao-sirvo">
            <span class="st" class:ok={$sirvo.status === "conectado"} class:ruim={$sirvo.status === "caido" || $sirvo.status === "chave_invalida"}>{SIRVO[$sirvo.status] || ""}</span>
            <button type="button" class="luz-bt" class:on={aberta === "sirvo"} data-acao="sirvo-abrir" aria-expanded={aberta === "sirvo"} on:click={() => abre("sirvo")}>{aberta === "sirvo" ? "Fechar" : $sirvo.status === "sem_chave" ? "Conectar" : "Abrir"}</button>
            <div slot="mais">
                {#if aberta === "sirvo"}<div class="dentro"><AliancaSirvo /></div>{/if}
            </div>
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="Celular da equipe" ajuste="celular" dica="Recebe o que a equipe manda pelo AliançaShow Remote" acao="conexao-celular">
            <span class="st" class:ok={celular.ligado}>{celular.ligado ? "Conectado" : "Desligado"}</span>
            <button type="button" class="luz-bt" class:on={aberta === "remote"} data-acao="celular-abrir" aria-expanded={aberta === "remote"} on:click={() => abre("remote")}>{aberta === "remote" ? "Fechar" : celular.ligado ? "Abrir" : "Conectar"}</button>
            <div slot="mais">
                {#if aberta === "remote"}<div class="dentro"><AliancaRemote /></div>{/if}
            </div>
        </AliancaCfgLinha>
    </AliancaCfgGrupo>
    <AliancaCfgGrupo titulo="Outros aparelhos na rede">
        {#each servers as s (s.id)}
            {@const ligado = ligadoServidor(s, $disabledServers)}
            <AliancaCfgLinha nome={s.nome} ajuste={s.id} dica={dicaDe(s, $connections, $serverData)}>
                {#if ligado}<button type="button" class="luz-bt" data-acao="ver-{s.id}" on:click={() => verComoLigar(s.id)}>Como ligar</button>{/if}
                <AliancaCfgChave rotulo={s.nome} acao="servidor-{s.id}" ligada={ligado} on:muda={(e) => toggleServer(e.detail, s.id)} />
            </AliancaCfgLinha>
        {/each}
        <AliancaCfgLinha nome="Passar slides pelo celular" ajuste="clicker" dica="Remote Clicker">
            {#if $special.remoteController}<button type="button" class="luz-bt" data-acao="ver-clicker" on:click={() => verComoLigar("clicker")}>Como ligar</button>{/if}
            <AliancaCfgChave rotulo="Passar slides pelo celular" acao="servidor-clicker" ligada={!!$special.remoteController} on:muda={(e) => toggleRemoteController(e.detail)} />
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="OBS Studio" ajuste="obs" dica={$obsData.enabled ? `Troca de cena pelo AliançaShow · ${$obsData.ip || "localhost"}:${$obsData.port || 4455}` : "Troca de cena pelo AliançaShow"}>
            {#if $obsData.enabled}<button type="button" class="luz-bt" class:on={aberta === "obs"} data-acao="obs-mais" aria-expanded={aberta === "obs"} on:click={() => abre("obs")}>{aberta === "obs" ? "Fechar" : "Ajustar"}</button>{/if}
            <AliancaCfgChave rotulo="OBS Studio" acao="servidor-obs" ligada={!!$obsData.enabled} on:muda={(e) => obsData.update((a) => ({ ...a, enabled: e.detail }))} />
            <div slot="mais">
                {#if aberta === "obs" && $obsData.enabled}<div class="dentro">
                        <AliancaCfgLinha nome="Endereço"><AliancaCfgCampo rotulo="Endereço do OBS" acao="obs-ip" valor={$obsData.ip || "localhost"} on:muda={(e) => obsData.update((a) => ({ ...a, ip: e.detail }))} /></AliancaCfgLinha>
                        <AliancaCfgLinha nome="Porta"><AliancaCfgCampo rotulo="Porta do OBS" acao="obs-porta" tipo="number" min={1} max={65535} largura={90} valor={$obsData.port || 4455} on:muda={(e) => obsData.update((a) => ({ ...a, port: e.detail }))} /></AliancaCfgLinha>
                    </div>{/if}
            </div>
        </AliancaCfgLinha>
        <!-- Bitfocus Companion (WebSocket/REST/OSC) -->
        <AliancaCfgLinha nome="Stream Deck e programas" ajuste="companion" dica="Companion e API">
            {#if $companion?.enabled}<button type="button" class="luz-bt" data-acao="ver-companion" on:click={() => verComoLigar("companion")}>Como ligar</button>{/if}
            <AliancaCfgChave rotulo="Stream Deck e programas" acao="servidor-companion" ligada={$companion?.enabled === true} on:muda={(e) => toggleCompanion(e.detail)} />
        </AliancaCfgLinha>
    </AliancaCfgGrupo>
    <AliancaCfgGrupo titulo="Outros serviços">
        <AliancaCfgLinha nome="Planning Center, ChurchApps e APlay" ajuste="servicos" dica={servico ? `Conectado: ${servico.nome}` : ""}>
            <button type="button" class="luz-bt" class:on={aberta === "servicos"} data-acao="servicos-abrir" aria-expanded={aberta === "servicos"} on:click={() => abre("servicos")}>{aberta === "servicos" ? "Fechar" : "Ver"}</button>
            <div slot="mais">
                {#if aberta === "servicos"}<div class="dentro">
                        {#each servico ? [servico] : SERVICOS as p (p.id)}
                            <AliancaCfgLinha nome={p.nome}>
                                {#if servico}
                                    {#if p.site}<button type="button" class="luz-bt" on:click={() => p.site && sendMain(Main.URL, p.site)}>Abrir o site</button>{/if}
                                    {#if p.id !== "amazinglife"}<button type="button" class="luz-bt" data-acao="servico-sincronizar" on:click={syncContentProvider}>Atualizar</button>{/if}
                                {/if}
                                <button type="button" class="luz-bt" data-acao="servico-{p.id}" on:click={() => contentProviderConnect(p.id)}>{servico ? "Desconectar" : "Conectar"}</button>
                            </AliancaCfgLinha>
                        {/each}
                        {#if servico?.id === "planningcenter"}
                            <AliancaCfgLinha nome="Atualizar ao abrir o programa"><AliancaCfgChave rotulo="Atualizar ao abrir o programa" acao="pco-auto" ligada={$contentProviderData.planningcenter?.autoSync !== false} on:muda={(e) => updateProvider("planningcenter", "autoSync", e.detail)} /></AliancaCfgLinha>
                            {#if $contentProviderData.planningcenter?.autoSync !== false}<AliancaCfgLinha nome="Pastas que entram"><button type="button" class="luz-bt" data-acao="pco-pastas" on:click={() => activePopup.set("sync_folders")}>Escolher</button></AliancaCfgLinha>{/if}
                            {#if Object.keys($projectTemplates).length}<AliancaCfgLinha nome="Modelo do roteiro"><AliancaCfgEscolha rotulo="Modelo do roteiro" acao="pco-modelo" valor={$contentProviderData.planningcenter?.projectTemplate || ""} opcoes={projectTemplateOptions} on:muda={(e) => updateProvider("planningcenter", "projectTemplate", e.detail)} /></AliancaCfgLinha>{/if}
                        {/if}
                        {#if servico?.id === "churchApps"}
                            <AliancaCfgLinha nome="Categorias que entram"><button type="button" class="luz-bt" data-acao="chums-categorias" on:click={() => activePopup.set("sync_categories")}>Escolher</button></AliancaCfgLinha>
                        {/if}
                        {#if servico && servico.id !== "amazinglife"}
                            <AliancaCfgLinha nome="Música que já existe aqui"><AliancaCfgEscolha rotulo="Música que já existe aqui" acao="servico-origem" valor={$contentProviderData[servico.id]?.songOrigin || ""} opcoes={ORIGEM} on:muda={(e) => servico && updateProvider(servico.id, "songOrigin", e.detail)} /></AliancaCfgLinha>
                        {/if}
                    </div>{/if}
            </div>
        </AliancaCfgLinha>
    </AliancaCfgGrupo>
</AliancaCfgPagina>

<style>
    .st {
        font-size: 14px;
        font-weight: 600;
        color: var(--luz-mudo);
        white-space: nowrap;
    }
    .st.ok {
        color: var(--luz-verde);
    }
    .st.ruim {
        color: var(--luz-ambar);
    }
    .dentro {
        border-top: 1px solid var(--luz-linha);
        padding: 4px 0 4px 12px;
    }
</style>
