// Leva K, parte B (B2/B6): o show novo pergunta o bloco (aliancaShowNovoNoBloco), com os stores e o histórico falsos. O seletor e a porta são
// os de verdade (aliancaEscolherBloco, aliancaPortaRoteiro); a JanelaConfirmar é simulada como ela age: escolher = trigger(i) e depois
// activePopup.set(null); Esc = popupData.set({}) e activePopup.set(null).
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    toast: vi.fn(),
    falha: vi.fn(),
    history: vi.fn()
}))
vi.mock("../stores", async () => {
    const { writable } = await import("svelte/store")
    return {
        activePopup: writable(null),
        activeProject: writable("c1"),
        activeShow: writable(null),
        popupData: writable({}),
        projects: writable({}),
        shows: writable({})
    }
})
vi.mock("./common", () => ({ newToast: m.toast }))
vi.mock("./aliancaFalha", () => ({ falhaAlta: m.falha }))
vi.mock("./aliancaGaveta", () => ({ motivoSemCulto: () => null }))
vi.mock("./aliancaSirvo", async () => {
    const { writable } = await import("svelte/store")
    return { sirvo: writable({ cultoId: null }), sirvoRoteiro: writable(null) }
})
vi.mock("../components/helpers/history", () => ({ history: m.history }))

import { get } from "svelte/store"
import { activePopup, activeProject, activeShow, popupData, projects, shows } from "../stores"
import { _zerarShowNovo, showNovoNoRoteiro } from "./aliancaShowNovoNoBloco"
import { escolherBloco } from "./aliancaEscolherBloco"

const sec = (id: string, name: string) => ({ id, type: "section", name })
const item = (id: string) => ({ id, type: "show" })
const tarefa = () => new Promise((r) => setTimeout(r, 0))
const assentar = async () => {
    for (let i = 0; i < 4; i++) await tarefa()
}
const seletor = () => (get(popupData) as any)?.blocos || null
const roteiro = () => ((get(projects) as any).c1.shows as any[]).map((s) => s.id).join(" ")
/** o operador escolhe a linha i (como a JanelaConfirmar faz) */
const escolher = (i: number) => {
    ;(get(popupData) as any).trigger(i)
    activePopup.set(null)
}
/** Esc / clique fora */
const esc = () => {
    popupData.set({})
    activePopup.set(null)
}
/** um show criado agora (o que o historyHelpers.select faz antes do gancho) */
const criar = (id: string, nome: string) => {
    shows.update((a: any) => ({ ...a, [id]: { name: nome } }))
    activeShow.set({ id, type: "show" } as any)
    showNovoNoRoteiro({ id, nome, projetoId: "c1" })
}

beforeEach(() => {
    _zerarShowNovo()
    for (const f of [m.toast, m.falha, m.history]) f.mockReset()
    // o histórico falso aplica o "shows" no projeto (como o historyActions)
    m.history.mockImplementation((h: any) => {
        if (h.newData?.key === "shows") projects.update((a: any) => ({ ...a, [h.oldData.id]: { ...a[h.oldData.id], shows: h.newData.data } }))
    })
    activePopup.set(null)
    activeProject.set("c1")
    activeShow.set(null)
    popupData.set({})
    shows.set({})
    projects.set({ c1: { name: "Culto", shows: [sec("a", "Abertura"), item("x"), sec("b", "Louvor")] } } as any)
})

