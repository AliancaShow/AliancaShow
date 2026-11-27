# Onda 3: desenho de implementação (Fable, 27/nov)

Medido só por leitura, no commit `0c42cba`, contra a âncora `0415549`. Pré-requisito: a Onda 2 commitada e a árvore de trabalho limpa.

## Três achados que mudam o desenho
1. **O pacote de produção é um arquivo só.** O `vite.config.js:24-29` gera um único `bundle.js` (IIFE), carregado por toda janela. Por isso:
   - import dinâmico não tira nada da janela de saída;
   - o topo de cada módulo roda também na saída.

   Há 7 módulos nossos com efeito de topo:
   - `aliancaMenusBiblioteca`;
   - `aliancaMenusEditar`;
   - `aliancaDividir`;
   - `aliancaSirvoChat`;
   - `aliancaSirvoMontar`;
   - `aliancaTirados`;
   - `aliancaBlocosEstado`.
2. **A base do `global.css` não mudou desde a âncora:** é idêntica byte a byte (sha `2f6482bd8557…`, 258 linhas). As +727 linhas novas estão todas dentro do bloco Luz.
3. **A janela de saída só grava stores** (`receivers.ts:210-280`). O `keydown` retorna cedo na saída e o menu de contexto dela tem só "close".

## 1. Âncora corrigida (`scripts/prova-culto/ancora.mjs`)
- **Modo árvore como padrão.** "Alterado" passa a significar conteúdo diferente do da âncora, o que pega o que não foi commitado e o que não é rastreado. Arquivo apagado exige `sha: "APAGADO"`. Fica o modo `--ref HEAD` para CI.
- **Só blobs.** Um import de pasta resolve para o `index.ts` dela. Medido: 607 arquivos no fecho da âncora e 626 no HEAD.
- **Parser:**
  - ignora `import type` e `export type`;
  - segue `{ type A, b }` (conservador);
  - passa a seguir `require(`;
  - guardas reprovam alias, `new URL(import.meta.url)`, `?url`/`?worker`/`?raw`, `import.meta.glob`, `new Worker(` e `@import` de CSS;
  - o `url()` das fontes do `global.css` é seguido.
- **Raízes reais:** `index.html` → `main.ts` → `App.svelte` (classificado por inteiro em duas listas: APP_ENTRA e PODAS).
  - **Travados por sha:** `index.html` (com a linha de script normalizada), a base do `global.css` com as fontes, `preload.ts`, `windowOptions.ts`, `electron/index.ts` e `electron/output/**`.
  - **TOPO_FORA_DO_FECHO:** os 7 módulos com efeito de topo, com sha.
  - **FORA_POR_DECISAO**, declarados: `public/lang/**`, `public/assets/**` e `package-lock.json`.
- **Decisão do dono:** manter `files.ts`, `shows.ts` e `backup.ts` numa lista DADOS_TRAVADOS. Eles saem do fecho quando o `import type` passa a ser ignorado, mas são o que grava os dados da igreja.
- **Tamanhos medidos:**

  | Cálculo | Arquivos no fecho |
  |---|---|
  | Hoje | 626 |
  | Proposta (`main.ts` + podas) | 522 |
  | Proposta + 16 arquivos do processo principal | 538 |

  São 22 entradas novas se a âncora trocar antes do corte (5 exceções e 17 novos); saem 8, que vão para o histórico.
- **Portão do instalador:** `portao-instalador.mjs` + `npm run instalador`.
  - Recusa árvore suja, falha da âncora ou falta das `.fsb`.
  - Grava um selo do build.
  - Tem um gancho `beforePack` no `electron-builder.yaml`.
- **Migração:**
  - `--relatorio` imprime as entradas a pôr e a tirar, prontas para colar;
  - uma exceção que sobra passa a reprovar;
  - o que sai vai para `ancora-historico.json`.

  Reancorar não entra na Onda 3: precisa de aprovo próprio, depois de um culto real.

## 2. Separar `public/global.css`
- `global.css` fica só com a base (sha esperado `2f6482bd8557…`).
- `public/luz.css` recebe o bloco Luz, byte a byte, e só a janela principal o carrega: o `aplicarTemaAlianca()` injeta um `<link>` logo depois do `global.css`, com `falhaAlta` no `onerror`. Não pisca, porque a principal nasce escondida.
- As guardas passam a ler `luz.css`. Guardas novas:
  - `global.css` sem `--luz-` nem `data-tema`;
  - o fecho não cita as animações nem a fonte da pele.
