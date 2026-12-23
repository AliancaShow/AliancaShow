<script lang="ts">
    // Configuracoes > Telas, coluna "Ajustes" (leva 44): o que e FISICO da tela e nao muda de culto para culto (o Screens do ProPresenter).
    // Grava outputs[id].aliancaTelaFisica; o compositor (aliancaVisualAplicador) escreve no estilo da saida na hora.
    import { autoOutput, os, outputDisplay, outputs, special } from "../../stores"
    import { telasDestravadas } from "../../utils/aliancaConfigSecao"
    import { telaTrava } from "../../utils/aliancaSaidasLogica"
    import { escolherPrincipal } from "../../utils/aliancaPapelDaSaida"
    import { telaPrincipal } from "../../utils/aliancaSaidaDoEditorLogica"
    import { mudarTelaFisica } from "../../utils/aliancaVisualAplicador"
    import { telaFisicaDe } from "../../utils/aliancaVisualLogica"
    import AliancaCfgCampo from "./AliancaCfgCampo.svelte"
    import AliancaCfgChave from "./AliancaCfgChave.svelte"
    import AliancaCfgEscolha from "./AliancaCfgEscolha.svelte"
    import AliancaCfgGrupo from "./AliancaCfgGrupo.svelte"
    import AliancaCfgLinha from "./AliancaCfgLinha.svelte"

    export let id: string
    /** muda uma chave da saida (a mesma porta da coluna Saida) */
    export let mudar: (chave: string, valor: any) => void

    $: saida = ($outputs as any)[id]
    $: retorno = !!saida?.stageOutput
    $: tela = telaFisicaDe(saida) || {}
    $: ar = tela.aspectRatio || null

    const PRONTAS = [
        { id: "16:9", w: 16, h: 9 },
        { id: "4:3", w: 4, h: 3 },
        { id: "21:9", w: 21, h: 9 },
        { id: "1:1", w: 1, h: 1 }
    ]
    $: proporcao = !ar ? "16:9" : ar.outputResolutionAsRatio ? "saida" : PRONTAS.find((p) => p.w === ar.width && p.h === ar.height)?.id || "outra"
    $: opcoesDeProporcao = [{ value: "saida", label: `A da tela (${Math.round(saida?.bounds?.width || 1920)} × ${Math.round(saida?.bounds?.height || 1080)})` }, ...PRONTAS.map((p) => ({ value: p.id, label: p.id })), { value: "outra", label: "Outra…" }]
    // "Outra…" com os numeros de uma pronta nao muda nada: a linha dos numeros abre assim mesmo
    let outra = ""
    function escolherProporcao(v: string) {
        outra = v === "outra" ? id : ""
        const resto: any = { width: 16, height: 9, ...(ar || {}) }
        delete resto.outputResolutionAsRatio
        if (v === "saida") return mudarTelaFisica(id, { aspectRatio: { ...resto, outputResolutionAsRatio: true } })
        const p = PRONTAS.find((x) => x.id === v)
        mudarTelaFisica(id, { aspectRatio: { ...resto, ...(p ? { width: p.w, height: p.h } : {}) } })
    }
    $: mostrado = outra === id ? "outra" : proporcao
    const mudarAr = (campo: string, valor: any) => mudarTelaFisica(id, { aspectRatio: { width: 16, height: 9, ...(ar || {}), [campo]: valor } })

    const LINHAS = [{ value: "0", label: "Todas" }, ...Array.from({ length: 20 }, (_, i) => i + 1).map((n) => ({ value: String(n), label: String(n) }))]
    $: linhas = String(tela.lines || 0)

    const ENCAIXE = [
        { value: "contain", label: "Encaixar", dica: "Mostra a imagem inteira" },
        { value: "cover", label: "Preencher", dica: "Ocupa a tela toda e corta o que passar" },
        { value: "fill", label: "Esticar", dica: "Deforma a imagem para caber" },
        { value: "blur", label: "Encaixar com desfoque", dica: "A imagem inteira, com ela desfocada atrás" }
    ]
    $: presa = telaTrava(saida as any, $outputDisplay) && !$telasDestravadas[id]
    $: encaixe = tela.fit || "contain"
    $: principal = telaPrincipal($outputs, $special?.aliancaSaidaPrincipal) === id

    function mudarCursor(esconder: boolean) {
        special.update((a) => {
            if (esconder) a.hideCursor = true
            else delete a.hideCursor
            return a
        })
    }
</script>

