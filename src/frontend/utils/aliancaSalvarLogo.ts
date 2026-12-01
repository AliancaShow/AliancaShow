// AliancaShow (leva B, configuracoes perdidas): a configuracao (modelos, estilos, Biblia, saidas, roteiros) vai ao disco ~3 s depois de
// mudar, so a loja que mudou, pelo mesmo Main.SAVE com customTriggers.aliancaLeve. Antes ela so ia no autosave ou ao fechar pelo X: o
// instalador (que matava o app), o Gerenciador de Tarefas ou uma queda de energia perdiam tudo desde o ultimo save.
// Nao mexe em `saved` no caminho normal (ao fechar, o fluxo de sempre grava tudo, shows inclusive).
// Tambem e o dono do aviso "nao consegui gravar" (B2): ouve TODO SAVE2, leve ou completo, e guarda o estado por chave.
// Liga so na janela principal, por aliancaGravacaoAvisos (AliancaTela). Nada roda ao importar: so constantes e funcoes.
import { get, type Readable } from "svelte/store";
import { Main } from "../../types/IPC/Main";
import { ToMain } from "../../types/IPC/ToMain";
import type { SaveActions, SaveData } from "../../types/Save";
import { destroyMain, receiveMain, receiveToMain, sendMain } from "../IPC/main";
import {
  activePopup,
  alertMessage,
  alertUpdates,
  audioChannelsData,
  audioFolders,
  autoOutput,
  autosave,
  cloudSyncData,
  contentProviderData,
  disabledServers,
  driveData,
  errorHasOccurred,
  events,
  folders,
  formatNewShow,
  fullColors,
  groupNumbers,
  labelsDisabled,
  language,
  maxConnections,
  mediaFolders,
  mediaOptions,
  outputs,
  overlays,
  ports,
  projects,
  projectTemplates,
  remotePassword,
  saved,
  serverData,
  slidesOptions,
  special,
  splitLines,
  stageShows,
  templates,
  theme,
  themes,
  timeFormat,
  transitionData,
} from "../stores";
import { avisar, resolverAviso } from "./aliancaAvisos";
import { assinaturaDasSaidas } from "./aliancaSaidasSalvas";
import {
  AgendaDeGravacao,
  atualizarFalhas,
  chavesParaGravar,
  ESPERA_MS,
  EsperaDoSaveCompleto,
  PRAZO_LEVE_MS,
  SYNCED_FORA_DOS_GATILHOS,
  textoDaFalhaDeGravacao,
  VigiaDoSaveTravado,
  type Falha,
} from "./aliancaSalvarLogoLogica";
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
};

type Chave =
  | "SETTINGS"
  | "SYNCED_SETTINGS"
  | "TEMPLATES"
  | "THEMES"
  | "OVERLAYS"
  | "STAGE"
  | "PROJECTS"
  | "EVENTS";
const CHAVES: Chave[] = [
  "SETTINGS",
  "SYNCED_SETTINGS",
  "TEMPLATES",
  "THEMES",
  "OVERLAYS",
  "STAGE",
  "PROJECTS",
  "EVENTS",
];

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
  }[k];
  return get(loja as Readable<any>);
}

