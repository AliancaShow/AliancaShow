// Ancora da janela de saida (revisao C14; corrigida na Onda 3, "aprovo âncora", André 28/nov): nenhum arquivo VIGIADO pode ter conteudo
// diferente do da ancora (o commit que rodou um culto real, scripts/prova-culto/ancora.txt), salvo os da lista de excecoes, cada um com
// motivo e o SHA-256 do conteudo (CRLF trocado por LF). As listas tem SHA TRAVADO: crescer exige mudar este arquivo (aparece no diff).
//
//   node scripts/prova-culto/ancora.mjs                  modo ARVORE (padrao): compara o que esta no disco, commitado ou nao, rastreado ou nao
//   node scripts/prova-culto/ancora.mjs --ref HEAD       compara um commit (CI)
//   node scripts/prova-culto/ancora.mjs --relatorio      imprime as entradas a por e a tirar, prontas para colar (sai 1 se houver alguma)
//   node scripts/prova-culto/ancora.mjs <sha>            outra ancora (o padrao e o ancora.txt)
//
// O QUE E VIGIADO (o mesmo calculo roda na ancora e no atual):
//   1. a pagina: public/index.html (com a linha do script normalizada: o `npm run build` a reescreve) -> public/global.css (arquivo inteiro)
//      + as fontes do url() dele -> src/frontend/main.ts -> App.svelte. O pacote de producao e um bundle.js so (vite lib iife), entao tudo
//      que o App importa vai para a janela de saida; os imports do App sao classificados por inteiro em APP_ENTRA (seguidos) e PODAS. PODAS
//      vale em qualquer ponto do fecho: o modulo podado fica vigiado, os imports dele nao sao seguidos (o topo dos modulos podados roda na
//      saida assim mesmo, por isso os que tem efeito de topo estao em TOPO_FORA_DO_FECHO).
//   2. o fecho de imports a partir dai: import/export from, import(), require(); `import type`/`export type` NAO contam (o compilador
//      apaga); `{ type A, b }` conta (conservador). So blobs: um import de pasta resolve para o index.ts dela.
//   3. RAIZES_TRAVADAS do processo principal (preload, windowOptions, electron/index.ts, electron/output/**): o arquivo, sem seguir imports.
//
// REPROVA se: a ancora nao existe; o fecho vem vazio; uma lista mudou sem o SHA dela; arquivo vigiado mudou fora de EXCECOES (apagado exige
// sha "APAGADO"); arquivo entrou no vigiado fora de NOVOS_NO_FECHO; sha de entrada nao bate; entrada que SOBRA (nao e mais necessaria); import
// do App sem classificacao; TOPO_FORA_DO_FECHO ou DADOS_TRAVADOS com conteudo diferente do sha; uma GUARDA: import por alias/caminho
// absoluto, sufixo ?url/?worker/?raw, import()/require() com caminho calculado, import.meta.glob, new URL(..., import.meta.url), new Worker(,
// @import de CSS, ou index.html carregando outra coisa alem do script de entrada e do global.css.
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { builtinModules } from "node:module"
import { dirname, join, posix } from "node:path"
import { fileURLToPath } from "node:url"

const ENTRADA = "src/frontend/MainOutput.svelte" // so para as funcoes de compatibilidade (fecho/fechoDoRef)
export const INDEX_HTML = "public/index.html"
export const GLOBAL_CSS = "public/global.css"
export const MAIN_TS = "src/frontend/main.ts"
export const APP = "src/frontend/App.svelte"

/**
 * imports do App.svelte (caminho resolvido) que rodam na janela de saida: seguidos. Todo import do App ATUAL tem de estar aqui ou em PODAS
 * (senao reprova); no App da ancora, import que nao esta em nenhuma das duas fica de fora (MenuBar, StatusIndicator, QuickSearch: o App atual
 * nao os importa mais, e a troca aparece na excecao do proprio App.svelte).
 */
export const APP_ENTRA = [
    "src/frontend/MainOutput.svelte", // {#if $currentWindow === "output"}
    "src/frontend/components/context/ContextMenu.svelte", // montado nas duas janelas
    "src/frontend/components/main/TooltipManager.svelte", // montado nas duas janelas
    "src/frontend/components/helpers/color.ts", // getContrast no globalStyle
    "src/frontend/components/helpers/output.ts", // getBlending (edge blending da saida)
    "src/frontend/components/helpers/timerTick.ts", // reativos dos timers rodam nas duas
    "src/frontend/stores.ts",
    "src/frontend/utils/common.ts", // focusArea, mainClick, logerror, toggleRemoteStream
    "src/frontend/utils/aliancaModo.ts", // iniciarMarcaDeTecla() no topo do App
    "src/frontend/utils/aliancaSegueTeclado.ts", // iniciarSegueTeclado() no topo do App
    "src/frontend/utils/shortcuts.ts", // keydown da svelte:window
    "src/frontend/utils/startup.ts", // startup() no topo do App
    // so a janela principal monta pelo App, mas o fecho da saida ja os alcanca por outro caminho: podar aqui cortaria a subarvore deles na saida
    "src/frontend/components/export/Pdf.svelte",
    "src/frontend/components/main/Loader.svelte",
    "src/frontend/components/main/Recorder.svelte",
    "src/frontend/components/system/Center.svelte"
]
/**
 * PODAS: modulo (caminho resolvido, em qualquer ponto do fecho) cujos IMPORTS nao sao seguidos: o caminho do fecho para ali. O proprio
 * arquivo continua VIGIADO (conteudo travado pela ancora / EXCECOES / NOVOS_NO_FECHO, como os outros): poda os filhos, nao o conteudo.
 * Cada entrada precisa de motivo (por que nada abaixo dele roda na saida). Caminho que ainda nao existe = nada a podar (aviso, nao erro).
 * Para acrescentar um corte: uma linha aqui + SHA_RAIZES.
 */
export const PODAS = {
    "src/frontend/components/main/AliancaTela.svelte": "a casca da janela principal ({:else if $loaded} do App); a saida nunca monta",
    "src/frontend/components/main/ProgressPanel.svelte": "painel de progresso da janela principal ({:else if $loaded} do App)",
    "src/frontend/components/main/Popup.svelte": "popups da janela principal ({:else if $loaded} do App)",
    "src/frontend/components/main/ProfileSelector.svelte": "escolha de perfil da janela principal ({:else if $loaded} do App)",
    "src/frontend/components/main/Toast.svelte": "avisos da janela principal ({:else if $loaded} do App)",
    "src/frontend/components/main/AliancaSpotlight.svelte": "busca rapida da janela principal ({:else if $loaded} do App)",
    "src/frontend/utils/aliancaPrincipal.ts": "corte C1 (aprovo corte, André 28/nov): a porta unica do startup.ts para os modulos que so a janela principal liga; so o startupMain chama (a saida passa por startupOutput)"
}
/** arquivos vigiados por conteudo sem seguir os imports (`/**` = a pasta inteira, menos *.test.ts) */
export const RAIZES_TRAVADAS = [INDEX_HTML, GLOBAL_CSS, "src/electron/preload.ts", "src/electron/utils/windowOptions.ts", "src/electron/index.ts", "src/electron/output/**"]
/** fora do vigiado POR DECISAO (declarado): um caminho que casa aqui nao entra nem e seguido */
export const FORA_POR_DECISAO = {
    "public/lang/**": "traducoes: lidas em tempo de execucao, so texto de interface; a saida nao desenha texto de traducao no telao",
    "public/assets/**": "imagens, icones e o worker do PDF copiado do pdfjs-dist pelo preBuild; nao e codigo nosso",
    "package-lock.json": "versoes de dependencias: mudam por npm install; o portao do instalador exige arvore limpa e o build sai do lock commitado"
}

/**
 * Os 7 modulos nossos com EFEITO DE TOPO (o bundle e um so: o topo roda tambem na janela de saida, mesmo podado do fecho).
 * Travados por sha absoluto: mudar exige aprovo e atualizar o sha aqui.
 */
export const TOPO_FORA_DO_FECHO = {
    "src/frontend/components/context/aliancaMenusBiblioteca.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): registra os itens do botao direito da biblioteca e do roteiro nos mapas de contextMenus/menuClick; o bundle e um so, entao roda tambem na janela de saida",
        sha: "d8f651c51cf5b3b937ff55b439fa0540800fdecb515863e57db92eda68c90ebe"
    },
    "src/frontend/components/context/aliancaMenusEditar.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): registra os itens de Editar nos mapas de contextMenus/menuClick; o bundle e um so, entao roda tambem na janela de saida",
        sha: "1829f6bd2d0415869316a915b3ed7f41776010f3c558221015070b2d1dd1c5aa"
    },
    "src/frontend/utils/aliancaDividir.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): assina dividirAberto, activeShow e tela no topo do modulo; o bundle e um so, entao roda tambem na janela de saida",
        sha: "1a2a5b37e7fedff1daec114862560cd60e9e7bb5d390491411cf5e6d70eda29d"
    },
    "src/frontend/utils/aliancaSirvoChat.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): assina sirvoChatSom e sirvoChatOperador no topo do modulo; o bundle e um so, entao roda tambem na janela de saida",
        sha: "e0bee5a1c6e9e71231bbe71f672745f7eb6b0a3fd160f28333bb5e3c31d764d7"
    },
    "src/frontend/utils/aliancaSirvoMontar.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): registrarPendenciaSirvo(...) no topo do modulo; o bundle e um so, entao roda tambem na janela de saida",
        sha: "dd02b6e4b43fff36853c6e062d460d98243d91d89bff050107f40754ccc23a51"
    },
    "src/frontend/utils/aliancaTirados.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): assina projects no topo do modulo; o bundle e um so, entao roda tambem na janela de saida",
        sha: "ae0fd5353a73d7bb0e1341c6b2d0d112de447fe5554d5105c80f8dfcb1e2b820"
    },
    "src/frontend/utils/aliancaBlocosEstado.ts": {
        motivo: "efeito de topo (desenho da Onda 3, achado 1): assina blocos no topo do modulo; o bundle e um so, entao roda tambem na janela de saida",
        sha: "6ac10e3d0f0bce7aa02a42213b9b0c17e87feccd90b8e01aa36d3e2a9003ffa3"
    }
}
/**
 * DADOS_TRAVADOS (decisao do André, "aprovo âncora" 28/nov): o que grava os dados da igreja fica travado por sha mesmo fora do fecho
 * (saem dele quando o `import type` deixa de contar). Mudar exige aprovo explicito, como o fecho.
 */
export const DADOS_TRAVADOS = {
    "src/electron/utils/files.ts": {
        motivo: "DADOS_TRAVADOS (aprovo âncora, André 28/nov): leitura e gravacao dos arquivos da igreja (writeFile/writeFileAsync atomicos, cache de shows, Biblias embutidas). Conteudo no sha de 28/nov (as mudancas aprovadas estao no historico de EXCECOES)",
        sha: "31d126d8a16c9cb5939349f0203e43118b21d60796a62f298b6d10bef7945533"
    },
    "src/electron/utils/shows.ts": {
        motivo: "DADOS_TRAVADOS (aprovo âncora, André 28/nov): gravacao dos shows (saveShowFile) e a lista leve (trimShow). Conteudo no sha de 28/nov (as mudancas aprovadas estao no historico de EXCECOES)",
        sha: "9b07addcaa3f228fab91750eb695a515c3f3f2e94b42ea6f6ae2d83b641fdd6f"
    },
    "src/electron/data/backup.ts": {
        motivo: "DADOS_TRAVADOS (aprovo âncora, André 28/nov): backup e restauracao das configuracoes e dados. Conteudo no sha de 28/nov (as mudancas aprovadas estao no historico de EXCECOES)",
        sha: "470fdf98a8c47c8a7d530c5896f5456b7aa9b098e92e340e0b9218af201a7389"
    }
}

