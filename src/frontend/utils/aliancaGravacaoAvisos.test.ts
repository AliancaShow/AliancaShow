// leva B (I4): SHOW2 `no_write` deixa "nao salvo"; o ligar da gravacao liga o salvar logo e o desligar solta tudo.
import { get } from "svelte/store"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ ouvintes: new Map<string, (d: any) => void>(), paradas: { logo: vi.fn(), vigia: vi.fn(), fechar: vi.fn() } }))
vi.mock("../IPC/main", () => ({
    receiveToMain: vi.fn((_c: string, cb: any) => {
        m.ouvintes.set("show2", cb)
        return "show2"
    }),
    destroyMain: vi.fn((id: string) => m.ouvintes.delete(id))
}))
vi.mock("./aliancaAvisos", () => ({ avisar: vi.fn() }))
vi.mock("./aliancaSalvarLogo", () => ({
    ligarSalvarLogo: vi.fn(() => m.paradas.logo),
    vigiarSaveTravado: vi.fn(() => m.paradas.vigia),
    ligarAvisoDoFechar: vi.fn(() => m.paradas.fechar)
}))

import { saved, shows } from "../stores"
import { ligarGravacaoNosAvisos } from "./aliancaGravacaoAvisos"
import { ligarAvisoDoFechar, ligarSalvarLogo, vigiarSaveTravado } from "./aliancaSalvarLogo"

beforeEach(() => {
    vi.clearAllMocks()
    m.ouvintes.clear()
    shows.set({ m1: { name: "Musica" } } as any)
    saved.set(true)
})

describe("ligarGravacaoNosAvisos", () => {
    it("SHOW2 no_write deixa saved=false; outro_id nao mexe em saved", () => {
        const parar = ligarGravacaoNosAvisos()
        m.ouvintes.get("show2")!({ error: "outro_id", id: "m1" })
        expect(get(saved)).toBe(true)
        m.ouvintes.get("show2")!({ error: "no_write", id: "m1" })
        expect(get(saved)).toBe(false)
        parar()
    })
    it("N4: no_write da Biblia (id fora de shows) tambem deixa nao salvo", () => {
        const parar = ligarGravacaoNosAvisos()
        m.ouvintes.get("show2")!({ error: "no_write", id: "biblia-x" })
        expect(get(saved)).toBe(false)
        parar()
    })
    it("ligar liga o salvar logo, o vigia do save travado e a espera do fechar; desligar solta tudo", () => {
        const parar = ligarGravacaoNosAvisos()
        expect(ligarSalvarLogo).toHaveBeenCalledTimes(1)
        expect(vigiarSaveTravado).toHaveBeenCalledTimes(1)
        expect(ligarAvisoDoFechar).toHaveBeenCalledTimes(1)
        parar()
        expect(m.ouvintes.size).toBe(0)
        expect(m.paradas.logo).toHaveBeenCalledTimes(1)
        expect(m.paradas.vigia).toHaveBeenCalledTimes(1)
        expect(m.paradas.fechar).toHaveBeenCalledTimes(1)
    })
})
