// leva B (configuracoes perdidas): o vigia do "salvar logo" falando com as lojas do app. IPC, save.ts e avisos mockados; timers falsos.
import { readFileSync } from "node:fs";
import { get } from "svelte/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  ouvintes: new Map<string, { canal: string; cb: (d: any) => void }>(),
  proximo: 1,
  emVoo: false,
}));

vi.mock("../IPC/main", () => ({
  sendMain: vi.fn(),
  receiveToMain: vi.fn((canal: string, cb: any) => {
    const id = "o" + m.proximo++;
    m.ouvintes.set(id, { canal, cb });
    return id;
  }),
  receiveMain: vi.fn((canal: string, cb: any) => {
    const id = "o" + m.proximo++;
    m.ouvintes.set(id, { canal, cb });
    return id;
  }),
  destroyMain: vi.fn((id: string) => m.ouvintes.delete(id)),
}));
vi.mock("./aliancaAvisos", () => ({ avisar: vi.fn(), resolverAviso: vi.fn() }));
vi.mock("./save", async () => {
  const s = await import("../stores");
  const { get } = await import("svelte/store");
  const synced = () => ({
    styles: s.styles,
    scriptureSettings: s.scriptureSettings,
    variables: s.variables,
    timers: s.timers,
  });
  return {
    getSyncedSettings: synced,
    salvamentoEmVoo: vi.fn(() => m.emVoo),
    montarConfiguracoes: vi.fn(() => ({
      SETTINGS: {
        language: get(s.language),
        special: get(s.special),
        drawer: get(s.drawer),
        eqPresets: get(s.eqPresets),
        obsData: get(s.obsData),
        outputs: JSON.parse(JSON.stringify(get(s.outputs))),
      },
      SYNCED_SETTINGS: Object.fromEntries(
        Object.entries(synced()).map(([k, l]) => [k, get(l as any)]),
      ),
    })),
  };
});

import { Main } from "../../types/IPC/Main";
import { ToMain } from "../../types/IPC/ToMain";
import { receiveToMain, sendMain } from "../IPC/main";
import {
  activePopup,
  alertMessage,
  deletedShows,
  drawer,
  eqPresets,
  language,
  media,
  obsData,
  outputs,
  renamedShows,
  saved,
  scriptureSettings,
  shows,
  showsCache,
  special,
  styles,
  templates,
  timers,
  variables,
} from "../stores";
import { avisar, resolverAviso } from "./aliancaAvisos";
import {
  LOJAS_DO_SETTINGS,
  ligarSalvarLogo,
  SETTINGS_A_PARTE,
  mostrarEsperaDoFechar,
  ultimaGravacaoLeve,
  vigiarSaveTravado,
} from "./aliancaSalvarLogo";
import { SETTINGS_FORA_DOS_GATILHOS } from "./aliancaSalvarLogoLogica";
import { montarConfiguracoes } from "./save";

const envios = () =>
  (sendMain as any).mock.calls
    .filter((c: any[]) => c[0] === Main.SAVE)
    .map((c: any[]) => c[1]);
/** o numero da ultima leve mandada (a resposta do main devolve; o front so aplica a da leve em voo) */
const nDaLeve = () => envios().at(-1)?.customTriggers?.aliancaLeveN;
const save2 = (dados: any) => {
  for (const o of m.ouvintes.values())
    if (o.canal === ToMain.SAVE2) o.cb(dados);
};
const respostaLeve = (chaves: string[], falhas: any[] = []) =>
  save2({
    closeWhenFinished: false,
    customTriggers: {
      aliancaLeve: true,
      aliancaLeveN: nDaLeve(),
      aliancaChaves: chaves,
      aliancaFalhas: falhas,
      aliancaTempos: Object.fromEntries(chaves.map((c) => [c, 3])),
    },
  });
const respostaCompleta = (falhas: any[] = []) =>
  save2({
    closeWhenFinished: false,
    customTriggers: {
      aliancaChaves: ["SETTINGS", "SYNCED_SETTINGS", "TEMPLATES"],
      aliancaFalhas: falhas,
    },
  });

