// AliancaShow (leva B, configuracoes perdidas): a configuracao (modelos, estilos, Biblia, saidas, roteiros) vai ao disco ~3 s depois de
// mudar, so a loja que mudou, pelo mesmo Main.SAVE com customTriggers.aliancaLeve. Antes ela so ia no autosave ou ao fechar pelo X: o
// instalador (que matava o app), o Gerenciador de Tarefas ou uma queda de energia perdiam tudo desde o ultimo save.
// Nao mexe em `saved` no caminho normal (ao fechar, o fluxo de sempre grava tudo, shows inclusive).
// Tambem e o dono do aviso "nao consegui gravar" (B2): ouve TODO SAVE2, leve ou completo, e guarda o estado por chave.
// Liga so na janela principal, por aliancaGravacaoAvisos (AliancaTela). Nada roda ao importar: so constantes e funcoes.
// Salvar logo ampliado (leva 32): tambem as musicas editadas (so a que mudou de verdade: assinatura sem `timestamps`, porque ir ao ar sobe o
// `modified`), renomear e apagar musica, a lista de musicas (SHOWS), os ajustes de midia (MEDIA), configuracoes de som/OBS/timecode e a
// estrutura de variaveis e timers. As PESADAS (musicas, SHOWS, MEDIA) so gravam com 10 s sem slide novo (teto de 2 min).
import { get, type Readable } from "svelte/store";
import { Main } from "../../types/IPC/Main";
import { ToMain } from "../../types/IPC/ToMain";
import type { FalhaDeGravacao, SaveActions, SaveData } from "../../types/Save";
import { destroyMain, receiveMain, receiveToMain, sendMain } from "../IPC/main";
import {
  activePopup,
  alertMessage,
  alertUpdates,
  audioChannelsData,
  audioFolders,
  autoOutput,
  autosave,
  audioEffects,
  cloudSyncData,
  contentProviderData,
  deletedShows,
  disabledServers,
  driveData,
  effectsLibrary,
  eqPresets,
  errorHasOccurred,
  events,
  folders,
  formatNewShow,
  fullColors,
  groupNumbers,
  labelsDisabled,
  language,
  maxConnections,
  media,
  mediaFolders,
  mediaOptions,
  obsData,
  outputs,
  overlays,
  ports,
  projects,
  projectTemplates,
  remotePassword,
  renamedShows,
  saved,
  serverData,
  shows,
  showsCache,
  slidesOptions,
  special,
  splitLines,
  stageShows,
  templates,
  theme,
  themes,
  timecode,
  timeFormat,
  timers,
  transitionData,
  variables,
} from "../stores";
import { avisar, resolverAviso } from "./aliancaAvisos";
import { assinaturaDosAjustes, CHAVES_DE_CACHE } from "./aliancaMidiaSalva";
import { assinaturaDasSaidas } from "./aliancaSaidasSalvas";
import {
  AgendaDeGravacao,
  assinaturaDaListaDeMusicas,
  assinaturaDaMusica,
  assinaturaDeEstrutura,
  atualizarFalhas,
  chavesParaGravar,
  devolverRenomeados,
  ESPERA_MS,
  musicasDoRenomear,
  TENTATIVAS_DO_RENOMEAR,
  textoDoRenomearQueFalhou,
  EsperaDoSaveCompleto,
  musicasParaGravar,
  PRAZO_LEVE_MS,
  semConectado,
  SYNCED_FORA_DOS_GATILHOS,
  textoDaFalhaDeGravacao,
  VigiaDoSaveTravado,
  type BaseDaMusica,
  type Falha,
  type Renomeado,
} from "./aliancaSalvarLogoLogica";
import { rastreioDeSalvos } from "./aliancaShowsSalvos";
import {
  getSyncedSettings,
  montarConfiguracoes,
  salvamentoEmVoo,
} from "./save";

/**
 * lojas cuja mudanca suja o SETTINGS: as que nao sao `null` na saveList (o "nao salvo" do FreeShow) + `outputs` (tratado a parte: so a
 * configuracao das saidas, nunca o slide no ar). As de fora estao em SETTINGS_FORA_DOS_GATILHOS. O CONTEUDO gravado e sempre o
 * montarConfiguracoes() inteiro, igual ao save completo.
 */