- **Prova de que a saída não mudou:**
  1. sha da base;
  2. `getComputedStyle` da janela de saída idêntico antes e depois, nos 6 estados;
  3. a prova de aparência (`aparencia/`) com 0 diferença;
  4. a Prova do Culto com 0 divergência.

## 3. Corte do fecho (um commit por corte)

| Corte | O que faz | Fecho (frontend) | Nossos no fecho |
|---|---|---|---|
| C0 | âncora nova | 522 | 97 |
| C1 | `startup.ts` importa só de `aliancaPrincipal.ts` (reexporta na mesma ordem; podado: só `startupMain` usa) e registra os ganchos | 508 | 83 |
| C2 | as funções puras que a saída usa vão para `aliancaMidiaNaSaidaLogica.ts` (vindas de `aliancaPastasMidiaLogica`) e `aliancaDesfazendoLogica.ts` (vinda de `aliancaTiradosLogica`); muda só o caminho dos imports | 508 | 83 |
| C3 | ganchos do Sirvo (`clipboard`, `showActions`, `Color.svelte`, `dropActions`, `menuClick`) | 502 | 78 |
| C4 | ganchos da biblioteca e dos menus (`menuClick`, `dropActions`, `loadItems`, `ContextMenu`, `ContextItem`, `historyActions`) | 471 | 47 |
| C5 | `shortcuts.ts` | 463 | 39 |
| C6 | `popup.ts`, `CreateShow`, `EditboxLines`, `menuClick`, `updateSettings`, `historyActions` | 450 | 26 |

- O `aliancaGanchos.ts` é puro, só com `import type`. Um gancho chamado sem registro gera `falhaAlta` e devolve o padrão; nunca lança.
- **Final:** 466 arquivos no fecho (era 538). Os nossos caem de 97 para 26, que são os que o telão usa de fato. Saem 21 exceções antigas.
- **C7, opcional e com aprovo à parte, só depois de um culto:** os efeitos de topo passam a rodar só na principal. É o único passo que muda o que roda na saída.

## 4. Ordem, testes e rollback

| # | Passo | Testar | Rollback |
|---|---|---|---|
| 0 | Onda 2 commitada; gravar o "antes": Prova do Culto, aparência, estilos da saída e ordem de avaliação dos 7 módulos de topo | âncora atual ok | — |
| 1 | âncora mecânica + portão | `ancora.test.mjs` de mutação; `test:layout` | revert de 1 commit |
| 2 | CSS separado | as 4 provas da seção 2 | revert de 1 commit |
| 3 | âncora com as raízes reais (22 entradas, 17 delas temporárias) | `--relatorio` vazio; testes de mutação | revert |
| 4-9 | C1 a C6, um commit cada; dá para parar depois de qualquer um | tabela abaixo | revert do commit |
| 10 | listas finais, LEIA-PRIMEIRO, versão, `npm run instalador` | bateria completa | instalador 1.9.10 guardado |

**A cada corte:**
- Prova do Culto contra o "antes", com 0 divergência;
- `esperado.json` com 0 divergência em outputs;
- t21, t7-menus, t8, t6, t1b, t3, t10 e vivo;
- vitest;
- svelte-check sem erro novo.

**Riscos:**
- ordem de avaliação dos módulos de topo (mitigação: `aliancaPrincipal` importa na ordem gravada no passo 0);
- gancho chamado antes do registro (mitigação: `falhaAlta` + valor padrão, com teste);
- portão bloqueado pelo `pdf.worker` sujo (resolver antes).

## Aprovos
1. **"aprovo âncora":** `ancora.mjs`, `ancora.test.mjs`, `ancora-historico.json`, `portao-instalador.mjs`, `package.json`, `electron-builder.yaml`. Inclui a decisão sobre DADOS_TRAVADOS.
2. **"aprovo css-base":** `global.css`, `luz.css` (novo), `aliancaTema.ts` e 3 guardas.
3. **"aprovo corte" (C1 a C6):**
   - 4 arquivos novos;
   - cerca de 21 arquivos alterados, onde só muda quem importa quem;
   - Prova do Culto com 0 divergência a cada commit.
4. **Depois de um culto:** "aprovo topo-de-módulo" (C7) e "aprovo reancorar em X".
