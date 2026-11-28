// Ancora da janela de saida (revisao C14): nenhum arquivo do FECHO DE IMPORTS de `MainOutput.svelte` pode mudar entre a ancora (a base da
// pilha de layout) e o HEAD, salvo os da lista de excecoes abaixo, cada uma com motivo. A lista tem SHA TRAVADO: crescer exige mudar este
// arquivo (aparece no diff, com o motivo).
//
//   node scripts/prova-culto/ancora.mjs           (usa scripts/prova-culto/ancora.txt)
//   node scripts/prova-culto/ancora.mjs <sha>
//
// Reprova se: o SHA da ancora nao existe (rebase/squash apaga SHA de branch local), o fecho vem vazio, ou a lista de excecoes mudou sem o SHA.
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, posix } from "node:path"
import { fileURLToPath } from "node:url"

const ENTRADA = "src/frontend/MainOutput.svelte"

/** excecoes: arquivo do fecho que a pilha de layout PODE mudar, e por que a saida continua igual */
export const EXCECOES = {
    "src/frontend/components/edit/values/boxes.ts": {
        "motivo": "linha-da-cor (aprovado pelo André 27/nov, Aprovo os quatro): a cor do texto saiu da linha da familia e ganhou linha propria com rotulo; nonTextboxTextStyle acha textFit e color pela chave (setBoxInputValue), nao pela posicao. Nenhum valor gravado ou desenho do telao muda",
        "sha": "c7076565501af04a06643571b8f1f9e0196a1594d7c713b41c1e1132dcddb4be"
    },
    "src/frontend/components/main/popups/AliancaVarias.svelte": {
        "motivo": "teclas-campos (aprovado pelo André 27/nov, Aprovo os quatro): class edit no textarea e nos dois select (espaco e Backspace digitam, nao mexem no telao)",
        "sha": "0bcb7cfa9ad63ded68d0087d2d5f2d221bfa542c2ef7526f2d7c52bbc96072fd"
    },
    "src/frontend/utils/aliancaSirvoMaterial.ts": {
        "motivo": "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): caminhosVivos inclui showsCache e devolve null se algum store nao puder ser lido; a limpeza nao roda nesse caso (antes o erro era engolido e material em uso podia ir para a Lixeira)",
        "sha": "5759fbd867b5cc353a69412870e59babf0fd401e9ace5e22704bf524306bb9dc"
    },
    "src/frontend/utils/aliancaSirvo.ts": {
        "motivo": "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): limpo() passa a usar aliancaTextoExterno (mesma regra); roteiro fora do formato (roteiroValido) vira falhaAlta e status caido em vez de TypeError; ligar() arma os timers mesmo se a 1a busca falhar e o ciclo de 60 s tem catch | sirvo-falhas (aprovado pelo André 28/nov, Aprovo todos): falha do ciclo do roteiro e do aviso de mudanca viram falhaAlta (antes so console)",
        "sha": "3e12097417240c528eb9ded68f9d8b34a1347410c51ac0885688c0712e3081d8"
    },
    "src/frontend/utils/aliancaSirvoMusicas.ts": {
        "motivo": "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): letra, grupo e nome vindos do Sirvo passam por aliancaTextoExterno ao montar o rascunho (o slide e desenhado como HTML); a regra de leitura da letra (slidesDaLetra, espelho do Sirvo) nao muda",
        "sha": "f2199415ce53621ebd3a0c1c42292a76e69418a2c09e374ffd1dd7bbb7234742"
    },
    "src/frontend/components/slide/Zoomed.svelte": {
        "motivo": "teste 13 (\"aprovo posição-sobra\", André 24/nov): \"Posição quando sobra espaço\" (alignPosition) não tinha efeito. O alignStyle passa a vir DEPOIS do bloco de centro no style, e com classe `alinhado` (align fora de center) a .slide perde a margem automática. Com align center (padrão de todas as saídas) o resultado é o mesmo de antes",
        "sha": "e1950c3835d173ec04cc99dd573161bba7b1feaff379cf3cd4b3ea1eeb0113fd"
    },
    "src/frontend/utils/aliancaTela.ts": {
        "motivo": "revisao da fatia 2 (achado 2): `tecladoLivre` passa de `tela === mostrar` para `tela !== editar` (o teclado da saida vive nas paginas do menu). Na saida `tela` e sempre `mostrar` (derivada com currentWindow !== null), entao o resultado e o mesmo de antes",
        "sha": "fd746e6f21ff4c7fc67a9ab5e9dd1e0bfb405bf5aa9867e9fd2f7a6fa70bdd47"
    },
    "src/frontend/utils/aliancaModo.ts": {
        "motivo": "revisao da fatia 2 (achado 2) + fatia 3: `tecladoPodeMexerNaSaida(alvo, tecla)` consulta `tecladoVivo(tela, campoDeTexto, tecla)` (em Editar so o Esc passa) e a marca de tecla em curso nao conta o Esc; na saida a tela e `mostrar` e a funcao devolve true como antes | teclas-campos 2 (aprovado pelo André 28/nov, Aprovo todos): a copia local ehCampoDeTexto sai; usa ehCampoDeDigitar (a regra unica, ja no fecho)",
        "sha": "6fd4dbb93ec535fe9abd338788448f68fba0c82e6128c3ae0f800eba4cdd2dc4"
    },
    "src/frontend/utils/aliancaBibliotecaEstado.ts": {
        "motivo": "revisao da fatia 2 (achado 2.1): so zera a biblioteca ao chegar em Mostrar vindo de Editar; assinante da `tela` so montado pela janela principal (iniciarEstadoDaBiblioteca nao roda na saida)",
        "sha": "cd5ff071b766caf8aa58acb27731a66a6ff64d3fe5860e7eb422816363d0f116"
    },
    "src/frontend/utils/aliancaBibliotecaLogica.ts": {
        "motivo": "revisao da fatia 2 (achado 2.1): acrescenta a funcao pura `chegadaZeraBiblioteca`; nada existente muda",
        "sha": "10ec435d1bdc5038f1ea231691ed4210e0d1551528d59f6cb85e6f97a69f2dbd"
    },
    "src/electron/index.ts": {
        "motivo": "fatia 4 (decisao 8 do Andre, aprovada 18/nov): so `createMain` (janela principal) troca `frame/autoHideMenuBar` por `titleBarStyle: hidden` + `titleBarOverlay`, e `setGlobalMenu` zera o menu no Windows tambem em dev. A criacao da janela de saida nao muda",
        "sha": "bf96cef8c00bec3e925bd74935e159bba906200eb46851c534480c123b640616"
    },
    "src/electron/IPC/responsesMain.ts": {
        "motivo": "fatia 4 (aprovada 18/nov): novo canal `TOGGLE_DEVTOOLS` (sem efeito em producao; em dev abre o DevTools da janela principal). Nenhuma resposta existente muda | Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): READ_BIBLES_FOLDER devolve embutida/legado por Biblia | cabine-5 (aprovado pelo André 19/nov, \"aprovo 1, 2B e 3\"): canal novo ALIANCA_LIXEIRA (Apagar do computador da biblioteca de midia: caixa nativa + shell.trashItem + confere). Nenhuma resposta existente muda; a saida nao chama",
        "sha": "6d3796b36e5bc3d9e3d7a3ec4ecbd547785383d8abbfc7489cfcb394d2b83f40"
    },
    "src/types/IPC/Main.ts": {
        "motivo": "fatia 4 (aprovada 18/nov): tipo do canal novo `TOGGLE_DEVTOOLS`; so acrescenta | Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): READ_BIBLES_FOLDER devolve embutida/legado por Biblia | cabine-5 (aprovado pelo André 19/nov, \"aprovo 1, 2B e 3\"): tipo do canal novo ALIANCA_LIXEIRA; so acrescenta",
        "sha": "e194d4d53011ca5a4c6e90084551ff62d4b2115f014c4245b54b65085e0d7117"
    },
    "src/electron/utils/menuTemplate.ts": {
        "motivo": "fatia 4 (aprovada 18/nov): tira `quick_start_guide` do menu (macOS); nada da saida usa",
        "sha": "9ffaa005809bbc29f23e7e8777b840462f2dc40d570f9b85388611c6cc0c787f"
    },
    "src/frontend/components/context/contextMenus.ts": {
        "motivo": "fatia 4 (aprovada 18/nov): apaga os layouts `file/edit/view/help` da barra de menus que saiu (MenuBar.svelte apagado); nenhum outro layout muda. cabine-6 (aprovado pelo André 25/nov, \"aprovo estilo-menus\"): output_preview perde change_style/edit_style (o estilo virou resultado de Tela + Visual) | ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): item novo alianca_ajuste (\"Ajuste na tela\", submenu LOAD_alianca_ajuste); nenhum layout existente muda (o media_card novo mora em aliancaMenusBibliotecaLayouts)",
        "sha": "3e9a01000f429bac612389b74e81961af88c2e275ea336d95f8bc689e6a215bb"
    },
    "src/frontend/utils/common.ts": {
        "motivo": "fatia 4 (aprovada 18/nov): apaga a constante `MENU_BAR_HEIGHT` (sem mais usos); nada mais muda",
        "sha": "e40aca15f3713ae101ff0475ca64d173adda3db2db857eed917a796282330746"
    },
    "src/frontend/components/main/popups/Initialize.svelte": {
        "motivo": "fatia 4 (aprovada 18/nov): tira o paragrafo de dicas do FreeShow do primeiro uso; o popup so abre na janela principal",
        "sha": "d8ea6859563eb19ea94aa9c71de9cf7fc102fd02aa84e1eadf98cdd815b3c31c"
    },
    "src/frontend/components/helpers/output.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): ponto unico do desvio em setOutput; recusa o que nao e letra; expiracao de sobreposicao em semDesvio. Modo desligado: identico. + \"aprovo caixa-da-letra\" (André 24/nov): mergeWithTemplate poe a letra na 1a caixa LIVRE do modelo (ordemDaLetra: livre > forma > ligada) e as caixas que sobram guardam a camada do modelo; modelo cuja 1a caixa e livre: identico; Biblia: identico",
        "sha": "723d6107e9e8e01133a07e7ed0701a497a09849034055200618bc0c5fb0e6a2f"
    },
    "src/frontend/components/helpers/OutputHelper.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): setas leem a posicao do retorno no modo; automacao roda na janela propria. Modo desligado: identico | biblia-setas (aprovado pelo André 27/nov, \"Aprovo as duas\"): com a Biblia no ar (slide temp), advanceOutputs nao avanca a musica aberta; dispara o evento alianca:biblia-seta e quem anda o versiculo e a Biblia (janela principal). Sem Biblia no ar: identico | biblia-so-retorno (aprovado pelo André 27/nov, Aprovo os quatro): a guarda da Biblia no advanceOutputs olha saidaDeLeitura(id), a mesma saida que o avanco le (no modo so retorno, o retorno)",
        "sha": "ce84e4812d43f4ff65f2c27cfb7d07581ccb9a77613176e3652db53321f47e76"
    },
    "src/frontend/components/helpers/showActions.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): updateOut/checkActionTrigger retornam cedo no modo; playPdf recusa antes de limpar o fundo. Modo desligado: identico",
        "sha": "5b4be1ecb0288b49fb356bb8f17c69cb80397a95c1cd40b0b07e372c365d7585"
    },
    "src/frontend/components/output/clear.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): limpezas parciais de sobreposicao/efeito fora do desvio. Modo desligado: identico",
        "sha": "ff53361a099d57d8b6bd20c5b0c9bbabc41e4e72669940efe991b4b96bd18855"
    },
    "src/frontend/components/actions/apiHelper.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): API/celular nao limpa o telao antes de enviar no modo; repetir/mudo em semDesvio; audio recusado no modo. Modo desligado: identico",
        "sha": "ee4ba33f1e44e552cc1dddc3ad87a26ff35796ef6ab5395cedebf86f4a54fb78"
    },
    "src/frontend/components/context/menuClick.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): midia nao limpa o telao antes de enviar no modo. Modo desligado: identico | ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): acao nova alianca_ajuste (grava o fit proprio pelo ajusteProprio, so fora de Mostrar); nenhuma acao existente muda | ajuste-foto (aprovado pelo André 27/nov, \"Aprovo as duas\"): alianca_ajuste grava o fit proprio tambem em fotos (antes so video)",
        "sha": "5e3617fc792a2748fed3ce97f7f8a5c0620d160a0355dec08ac689666ca1337e"
    },
    "src/frontend/utils/shortcuts.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): togglePlayingMedia recusa no modo (Espaco/seta nao mexem no video do telao); playFolder herda a janela de automacao. Modo desligado: identico | teclas-campos (aprovado pelo André 27/nov, Aprovo os quatro): a tecla fica com o campo pela regra unica ehCampoDeDigitar (input de texto, textarea, select, contenteditable, .edit), nao so pela classe edit no elemento em foco",
        "sha": "48e89f278302b9fc235080a6eb92a6320ebaa91e967cb7af78971bf6d86f4007"
    },
    "src/frontend/components/media/video/videoPlayer.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): fim de video de pasta abre iniciarAutomacao() em try/finally; com o modo desligado devolve null e nada muda | cabine-5 (aprovado pelo André 19/nov, \"aprovo 1, 2B e 3\"): arquivo que nao existe (locateMediaFile null) mostra aviso (newToast) antes do return false que ja existia; o que toca nao muda | cabine-6 D25 (aprovado pelo André 22/nov, \"aprovo transporte\"): pausa suave: campo `rampa` no estado enviado as saidas (multiplica a velocidade durante a curva de 0,7 s), `sincronizarAgora()` empurra o estado a cada passo, e o volume nao e reposto enquanto a rampa corre. Sem pausa suave `rampa` e undefined e nada muda",
        "sha": "c6968e50a7987273f751c7e44e7389a3be088692e1c28576df3e449d3a083fc3"
    },
    "src/frontend/components/timeline/ShowTimeline.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): linha do tempo move o telao como automacao (iniciarAutomacao em try/finally); modo desligado: identico",
        "sha": "3025cd53ccf5f3b4e5d5c230214fc6862a3af1fe4b124ca19573fefb3e367b9c"
    },
    "src/frontend/components/timeline/TimelinePlayback.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): video da linha do tempo move o telao como automacao (iniciarAutomacao em try/finally); modo desligado: identico",
        "sha": "fb5b607e4f98f7623a7b710cc3199d22477e8dcd29933acdbec6544c2401b3c2"
    },
    "src/frontend/components/stage/Stagebox.svelte": {
        "motivo": "rodada da cabine (A4/A5, aprovada pelo André 18/nov): item 'saida atual' sem fonte explicita mostra o conteudo da saida em vez de desenhar o proprio retorno dentro dele (recursao no modo so retorno). Com fonte explicita: identico | cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): o item \"saida atual\" mostra a captura ao vivo da janela da saida (AliancaCaptura) em vez de decodificar o video de novo; quando mira a propria janela (so retorno) continua com <Output mirror> | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): dentro da previa desenhada da janela principal (previaSemVideo) o item saida atual vira quadro fixo, sem captura 1080p; na janela de saida nada muda",
        "sha": "946159f4d35ada6627845032df80c6d37be96ea8389e018b76a7c70cca7b99ee"
    },
    "src/frontend/components/slide/Textbox.svelte": {
        "motivo": "rodada da cabine (A4/A5, aprovada pelo André 18/nov): autosize de PALCO nao mede nem usa cache com caixa escondida/0x0 (cache envenenado a 800 px). Slides do telao nao passam pela guarda",
        "sha": "5a4637063f642fbf9a6fc4b2e6f86d9bd791d0b77a0fb7432241d42971b3b48f"
    },
    "src/electron/data/defaults.ts": {
        "motivo": "Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): default de scriptures fica vazio (o nvi/'NVI' nao casava com o arquivo); nada da saida le scriptures",
        "sha": "34deed63a1dc16ae1a01542894e36a7ec664f64f2cda4236387f214bad885818"
    },
    "src/electron/utils/files.ts": {
        "motivo": "Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): bundledBiblesFolder() exportado (resources/bibles ou bundled-bibles/); a copia na partida ja existia | cantor-na-lista (aprovado pelo André 27/nov, \"Aprovo o cantor\"): entrada do cache de shows sem quickAccess.artista e relida uma vez do arquivo (para trazer o cantor); o resto da leitura e identico | dados-atomicos (aprovado pelo André 28/nov, Aprovo todos): writeFile/writeFileAsync gravam num temporario da mesma pasta (nome sem .show) e renomeiam por cima; rename falho grava direto com aviso no console. Nenhuma leitura muda",
        "sha": "31d126d8a16c9cb5939349f0203e43118b21d60796a62f298b6d10bef7945533"
    },
    "src/electron/utils/shows.ts": {
        "motivo": "cantor-na-lista (aprovado pelo André 27/nov, \"Aprovo o cantor\"): trimShow poe o cantor (meta.artist) em quickAccess.artista na lista leve de shows, para a biblioteca mostrar Nome · Cantor. A janela de saida nao le essa chave | dados-atomicos (aprovado pelo André 28/nov, Aprovo todos): saveShowFile usa basename no nome e nao sobrescreve arquivo que guarda OUTRA musica (manda ToMain.SHOW2 outro_id, que vira erro na linha de avisos)",
        "sha": "9b07addcaa3f228fab91750eb695a515c3f3f2e94b42ea6f6ae2d83b641fdd6f"
    },
    "src/frontend/utils/bibliasEmbutidas.ts": {
        "motivo": "Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): registra cada .fsb embutida sem duplicar NVI/ARA, corrige registro antigo e alerta alto quando falta arquivo; so roda na janela principal (updateSyncedSettings)",
        "sha": "9a11d8d01cf6312e4639768b765c5904ecb88c9c161e8428f1d97ce5fb29a824"
    },
    "src/frontend/audio/audioFading.ts": {
        "motivo": "cabine-6 D11 (aprovado pelo André 22/nov, \"aprovo Fading\"): regra \"nada volta sozinho\": audio derrubado pelo video pausa de verdade (AudioPlayer.pause) e fadeinAllPlayingAudio nao religa mais. So a janela principal toca audio; a saida nao chama estas funcoes",
        "sha": "45bb774c8372658b97a61ba7f8d2c307a223a106bb368f9295c898a9e318484b"
    },
    "src/electron/output/helpers/OutputLifecycle.ts": {
        "motivo": "cabine-6 1a (aprovado pelo André 22/nov, \"aprovo resize\"): o handler de `resize` da janela de saida tinha a condicao invertida (veio assim do FreeShow 1.6.5): com mover desligado, todo resize feito pelo Windows (LED perde/volta sinal, DPI) gravava os limites. Agora espelha o `move`: so grava quando o operador esta movendo. Nada do que a saida desenha muda | cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): liga o vigia de queda/travamento das saidas (aliancaVigiaSaida: render-process-gone, unresponsive e batimento de 1 s; recarrega a janela e avisa alto na principal) e cria a janela opaca (`transparent: !!output.transparent`) para renderer morto nunca mostrar a area de trabalho",
        "sha": "6a44a17bfd6d784424f205ae8a84aa7d8a6a0188b0074a382dafa612c3c43541"
    },
    "src/frontend/components/media/Video.svelte": {
        "motivo": "cabine-6 D25 (aprovado pelo André 22/nov, \"aprovo transporte\"): a velocidade alvo do sync passa a ser `targetPlaybackRate * (data.rampa ?? 1)`, para cada saida desacelerar junto com o relogio na pausa suave. Sem pausa suave `rampa` e undefined e o resultado e o mesmo de antes",
        "sha": "462281eb6952cbe9beb8c96354cf347bbc030dd4e87a6804ba3627a279383177"
    },
    "src/frontend/components/output/layers/Media.svelte": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): com o contexto previaSemVideo (so a previa desenhada da janela principal liga) o video vira miniatura parada (AliancaMiniaturaVideo); na janela de saida o contexto nunca existe e o ramo e o mesmo de antes",
        "sha": "3550c45e1f197549a567f0c2ee85b0305918cbbc8812ffe187bd2befacd74b6d"
    },
    "src/frontend/components/slide/views/MediaItem.svelte": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): mesma regra para video dentro do slide: miniatura parada so na previa desenhada da janela principal; na saida o ramo original fica igual",
        "sha": "af0ba9c1200de72bba4738b4008dd0503b3a312346f2e5d580182148e40dca0b"
    },
    "src/electron/output/helpers/OutputVisibility.ts": {
        "motivo": "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): a saida presa ao MONITOR. `resolveOutputBounds` consulta o registro da saida (aliancaMonitorSaida): screen = monitor inteiro, aliancaMonitor = tamanho proprio dentro do monitor; monitor ausente nao move (antes caia calado nas coordenadas soltas e a janela ia para o monitor que o Windows pos no lugar). `toggleOutput` com o monitor ausente esconde a janela, mantem a saida ligada e avisa (vale com force). Config antiga (sem screen e sem aliancaMonitor) segue o caminho de sempre. Nada do que a saida desenha muda",
        "sha": "96205aa9f9e300eaaf976148d4025163a126745c5e611bb1fd0d14ba56dce600"
    },
    "src/electron/data/backup.ts": {
        "motivo": "cabine-6 (aprovado pelo André 25/nov, \"aprovo backup-settings\"): restaurar um backup mandava SYNCED_SETTINGS.json para o store SETTINGS (o teste de nome casava as duas) e sobrescrevia as configuracoes locais; a condicao do SETTINGS passa a excluir SYNCED_SETTINGS. Teste em backup.test.ts. Nada do que a saida desenha muda",
        "sha": "470fdf98a8c47c8a7d530c5896f5456b7aa9b098e92e340e0b9218af201a7389"
    },
    "src/frontend/IPC/responsesMain.ts": {
        "motivo": "cabine-6 (aprovado pelo André 25/nov, \"aprovo selecionar-tela\"): ToMain.ALERT ignora \"error.display\" (a janela que bloqueia quando o telao nao liga); o aviso de saida fora do ar no pe ja diz qual saida caiu. Uma linha; nada do que a saida desenha muda",
        "sha": "c7f10aaf51d9abe6c4523a584e83082c3ea94f075849954398a240fdc1ad778d"
    },
    "src/frontend/components/main/popups/TemplateInfo.svelte": {
        "motivo": "cabine-6 (aprovado pelo André 25/nov, \"aprovo estilo-menus\"): so textos do popup de informacoes do modelo (fala em Visual; o botao diz \"Abrir o Visual\"); a acao do botao e a mesma",
        "sha": "543fde66a7b0a4d2a8e62b163ec3bce171b97bdb807c27567ccfefb462e72687"
    },
    "src/frontend/components/drawer/pages/TemplateSlide.svelte": {
        "motivo": "editor-telao (aprovado pelo André 25/nov, \"aprovo editor-telao\"): a proporcao do desenho do modelo passa a vir de saidaDoEditor($outputs) (a tela principal da coluna No ar) em vez da primeira saida ativa em ordem alfabetica. So o editor de modelo, a lista de modelos e o popup de escolher modelo desenham este componente; a janela de saida nao o monta | papeis-saida (aprovado pelo André 25/nov, \"aprovo papeis-saida\"): a proporcao passa a escolha de Telas (saidaDoEditor($outputs, $special?.aliancaSaidaPrincipal)); a janela de saida nao monta este componente",
        "sha": "e8964c8e6e7de8b9f3d099ba8aeb8d4ba31ec29774e22f55adebdaf2f2c74e30"
    },
    "src/frontend/components/helpers/media.ts": {
        "motivo": "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): getMediaStyle aplica o ajuste da PASTA da midia (ajusteDaPasta) antes do ajuste proprio (fit), que continua vencendo; sem pasta pedindo, vale o fit do estilo como antes. Na janela de saida o fit ja chega resolvido no fundo que a janela principal mandou (as etiquetas podem nao existir ali)",
        "sha": "d6605a4c7f3a23c6c9b68ec72566adcd1f0388ce9fe7e56aed45f8a51312424f"
    },
    "src/frontend/utils/aliancaPastasMidia.ts": {
        "motivo": "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): ajusteProprio aceita fit (o \"Ajuste na tela\" do botao direito); temAjuste e \"Voltar todas pra pasta\" contam/soltam o fit. So a janela principal chama",
        "sha": "9ff98ca1652e439f49c54691909dbb296d0d3e8cd3758162c1f5ecb7b518f7fe"
    },
    "src/frontend/utils/aliancaPastasMidiaLogica.ts": {
        "motivo": "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): funcao pura nova ajusteDaPasta (+ AJUSTES); MidiaDaPasta ganha fit; CAMPOS_DO_AJUSTE ganha fit (o Ctrl+Z desfaz o ajuste proprio). Nada existente muda de comportamento",
        "sha": "5f2030289afc12d99b08b7e4b16473503c23c929785704e6dc5686c262bc3fc8"
    },
    "src/types/Show.ts": {
        "motivo": "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): so tipos: AliancaPasta.ajuste opcional e o tipo AjusteMidia",
        "sha": "3dec292a0b5102fef26664ec30bb2d167e2c6371e4ebf3ab096e2be1ee20f050"
    },
    "src/frontend/components/edit/editbox/Editbox.svelte": {
        "motivo": "editor-caixas (aprovado pelo André 25/nov, \"aprovo editor-caixas\"): o editor desenha, grava (Snaplines) e posiciona (autoPosition) as caixas pela tela principal (saidaDoEditor), a mesma do quadro do editor; antes era a 1a saida em ordem alfabetica (NDI 16:9) e o telao 896x320 recebia caixas achatadas. So roda no editor da janela principal; na janela de saida nada muda",
        "sha": "cb258b1d4e406b59b78a018178efdc343d8574b87dcf7afbf4ec35348bc4465d"
    },
    "src/frontend/components/system/Snaplines.svelte": {
        "motivo": "editor-caixas (aprovado pelo André 25/nov, \"aprovo editor-caixas\"): o editor desenha, grava (Snaplines) e posiciona (autoPosition) as caixas pela tela principal (saidaDoEditor), a mesma do quadro do editor; antes era a 1a saida em ordem alfabetica (NDI 16:9) e o telao 896x320 recebia caixas achatadas. So roda no editor da janela principal; na janela de saida nada muda",
        "sha": "3593427ac823bfd34889429c790b66c43e92103e45bed00ff8bc115ef793d2eb"
    },
    "src/frontend/components/edit/scripts/autoPosition.ts": {
        "motivo": "editor-caixas (aprovado pelo André 25/nov, \"aprovo editor-caixas\"): o editor desenha, grava (Snaplines) e posiciona (autoPosition) as caixas pela tela principal (saidaDoEditor), a mesma do quadro do editor; antes era a 1a saida em ordem alfabetica (NDI 16:9) e o telao 896x320 recebia caixas achatadas. So roda no editor da janela principal; na janela de saida nada muda",
        "sha": "cd9f3e374d1a8fc5678d8d9024e6f3d207b11ec7f75b4b6782264934383fb9a4"
    },
    "src/electron/utils/LyricSearch.ts": {
        "motivo": "letra-da-web (aprovado pelo André 26/nov, \"Aprovo os dois\"): Letras.mus.br pelo mesmo net.fetch do Ultimate Guitar (axios levava 403 sem tratamento e a janela girava para sempre); get() sempre responde em ate 8 s; cada fonte da busca tem ate 5 s; acentos &iacute; etc. decodificados. So roda no processo principal ao buscar letra; a saida nao usa",
        "sha": "f6f1667f2159a1de699151f4e9e8d8603d50402ff1371b8a15d1775a8ba48df1"
    },
    "src/frontend/components/main/popups/AliancaLetra.svelte": {
        "motivo": "letra-da-web (aprovado pelo André 26/nov, \"Aprovo os dois\"): o botao discreto \"Mais opcoes\" da Nova musica virou \"Buscar <nome> na internet\" (abre o Novo Show ja buscando). So na janela principal | Nova musica (aprovado pelo André 26/nov, \"Aprovo\"): Nome, Cantor, letra e \"a cada N\" com class \"edit\" (espaco e Backspace digitam em vez de avancar slide / apagar)",
        "sha": "5cd0b69959005405da1b78ada71f7a1599905d2ffe336792d0cd4a5a27b8f9cf"
    },
    "src/frontend/utils/aliancaSirvoMontar.ts": {
        "motivo": "sirvo-falhas (aprovado pelo André 28/nov, Aprovo todos): a trava anti-laco e as falhas de montar/material/rascunho/agendar/aplicar viram falhaAlta (antes so console). Nenhuma decisao muda",
        "sha": "dd02b6e4b43fff36853c6e062d460d98243d91d89bff050107f40754ccc23a51"
    },
    "src/frontend/utils/aliancaVarias.ts": {
        "motivo": "sirvo-falhas (aprovado pelo André 28/nov, Aprovo todos): o 'depois do item aberto' so usa o indice do activeShow se ele aponta para este culto (id na posicao); senao entra no fim",
        "sha": "cfd2add444931231be0825e32ac15a2ce8ee78797a16443fec8e9207dea55889"
    },
    "src/frontend/utils/aliancaTema.ts": {
        "motivo": "css-base (aprovado pelo André 28/nov, Aprovo todos): a pele Luz saiu do global.css para public/luz.css; aplicarTemaAlianca poe o <link> dela logo depois do global.css, so na janela principal (iniciarTemaAlianca ja saia cedo em toda outra janela), com falhaAlta se nao carregar. A saida passa a carregar so a base do global.css, identica a da ancora",
        "sha": "9d41ac70dd9cc8a893e31e7e77336e40c6d230510b1caa4638f14918a1daf3f7"
    }
}