export const LOJAS_DO_SETTINGS: Record<string, Readable<any>> = {
  alertUpdates,
  audioFolders,
  autoOutput,
  autosave,
  timeFormat,
  maxConnections,
  ports,
  disabledServers,
  serverData,
  groupNumbers,
  fullColors,
  formatNewShow,
  labelsDisabled,
  language,
  mediaFolders,
  mediaOptions,
  remotePassword,
  slidesOptions,
  splitLines,
  theme,
  transitionData,
  audioChannelsData,
  cloudSyncData,
  driveData,
  contentProviderData,
  special,
  // salvar logo ampliado: configuracoes de verdade
  eqPresets,
  effectsLibrary,
  audioEffects,
  timecode,
};

/**
 * chaves do SETTINGS tratadas a parte, como suspeita com assinatura propria (mudam sozinhas): `outputs` (o slide no ar) e `obsData` (o
 * `connected` alterna sozinho, obsTalk.ts). Se elas sujassem o SETTINGS direto, o estado de tela que pega carona (drawer, resized,
 * activeProject...) iria ao disco durante o culto (t25 3d).
 */
export const SETTINGS_A_PARTE = ["outputs", "obsData"] as const;

type Chave =
  | "SETTINGS"
  | "SYNCED_SETTINGS"
  | "TEMPLATES"
  | "THEMES"
  | "OVERLAYS"
  | "STAGE"
  | "PROJECTS"
  | "EVENTS"
  | "SHOWS"
  | "MEDIA";
const CHAVES: Chave[] = [
  "SETTINGS",
  "SYNCED_SETTINGS",
  "TEMPLATES",
  "THEMES",
  "OVERLAYS",
  "STAGE",
  "PROJECTS",
  "EVENTS",
  "SHOWS",
  "MEDIA",
];
/** chaves PESADAS: so gravam com 10 s sem slide novo (electron-store sincrono no main). As musicas tambem sao pesadas (a parte) */
const PESADAS: Chave[] = ["SHOWS", "MEDIA"];
const ehPesada = (k: string) => (PESADAS as string[]).includes(k);
/** a assinatura da MEDIA ignora o cache de leitura e as `tracks` (VideoShow pede sozinho ao abrir um video) */
const MEDIA_FORA = [...CHAVES_DE_CACHE, "tracks"];

/** as lojas que disparam cada chave (A1: `variables` e `timers` ficam fora dos gatilhos do SYNCED_SETTINGS) */
function lojasPorChave(): Record<Chave, Readable<any>[]> {
  const synced = Object.entries(getSyncedSettings())
    .filter(
      ([k]) => !(SYNCED_FORA_DOS_GATILHOS as readonly string[]).includes(k),
    )
    .map(([, s]) => s as Readable<any>);
  return {
    SETTINGS: Object.values(LOJAS_DO_SETTINGS),
    SYNCED_SETTINGS: synced,
    TEMPLATES: [templates],
    THEMES: [themes],
    OVERLAYS: [overlays],
    STAGE: [stageShows],
    PROJECTS: [projects, folders, projectTemplates],
    EVENTS: [events],
    SHOWS: [shows],
    MEDIA: [media],
  };
}

type Configuracoes = ReturnType<typeof montarConfiguracoes>;

/** o conteudo de uma chave, igual ao que o save completo manda */
function dadosDaChave(k: Chave, cfg: () => Configuracoes): any {
  if (k === "SETTINGS" || k === "SYNCED_SETTINGS") return cfg()[k];
  if (k === "PROJECTS")
    return {
      projects: get(projects),
      folders: get(folders),
      projectTemplates: get(projectTemplates),
    };
  const loja = {
    TEMPLATES: templates,
    THEMES: themes,
    OVERLAYS: overlays,
    STAGE: stageShows,
    EVENTS: events,
    SHOWS: shows,
    MEDIA: media,
  }[k];
  return get(loja as Readable<any>);
}

/**
 * assinatura: JSON; no SETTINGS o `outputs` vira assinaturaDasSaidas (o slide no ar nao conta) e o `obsData` perde o `connected`; SHOWS sem
 * `timestamps`; MEDIA sem cache e sem `tracks`. null = nao deu para ler
 */