/** uma musica minima, como o showsCache guarda */
const musica = (_id: string, name: string, letra: string, modified: number) => ({
  name,
  slides: { a: { group: "Verso", items: [{ lines: [{ text: [{ value: letra }] }] }] } },
  timestamps: { created: 1, modified, used: modified },
});
/** ir ao ar: o que updateOut -> _show().set("timestamps.used") faz (sobe `used` e `modified` no cache e na lista) */
const irAoAr = (id: string) => {
  const agora = Date.now();
  showsCache.update((c: any) => ({
    ...c,
    [id]: { ...c[id], timestamps: { ...c[id].timestamps, used: agora, modified: agora } },
  }));
  shows.update((l: any) => ({
    ...l,
    [id]: { ...l[id], timestamps: { ...l[id].timestamps, used: agora, modified: agora } },
  }));
  outputs.update((o: any) => ({ ...o, o1: { ...o.o1, out: { slide: { id: id + agora } } } }));
};
/** editar a letra (o modified sobe, como no history) */
const editar = (id: string, letra: string) =>
  showsCache.update((c: any) => ({
    ...c,
    [id]: { ...musica(id, c[id].name, letra, Date.now()) },
  }));
const respostaMusicas = (gravados: string[], extra: any = {}) =>
  save2({
    closeWhenFinished: false,
    customTriggers: {
      aliancaLeve: true,
      aliancaLeveN: nDaLeve(),
      aliancaChaves: [],
      aliancaFalhas: [],
      aliancaTempos: {},
      aliancaShowsGravados: gravados,
      ...extra,
    },
  });

let parar: (() => void) | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  m.ouvintes.clear();
  m.emVoo = false;
  templates.set({
    t1: { name: "Modelo", items: [{ style: "font-size: 80px" }] },
  } as any);
  language.set("pt");
  special.set({ a: 1 });
  drawer.set({ height: 300, stored: null } as any);
  styles.set({ s1: { name: "S1" } } as any);
  scriptureSettings.set({ template: "m1" } as any);
  variables.set({});
  timers.set({ t: { name: "T", type: "counter", start: -1 } } as any);
  media.set({});
  eqPresets.set({});
  obsData.set({ enabled: true, connected: false });
  showsCache.set({
    s1: musica("s1", "Hino", "letra 1", 1),
    s2: musica("s2", "Salmo", "letra 2", 1),
  } as any);
  shows.set({
    s1: { name: "Hino", timestamps: { modified: 1, used: 1 } },
    s2: { name: "Salmo", timestamps: { modified: 1, used: 1 } },
  } as any);
  renamedShows.set([]);
  deletedShows.set([]);
  activePopup.set(null);
  outputs.set({
    o1: {
      name: "Telão",
      style: "s1",
      enabled: true,
      out: { slide: { id: "a" } },
    },
  } as any);
  parar = ligarSalvarLogo(6000);
  vi.advanceTimersByTime(6000);
  (montarConfiguracoes as any).mockClear();
});
afterEach(() => {
  parar?.();
  vi.useRealTimers();
});