/** assinatura: JSON; no SETTINGS o `outputs` vira assinaturaDasSaidas (o slide no ar nao conta). null = nao deu para ler */
function assinatura(k: Chave, v: any): string | null {
  try {
    if (v === undefined || v === null) return null;
    if (k === "SETTINGS") {
      const { outputs: o, ...resto } = v;
      const s = assinaturaDasSaidas(o);
      if (s === null) return null;
      return JSON.stringify(resto) + "|" + s;
    }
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
} = { chaves: [], tempos: {}, falhas: 0, em: 0 };

const CHAVE_DO_AVISO = "gravar-config";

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
    const d = agenda.decidir(agora, {
      salvandoTudo: esperaDoSave.bloqueia(salvamentoEmVoo(), agora),
      popupBloqueia: pop === "initialize" || pop === "cloud_method",
      leveEmVoo,
    });
    if (d === null) return;
    if (d !== "gravar") return agendar(d);
    gravar();
  }

  function gravar() {
    // M1: o slide so ligou a suspeita; aqui compara SO a configuracao das saidas (o SETTINGS nem e montado se for igual)
    if (saidasSuspeitas) {
      saidasSuspeitas = false;
      const a = assinaturaDasSaidas(get(outputs));
      if (a !== null && a !== assSaidasGravada) sujas.add("SETTINGS");
    }
    if (!sujas.size) return agenda.gravou();

    const lista = [...sujas];
    sujas.clear();
    let cfg: Configuracoes | null = null;
    const cfgDe = () => (cfg ??= montarConfiguracoes());
    const valores: Partial<Record<Chave, any>> = {};
    const atuais: Record<string, string | null> = {};
    for (const k of lista) {
      valores[k] = dadosDaChave(k, cfgDe);
      atuais[k] = assinatura(k, valores[k]);
    }
    const chaves = chavesParaGravar(atuais, gravadas) as Chave[];
    if (!chaves.length) return agenda.gravou();

    const triggers: SaveActions = { aliancaLeve: true };
    const payload: any = { closeWhenFinished: false, customTriggers: triggers };
    for (const k of chaves) payload[k] = valores[k];
    mandadas = Object.fromEntries(chaves.map((k) => [k, atuais[k]]));
    assSaidasMandada = chaves.includes("SETTINGS")
      ? assinaturaDasSaidas(get(outputs))
      : null;
    leveEmVoo = true;
    if (tPrazo) clearTimeout(tPrazo);
    tPrazo = setTimeout(prazoEstourou, PRAZO_LEVE_MS);
    sendMain(Main.SAVE, payload as SaveData);
  }

  /** A4: a resposta leve nao veio em 30 s (main reiniciou a janela, excecao fora do try): solta e suja de novo */
  function prazoEstourou() {
    tPrazo = null;
    if (!leveEmVoo) return;
    console.warn(
      "[salvar-logo] sem resposta do main em " +
        PRAZO_LEVE_MS / 1000 +
        " s; tento de novo: " +
        Object.keys(mandadas).join(", "),
    );
    leveEmVoo = false;
    for (const k of Object.keys(mandadas)) sujas.add(k as Chave);
    mandadas = {};
    agenda.mudou(Date.now());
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
    if (ct.aliancaLeve && leveEmVoo) {
      if (tPrazo) clearTimeout(tPrazo);
      tPrazo = null;
      leveEmVoo = false;
      const falhou = new Set(falhas.map((f) => f.chave));
      // M-2 (revisao): falha "geral" (excecao no main) = nada garantido no disco; todas as mandadas tentam de novo
      if (falhou.has("geral"))
        for (const k of Object.keys(mandadas)) falhou.add(k);
      for (const [k, ass] of Object.entries(mandadas)) {
        if (falhou.has(k)) sujas.add(k as Chave);
        else {
          gravadas[k] = ass;
          if (k === "SETTINGS") assSaidasGravada = assSaidasMandada;
        }
      }
      mandadas = {};
      ultimaGravacaoLeve.chaves = ct.aliancaChaves || [];
      ultimaGravacaoLeve.tempos = ct.aliancaTempos || {};
      ultimaGravacaoLeve.falhas = falhas.length;
      ultimaGravacaoLeve.em = agora;
      if (falhou.size) agenda.falhou(agora);
      else if (!sujas.size && !saidasSuspeitas) agenda.gravou();
    } else if (!ct.aliancaLeve) {
      const soBackup =
        !!ct.backup &&
        !!ct.isAutoBackup &&
        !ct.autosave &&
        !a?.closeWhenFinished;
      // M2: depois de um save completo a proxima mudanca manda a chave (o main pula o que for igual ao disco)
      if (!soBackup) gravadas = {};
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

    const porChave = lojasPorChave();
    for (const k of CHAVES) {
      for (const loja of porChave[k]) {
        let primeira = true;
        paradas.push(
          loja.subscribe(() => {
            if (primeira) return (primeira = false);
            sujas.add(k);
            agenda.mudou(Date.now());
            acordar();
          }),
        );
      }
    }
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
 * N2: fechar com tudo "salvo" enquanto um save ainda grava espera ate 10 s (save.ts, saveComplete). Sem isto a tela ficava parada sem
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
