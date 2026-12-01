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
  drawer,
  language,
  media,
  outputs,
  saved,
  scriptureSettings,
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
const save2 = (dados: any) => {
  for (const o of m.ouvintes.values())
    if (o.canal === ToMain.SAVE2) o.cb(dados);
};
const respostaLeve = (chaves: string[], falhas: any[] = []) =>
  save2({
    closeWhenFinished: false,
    customTriggers: {
      aliancaLeve: true,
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
  timers.set({});
  media.set({});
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
    expect(e[0].customTriggers).toEqual({ aliancaLeve: true });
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
      timers.set({ t: { start: i } } as any);
      vi.advanceTimersByTime(10000);
    }
    expect(envios()).toHaveLength(0);
  });

  it("I5: mudar so `media` nao manda nada", () => {
    media.set({ "C:/a.mp4": { volume: 40 } } as any);
    vi.advanceTimersByTime(10000);
    expect(envios()).toHaveLength(0);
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
      "outputs",
      ...SETTINGS_FORA_DOS_GATILHOS,
    ]);
    expect(chaves.filter((k) => !cobertas.has(k))).toEqual([]);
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