describe("salvar logo", () => {
  it("guarda de topo: importar o modulo nao assina loja, nao ouve IPC e nao arma timer", async () => {
    vi.resetModules();
    const espiaTimer = vi.spyOn(globalThis, "setTimeout");
    const espiaIntervalo = vi.spyOn(globalThis, "setInterval");
    (receiveToMain as any).mockClear();
    const lojas = await import("../stores");
    const espiaLoja = vi.spyOn(lojas.templates, "subscribe");
    await import("./aliancaSalvarLogo");
    expect(espiaTimer).not.toHaveBeenCalled();
    expect(espiaIntervalo).not.toHaveBeenCalled();
    expect(espiaLoja).not.toHaveBeenCalled();
    expect(receiveToMain).not.toHaveBeenCalled();
    espiaTimer.mockRestore();
    espiaIntervalo.mockRestore();
  });

  it("I1: sem mudanca nada e gravado (nem a loja vazia/padrao da partida)", () => {
    vi.advanceTimersByTime(60000);
    expect(envios()).toHaveLength(0);
  });

  it("mudar templates manda Main.SAVE so com TEMPLATES e aliancaLeve, ~3 s depois", () => {
    templates.update((t: any) => ({
      ...t,
      t1: { ...t.t1, items: [{ style: "font-size: 90px" }] },
    }));
    vi.advanceTimersByTime(2900);
    expect(envios()).toHaveLength(0);
    vi.advanceTimersByTime(200);
    const e = envios();
    expect(e).toHaveLength(1);
    expect(Object.keys(e[0]).sort()).toEqual([
      "TEMPLATES",
      "closeWhenFinished",
      "customTriggers",
    ]);
    expect(e[0].customTriggers).toEqual({
      aliancaLeve: true,
      aliancaLeveN: expect.any(Number),
    });
  });

  it("M1: slide no ar por 60 s nao manda nada e nao monta o SETTINGS", () => {
    for (let i = 0; i < 120; i++) {
      outputs.update((o: any) => ({
        ...o,
        o1: { ...o.o1, out: { slide: { id: "s" + i } } },
      }));
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(5000);
    expect(envios()).toHaveLength(0);
    expect(montarConfiguracoes).not.toHaveBeenCalled();
  });

  it("mudar outputs[id].style manda SETTINGS; mudar scriptureSettings manda SYNCED_SETTINGS", () => {
    outputs.update((o: any) => ({ ...o, o1: { ...o.o1, style: "s2" } }));
    vi.advanceTimersByTime(5000);
    expect(Object.keys(envios()[0])).toContain("SETTINGS");
    respostaLeve(["SETTINGS"]);
    scriptureSettings.set({ template: "m2" } as any);
    vi.advanceTimersByTime(5000);
    const e = envios();
    expect(e).toHaveLength(2);
    expect(e[1].SYNCED_SETTINGS.scriptureSettings).toEqual({ template: "m2" });
    expect(e[1].SETTINGS).toBeUndefined();
  });

  it("A1: variaveis e timers (Sirvo, mensagem de palco) nao disparam gravacao", () => {
    for (let i = 0; i < 10; i++) {
      variables.set({ sirvo_fim: { value: "+" + i } } as any);
      timers.set({ t: { name: "T", type: "counter", start: i } } as any);
      vi.advanceTimersByTime(10000);
    }
    expect(envios()).toHaveLength(0);
  });

  // salvar logo ampliado (leva 32, decisao 3 do André): a MEDIA entra (antes o I5 dizia "mudar so media nao manda nada")
  it("media: so `tracks` ou cache de leitura nao manda nada; volume manda MEDIA depois de 10 s sem slide", () => {
    media.set({ "C:/a.mp4": { tracks: [{ lang: "pt" }], info: { d: 1 } } } as any);
    vi.advanceTimersByTime(20000);
    expect(envios()).toHaveLength(0);
    outputs.update((o: any) => ({ ...o, o1: { ...o.o1, out: { slide: { id: "x" } } } }));
    media.set({ "C:/a.mp4": { tracks: [{ lang: "pt" }], volume: 40 } } as any);
    vi.advanceTimersByTime(9000);
    expect(envios()).toHaveLength(0);
    vi.advanceTimersByTime(1500);
    const e = envios();
    expect(e).toHaveLength(1);
    expect(e[0].MEDIA).toEqual({ "C:/a.mp4": { tracks: [{ lang: "pt" }], volume: 40 } });
    expect(e[0].SETTINGS).toBeUndefined();
  });

  it("mudanca que volta ao valor gravado: decide gravar mas nao manda IPC", () => {
    templates.set(JSON.parse(JSON.stringify(get(templates))));
    vi.advanceTimersByTime(10000);
    expect(envios()).toHaveLength(0);
  });

  it("M2: com save completo em voo espera; passados 15 s segue", () => {
    m.emVoo = true;
    language.set("en");
    vi.advanceTimersByTime(14000);
    expect(envios()).toHaveLength(0);
    vi.advanceTimersByTime(5000);
    expect(envios()).toHaveLength(1);
  });

  it("popup initialize segura a gravacao", () => {
    activePopup.set("initialize");
    language.set("en");
    vi.advanceTimersByTime(20000);
    expect(envios()).toHaveLength(0);
    activePopup.set(null);
    vi.advanceTimersByTime(1000);
    expect(envios()).toHaveLength(1);
  });

  it("B2: SAVE2 leve com falha em TEMPLATES vira ERRO 'gravar-config' em pt-BR; a chave tenta de novo em 30 s", () => {
    templates.set({ t1: { name: "Outro" } } as any);
    vi.advanceTimersByTime(4000);
    respostaLeve(
      ["TEMPLATES"],
      [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }],
    );
    expect(avisar).toHaveBeenCalledWith(
      expect.stringContaining(
        "Não consegui gravar os modelos (templates.json)",
      ),
      "erro",
      "gravar-config",
      { soma: false, unicoNoHistorico: true },
    );
    expect(ultimaGravacaoLeve.falhas).toBe(1);
    vi.advanceTimersByTime(29000);
    expect(envios()).toHaveLength(1);
    vi.advanceTimersByTime(2000);
    expect(envios()).toHaveLength(2);
    expect(envios()[1].TEMPLATES).toEqual({ t1: { name: "Outro" } });
  });

  it("B2: SAVE2 leve so de SETTINGS nao apaga a falha de TEMPLATES; o SAVE2 completo com sucesso apaga", () => {
    templates.set({ t1: { name: "Outro" } } as any);
    vi.advanceTimersByTime(4000);
    respostaLeve(
      ["TEMPLATES"],
      [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }],
    );
    (resolverAviso as any).mockClear();
    respostaLeve(["SETTINGS"]);
    expect(resolverAviso).not.toHaveBeenCalled();
    respostaCompleta();
    expect(resolverAviso).toHaveBeenCalledWith("gravar-config");
  });

  it("M-2: excecao no main numa leve (falha 'geral', chaves []) nao conta como gravada: tenta de novo em 30 s", () => {
    templates.set({ t1: { name: "Outro" } } as any);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1);
    save2({
      closeWhenFinished: false,
      customTriggers: {
        aliancaLeve: true,
        aliancaLeveN: nDaLeve(),
        aliancaChaves: [],
        aliancaFalhas: [{ chave: "geral", arquivo: "", erro: "boom" }],
      },
    });
    expect(avisar).toHaveBeenCalledWith(
      expect.stringContaining("os dados"),
      "erro",
      "gravar-config",
      { soma: false, unicoNoHistorico: true },
    );
    vi.advanceTimersByTime(29000);
    expect(envios()).toHaveLength(1);
    vi.advanceTimersByTime(2000);
    expect(envios()).toHaveLength(2);
    expect(envios()[1].TEMPLATES).toEqual({ t1: { name: "Outro" } });
  });

  it("M-3: quando parte das falhas some, o aviso e reescrito so com o que sobrou", () => {
    templates.set({ t1: { name: "Outro" } } as any);
    special.set({ a: 2 });
    vi.advanceTimersByTime(4000);
    respostaLeve(
      ["TEMPLATES", "SETTINGS"],
      [
        { chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" },
        { chave: "SETTINGS", arquivo: "settings.json", erro: "EBUSY" },
      ],
    );
    expect((avisar as any).mock.calls.at(-1)[0]).toContain("os modelos");
    expect((avisar as any).mock.calls.at(-1)[0]).toContain("settings.json");
    (avisar as any).mockClear();
    respostaLeve(["TEMPLATES"]);
    expect(avisar).toHaveBeenCalledTimes(1);
    const texto = (avisar as any).mock.calls[0][0];
    expect(texto).not.toContain("os modelos");
    expect(texto).toContain("settings.json");
    (avisar as any).mockClear();
    respostaLeve(["TEMPLATES"]);
    expect(avisar).not.toHaveBeenCalled(); // mesmo texto: nao avisa de novo
  });

  it("M2: depois do SAVE2 completo a proxima mudanca manda a chave mesmo com o mesmo conteudo (gravadas esquecidas)", () => {
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(4000);
    respostaLeve(["TEMPLATES"]);
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1); // igual ao gravado: nao manda
    respostaCompleta();
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(2);
  });

  it("mudanca durante a gravacao leve vira outra rodada depois da resposta", () => {
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(4000);
    templates.set({ t1: { name: "B" } } as any);
    vi.advanceTimersByTime(10000);
    expect(envios()).toHaveLength(1);
    respostaLeve(["TEMPLATES"]);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(2);
    expect(envios()[1].TEMPLATES).toEqual({ t1: { name: "B" } });
  });

  it("A4: leve sem resposta em 30 s: solta e manda de novo", () => {
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1);
    vi.advanceTimersByTime(30000);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(2);
  });

  it("nunca chama saved.set no caminho normal", () => {
    const espia = vi.spyOn(saved, "set");
    templates.set({ t1: { name: "A" } } as any);
    language.set("en");
    vi.advanceTimersByTime(4000);
    respostaLeve(
      ["TEMPLATES", "SETTINGS"],
      [{ chave: "TEMPLATES", arquivo: "templates.json", erro: "EBUSY" }],
    );
    respostaCompleta();
    vi.advanceTimersByTime(60000);
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  });

  it("desligar solta o ouvinte e para de gravar", () => {
    parar?.();
    parar = null;
    expect([...m.ouvintes.values()].some((o) => o.canal === ToMain.SAVE2)).toBe(
      false,
    );
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(10000);
    expect(envios()).toHaveLength(0);
  });

  it("guarda: toda chave do SETTINGS do save.ts esta nos gatilhos, em outputs ou na lista de fora de proposito", () => {
    const fonte = readFileSync("src/frontend/utils/save.ts", "utf8");
    const ini = fonte.indexOf(
      "const settings: { [key in SaveListSettings]: any } = {",
    );
    const fim = fonte.indexOf("const syncedSettings", ini);
    expect(ini).toBeGreaterThan(0);
    const chaves = [...fonte.slice(ini, fim).matchAll(/^\s+(\w+):/gm)].map(
      (x) => x[1],
    );
    expect(chaves.length).toBeGreaterThan(30);
    const cobertas = new Set([
      ...Object.keys(LOJAS_DO_SETTINGS),
      ...SETTINGS_A_PARTE,
      ...SETTINGS_FORA_DOS_GATILHOS,
    ]);
    expect(chaves.filter((k) => !cobertas.has(k))).toEqual([]);
  });
});

