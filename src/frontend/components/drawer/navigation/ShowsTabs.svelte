<script lang="ts">
    import type { TrimmedShow } from "../../../../types/Show"
    import { activeProfile, categories, drawerTabsData, selected, shows } from "../../../stores"
    import { avisoDaCategoria, CATEGORIA_SO_LEITURA, categoriaDoAlvo } from "../../../utils/aliancaSoltarArquivoLogica"
    import { newToast } from "../../../utils/common"
    import { hasNewerUpdate } from "../../../utils/common"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortObject } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import AliancaLinhaAdd from "./AliancaLinhaAdd.svelte"
    import NavigationSections from "./NavigationSections.svelte"

    $: profile = $activeProfile ? getAccess("shows") : {}
    $: readOnly = profile.global === "read"

    $: activeSubTab = $drawerTabsData.shows?.activeSubTab || ""

    $: categoriesList = keysToID($categories)
    $: unarchivedCategoriesList = categoriesList.filter((a) => !a.isArchive && profile[a.id] !== "none")
    $: archivedCategoriesList = categoriesList.filter((a) => a.isArchive)

    let currentShows: TrimmedShow[] = []
    $: if ($shows) updateShows()
    async function updateShows() {
        if (await hasNewerUpdate("SHOWS_TABS", 200)) return
        currentShows = Object.values($shows)
    }

    $: allVisibleShows = currentShows.filter((a) => a && !a.private && profile[a.category || ""] !== "none")
    // $: archivedShows = currentShows.filter((a) => a.category !== null && $categories[a.category]?.isArchive)
    // $: lockedShowsLength = allVisibleShows.filter((a) => a.locked).length
    // $: songNumberShowsLength = allVisibleShows.filter((a) => a.quickAccess?.number).length

    // C6 (cabine 18/nov): sem "Tudo" (clicar na raiz Shows e o tudo), sem "Sem etiqueta" (virou o filtro "Sem categoria" do cabecalho da lista) e sem o rotulo "Categorias":
    // as categorias vem direto embaixo da raiz, e "＋ categoria" e uma linha quieta no fim
    let sections: any[] = []
    $: sections = [[...convertToButton(unarchivedCategoriesList), ...(archivedCategoriesList.length ? [{ id: "SEPARATOR", label: "actions.archive_title" }, ...convertToButton(archivedCategoriesList)] : [])]]

    function convertToButton(categories: any[]) {
        return sortObject(categories, "name").map((a: any) => {
            const action = a.action
            const template = a.template
            const metadata = a.metadata?.display
            const count = allVisibleShows.reduce((count, show) => count + (show.category === a.id ? 1 : 0), 0)
            const readOnly = profile.global === "read" || profile[a.id] === "read"
            return { id: a.id, label: a.name, icon: a.icon, action, template, metadata, count, readOnly, customIcon: true, boxedIcon: true }
        })
    }

    function newCategory() {
        history({ id: "UPDATE", location: { page: "drawer", id: "category_shows" } })
    }

    function updateName(e: any) {
        const { id, value } = e.detail
        categories.update((a) => {
            if (a[id].default) delete a[id].default
            a[id].name = value
            return a
        })
    }

    // leva J (4, M4): soltar uma música (da biblioteca ou do roteiro) numa categoria TROCA a categoria dela (FreeShow, dropActions `navigation`).
    // Fica, mas nunca calada: aviso com o nome da categoria e o Ctrl+Z. No perfil so-leitura recusa. Corre antes do
    // DropArea da arvore (que esta por fora): este embrulho e o primeiro a ver o drop.
    function soltarNaCategoria(e: DragEvent) {
        const arrasto = $selected
        if ((arrasto?.id !== "show" && arrasto?.id !== "show_drawer") || e.dataTransfer?.files?.length) return
        const item = e.target instanceof Element ? e.target.closest(".selectElem")?.getAttribute("data-item") : null
        const alvo = categoriaDoAlvo(item, $categories)
        if (!alvo) return
        const todas = (arrasto.data || []).filter((a: any) => a?.id && $shows[a.id])
        if (!todas.length) return
        // revisão B2: a que já estava nesta categoria não "foi movida"
        const musicas = todas.filter((a: any) => ($shows[a.id].category ?? null) !== alvo.id).length
        // leva 47: vale tambem no Mostrar; o perfil so-leitura (geral, ou da categoria de destino) nao muda
        if (readOnly || (alvo.id && profile[alvo.id] === "read")) {
            e.preventDefault()
            e.stopPropagation()
            newToast(CATEGORIA_SO_LEITURA)
            return
        }
        // o DropArea grava logo depois (mesmo evento): o aviso sai em seguida
        if (musicas) setTimeout(() => newToast(avisoDaCategoria(musicas, alvo.nome)))
    }
</script>

<div style="display: contents;" on:drop={soltarNaCategoria}>
    <NavigationSections {sections} active={activeSubTab} extra={["all", "unlabeled"]} padrao="all" on:rename={updateName}>
        <div slot="section_0">
            <AliancaLinhaAdd rotulo="categoria" titulo="Nova categoria" desligada={readOnly} on:click={newCategory} />
        </div>
    </NavigationSections>
</div>