export const EXCECOES = {
    "src/frontend/components/edit/values/boxes.ts": {
        motivo: "linha-da-cor (aprovado pelo André 27/nov, Aprovo os quatro): a cor do texto saiu da linha da familia e ganhou linha propria com rotulo; nonTextboxTextStyle acha textFit e color pela chave (setBoxInputValue), nao pela posicao. Nenhum valor gravado ou desenho do telao muda",
        sha: "c7076565501af04a06643571b8f1f9e0196a1594d7c713b41c1e1132dcddb4be"
    },
    "src/frontend/components/main/popups/AliancaVarias.svelte": {
        motivo: "teclas-campos (aprovado pelo André 27/nov, Aprovo os quatro): class edit no textarea e nos dois select (espaco e Backspace digitam, nao mexem no telao)",
        sha: "0bcb7cfa9ad63ded68d0087d2d5f2d221bfa542c2ef7526f2d7c52bbc96072fd"
    },
    "src/frontend/utils/aliancaSirvoMaterial.ts": {
        motivo: "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): caminhosVivos inclui showsCache e devolve null se algum store nao puder ser lido; a limpeza nao roda nesse caso (antes o erro era engolido e material em uso podia ir para a Lixeira)",
        sha: "5759fbd867b5cc353a69412870e59babf0fd401e9ace5e22704bf524306bb9dc"
    },
    "src/frontend/utils/aliancaSirvo.ts": {
        motivo: "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): limpo() passa a usar aliancaTextoExterno (mesma regra); roteiro fora do formato (roteiroValido) vira falhaAlta e status caido em vez de TypeError; ligar() arma os timers mesmo se a 1a busca falhar e o ciclo de 60 s tem catch | sirvo-falhas (aprovado pelo André 28/nov, Aprovo todos): falha do ciclo do roteiro e do aviso de mudanca viram falhaAlta (antes so console)",
        sha: "3e12097417240c528eb9ded68f9d8b34a1347410c51ac0885688c0712e3081d8"
    },
    "src/frontend/utils/aliancaSirvoMusicas.ts": {
        motivo: "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): letra, grupo e nome vindos do Sirvo passam por aliancaTextoExterno ao montar o rascunho (o slide e desenhado como HTML); a regra de leitura da letra (slidesDaLetra, espelho do Sirvo) nao muda",
        sha: "f2199415ce53621ebd3a0c1c42292a76e69418a2c09e374ffd1dd7bbb7234742"
    },
    "src/frontend/components/slide/Zoomed.svelte": {
        motivo: "teste 13 (\"aprovo posição-sobra\", André 24/nov): \"Posição quando sobra espaço\" (alignPosition) não tinha efeito. O alignStyle passa a vir DEPOIS do bloco de centro no style, e com classe `alinhado` (align fora de center) a .slide perde a margem automática. Com align center (padrão de todas as saídas) o resultado é o mesmo de antes",
        sha: "e1950c3835d173ec04cc99dd573161bba7b1feaff379cf3cd4b3ea1eeb0113fd"
    },
    "src/frontend/utils/aliancaTela.ts": {
        motivo: "revisao da fatia 2 (achado 2): `tecladoLivre` passa de `tela === mostrar` para `tela !== editar` (o teclado da saida vive nas paginas do menu). Na saida `tela` e sempre `mostrar` (derivada com currentWindow !== null), entao o resultado e o mesmo de antes",
        sha: "fd746e6f21ff4c7fc67a9ab5e9dd1e0bfb405bf5aa9867e9fd2f7a6fa70bdd47"
    },
    "src/frontend/utils/aliancaModo.ts": {
        motivo: "revisao da fatia 2 (achado 2) + fatia 3: `tecladoPodeMexerNaSaida(alvo, tecla)` consulta `tecladoVivo(tela, campoDeTexto, tecla)` (em Editar so o Esc passa) e a marca de tecla em curso nao conta o Esc; na saida a tela e `mostrar` e a funcao devolve true como antes | teclas-campos 2 (aprovado pelo André 28/nov, Aprovo todos): a copia local ehCampoDeTexto sai; usa ehCampoDeDigitar (a regra unica, ja no fecho)",
        sha: "6fd4dbb93ec535fe9abd338788448f68fba0c82e6128c3ae0f800eba4cdd2dc4"
    },
    "src/frontend/utils/aliancaBibliotecaEstado.ts": {
        motivo: "revisao da fatia 2 (achado 2.1): so zera a biblioteca ao chegar em Mostrar vindo de Editar; assinante da `tela` so montado pela janela principal (iniciarEstadoDaBiblioteca nao roda na saida)",
        sha: "cd5ff071b766caf8aa58acb27731a66a6ff64d3fe5860e7eb422816363d0f116"
    },
    "src/frontend/utils/aliancaBibliotecaLogica.ts": {
        motivo: "revisao da fatia 2 (achado 2.1): acrescenta a funcao pura `chegadaZeraBiblioteca`; nada existente muda",
        sha: "10ec435d1bdc5038f1ea231691ed4210e0d1551528d59f6cb85e6f97a69f2dbd"
    },
    "src/electron/index.ts": {
        motivo: "fatia 4 (decisao 8 do Andre, aprovada 18/nov): so `createMain` (janela principal) troca `frame/autoHideMenuBar` por `titleBarStyle: hidden` + `titleBarOverlay`, e `setGlobalMenu` zera o menu no Windows tambem em dev. A criacao da janela de saida nao muda",
        sha: "bf96cef8c00bec3e925bd74935e159bba906200eb46851c534480c123b640616"
    },
    "src/types/IPC/Main.ts": {
        motivo: "fatia 4 (aprovada 18/nov): tipo do canal novo `TOGGLE_DEVTOOLS`; so acrescenta | Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): READ_BIBLES_FOLDER devolve embutida/legado por Biblia | cabine-5 (aprovado pelo André 19/nov, \"aprovo 1, 2B e 3\"): tipo do canal novo ALIANCA_LIXEIRA; so acrescenta",
        sha: "e194d4d53011ca5a4c6e90084551ff62d4b2115f014c4245b54b65085e0d7117"
    },
    "src/frontend/components/context/contextMenus.ts": {
        motivo: "fatia 4 (aprovada 18/nov): apaga os layouts `file/edit/view/help` da barra de menus que saiu (MenuBar.svelte apagado); nenhum outro layout muda. cabine-6 (aprovado pelo André 25/nov, \"aprovo estilo-menus\"): output_preview perde change_style/edit_style (o estilo virou resultado de Tela + Visual) | ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): item novo alianca_ajuste (\"Ajuste na tela\", submenu LOAD_alianca_ajuste); nenhum layout existente muda (o media_card novo mora em aliancaMenusBibliotecaLayouts)",
        sha: "3e9a01000f429bac612389b74e81961af88c2e275ea336d95f8bc689e6a215bb"
    },
    "src/frontend/utils/common.ts": {
        motivo: "fatia 4 (aprovada 18/nov): apaga a constante `MENU_BAR_HEIGHT` (sem mais usos); nada mais muda",
        sha: "e40aca15f3713ae101ff0475ca64d173adda3db2db857eed917a796282330746"
    },
    "src/frontend/components/main/popups/Initialize.svelte": {
        motivo: "fatia 4 (aprovada 18/nov): tira o paragrafo de dicas do FreeShow do primeiro uso; o popup so abre na janela principal",
        sha: "d8ea6859563eb19ea94aa9c71de9cf7fc102fd02aa84e1eadf98cdd815b3c31c"
    },
    "src/frontend/components/helpers/output.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): ponto unico do desvio em setOutput; recusa o que nao e letra; expiracao de sobreposicao em semDesvio. Modo desligado: identico. + \"aprovo caixa-da-letra\" (André 24/nov): mergeWithTemplate poe a letra na 1a caixa LIVRE do modelo (ordemDaLetra: livre > forma > ligada) e as caixas que sobram guardam a camada do modelo; modelo cuja 1a caixa e livre: identico; Biblia: identico | corte C2 (aprovo corte, André 28/nov): resolverFim passa a vir de aliancaMidiaNaSaidaLogica (mesma funcao, so muda o caminho)",
        sha: "96f7e68fff8d6b49548d4e4080152112de5a4df27f7b4f8b23e63f61cb971cd8"
    },
    "src/frontend/components/helpers/OutputHelper.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): setas leem a posicao do retorno no modo; automacao roda na janela propria. Modo desligado: identico | biblia-setas (aprovado pelo André 27/nov, \"Aprovo as duas\"): com a Biblia no ar (slide temp), advanceOutputs nao avanca a musica aberta; dispara o evento alianca:biblia-seta e quem anda o versiculo e a Biblia (janela principal). Sem Biblia no ar: identico | biblia-so-retorno (aprovado pelo André 27/nov, Aprovo os quatro): a guarda da Biblia no advanceOutputs olha saidaDeLeitura(id), a mesma saida que o avanco le (no modo so retorno, o retorno)",
        sha: "ce84e4812d43f4ff65f2c27cfb7d07581ccb9a77613176e3652db53321f47e76"
    },
    "src/frontend/components/helpers/showActions.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): updateOut/checkActionTrigger retornam cedo no modo; playPdf recusa antes de limpar o fundo. Modo desligado: identico | corte C3 (aprovo corte, André 28/nov): marcarConferidoSeFicar por gancho (reserva: nada)",
        sha: "b43c83d1ecf25c923f530ab157e95669c9e84a96c5fa38cf1e1b081c238af0e0"
    },
    "src/frontend/components/output/clear.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): limpezas parciais de sobreposicao/efeito fora do desvio. Modo desligado: identico",
        sha: "ff53361a099d57d8b6bd20c5b0c9bbabc41e4e72669940efe991b4b96bd18855"
    },
    "src/frontend/components/actions/apiHelper.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): API/celular nao limpa o telao antes de enviar no modo; repetir/mudo em semDesvio; audio recusado no modo. Modo desligado: identico",
        sha: "ee4ba33f1e44e552cc1dddc3ad87a26ff35796ef6ab5395cedebf86f4a54fb78"
    },
    "src/frontend/components/context/menuClick.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): midia nao limpa o telao antes de enviar no modo. Modo desligado: identico | ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): acao nova alianca_ajuste (grava o fit proprio pelo ajusteProprio, so fora de Mostrar); nenhuma acao existente muda | ajuste-foto (aprovado pelo André 27/nov, \"Aprovo as duas\"): alianca_ajuste grava o fit proprio tambem em fotos (antes so video) | corte C3 (aprovo corte, André 28/nov): copiaSemSirvo por gancho (reserva: a copia como esta)",
        sha: "32eb3383a1e544cef91bd173738134d71d2049c985599c5ac85b465ab7f71080"
    },
    "src/frontend/utils/shortcuts.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): togglePlayingMedia recusa no modo (Espaco/seta nao mexem no video do telao); playFolder herda a janela de automacao. Modo desligado: identico | teclas-campos (aprovado pelo André 27/nov, Aprovo os quatro): a tecla fica com o campo pela regra unica ehCampoDeDigitar (input de texto, textarea, select, contenteditable, .edit), nao so pela classe edit no elemento em foco",
        sha: "48e89f278302b9fc235080a6eb92a6320ebaa91e967cb7af78971bf6d86f4007"
    },
    "src/frontend/components/media/video/videoPlayer.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): fim de video de pasta abre iniciarAutomacao() em try/finally; com o modo desligado devolve null e nada muda | cabine-5 (aprovado pelo André 19/nov, \"aprovo 1, 2B e 3\"): arquivo que nao existe (locateMediaFile null) mostra aviso (newToast) antes do return false que ja existia; o que toca nao muda | cabine-6 D25 (aprovado pelo André 22/nov, \"aprovo transporte\"): pausa suave: campo `rampa` no estado enviado as saidas (multiplica a velocidade durante a curva de 0,7 s), `sincronizarAgora()` empurra o estado a cada passo, e o volume nao e reposto enquanto a rampa corre. Sem pausa suave `rampa` e undefined e nada muda",
        sha: "c6968e50a7987273f751c7e44e7389a3be088692e1c28576df3e449d3a083fc3"
    },
    "src/frontend/components/timeline/ShowTimeline.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): linha do tempo move o telao como automacao (iniciarAutomacao em try/finally); modo desligado: identico",
        sha: "3025cd53ccf5f3b4e5d5c230214fc6862a3af1fe4b124ca19573fefb3e367b9c"
    },
    "src/frontend/components/timeline/TimelinePlayback.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): video da linha do tempo move o telao como automacao (iniciarAutomacao em try/finally); modo desligado: identico",
        sha: "fb5b607e4f98f7623a7b710cc3199d22477e8dcd29933acdbec6544c2401b3c2"
    },
    "src/frontend/components/stage/Stagebox.svelte": {
        motivo: "rodada da cabine (A4/A5, aprovada pelo André 18/nov): item 'saida atual' sem fonte explicita mostra o conteudo da saida em vez de desenhar o proprio retorno dentro dele (recursao no modo so retorno). Com fonte explicita: identico | cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): o item \"saida atual\" mostra a captura ao vivo da janela da saida (AliancaCaptura) em vez de decodificar o video de novo; quando mira a propria janela (so retorno) continua com <Output mirror> | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): dentro da previa desenhada da janela principal (previaSemVideo) o item saida atual vira quadro fixo, sem captura 1080p; na janela de saida nada muda",
        sha: "946159f4d35ada6627845032df80c6d37be96ea8389e018b76a7c70cca7b99ee"
    },
    "src/frontend/components/slide/Textbox.svelte": {
        motivo: "rodada da cabine (A4/A5, aprovada pelo André 18/nov): autosize de PALCO nao mede nem usa cache com caixa escondida/0x0 (cache envenenado a 800 px). Slides do telao nao passam pela guarda",
        sha: "5a4637063f642fbf9a6fc4b2e6f86d9bd791d0b77a0fb7432241d42971b3b48f"
    },
    "src/frontend/utils/bibliasEmbutidas.ts": {
        motivo: "Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): registra cada .fsb embutida sem duplicar NVI/ARA, corrige registro antigo e alerta alto quando falta arquivo; so roda na janela principal (updateSyncedSettings)",
        sha: "9a11d8d01cf6312e4639768b765c5904ecb88c9c161e8428f1d97ce5fb29a824"
    },
    "src/frontend/audio/audioFading.ts": {
        motivo: "cabine-6 D11 (aprovado pelo André 22/nov, \"aprovo Fading\"): regra \"nada volta sozinho\": audio derrubado pelo video pausa de verdade (AudioPlayer.pause) e fadeinAllPlayingAudio nao religa mais. So a janela principal toca audio; a saida nao chama estas funcoes",
        sha: "45bb774c8372658b97a61ba7f8d2c307a223a106bb368f9295c898a9e318484b"
    },
    "src/electron/output/helpers/OutputLifecycle.ts": {
        motivo: "cabine-6 1a (aprovado pelo André 22/nov, \"aprovo resize\"): o handler de `resize` da janela de saida tinha a condicao invertida (veio assim do FreeShow 1.6.5): com mover desligado, todo resize feito pelo Windows (LED perde/volta sinal, DPI) gravava os limites. Agora espelha o `move`: so grava quando o operador esta movendo. Nada do que a saida desenha muda | cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): liga o vigia de queda/travamento das saidas (aliancaVigiaSaida: render-process-gone, unresponsive e batimento de 1 s; recarrega a janela e avisa alto na principal) e cria a janela opaca (`transparent: !!output.transparent`) para renderer morto nunca mostrar a area de trabalho",
        sha: "6a44a17bfd6d784424f205ae8a84aa7d8a6a0188b0074a382dafa612c3c43541"
    },
    "src/frontend/components/media/Video.svelte": {
        motivo: "cabine-6 D25 (aprovado pelo André 22/nov, \"aprovo transporte\"): a velocidade alvo do sync passa a ser `targetPlaybackRate * (data.rampa ?? 1)`, para cada saida desacelerar junto com o relogio na pausa suave. Sem pausa suave `rampa` e undefined e o resultado e o mesmo de antes",
        sha: "462281eb6952cbe9beb8c96354cf347bbc030dd4e87a6804ba3627a279383177"
    },
    "src/frontend/components/output/layers/Media.svelte": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): com o contexto previaSemVideo (so a previa desenhada da janela principal liga) o video vira miniatura parada (AliancaMiniaturaVideo); na janela de saida o contexto nunca existe e o ramo e o mesmo de antes",
        sha: "3550c45e1f197549a567f0c2ee85b0305918cbbc8812ffe187bd2befacd74b6d"
    },
    "src/frontend/components/slide/views/MediaItem.svelte": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): mesma regra para video dentro do slide: miniatura parada so na previa desenhada da janela principal; na saida o ramo original fica igual",
        sha: "af0ba9c1200de72bba4738b4008dd0503b3a312346f2e5d580182148e40dca0b"
    },
    "src/electron/output/helpers/OutputVisibility.ts": {
        motivo: "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): a saida presa ao MONITOR. `resolveOutputBounds` consulta o registro da saida (aliancaMonitorSaida): screen = monitor inteiro, aliancaMonitor = tamanho proprio dentro do monitor; monitor ausente nao move (antes caia calado nas coordenadas soltas e a janela ia para o monitor que o Windows pos no lugar). `toggleOutput` com o monitor ausente esconde a janela, mantem a saida ligada e avisa (vale com force). Config antiga (sem screen e sem aliancaMonitor) segue o caminho de sempre. Nada do que a saida desenha muda",
        sha: "96205aa9f9e300eaaf976148d4025163a126745c5e611bb1fd0d14ba56dce600"
    },
    "src/frontend/IPC/responsesMain.ts": {
        motivo: "cabine-6 (aprovado pelo André 25/nov, \"aprovo selecionar-tela\"): ToMain.ALERT ignora \"error.display\" (a janela que bloqueia quando o telao nao liga); o aviso de saida fora do ar no pe ja diz qual saida caiu. Uma linha; nada do que a saida desenha muda",
        sha: "c7f10aaf51d9abe6c4523a584e83082c3ea94f075849954398a240fdc1ad778d"
    },
    "src/frontend/components/main/popups/TemplateInfo.svelte": {
        motivo: "cabine-6 (aprovado pelo André 25/nov, \"aprovo estilo-menus\"): so textos do popup de informacoes do modelo (fala em Visual; o botao diz \"Abrir o Visual\"); a acao do botao e a mesma",
        sha: "543fde66a7b0a4d2a8e62b163ec3bce171b97bdb807c27567ccfefb462e72687"
    },
    "src/frontend/components/drawer/pages/TemplateSlide.svelte": {
        motivo: "editor-telao (aprovado pelo André 25/nov, \"aprovo editor-telao\"): a proporcao do desenho do modelo passa a vir de saidaDoEditor($outputs) (a tela principal da coluna No ar) em vez da primeira saida ativa em ordem alfabetica. So o editor de modelo, a lista de modelos e o popup de escolher modelo desenham este componente; a janela de saida nao o monta | papeis-saida (aprovado pelo André 25/nov, \"aprovo papeis-saida\"): a proporcao passa a escolha de Telas (saidaDoEditor($outputs, $special?.aliancaSaidaPrincipal)); a janela de saida nao monta este componente",
        sha: "e8964c8e6e7de8b9f3d099ba8aeb8d4ba31ec29774e22f55adebdaf2f2c74e30"
    },
    "src/frontend/components/helpers/media.ts": {
        motivo: "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): getMediaStyle aplica o ajuste da PASTA da midia (ajusteDaPasta) antes do ajuste proprio (fit), que continua vencendo; sem pasta pedindo, vale o fit do estilo como antes. Na janela de saida o fit ja chega resolvido no fundo que a janela principal mandou (as etiquetas podem nao existir ali) | corte C2 (aprovo corte, André 28/nov): ajusteDaPasta e camadaNaHora passam a vir de aliancaMidiaNaSaidaLogica (mesmas funcoes, so muda o caminho)",
        sha: "ebc647135626e975d37ad9fcdaa708148da3c74a312c3a28c5dc0904da819d54"
    },
    "src/frontend/utils/aliancaPastasMidia.ts": {
        motivo: "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): ajusteProprio aceita fit (o \"Ajuste na tela\" do botao direito); temAjuste e \"Voltar todas pra pasta\" contam/soltam o fit. So a janela principal chama",
        sha: "9ff98ca1652e439f49c54691909dbb296d0d3e8cd3758162c1f5ecb7b518f7fe"
    },
    "src/frontend/utils/aliancaPastasMidiaLogica.ts": {
        motivo: "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): funcao pura nova ajusteDaPasta (+ AJUSTES); MidiaDaPasta ganha fit; CAMPOS_DO_AJUSTE ganha fit (o Ctrl+Z desfaz o ajuste proprio). Nada existente muda de comportamento | corte C2 (aprovo corte, André 28/nov): a parte que a saida usa (pastaDaMidia, ajuste, camada, fim, audio) foi para aliancaMidiaNaSaidaLogica, sem mudar o corpo; aqui fica reexportada",
        sha: "f2708c157f03100267b324dfc10a2ce288ffc7675d341f1752d6ecc70568978f"
    },
    "src/types/Show.ts": {
        motivo: "ajuste-pasta (aprovado pelo André 25/nov, \"aprovo ajuste-pasta\"): so tipos: AliancaPasta.ajuste opcional e o tipo AjusteMidia",
        sha: "3dec292a0b5102fef26664ec30bb2d167e2c6371e4ebf3ab096e2be1ee20f050"
    },
    "src/frontend/components/edit/editbox/Editbox.svelte": {
        motivo: "editor-caixas (aprovado pelo André 25/nov, \"aprovo editor-caixas\"): o editor desenha, grava (Snaplines) e posiciona (autoPosition) as caixas pela tela principal (saidaDoEditor), a mesma do quadro do editor; antes era a 1a saida em ordem alfabetica (NDI 16:9) e o telao 896x320 recebia caixas achatadas. So roda no editor da janela principal; na janela de saida nada muda",
        sha: "cb258b1d4e406b59b78a018178efdc343d8574b87dcf7afbf4ec35348bc4465d"
    },
    "src/frontend/components/system/Snaplines.svelte": {
        motivo: "editor-caixas (aprovado pelo André 25/nov, \"aprovo editor-caixas\"): o editor desenha, grava (Snaplines) e posiciona (autoPosition) as caixas pela tela principal (saidaDoEditor), a mesma do quadro do editor; antes era a 1a saida em ordem alfabetica (NDI 16:9) e o telao 896x320 recebia caixas achatadas. So roda no editor da janela principal; na janela de saida nada muda",
        sha: "3593427ac823bfd34889429c790b66c43e92103e45bed00ff8bc115ef793d2eb"
    },
    "src/frontend/components/edit/scripts/autoPosition.ts": {
        motivo: "editor-caixas (aprovado pelo André 25/nov, \"aprovo editor-caixas\"): o editor desenha, grava (Snaplines) e posiciona (autoPosition) as caixas pela tela principal (saidaDoEditor), a mesma do quadro do editor; antes era a 1a saida em ordem alfabetica (NDI 16:9) e o telao 896x320 recebia caixas achatadas. So roda no editor da janela principal; na janela de saida nada muda",
        sha: "cd9f3e374d1a8fc5678d8d9024e6f3d207b11ec7f75b4b6782264934383fb9a4"
    },
    "src/frontend/components/main/popups/AliancaLetra.svelte": {
        motivo: "letra-da-web (aprovado pelo André 26/nov, \"Aprovo os dois\"): o botao discreto \"Mais opcoes\" da Nova musica virou \"Buscar <nome> na internet\" (abre o Novo Show ja buscando). So na janela principal | Nova musica (aprovado pelo André 26/nov, \"Aprovo\"): Nome, Cantor, letra e \"a cada N\" com class \"edit\" (espaco e Backspace digitam em vez de avancar slide / apagar)",
        sha: "5cd0b69959005405da1b78ada71f7a1599905d2ffe336792d0cd4a5a27b8f9cf"
    },
    "src/frontend/utils/aliancaSirvoMontar.ts": {
        motivo: "sirvo-falhas (aprovado pelo André 28/nov, Aprovo todos): a trava anti-laco e as falhas de montar/material/rascunho/agendar/aplicar viram falhaAlta (antes so console). Nenhuma decisao muda",
        sha: "dd02b6e4b43fff36853c6e062d460d98243d91d89bff050107f40754ccc23a51"
    },
    "src/frontend/utils/aliancaVarias.ts": {
        motivo: "sirvo-falhas (aprovado pelo André 28/nov, Aprovo todos): o 'depois do item aberto' so usa o indice do activeShow se ele aponta para este culto (id na posicao); senao entra no fim",
        sha: "cfd2add444931231be0825e32ac15a2ce8ee78797a16443fec8e9207dea55889"
    },
    "src/frontend/App.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): a raiz da pagina (index.html -> main.ts -> App.svelte), vigiada desde a Onda 3. Mudou desde a ancora nas fatias ja aprovadas: AliancaTela no lugar de MenuBar/StatusIndicator/QuickSearch, AliancaSpotlight, iniciarSegueTeclado; os imports estao classificados em APP_ENTRA/PODAS e o ramo da saida ({#if output}<MainOutput/>, ContextMenu, TooltipManager) e o mesmo",
        sha: "2f67f1d4ae35e99803a475d04c55173fb95ed5a13d839886750142135f849ad7"
    },
    "src/frontend/components/context/ContextMenu.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): o menu de contexto, montado pelo App nas duas janelas (na saida o menu so tem 'close'). Mudou nas fatias 3/6 do leiaute v2: os itens de Editar e da biblioteca vao para acaoDeEditar/acaoDaBiblioteca antes do menuClick, e o estilo Luz com fallback para as cores antigas",
        sha: "08141f91d320d4cb25a7c721020f432444937a03b9d989c0b6f480ae5d805fab"
    },
    "src/frontend/components/context/ContextItem.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): item do menu de contexto (via ContextMenu): titulo do menu, regras de habilitar dos itens novos (alianca_*) e estilo Luz com fallback; os itens do FreeShow seguem iguais",
        sha: "9a8146c258fb2d96e572b50161cdceed52ca1dae39bd5a882c82cc4fd1ead9ee"
    },
    "src/frontend/components/context/loadItems.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): carrega itens dinamicos do menu de contexto (via ContextMenu): importa aliancaMenusEditar/aliancaMenusBiblioteca para registrar os itens novos (efeito de topo) e saidasDoMenu para o 'Mandar so para'. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "7e8d2e0d986e309affa885f0cc3764ae7da312d249e1b01df77c0cab78e9d578"
    },
    "public/global.css": {
        motivo: "css-base (aprovado pelo André 28/nov, Aprovo todos): o bloco LUZ saiu para public/luz.css (so a janela principal o carrega, por utils/aliancaTema.ts); o que fica sao as 256 primeiras linhas do global.css da ancora, byte a byte",
        sha: "bdecaca5b7181ffeb1799614a5cc3f795b0bb99f1ed3e0b1936febb66b4c13c2"
    },
    "src/frontend/utils/aliancaTema.ts": {
        motivo: "css-base (aprovado pelo André 28/nov, Aprovo todos): a pele Luz saiu do global.css para public/luz.css; aplicarTemaAlianca poe o <link> dela logo depois do global.css, so na janela principal (iniciarTemaAlianca ja saia cedo em toda outra janela), com falhaAlta se nao carregar",
        sha: "9d41ac70dd9cc8a893e31e7e77336e40c6d230510b1caa4638f14918a1daf3f7"
    },
    "src/frontend/components/main/AliancaTela.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): a casca da janela principal (o App a monta em {:else if $loaded}); mudou nas fatias do leiaute v2 ja aprovadas. Esta em PODAS: o arquivo e vigiado, os imports dele nao (a saida nunca o monta)",
        sha: "24d787fb8ad32d5357a1778adbd8aced380b32e3f4b66c4e6ab1f46decf94764"
    },
    "src/frontend/components/main/Popup.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): os popups da janela principal (o App os monta em {:else if $loaded}); mudou nas fatias ja aprovadas (popups novos da Alianca). Esta em PODAS: o arquivo e vigiado, os imports dele nao (a saida nunca o monta)",
        sha: "bcdf49694a4062456181c578b07193a0cb14a4089c8300ffc3c47ee81a1e8b09"
    },
    "src/frontend/components/main/ProfileSelector.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): a escolha de perfil da janela principal (o App a monta em {:else if $loaded}); mudou nas fatias ja aprovadas. Esta em PODAS: o arquivo e vigiado, os imports dele nao (a saida nunca o monta)",
        sha: "8f3647d6f1b14be91ba641252bc6936de587434f5ae2d3080b276a5e04abefff"
    },
    "src/frontend/components/main/Toast.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): os avisos da janela principal (o App os monta em {:else if $loaded}); mudou nas fatias ja aprovadas. Esta em PODAS: o arquivo e vigiado, os imports dele nao (a saida nunca o monta)",
        sha: "9d47ab11cb543d103b522c2fbba996e631739f3412ad9062f7ca0ff82fe0e1c8"
    },
    "src/frontend/utils/startup.ts": {
        motivo: "corte C1 (aprovo corte, André 28/nov): os 9 imports de modulos do AliancaShow viram UM import de utils/aliancaPrincipal.ts (podado), na mesma ordem; nenhuma chamada muda | corte C3 (aprovo corte, André 28/nov): registrarGanchosDaPrincipal() e a primeira linha do startupMain (so a janela principal)",
        sha: "043e116e1910f5f20aee1fb816af9ff6bfa663433d6492200c693835df059e12"
    },
    "src/frontend/audio/audioPlayer.ts": {
        motivo: "corte C2 (aprovo corte, André 28/nov): audioRepete passa a vir de aliancaMidiaNaSaidaLogica (mesma funcao, so muda o caminho)",
        sha: "944765bd40efe9e7a04180932c789ef3c3028ad53f9783ed3f22b87a2f1012b2"
    },
    "src/frontend/components/helpers/history.ts": {
        motivo: "corte C2 (aprovo corte, André 28/nov): durante passa a vir de aliancaDesfazendoLogica (mesma funcao, so muda o caminho)",
        sha: "9c01e251dc2aca99ad97cb749f42a51320b9505871997385dbc220eb5bdd35f5"
    },
    "src/frontend/utils/aliancaTiradosLogica.ts": {
        motivo: "corte C2 (aprovo corte, André 28/nov): durante/desfazendoAgora foram para aliancaDesfazendoLogica, sem mudar o corpo; aqui ficam reexportadas",
        sha: "43059314e414d37e5f00f9f704733bcdb82c3b28073149f22357a593f0293d94"
    },
    "src/frontend/components/helpers/clipboard.ts": {
        motivo: "corte C3 (aprovo corte, André 28/nov): naoSaiDoProjeto, registrarRemocaoDeMusicasSirvo, registrarTirados e copiaSemSirvo por gancho (aliancaGanchos), com a reserva do FreeShow; a janela principal registra as mesmas funcoes",
        sha: "43ee1b63861a8d6ce1a057da69f0fa8e4e7cae7bf48dee367280903b5be78575"
    },
    "src/frontend/components/main/popups/Color.svelte": {
        motivo: "corte C3 (aprovo corte, André 28/nov): cabecalhoTrancado por gancho (reserva: nao trancado, como o FreeShow)",
        sha: "5866cff9a55ec1ccca2fcbc8b043804af2aa60d8898ef7f586d353d70ad7f532"
    },
    "src/frontend/components/helpers/dropActions.ts": {
        motivo: "corte C3 (aprovo corte, André 28/nov): cabecalhoTrancado por gancho (reserva: nao trancado, como o FreeShow)",
        sha: "ef6ee019c22a4ce11cd4b1c3a60b43ce5f4dc4479b2ce7204f7e76d233c53101"
    }
}