/**
 * arquivos que ENTRARAM no fecho de imports da saida depois da ancora (arquivo novo, ou um que ja existia e passou a ser importado por alguem do fecho).
 * Todo arquivo de fecho(HEAD) menos fecho(ancora) tem de estar aqui. `sha` = SHA-256 do conteudo no HEAD com CRLF trocado por LF.
 */
export const NOVOS_NO_FECHO = {
    "src/frontend/utils/aliancaCampoDeTexto.ts": {
        "motivo": "teclas-campos (aprovado pelo André 27/nov, Aprovo os quatro): arquivo novo, puro e sem imports: ehCampoDeDigitar, a regra unica de quando a tecla e do campo; com testes. Entra no fecho via shortcuts.ts",
        "sha": "9f657f588d1a1186ac6ba54cc22265b412e409af05b0a2c58cbb6a0ecd5bb246"
    },
    "src/frontend/utils/aliancaSirvoValidacao.ts": {
        "motivo": "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): arquivo novo, puro e sem imports: roteiroValido (id, rev numerico, blocos); com testes. Entra no fecho via aliancaSirvo",
        "sha": "f1dff9c0b02aea80f48c9e3f73a674caaa522b0d2e84b84d14d870c42e742769"
    },
    "src/frontend/utils/aliancaTextoExterno.ts": {
        "motivo": "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): arquivo novo, puro e sem imports: textoExternoParaSlide (entidades para & < > e chaves) e textoExternoSimples (troca visual, sem HTML nem chaves); com testes. Entra no fecho via aliancaSirvo/aliancaSirvoMusicas",
        "sha": "a10c6b8fe64cd7b4e378f1c36bfa83f10b31687eb3ad9043ebd973d9f22a5932"
    },
    "src/frontend/utils/aliancaTecladoLogica.ts": {
        "motivo": "revisao da fatia 2 (achado 2) + fatia 3: funcao pura `tecladoVivo(tela, campo, tecla)`, importada por aliancaModo.ts; em `mostrar` devolve true (o terceiro argumento so muda o ramo `editar`, que a saida nunca tem)",
        "sha": "ef3200817fe6961538c62f2b685672b5395f8ce47575c20731a9d2e2f27fb057"
    },
    "src/frontend/utils/aliancaSoRetorno.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): arquivo novo: estado do modo, ponto de desvio, janela de automacao, recusarNoModo; output.ts o importa",
        "sha": "277556209cdaed9a0daf779564f94d3dec590e84ee305558b9b04d7c857f7221"
    },
    "src/frontend/utils/aliancaSoRetornoLogica.ts": {
        "motivo": "fatia 8b (so retorno, aprovada pelo André 18/nov): arquivo novo: parte pura (aceitaNoModo, oQueRecusou, motivoDaRecusa) | papeis-saida (aprovado pelo André 25/nov, \"aprovo papeis-saida\"): so o texto do motivo \"nenhum monitor de retorno ligado\" aponta para Configuracoes > Telas (a pagina \"Telas e monitor de retorno\" saiu do menu)",
        "sha": "8ee76eec07399accd061f19f1099f029c4a1235e0bc7320e51df321b1fc09070"
    },
    "src/frontend/utils/bibliasEmbutidasLogica.ts": {
        "motivo": "Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): logica pura do registro (sem efeito colateral); entra no fecho via bibliasEmbutidas.ts",
        "sha": "63db7ef3fe23133f6e4f21f83dd4fa34fc857399291413469ca970c5c7cff2d5"
    },
    "src/frontend/components/output/AliancaCaptura.svelte": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): captura ao vivo da janela de uma saida (getUserMedia desktop pelo id da janela), com selo de estado; na saida so e usada pelo Stagebox \"saida atual\" | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): na janela de saida a falha da captura tambem vai a janela principal",
        "sha": "03ade016d71488a3d26f966a438c5927dd3fcca37bbe33a00650c5a3fe7d6072"
    },
    "src/frontend/utils/aliancaCaptura.ts": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): pede a fonte de captura da janela por id de saida (canal ALIANCA_FONTE_SAIDA) e gerencia as trilhas | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): avisarFalhaNaPrincipal (manda a falha da janela de saida pelo canal novo)",
        "sha": "efda4d709f8b9c254bc1414e4853cb86d4907ff9abb36ef05604618e6f599e0b"
    },
    "src/frontend/utils/aliancaCapturaLogica.ts": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): logica pura da captura (estado da saida -> captura, quadro parado ou selo; espelhoDeSiMesmo) | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): motivo 'fora' (vence 'caida'), texto 'fora do ar · nao recria mais sozinho'",
        "sha": "5062a755d2f975148a550df51a982e19845433cda01706df09d32f8d19661ae8"
    },
    "src/types/aliancaSaidaCanais.ts": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): tipos do canal ALIANCA_FONTE_SAIDA e do aviso de queda; so acrescenta | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): FonteSaida.fora; canal e tipo ALIANCA_FALHA_NA_SAIDA",
        "sha": "af93a72e08ee365908069f93a313c9cce1339b1bd98872abe2079bfc477148c4"
    },
    "src/electron/output/aliancaVigiaSaida.ts": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): vigia de queda/travamento das janelas de saida (processo principal); recarrega e avisa a principal | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): guarda as saidas 'fora' (o vigia desistiu) e responde fora na fonte; repassa ALIANCA_FALHA_NA_SAIDA da janela de saida para a principal",
        "sha": "41349ce4f29cc83100a5115ad432b2524ec907b95ed729a737540dcd9602a3f6"
    },
    "src/electron/output/aliancaVigiaLogica.ts": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): logica pura do vigia (quedas deduplicadas; 3 em 60 s = fora do ar)",
        "sha": "5103b1c1a0ea40a7a70ddbdf39f96ca9e61e32da84064fae488a4ad8c69c4028"
    },
    "src/frontend/utils/aliancaPreviaSemVideo.ts": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): contexto Svelte que so a previa desenhada da janela principal liga; na janela de saida devolve sempre false",
        "sha": "ad0f56cf34132b44df395a414642ecbc71122c4589199a556fc9d0597b93aad4"
    },
    "src/frontend/components/media/AliancaMiniaturaVideo.svelte": {
        "motivo": "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): miniatura parada do video (mesmo encaixe), usada so com previaSemVideo ligado",
        "sha": "04922194a3ab7c1baca3ccf0e3934775d3f9b3d3640e0c560945ef655c4da25a"
    },
    "src/electron/output/aliancaMonitorSaida.ts": {
        "motivo": "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): arquivo novo (processo principal): registro por saida, estado DESCONECTADO, escutadores de monitor e o canal com a janela principal",
        "sha": "9d5834bc58a84d6807ca8d5e5daa1587603bd652355389c9f46d1df94538efc0"
    },
    "src/electron/output/aliancaMonitorLogica.ts": {
        "motivo": "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): arquivo novo: logica pura (destinoDaSaida, monitorDaJanela), com testes",
        "sha": "d39857da5afd882fd52bafe273752d011d08385f0ea25c277a1d3d1b95c8512f"
    },
    "src/types/aliancaMonitorCanais.ts": {
        "motivo": "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): arquivo novo: so tipos e nomes dos canais ALIANCA_MONITOR_REGISTRO / ALIANCA_MONITOR_AVISO",
        "sha": "f778032e020fefc1f9f92c794d1ea7bfb69502f8b29a8279f61d64a83715c170"
    },
    "src/frontend/utils/aliancaSaidaDoEditorLogica.ts": {
        "motivo": "editor-telao (aprovado pelo André 25/nov, \"aprovo editor-telao\"): arquivo novo: funcao pura saidaDoEditor (qual saida da a proporcao do editor), com testes; entra no fecho via TemplateSlide.svelte | papeis-saida (aprovado pelo André 25/nov, \"aprovo papeis-saida\"): vira a regra unica telaPrincipal (escolhida em Telas, senao a primeira de slides com janela, retorno nunca); sem imports (aliancaTransporteLogica saiu do fecho)",
        "sha": "aff3963c079dae19ad65f09fb575d6e86a05667f9ffe52000da68ea3cef82844"
    }
}