describe("salvar logo ampliado (musicas, lista, estrutura, configuracoes de som/OBS)", () => {
  it("ir ao ar 40x (timestamps.used e modified sobem no cache e na lista) nao manda nada", () => {
    for (let i = 0; i < 40; i++) {
      irAoAr(i % 2 ? "s1" : "s2");
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(130000);
    expect(envios()).toHaveLength(0);
  });

  it("editar a letra manda so aquela musica, inteira, em showsCache (sem SHOWS: a lista nao mudou)", () => {
    editar("s1", "letra nova");
    vi.advanceTimersByTime(4000);
    const e = envios();
    expect(e).toHaveLength(1);
    expect(Object.keys(e[0].showsCache)).toEqual(["s1"]);
    expect(e[0].showsCache.s1.slides.a.items[0].lines[0].text[0].value).toBe("letra nova");
    expect(e[0].SHOWS).toBeUndefined();
  });

  it("com slide recente a musica espera 10 s sem slide novo; slide a cada 5 s segura ate o teto de 2 min", () => {
    editar("s1", "letra nova");
    for (let i = 0; i < 20; i++) {
      irAoAr("s2");
      vi.advanceTimersByTime(5000);
    }
    expect(envios()).toHaveLength(0); // 100 s
    for (let i = 0; i < 4; i++) {
      irAoAr("s2");
      vi.advanceTimersByTime(5000);
    }
    // passou de 2 min: grava na primeira folga de 1,5 s depois de um slide
    expect(envios()).toHaveLength(1);
    expect(Object.keys(envios()[0].showsCache)).toEqual(["s1"]);
  });

  it("depois de gravada, ir ao ar nao manda de novo; editar de novo manda", () => {
    editar("s1", "v2");
    vi.advanceTimersByTime(4000);
    respostaMusicas(["s1"]);
    for (let i = 0; i < 10; i++) {
      irAoAr("s1");
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(20000);
    expect(envios()).toHaveLength(1);
    editar("s1", "v3");
    vi.advanceTimersByTime(14000);
    expect(envios()).toHaveLength(2);
  });

  it("musica com falha continua candidata e tenta de novo em 30 s", () => {
    editar("s1", "v2");
    vi.advanceTimersByTime(4000);
    respostaMusicas([], { aliancaFalhas: [{ chave: "SHOW", id: "s1", arquivo: "Hino.show", erro: "no_write" }] });
    vi.advanceTimersByTime(25000);
    expect(envios()).toHaveLength(1);
    vi.advanceTimersByTime(10000);
    expect(envios()).toHaveLength(2);
    expect(Object.keys(envios()[1].showsCache)).toEqual(["s1"]);
  });

  it("apagar -> leve em voo -> Ctrl+Z -> SAVE2 -> a proxima rodada manda a musica de volta", () => {
    const s2 = get(showsCache).s2;
    showsCache.update((c: any) => {
      const { s2: _x, ...r } = c;
      return r;
    });
    deletedShows.set([{ id: "s2", name: "Salmo" }]);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1);
    expect(envios()[0].deletedShows).toEqual([{ id: "s2", name: "Salmo" }]);
    expect(get(deletedShows)).toEqual([]); // a leve tomou posse
    showsCache.update((c: any) => ({ ...c, s2 })); // Ctrl+Z com a leve em voo
    respostaMusicas([]);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(2);
    expect(Object.keys(envios()[1].showsCache)).toEqual(["s2"]);
  });

  it("renomear com falha volta a loja juntando por id (A->B falhou + B->C novo = A->C)", () => {
    renamedShows.set([{ id: "s1", name: "B", oldName: "A" }]);
    vi.advanceTimersByTime(4000);
    expect(envios()[0].renamedShows).toEqual([{ id: "s1", name: "B", oldName: "A" }]);
    expect(get(renamedShows)).toEqual([]);
    renamedShows.set([{ id: "s1", name: "C", oldName: "B" }]);
    respostaMusicas([], { aliancaRenomearFalhou: [{ id: "s1", name: "B", oldName: "A" }] });
    expect(get(renamedShows)).toEqual([{ id: "s1", name: "C", oldName: "A" }]);
  });

  it("obsData.connected alternando nao manda; eqPreset novo manda SETTINGS", () => {
    for (let i = 0; i < 10; i++) {
      obsData.set({ enabled: true, connected: i % 2 === 0 });
      vi.advanceTimersByTime(5000);
    }
    expect(envios()).toHaveLength(0);
    eqPresets.set({ p1: { name: "Voz", bands: [] } } as any);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1);
    expect(envios()[0].SETTINGS.eqPresets).toEqual({ p1: { name: "Voz", bands: [] } });
  });

  it("t25 3d: estado de tela mudado (carona) + obsData.connected alternando nao manda o SETTINGS", () => {
    drawer.set({ height: 450, stored: null } as any); // nao e gatilho: so pega carona
    for (let i = 0; i < 10; i++) {
      obsData.set({ enabled: true, connected: i % 2 === 0 });
      irAoAr("s1");
      vi.advanceTimersByTime(3000);
    }
    vi.advanceTimersByTime(20000);
    expect(envios()).toHaveLength(0);
    obsData.set({ enabled: false, connected: false }); // configuracao de verdade: manda
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1);
    expect(envios()[0].SETTINGS.obsData.enabled).toBe(false);
  });

  it("B2: renomear sem subir o `modified` (biblioteca) manda a musica junto, com o nome novo", () => {
    showsCache.update((c: any) => ({ ...c, s2: { ...c.s2, name: "Salmo 23" } }));
    renamedShows.set([{ id: "s2", name: "Salmo 23", oldName: "Salmo" }]);
    vi.advanceTimersByTime(4000);
    const e = envios();
    expect(e).toHaveLength(1);
    expect(e[0].renamedShows).toEqual([{ id: "s2", name: "Salmo 23", oldName: "Salmo" }]);
    expect(Object.keys(e[0].showsCache)).toEqual(["s2"]);
    expect(e[0].showsCache.s2.name).toBe("Salmo 23");
  });

  it("B3: resposta leve atrasada (numero de outra leve) nao conta; a da leve em voo conta", () => {
    templates.set({ t1: { name: "A" } } as any);
    vi.advanceTimersByTime(4000);
    const n1 = nDaLeve();
    vi.advanceTimersByTime(30000); // prazo: solta e manda de novo
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(2);
    const n2 = nDaLeve();
    expect(n2).not.toBe(n1);
    // a resposta da 1a chega atrasada: nao pode soltar a 2a (que continua em voo)
    save2({
      closeWhenFinished: false,
      customTriggers: { aliancaLeve: true, aliancaLeveN: n1, aliancaChaves: ["TEMPLATES"], aliancaFalhas: [] },
    });
    templates.set({ t1: { name: "B" } } as any);
    vi.advanceTimersByTime(10000);
    expect(envios()).toHaveLength(2); // a 2a ainda em voo: nada sai
    respostaLeve(["TEMPLATES"]);
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(3);
    expect(envios()[2].TEMPLATES).toEqual({ t1: { name: "B" } });
  });

  it("B5: renomear que falha 3 vezes seguidas aparece na linha de avisos; some quando da certo", () => {
    const falhar = () =>
      respostaMusicas([], {
        aliancaRenomearFalhou: [{ id: "s2", name: "Hino", oldName: "Salmo" }],
        aliancaFalhas: [{ chave: "SHOW", id: "s2", arquivo: "Hino.show", erro: "outro_id" }],
      });
    const avisouRenomear = () => (avisar as any).mock.calls.some((c: any[]) => c[2] === "renomear-musica");
    renamedShows.set([{ id: "s2", name: "Hino", oldName: "Salmo" }]);
    vi.advanceTimersByTime(4000);
    falhar();
    expect(avisouRenomear()).toBe(false);
    vi.advanceTimersByTime(35000);
    falhar();
    vi.advanceTimersByTime(35000);
    falhar();
    expect(avisar).toHaveBeenCalledWith(expect.stringContaining("já existe outra música com esse nome"), "erro", "renomear-musica", { soma: false, unicoNoHistorico: true });
    vi.advanceTimersByTime(35000);
    respostaMusicas(["s2"]);
    expect(resolverAviso).toHaveBeenCalledWith("renomear-musica");
  });

  it("B7: depois do save completo, ir ao ar nao regrava a musica editada (a base andou)", () => {
    editar("s1", "v2");
    respostaCompleta(); // Ctrl+S antes da leve
    for (let i = 0; i < 6; i++) {
      irAoAr("s1");
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(20000);
    expect(envios()).toHaveLength(0);
  });

  it("estrutura: variavel nova manda SYNCED_SETTINGS; start/end de timer e valor de variavel do Sirvo nao", () => {
    timers.set({ t: { name: "T", type: "counter", start: 5, end: 9 } } as any);
    variables.set({ sirvo_fim: { name: "fim", type: "text", text: "10:00" } } as any);
    vi.advanceTimersByTime(20000);
    expect(envios()).toHaveLength(0);
    variables.update((v: any) => ({ ...v, v1: { name: "Contagem", type: "number", number: 0 } }));
    vi.advanceTimersByTime(4000);
    expect(envios()).toHaveLength(1);
    expect(envios()[0].SYNCED_SETTINGS.variables.v1.name).toBe("Contagem");
  });
});

describe("vigia do save travado (A4) e espera do fechar (N2)", () => {
  it("save completo em voo ha mais de 60 s: registra e volta 'nao salvo' uma vez", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    saved.set(true);
    const p = vigiarSaveTravado(5000);
    m.emVoo = true;
    vi.advanceTimersByTime(60000);
    expect(get(saved)).toBe(true);
    vi.advanceTimersByTime(10000); // o vigia ve o save em voo no primeiro passo (5 s) e conta 60 s dali
    expect(get(saved)).toBe(false);
    expect(erro).toHaveBeenCalledTimes(1);
    p();
    erro.mockRestore();
  });
  it("fechar com tudo salvo e save em voo mostra 'Fechando...'; sem save em voo nao mexe", () => {
    saved.set(true);
    mostrarEsperaDoFechar();
    expect(get(activePopup)).toBe(null);
    m.emVoo = true;
    mostrarEsperaDoFechar();
    expect(get(activePopup)).toBe("alert");
    expect(get(alertMessage)).toBe("actions.closing");
  });
});
