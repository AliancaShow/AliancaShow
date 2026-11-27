# Revisor Opus: ROTEIRO e SIRVO (28 achados; F = fecho). Quase toda a logica do Sirvo e fecho (aliancaSirvo*, aliancaTirados, aliancaVarias, aliancaModo, aliancaTela, shortcuts, electron/sirvo/*) por causa de startup.ts/history.ts/shortcuts.ts.
ALTA
1 aliancaSirvoMusicas.ts:57,284-300,353-373 [F] letra e nome do grupo do Sirvo gravados com saneador que so tira controle; desenhados com {@html} em TextboxLines.svelte:395 e Slide.svelte:296 -> XSS (onerror) na janela principal e no telao; "{x}" vira valor dinamico. Fix: escapar & < > e {} com teste.
2 AliancaBlocoVivo.svelte:118 nome do bloco do Sirvo cru em data-title (Tooltip usa {@html}). Fix: dicaSegura.
3 SeletorDeCulto.svelte:410 (+:366) titulo de culto do Sirvo cru em data-title. Fix: dicaSegura.
4 aliancaSirvo.ts:249-257,333,337,526-536 + electron/sirvo/sirvo.ts:180 [F] resposta do Sirvo nunca validada ({ok:true,dados:null} em corpo nao-JSON); TypeError em publicar() a cada 1 s; ligar() sem await/catch -> timers nunca armados, roteiro/timer/palco mortos com pilula "conectado". Fix: validarRoteiro/validarCultos em Logica com teste; invalido = caido + falhaAlta; try/catch em ligar.
MEDIA
5 aliancaSirvo.ts:308,528 [F] falhas do ciclo so no console; setInterval com promessa rejeitada.
6 aliancaSirvoMontar.ts:376-382 [F] trava anti-laco congela gravacao do projeto calada.
7 aliancaSeletorSirvo.ts:35-55 cada clique em culto "so no Sirvo" cria assinatura de 15 s nao cancelada: pode abrir o projeto A por cima do B.
8 aliancaSirvoCatalogo.ts:89 + electron/sirvo/sirvo.ts:160,171 [F] requestMain espera 15 s, main aceita 30 s: catalogo grande publicado 2x.
9 aliancaTirados.ts:58, aliancaSirvoChat.ts:40,61 [F] subscribe no nivel do modulo roda tambem na janela de saida.
10 AliancaBlocoVivo.svelte vs SirvoConduzir.svelte: conduzir bloco duplicado e divergente (le reativo depois do await); podem aparecer 2 "Encerrar".
11 AliancaBlocoVivo:90, SirvoConduzir:90 ultimoEncerrado.set(null) antes do pedido: Desfazer some se o pedido falha.
12 aliancaRoteiroClique.ts:140,144 "ja aberto" compara so index; swichProjectItem depois do await pode aplicar leiaute de outro item.
13 aliancaSirvoMaterial.ts:88-95 [F] catch {} em caminhosVivos: material em uso pode ir para a Lixeira; showsCache nao entra.
14 aliancaSirvoMaterial.ts:57-69 [F] polling 3 s com catch {}.
15 electron/sirvo/sirvo.ts:155 [F] limite do chat devolve "erro" (nao "ocupado"); catch generico vira "rede".
16 cores/raios soltos e fallbacks var(--luz-x,#...) em AliancaRoteiro, SeletorDeCulto (34), SirvoChat, AliancaChamadas, SirvoAviso. Fix: estender aliancaPeleLuzGuarda.test.ts aos Alianca*/Sirvo* fora do fecho.
17 SirvoChat.svelte (412 linhas) morto, ninguem importa.
18 ehCampoDeTexto em 3 versoes (aliancaModo [F], aliancaSegueTeclado, shortcuts [F] regra .edit) - divergem.
19 aliancaVarias.ts:110-125 [F] "varias musicas" = 2 Ctrl+Z e grava no disco; indice sem conferir projeto.
20 aliancaChamadas.ts:101-108 texto digitado nao escapado vai a sobreposicao {@html}; dado pessoal (nome de crianca, placa) fica na sobreposicao salva no disco.
BAIXA
21 esperas por tempo: shortcuts.ts:86 [F] setTimeout 40 + refreshListBoxes 9999; aliancaChamadas 20 s.
22 aliancaSegueTeclado.ts:104-115 reage a qualquer mudanca de outputs nos 800 ms apos tecla.
23 SeletorDeCulto.svelte:113-131 vs 188-201 reabrir apos fechar por tecla fecha o popover novo.
24 AliancaRoteiro.svelte:68 $: activeProject.set(null) se projects trocado inteiro.
25 AliancaRecados.svelte:41-47 limpando sem try/finally.
26 relogios repetidos (500 ms em 5 componentes, 5 s, 2 s, 1 s) -> store relogio unico.
27 AliancaRoteiro.svelte:205-238 marcacao duplicada; comentarios velhos (AliancaRoteiro:4, SirvoAviso:4).
28 as any em aliancaSirvoMontar, AliancaRoteiro; Resposta.dados:any.
ARQUITETURA: (1) fecho grande demais (610): startup/history/shortcuts puxam todo o Sirvo e electron/sirvo -> um aprovo unico para cortar a cadeia (ganchos do Sirvo so na janela principal, injecao/import dinamico); (2) falta porta unica de entrada de dado do Sirvo (3 saneadores: limpo, texto, dicaSegura) -> aliancaSirvoEntrada com validacao de forma e texto seguro por destino; (3) rede por polling em ritmos misturados -> relogio central / Realtime; (4) conduzir culto em 3 implementacoes -> modulo de acao unico; (5) falhas do caminho ao vivo no console -> falhaAlta/AliancaAvisos.