export const SHA_EXCECOES = "d4d443869e9b73632f4226c5a1583b1084606ea48f28aefb98c042a0d3f9a800"
export const SHA_NOVOS = "b38cbf478f3cd1917b3b4dc0abdf641d369813c88023e7b7a7b795e8657e90c9"
export const shaDasExcecoes = () => createHash("sha256").update(JSON.stringify(EXCECOES), "utf8").digest("hex")
export const shaDosNovos = () => createHash("sha256").update(JSON.stringify(NOVOS_NO_FECHO), "utf8").digest("hex")
/** SHA-256 do texto com CRLF trocado por LF (o checkout do Windows nao pode mudar o sha) */
export const shaDoTexto = (txt) => createHash("sha256").update(String(txt).replace(/\r\n/g, "\n"), "utf8").digest("hex")

const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] })
const lerNoRef = (ref, caminho) => {
    try {
        return git(["show", `${ref}:${caminho}`])
    } catch {
        return null
    }
}

const IMPORT = /(?:import\s+(?:[^'";]*?\s+from\s+)?|import\(\s*|export\s+[^'";]*?\s+from\s+)["']([^"']+)["']/g

/** resolve um import relativo para um arquivo que existe no ref; devolve caminho ou null */
export function resolver(deArquivo, alvo, existe) {
    if (!alvo.startsWith(".")) return null
    const base = posix.normalize(posix.join(posix.dirname(deArquivo), alvo))
    for (const c of [base, base + ".ts", base + ".js", base + ".svelte", base + "/index.ts", base + "/index.js"]) if (existe(c)) return c
    return null
}

/** le varios arquivos de um ref de uma vez (git cat-file --batch: um processo so). devolve { caminho: texto|null } */
export function lerLote(ref, caminhos) {
    const saida = {}
    if (!caminhos.length) return saida
    const buf = execFileSync("git", ["cat-file", "--batch"], { input: caminhos.map((c) => `${ref}:${c}`).join("\n") + "\n", maxBuffer: 1024 * 1024 * 1024 })
    let p = 0
    for (const c of caminhos) {
        const fim = buf.indexOf(10, p)
        const cab = buf.toString("utf8", p, fim)
        p = fim + 1
        if (cab.endsWith(" missing")) {
            saida[c] = null
            continue
        }
        const tam = Number(cab.split(" ")[2])
        saida[c] = buf.toString("utf8", p, p + tam)
        p += tam + 1
    }
    return saida
}

/** o mesmo fecho, mas lendo em lote por nivel (rapido em repositorio grande) */
export function fechoDoRef(entrada, ref) {
    const cache = {}
    const ler = (cs) => {
        const falta = cs.filter((c) => !(c in cache))
        Object.assign(cache, lerLote(ref, falta))
    }
    const vistos = new Set()
    let nivel = [entrada]
    while (nivel.length) {
        ler(nivel)
        const proximos = new Set()
        const candidatos = []
        const pares = []
        for (const f of nivel) {
            if (vistos.has(f) || cache[f] == null) continue
            vistos.add(f)
            for (const m of cache[f].matchAll(IMPORT)) {
                if (!m[1].startsWith(".")) continue
                const base = posix.normalize(posix.join(posix.dirname(f), m[1]))
                const cs = [base, base + ".ts", base + ".js", base + ".svelte", base + "/index.ts", base + "/index.js"]
                candidatos.push(...cs)
                pares.push(cs)
            }
        }
        ler(candidatos)
        for (const cs of pares) {
            const r = cs.find((c) => cache[c] != null)
            if (r && !vistos.has(r)) proximos.add(r)
        }
        nivel = [...proximos]
    }
    return vistos
}

/** fecho de imports a partir da entrada, lendo do ref dado. leitor(caminho) => texto | null */
export function fecho(entrada, leitor) {
    const vistos = new Set()
    const fila = [entrada]
    while (fila.length) {
        const f = fila.pop()
        if (vistos.has(f)) continue
        const texto = leitor(f)
        if (texto == null) continue
        vistos.add(f)
        for (const m of texto.matchAll(IMPORT)) {
            const r = resolver(f, m[1], (c) => leitor(c) != null)
            if (r && !vistos.has(r)) fila.push(r)
        }
    }
    return vistos
}

/**
 * fechoDaAncora / fechoDoHead: conjuntos de arquivos; alterados: arquivos que mudaram entre a ancora e o HEAD;
 * shaAtual(caminho): SHA do conteudo no HEAD (ou null se o arquivo nao existe).
 */
export function verificar({ fechoDaAncora, fechoDoHead = null, alterados, excecoes = EXCECOES, novos = NOVOS_NO_FECHO, shaExcecoes = SHA_EXCECOES, shaNovos = SHA_NOVOS, shaAtual = () => null }) {
    const erros = []
    if (!fechoDaAncora.size) erros.push("o fecho de imports de MainOutput.svelte veio vazio")
    if (shaDasExcecoes() !== shaExcecoes && excecoes === EXCECOES) erros.push(`a lista de excecoes mudou (sha ${shaDasExcecoes()} != ${shaExcecoes}): atualize SHA_EXCECOES junto com o motivo`)
    if (shaDosNovos() !== shaNovos && novos === NOVOS_NO_FECHO) erros.push(`a lista NOVOS_NO_FECHO mudou (sha ${shaDosNovos()} != ${shaNovos}): atualize SHA_NOVOS junto com o motivo`)
    for (const a of alterados) if (fechoDaAncora.has(a) && !(a in excecoes)) erros.push(`${a}: arquivo da janela de saida mudou desde a ancora e nao esta na lista de excecoes`)
    // diferenca de conjuntos: tudo que entrou no fecho precisa de motivo (existisse ou nao na ancora)
    if (fechoDoHead) for (const n of fechoDoHead) if (!fechoDaAncora.has(n) && !(n in novos)) erros.push(`${n}: arquivo NOVO no fecho da janela de saida (nao estava no fecho da ancora) e nao esta em NOVOS_NO_FECHO`)
    if (fechoDoHead) for (const n of Object.keys(novos)) if (fechoDaAncora.has(n) || !fechoDoHead.has(n)) erros.push(`${n}: esta em NOVOS_NO_FECHO mas nao e um arquivo que entrou no fecho`)
    // trava de conteudo: mudar o arquivo sem atualizar o sha (e reler o motivo) reprova
    for (const [lista, nome] of [
        [excecoes, "EXCECOES"],
        [novos, "NOVOS_NO_FECHO"]
    ]) {
        for (const [caminho, e] of Object.entries(lista)) {
            const atual = shaAtual(caminho)
            if (atual === null) continue
            if (atual !== e.sha) erros.push(`${caminho}: o conteudo mudou (sha ${atual}) e ${nome} guarda ${e.sha}: releia o motivo e atualize o sha`)
        }
    }
    return erros
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const aqui = dirname(fileURLToPath(import.meta.url))
    const ancora = process.argv[2] || readFileSync(join(aqui, "ancora.txt"), "utf8").trim()
    try {
        git(["cat-file", "-e", `${ancora}^{commit}`])
    } catch {
        console.error(`ANCORA: o commit ${ancora} nao existe mais (rebase/squash?). Regrave scripts/prova-culto/ancora.txt com a base real da pilha.`)
        process.exit(1)
    }
    const f = fechoDoRef(ENTRADA, ancora)
    const alterados = git(["diff", "--name-only", "--no-renames", ancora, "HEAD"]).split("\n").filter(Boolean)
    const fHead = fechoDoRef(ENTRADA, "HEAD")
    const erros = verificar({ fechoDaAncora: f, fechoDoHead: fHead, alterados, shaAtual: (c) => (lerNoRef("HEAD", c) === null ? null : shaDoTexto(lerNoRef("HEAD", c))) })
    if (erros.length) {
        console.error(`ANCORA: ${erros.length} erro(s)`)
        for (const e of erros) console.error("  - " + e)
        process.exit(1)
    }
    console.log(`ANCORA: ok (fecho de ${f.size} arquivos; ${alterados.filter((a) => f.has(a)).length} alterados, todos na lista de excecoes; ${[...fHead].filter((n) => !f.has(n)).length} novos no fecho, todos em NOVOS_NO_FECHO)`)
}
