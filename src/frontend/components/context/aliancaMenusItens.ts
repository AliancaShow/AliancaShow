// AliancaShow (Onda 3, corte C4, "aprovo corte" 28/nov): os itens dos menus de botao direito do AliancaShow que o loadItems.ts e o
// ContextMenu.svelte (fecho) montavam importando a biblioteca de midia e as saidas. Agora o fecho chama por gancho (aliancaGanchos) e a
// janela principal registra estas funcoes (aliancaPrincipal). O corpo dos itens veio do loadItems.ts sem mudar.
import { get } from "svelte/store"
import { media, mediaTags, selected } from "../../stores"
import { saidasDoMenu } from "../../utils/aliancaEditarAcoes"
import { mostrarMandarSo } from "../../utils/aliancaEditarSaidas"
import { PASTA_RAIZ, abaDaPasta, pastaDaMidia } from "../../utils/aliancaPastasMidiaLogica"
import { mediaTagsComuns, pastas as pastasDaGaveta } from "../../utils/aliancaPastasMidiaEstado"
import { alvosDoMenu } from "../../utils/aliancaPastasMidia"
import { bibliaNoMenu } from "../../utils/aliancaBibliaNoCulto"
import { acaoDaBiblioteca } from "./aliancaMenusBiblioteca"
import { acaoDaCategoria } from "./aliancaMenuCategoria"
import { acaoDoCulto } from "./aliancaMenuCulto"
import { acaoDaMidia } from "./aliancaMenuMidia"
import { acaoDeApagar } from "./aliancaMenuApagar"
import { acaoDoRoteiro } from "./aliancaMenuRoteiro"
import { acaoDeEditar } from "./aliancaMenusEditar"
import type { ContextMenuItem } from "./contextMenus"

// cabine 27/nov: o check dos ajustes vale para TODOS os alvos do menu (selecao ou marcadas), nao so o primeiro; valores diferentes = nenhum marcado
const MISTO = "__misto__"
function valorComum(ler: (m: any) => string): string {
    const vals = new Set(alvosDoMenu(get(selected).data || []).map((c) => ler(get(media)[c]) || ""))
    return vals.size === 1 ? [...vals][0] : vals.size ? MISTO : ""
}

const ITENS: { [id: string]: () => ContextMenuItem[] } = {
    // AliancaShow F7: o menu "Mover para" / "Ao terminar" / "Camada" do card de midia (so Preparar)
    alianca_mover: () => {
        const caminho = get(selected).data[0]?.path || ""
        const atual = pastaDaMidia(get(media)[caminho]?.tags, get(mediaTags))
        return [{ label: "Mídias", icon: "media", id: PASTA_RAIZ, enabled: !atual, translate: false }, ...get(pastasDaGaveta).map((p) => ({ label: p.tag.name, icon: "folder", id: abaDaPasta(p.id), enabled: atual === p.id, translate: false }))]
    },
    alianca_fim: () => {
        const proprio = valorComum((m) => m?.aliancaFim || (typeof m?.loop === "boolean" ? (m.loop ? "repetir" : "parar") : ""))
        return [
            { label: "Seguir a pasta", id: "seguir", enabled: !proprio, translate: false },
            { label: "Repetir", id: "repetir", enabled: proprio === "repetir", translate: false },
            { label: "Parar (último quadro)", id: "parar", enabled: proprio === "parar", translate: false }
        ]
    },
    alianca_so: () => saidasDoMenu().map((s) => ({ label: s.nome, icon: "play", id: s.id, translate: false })),
    alianca_ajuste: () => {
        const fit = valorComum((m) => m?.fit)
        return [
            { label: "Seguir a pasta", id: "seguir", enabled: !fit, translate: false },
            { label: "Encaixar (imagem inteira)", id: "contain", enabled: fit === "contain", translate: false },
            { label: "Preencher (corta o que passar)", id: "cover", enabled: fit === "cover", translate: false },
            { label: "Esticar", id: "fill", enabled: fit === "fill", translate: false },
            { label: "Encaixar com fundo desfocado", id: "blur", enabled: fit === "blur", translate: false }
        ]
    },
    alianca_camada: () => {
        const vt = valorComum((m) => m?.videoType)
        return [
            { label: "Seguir a pasta", id: "seguir", enabled: !vt, translate: false },
            { label: "Fundo (sem som)", id: "fundo", enabled: vt === "background", translate: false },
            { label: "Frente (com som, limpa os slides)", id: "frente", enabled: vt === "foreground", translate: false }
        ]
    }
}

/** os itens de um submenu do AliancaShow (loadItems); id desconhecido = nenhum */
export function itensDoMenuAlianca(id: string): ContextMenuItem[] {
    return ITENS[id]?.() || []
}

/** as etiquetas de midia que os menus de etiqueta mostram: sem as pastas (as pastas tem menu proprio) */
export function tagsDeMidiaDoMenu() {
    return mediaTagsComuns
}

/** Editar: "Mandar so para" so aparece com duas telas ou mais */
export function mostrarMandarSoNoMenu(): boolean {
    return mostrarMandarSo(saidasDoMenu())
}

/**
 * clique num item `alianca_*` do menu: o Editar, a Biblia e a biblioteca tratam; false = nao era nosso (segue para o menuClick do FreeShow).
 * A Biblia vem antes da biblioteca: o "＋ Adicionar ao roteiro" e o mesmo item nas duas, e a biblioteca nao tem destino para versiculos
 * (aliancaMenusBiblioteca e trava de topo; mexer nele pede aprovo). Leva 33: os itens da categoria de midia (`alianca_cat_*`) vem de
 * aliancaMenuCategoria (livre), antes da biblioteca. Leva E: os itens do culto anterior (`alianca_culto_*`) vem de aliancaMenuCulto (livre).
 * Leva J: os itens dos blocos do roteiro (Novo bloco em qualquer ponto, ...) vem de aliancaMenuRoteiro (livre), antes da biblioteca.
 * Leva 45: Tirar/Apagar mídia vêm de aliancaMenuMidia (livre) e valem também em Mostrar.
 */
export function acaoDoMenuAlianca(chamada: Parameters<typeof acaoDeEditar>[0]): boolean {
    return acaoDeEditar(chamada) || bibliaNoMenu(chamada) || acaoDaCategoria(chamada) || acaoDoCulto(chamada) || acaoDoRoteiro(chamada) || acaoDaMidia(chamada) || acaoDeApagar(chamada) || acaoDaBiblioteca(chamada)
}
