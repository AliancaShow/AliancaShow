<script lang="ts">
    // Configuracoes > Audio (leva 44): de onde vem o som x onde ele se ouve. E uma vista do mapa de som (aliancaConfigSomLogica); o que a grade
    // nao sabe dizer aparece como "personalizado" e so muda no mapa, a um clique daqui. O mapa so e montado aberto: ele escreve ao montar.
    import { getContext } from "svelte"
    import { resetAudioRouting } from "../../audio/routing/audioRoutingInit"
    import { audioRouting, outputs } from "../../stores"
    import { ajusteAchado } from "../../utils/aliancaConfigSecao"
    import { destinosDoSom, lerCasa, mudarCasa, ORIGENS, temPersonalizado, type Destino, type Origem } from "../../utils/aliancaConfigSomLogica"
    import AliancaCfgGrupo from "./AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "./AliancaCfgLinha.svelte"
    import AliancaCfgPagina from "./AliancaCfgPagina.svelte"
    import AudioRouting from "./tabs/AudioRouting.svelte"

    const { dizer } = getContext<any>("aliancaConfig")
    let mapa = false
    $: destinos = destinosDoSom($outputs)
    $: cfg = $audioRouting?.channels?.length ? $audioRouting : null
    $: personalizado = !!cfg && temPersonalizado(cfg, $outputs)
    // a busca leva a linha: com o mapa aberto ela nao existe
    $: if ($ajusteAchado.startsWith("som-")) mapa = false

    function mudar(origem: Origem, destino: Destino) {
        if (!cfg) return
        const casa = lerCasa(origem, destino, cfg, $outputs)
        const nova = casa.personalizada ? null : mudarCasa(origem, destino, !casa.ligada, cfg, $outputs)
        if (!nova) return dizer("Essa ligação foi montada no mapa de som: mude por lá", 6000)
        audioRouting.set(nova)
    }
</script>

{#if mapa}
    <AliancaCfgPagina titulo="Mapa de som" largo>
        <button slot="acoes" type="button" class="luz-bt" data-acao="som-mapa-voltar" on:click={() => (mapa = false)}>Voltar ao Áudio</button>
        <div class="mapa" data-acao="som-mapa"><AudioRouting /></div>
    </AliancaCfgPagina>
{:else}
    <AliancaCfgPagina titulo="Áudio">
        <AliancaCfgGrupo titulo="O que se ouve em cada lugar">
            <div class="mx" role="table" data-acao="som-matriz" data-ajuste="som-matriz" class:achado={$ajusteAchado === "som-matriz"} style="--n: {destinos.length}">
                <div class="cab" role="row">
                    <span></span>
                    {#each destinos as d (d.id)}<span class="col" role="columnheader"
                            >{d.nome}{#if !d.ligada}<small>Desligada</small>{/if}</span
                        >{/each}
                </div>
                {#each ORIGENS as o (o.id)}
                    <div class="lin" role="row" data-origem={o.id}>
                        <span class="nome" role="rowheader"
                            >{o.nome}{#if o.dica}<small>{o.dica}</small>{/if}</span
                        >
                        {#each destinos as d (d.id)}
                            {@const casa = cfg ? lerCasa(o.id, d, cfg, $outputs) : { ligada: false, personalizada: false }}
                            <span class="casa" role="cell">
                                <button type="button" class="ck" class:on={casa.ligada} class:pers={casa.personalizada} role="checkbox" aria-checked={casa.personalizada ? "mixed" : casa.ligada} aria-label="{o.nome} em {d.nome}" data-title={casa.personalizada ? "Personalizado no mapa de som" : null} data-destino={d.id} disabled={!cfg} on:click={() => mudar(o.id, d)}>
                                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d={casa.personalizada ? "M4 8h8" : "m3.5 8.5 3 3 6-7"} /></svg>
                                </button>
                            </span>
                        {/each}
                    </div>
                {/each}
            </div>
        </AliancaCfgGrupo>
        {#if personalizado}<p class="nota" data-acao="som-personalizado">Há ligações personalizadas que só aparecem no mapa de som</p>{/if}
        <AliancaCfgGrupo titulo="Avançado">
            <AliancaCfgLinha nome="Mapa de som" ajuste="som-mapa" dica="Volumes, atraso, canais extras e Icecast">
                <button type="button" class="luz-bt" data-acao="som-mapa-abrir" on:click={() => (mapa = true)}>Abrir</button>
            </AliancaCfgLinha>
            <AliancaCfgLinha nome="Voltar o som ao padrão" ajuste="som-padrao" dica="Refaz todas as ligações. Pede confirmação">
                <button type="button" class="luz-bt" data-acao="som-padrao" on:click={resetAudioRouting}>Voltar ao padrão</button>
            </AliancaCfgLinha>
        </AliancaCfgGrupo>
    </AliancaCfgPagina>
{/if}

<style>
    .mx {
        overflow-x: auto;
    }
    .cab,
    .lin {
        display: grid;
        grid-template-columns: minmax(200px, 1fr) repeat(var(--n), minmax(104px, 150px));
        align-items: center;
        min-height: 48px;
        min-width: calc(200px + var(--n) * 104px);
    }
    .lin {
        border-top: 1px solid var(--luz-linha);
    }
    .col {
        padding: 0 4px;
        text-align: center;
        font-size: 13px;
        font-weight: 600;
        color: var(--luz-medio);
        overflow-wrap: anywhere;
    }
    .nome {
        padding: 6px 8px 6px 16px;
        font-size: 14px;
        font-weight: 500;
    }
    small {
        display: block;
        font-size: 13px;
        font-weight: 400;
        color: var(--luz-mudo);
    }
    .casa {
        display: flex;
        justify-content: center;
    }
    .ck {
        width: 28px;
        height: 28px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: var(--luz-raio-campo);
        background: var(--luz-entrada);
        box-shadow: var(--luz-entrada-sombra);
        cursor: pointer;
    }
    .ck.on {
        background: var(--luz-texto);
    }
    .ck.pers {
        background: var(--luz-ambar);
    }
    .ck:focus-visible {
        outline: 2px solid var(--luz-anel);
        outline-offset: 2px;
    }
    .ck svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: var(--luz-tinta);
        stroke-width: 2.4;
        stroke-linecap: round;
        stroke-linejoin: round;
        opacity: 0;
    }
    .ck.on svg,
    .ck.pers svg {
        opacity: 1;
    }
    .achado {
        background: var(--luz-gelo-lavagem);
    }
    .nota {
        white-space: normal;
        margin: 10px 0 28px;
        font-size: 13px;
        color: var(--luz-ambar);
    }
    .mapa {
        height: 100%;
        min-height: 520px;
    }
</style>
