// Leiaute v2, fatia 6: os layouts novos do botao direito da biblioteca e do roteiro, e a lista do que SAIU do menu antigo (com o destino). So dados:
// sem stores nem componentes, para o teste ler sem carregar o app. O registro (e a falha alta de quem ficou sem destino) e `aliancaMenusBiblioteca.ts`.
import { semDestino } from "../../utils/aliancaMenusBibliotecaLogica"

export type Layout = { [id: string]: string[] }
// ---------------------------------------------------------------- leva E (E4): o item de um culto ANTERIOR
// O roteiro (AliancaRoteiro) poe na classe do botao o layout com sufixo (sufixoDoMenu, aliancaCultoAtualLogica): `_outro` = ha culto atual e o
// aberto nao e ele (o menu de sempre + "Mostrar na biblioteca" em musica/midia + "Adicionar no culto atual"); `_biblioteca` = nao ha culto hoje
// (so o "Mostrar na biblioteca"). No culto so-leitura o menu de sempre some; ficam so os dois (`project_leitura_*`), que nao mudam o culto olhado.
const BIB = "alianca_culto_biblioteca"
const ADD = "alianca_culto_adicionar"
/** os contextos de item do roteiro (o `contextoDe` do AliancaRoteiro) que ganham os itens do culto anterior; "show" e "media" moram na biblioteca */
export const CONTEXTOS_DO_CULTO_ANTERIOR = ["show", "media", "audio", "player", "overlay", "pdf", "ppt", "screen", "camera", "ndi", "folder", "effect"]
const NA_BIBLIOTECA = ["show", "media"]
/** os layouts do culto anterior a partir do menu de sempre de cada item (`project_<contexto>`; sem menu proprio, o de mover e tirar) */
function layoutsDoCultoAnterior(novos: Layout): Layout {
    // leva J: o item de culto só leitura também copia
    const l: Layout = {
        project_leitura_outro: ["alianca_copiar", "SEPARATOR", BIB, ADD],
        project_leitura_biblioteca: ["alianca_copiar", "SEPARATOR", BIB]
    }
    for (const c of CONTEXTOS_DO_CULTO_ANTERIOR) {
        const base = novos[`project_${c}`] || ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_tirar"]
        const bib = NA_BIBLIOTECA.includes(c)
        l[`project_${c}_outro`] = [...base, "SEPARATOR", ...(bib ? [BIB] : []), ADD]
        if (bib) l[`project_${c}_biblioteca`] = [...base, "SEPARATOR", BIB]
    }
    return l
}
/** os layouts do culto anterior (nascem aqui: o FreeShow nao os tinha) */
export const DO_CULTO_ANTERIOR = Object.keys(layoutsDoCultoAnterior({}))

/** layouts que o FreeShow nao tinha (a linha de show usava o menu `default`, com a busca rapida): nascem aqui */
/** leva J (roteiro): o cabeçalho do Sirvo, o rodapé "Fora do roteiro" e o espaço vazio do roteiro ganham menu próprio (o FreeShow não os tinha) */
export const DO_ROTEIRO = ["project_section_sirvo", "project_section_rodape", "project_roteiro", "project_leitura_section", "project_leitura"]
export const CRIADOS = ["show_drawer", "project_effect", "stream_card", "alianca_categoria", "alianca_categoria_mostrar", ...DO_CULTO_ANTERIOR, ...DO_ROTEIRO]
export const SO_O_LUGAR = "SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
const PERGUNTA_ANTES = "Apagar… (alianca_apagar_item): a mesma acao, com pergunta antes (leva 47)"
const SEM_MARCA = "a lista nova nao mostra essa marca"
const BIBLIA_NO_ROTEIRO = "＋ Adicionar ao roteiro: o show da passagem entra no FIM do roteiro (antes do rodape do Sirvo), sem abrir; o Criar show o punha logo depois do item aberto (no Louvor) e o abria"

