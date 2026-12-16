<script lang="ts">
    // Leva K (Lista do Sirvo): "Campos desta Lista" no editor de um modelo da Lista (LISTA-desenho.md §3.2, mockup C).
    // Fichas com o que a última Lista trouxe (Foto · Nome · Extra e os campos novos, com a conta); clicar põe o código
    // {lista_x} na caixa escolhida (ou copia). Caixa de arquivo: Cobrir/Caber. "Se faltar" por campo usado: qual modelo
    // irmão vale quando a entrada não tem o campo. Tudo pelo history (Ctrl+Z desfaz).
    import type { Item } from "../../../../types/Show"
    import { activeEdit, activeShow, refreshEditSlide, showsCache, templates } from "../../../stores"
    import { campoUnicoDaCaixa, codigosDoModelo, ehModeloDaLista, fichasDosCampos, metadadosGuardados, modelosDaLista, rotuloDaFicha } from "../../../utils/aliancaListaLogica"
    import { ultimaListaRecebida } from "../../../utils/aliancaSirvoLista"
    import { newToast } from "../../../utils/common"
    import { clone } from "../../helpers/array"
    import { history } from "../../helpers/history"

    export let allSlideItems: Item[] = []

    $: modeloId = $activeEdit.type === "template" ? $activeEdit.id || "" : ""
    $: modelo = modeloId ? ($templates as any)[modeloId] : null
    // as fichas: da Apresentação da Lista aberta; sem ela, da última Lista recebida
    $: aberta = $activeShow?.id ? ($showsCache as any)[$activeShow.id] : null
    $: metas = aberta?.settings?.aliancaLista ? metadadosGuardados(aberta) : $ultimaListaRecebida?.metas || []
    $: origem = aberta?.settings?.aliancaLista ? aberta.settings.aliancaLista.titulo : $ultimaListaRecebida?.titulo || ""
    $: fichas = fichasDosCampos(metas)
    $: usados = codigosDoModelo(modelo)
    $: irmaos = Object.entries(modelosDaLista($templates as any)).filter(([id]) => id !== modeloId)
    $: seFaltar = (modelo?.settings?.aliancaListaSeFaltar || {}) as { [campo: string]: string }

    $: indice = $activeEdit.items?.length === 1 ? $activeEdit.items[0] : -1
    $: caixa = indice > -1 ? (allSlideItems[indice] as any) : null
    $: campoDaCaixa = caixa ? campoUnicoDaCaixa(caixa) : null
    $: ehArquivo = !!campoDaCaixa && (fichas.find((f) => f.campo === campoDaCaixa)?.arquivo ?? campoDaCaixa === "foto")
    $: fit = caixa?.fit === "contain" ? "contain" : "cover"

    function porNaCaixa(campo: string) {
        const codigo = `{lista_${campo}}`
        if (!caixa || indice < 0 || (caixa.type || "text") !== "text") {
            navigator.clipboard?.writeText(codigo).catch(() => {})
            newToast(`Escolha uma caixa de texto para pôr ${codigo} (copiado)`)
            return
        }
        const estilo = caixa.lines?.[0]?.text?.[0]?.style || ""
        const linhas = [{ align: caixa.lines?.[0]?.align || "", text: [{ value: codigo, style: estilo }] }]
        history({ id: "UPDATE", oldData: { id: modeloId }, newData: { key: "items", subkey: "lines", data: [linhas], indexes: [indice] }, location: { page: "edit", id: "template_items", override: true } })
        refreshEditSlide.set(true)
    }

    function trocarFit(valor: "cover" | "contain") {
        if (indice < 0) return
        history({ id: "UPDATE", oldData: { id: modeloId }, newData: { key: "items", subkey: "fit", data: [valor], indexes: [indice] }, location: { page: "edit", id: "template_items", override: true } })
        refreshEditSlide.set(true)
    }

    function trocarSeFaltar(campo: string, e: Event) {
        const valor = (e.currentTarget as HTMLSelectElement).value
        const settings = clone(modelo?.settings || {})
        const mapa = { ...(settings.aliancaListaSeFaltar || {}) }
        if (valor) mapa[campo] = valor
        else delete mapa[campo]
        settings.aliancaListaSeFaltar = mapa
        history({ id: "UPDATE", newData: { key: "settings", data: settings }, oldData: { id: modeloId }, location: { page: "edit", id: "template_settings", override: modeloId } })
    }
