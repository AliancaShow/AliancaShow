# Revisor Opus: PROCESSO PRINCIPAL, IPC, INFRA DE TESTE (30 achados; F = fecho)
ALTA
1 ancora.mjs:417-419 so olha o HEAD commitado (diff ancora..HEAD, fecho e sha do HEAD); instalador empacota a arvore de trabalho. Fix: modo --arvore padrao (diff contra a arvore + nao rastreados, sha do disco) + script build:instalador que recusa arvore suja.
2 ancora.mjs:15 ENTRADA = MainOutput.svelte, mas a saida carrega index.html -> main.ts -> App.svelte antes: App.svelte (startup, iniciarMarcaDeTecla, iniciarSegueTeclado, ContextMenu, TooltipManager), public/global.css (+769 linhas) e preload.ts ficam fora. Medido: 365 arquivos so alcancados via App, 233 mudaram desde a ancora sem conferencia. Fix: raiz fixa (index.html, main.ts, App.svelte, global.css, preload.ts, windowOptions.ts) com sha inteiro.
3 ancora.mjs:302,347-355 trata diretorio como arquivo (git show ref:dir devolve tree): fecho real 623 vs 610; faltam 16 (contentProviders/index.ts...), entram 3 pastas. Fix: resolver contra git ls-tree -r (so blobs) + teste.
4 restaurar.sh:12 rm -rf com qualquer FS_PERFIL_DIR; fumacas ligam a qualquer Electron em 9222 sem conferir perfil; algumas apagam. Fix: recusar caminhos sob Documentos\AliancaShow / %APPDATA%\aliancashow; abrir() confere dataPath.
5 files.ts:167-178 writeFile = writeFileSync direto [F]; saveShowFile (shows.ts:156 [F]) grava a cada musica criada: queda de luz trunca .show. material.ts ja faz parcial+rename. Fix: gravarAtomico (tmp, fsync, rename).
MEDIA
6 shows.ts:150-157 [F] saveShowFile sobrescreve sem conferir id (Windows sem diferenciar maiusculas: "saudade" sobrescreve "Saudade.show" de outro id); nome sem basename (\ ou .. grava fora da pasta).
7 shows.ts:166-191 [F] observador da pasta: evento nos 3 s apos gravacao propria descartado; recarga adiada nunca reagendada; erro zera sem close/religar; troca de dataPath continua na pasta velha.
8 files.ts:1264,1343 [F] cache do cantor relido em TODA partida para shows tocados (setShow.ts:73 e historyHelpers.ts:399 reescrevem entrada leve sem artista) [codigo de 27/nov]. Fix: funcao unica de lista leve ou versao do cache.
9 IPC/main.ts:73, request.ts:5 [F] gravador da prova so engancha sendMain/send; aliancaMonitorVigia e aliancaCaptura usam api.send direto (invisivel a regra 2). Fix: aliancaIpc.ts unico.
10 rodar.mjs:122,161,208 retorno de saidaEstavel()/quieto() ignorado.
11 lib.mjs:16 U() cai calado numa segunda instancia do modulo; gravacao sem buffer:true.
12 cdp.mjs:110,117 identificacao frágil das janelas; WebSocket sem prazo/erro.
13 aliancaVigiaSaida.ts:145-166,121-131 [F] 3 s sem batida = travou, forcefullyCrashRenderer 5 s depois: telao lento mas vivo (4K na RX 580) derrubado no culto. Fix: medir; avisar primeiro, derrubar com 15-20 s ou confirmacao.
14 electron/sirvo/sirvo.ts:36 [F] mensagem pro palco divide trava de 500 ms com "avancar".
15 aliancaMonitorSaida.ts:346 vs OutputLifecycle.ts:266 [F] duas rotinas reposicionam janelas por relogio (500 vs 700/1200 ms).
16 ancora.mjs:296 regex inclui import type (puxa processo principal inteiro: aprovos sem efeito como LyricSearch) e ignora alias @/, require, new URL, @import CSS, ?url/?worker.
17 electron-builder.yaml:45-56 instalador sai sem Biblia sem erro se faltar bundled-bibles. Fix: prebuild falha.
18 scripts/preBuild.js reescreve public/index.html e pdf.worker.min.mjs versionados: arvore sempre suja.
19 invariantesLogica.mjs:67 regra 3 passa com hashes undefined.
BAIXA
20 LyricSearch.ts:15-30 [F] fonte que estoura 5 s nao e cancelada (AbortController por fonte) [codigo de 26/nov].
21 responsesMain.ts:561 [F] Lixeira aceita qualquer caminho de midia, inclusive UNC.
22 downloadMedia.ts:334,362 [F] loga URL do Firebase com token (anterior ao fork).
23 IPC/responsesMain.ts:146-149 [F] codigo morto apos return.
24 ancora.mjs:398 excecao de arquivo apagado passa; SHA_EXCECOES recalculavel = so quebra-molas.
25 caminhos de outra maquina como padrao (C:/Users/andre.zagato/..., C:/prova-perfil-telao, C:/t21/...) em t8, t10, t11, t12, sonda-telao, t21-telas-papeis.
26 porta 3000/9222 e sleep 20 fixos.
27 scripts temporarios/POC versionados (sonda-*, t1a-seletor-*, prototipo-painel-largo.css, poc-video-unico/, t7.mjs/t9.mjs).
28 package.json:58 test:layout lista ~40 arquivos a mao.
29 OutputVisibility.ts [F] ligarMonitores religado a cada toggle; (output as any).id.
30 aliancaMonitorSaida.ts:323 [F] ipcMain.on no import.
SEM ACHADO: IPC correlaciona por id; chave do Sirvo no safeStorage; restauracao de backup testada; settings atomico (electron-store); contextIsolation sem mudanca.
ARQUITETURA: (1) fecho por grafo de imports textuais e substituto fragil (mistura renderer/main por import type, nao cobre raiz real, olha HEAD) -> raiz fixa + lista explicita do main que toca saida + modo arvore + portao no build; (2) canais IPC criados fora de Channels.ts para nao tocar o fecho viraram via paralela sem validacao/tipo/gravador -> aliancaIpc.ts; (3) tres estilos de escrita em disco -> gravarAtomico; (4) estado global de modulo no main sem ciclo de vida por saida; (5) infra de teste depende de app unico 3000/9222, caminhos e esperas fixas -> ambiente.mjs que confere porta, perfil, dataPath e arvore limpa.
