# Revisor Opus: SAIDA e motor do telao (32 achados; F = fecho)
ALTA
1 OutputHelper.ts:26 (+:541) [F] guarda da Biblia (slide temp) olha out das saidas ativas (telao), mas getOut le saidaDeLeitura (retorno no modo so-retorno). Modo ligado: seta com versiculo no retorno volta a musica; ou Biblia no telao e seta desvia versiculo para o retorno. Fix: guarda por saida via get(outputs)[saidaDeLeitura(id)].
2 aliancaBibliaSetas.ts:19-34 polling setTimeout(60) ate 3 s; falha calada (false); emCurso descarta teclas. Fix: promessa resolvida no registrar; falhaAlta/aviso no timeout; guardar ultima direcao.
3 aliancaVigiaSaida.ts:79-80 + aliancaCapturaLogica.ts:44 [F] saida que o vigia desistiu de recriar mostra "caiu · recriando" para sempre. Fix: estado "fora" no FonteSaida.
MEDIA
4 AliancaCaptura.svelte:119-125, aliancaCaptura.ts, aliancaVigiaSaida.ts [F] cada previa faz IPC a cada 1,5 s e getUserMedia proprio da mesma janela (ate 3 capturas DWM do mesmo HWND). Fix: servico fonteDaSaida(outputId) com refcount e MediaStream.clone(); estado empurrado pelo main por eventos da BrowserWindow.
5 Stagebox.svelte:396-400 [F] na janela principal, item "saida atual" do retorno monta captura 1080p dentro da previa desenhada (Outras telas desligada/editor de retorno). Fix: em previaSemVideo desenhar quadro fixo.
6 aliancaVisualAplicador.ts:353-362 + listeners.ts:227/247 [F] D15 depende do debounce de OUTPUTS para o estilo chegar antes do slide. Fix: aplicar pendencia antes do setOutput ou mensagem unica; ao menos teste travando a ordem.
7 aliancaVigiaSaida.ts:15-18,181-187 [F] mapas por outputId; closed da janela antiga pode limpar a nova. Fix: chavear por webContents.id.
8 aliancaMonitorSaida.ts:158-161 [F] setTimeout 700/1200 ms para nao brigar com OutputLifecycle (500/1000); sem debounce das rajadas display-metrics-changed. Fix: reavaliacao unica chamada no fim do restoreAllOutputBounds.
9 aliancaSaidasSalvas.ts:78-90 base tirada aos 6 s fixos: mudanca nos primeiros 6 s se perde. Fix: base no loaded/synced_settings.
10 aliancaMonitorVigia.ts, aliancaSaidasSalvas.ts, aliancaVisualAplicador.ts:384, AliancaTelaoPilula.svelte:97 - 4 serializacoes completas de outputs a cada slide. Fix: loja derivada configDasSaidas (sem out/active).
11 AliancaCaptura.svelte:50/90/102 + aliancaFalha.ts [F] falha da captura na janela de saida so vai ao console. Fix: canal para a principal.
12 AliancaNoAr.svelte:36-43 tarja de recusa do so-retorno usa contagem da loja de falhas como canal de evento. Fix: writable proprio de recusas.
13 aliancaSoRetornoLogica.ts (ehEnvio) + clear.ts [F] limpeza reconhecida pela heuristica "dado vazio". Fix: {limpeza:true} explicito no setOutput.
BAIXA
14 AliancaTransporte.svelte:110 setTimeout(20) audio.pause sem guarda (TypeError possivel).
15 output.ts:78 [F] envio descartado calado no modo com retorno sumido.
16 AliancaCaptura.svelte:119/123 [F] conferir duplo ao montar.
17 aliancaVisualAplicador.ts:337-343 polling 500 ms x120 em vez de loaded.
18 COR_DA_CAMADA / COR_AUDIO / COR_VIDEO hex duplicados fora de tokens.
19 valores soltos: AliancaNoAr, AliancaOutrasTelas, AliancaCaptura [F] (var(--x, #fallback) = valor solto disfarcado).
20 mortos so-teste: aliancaTransporteLogica outrasSaidasComVideo/extrasDaFaixa; aliancaSoRetornoLogica [F] descreverRetorno/SUBTITULO_FAIXA.
21 exports sem uso: aliancaMonitorSaida estaDesconectada; saidaDoEditor alias de telaPrincipal [F].
22 tela principal calculada de 2 jeitos (AliancaNoAr saidasDasAbas vs AliancaTransporte telaPrincipal+habilitadas[0]).
23 dependencia falsa em reativo: AliancaOutrasTelas resDe(id,$outputs,$styles) [codigo de 27/nov]; AliancaTelaoPilula lerDesenho.
24 any: OutputVisibility.ts, aliancaSoRetorno.ts, AliancaCaptura [F].
25 parafusos de prova em producao: aliancaMensagemPalcoProva/Vista.
26 aliancaMonitorVigia.ts:60-83 await sem try/catch; escreve apos desligar.
27 listeners nunca desfeitos: aliancaBibliaSetas.ts:41; aliancaVisualAplicador pendencias; AliancaTelaoPilula:176 addEventListener no corpo.
28 timers do Transporte rodam sem necessidade (10 Hz pausado, 1 s sem temporizador).
29 aliancaVigiaSaida.ts:89 [F] setTimeout interno sem rastreio.
30 aliancaMonitorSaida.ts:30 [F] registros nunca podados.
31 Stagebox.svelte:396 [F] "propria janela" = Object.keys($outputs)[0] por convencao.
32 AliancaTransporte.svelte:269 :global(span.meter){height:3px !important}.
ARQUITETURA: (1) captura deveria ser servico por janela, AliancaCaptura so vista; (2) so-retorno espalha desvio por estado global mutavel - intencao explicita no setOutput/advanceOutputs; (3) ordem entre janelas depende de relogio (debounce 1 ms, 700/1200 ms, 6 s, 500x120) - criar ponto de prontidao unico e eventos de "reposicao terminou"; (4) falta loja derivada da configuracao das saidas; (5) Logica.ts bem separados mas com mortos so-teste, varios no fecho - um aprovo unico de remocao.
