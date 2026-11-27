# Revisor Opus: BIBLIOTECA (33 achados; F = fecho). Fecho da area: aliancaPastasMidia*, aliancaGaveta*, aliancaSemLetraLogica, aliancaBibliotecaEstado/Logica, contextMenus, menuClick, scripture.ts, Card.svelte, MediaLoader, Image, converters/project.ts, helpers/output.ts.
ALTA
1 MediaCard.svelte:205-233 click le outLocked/saidas antes do await decidirAntesDoAr e manda ao ar com dados velhos: midia fora de ordem (A,B -> A fica) ou com telao congelado. Fix: contador de geracao + reler outLocked depois do await.
2 AliancaPastaCfg.svelte:66 (input Nome) e :87 (select) sem class="edit": espaco avanca slide, Backspace apaga item ao renomear categoria.
MEDIA
3 "+ roteiro" diferente por porta: porShowNoFim (antes do rodape do Sirvo, nao abre) vs addProjectItem (midia/audio/menu: depois do rodape, abre o item, N entradas de historico) vs bibliaNoRoteiro (depois do rodape, sem trava de duplo clique). Fix: uma porta porNoFimDoRoteiro(refs[]).
4 aliancaBibliotecaEstado.ts:152 [F] + AliancaBibliotecaPainel.svelte:36,56 busca zerada no store mas campo local mantem texto (lista sem filtro com texto no campo). Fix: store fonte unica no Painel.
5 falhas caladas: aliancaMenusBiblioteca mostrarAgoraDoItem IIFE fora do try; bibliaNoRoteiro null sem aviso; aliancaBibliaSetas polling (ja em correcao).
6 aliancaMenusBiblioteca.ts:286 + alvosDoMenu [F] "Apagar do computador" alcanca marcados de outras categorias fora da tela; uma caixa nativa por arquivo. Fix: destrutivo so na selecao, confirmacao unica listando.
7 aliancaMidiaSalva.ts:184-229 CHAVES_DE_CACHE sem `tracks` -> abrir video marca "nao salvo"; serializa biblioteca inteira a cada mudanca; setTimeout(6000).
8 AliancaShowsLista.svelte:26-38 lista recalcula inteira a cada tecla no editor ($showsCache/$textCache): 2x listarBiblioteca, sort com localeCompare(opcoes) sem Collator. Fix: Collator unico, passada unica, conjunto sem-letra incremental.
9 Media.svelte:245,256 + MediaTabs: ~5 passadas completas na biblioteca por mudanca de media (JSON.stringify($membros), join). Fix: store versaoDasPastas.
10 "arquivo existe?" por 4 caminhos (aliancaMidiaSumida DOES_MEDIA_EXIST, aliancaMidiaInfo FILE_INFO, aliancaBibliotecaMidia existe (morto), aliancaGaveta FILE_INFO catch{}). Fix: servico unico aliancaArquivo (dedupe, concorrencia, invalidacao, falhaAlta).
11 Media.svelte:207-215 pasta "Do Sirvo" mostra vazio quando leitura falha.
12 aliancaBibliotecaMidia.ts:150-205 + MediaTabs migracao das pastas por setTimeout(3000) e heuristica 15 s; reativo so em $activePage.
13 Media.svelte:221-228 "Todos" da Midia lista so o que NAO tem categoria (em Shows "Todos" e tudo) - confirmar com dono.
14 extensoes aceitas divergem: VIDEO_OU_IMAGEM vs values/extensions vs regex em alvosDoMenu [F] (.ts TypeScript vira midia).
15 seis pop-overs feitos a mao (Painel filtro/novo, MidiaBarra, MidiaControles, ShowsControles, ModeloBiblia): 6 svelte:window mousedown, sem Esc/teclado, SVG do funil copiado, estilos :global presos ao Painel. Fix: componente unico de pop-over.
16 aliancaMenusBiblioteca.ts:186-221 + MediaCard:87-93 logica depende do DOM (data-acao, .main.active, textContent como chave, clique/contextmenu sinteticos).
17 ContextMenu.svelte:167-169 + loadItems alianca_mover: visibilidade le selected.data[0] mas acao age em alvosDoMenu.
BAIXA
18 MediaCard.svelte:479,517 :global(.main) !important sobre Card.svelte [F]; Media.svelte:867 !important com fallback rgb.
19 raios/cores fora de tokens (Painel, Abas, ShowsLista, MediaCard #111, aliancaMenusBiblioteca hex, AliancaPastaCfg/Media com --primary-*, fallbacks var(--luz-texto,#f8f8f0)).
20 AliancaPastaCfg.svelte:121 rotulo ao lado (nao em cima).
21 mortos: AliancaNovo.svelte inteiro; resumoDaBiblioteca [F]; existe/existeCache; tipoDaBiblioteca; abaLateral/naBiblioteca; void sel.
22 aliancaBiblioteca.ts:58-62 criarApresentacaoEmBranco deixa assinante vivo por apresentacao.
23 duracao que falha (0) nao entra no cache: video corrompido espera 8 s a cada remontagem.
24 aliancaMidiaInfo.ts:40,48 falha de IPC vira null para sempre; pedirVarios espera 80 ms acoplado ao lote de 60 ms [codigo de 27/nov].
25 contadores/permissoes divergentes (AliancaArvore totalShows; getAccess sem reagir a troca de perfil).
26 as any em drawerTabsData.shows.aliancaExibicao/aliancaOrdem [27/nov]; truques de dependencia (calcularMotivo(..._deps), recontar, filtroChave).
27 ordenacao/formatacao duplicadas: aliancaShowsInfo (quandoFoi/ordenarShows) vs aliancaMidiaInfo (formatarData/compararPorData) [27/nov]; AliancaMidiaListaCab ordem inline vs proximaOrdem; comparacao de nome em 4 lugares (pt vs pt-BR). Fix: aliancaOrdemLogica.ts.
28 dominio duplicado: pastaDaMidia vs categoriaDe; ehPasta 2x; criarCategoria refaz categoriaPeloNome; novaPasta vs novaCategoria; soltar arquivos em 2 lugares; literais "pasta:" em MaterialDrawerTab [27/nov].
29 larguras das colunas da Lista copiadas (ListaCab e MediaCard) [27/nov].
30 aliancaMenusBiblioteca.ts:73-115 8 ouvintes de captura registrados no import, nunca removidos.
31 aliancaMenusBiblioteca.ts:300-307 polling 10x60 ms para focar titulo.
32 drawer/tocavel.ts ▶ injetado pode sumir.
33 MediaCard jaNoRoteiro e findMatchingOut por cartao. Fix: Set derivado.
ARQUITETURA: (1) estado espalhado (drawerTabsData alianca* any, buscaDaBiblioteca vs searchValue, mediaOptions, sorted, 4 caches) -> aliancaBibliotecaEstado tipado unico; (2) Midia por categorias mora dentro do navegador de pastas do FreeShow (Media.svelte) -> AliancaMidiaLista propria; (3) dois sistemas de menu (ContextMenu remendado pelo DOM + 6 pop-overs) -> pop-over unico com alvo tipado; (4) leitura de disco sem dono -> servico unico; (5) fecho prende logica de biblioteca: helpers/media e player importam ajusteDaPasta/resolverFim/camadaNaHora e puxam aliancaPastasMidia e aliancaGaveta inteiros para o fecho -> separar modulo puro minimo (um aprovo) e liberar o resto.