/**
 * arquivos que ENTRARAM no fecho de imports da saida depois da ancora (arquivo novo, ou um que ja existia e passou a ser importado por alguem do fecho).
 * Todo arquivo de fecho(HEAD) menos fecho(ancora) tem de estar aqui. `sha` = SHA-256 do conteudo no HEAD com CRLF trocado por LF.
 */
export const NOVOS_NO_FECHO = {
    "src/frontend/utils/aliancaCampoDeTexto.ts": {
        motivo: "teclas-campos (aprovado pelo André 27/nov, Aprovo os quatro): arquivo novo, puro e sem imports: ehCampoDeDigitar, a regra unica de quando a tecla e do campo; com testes. Entra no fecho via shortcuts.ts",
        sha: "9f657f588d1a1186ac6ba54cc22265b412e409af05b0a2c58cbb6a0ecd5bb246"
    },
    "src/frontend/utils/aliancaSirvoValidacao.ts": {
        motivo: "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): arquivo novo, puro e sem imports: roteiroValido (id, rev numerico, blocos); com testes. Entra no fecho via aliancaSirvo",
        sha: "f1dff9c0b02aea80f48c9e3f73a674caaa522b0d2e84b84d14d870c42e742769"
    },
    "src/frontend/utils/aliancaTextoExterno.ts": {
        motivo: "seguranca-sirvo (aprovado pelo André 27/nov, Aprovo os quatro): arquivo novo, puro e sem imports: textoExternoParaSlide (entidades para & < > e chaves) e textoExternoSimples (troca visual, sem HTML nem chaves); com testes. Entra no fecho via aliancaSirvo/aliancaSirvoMusicas",
        sha: "a10c6b8fe64cd7b4e378f1c36bfa83f10b31687eb3ad9043ebd973d9f22a5932"
    },
    "src/frontend/utils/aliancaTecladoLogica.ts": {
        motivo: "revisao da fatia 2 (achado 2) + fatia 3: funcao pura `tecladoVivo(tela, campo, tecla)`, importada por aliancaModo.ts; em `mostrar` devolve true (o terceiro argumento so muda o ramo `editar`, que a saida nunca tem)",
        sha: "ef3200817fe6961538c62f2b685672b5395f8ce47575c20731a9d2e2f27fb057"
    },
    "src/frontend/utils/aliancaSoRetorno.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): arquivo novo: estado do modo, ponto de desvio, janela de automacao, recusarNoModo; output.ts o importa",
        sha: "277556209cdaed9a0daf779564f94d3dec590e84ee305558b9b04d7c857f7221"
    },
    "src/frontend/utils/aliancaSoRetornoLogica.ts": {
        motivo: "fatia 8b (so retorno, aprovada pelo André 18/nov): arquivo novo: parte pura (aceitaNoModo, oQueRecusou, motivoDaRecusa) | papeis-saida (aprovado pelo André 25/nov, \"aprovo papeis-saida\"): so o texto do motivo \"nenhum monitor de retorno ligado\" aponta para Configuracoes > Telas (a pagina \"Telas e monitor de retorno\" saiu do menu)",
        sha: "8ee76eec07399accd061f19f1099f029c4a1235e0bc7320e51df321b1fc09070"
    },
    "src/frontend/utils/bibliasEmbutidasLogica.ts": {
        motivo: "Biblias embutidas (aprovado pelo André 19/nov; revisao bancada/revisao-biblias-fecho.md): logica pura do registro (sem efeito colateral); entra no fecho via bibliasEmbutidas.ts",
        sha: "63db7ef3fe23133f6e4f21f83dd4fa34fc857399291413469ca970c5c7cff2d5"
    },
    "src/frontend/components/output/AliancaCaptura.svelte": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): captura ao vivo da janela de uma saida (getUserMedia desktop pelo id da janela), com selo de estado; na saida so e usada pelo Stagebox \"saida atual\" | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): na janela de saida a falha da captura tambem vai a janela principal",
        sha: "03ade016d71488a3d26f966a438c5927dd3fcca37bbe33a00650c5a3fe7d6072"
    },
    "src/frontend/utils/aliancaCaptura.ts": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): pede a fonte de captura da janela por id de saida (canal ALIANCA_FONTE_SAIDA) e gerencia as trilhas | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): avisarFalhaNaPrincipal (manda a falha da janela de saida pelo canal novo)",
        sha: "efda4d709f8b9c254bc1414e4853cb86d4907ff9abb36ef05604618e6f599e0b"
    },
    "src/frontend/utils/aliancaCapturaLogica.ts": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): logica pura da captura (estado da saida -> captura, quadro parado ou selo; espelhoDeSiMesmo) | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): motivo 'fora' (vence 'caida'), texto 'fora do ar · nao recria mais sozinho'",
        sha: "5062a755d2f975148a550df51a982e19845433cda01706df09d32f8d19661ae8"
    },
    "src/types/aliancaSaidaCanais.ts": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): tipos do canal ALIANCA_FONTE_SAIDA e do aviso de queda; so acrescenta | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): FonteSaida.fora; canal e tipo ALIANCA_FALHA_NA_SAIDA",
        sha: "af93a72e08ee365908069f93a313c9cce1339b1bd98872abe2079bfc477148c4"
    },
    "src/electron/output/aliancaVigiaSaida.ts": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): vigia de queda/travamento das janelas de saida (processo principal); recarrega e avisa a principal | saida-falhas (aprovado pelo André 28/nov, Aprovo todos): guarda as saidas 'fora' (o vigia desistiu) e responde fora na fonte; repassa ALIANCA_FALHA_NA_SAIDA da janela de saida para a principal",
        sha: "41349ce4f29cc83100a5115ad432b2524ec907b95ed729a737540dcd9602a3f6"
    },
    "src/electron/output/aliancaVigiaLogica.ts": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): logica pura do vigia (quedas deduplicadas; 3 em 60 s = fora do ar)",
        sha: "5103b1c1a0ea40a7a70ddbdf39f96ca9e61e32da84064fae488a4ad8c69c4028"
    },
    "src/frontend/utils/aliancaPreviaSemVideo.ts": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): contexto Svelte que so a previa desenhada da janela principal liga; na janela de saida devolve sempre false",
        sha: "ad0f56cf34132b44df395a414642ecbc71122c4589199a556fc9d0597b93aad4"
    },
    "src/frontend/components/media/AliancaMiniaturaVideo.svelte": {
        motivo: "cabine-6 fatia A (aprovado pelo André 22/nov, \"aprovo previas\"): miniatura parada do video (mesmo encaixe), usada so com previaSemVideo ligado",
        sha: "04922194a3ab7c1baca3ccf0e3934775d3f9b3d3640e0c560945ef655c4da25a"
    },
    "src/electron/output/aliancaMonitorSaida.ts": {
        motivo: "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): arquivo novo (processo principal): registro por saida, estado DESCONECTADO, escutadores de monitor e o canal com a janela principal",
        sha: "9d5834bc58a84d6807ca8d5e5daa1587603bd652355389c9f46d1df94538efc0"
    },
    "src/electron/output/aliancaMonitorLogica.ts": {
        motivo: "cabine-6 (aprovado pelo André 23/nov no PC da igreja, \"aprovo monitor-desconectado\"): arquivo novo: logica pura (destinoDaSaida, monitorDaJanela), com testes",
        sha: "d39857da5afd882fd52bafe273752d011d08385f0ea25c277a1d3d1b95c8512f"
    },
    "src/frontend/utils/aliancaSaidaDoEditorLogica.ts": {
        motivo: "editor-telao (aprovado pelo André 25/nov, \"aprovo editor-telao\"): arquivo novo: funcao pura saidaDoEditor (qual saida da a proporcao do editor), com testes; entra no fecho via TemplateSlide.svelte | papeis-saida (aprovado pelo André 25/nov, \"aprovo papeis-saida\"): vira a regra unica telaPrincipal (escolhida em Telas, senao a primeira de slides com janela, retorno nunca); sem imports (aliancaTransporteLogica saiu do fecho)",
        sha: "aff3963c079dae19ad65f09fb575d6e86a05667f9ffe52000da68ea3cef82844"
    },
    "src/frontend/utils/aliancaSegueTeclado.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): iniciarSegueTeclado(), chamado no topo do App nas duas janelas: tecla de avanco que poe no ar slide de show fechado abre o show em Mostrar; na saida o teclado retorna cedo",
        sha: "64099c8d1703fbb1252387591a5af9c6a203ea602322f517553196a80dce00be"
    },
    "src/frontend/components/context/aliancaMenusEditar.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): registro dos itens de Editar do menu de contexto (efeito de topo), via ContextMenu/loadItems; so a janela principal abre esses menus. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "1829f6bd2d0415869316a915b3ed7f41776010f3c558221015070b2d1dd1c5aa"
    },
    "src/frontend/components/context/aliancaMenusBiblioteca.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): registro do botao direito da biblioteca e do roteiro (efeito de topo), via ContextMenu/loadItems; so a janela principal abre esses menus. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "d8f651c51cf5b3b937ff55b439fa0540800fdecb515863e57db92eda68c90ebe"
    },
    "src/frontend/utils/aliancaEditarAcoes.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): acoes do menu de Editar (Mandar pro ar, Mandar so para), via loadItems/aliancaMenusEditar; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "0af4da909c0841e7c4a7070e007992945314e44364bb890de7ae70a72656c081"
    },
    "src/frontend/utils/aliancaEditarSaidas.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura de quais saidas o 'Mandar so para' lista, via loadItems/ContextItem. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "8c471b796816ad3552da119bed3c159ff426962ce4371b15b3f0ab7baa3b233f"
    },
    "src/frontend/utils/aliancaBiblioteca.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): acoes da biblioteca (abrir show, historico), via aliancaMenusBiblioteca; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "f7e1181a5ea01015f010b989060dfdd77de0b647a919df0cce2a9db68f32a042"
    },
    "src/frontend/utils/aliancaGavetaToque.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): regra do clique na biblioteca (seleciona; vai ao ar pelo play), via aliancaMenusBiblioteca; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "a7d95572819f2bdc2d16ad26e075cab91c31a8d965d96666de9f1dba0cb07d11"
    },
    "src/frontend/utils/aliancaMenusBibliotecaLogica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura do botao direito da biblioteca e do roteiro, via aliancaMenusBiblioteca. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "2a2939353c37c693c77a518185295bcaf776722ec0d098f69dbd5fa17d9645b3"
    },
    "src/frontend/utils/aliancaRoteiroClique.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): clique num item do roteiro, via aliancaMenusBiblioteca; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "ae073628ed242af1d9f85cf9cb618e7a86b8df69fe559ff8f6e3021387b5618e"
    },
    "src/frontend/utils/aliancaTocarNoAr.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): botao play da linha da biblioteca, via aliancaMenusBiblioteca; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "bdb072221b5fd061a1195b7a1b9c093b0aa2c10292178dcf605bc5a2671a8132"
    },
    "src/frontend/utils/aliancaBibliotecaMidia.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): biblioteca de midia (stores, IPC, historico), via aliancaMenusBiblioteca; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "dde2e12bdf40d586bc9e3d1b01555a5134935c57fae48cb2b5ac7a61bcc61720"
    },
    "src/frontend/utils/aliancaDestrutivoLogica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura de 'Tirar da biblioteca'/'Apagar do computador', via aliancaMenusBiblioteca. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "76ce012a2c5a474a4f0ed2006cb8c9f15bb52b3950f5552b1a91d8f7cbe4ded9"
    },
    "src/frontend/utils/aliancaPortaRoteiro.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): a porta unica do '+ roteiro', via aliancaMenusBiblioteca; so a janela principal. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "b7dcf5568ae94d8417b01194db7b934878aafc445531ad4971709c83460d77ad"
    },
    "src/frontend/components/context/aliancaMenusBibliotecaLayouts.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): dados dos layouts novos do botao direito da biblioteca, via aliancaMenusBiblioteca. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "cd309774314dd3175eaa634cfd4148d37e7b2f0c051dbd9224d1efd7f2971d84"
    },
    "src/frontend/utils/aliancaEditarLogica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura de Editar (leiaute v2), via aliancaEditarAcoes. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "ace6ae465d5ac877a468e985e2cd5b70fe7717fcc8f3d1cbcb69680b19d2b74e"
    },
    "src/frontend/utils/aliancaRefotografar.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): 'mandar de novo' so para algumas saidas, via aliancaEditarAcoes; so a janela principal chama. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "b49014469158a4be545fa841af326e8352cf77f8d52a4216905423e6eca6a004"
    },
    "src/frontend/utils/aliancaConfigRascunho.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): foto das configuracoes e 'Descartar', via o fecho do startup; so a pagina de Configuracoes (janela principal) usa. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "e83ba732c209eedf5fd4948d152e31692eb39f699bb8bd155a6d52371c8c8faf"
    },
    "src/frontend/utils/aliancaBibliotecaMidiaLogica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura da biblioteca de midia, via aliancaBibliotecaMidia. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "0606f6e0b4d37f35688daf2794ef20ebe17992af1807330bceacab6a825c20b6"
    },
    "src/frontend/utils/aliancaDica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): texto de fora dentro de uma dica (data-title), via o fecho da biblioteca; puro.",
        sha: "8b774d63e979b710c30df273cd8bb77d48d4f1dc068730535d57fb87897cf6bb"
    },
    "src/frontend/utils/aliancaPortaRoteiroLogica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura da porta unica do '+ roteiro', via aliancaPortaRoteiro. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "db799b2b467a3fee267bfdbc439dc45bb49346c9d0c4d8be4d7ef7db027480d9"
    },
    "src/frontend/utils/aliancaConfigRascunhoLogica.ts": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): conta pura do 'N alteracoes nao salvas', via aliancaConfigRascunho. Temporaria: sai com os cortes C1-C6 da Onda 3 (aprovo corte)",
        sha: "ecf8c4d0bd458ecd5e85be6ffffdd62c602b9db28f59d7e7724731be861f551d"
    },
    "src/frontend/components/main/AliancaSpotlight.svelte": {
        motivo: "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): a busca rapida da janela principal (o App a monta em {:else if $loaded}). Esta em PODAS: o arquivo e vigiado, os imports dele nao (a saida nunca o monta)",
        sha: "4822e4b0def98396c3ce33ce35b05f08974e05df02117472208bd5d3e02875c8"
    },
    "src/frontend/utils/aliancaPrincipal.ts": {
        motivo: "corte C1 (aprovo corte, André 28/nov): arquivo novo, so reexporta (na ordem antiga do startup.ts) o que o startupMain liga; podado na ancora | corte C3 (aprovo corte, André 28/nov): registrarGanchosDaPrincipal registra as funcoes reais dos ganchos do C3",
        sha: "d2e6f641da236b7cec5bf02b6d986bf756e7afbd0883897280a6e81449479a1d"
    },
    "src/frontend/utils/aliancaMidiaNaSaidaLogica.ts": {
        motivo: "corte C2 (aprovo corte, André 28/nov): arquivo novo, puro: a conta de pasta de midia que a saida usa, movida de aliancaPastasMidiaLogica sem mudar o corpo",
        sha: "723839fa4c75dd67a09895220f389207b59793d9d38e00411b9821ca3d15655f"
    },
    "src/frontend/utils/aliancaDesfazendoLogica.ts": {
        motivo: "corte C2 (aprovo corte, André 28/nov): arquivo novo, puro: a marca do Ctrl+Z (durante/desfazendoAgora), movida de aliancaTiradosLogica sem mudar o corpo",
        sha: "39ca9cebec4656a556cf7eed77cd040a9cc2f635b131195c68a964a5bb080f3a"
    },
    "src/frontend/utils/aliancaGanchos.ts": {
        motivo: "corte C3 (aprovo corte, André 28/nov): arquivo novo: o registro de ganchos. So import type dos modulos do AliancaShow (nenhuma aresta no fecho) e falhaAlta; gancho sem registro avisa alto e roda a reserva do FreeShow",
        sha: "1b0b866c6719f99a057a7cd79fc23916b48f07ffda926d4cc0e3764e115b1ce1"
    }
}

