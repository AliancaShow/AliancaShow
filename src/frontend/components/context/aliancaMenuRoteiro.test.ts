// Leva J: "Novo bloco" em qualquer ponto do roteiro (cabeçalho do Sirvo, item, rodapé, espaço vazio)
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    history: vi.fn(),
    toast: vi.fn(),
    mover: vi.fn(() => Promise.resolve(true)),
    colar: vi.fn(),
    copiarBloco: vi.fn(),
    porNoBloco: vi.fn(),
    biblia: vi.fn(() => false),
    motivo: vi.fn<() => string | null>(() => null),
    opcoes: vi.fn()
}))
vi.mock("../../stores", async () => {
    const { writable } = await import("svelte/store")
    return {
        activeProject: writable("p1"),
        projects: writable({}),
        editingProjectTemplate: writable(false),
        overlays: writable({ ov1: { name: "Logo" } }),
        effects: writable({ ef1: { name: "Neve" } }),
        playerVideos: writable({
            pv1: { type: "youtube", id: "abc", name: "Clipe" }
        })
    }
})
vi.mock("../helpers/history", () => ({ history: m.history }))
vi.mock("../../utils/common", () => ({ newToast: m.toast }))
vi.mock("../../utils/aliancaFalha", () => ({ falhaAlta: vi.fn() }))
vi.mock("../../utils/aliancaSirvoConduzir", () => ({
    moverBlocoNoSirvo: m.mover
}))
vi.mock("../../utils/aliancaPortaRoteiro", () => ({
    porNoBloco: m.porNoBloco
}))
vi.mock("../../utils/aliancaBibliaNoCulto", () => ({
    bibliaNoBloco: m.biblia
}))
vi.mock("../../utils/aliancaGaveta", () => ({ motivoSemCulto: m.motivo }))
vi.mock("../../utils/aliancaEscolherBloco", () => ({
    opcoesDoCulto: m.opcoes,
    destinoDaOpcao: (o: any) => (o.cabecalhoId ? { cabecalhoId: o.cabecalhoId } : { semBlocos: true })
}))
vi.mock("../helpers/media", () => ({
    getExtension: (p: string) => p.slice(p.lastIndexOf(".") + 1),
    getMediaType: (e: string) => (e === "mp4" ? "video" : "image")
}))
vi.mock("../../utils/aliancaColarRoteiro", () => ({
    colarPeloMenu: m.colar,
    copiarBloco: m.copiarBloco,
    copiarItens: vi.fn(),
    temBlocoCopiado: () => true,
    temItensCopiados: () => false
}))

import { activeProject, projects } from "../../stores"
import { acaoDoRoteiro, criarItensDoRoteiro } from "./aliancaMenuRoteiro"
import { DO_ROTEIRO, NOVOS } from "./aliancaMenusBibliotecaLayouts"

const sec = (id: string) => ({ id, type: "section", name: id })
const lista = [sec("sirvo_a"), { id: "x", type: "show" }, sec("sirvo_b"), sec("sirvo_fim"), { id: "y", type: "show" }]
const alvo = (indice?: number, id?: string) => {
    if (indice === undefined) return { closest: () => null } as any
    const el: any = {
        getAttribute: (n: string) => (n === "data-indice" ? String(indice) : id)
    }
    return { closest: () => el } as any
}
const novo = (contextElem: any) => acaoDoRoteiro({ id: "alianca_novo_bloco", contextElem })

beforeEach(() => {
    m.history.mockReset()
    m.toast.mockReset()
    ;(activeProject as any).set("p1")
    ;(projects as any).set({ p1: { shows: lista, sirvo: { eventId: "e" } } })
})