/** layout -> o menu novo */
export const NOVOS: Layout = {
    // biblioteca
    show_drawer: ["alianca_editar", "alianca_roteiro", "alianca_agora", "SEPARATOR", "alianca_apagar_show"],
    media_card: ["edit", "alianca_roteiro", "SEPARATOR", "play_no_audio", "play_no_filters", "createSlideshow", "SEPARATOR", "favourite", "SEPARATOR", "alianca_mover", "alianca_fim", "alianca_camada", "alianca_ajuste", "SEPARATOR", "media_tag_set", "media_tag_filter", "sort_media_by", "SEPARATOR", "system_open", "SEPARATOR", "alianca_tirar_bib", "alianca_apagar_pc"],
    audio_button: ["edit", "alianca_roteiro", "alianca_agora", "SEPARATOR", "effects_library_add", "favourite", "SEPARATOR", "alianca_mover", "SEPARATOR", "system_open"],
    audio_button_playlist: ["edit", "alianca_agora", "SEPARATOR", "remove"],
    overlay_card: ["edit", "alianca_roteiro", "alianca_agora", "SEPARATOR", "overlay_actions", "display_duration", "SEPARATOR", "lock_to_output", "place_under_slide", "SEPARATOR", "rename", "recolor", "duplicate", "alianca_apagar_item"],
    overlay_card_default: ["edit", "alianca_roteiro", "alianca_agora", "SEPARATOR", "duplicate", "alianca_apagar_item"],
    overlay_card_readonly: ["alianca_agora"],
    effect_card: ["edit", "alianca_agora", "SEPARATOR", "display_duration", "SEPARATOR", "place_under_slide", "SEPARATOR", "rename", "recolor", "duplicate", "alianca_apagar_item"],
    effect_card_default: ["edit", "alianca_agora", "SEPARATOR", "duplicate", "alianca_apagar_item"],
    // cabine 30/nov: o "Criar show" (que punha o show logo depois do item aberto, no Louvor, e o abria) deu lugar ao "＋ Adicionar ao roteiro"
    scripture_verse: ["alianca_agora", "alianca_roteiro", "SEPARATOR", "selectAll", "SEPARATOR", "route_bible"],
    scripture_chapter: ["alianca_roteiro"],
    action: ["alianca_agora", "SEPARATOR", "GROUP_edit", "disable", "action_tag_set", "action_tag_filter", "SEPARATOR", "export", "SEPARATOR", "duplicate", "delete"],
    action_readonly: ["alianca_agora", "SEPARATOR", "action_tag_filter"],
    // leva J (revisão B6): efeito, câmera e vídeo online também entram no roteiro pelo botão direito → Adicionar ao roteiro → bloco.
    // Tela (screen_card) e NDI (stream_card) não: o cartão não é selecionável (sem dado para o roteiro); entram arrastando
    camera_card: ["alianca_agora", "alianca_roteiro", "SEPARATOR", "GROUP_edit", "startup_activate", "SEPARATOR", "recording"],
    effect_card: ["alianca_roteiro", "SEPARATOR", "GROUP_open", "display_duration", "SEPARATOR", "place_under_slide", "SEPARATOR", "rename", "recolor", "duplicate", "alianca_apagar_item"],
    effect_card_default: ["alianca_roteiro", "SEPARATOR", "GROUP_open", "duplicate", "alianca_apagar_item"],
    screen_card: ["alianca_agora", "SEPARATOR", "recording"],
    // NDI e BlackMagic: entradas de video que vao ao fundo da saida; o FreeShow nao tinha menu para elas (revisao da fatia 6, achado 4)
    stream_card: ["alianca_agora"],
    // video online (YouTube/Vimeo), efeito sonoro e stream de audio: o menu antigo ganha o "Mostrar agora" no topo (o clique so seleciona)
    player_button: ["alianca_agora", "alianca_roteiro", "SEPARATOR", "GROUP_open", "player_tag_set", "player_tag_filter", "SEPARATOR", "rename", "alianca_apagar_item"],
    audio_effect_button: ["alianca_agora", "SEPARATOR", "GROUP_rename_only", "remove", "SEPARATOR", "system_open"],
    audio_stream: ["alianca_agora", "SEPARATOR", "GROUP_edit", "delete"],
    // cabine-5: os 3 tipos da pasta de midia saem do submenu "Tipo" para a raiz (o menu e curto)
    // cabine 27/nov: botao direito numa categoria da Midia (antes caia no "Novo diretorio" da raiz)
    // leva 33: o painel ⚙ saiu; tudo da categoria fica aqui (aliancaMenuCategoria.ts). Leva 46: tambem no Mostrar (o que muda muitas midias pergunta antes); no perfil so-leitura, uma linha so
    alianca_categoria: ["alianca_cat_renomear", "SEPARATOR", "alianca_cat_fim", "alianca_cat_camada", "alianca_cat_ajuste", "alianca_cat_audio", "SEPARATOR", "alianca_cat_voltar", "SEPARATOR", "alianca_cat_apagar"],
    alianca_categoria_mostrar: ["alianca_cat_info"],
    // leva 47: apagar categoria e playlist pergunta antes (aliancaMenuApagar)
    category_shows_button: ["GROUP_rename_icon", "category_action", "category_template", "metadata_display", "SEPARATOR", "alianca_apagar_item", "SEPARATOR", "use_as_archive"],
    category_overlays_button: ["GROUP_rename_icon", "alianca_apagar_item", "SEPARATOR", "use_as_archive"],
    category_templates_button: ["GROUP_rename_icon", "alianca_apagar_item", "SEPARATOR", "use_as_archive"],
    playlist: ["GROUP_rename_only", "alianca_apagar_item"],
    category_media_button: ["GROUP_rename_only", "delete_remove", "SEPARATOR", "type_default", "type_background", "type_foreground", "SEPARATOR", "system_open"],
    // cabine-5: a arvore da Biblia nao tem mais Colecoes (decisao do Andre, 19/nov)
    category_scripture: ["newScripture"],
    // roteiro: itens (leva J: copiar/colar e "Novo bloco" em qualquer ponto do roteiro, logo depois do bloco do item)
    project_show: ["alianca_editar", "alianca_agora_item", "SEPARATOR", "alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_show_placeholder: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_show_placeholder_template: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_media: ["alianca_agora_item", "play_no_audio", "play_no_filters", "SEPARATOR", "alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_audio: ["alianca_agora_item", "SEPARATOR", "alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_player: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_overlay: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_pdf: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_ppt: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_screen: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_camera: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_ndi: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_folder: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    project_effect: ["alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar", "alianca_colar_aqui", "alianca_colar_bloco", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    // roteiro: blocos
    project_section: ["alianca_titulo", "alianca_subir", "alianca_descer", "SEPARATOR", "alianca_copiar_bloco", "alianca_colar_bloco", "alianca_colar_aqui", "SEPARATOR", "alianca_novo_bloco", "SEPARATOR", "alianca_tirar"],
    // leva J: o cabeçalho do Sirvo só se move pedindo ao Sirvo (Subir/Descer no roteiro); o rodapé e o espaço vazio só criam bloco
    project_section_sirvo: ["alianca_sirvo_subir", "alianca_sirvo_descer", "SEPARATOR", "alianca_copiar_bloco", "alianca_colar_bloco", "alianca_colar_aqui", "SEPARATOR", "alianca_novo_bloco"],
    project_section_rodape: ["alianca_colar_fim", "SEPARATOR", "alianca_novo_bloco"],
    project_roteiro: ["alianca_colar_fim", "SEPARATOR", "alianca_novo_bloco"],
    // leva J (fatia 4): culto só leitura copia (copiar não escreve nada)
    project_leitura_section: ["alianca_copiar_bloco"],
    project_leitura: ["alianca_copiar"]
}
Object.assign(NOVOS, layoutsDoCultoAnterior(NOVOS))

/** layout -> item do menu ANTIGO que nao esta no novo -> para onde foi. Texto vai para a descricao do PR e para o teste */
export const REMOVIDOS: { [layout: string]: { [item: string]: string } } = {
    show_drawer: {},
    media_card: {
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples na midia agora manda ao ar (cabine 18/nov, B1), nao abre no centro"
    },
    audio_button: {
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
    },
    audio_button_playlist: {
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
    },
    overlay_card: {
        delete: PERGUNTA_ANTES,
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
    },
    overlay_card_default: {
        delete: PERGUNTA_ANTES,
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
    },
    overlay_card_readonly: { preview: SO_O_LUGAR },
    effect_card: {
        delete: PERGUNTA_ANTES,
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
    },
    effect_card_default: {
        delete: PERGUNTA_ANTES,
        GROUP_open: "Editar ficou (item `edit`); SEM SUBSTITUTO da previa: o clique simples so seleciona e nao abre no centro (decisao do Andre: restaurar `preview` ou aceitar)"
    },
    scripture_verse: { create_show: BIBLIA_NO_ROTEIRO },
    scripture_chapter: { create_show: BIBLIA_NO_ROTEIRO },
    action: {},
    action_readonly: {},
    camera_card: {},
    screen_card: {},
    stream_card: {},
    player_button: { delete: PERGUNTA_ANTES },
    category_shows_button: { delete: PERGUNTA_ANTES },
    category_overlays_button: { delete: PERGUNTA_ANTES },
    category_templates_button: { delete: PERGUNTA_ANTES },
    playlist: { delete: PERGUNTA_ANTES },
    audio_effect_button: {},
    audio_stream: {},
    category_media_button: {
        media_type: "os tres tipos (Padrao, Plano de fundo, Primeiro plano) foram para a raiz do menu"
    },
    category_scripture: {
        createCollection: "a Biblia nao tem mais Colecoes na arvore (decisao do Andre, 19/nov); as que existem ficam guardadas"
    },
    project_show: {
        GROUP_rename_only: "o nome do show se edita no editor (Editar); a lista nova nao renomeia no lugar",
        remove: "Tirar do roteiro",
        mark_played: SEM_MARCA,
        private: "show privado nao tem marca na lista nova"
    },
    project_show_placeholder: { remove: "Tirar do roteiro" },
    project_show_placeholder_template: {
        GROUP_rename_only: "a lista nova nao renomeia no lugar",
        remove: "Tirar do roteiro"
    },
    project_media: {
        play: "Mostrar agora",
        remove: "Tirar do roteiro",
        mark_played: SEM_MARCA
    },
    project_audio: { remove: "Tirar do roteiro", mark_played: SEM_MARCA },
    project_player: { remove: "Tirar do roteiro" },
    project_overlay: { remove: "Tirar do roteiro" },
    project_pdf: { remove: "Tirar do roteiro", mark_played: SEM_MARCA },
    project_ppt: { remove: "Tirar do roteiro", mark_played: SEM_MARCA },
    project_screen: { remove: "Tirar do roteiro" },
    project_camera: { remove: "Tirar do roteiro" },
    project_ndi: { remove: "Tirar do roteiro" },
    project_folder: { remove: "Tirar do roteiro" },
    project_section: {
        GROUP_recolor: "a lista nova nao mostra a cor do bloco",
        remove: "Tirar do roteiro"
    }
}

/** a conta do registro: o que ficou sem destino em cada layout (vazia = tudo tem lugar). Exportada para o teste e para o PR. */
export function semDestinoPorLayout(antigos: Layout): {
    [layout: string]: string[]
} {
    const falhas: { [layout: string]: string[] } = {}
    for (const [layout, novo] of Object.entries(NOVOS)) {
        const velho = antigos[layout]
        if (!velho && CRIADOS.includes(layout)) continue
        if (!velho) {
            falhas[layout] = ["(o layout nao existe mais em contextMenus.ts)"]
            continue
        }
        const sem = semDestino(velho, novo, REMOVIDOS[layout] || {})
        if (sem.length) falhas[layout] = sem
    }
    return falhas
}
