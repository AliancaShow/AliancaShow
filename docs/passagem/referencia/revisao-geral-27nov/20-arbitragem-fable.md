# Revisão geral de 27/nov: arbitragem do dev sênior (Fable)

Equipe usada:
- **Varredura (Haiku):** CSS/tokens (`00`) e código morto/vazamentos (`04`).
- **Revisão por área (Opus):** saída (`01`), biblioteca (`02`), roteiro/Sirvo (`03`), editor (`05`), Electron/infra (`06`).
- **Verificação adversarial dos graves (Sonnet):** `10`, `11`, `12`.
- **Arbitragem (Fable):** este arquivo.

## Vereditos que mudaram a gravidade
**Subiram:**
- **S1 (letra, nome e grupo do Sirvo desenhados como HTML):** ALTA, e mais grave do que os revisores classificaram. O CSP do `public/index.html` tem `'unsafe-inline' 'unsafe-eval'`, e o renderer tem `window.api` com IPC que escreve e apaga arquivos. Hoje um `<` legítimo na letra também some.
- **Instalador sem Bíblia** (`electron-builder.yaml`): sobe para a Onda 1.

**Desceram:**
- **O1 (guarda da Bíblia no modo só retorno):** continua ALTA, mas só com o modo ligado.
- **S4 (resposta do Sirvo sem validação):** MÉDIA.
- **Para BAIXA:** O2 (corrida no MediaCard), 01#3, 01#7, 01#9, 01#10, 02#8, 02#9, 03#7, 05#14, D4 e D7 (o D7 ainda assim vale fazer já, por ser a máquina de produção).
- **05#4 (usos do modelo):** metade errada. As variantes `templateScripture_N` já são cobertas; falta só `$groups[id].template`.

**Descartados:**
- **O3 (o vigia derruba o telão lento):** quase refutado.
- **D6 (cantor relido em toda partida):** refutado.

**O que todos deixaram passar:**
1. **CSP frouxa + IPC de arquivo:** é isso que agrava o S1.
2. **Travar `global.css` na âncora:** toda mexida na pele Luz passaria a pedir aprovo. Antes é preciso separar o arquivo em "base que a saída carrega" e "pele Luz da janela principal".
3. **A árvore de trabalho estava suja e a âncora não via.**
4. **Ressalvas nas correções desta sessão** (corrigidas na mesma leva):
   - os passos pendentes da Bíblia não eram zerados quando havia erro;
   - a regex da guarda de `edit` cortava a tag no `=>`;
   - o escopo da guarda era estreito.

## Plano
**Onda 1: antes do próximo culto**

| Item | Fecho | Situação |
|---|---|---|
| Sanear a letra, o nome e o grupo do Sirvo na entrada, com teste | sim | aprovo **segurança-sirvo** |
| `ligar()` do Sirvo com try/catch; corpo nulo com "ok" vira erro alto | sim | aprovo **segurança-sirvo** |
| O1: a guarda da Bíblia lê `saidaDeLeitura`, com teste com o modo ligado | sim | aprovo **bíblia-só-retorno** |
| Regra única de "a tecla é do campo" (`shortcuts.ts:259`) e `edit` no `AliancaVarias` | sim | aprovo **teclas-campos** |
| Commitar, rodar a âncora com a árvore limpa; o prebuild falha sem os `.fsb` | não | feito nesta leva |
| Zerar os passos pendentes das setas quando há erro | não | feito nesta leva |
| `restaurar.sh`/fumaças recusam perfil sob Documentos ou AppData | não | feito nesta leva |

