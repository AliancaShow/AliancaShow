<script lang="ts">
    // Leva I1: o item "Camera" do slide escolhe entre tres fontes, em secoes no mesmo popup:
    // webcams deste computador (o Cameras de sempre), cameras da rede (NDI, so os nomes) e janelas de programas (miniatura parada).
    // A lista da rede e das janelas vem pronta do processo principal (ALIANCA_FONTES_LISTA): sem as saidas NDI do proprio AliancaShow
    // (laco de imagem) e sem as janelas do proprio app. Tudo inline: nenhum componente novo entra no fecho da saida (popup.ts importa este).
    import { onDestroy, onMount } from "svelte"
    import { NDI } from "../../../../types/Channels"
    import { activePopup, popupData } from "../../../stores"
    import { falhaAlta } from "../../../utils/aliancaFalha"
    import Cameras from "../../drawer/live/Cameras.svelte"

    type Ndi = { name: string; endereco: string }
    type Janela = { name: string; fonteId: string; icone: string; iconeUrl: string; miniatura: string }

    const ESCUTA = "alianca-popup-fontes"
    let carregando = true
    let ndi: Ndi[] | null = []
    let janelas: Janela[] | null = []

    function escolher(camera: any) {
        if ($popupData.trigger) $popupData.trigger(camera)
        else popupData.set({ ...$popupData, value: camera })

        activePopup.set(null)
    }

    function selectCamera({ detail }) {
        escolher(detail.cam)
    }

    const escolherNdi = (f: Ndi) => escolher({ tipo: "ndi", name: f.name, endereco: f.endereco, id: "ndi:" + f.name })
    const escolherJanela = (j: Janela) => escolher({ tipo: "janela", name: j.name, fonteId: j.fonteId, icone: j.icone, id: "janela:" + j.name })

    onMount(() => {
        const api = (window as any).api
        if (!api?.receive) {
            carregando = false
            ndi = null
            janelas = null
            return falhaAlta("popup-camera-sem-api", "window.api ausente: a lista de cameras da rede e de janelas nao chega")
        }
        api.receive(
            NDI,
            (msg: any) => {
                if (msg?.channel !== "ALIANCA_FONTES_LISTA") return
                carregando = false
                try {
                    const r = JSON.parse(msg.data)
                    ndi = r?.ndi ?? null
                    janelas = r?.janelas ?? null
                } catch (err) {
                    ndi = null
                    janelas = null
                    falhaAlta("popup-camera-lista", err)
                }
                if (ndi === null) falhaAlta("popup-camera-lista-ndi", "a lista de cameras da rede falhou (ver o console do processo principal)")
                if (janelas === null) falhaAlta("popup-camera-lista-janelas", "a lista de janelas falhou (ver o console do processo principal)")
            },
            ESCUTA
        )
        api.send(NDI, { channel: "ALIANCA_FONTES_LISTA", data: null })
    })
    onDestroy(() => (window as any).api?.removeListener?.(NDI, ESCUTA))
</script>

<div class="secoes">
    <section>
        <h3>Câmeras deste computador</h3>
        <div class="cameras">
            <Cameras on:click={selectCamera} showPlayOnHover={false} />
        </div>
    </section>

    <section>
        <h3>Na rede (NDI)</h3>
        {#if carregando}
            <p class="vazio">Procurando câmeras na rede…</p>
        {:else if ndi === null}
            <p class="erro">Não consegui procurar câmeras na rede.</p>
        {:else if !ndi.length}
            <p class="vazio">Nenhuma câmera na rede. O OBS está aberto com o NDI ligado?</p>
        {:else}
            <div class="lista">
                {#each ndi as f (f.name)}
                    <button class="opcao" title={f.endereco ? `${f.name} · ${f.endereco}` : f.name} on:click={() => escolherNdi(f)}>{f.name}</button>
                {/each}
            </div>
        {/if}
    </section>

    <section>
        <h3>Janelas de programas</h3>
        {#if carregando}
            <p class="vazio">Procurando janelas…</p>
        {:else if janelas === null}
            <p class="erro">Não consegui listar as janelas abertas.</p>
        {:else if !janelas.length}
            <p class="vazio">Nenhuma janela aberta para mostrar.</p>
        {:else}
            <div class="grade">
                {#each janelas as j (j.fonteId)}
                    <button class="janela" title={j.name} on:click={() => escolherJanela(j)}>
                        {#if j.miniatura}<img class="miniatura" src={j.miniatura} alt="" />{:else}<span class="miniatura" />{/if}
                        <span class="titulo">
                            {#if j.iconeUrl}<img class="icone" src={j.iconeUrl} alt="" />{/if}
                            <span class="nome">{j.name}</span>
                        </span>
                    </button>
                {/each}
            </div>
        {/if}
    </section>
</div>

<style>
    .secoes {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 600px;
    }

    h3 {
        margin: 0 0 6px;
        font-size: var(--luz-fs-nome);
        color: var(--luz-texto-80);
    }

    .cameras {
        display: flex;
        justify-content: center;
        flex-wrap: wrap;
        padding: 10px;
        gap: 5px;

        background-color: var(--luz-painel);
        border-radius: var(--luz-raio-cartao);
    }

    .cameras :global(.main) {
        background-color: var(--luz-painel-opaco);
        border-radius: var(--luz-raio-thumb);

        overflow: hidden;
    }

    .vazio,
    .erro {
        margin: 0;
        padding: 10px;
        border-radius: var(--luz-raio-cartao);
        background-color: var(--luz-painel);
        color: var(--luz-texto-60);
    }
    .erro {
        color: var(--luz-laranja);
    }

    .lista {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .opcao,
    .janela {
        font: inherit;
        color: var(--luz-texto);
        background-color: var(--luz-painel);
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-botao);
        cursor: pointer;
    }
    .opcao {
        padding: 8px 12px;
    }
    .opcao:hover,
    .janela:hover {
        background-color: var(--luz-hover);
        border-color: var(--luz-borda-forte);
    }

    .grade {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
    }
    .janela {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 6px;
        text-align: left;
        overflow: hidden;
    }
    .miniatura {
        display: block;
        width: 100%;
        aspect-ratio: 16/9;
        object-fit: contain;
        background-color: var(--luz-painel-opaco);
        border-radius: var(--luz-raio-thumb);
    }
    .titulo {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }
    .icone {
        width: 16px;
        height: 16px;
        flex-shrink: 0;
    }
    .nome {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