function assinatura(k: Chave, v: any): string | null {
  try {
    if (v === undefined || v === null) return null;
    if (k === "SETTINGS") {
      const { outputs: o, obsData: obs, ...resto } = v;
      const s = assinaturaDasSaidas(o);
      if (s === null) return null;
      return (
        JSON.stringify(resto) +
        "|" +
        JSON.stringify(semConectado(obs) ?? null) +
        "|" +
        s
      );
    }
    if (k === "SHOWS") return assinaturaDaListaDeMusicas(v);
    if (k === "MEDIA") return assinaturaDosAjustes(v, MEDIA_FORA);
    return JSON.stringify(v);
  } catch {
    return null;
  }
}

/** so para a fumaca t25 e testes: a ultima resposta leve */
export const ultimaGravacaoLeve: {
  chaves: string[];
  tempos: Record<string, number>;
  falhas: number;
  em: number;
  musicas: string[];
} = { chaves: [], tempos: {}, falhas: 0, em: 0, musicas: [] };

const CHAVE_DO_AVISO = "gravar-config";
const CHAVE_DO_RENOMEAR = "renomear-musica";

/** liga o salvar logo. `esperaInicialMs`: so entao tira a BASE das assinaturas (nao grava nada na partida, I1). Devolve o desligar */
export function ligarSalvarLogo(esperaInicialMs = 6000): () => void {
  const agenda = new AgendaDeGravacao();
  const esperaDoSave = new EsperaDoSaveCompleto();
  const sujas = new Set<Chave>();
  let saidasSuspeitas = false;
  let gravadas: Record<string, string | null> = {};
  let assSaidasGravada: string | null = null;
  let leveEmVoo = false;
  let mandadas: Record<string, string | null> = {};
  let assSaidasMandada: string | null = null;
  let falhasAtuais: Record<string, Falha> = {};
  let textoAvisado = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let tPrazo: ReturnType<typeof setTimeout> | null = null;
  let paradas: (() => void)[] = [];
  let ligado = true;

  // salvar logo ampliado: estrutura de variaveis/timers (suspeita barata; a assinatura decide na hora de gravar)
  let estruturaSuspeita = false;
  let estruturaGravada: string | null = null;
  let estruturaMandada: string | null = null;
  // musicas: base por id (tirada na 1a vez que a musica aparece no cache, e a cada envio que deu certo)
  const base: Record<string, BaseDaMusica> = {};
  /** musicas que a leve mandou apagar: se voltarem ao cache (Ctrl+Z), vao a forca; saem daqui so quando regravadas */
  const apagadasPelaLeve = new Set<string>();
  let musicasSuspeitas = false;
  let renomearApagarSuspeito = false;
  let musicasMandadas: Record<string, BaseDaMusica> = {};
  let renomearMandado: Renomeado[] = [];
  let apagarMandado: { id: string; name: string }[] = [];
  let leveN = 0;
  let leveEmVooN = 0;
  /** B5: renomear que falha seguido, por id (aviso na linha depois de TENTATIVAS_DO_RENOMEAR) */
  const tentativasRenomear = new Map<string, { n: number; texto: string }>();
  // obsData: o `connected` alterna sozinho; so a configuracao (sem ele) suja o SETTINGS
  let obsVisto: string | null = null;

  function agendar(ms: number) {
    if (!ligado) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(rodar, Math.max(0, ms));
  }
  /** mudanca nova: so arma se nada estiver armado (rearmar a cada mudanca nunca deixaria o teto de 30 s valer; rodar() recalcula a espera) */
  function acordar() {
    if (!timer) agendar(ESPERA_MS);
  }

  function rodar() {
    timer = null;
    const agora = Date.now();
    const pop = get(activePopup);
    const b = {
      salvandoTudo: esperaDoSave.bloqueia(salvamentoEmVoo(), agora),
      popupBloqueia: pop === "initialize" || pop === "cloud_method",
      leveEmVoo,
    };
    const dLeve = agenda.decidir(agora, b);
    const dPesada = agenda.decidirPesadas(agora, b);
    if (dLeve === "gravar" || dPesada === "gravar") {
      gravar(dLeve === "gravar", dPesada === "gravar");
      // o que nao foi agora (a outra classe) segue com a espera dela
      if (!leveEmVoo) agendar(0);
      return;
    }
    const esperas = [dLeve, dPesada].filter(
      (d): d is number => typeof d === "number",
    );
    if (esperas.length) agendar(Math.min(...esperas));
  }

  /** suspeita nas musicas: musica nova no cache vira base; musica que saiu sai da base. So liga a marca (barato) */
  function olharCache(cache: Record<string, any> | null | undefined) {
    const c = cache || {};
    let suspeita = false;
    for (const id of Object.keys(c)) {
      const show = c[id];
      if (!show) continue;
      const modified = Number(show.timestamps?.modified) || 0;
      if (!base[id]) {
        base[id] = { modified, assinatura: assinaturaDaMusica(show) };
        if (apagadasPelaLeve.has(id)) suspeita = true;
        continue;
      }
      if (modified > base[id].modified || apagadasPelaLeve.has(id))
        suspeita = true;
    }
    for (const id of Object.keys(base)) if (!c[id]) delete base[id];
    return suspeita;
  }

  function gravar(leves: boolean, pesadas: boolean) {
    // M1: o slide so ligou a suspeita; aqui compara SO a configuracao das saidas (o SETTINGS nem e montado se for igual)
    if (leves && saidasSuspeitas) {
      saidasSuspeitas = false;
      const a = assinaturaDasSaidas(get(outputs));
      if (a !== null && a !== assSaidasGravada) sujas.add("SETTINGS");
    }
    // estrutura de variaveis/timers: o valor ao vivo (Sirvo, mensagem de palco) nao conta (A1)
    if (leves && estruturaSuspeita) {
      estruturaSuspeita = false;
      const a = assinaturaDeEstrutura(get(variables), get(timers));
      if (a !== null && a !== estruturaGravada) sujas.add("SYNCED_SETTINGS");
    }

    const lista = [...sujas].filter((k) =>
      ehPesada(k) ? pesadas : leves,
    );
    for (const k of lista) sujas.delete(k);
    let cfg: Configuracoes | null = null;
    const cfgDe = () => (cfg ??= montarConfiguracoes());
    const valores: Partial<Record<Chave, any>> = {};
    const atuais: Record<string, string | null> = {};
    for (const k of lista) {
      valores[k] = dadosDaChave(k, cfgDe);
      atuais[k] = assinatura(k, valores[k]);
    }
    const chaves = chavesParaGravar(atuais, gravadas) as Chave[];

    // musicas, renomear e apagar (pesadas)
    let showsCacheMandar: Record<string, any> | null = null;
    let renomear: Renomeado[] = [];
    let apagar: { id: string; name: string }[] = [];
    musicasMandadas = {};
    if (pesadas) {
      const cache = get(showsCache) || {};
      if (renomearApagarSuspeito) {
        renomearApagarSuspeito = false;
        const apagadas = get(deletedShows) || [];
        // a leve toma posse: tira da loja o que manda (renomear de musica tambem apagada fica de fora, como o save completo)
        const ren = get(renamedShows) || [];
        if (ren.length) {
          renomear = ren.filter((r) => !apagadas.find((a) => a.id === r.id));
          renamedShows.set([]);
        }
        // apagar: so as que nao voltaram ao cache
        apagar = apagadas.filter((a) => a?.id && !cache[a.id]);
        if (apagar.length) {
          deletedShows.set(apagadas.filter((a) => !apagar.includes(a)));
          for (const a of apagar) apagadasPelaLeve.add(a.id); // no ENVIO (Ctrl+Z com a leve em voo)
        }
      }
      const mandar = new Map<string, string | null>();
      if (musicasSuspeitas || apagadasPelaLeve.size) {
        musicasSuspeitas = false;
        const r = musicasParaGravar(cache, base, apagadasPelaLeve);
        // ir ao ar: o `modified` subiu e o conteudo e o mesmo: so a base anda
        for (const [id, mod] of r.soAtualizarBase)
          if (base[id]) base[id].modified = mod;
        for (const id of r.mandar) mandar.set(id, r.assinaturas[id]);
      }
      // B2: renomear pela biblioteca nao sobe `modified`: a musica renomeada que esta no cache vai junto (o arquivo novo leva o nome novo)
      for (const id of musicasDoRenomear(renomear, cache))
        if (!mandar.has(id)) mandar.set(id, assinaturaDaMusica(cache[id]));
      if (mandar.size) {
        showsCacheMandar = {};
        for (const [id, ass] of mandar) {
          showsCacheMandar[id] = cache[id];
          musicasMandadas[id] = {
            modified: Number(cache[id]?.timestamps?.modified) || 0,
            assinatura: ass,
          };
        }
      }
    }

    if (!chaves.length && !showsCacheMandar && !renomear.length && !apagar.length) {
      if (leves) agenda.gravou();
      if (pesadas) agenda.gravouPesada();
      return;
    }

    // B3: cada leve leva um numero; so a resposta com o numero da leve em voo conta
    leveEmVooN = ++leveN;
    const triggers: SaveActions = { aliancaLeve: true, aliancaLeveN: leveEmVooN };
    const payload: any = { closeWhenFinished: false, customTriggers: triggers };
    for (const k of chaves) payload[k] = valores[k];
    if (showsCacheMandar) payload.showsCache = showsCacheMandar;
    if (renomear.length) payload.renamedShows = renomear;
    if (apagar.length) payload.deletedShows = apagar;
    renomearMandado = renomear;
    apagarMandado = apagar;
    mandadas = Object.fromEntries(chaves.map((k) => [k, atuais[k]]));
    assSaidasMandada = chaves.includes("SETTINGS")
      ? assinaturaDasSaidas(get(outputs))
      : null;
    // o SYNCED leva variaveis e timers: a estrutura mandada e a deste conteudo
    estruturaMandada = chaves.includes("SYNCED_SETTINGS")
      ? assinaturaDeEstrutura(
          valores.SYNCED_SETTINGS?.variables,
          valores.SYNCED_SETTINGS?.timers,
        )
      : null;
    leveEmVoo = true;
    if (tPrazo) clearTimeout(tPrazo);
    tPrazo = setTimeout(prazoEstourou, PRAZO_LEVE_MS);
    sendMain(Main.SAVE, payload as SaveData);
  }

  /** renomear/apagar que o main nao fez voltam a loja (renomear junta por id com o que o operador fez depois) */
  function devolverRenomearApagar(
    ren: Renomeado[],
    apg: { id: string; name: string }[],
  ) {
    if (ren.length) renamedShows.update((l) => devolverRenomeados(l, ren));
    if (apg.length) {
      for (const a of apg) apagadasPelaLeve.delete(a.id);
      deletedShows.update((l) => [
        ...(l || []),
        ...apg.filter((a) => !(l || []).find((x) => x.id === a.id)),
      ]);
    }
  }

  /** B5: renomear que falha TENTATIVAS_DO_RENOMEAR vezes seguidas aparece na linha de avisos (nao fica calado); some quando der certo */
  function avisarRenomear(
    mandados: Renomeado[],
    falhos: Renomeado[],
    falhas: FalhaDeGravacao[],
  ) {
    const falhou = new Set(falhos.map((r) => r.id));
    for (const r of mandados) if (!falhou.has(r.id)) tentativasRenomear.delete(r.id);
    for (const r of falhos) {
      const erro = falhas.find((f) => f.chave === "SHOW" && f.id === r.id)?.erro || "";
      const n = (tentativasRenomear.get(r.id)?.n || 0) + 1;
      tentativasRenomear.set(r.id, { n, texto: textoDoRenomearQueFalhou(r, erro) });
    }
    const avisar_ = [...tentativasRenomear.values()].filter(
      (t) => t.n >= TENTATIVAS_DO_RENOMEAR,
    );
    if (!avisar_.length) resolverAviso(CHAVE_DO_RENOMEAR);
    else
      avisar(avisar_.map((t) => t.texto).join(" "), "erro", CHAVE_DO_RENOMEAR, {
        soma: false,
        unicoNoHistorico: true,
      });
  }

  /** A4: a resposta leve nao veio em 30 s (main reiniciou a janela, excecao fora do try): solta e suja de novo */
  function prazoEstourou() {
    tPrazo = null;
    if (!leveEmVoo) return;
    console.warn(
      "[salvar-logo] sem resposta do main em " +
        PRAZO_LEVE_MS / 1000 +
        " s; tento de novo: " +
        [...Object.keys(mandadas), ...Object.keys(musicasMandadas)].join(", "),
    );
    leveEmVoo = false;
    for (const k of Object.keys(mandadas)) sujas.add(k as Chave);
    const agora = Date.now();
    if (Object.keys(mandadas).some((k) => !ehPesada(k))) agenda.mudou(agora);
    if (
      Object.keys(mandadas).some(ehPesada) ||
      Object.keys(musicasMandadas).length ||
      renomearMandado.length ||
      apagarMandado.length
    ) {
      musicasSuspeitas = true;
      agenda.mudouPesada(agora);
    }
    devolverRenomearApagar(renomearMandado, apagarMandado);
    mandadas = {};
    musicasMandadas = {};
    renomearMandado = [];
    apagarMandado = [];
    agendar(ESPERA_MS);
  }

  function respostaDoMain(
    a: { closeWhenFinished: boolean; customTriggers?: SaveActions } | undefined,
  ) {
    const ct: SaveActions = a?.customTriggers || {};
    const agora = Date.now();
    // a musica tem aviso proprio (SHOW2 -> aliancaGravacaoAvisos); aqui so as lojas
    const falhas = (ct.aliancaFalhas || []).filter((f) => f.chave !== "SHOW");
    const mandadasAgora = ct.aliancaLeve
      ? ct.aliancaChaves || []
      : [...(ct.aliancaChaves || []), "geral"];
    falhasAtuais = atualizarFalhas(falhasAtuais, mandadasAgora, falhas);
    const lista = Object.values(falhasAtuais);
    // M-3 (revisao): o texto acompanha a lista; se parte das falhas sumiu, o aviso e reescrito com o que sobrou
    const texto = lista.length ? textoDaFalhaDeGravacao(lista) : "";
    if (!lista.length) resolverAviso(CHAVE_DO_AVISO);
    else if (falhas.length || texto !== textoAvisado)
      avisar(texto, "erro", CHAVE_DO_AVISO, {
        soma: false,
        unicoNoHistorico: true,
      });
    textoAvisado = texto;

    // resposta leve que chega depois do prazo (A4) ja teve as chaves sujas de novo: so o aviso conta
    if (ct.aliancaLeve && leveEmVoo && ct.aliancaLeveN === leveEmVooN) {
      if (tPrazo) clearTimeout(tPrazo);
      tPrazo = null;
      leveEmVoo = false;
      const falhou = new Set(falhas.map((f) => f.chave));
      // M-2 (revisao): falha "geral" (excecao no main) = nada garantido no disco; todas as mandadas tentam de novo
      const geral = falhou.has("geral");
      if (geral) for (const k of Object.keys(mandadas)) falhou.add(k);
      for (const [k, ass] of Object.entries(mandadas)) {
        if (falhou.has(k)) sujas.add(k as Chave);
        else {
          gravadas[k] = ass;
          if (k === "SETTINGS") assSaidasGravada = assSaidasMandada;
          if (k === "SYNCED_SETTINGS" && estruturaMandada !== null)
            estruturaGravada = estruturaMandada;
        }
      }
      if (falhou.has("SYNCED_SETTINGS") && estruturaMandada !== null)
        estruturaSuspeita = true;

      // musicas: a gravada vira base (e "salva" para o Sirvo); a que falhou continua candidata (base nao andou)
      const gravados = new Set(geral ? [] : ct.aliancaShowsGravados || []);
      let musicaFalhou = false;
      const cache = get(showsCache) || {};
      for (const [id, b] of Object.entries(musicasMandadas)) {
        if (gravados.has(id)) {
          if (base[id]) base[id] = { ...b };
          apagadasPelaLeve.delete(id);
          rastreioDeSalvos.gravadoAgora(id, {
            [id]: { timestamps: { modified: b.modified } },
          } as any);
        } else musicaFalhou = true;
        // editada de novo enquanto gravava: a proxima rodada manda
        if (cache[id] && (Number(cache[id].timestamps?.modified) || 0) > b.modified)
          musicasSuspeitas = true;
      }
      if (musicaFalhou) musicasSuspeitas = true;
      // renomear/apagar que falharam (ou tudo, na falha geral) voltam a loja
      const renFalhou = geral ? renomearMandado : ct.aliancaRenomearFalhou || [];
      const apgFalhou = geral ? apagarMandado : ct.aliancaApagarFalhou || [];
      devolverRenomearApagar(renFalhou, apgFalhou);
      avisarRenomear(renomearMandado, renFalhou, ct.aliancaFalhas || []);

      const leveFalhou = [...falhou].some((k) => k !== "geral" && !ehPesada(k));
      const pesadaFalhou =
        [...falhou].some(ehPesada) ||
        musicaFalhou ||
        renFalhou.length > 0 ||
        apgFalhou.length > 0;
      const mandouLeve = Object.keys(mandadas).some((k) => !ehPesada(k));
      const mandouPesada =
        Object.keys(mandadas).some(ehPesada) ||
        Object.keys(musicasMandadas).length > 0 ||
        renomearMandado.length > 0 ||
        apagarMandado.length > 0;
      mandadas = {};
      musicasMandadas = {};
      renomearMandado = [];
      apagarMandado = [];
      estruturaMandada = null;
      ultimaGravacaoLeve.chaves = ct.aliancaChaves || [];
      ultimaGravacaoLeve.tempos = ct.aliancaTempos || {};
      ultimaGravacaoLeve.falhas = (ct.aliancaFalhas || []).length;
      ultimaGravacaoLeve.musicas = [...gravados];
      ultimaGravacaoLeve.em = agora;
      if (leveFalhou) agenda.falhou(agora);
      else if (
        mandouLeve &&
        ![...sujas].some((k) => !ehPesada(k)) &&
        !saidasSuspeitas &&
        !estruturaSuspeita
      )
        agenda.gravou();
      if (pesadaFalhou) agenda.falhouPesada(agora);
      else if (
        mandouPesada &&
        ![...sujas].some(ehPesada) &&
        !musicasSuspeitas &&
        !renomearApagarSuspeito
      )
        agenda.gravouPesada();
      else if (musicasSuspeitas) agenda.mudouPesada(agora);
    } else if (!ct.aliancaLeve) {
      const soBackup =
        !!ct.backup &&
        !!ct.isAutoBackup &&
        !ct.autosave &&
        !a?.closeWhenFinished;
      // M2: depois de um save completo a proxima mudanca manda a chave (o main pula o que for igual ao disco)
      if (!soBackup) {
        // B7: o save completo gravou as musicas: a base anda (so as candidatas: o `modified` subiu), para ir ao ar depois nao regravar
        const cache = get(showsCache) || {};
        for (const [id, show] of Object.entries(cache)) {
          const b = base[id];
          const mod = Number((show as any)?.timestamps?.modified) || 0;
          if (b && mod > b.modified && !apagadasPelaLeve.has(id))
            base[id] = { modified: mod, assinatura: assinaturaDaMusica(show) };
        }
        gravadas = {};
        // SHOWS e MEDIA mudam sozinhas (ir ao ar, faixas): a base delas e o que o save completo acabou de gravar
        for (const k of PESADAS) gravadas[k] = assinatura(k, dadosDaChave(k, () => montarConfiguracoes()));
      }
    }
    agendar(0);
  }

  const tBase = setTimeout(() => {
    if (!ligado) return;
    // I1: a BASE e o que esta na memoria agora (veio do disco); nada e gravado sem mudanca
    let cfg: Configuracoes | null = null;
    const cfgDe = () => (cfg ??= montarConfiguracoes());
    for (const k of CHAVES) gravadas[k] = assinatura(k, dadosDaChave(k, cfgDe));
    assSaidasGravada = assinaturaDasSaidas(get(outputs));
    estruturaGravada = assinaturaDeEstrutura(get(variables), get(timers));
    obsVisto = JSON.stringify(semConectado(get(obsData)) ?? null);
    olharCache(get(showsCache));

    const porChave = lojasPorChave();
    for (const k of CHAVES) {
      for (const loja of porChave[k]) {
        let primeira = true;
        paradas.push(
          loja.subscribe(() => {
            if (primeira) return (primeira = false);
            sujas.add(k);
            if (ehPesada(k)) agenda.mudouPesada(Date.now());
            else agenda.mudou(Date.now());
            acordar();
          }),
        );
      }
    }
    // estrutura de variaveis e timers: so a suspeita (o Sirvo escreve o valor a cada minuto; a assinatura decide)
    for (const loja of [variables, timers] as Readable<any>[]) {
      let primeira = true;
      paradas.push(
        loja.subscribe(() => {
          if (primeira) return (primeira = false);
          estruturaSuspeita = true;
          agenda.mudou(Date.now());
          acordar();
        }),
      );
    }
    // musicas: o cache muda a cada slide (timestamps); so liga a suspeita. A assinatura sem timestamps decide na hora de gravar
    let primeiroCache = true;
    paradas.push(
      showsCache.subscribe((c) => {
        if (primeiroCache) return (primeiroCache = false);
        if (!olharCache(c as any)) return;
        musicasSuspeitas = true;
        agenda.mudouPesada(Date.now());
        acordar();
      }),
    );
    for (const loja of [renamedShows, deletedShows] as Readable<any[]>[]) {
      let primeira = true;
      paradas.push(
        loja.subscribe((l) => {
          if (primeira) return (primeira = false);
          if (!l?.length) return; // a leve e o save completo esvaziam a loja: nao e mudanca
          renomearApagarSuspeito = true;
          agenda.mudouPesada(Date.now());
          acordar();
        }),
      );
    }
    // obsData: suja o SETTINGS so quando a configuracao muda (o `connected` alterna sozinho)
    paradas.push(
      obsData.subscribe((o) => {
        const a = JSON.stringify(semConectado(o) ?? null);
        if (a === obsVisto) return;
        obsVisto = a;
        sujas.add("SETTINGS");
        agenda.mudou(Date.now());
        acordar();
      }),
    );
    // `outputs` muda a cada slide: so a hora e a suspeita (barato). A comparacao fica para a hora de gravar
    let primeiraSaida = true;
    paradas.push(
      outputs.subscribe(() => {
        if (primeiraSaida) return (primeiraSaida = false);
        const agora = Date.now();
        agenda.aoVivo(agora);
        saidasSuspeitas = true;
        if (!agenda.pendente()) {
          agenda.mudou(agora);
          acordar();
        }
      }),
    );
  }, esperaInicialMs);

  const ouvinte = receiveToMain(ToMain.SAVE2, respostaDoMain as any);

  return () => {
    ligado = false;
    clearTimeout(tBase);
    if (timer) clearTimeout(timer);
    if (tPrazo) clearTimeout(tPrazo);
    paradas.forEach((p) => p());
    paradas = [];
    destroyMain(ouvinte);
  };
}