describe("Novo bloco (leva J)", () => {
    it("só trata o próprio item", () => expect(acaoDoRoteiro({ id: "alianca_tirar", contextElem: null })).toBe(false))
    it("espaço vazio: antes do rodapé", () => {
        expect(novo(alvo())).toBe(true)
        expect(m.history.mock.calls[0][0].newData).toEqual({
            key: "shows",
            index: 3
        })
    })
    it("cabeçalho do Sirvo: depois do bloco dele (não recusa)", () => {
        novo(alvo(0, "sirvo_a"))
        expect(m.history.mock.calls[0][0].newData.index).toBe(2)
    })
    it("item abaixo do rodapé: antes do rodapé", () => {
        novo(alvo(4, "y"))
        expect(m.history.mock.calls[0][0].newData.index).toBe(3)
    })
    it("lista mudou com o menu aberto: avisa e não cria", () => {
        novo(alvo(1, "outro"))
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenCalledWith("O roteiro mudou. Abra o menu de novo.")
    })
    it("roteiro travado: recusa com o motivo", () => {
        ;(projects as any).set({ p1: { shows: lista, sectionsLocked: true } })
        novo(alvo())
        expect(m.history).not.toHaveBeenCalled()
        expect(m.toast.mock.calls[0][0]).toMatch(/travado/)
    })
    it("Subir/Descer no roteiro: pede ao Sirvo com o id do bloco", () => {
        expect(
            acaoDoRoteiro({
                id: "alianca_sirvo_descer",
                contextElem: alvo(2, "sirvo_b")
            })
        ).toBe(true)
        expect(m.mover).toHaveBeenCalledWith("b", "descer")
    })
    it("copiar e colar vão para aliancaColarRoteiro com o lugar do menu", () => {
        const el = alvo(1, "x")
        acaoDoRoteiro({ id: "alianca_copiar_bloco", contextElem: el })
        expect(m.copiarBloco).toHaveBeenCalledWith(el)
        acaoDoRoteiro({ id: "alianca_colar_fim", contextElem: el })
        expect(m.colar).toHaveBeenCalledWith(el, "fim")
    })
    it("os layouts: todo item e cabeçalho editável do roteiro têm Novo bloco; o do Sirvo, o rodapé e o vazio só ele", () => {
        for (const k of Object.keys(NOVOS).filter((k) => k.startsWith("project_") && !k.startsWith("project_leitura") && !k.endsWith("_outro") && !k.endsWith("_biblioteca"))) expect(NOVOS[k], k).toContain("alianca_novo_bloco")
        expect(NOVOS.project_section_sirvo).toEqual(["alianca_sirvo_subir", "alianca_sirvo_descer", "SEPARATOR", "alianca_copiar_bloco", "alianca_colar_bloco", "alianca_colar_aqui", "SEPARATOR", "alianca_novo_bloco"])
        expect(NOVOS.project_section_rodape).toEqual(["alianca_colar_fim", "SEPARATOR", "alianca_novo_bloco"])
        expect(NOVOS.project_roteiro).toEqual(["alianca_colar_fim", "SEPARATOR", "alianca_novo_bloco"])
        expect(NOVOS.project_leitura_section).toEqual(["alianca_copiar_bloco"])
        expect(NOVOS.project_leitura).toEqual(["alianca_copiar"])
        expect(DO_ROTEIRO).toEqual(["project_section_sirvo", "project_section_rodape", "project_roteiro", "project_leitura_section", "project_leitura"])
        // só leitura nunca cola nem cria
        for (const k of Object.keys(NOVOS).filter((k) => k.startsWith("project_leitura")))
            expect(
                NOVOS[k].filter((i) => i.startsWith("alianca_colar")),
                k
            ).toEqual([])
        for (const k of Object.keys(NOVOS).filter((k) => k.startsWith("project_leitura"))) expect(NOVOS[k], k).not.toContain("alianca_novo_bloco")
    })
})