describe("o show novo pergunta o bloco", () => {
    it("nada acontece na mesma tarefa; no setTimeout 0 o seletor abre SEM nada marcado; escolheu → 1 entrada de histórico e activeShow.index", async () => {
        criar("n1", "Nova")
        expect(get(activePopup)).toBe(null)
        await assentar()
        expect(get(activePopup)).toBe("confirm")
        expect(seletor().marcada).toBe(null)
        expect(seletor().subtitulo).toBe("Nova")
        escolher(1) // Louvor
        await assentar()
        expect(m.history).toHaveBeenCalledTimes(1)
        expect(roteiro()).toBe("a x b n1")
        expect((get(activeShow) as any).index).toBe(3)
        expect(m.falha).not.toHaveBeenCalled()
    })

    it("com UM bloco só, ainda nada marcado (Enter sozinho não põe)", async () => {
        projects.set({ c1: { shows: [sec("a", "Abertura")] } } as any)
        criar("n1", "Nova")
        await assentar()
        expect(seletor().opcoes).toHaveLength(1)
        expect(seletor().marcada).toBe(null)
    })

    it("3 pedidos → 3 seletores em sequência (FIFO), nunca dois ao mesmo tempo", async () => {
        criar("n1", "Um")
        criar("n2", "Dois")
        criar("n3", "Três")
        await assentar()
        expect(seletor().subtitulo).toBe("Um")
        escolher(0)
        await assentar()
        expect(seletor().subtitulo).toBe("Dois")
        expect(seletor().marcada).toBe(null)
        escolher(1)
        await assentar()
        expect(seletor().subtitulo).toBe("Três")
        escolher(0)
        await assentar()
        expect(get(activePopup)).toBe(null)
        expect(roteiro()).toBe("a x n1 n3 b n2")
        expect(m.history).toHaveBeenCalledTimes(3)
    })

    it("setTempShows no meio (pedido + activePopup.set(null) na mesma tarefa) não cancela o 1º: ele reabre, e o 2º vem depois", async () => {
        criar("n1", "Um")
        await assentar()
        expect(seletor().subtitulo).toBe("Um")
        // a importação assíncrona: history (→ gancho) e logo depois fecha a janela dela, tudo na mesma tarefa
        criar("n2", "Dois")
        activePopup.set(null)
        await assentar()
        expect(m.toast).toHaveBeenCalledWith("O seletor foi fechado por outra janela; abrindo de novo")
        expect(get(activePopup)).toBe("confirm")
        expect(seletor().subtitulo).toBe("Um")
        escolher(0)
        await assentar()
        expect(seletor().subtitulo).toBe("Dois")
        esc()
        await assentar()
        expect(roteiro()).toBe("a x n1 b")
        expect(m.toast).toHaveBeenLastCalledWith('"Dois" ficou só na biblioteca (não entrou no roteiro)')
        expect(m.falha).not.toHaveBeenCalled()
    })

    it("o seletor de OUTRA porta (Enter da Bíblia, Ctrl+K) fechado por um criador: recusa ALTA, nunca um cancelar calado; o show novo segue", async () => {
        const daBiblia = escolherBloco({ subtitulo: "Jó 3:16" })
        expect(get(activePopup)).toBe("confirm")
        // a importação assíncrona: history (→ gancho) e logo depois fecha a janela, tudo na mesma tarefa
        criar("n2", "Dois")
        activePopup.set(null)
        expect(await daBiblia).toBe(null)
        expect(m.toast).toHaveBeenCalledWith('Não entrou no roteiro: "Jó 3:16". Um show novo chegou e fechou a escolha do bloco; escolha de novo.')
        expect(m.falha).toHaveBeenCalledWith("escolher-bloco", expect.stringContaining("Jó 3:16"))
        await assentar()
        expect(seletor().subtitulo).toBe("Dois")
        esc()
        await assentar()
    })

    it("o Esc do operador no seletor de outra porta continua um cancelar quieto", async () => {
        const daBiblia = escolherBloco({ subtitulo: "Jó 3:16" })
        await tarefa()
        esc()
        expect(await daBiblia).toBe(null)
        expect(m.toast).not.toHaveBeenCalled()
        expect(m.falha).not.toHaveBeenCalled()
    })

    it("Esc do operador: cancelou, roteiro igual, aviso; zero escrita", async () => {
        criar("n1", "Nova")
        await assentar()
        esc()
        await assentar()
        expect(roteiro()).toBe("a x b")
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenCalledWith('"Nova" ficou só na biblioteca (não entrou no roteiro)')
        expect(m.falha).not.toHaveBeenCalled()
    })

    it("popup do operador aberto na criação (Ajustes): falha alta na hora, nenhum seletor, zero escrita", async () => {
        activePopup.set("settings" as any)
        criar("n1", "Nova")
        await assentar()
        expect(get(activePopup)).toBe("settings")
        expect(seletor()).toBe(null)
        expect(m.history).not.toHaveBeenCalled()
        expect(m.falha).toHaveBeenCalledTimes(1)
        expect(m.toast).toHaveBeenCalledWith('"Nova" foi criado na biblioteca e NÃO entrou no roteiro: feche a janela e use botão direito → Adicionar ao roteiro')
    })

    it("outra janela abre por cima do seletor: falha alta, show na biblioteca, a fila segue", async () => {
        criar("n1", "Um")
        criar("n2", "Dois")
        await assentar()
        activePopup.set("settings" as any)
        await assentar()
        expect(m.falha).toHaveBeenCalled()
        expect(m.toast.mock.calls.map((c) => c[0])).toContain('"Um" ficou só na biblioteca: outra janela abriu por cima do seletor (botão direito → Adicionar ao roteiro)')
        // o 2º confere de novo quando a fila avança: a janela continua aberta → falha alta para ele também, sem seletor por cima
        expect(get(activePopup)).toBe("settings")
        expect(m.history).not.toHaveBeenCalled()
    })

    it("culto trocado antes de abrir: recusa com aviso", async () => {
        criar("n1", "Nova")
        activeProject.set("c2")
        await assentar()
        expect(seletor()).toBe(null)
        expect(m.toast).toHaveBeenCalledWith('"Nova" ficou só na biblioteca: o culto aberto mudou (botão direito → Adicionar ao roteiro)')
        expect(m.history).not.toHaveBeenCalled()
    })

    it("culto trocado COM o seletor aberto (Sirvo ou operador): escolheu, mas recusa com aviso e nada entra no culto velho", async () => {
        criar("n1", "Nova")
        await assentar()
        expect(get(activePopup)).toBe("confirm")
        activeProject.set("c2")
        escolher(1)
        await assentar()
        expect(m.history).not.toHaveBeenCalled()
        expect(roteiro()).toBe("a x b")
        expect(m.toast).toHaveBeenCalledWith('"Nova" ficou só na biblioteca: o culto aberto mudou (botão direito → Adicionar ao roteiro)')
    })

    it("show desfeito antes de abrir (Ctrl+Z): aviso, nenhum seletor", async () => {
        criar("n1", "Nova")
        shows.set({})
        await assentar()
        expect(seletor()).toBe(null)
        expect(m.toast).toHaveBeenCalledWith('"Nova" não está mais na biblioteca: nada entrou no roteiro')
    })

    it("show apagado com o seletor aberto: escolheu, mas nada entra", async () => {
        criar("n1", "Nova")
        await assentar()
        shows.set({})
        escolher(0)
        await assentar()
        expect(m.history).not.toHaveBeenCalled()
        expect(roteiro()).toBe("a x b")
    })
})
