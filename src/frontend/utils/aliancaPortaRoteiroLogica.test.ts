import { describe, expect, it } from "vitest"
import { avisoDeEntrada, chaveDoPedido, inserirNoFimDoRoteiro, refsValidas } from "./aliancaPortaRoteiroLogica"
import { ID_RODAPE } from "./aliancaSirvoProjeto"

const rodape: any = { id: ID_RODAPE, type: "section" }

describe("inserirNoFimDoRoteiro", () => {
    it("sem rodape do Sirvo: entra no fim, na ordem dada", () => {
        const vivos: any[] = [{ id: "a", type: "show" }]
        const r = inserirNoFimDoRoteiro(vivos, [
            { id: "C:/v.mp4", type: "video", name: "v" },
            { id: "C:/s.mp3", type: "audio", name: "s" }
        ])
        expect(r.pos).toBe(1)
        expect(r.lista.map((x) => x.id)).toEqual(["a", "C:/v.mp4", "C:/s.mp3"])
        expect(r.jaEstavam).toBe(0)
    })
    it("com rodape do Sirvo: todos entram ANTES dele (a mesma posicao do + do show)", () => {
        const vivos: any[] = [{ id: "a", type: "show" }, rodape, { id: "tirado", type: "show" }]
        const r = inserirNoFimDoRoteiro(vivos, [
            { id: "b", type: "show" },
            { id: "C:/f.jpg", type: "image", name: "f" }
        ])
        expect(r.pos).toBe(1)
        expect(r.lista.map((x) => x.id)).toEqual(["a", "b", "C:/f.jpg", ID_RODAPE, "tirado"])
    })
    it("nao muta a lista viva e conta o que ja estava (mesmo tipo e id; show sem type conta como show)", () => {
        const vivos: any[] = [{ id: "a" }, { id: "C:/v.mp4", type: "video" }]
        const copia = JSON.parse(JSON.stringify(vivos))
        const r = inserirNoFimDoRoteiro(vivos, [
            { id: "a", type: "show" },
            { id: "C:/v.mp4", type: "image" }
        ])
        expect(vivos).toEqual(copia)
        expect(r.jaEstavam).toBe(1)
        expect(r.lista).toHaveLength(4)
    })
    it("show entra so com id e tipo (o nome vem do show); midia leva o nome", () => {
        const r = inserirNoFimDoRoteiro(
            [],
            [
                { id: "s", type: "show", name: "Nome" },
                { id: "o", type: "overlay", name: "Logo" }
            ]
        )
        expect(r.lista).toEqual([
            { id: "s", type: "show" },
            { id: "o", type: "overlay", name: "Logo" }
        ])
    })
})

describe("refsValidas / chaveDoPedido / avisoDeEntrada", () => {
    it("tira o que nao tem id ou tipo e conta", () => {
        const r = refsValidas([{ id: "a", type: "show" }, null, { id: "", type: "video" }, { id: "b", type: "" } as any, undefined])
        expect(r.validas).toEqual([{ id: "a", type: "show" }])
        expect(r.tortos).toBe(4)
    })
    it("a chave muda com o conjunto e com a ordem", () => {
        expect(chaveDoPedido([{ id: "a", type: "show" }])).toBe("show:a")
        expect(
            chaveDoPedido([
                { id: "a", type: "show" },
                { id: "b", type: "audio" }
            ])
        ).not.toBe(
            chaveDoPedido([
                { id: "b", type: "audio" },
                { id: "a", type: "show" }
            ])
        )
    })
    it("o aviso diz o nome (1 item) ou quantos (varios), e o que ja estava", () => {
        expect(avisoDeEntrada([{ id: "a", type: "show", name: "Ao Teu Redor" }], 0)).toBe('"Ao Teu Redor" entrou no fim do roteiro')
        expect(avisoDeEntrada([{ id: "a", type: "show", name: "X" }], 1)).toContain("já estava")
        expect(
            avisoDeEntrada(
                [
                    { id: "a", type: "show" },
                    { id: "b", type: "show" }
                ],
                0
            )
        ).toBe("2 itens entraram no fim do roteiro")
        expect(
            avisoDeEntrada(
                [
                    { id: "a", type: "show" },
                    { id: "b", type: "show" },
                    { id: "c", type: "show" }
                ],
                2
            )
        ).toBe("3 itens entraram no fim do roteiro (2 já estavam)")
    })
})