</script>

{#if ehModeloDaLista(modelo)}
    <div class="campos" data-acao="lista-campos">
        <div class="cab">
            <span>Campos desta Lista</span>
            {#if origem}<span class="mudo" title={origem}>{origem}</span>{/if}
        </div>
        {#if fichas.length}
            <div class="fichas">
                {#each fichas as f (f.campo)}
                    <button class="ficha" class:arquivo={f.arquivo} class:usada={usados.includes(f.campo)} data-acao="lista-ficha" data-campo={f.campo} data-title={`Põe {lista_${f.campo}} na caixa escolhida`} tabindex="-1" on:mousedown|preventDefault on:click={() => porNaCaixa(f.campo)}>
                        {rotuloDaFicha(f.campo)}<span class="conta">{f.conta}</span>{#if f.novo}<span class="novo">novo</span>{/if}
                    </button>
                {/each}
            </div>
        {:else}
            <p class="mudo">Nenhuma Lista recebida ainda. Os códigos {"{lista_foto}"}, {"{lista_nome}"}, {"{lista_extra}"} já funcionam.</p>
        {/if}

        {#if ehArquivo}
            <div class="linha">
                <span class="mudo">Imagem na caixa</span>
                <div class="seg">
                    <button class:ativo={fit === "cover"} data-acao="lista-fit-cobrir" tabindex="-1" on:click={() => trocarFit("cover")}>Cobrir</button>
                    <button class:ativo={fit === "contain"} data-acao="lista-fit-caber" tabindex="-1" on:click={() => trocarFit("contain")}>Caber</button>
                </div>
            </div>
        {/if}

        {#if usados.length}
            <div class="sub mudo">Se faltar</div>
            {#each usados as campo}
                <label class="linha">
                    <span>{rotuloDaFicha(campo)}</span>
                    <select class="edit" data-acao="lista-se-faltar" data-campo={campo} value={seFaltar[campo] || ""} tabindex="-1" on:change={(e) => trocarSeFaltar(campo, e)}>
                        <option value="">esconder a caixa</option>
                        {#each irmaos as [id, m]}<option value={id}>usar "{m?.name || id}"</option>{/each}
                    </select>
                </label>
            {/each}
        {/if}
    </div>
{/if}

<style>
    .campos {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px 12px;
        border-bottom: 1px solid var(--luz-linha);
        font-size: 12px;
        color: var(--luz-texto);
    }
    .cab {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-weight: 600;
    }
    .cab .mudo {
        font-weight: 400;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .mudo {
        color: var(--luz-mudo);
    }
    p {
        margin: 0;
        line-height: 1.4;
    }
    .fichas {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .ficha {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 26px;
        padding: 0 9px;
        border: 1px solid var(--luz-borda);
        border-radius: 13px;
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }
    .ficha:hover {
        background: var(--luz-hover);
    }
    .ficha.usada {
        border-color: rgba(241, 210, 120, 0.5);
    }
    .ficha.arquivo::before {
        content: "▣";
        color: var(--luz-mudo);
    }
    .conta {
        color: var(--luz-mudo);
        font-variant-numeric: tabular-nums;
    }
    .novo {
        font-size: 10px;
        font-weight: 700;
        color: var(--luz-ambar);
    }
    .sub {
        margin-top: 2px;
    }
    .linha {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }
    select {
        height: 26px;
        max-width: 60%;
        padding: 0 6px;
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-botao);
        background: var(--luz-campo);
        color: var(--luz-texto);
        font: inherit;
        font-size: 12px;
    }
    select option {
        background: var(--luz-pop-opaco);
    }
    .seg {
        display: inline-flex;
        border: 1px solid var(--luz-borda);
        border-radius: var(--luz-raio-botao);
        overflow: hidden;
    }
    .seg button {
        height: 24px;
        padding: 0 10px;
        border: 0;
        background: transparent;
        color: var(--luz-mudo);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }
    .seg button.ativo {
        background: var(--luz-campo);
        color: var(--luz-texto);
    }
</style>