**Onda 2: próxima leva**
- Falhas caladas viram `falhaAlta`: ciclo do Sirvo, trava anti-laço, `mostrarAgoraDoItem`, `bibliaNoRoteiro`, pasta "Do Sirvo" vazia, captura na saída, `caminhosVivos`.
- Gravação atômica (tmp + rename) em `files.ts`; `shows.ts` não sobrescreve arquivo de outro id. Aprovo **dados-atômicos**.
- Conduzir o bloco num módulo só (03#10, 03#11).
- "+ roteiro" numa porta só (02#3).
- Modelos:
  - `usosDoModelo` passa a contar `$groups[].template`;
  - "aplicar modelo" fica numa implementação só;
  - o `window.confirm` vira `JanelaConfirmar`;
  - os ramos mortos de Styles saem.
- Biblioteca:
  - busca com uma fonte só;
  - ação destrutiva só na seleção visível, com confirmação única;
  - `outLocked` é relido depois do await.
- Saída (aprovo **saída-falhas**):
  - estado "fora" no `FonteSaida`;
  - quadro fixo no `Stagebox` dentro da prévia;
  - teste que trava a ordem do D15.
- Guardas:
  - a de tokens passa a valer para os componentes `Alianca*`/`Sirvo*` e proíbe `var(--luz-x, #fallback)`;
  - `invariantesLogica.mjs:67` deixa de passar com `undefined`;
  - `rodar.mjs` passa a usar o retorno de `saidaEstavel()`.
- Limpeza:
  - apagar `SirvoChat.svelte`, `AliancaNovo.svelte`, os mortos fora do fecho e os POC;
  - trocar o `new Function` do `AliancaCampoNumero` por um parser;
  - o `preBuild.js` para de sujar arquivos versionados.

**Onda 3: arquitetura, em ordem**
1. **Corrigir a âncora** (M):
   - ler a árvore de trabalho, não só o HEAD;
   - considerar só blobs (pastas não contam como arquivo);
   - ignorar `import type`;
   - partir das raízes reais: `main.ts`, `App.svelte` e `MainOutput`.

   Antes, separar o `global.css` em base e pele Luz.
2. **Cortar o fecho com um aprovo único** (G):
   - os ganchos do Sirvo rodam só na janela principal;
   - um módulo puro mínimo para `helpers/media`;
   - os mortos do fecho saem.

   É o maior retorno: quase todo aprovo existe por causa dessa cadeia.
3. **Porta única de entrada de dado do Sirvo** (M): valida a forma e entrega texto seguro para cada destino.
4. **Kit de campos Alianca** (G, incremental): já existem Número, Cor e Escolha; faltam Chave, Marcar, Texto e Pastilhas. Um componente por leva, até apagar o bloco C4 do `global.css`.
5. **Serviço único de captura:** só junto com o "vídeo liso" do roadmap.
6. **`aliancaIpc.ts` e um ponto único de prontidão:** depois do item 2.

**Não vale o custo agora:**
- relógio central ou Realtime do Sirvo;
- estado único e tipado da biblioteca e uma lista de mídia própria;
- otimização sem medição;
- mutirão de `any` e de font-size;
- refatoração da política de histórico. Basta a regra escrita e os 3 pontos dela.

## Aprovos
| Aprovo | Arquivos | Mudança |
|---|---|---|
| segurança-sirvo | `aliancaSirvoMusicas.ts`, `aliancaSirvo.ts`, `electron/sirvo/sirvo.ts`, `aliancaSirvoMaterial.ts` | o texto do Sirvo é escapado na entrada; resposta inválida e falha do ciclo viram erro alto; a limpeza aborta quando não sabe o que está em uso |
| teclas-campos | `shortcuts.ts`, `popups/AliancaVarias.svelte` (e `EditTools.svelte`, se estiver no fecho) | uma regra única decide quando a tecla é do campo |
| bíblia-só-retorno | `helpers/OutputHelper.ts` | a guarda da Bíblia lê a saída de leitura |
| dados-atômicos (Onda 2) | `electron/utils/files.ts`, `shows.ts` | grava em tmp e renomeia; não sobrescreve show de outro id |
| saída-falhas (Onda 2) | `aliancaVigiaSaida.ts`, `aliancaCapturaLogica.ts`, `AliancaCaptura.svelte`, `Stagebox.svelte`, `aliancaPastasMidia.ts` | estado "fora" verdadeiro; falha da captura chega à janela principal; prévia sem captura 1080p; apagar só o que está visível |
| âncora + corte do fecho (Onda 3) | `ancora.mjs`, `esperado.json`, `global.css` (separação), `startup.ts`, `history.ts`, `shortcuts.ts`, `helpers/media` | a âncora lê a árvore e as raízes reais; o Sirvo e a biblioteca saem do fecho |

## Saúde do código (palavras do sênior, resumidas)
**O que está bom:**
- lógica pura em `*Logica.ts`, com teste;
- `falhaAlta` e as guardas estáticas;
- o vigia de queda da saída;
- a disciplina do aprovo.

É acima da média para um fork deste tamanho. Nada derruba o culto no caminho comum.

**A dívida perigosa é de fronteira:**
- dado externo entra sem validação e chega a um `{@html}`;
- o fecho é calculado errado e é grande demais, o que empurra remendos para fora dele (CSS com `:has` e `!important`, IPC paralelo, eventos de `window`);
- a coordenação entre janelas depende de relógio (1, 500, 700, 1200 e 6000 ms).

**O que fazer primeiro:**
1. Aprovo "segurança-sirvo"; commitar e rodar a âncora com a árvore limpa antes de qualquer instalador.
2. Depois, corrigir a âncora e cortar o fecho.
