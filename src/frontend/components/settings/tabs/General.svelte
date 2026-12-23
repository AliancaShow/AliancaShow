<script lang="ts">
    // Configuracoes > Preferencias (leva 44): a tela do programa, o que vale no culto e as listas que o programa usa.
    import type { Popups } from "../../../../types/Main"
    import { activePopup, dictionary, fullColors, groups, labelsDisabled, language, popupData, special, timeFormat, transitionData } from "../../../stores"
    import { modoTrocaFundo, trocaFundo } from "../../../utils/aliancaTrocaFundo"
    import { getLanguageList, setLanguage, translateText } from "../../../utils/language"
    import { isGroupHidden } from "../../../utils/profile"
    import AliancaCfgChave from "../AliancaCfgChave.svelte"
    import AliancaCfgEscolha from "../AliancaCfgEscolha.svelte"
    import AliancaCfgGrupo from "../AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "../AliancaCfgLinha.svelte"
    import AliancaCfgLogo from "../AliancaCfgLogo.svelte"
    import AliancaCfgPagina from "../AliancaCfgPagina.svelte"

    function abrir(id: Popups) {
        popupData.set({})
        activePopup.set(id)
    }

    // as cores das partes, na ordem do nome
    $: partes = Object.entries($groups)
        .filter(([id]) => !isGroupHidden(id))
        .map(([id, a]: [string, any]) => ({ id, nome: a.default ? translateText(`groups.${a.name}`, $dictionary) || a.name : a.name, cor: a.color }))
        .filter((a) => a.nome)
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))

    const LISTAS: { ajuste: string; nome: string; popup: Popups; dica?: string }[] = [
        { ajuste: "ficha", nome: "Informações da ficha", popup: "manage_metadata" },
        { ajuste: "cores", nome: "Cores", popup: "manage_colors" },
        { ajuste: "icones", nome: "Ícones", popup: "manage_icons" },
        { ajuste: "valores", nome: "Valores que mudam sozinhos", popup: "manage_dynamic_values", dica: "Relógio, contador e campos das chamadas" },
        { ajuste: "comandos", nome: "Comandos para outros aparelhos", popup: "manage_emitters", dica: "Emitters" }
    ]
</script>

<AliancaCfgPagina titulo="Preferências">
    <AliancaCfgGrupo titulo="Tela do programa">
        <AliancaCfgLinha nome="Idioma" ajuste="idioma">
            <AliancaCfgEscolha rotulo="Idioma" acao="pref-idioma" valor={$language} opcoes={getLanguageList().map((l) => ({ value: l.value, label: l.label }))} on:muda={(e) => setLanguage(e.detail)} />
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="Relógio de 24 horas" ajuste="relogio">
            <AliancaCfgChave rotulo="Relógio de 24 horas" acao="pref-relogio" ligada={$timeFormat === "24"} on:muda={(e) => timeFormat.set(e.detail ? "24" : "12")} />
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="Mostrar nomes nos botões" ajuste="nomes-botoes">
            <AliancaCfgChave rotulo="Mostrar nomes nos botões" acao="pref-nomes" ligada={!$labelsDisabled} on:muda={(e) => labelsDisabled.set(!e.detail)} />
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="Alto contraste" ajuste="contraste">
            <AliancaCfgChave rotulo="Alto contraste" acao="pref-contraste" ligada={!!$fullColors} on:muda={(e) => fullColors.set(e.detail)} />
        </AliancaCfgLinha>
    </AliancaCfgGrupo>
    <AliancaCfgGrupo titulo="No culto">
        <!-- cabine-5: grava a transicao GLOBAL de midia: e a unica que o audio do video tambem segue -->
        <AliancaCfgLinha nome="Troca de fundo" ajuste="troca-fundo">
            <AliancaCfgEscolha
                rotulo="Troca de fundo"
                acao="pref-troca-fundo"
                valor={modoTrocaFundo($transitionData.media)}
                opcoes={[
                    { value: "fade", label: "Suave" },
                    { value: "corte", label: "Direta" }
                ]}
                on:muda={(e) => transitionData.update((a) => ({ ...a, media: trocaFundo(a.media, e.detail === "corte" ? "corte" : "fade") }))}
            />
        </AliancaCfgLinha>
        <AliancaCfgLinha nome="Setas passam para o próximo item" ajuste="setas" dica="No último slide, a seta abre o item seguinte do roteiro">
            <AliancaCfgChave rotulo="Setas passam para o próximo item" acao="pref-setas" ligada={$special.nextItemOnLastSlide !== false} on:muda={(e) => special.update((a) => ({ ...a, nextItemOnLastSlide: e.detail }))} />
        </AliancaCfgLinha>
        <AliancaCfgLogo />
    </AliancaCfgGrupo>
    <AliancaCfgGrupo titulo="Listas que o programa usa">
        <AliancaCfgLinha nome="Partes da música" ajuste="partes" dica="Verso, refrão, ponte e as cores de cada uma">
            <span class="cores" aria-hidden="true"
                >{#each partes.slice(0, 10) as p (p.id)}<i style="background: {p.cor}" title={p.nome}></i>{/each}</span
            >
            <button type="button" class="luz-bt" data-acao="lista-manage_groups" on:click={() => abrir("manage_groups")}>Editar</button>
        </AliancaCfgLinha>
        {#each LISTAS as l (l.ajuste)}
            <AliancaCfgLinha nome={l.nome} ajuste={l.ajuste} dica={l.dica || ""}>
                <button type="button" class="luz-bt" data-acao="lista-{l.popup}" on:click={() => abrir(l.popup)}>Editar</button>
            </AliancaCfgLinha>
        {/each}
    </AliancaCfgGrupo>
</AliancaCfgPagina>

<style>
    .cores {
        display: inline-flex;
        gap: 4px;
    }
    .cores i {
        width: 10px;
        height: 10px;
        border-radius: 50%;
    }
</style>