<div class="col" data-acao="saida-tela">
    <AliancaCfgGrupo titulo="Ajustes">
        {#if !retorno}
            <AliancaCfgLinha nome="Proporção" ajuste="proporcao">
                <AliancaCfgEscolha rotulo="Proporção" acao="tela-proporcao" valor={mostrado} opcoes={opcoesDeProporcao} on:muda={(e) => escolherProporcao(e.detail)} />
                <div slot="mais">
                    {#if mostrado === "outra"}
                        <div class="dentro">
                            <AliancaCfgLinha nome="Largura e altura">
                                <AliancaCfgCampo rotulo="Largura da proporção" acao="tela-prop-largura" tipo="number" min={1} max={100} largura={56} valor={ar?.width || 16} on:muda={(e) => mudarAr("width", e.detail)} />
                                <AliancaCfgCampo rotulo="Altura da proporção" acao="tela-prop-altura" tipo="number" min={1} max={100} largura={56} valor={ar?.height || 9} on:muda={(e) => mudarAr("height", e.detail)} />
                            </AliancaCfgLinha>
                        </div>
                    {/if}
                    {#if proporcao !== "saida"}
                        <div class="dentro">
                            <AliancaCfgLinha nome="Se sobrar espaço">
                                <AliancaCfgEscolha
                                    rotulo="Se sobrar espaço"
                                    acao="tela-posicao"
                                    valor={ar?.alignPosition || "center"}
                                    opcoes={[
                                        { value: "center", label: "No centro" },
                                        { value: "start", label: "Em cima ou à esquerda" },
                                        { value: "end", label: "Embaixo ou à direita" }
                                    ]}
                                    on:muda={(e) => mudarAr("alignPosition", e.detail)}
                                />
                            </AliancaCfgLinha>
                        </div>
                    {/if}
                </div>
            </AliancaCfgLinha>
            <AliancaCfgLinha nome="Tamanho da letra" ajuste="tamanho-letra">
                <AliancaCfgCampo rotulo="Tamanho da letra" acao="tela-letra" tipo="number" min={10} max={500} passo={10} largura={76} unidade="%" valor={ar?.fontSizeRatio ?? 100} on:muda={(e) => mudarAr("fontSizeRatio", e.detail)} />
            </AliancaCfgLinha>
            <AliancaCfgLinha nome="Linhas por vez" ajuste="linhas">
                <AliancaCfgEscolha rotulo="Linhas por vez" acao="tela-linhas" valor={linhas} opcoes={LINHAS} on:muda={(e) => mudarTelaFisica(id, { lines: Number(e.detail) || undefined })} />
            </AliancaCfgLinha>
            <AliancaCfgLinha nome="Fotos e vídeos" ajuste="encaixe" dica={ENCAIXE.find((p) => p.value === encaixe)?.dica || ""}>
                <AliancaCfgEscolha rotulo="Fotos e vídeos" acao="tela-preencher" valor={encaixe} opcoes={ENCAIXE} on:muda={(e) => mudarTelaFisica(id, { fit: e.detail })} />
            </AliancaCfgLinha>
            <AliancaCfgLinha nome="Tela principal" ajuste="principal" dica="A que aparece grande no Mostrar">
                <AliancaCfgChave rotulo="Tela principal" acao="saida-principal" ligada={principal} travada={principal || saida?.enabled === false} dica={principal ? "Para trocar, ligue em outra tela" : ""} on:muda={() => escolherPrincipal(id)} />
            </AliancaCfgLinha>
        {/if}
        {#if !saida?.invisible}
            <AliancaCfgLinha nome="Sempre por cima" ajuste="por-cima" dica="Cobre as outras janelas do monitor">
                <AliancaCfgChave rotulo="Sempre por cima" acao="saida-por-cima" ligada={saida?.alwaysOnTop !== false} travada={presa} dica={presa ? "Destrave em Saída" : ""} on:muda={(e) => mudar("alwaysOnTop", e.detail)} />
            </AliancaCfgLinha>
        {/if}
    </AliancaCfgGrupo>
    <AliancaCfgGrupo titulo="Todas as telas">
        <AliancaCfgLinha nome="Ligar as telas ao abrir o programa" ajuste="abrir-inicio">
            <AliancaCfgChave rotulo="Ligar as telas ao abrir o programa" acao="telas-ao-abrir" ligada={!!$autoOutput} on:muda={(e) => autoOutput.set(e.detail)} />
        </AliancaCfgLinha>
        <!-- em algumas versoes do macOS nao funciona -->
        {#if $os.platform !== "darwin" || $special.hideCursor}
            <AliancaCfgLinha nome="Esconder o mouse nas telas" ajuste="cursor">
                <AliancaCfgChave rotulo="Esconder o mouse nas telas" acao="telas-cursor" ligada={!!$special.hideCursor} on:muda={(e) => mudarCursor(e.detail)} />
            </AliancaCfgLinha>
        {/if}
    </AliancaCfgGrupo>
</div>

<style>
    .col {
        min-width: 0;
    }
    .dentro {
        border-top: 1px solid var(--luz-linha);
        padding-left: 12px;
    }
</style>
