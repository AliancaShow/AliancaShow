import { describe, expect, it } from "vitest"
import { avisoDeEntrada, chaveDoPedido, inserirNoBloco, refsValidas } from "./aliancaPortaRoteiroLogica"
import { ID_RODAPE } from "./aliancaSirvoProjeto"

const rodape: any = { id: ID_RODAPE, type: "section" }
const sec = (id: string, name = id): any => ({ id, type: "section", name })

// leva J (André 14/dez): nada entra mais "no fim do roteiro"; entra no fim do bloco escolhido
describe("inserirNoBloco", () => {
    const vivos: any[] = [sec("louvor", "Louvor"), { id: "a", type: "show" }, sec("palavra", "Palavra"), { id: "b", type: "show" }, rodape, { id: "cauda", type: "show" }]

    it("entra no FIM do bloco, na ordem dada, antes da próxima seção", () => {
        const r = inserirNoBloco(
            vivos,
            [
                { id: "C:/v.mp4", type: "video", name: "v" },
                { id: "s", type: "show" }
            ],
            { cabecalhoId: "louvor" }
        ) as any
        expect(r.pos).toBe(2)
        expect(r.bloco).toBe("Louvor")
        expect(r.lista.map((x: any) => x.id)).toEqual(["louvor", "a", "C:/v.mp4", "s", "palavra", "b", ID_RODAPE, "cauda"])
    })
    it("o último bloco acaba no rodapé", () => {
        const r = inserirNoBloco(vivos, [{ id: "s", type: "show" }], {
            cabecalhoId: "palavra"
        }) as any
        expect(r.lista.map((x: any) => x.id)).toEqual(["louvor", "a", "palavra", "b", "s", ID_RODAPE, "cauda"])
    })
    it("culto sem blocos: antes do rodapé (ou no fim)", () => {
        expect((inserirNoBloco([{ id: "a", type: "show" }, rodape], [{ id: "s", type: "show" }], { semBlocos: true }) as any).pos).toBe(1)
        expect((inserirNoBloco([{ id: "a", type: "show" }], [{ id: "s", type: "show" }], { semBlocos: true }) as any).pos).toBe(1)
    })
    it("revisão B3: escolheu 'sem blocos' e o culto ganhou blocos: recusa", () => {
        expect(inserirNoBloco(vivos, [{ id: "s", type: "show" }], { semBlocos: true })).toEqual({
            recusa: "o roteiro mudou e agora tem blocos. Escolha de novo."
        })
    })
    it("o bloco sumiu: recusa (nunca põe em outro lugar)", () => {
        expect(
            inserirNoBloco(vivos, [{ id: "s", type: "show" }], {
                cabecalhoId: "sumiu"
            })
        ).toEqual({
            recusa: "o roteiro mudou e esse bloco não existe mais. Escolha de novo."
        })
    })
    it("não muta a lista viva; conta o que já estava; show só com id e tipo; `data` vai junto (câmera, player)", () => {
        const copia = JSON.parse(JSON.stringify(vivos))
        const r = inserirNoBloco(
            vivos,
            [
                { id: "a", type: "show", name: "Nome" },
                { id: "cam", type: "camera", name: "Câmera", data: { groupId: "g" } }
            ],
            { cabecalhoId: "palavra" }
        ) as any
        expect(vivos).toEqual(copia)
        expect(r.jaEstavam).toBe(1)
        expect(r.lista.slice(4, 6)).toEqual([
            { id: "a", type: "show" },
            { id: "cam", type: "camera", name: "Câmera", data: { groupId: "g" } }
        ])
    })
})

describe("refsValidas / chaveDoPedido / avisoDeEntrada", () => {
    it("tira o que nao tem id ou tipo e conta", () => {
        const r = refsValidas([{ id: "a", type: "show" }, null, { id: "", type: "video" }, { id: "b", type: "" } as any, undefined])
        expect(r.validas).toEqual([{ id: "a", type: "show" }])
        expect(r.tortos).toBe(4)
    })
    it("a chave muda com o conjunto, com a ordem e com o bloco", () => {
        const a = [{ id: "a", type: "show" }]
        expect(chaveDoPedido(a)).toBe("show:a")
        expect(chaveDoPedido(a, { cabecalhoId: "x" })).not.toBe(chaveDoPedido(a, { cabecalhoId: "y" }))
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
    it("o aviso diz o nome (1 item) ou quantos (varios), o bloco e o que ja estava", () => {
        expect(avisoDeEntrada([{ id: "a", type: "show", name: "Lírios" }], 0, "Louvor")).toBe("“Lírios” entrou em “Louvor”")
        expect(avisoDeEntrada([{ id: "a", type: "show", name: "Lírios" }], 1, "Louvor")).toBe("“Lírios” já estava no roteiro; entrou de novo em “Louvor”")
        expect(
            avisoDeEntrada(
                [
                    { id: "a", type: "show" },
                    { id: "b", type: "show" },
                    { id: "c", type: "show" }
                ],
                0,
                "Abertura"
            )
        ).toBe("3 itens entraram em “Abertura”")
        expect(
            avisoDeEntrada(
                [
                    { id: "a", type: "show" },
                    { id: "b", type: "show" }
                ],
                2,
                null
            )
        ).toBe("2 itens entraram no roteiro (2 já estavam)")
    })
})