export const SHA_EXCECOES = "a1e5616dfa0ab69baf3ebf6f345ec51ae52374ceaf6c0317d6cc9800abca2472"
export const SHA_NOVOS = "bf56b2a315afca33082d9ef0f0494109f6d11888cf93c40e240522e1c9c27b80"
export const SHA_TRAVADOS = "6ef2c3540ea574625538d6cc02e33af904603444e41d7b916a9b39e4f285eccb"
export const SHA_RAIZES = "72f5aeadda28939a8f645fc2713ffa1004e8ffb9439c76234fb52c48fb7e0715"
const shaJson = (v) => createHash("sha256").update(JSON.stringify(v), "utf8").digest("hex")
export const shaDasExcecoes = () => shaJson(EXCECOES)
export const shaDosNovos = () => shaJson(NOVOS_NO_FECHO)
export const shaDasTravas = () => shaJson({ TOPO_FORA_DO_FECHO, DADOS_TRAVADOS })
export const shaDasRaizes = () => shaJson({ APP_ENTRA, PODAS, RAIZES_TRAVADAS, FORA_POR_DECISAO })
/** SHA-256 do texto com CRLF trocado por LF (o checkout do Windows nao pode mudar o sha) */
export const shaDoTexto = (txt) => createHash("sha256").update(String(txt).replace(/\r\n/g, "\n"), "utf8").digest("hex")

