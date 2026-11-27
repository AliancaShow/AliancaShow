# Revisor Opus: EDITOR, MODELOS, CONFIGURACOES, JANELAS, CSS Luz (27 achados). Quase tudo fora do fecho; do fecho: popups/AliancaVarias, input/InputRow, inputs/Material*.
ALTA
1 AliancaCampoNumero.svelte:81 input sem class="edit": setas mudam valor E movem a caixa (EditTools.svelte:346 keydown so retorna em .edit, cria historico); Backspace/Delete chega a shortcuts keys.Delete (deleteAction da selecao). Campo mais usado do editor (178). Fix: class="edit"; EditTools respeitar defaultPrevented/ehCampoDeTexto.
2 outros campos sem .edit: AliancaVisual.svelte:167 (nome), :231 (cor); AliancaTelaDaSaida.svelte:51 (select), :63,:64,:79,:83 (number); AliancaTextoLigado.svelte:70 (select); popups/AliancaVarias.svelte:105 (textarea) [F]. <select> nao casa com ehCampoDeTexto. Fix: class="edit" + estender aliancaTeclasGuarda.test para reprovar input/textarea/select sem edit.
MEDIA
3 AliancaTelaDaSaida.svelte:25-33 opcao "Outra..." inalcancavel quando proporcao atual e pronta.
4 aliancaModelosLogica.ts:130-158 usosDoModelo ignora $groups[id].template e templateScripture_N: apagar modelo usado por grupo deixa grupo apontando para nada.
5 JanelaModelos.svelte:80-88 popupData limpo por setTimeout 500: pode apagar popupData de outra janela aberta nesse intervalo.
6 JanelaConfirmar:29, JanelaApagarShow:16, JanelaSair:11 Enter global sempre confirma (Tab ate Cancelar + Enter apaga a musica).
7 aliancaModeloCategoria.ts:42 window.confirm nativo; escritas _show().set fora do historico; conta inclui trancadas puladas.
8 aplicar modelo duplicado: AliancaFichaMusica.svelte:46-62 vs AliancaModeloCabecalho.svelte:105-128 (Ficha nao confere trancada/perfil; "Sem modelo" fora do historico).
9 settings/Settings.svelte:35 styles forcado para visual: ramos Styles mortos montam 1 tick; definidoNoVisual em tabs/Styles morto (fere "sem modo classico").
10 global.css:763-797 pastilha B/I/U/alinhamento depende da DOM interna do MaterialButton [F] (div:has(> button > .highlight), 4 !important); .luz-pele .highlight{display:none} vale em toda a pele.
11 global.css:586-596 div:has(> .textfield) generico; .luz-pele.luz-pele + !important so para vencer InputRow [F].
12 valores soltos: global.css:367-378 scrollbar (guarda aliancaPeleLuzGuarda so varre do bloco C4); AliancaVisual (10 cores/9 raios), AliancaModelosLista (6/11), AliancaEditarCentro (5/9), Popup (6/4), AliancaVarias (variaveis do tema antigo).
13 aliancaDesfazerAgrupado.ts:10-22 se acao falha no meio, nao ha desfazer do que ja foi escrito.
14 AliancaEscolha.svelte:66-70 e AliancaModeloCabecalho.svelte:84-86 Esc que fecha lista nao arma escFechou(): Esc seguinte limpa o telao sem trava.
15 JanelaModelos.svelte:122-130 desenha todas as miniaturas TemplateSlide de uma vez (original carregava em lotes); AliancaModelosLista idem.
16 OutputsTabs.svelte:166 setTimeout 80 + querySelector; :89-118 ramos stage mortos (type="normal" fixo).
BAIXA
17 EditValues.svelte: :266 setTimeout como espera; :215 _abrir nao usado; :543 CSS morto; :338-360 hasChangedValues ~3x por secao.
18 AliancaTextoLigado: setInterval 1 s em toda caixa selecionada; try/catch engole erro.
19 AliancaItemEditando: falhaAlta dentro de $: dispara repetido; $: for ... update no mesmo store lido.
20 Popup.svelte: CSS morto choose_screen; GRANDES=[] torna tamanho "g" morto; NATIVAS:any.
21 foco por setTimeout 30/50 (JanelaConfirmar, JanelaNovoShow, AliancaLetra [F], AliancaVarias [F]) -> action de foco no introend.
22 traducao de nome de categoria duplicada 4x; normal() duplica formatSearch.
23 selos NO AR/EDITADO calculados 2x; aliancaEditarSaidas reimplementa regra de setOutput.
24 AliancaVisual.svelte:71-73 lista modelos de texto puro (outros filtram).
25 AliancaFichaMusica revisada = 2 entradas de historico.
26 AliancaCampoNumero: props nao usadas caladas com $: void; <button> dentro de <label>; tabindex -1 em tudo (sem teclado); aliancaCampoNumeroLogica new Function (CSP).
27 global.css redundancias (:has(input:focus) vs :focus-within; :placeholder-shown sem efeito; .remove interna; .toggles > label quase morta; calc(100% - 156px) acoplado).
MIGRAR PARA PELE LUZ PROPRIA: MaterialDropdown (~28 editor, 17 config; base: AliancaEscolha), MaterialCheckbox (30 editor), MaterialToggleSwitch (40 config, F), pastilhas B/I/U (MaterialButton), MaterialNumberInput (14 config, 2 peles de numero), MaterialTextInput/Textarea, MaterialPopupButton (18), File/Media/FolderPicker, Time/DatePicker (F), MaterialColorsInput, RadialPicker, MultiButtons, ToggleButtons; nativos nossos fora da anatomia (select de AliancaTextoLigado, select/number de AliancaTelaDaSaida, input color de AliancaVisual).
ARQUITETURA: (1) pele por CSS sobre o fecho e a maior divida (~620 linhas global.css lendo DOM interna com :has, [style*=], !important) -> kit Alianca fora do fecho (Campo, Numero, Escolha, Chave, Marcar, Pastilhas, Cor, Texto) escolhido por EditValues/Input e apagar bloco C4; (2) janelas em dobro reimplementam contrato popupData -> modulo unico; (3) "isto e campo de texto" com 4 criterios -> predicado unico + guarda estatica; (4) regras do FreeShow reimplementadas (destinos do envio, selos, nome de categoria, aplicar modelo); (5) escritas fora do historico misturadas -> politica unica.