/**
 * A4: o save completo sem resposta do main ha mais de 60 s (por exemplo o envio lancou dentro do setTimeout do save.ts): registra no
 * console e volta "nao salvo", para o X gravar de novo em vez de fechar achando que esta tudo no disco. So nesse caso de trava.
 */
export function vigiarSaveTravado(intervaloMs = 5000): () => void {
  const vigia = new VigiaDoSaveTravado();
  const t = setInterval(() => {
    if (vigia.passo(salvamentoEmVoo(), Date.now()) !== "travou") return;
    console.error(
      "[salvar] o save completo esta sem resposta do processo principal ha mais de 60 s; marcado como nao salvo",
    );
    saved.set(false);
  }, intervaloMs);
  return () => clearInterval(t);
}

/**
 * N2: fechar com tudo "salvo" enquanto um save ainda grava espera a resposta (save.ts, saveComplete; teto de 20 s, depois pergunta). Sem isto a tela ficava parada sem
 * dizer nada. Mostra o mesmo "Fechando..." que o save(true) mostra. Quem decide fechar continua sendo o save.ts.
 */
export function mostrarEsperaDoFechar(): void {
  if (!get(saved) || !salvamentoEmVoo()) return;
  alertMessage.set("actions.closing");
  activePopup.set("alert");
}

/** o X da janela chega como Main.CLOSE (initializeClosing). Se ele for direto ao saveComplete e houver save em voo, mostra a espera */
export function ligarAvisoDoFechar(): () => void {
  const ouvinte = receiveMain(Main.CLOSE, (pularJanela: any) => {
    const abreJanela =
      !pularJanela && (get(special).showClosePopup || get(errorHasOccurred));
    if (!abreJanela) mostrarEsperaDoFechar();
  });
  return () => destroyMain(ouvinte);
}