// ---------------------------------------------------------------- conteudo

const BINARIOS = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|ico|icns|webp|mp4|webm|mp3|wav|fsb)$/i
// as duas formas da linha de entrada do index.html (scripts/preBuild.js: devScriptPath / prodHTMLPaths)
const SCRIPT_DEV = '<script type="module" src="/src/frontend/main.ts"></script>'
const SCRIPT_PROD = '<script type="module" crossorigin src="./build/bundle.js"></script><link rel="stylesheet" href="./build/bundle.css">'
export const MARCA_SCRIPT = "<!-- ANCORA: script de entrada (main.ts no dev, build/bundle.js no build) -->"
/** o index.html com a linha de entrada trocada por uma marca: o build que a reescreve nao muda o sha */
export const normalizarIndexHtml = (txt) => String(txt).replace(/\r\n/g, "\n").split(SCRIPT_PROD).join(MARCA_SCRIPT).split(SCRIPT_DEV).join(MARCA_SCRIPT)

/** sha do conteudo como a ancora o compara: binario cru; texto com CRLF -> LF; index.html normalizado */
export function shaDoConteudo(caminho, buf) {
    if (buf == null) return null
    if (BINARIOS.test(caminho)) return createHash("sha256").update(buf).digest("hex")
    const txt = Buffer.isBuffer(buf) ? buf.toString("utf8") : String(buf)
    return caminho === INDEX_HTML ? shaDoTexto(normalizarIndexHtml(txt)) : shaDoTexto(txt)
}
const texto = (buf) => (buf == null ? null : Buffer.isBuffer(buf) ? buf.toString("utf8") : String(buf))

