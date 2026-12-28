// O clique no "＋ Adicionar ao roteiro" da Biblia e tratado ANTES do da biblioteca: la o ＋ de #scripture_* nao tem destino e acende a falha
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ ordem: [] as string[], editar: vi.fn(), biblia: vi.fn(), biblioteca: vi.fn() }))
vi.mock("../../stores", () => ({ media: {}, mediaTags: {}, selected: {} }))
vi.mock("../../utils/aliancaEditarAcoes", () => ({ saidasDoMenu: () => [] }))
vi.mock("../../utils/aliancaEditarSaidas", () => ({ mostrarMandarSo: () => false }))
vi.mock("../../utils/aliancaPastasMidiaLogica", () => ({ PASTA_RAIZ: "", abaDaPasta: () => "", pastaDaMidia: () => "" }))
vi.mock("../../utils/aliancaPastasMidiaEstado", () => ({ mediaTagsComuns: () => [], pastas: {} }))
vi.mock("../../utils/aliancaPastasMidia", () => ({ alvosDoMenu: () => [] }))
vi.mock("../../utils/aliancaBibliaNoCulto", () => ({ bibliaNoMenu: m.biblia }))
vi.mock("./aliancaMenusBiblioteca", () => ({ acaoDaBiblioteca: m.biblioteca }))
// leva 33: a categoria de midia entra na cadeia antes da biblioteca; aqui ela nunca e dona do clique
vi.mock("./aliancaMenuCategoria", () => ({ acaoDaCategoria: () => false }))
// leva E: os itens do culto anterior entram na cadeia antes da biblioteca; aqui nunca sao donos do clique
vi.mock("./aliancaMenuCulto", () => ({ acaoDoCulto: () => false }))
// leva J: os blocos do roteiro entram na cadeia antes da biblioteca; aqui nunca sao donos do clique
vi.mock("./aliancaMenuRoteiro", () => ({ acaoDoRoteiro: () => false }))
vi.mock("./aliancaMenuMidia", () => ({ acaoDaMidia: () => false }))
// leva 47: apagar com pergunta entra na cadeia antes da biblioteca; aqui nunca e dono do clique
vi.mock("./aliancaMenuApagar", () => ({ acaoDeApagar: () => false }))
vi.mock("./aliancaMenusEditar", () => ({ acaoDeEditar: m.editar }))

import { acaoDoMenuAlianca } from "./aliancaMenusItens"

const chamada = { id: "alianca_roteiro", menu: {}, contextElem: null, sel: {} } as any

beforeEach(() => {
    m.ordem = []
    for (const [nome, f] of [
        ["editar", m.editar],
        ["biblia", m.biblia],
        ["biblioteca", m.biblioteca]
    ] as const) {
        f.mockReset()
        f.mockImplementation(() => {
            m.ordem.push(nome)
            return false
        })
    }
})

describe("acaoDoMenuAlianca: quem trata o clique", () => {
    it("a Biblia tratou: a biblioteca nem e chamada", () => {
        m.biblia.mockImplementation(() => (m.ordem.push("biblia"), true))
        expect(acaoDoMenuAlianca(chamada)).toBe(true)
        expect(m.ordem).toEqual(["editar", "biblia"])
    })
    it("nao era da Biblia: segue para a biblioteca, nessa ordem", () => {
        expect(acaoDoMenuAlianca(chamada)).toBe(false)
        expect(m.ordem).toEqual(["editar", "biblia", "biblioteca"])
    })
})