describe("Adicionar ao roteiro → bloco (leva J, fatia 2)", () => {
    const itens = criarItensDoRoteiro(() => null)
    const OPCOES = [
        { nome: "Louvor", rotulo: "Louvor", cabecalhoId: "sirvo_a" },
        {
            nome: "Palavra",
            rotulo: "Palavra · no ar",
            cabecalhoId: "sirvo_b",
            noAr: true
        }
    ]
    const elem = (classe: string, attrs: Record<string, string> = {}) =>
        ({
            classList: ["context", classe],
            getAttribute: (n: string) => attrs[n] ?? null,
            closest: (q: string) => (q.includes("data-") ? { getAttribute: (n: string) => attrs[n] ?? null } : null)
        }) as any
    beforeEach(() => {
        m.porNoBloco.mockReset()
        m.biblia.mockReset().mockReturnValue(false)
        m.motivo.mockReset().mockReturnValue(null)
        m.opcoes.mockReset().mockReturnValue(OPCOES)
    })
    it("o submenu lista os blocos do culto aberto (um rótulo por vaga)", () => {
        expect(itens.alianca_roteiro.items).toEqual(["alianca_bloco_0", "alianca_bloco_1"])
        expect(itens.alianca_bloco_1.label).toBe("Palavra · no ar")
    })
    it("sem culto: sem submenu, e o clique diz o motivo", () => {
        m.motivo.mockReturnValue("abra um culto primeiro")
        expect(itens.alianca_roteiro.items).toBeUndefined()
        expect(
            acaoDoRoteiro({
                id: "alianca_roteiro",
                contextElem: elem("#show_drawer")
            })
        ).toBe(true)
        expect(m.toast).toHaveBeenLastCalledWith("Não entrou no roteiro: abra um culto primeiro")
    })
    it("música da biblioteca: entra no fim do bloco da vaga", () => {
        void itens.alianca_roteiro.items
        acaoDoRoteiro({
            id: "alianca_bloco_1",
            contextElem: elem("#show_drawer", {
                "data-show": "s1",
                "data-menu-titulo": "Grande é o Senhor"
            })
        })
        expect(m.porNoBloco).toHaveBeenCalledWith([{ id: "s1", type: "show", name: "Grande é o Senhor" }], { cabecalhoId: "sirvo_b" })
    })
    it("mídia, áudio e overlay: pela seleção", () => {
        void itens.alianca_roteiro.items
        acaoDoRoteiro({
            id: "alianca_bloco_0",
            contextElem: elem("#media_card"),
            sel: { id: "media", data: [{ path: "C:/v.mp4", name: "v" }] }
        })
        expect(m.porNoBloco).toHaveBeenLastCalledWith([{ id: "C:/v.mp4", name: "v", type: "video" }], { cabecalhoId: "sirvo_a" })
        acaoDoRoteiro({
            id: "alianca_bloco_0",
            contextElem: elem("#audio_button"),
            sel: { id: "audio", data: [{ path: "C:/a.mp3", name: "a" }] }
        })
        expect(m.porNoBloco).toHaveBeenLastCalledWith([{ id: "C:/a.mp3", name: "a", type: "audio" }], { cabecalhoId: "sirvo_a" })
        acaoDoRoteiro({
            id: "alianca_bloco_0",
            contextElem: elem("#overlay_card"),
            sel: { id: "overlay", data: ["ov1"] }
        })
        expect(m.porNoBloco).toHaveBeenLastCalledWith([{ id: "ov1", name: "Logo", type: "overlay" }], { cabecalhoId: "sirvo_a" })
    })
    it("revisão B6: efeito, câmera e vídeo online com os mesmos dados do soltar", () => {
        void itens.alianca_roteiro.items
        acaoDoRoteiro({
            id: "alianca_bloco_0",
            contextElem: elem("#effect_card"),
            sel: { id: "effect", data: ["ef1"] }
        })
        expect(m.porNoBloco).toHaveBeenLastCalledWith([{ id: "ef1", name: "Neve", type: "effect" }], { cabecalhoId: "sirvo_a" })
        acaoDoRoteiro({
            id: "alianca_bloco_0",
            contextElem: elem("#camera_card"),
            sel: {
                id: "camera",
                data: [{ id: "c1", name: "Câmera 1", cameraGroup: "g" }]
            }
        })
        expect(m.porNoBloco).toHaveBeenLastCalledWith([{ id: "c1", name: "Câmera 1", type: "camera", data: { groupId: "g" } }], { cabecalhoId: "sirvo_a" })
        acaoDoRoteiro({
            id: "alianca_bloco_0",
            contextElem: elem("#player_button"),
            sel: { id: "player", data: ["pv1"] }
        })
        expect(m.porNoBloco).toHaveBeenLastCalledWith(
            [
                {
                    id: "pv1",
                    name: "Clipe",
                    type: "player",
                    data: { type: "youtube", id: "abc", name: "Clipe" }
                }
            ],
            { cabecalhoId: "sirvo_a" }
        )
        for (const k of ["effect_card", "effect_card_default", "camera_card", "player_button"]) expect(NOVOS[k], k).toContain("alianca_roteiro")
    })
    it("Bíblia: vai para bibliaNoBloco com o destino", () => {
        void itens.alianca_roteiro.items
        m.biblia.mockReturnValue(true)
        const el = elem("#scripture_verse")
        acaoDoRoteiro({ id: "alianca_bloco_1", contextElem: el })
        expect(m.biblia).toHaveBeenCalledWith(el, { cabecalhoId: "sirvo_b" })
        expect(m.porNoBloco).not.toHaveBeenCalled()
    })
    it("vaga que não existe mais: avisa, não põe", () => {
        m.opcoes.mockReturnValue([OPCOES[0]])
        void itens.alianca_roteiro.items
        acaoDoRoteiro({
            id: "alianca_bloco_1",
            contextElem: elem("#show_drawer", { "data-show": "s1" })
        })
        expect(m.porNoBloco).not.toHaveBeenCalled()
        expect(m.toast).toHaveBeenLastCalledWith("O roteiro mudou. Abra o menu de novo.")
    })
})