// ---------------------------------------------------------------- leitores (git ou disco)

const git = (args, opts = {}) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...opts })

/** le varios arquivos de um ref de uma vez (git cat-file --batch). So BLOB conta: pasta (tree) = inexistente. { caminho: Buffer|null } */
export function lerLoteBuf(ref, caminhos, cwd) {
    const saida = {}
    if (!caminhos.length) return saida
    const buf = execFileSync("git", ["cat-file", "--batch"], { cwd, input: caminhos.map((c) => `${ref}:${c}`).join("\n") + "\n", maxBuffer: 1024 * 1024 * 1024 })
    let p = 0
    for (const c of caminhos) {
        const fim = buf.indexOf(10, p)
        const cab = buf.toString("utf8", p, fim)
        p = fim + 1
        const partes = cab.split(" ")
        if (partes.length !== 3) {
            saida[c] = null // "<obj> missing" / "ambiguous"
            continue
        }
        const tam = Number(partes[2])
        saida[c] = partes[1] === "blob" ? buf.subarray(p, p + tam) : null
        p += tam + 1
    }
    return saida
}
/** compatibilidade: o mesmo lote em texto */
export function lerLote(ref, caminhos) {
    const b = lerLoteBuf(ref, caminhos)
    return Object.fromEntries(Object.entries(b).map(([c, v]) => [c, texto(v)]))
}

/** leitor de um commit: lerVarios(cs) -> { c: Buffer|null }; listar(pasta) -> caminhos */
export function leitorDoRef(ref, cwd) {
    const cache = new Map()
    return {
        nome: ref,
        lerVarios(cs) {
            const falta = [...new Set(cs)].filter((c) => !cache.has(c))
            for (const [c, b] of Object.entries(lerLoteBuf(ref, falta, cwd))) cache.set(c, b)
            return Object.fromEntries(cs.map((c) => [c, cache.get(c)]))
        },
        listar: (pasta) => git(["ls-tree", "-r", "--name-only", ref, "--", pasta], { cwd }).split("\n").filter(Boolean)
    }
}

/** leitor da arvore de trabalho (o disco), com a caixa exata das letras (o NTFS nao diferencia, o git e o bundle sim) */
export function leitorDaArvore(raiz) {
    const dirs = new Map()
    const nomesDe = (d) => {
        if (!dirs.has(d)) {
            try {
                dirs.set(d, new Set(readdirSync(join(raiz, d))))
            } catch {
                dirs.set(d, null)
            }
        }
        return dirs.get(d)
    }
    const ehArquivo = (c) => {
        const partes = c.split("/")
        for (let i = 0; i < partes.length; i++) {
            const nomes = nomesDe(partes.slice(0, i).join("/") || ".")
            if (!nomes || !nomes.has(partes[i])) return false
        }
        try {
            return statSync(join(raiz, c)).isFile()
        } catch {
            return false
        }
    }
    const ler = (c) => (ehArquivo(c) ? readFileSync(join(raiz, c)) : null)
    const listar = (pasta) => {
        const out = []
        const andar = (d) => {
            for (const n of nomesDe(d) || []) {
                const c = `${d}/${n}`
                if (ehArquivo(c)) out.push(c)
                else if (nomesDe(c)) andar(c)
            }
        }
        andar(pasta)
        return out.sort()
    }
    return { nome: "arvore", lerVarios: (cs) => Object.fromEntries(cs.map((c) => [c, ler(c)])), listar }
}

// ---------------------------------------------------------------- parser

// import/export ... from "x", import("x"), require("x"). A clausula nao atravessa outro import/export (sem `;` no estilo do repo, um
// `export type A = {...}` seguido de `export { b } from "c"` nao pode virar um match so).
const CLAUSULA = String.raw`(?:(?!\b(?:import|export)\b)[^'";])*?`
const RE_IMPORT = new RegExp(String.raw`(?<![\w$.])(?:import\s+(?:${CLAUSULA}\s+from\s+)?|import\s*\(\s*|export\s+${CLAUSULA}\s+from\s+|require\s*\(\s*)(["'])([^"'\n]+)\1`, "g")
const SO_TIPO = /^(?:import|export)\s+type\s+(?!from\s)/
const RE_URL_CSS = /url\(\s*(["']?)([^"')]+)\1\s*\)/g

/** especificadores que rodam (ignora `import type` / `export type`) */
export function importsDe(txt) {
    const out = []
    for (const m of String(txt).matchAll(RE_IMPORT)) if (!SO_TIPO.test(m[0])) out.push(m[2])
    return out
}

const GUARDAS = [
    [/(?<![\w$.])import\s*\(\s*(?!["'\s])/, "import() com caminho calculado (a ancora nao consegue seguir)"],
    [/(?<![\w$.])require\s*\(\s*(?!["'\s])/, "require() com caminho calculado (a ancora nao consegue seguir)"],
    [/import\.meta\.glob/, "import.meta.glob (traz arquivos sem import visivel)"],
    [/new\s+URL\s*\([^)]*import\.meta\.url/, "new URL(..., import.meta.url) (traz arquivo sem import visivel)"],
    [/new\s+(?:Shared)?Worker\s*\(/, "new Worker( (codigo carregado sem import visivel)"]
]
/** erros de guarda de um arquivo do fecho. `pacotes`: nomes que um import sem ./ pode usar (dependencias, node:, electron) */
export function guardasDe(caminho, txt, pacotes) {
    const erros = []
    const t = semComentarios(txt)
    for (const [re, o] of GUARDAS) if (re.test(t)) erros.push(`${caminho}: ${o}`)
    if (/\.(css|svelte)$/.test(caminho) && /@import\b/.test(t)) erros.push(`${caminho}: @import de CSS (traz CSS sem import visivel)`)
    for (const e of importsDe(t)) {
        if (e.includes("?")) erros.push(`${caminho}: import com sufixo de consulta "${e}" (?url/?worker/?raw trazem arquivo de outro jeito)`)
        else if (!e.startsWith(".") && pacotes && !pacoteConhecido(e, pacotes)) erros.push(`${caminho}: import "${e}" nao e relativo nem pacote do package.json (alias ou caminho absoluto: a ancora nao segue)`)
    }
    return erros
}
/**
 * para as GUARDAS (seguir imports continua conservador, com comentario e tudo): tira a linha que comeca com //, o bloco /* *\/ que comeca
 * no inicio da linha e o <!-- -->. Um "image/*" dentro de string nao abre comentario (so conta no inicio da linha). Comentario no fim de
 * uma linha de codigo fica: pode dar falso positivo, nunca esconde codigo.
 */
export const semComentarios = (txt) =>
    String(txt)
        .replace(/\r\n/g, "\n")
        .replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, "")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/^[ \t]*\/\/.*$/gm, "")
const pacoteConhecido = (e, pacotes) => {
    if (e.startsWith("node:")) return true
    const nome = e.startsWith("@") ? e.split("/").slice(0, 2).join("/") : e.split("/")[0]
    return pacotes.has(nome)
}
/** os pacotes que um import sem ./ pode citar, a partir do texto do package.json */
export function pacotesDe(pkgTxt) {
    const p = new Set(["electron", ...builtinModules])
    try {
        const j = JSON.parse(pkgTxt)
        for (const k of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) for (const n of Object.keys(j[k] || {})) p.add(n)
    } catch {}
    return p
}

const candidatos = (deArquivo, alvo) => {
    const base = posix.normalize(posix.join(posix.dirname(deArquivo), alvo))
    return [base, base + ".ts", base + ".js", base + ".svelte", base + "/index.ts", base + "/index.js"]
}
const casa = (padrao, c) => (padrao.endsWith("/**") ? c.startsWith(padrao.slice(0, -2)) : c === padrao)
export const foraPorDecisao = (c, fora = FORA_POR_DECISAO) => Object.keys(fora).some((p) => casa(p, c))

/** resolve um import relativo para um arquivo (blob) que existe; devolve caminho ou null */
export function resolver(deArquivo, alvo, existe) {
    if (!alvo.startsWith(".")) return null
    for (const c of candidatos(deArquivo, alvo)) if (existe(c)) return c
    return null
}

/**
 * fecho de imports a partir das entradas, lendo em lote por nivel. lerVarios(cs) -> { c: Buffer|string|null }.
 * opcoes: pacotes (liga as guardas); podas (caminhos cujos imports nao sao seguidos: o arquivo entra, os filhos nao);
 * filtro(deArquivo, especificador, caminhoResolvido) -> true segue / false nao segue / string = erro (e nao segue); fora.
 * Devolve { arquivos, erros, podados (as podas alcancadas), resolvidos: { arquivo: [caminhos que ele importa] } }.
 */
export function fecharImports(entradas, lerVarios, { pacotes = null, podas = {}, filtro = null, fora = FORA_POR_DECISAO } = {}) {
    const cache = {}
    const ler = (cs) => {
        const falta = cs.filter((c) => !(c in cache))
        if (falta.length) Object.assign(cache, lerVarios(falta))
    }
    const vistos = new Set()
    const podados = new Set()
    const resolvidos = {}
    const erros = []
    let nivel = entradas
    while (nivel.length) {
        ler(nivel)
        const pares = []
        for (const f of nivel) {
            if (vistos.has(f) || cache[f] == null) continue
            vistos.add(f)
            const t = texto(cache[f])
            if (pacotes) erros.push(...guardasDe(f, t, pacotes))
            if (f in podas) {
                podados.add(f) // o arquivo fica vigiado; os imports dele nao sao seguidos
                continue
            }
            for (const e of importsDe(t)) if (e.startsWith(".")) pares.push([f, e, candidatos(f, e)])
        }
        ler(pares.flatMap((p) => p[2]))
        const proximos = new Set()
        for (const [f, e, cs] of pares) {
            const r = cs.find((c) => cache[c] != null)
            if (!r) continue
            ;(resolvidos[f] ||= []).push(r)
            const ok = filtro ? filtro(f, e, r) : true
            if (typeof ok === "string") erros.push(ok)
            if (ok === true && !vistos.has(r) && !foraPorDecisao(r, fora)) proximos.add(r)
        }
        nivel = [...proximos]
    }
    return { arquivos: vistos, erros, podados, resolvidos }
}

/** compatibilidade (guardas de vitest): fecho a partir de uma entrada com leitor(caminho) => texto | null. Sem guardas */
export function fecho(entrada, leitor) {
    return fecharImports([entrada], (cs) => Object.fromEntries(cs.map((c) => [c, leitor(c)]))).arquivos
}
/** compatibilidade: o mesmo fecho, lendo de um commit (so blobs) */
export function fechoDoRef(entrada, ref) {
    return fecharImports([entrada], leitorDoRef(ref).lerVarios).arquivos
}

/** confere o index.html: so pode carregar o script de entrada e o global.css. Devolve erros */
export function guardasDoIndex(txt) {
    const n = normalizarIndexHtml(txt).replace(/<!--[\s\S]*?-->/g, (m) => (m === MARCA_SCRIPT ? m : ""))
    const erros = []
    if (!n.includes(MARCA_SCRIPT)) erros.push(`${INDEX_HTML}: a linha de entrada (main.ts / build/bundle.js) nao esta la`)
    const scripts = [...n.matchAll(/<script\b[^>]*>/gi)]
    if (scripts.length) erros.push(`${INDEX_HTML}: carrega outro script alem da entrada: ${scripts.map((m) => m[0]).join(" ")}`)
    const links = [...n.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((l) => !/rel=["']?preload/i.test(l))
    const css = links.filter((l) => /href=["']\.\/global\.css["']/.test(l))
    if (css.length !== 1 || links.length !== 1) erros.push(`${INDEX_HTML}: so pode carregar ./global.css (achei: ${links.join(" ") || "nada"})`)
    return erros
}

/**
 * o conjunto VIGIADO de um leitor (ancora ou atual): { arquivos: Set, erros: [] (guardas e classificacao do App), conteudo: { c: Buffer|null } }.
 * `listaDoApp`: true = cobra que todo import do App esteja em APP_ENTRA ou PODAS (no atual; na ancora so poda o que nao entra).
 */
export function calcularVigiado(leitor, { appEntra = APP_ENTRA, podas = PODAS, raizes = RAIZES_TRAVADAS, fora = FORA_POR_DECISAO, cobrarApp = true } = {}) {
    const arquivos = new Set()
    const erros = []
    const base = leitor.lerVarios([INDEX_HTML, GLOBAL_CSS, "package.json"])
    const pacotes = pacotesDe(texto(base["package.json"]) || "{}")
    // 1. index.html -> global.css (+ fontes) -> main.ts
    if (base[INDEX_HTML] == null) erros.push(`${INDEX_HTML} nao existe`)
    else erros.push(...guardasDoIndex(texto(base[INDEX_HTML])))
    if (base[GLOBAL_CSS] != null) {
        const css = texto(base[GLOBAL_CSS])
        if (/@import\b/.test(css)) erros.push(`${GLOBAL_CSS}: @import de CSS (a janela de saida carregaria outro arquivo; o global.css nao importa nada)`)
        const urls = [...css.matchAll(RE_URL_CSS)].map((m) => m[2]).filter((u) => u.startsWith("."))
        const res = urls.map((u) => posix.normalize(posix.join("public", u)))
        const lidos = leitor.lerVarios(res)
        for (const r of res) if (lidos[r] != null && !foraPorDecisao(r, fora)) arquivos.add(r)
    }
    const filtro = (f, e, c) => {
        if (f !== APP) return true
        if (appEntra.includes(c) || c in podas) return true
        return cobrarApp ? `${APP}: import "${e}" (${c}) sem classificacao: ponha em APP_ENTRA (roda na saida) ou PODAS (so a janela principal monta)` : false
    }
    const r = fecharImports([MAIN_TS], leitor.lerVarios, { pacotes, podas, filtro, fora })
    if (!r.arquivos.has(APP)) erros.push(`${MAIN_TS} nao chega ao ${APP}: as raizes mudaram`)
    for (const f of r.arquivos) arquivos.add(f)
    erros.push(...r.erros)
    // 2. raizes travadas (sem seguir imports)
    for (const p of raizes) {
        const cs = p.endsWith("/**") ? leitor.listar(p.slice(0, -3)).filter((c) => !/\.test\.[jt]s$/.test(c)) : [p]
        const lidos = leitor.lerVarios(cs)
        for (const c of cs) if (lidos[c] != null) arquivos.add(c)
    }
    return { arquivos, erros, frontend: r.arquivos.size, podados: r.podados, importsDoApp: r.resolvidos[APP] || [] }
}

/** entradas de APP_ENTRA que o App (ancora e atual) nao importa mais: a lista sobra (reprova) */
export function sobrasDoApp(importsDoApp, appEntra = APP_ENTRA) {
    const usados = new Set(importsDoApp.flat())
    return appEntra.filter((c) => !usados.has(c)).map((c) => `${APP}: "${c}" esta em APP_ENTRA mas o App (ancora e atual) nao o importa mais: tire da lista`)
}
/** PODAS que nenhum fecho (ancora nem atual) alcanca: nada a podar (aviso, nao erro: o corte pode ainda nao ter entrado) */
export const podasSemEfeito = (podadosLista, podas = PODAS) => Object.keys(podas).filter((c) => !podadosLista.some((s) => s.has(c)))

// ---------------------------------------------------------------- juiz

/**
 * diagnostico completo. vigiadoAncora/vigiadoAtual: Set; shaAncora(c)/shaAtual(c): sha do conteudo ou null (nao existe).
 * Devolve { erros: [strings], por: { EXCECOES, NOVOS_NO_FECHO }, tirar: { EXCECOES, NOVOS_NO_FECHO } } (por/tirar: { caminho: sha }).
 */
export function diagnosticar({ vigiadoAncora, vigiadoAtual = null, shaAncora = () => null, shaAtual = () => null, guardas = [], excecoes = EXCECOES, novos = NOVOS_NO_FECHO, topo = TOPO_FORA_DO_FECHO, dados = DADOS_TRAVADOS, shaExcecoes = SHA_EXCECOES, shaNovos = SHA_NOVOS, shaTravados = SHA_TRAVADOS, shaRaizes = SHA_RAIZES }) {
    const erros = [...guardas]
    const por = { EXCECOES: {}, NOVOS_NO_FECHO: {} }
    const tirar = { EXCECOES: {}, NOVOS_NO_FECHO: {} }
    if (!vigiadoAncora.size) erros.push("o conjunto vigiado da ancora veio vazio")
    if (vigiadoAtual && !vigiadoAtual.size) erros.push("o conjunto vigiado atual veio vazio")
    if (excecoes === EXCECOES && shaDasExcecoes() !== shaExcecoes) erros.push(`a lista de excecoes mudou (sha ${shaDasExcecoes()} != ${shaExcecoes}): atualize SHA_EXCECOES junto com o motivo`)
    if (novos === NOVOS_NO_FECHO && shaDosNovos() !== shaNovos) erros.push(`a lista NOVOS_NO_FECHO mudou (sha ${shaDosNovos()} != ${shaNovos}): atualize SHA_NOVOS junto com o motivo`)
    if (topo === TOPO_FORA_DO_FECHO && dados === DADOS_TRAVADOS && shaDasTravas() !== shaTravados) erros.push(`TOPO_FORA_DO_FECHO/DADOS_TRAVADOS mudaram (sha ${shaDasTravas()} != ${shaTravados}): atualize SHA_TRAVADOS junto com o motivo (exige aprovo)`)
    if (shaRaizes !== null && shaDasRaizes() !== shaRaizes) erros.push(`APP_ENTRA/PODAS/RAIZES_TRAVADAS/FORA_POR_DECISAO mudaram (sha ${shaDasRaizes()} != ${shaRaizes}): atualize SHA_RAIZES junto com o motivo`)
    const atualOuApagado = (c) => shaAtual(c) ?? "APAGADO"
    // arquivo do vigiado da ancora com conteudo diferente: exige excecao com o sha atual
    for (const c of vigiadoAncora) {
        const a = shaAtual(c)
        if (a === shaAncora(c)) continue
        const e = excecoes[c]
        if (!e) {
            por.EXCECOES[c] = atualOuApagado(c)
            erros.push(`${c}: arquivo vigiado ${a === null ? "foi APAGADO" : "mudou"} desde a ancora e nao esta na lista de excecoes`)
        } else if (e.sha !== atualOuApagado(c)) erros.push(`${c}: o conteudo mudou (sha ${atualOuApagado(c)}) e EXCECOES guarda ${e.sha}: releia o motivo e atualize o sha`)
    }
    for (const c of Object.keys(excecoes))
        if (!vigiadoAncora.has(c) || shaAtual(c) === shaAncora(c)) {
            tirar.EXCECOES[c] = excecoes[c].sha
            erros.push(`${c}: esta em EXCECOES mas ${vigiadoAncora.has(c) ? "o conteudo voltou a ser o da ancora" : "nao e vigiado na ancora"}: a entrada SOBRA (tire e passe para ancora-historico.json)`)
        }
    // diferenca de conjuntos: tudo que entrou no vigiado precisa de motivo (existisse ou nao na ancora)
    if (vigiadoAtual) {
        for (const n of vigiadoAtual) {
            if (vigiadoAncora.has(n)) continue
            const e = novos[n]
            if (!e) {
                por.NOVOS_NO_FECHO[n] = shaAtual(n)
                erros.push(`${n}: arquivo NOVO no vigiado (nao estava no da ancora) e nao esta em NOVOS_NO_FECHO`)
            } else if (e.sha !== shaAtual(n)) erros.push(`${n}: o conteudo mudou (sha ${shaAtual(n)}) e NOVOS_NO_FECHO guarda ${e.sha}: releia o motivo e atualize o sha`)
        }
        for (const n of Object.keys(novos))
            if (vigiadoAncora.has(n) || !vigiadoAtual.has(n)) {
                tirar.NOVOS_NO_FECHO[n] = novos[n].sha
                erros.push(`${n}: esta em NOVOS_NO_FECHO mas nao e um arquivo que entrou no vigiado: a entrada SOBRA (tire e passe para ancora-historico.json)`)
            }
    }
    // travas absolutas
    for (const [lista, nome] of [
        [topo, "TOPO_FORA_DO_FECHO"],
        [dados, "DADOS_TRAVADOS"]
    ])
        for (const [c, e] of Object.entries(lista)) if (atualOuApagado(c) !== e.sha) erros.push(`${c}: esta em ${nome} com sha ${e.sha} e o conteudo agora e ${atualOuApagado(c)}: mudar exige aprovo explicito (e atualizar o sha)`)
    return { erros, por, tirar }
}
/** so os erros (a forma que os testes usam) */
export const verificar = (args) => diagnosticar(args).erros

// ---------------------------------------------------------------- linha de comando

export const MOTIVO_MECANICO = "entrada mecanica da ancora nova (Onda 3, aprovo âncora, André 28/nov): "

/** roda tudo: { erros, por, tirar, resumo } */
export function rodarAncora({ ancora, ref = null, raiz }) {
    const lAncora = leitorDoRef(ancora, raiz)
    const lAtual = ref ? leitorDoRef(ref, raiz) : leitorDaArvore(raiz)
    const vA = calcularVigiado(lAncora, { cobrarApp: false })
    const vH = calcularVigiado(lAtual)
    const todos = [...new Set([...vA.arquivos, ...vH.arquivos, ...Object.keys(EXCECOES), ...Object.keys(NOVOS_NO_FECHO), ...Object.keys(TOPO_FORA_DO_FECHO), ...Object.keys(DADOS_TRAVADOS)])]
    const cA = lAncora.lerVarios(todos)
    const cH = lAtual.lerVarios(todos)
    const d = diagnosticar({
        vigiadoAncora: vA.arquivos,
        vigiadoAtual: vH.arquivos,
        shaAncora: (c) => shaDoConteudo(c, cA[c] ?? lAncora.lerVarios([c])[c]),
        shaAtual: (c) => shaDoConteudo(c, cH[c] ?? lAtual.lerVarios([c])[c]),
        guardas: [...vH.erros, ...vA.erros.filter((e) => !/sem classificacao/.test(e)).map((e) => "(na ancora) " + e), ...sobrasDoApp([vA.importsDoApp, vH.importsDoApp])]
    })
    const alterados = [...vA.arquivos].filter((c) => shaDoConteudo(c, cA[c]) !== shaDoConteudo(c, cH[c])).length
    const novos = [...vH.arquivos].filter((c) => !vA.arquivos.has(c)).length
    d.resumo = `modo ${ref ? "ref " + ref : "arvore"}; vigiado: ${vA.arquivos.size} na ancora (fecho frontend ${vA.frontend}), ${vH.arquivos.size} no atual (fecho frontend ${vH.frontend}); ${alterados} alterados, todos em EXCECOES; ${novos} novos, todos em NOVOS_NO_FECHO; podas: ${vH.podados.size}; travas: ${Object.keys(TOPO_FORA_DO_FECHO).length} topo + ${Object.keys(DADOS_TRAVADOS).length} dados`
    d.avisos = podasSemEfeito([vA.podados, vH.podados]).map((c) => `PODAS: ${c} nao e alcancado por nenhum fecho (nada a podar ainda)`)
    d.vigiadoAncora = vA.arquivos
    d.vigiadoAtual = vH.arquivos
    return d
}

function imprimirRelatorio(d) {
    const bloco = (titulo, obj) => {
        const ks = Object.keys(obj)
        if (!ks.length) return
        console.log(`\n// ${titulo} (${ks.length})`)
        for (const c of ks) console.log(`    ${JSON.stringify(c)}: {\n        "motivo": ${JSON.stringify(MOTIVO_MECANICO + "<o que e o arquivo>")},\n        "sha": ${JSON.stringify(obj[c])}\n    },`)
    }
    bloco("POR em EXCECOES", d.por.EXCECOES)
    bloco("POR em NOVOS_NO_FECHO", d.por.NOVOS_NO_FECHO)
    const tirar = [...Object.keys(d.tirar.EXCECOES).map((c) => ({ lista: "EXCECOES", caminho: c, ...EXCECOES[c] })), ...Object.keys(d.tirar.NOVOS_NO_FECHO).map((c) => ({ lista: "NOVOS_NO_FECHO", caminho: c, ...NOVOS_NO_FECHO[c] }))]
    if (tirar.length) {
        console.log(`\n// TIRAR (${tirar.length}): apague das listas e acrescente ao array de scripts/prova-culto/ancora-historico.json:`)
        for (const t of tirar) console.log(JSON.stringify({ ...t, saiu: "<data e por que saiu>" }, null, 4) + ",")
    }
    const outros = d.erros.filter((e) => !/nao esta na lista de excecoes|nao esta em NOVOS_NO_FECHO|a entrada SOBRA/.test(e))
    if (outros.length) {
        console.log(`\n// OUTROS ERROS (${outros.length}):`)
        for (const e of outros) console.log("//   - " + e)
    }
    if (!d.erros.length) console.log("ANCORA --relatorio: nada a por nem a tirar")
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const aqui = dirname(fileURLToPath(import.meta.url))
    const args = process.argv.slice(2)
    const iRef = args.indexOf("--ref")
    const ref = iRef >= 0 ? args[iRef + 1] : null
    const relatorio = args.includes("--relatorio")
    const posicional = args.filter((a, i) => !a.startsWith("--") && !(iRef >= 0 && i === iRef + 1))[0]
    const ancora = posicional || readFileSync(join(aqui, "ancora.txt"), "utf8").trim()
    const raiz = git(["rev-parse", "--show-toplevel"], { cwd: aqui }).trim()
    try {
        git(["cat-file", "-e", `${ancora}^{commit}`], { cwd: raiz })
    } catch {
        console.error(`ANCORA: o commit ${ancora} nao existe mais (rebase/squash?). Regrave scripts/prova-culto/ancora.txt com a base real da pilha.`)
        process.exit(1)
    }
    if (ref) {
        try {
            git(["cat-file", "-e", `${ref}^{commit}`], { cwd: raiz })
        } catch {
            console.error(`ANCORA: --ref ${ref} nao e um commit`)
            process.exit(1)
        }
    }
    const d = rodarAncora({ ancora, ref, raiz })
    if (relatorio) {
        imprimirRelatorio(d)
        process.exit(d.erros.length ? 1 : 0)
    }
    if (d.erros.length) {
        console.error(`ANCORA: ${d.erros.length} erro(s) (${d.resumo.split(";")[0]})`)
        for (const e of d.erros) console.error("  - " + e)
        console.error("  (node scripts/prova-culto/ancora.mjs --relatorio imprime as entradas prontas para colar)")
        process.exit(1)
    }
    for (const a of d.avisos) console.log("ANCORA (aviso): " + a)
    console.log(`ANCORA: ok (${d.resumo})`)
}
