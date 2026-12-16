// Leva K · Lista do Sirvo → Apresentação: a conta pura (desenho LISTA-desenho.md §6, testes 1–6).
import { describe, expect, it } from "vitest"
import {
    MODELO_ARTE,
    MODELO_FOTO_TEXTOS,
    CATEGORIA_MODELOS,
    MODELO_SEM_FOTO,
    MODELO_SEM_NOME,
    camposDaLista,
    codigosDoModelo,
    comporSlide,
    conciliarListasNoRoteiro,
    entradasDoShow,
    fichasDosCampos,
    hashDosItens,
    idDoShow,
    idDoSlide,
    listasDoRoteiro,
    memoriaNova,
    metadadosDaLista,
    metadadosDaLinha,
    metadadosGuardados,
    modelosDaLista,
    ehModeloDaLista,
    modelosDeFabrica,
    montarApresentacao,
    ordemArrastada,
    ordemDoSirvo,
    ordemFinal,
    simbolosDaLista,
    simbolosDoShow,
    slideEditado,
    textoDaCaixa,
    type Disco,
    type ItemDoRoteiro,
    type Metadados
} from "./aliancaListaLogica"

const V = (n: number) => `0000000${n}-0000-4000-8000-000000000000`.slice(-36)
const disco = (baixados: [string, string][] = [], falhas: [string, string][] = [], habilitado: boolean | null = true): Disco => ({ baixados: new Map(baixados), falhas: new Map(falhas), habilitado })
const modelos = modelosDaLista(modelosDeFabrica())
const mem = (o: Partial<ReturnType<typeof memoriaNova>> = {}) => ({ ...memoriaNova({ eventId: "ev", listaId: "L", blocoId: "b1", titulo: "Formandos 2026", modelo: MODELO_FOTO_TEXTOS, nome: "Formandos 2026" }), ...o })
const textoDoShow = (show: any) => JSON.stringify(show)
const ordemDoShow = (show: any) => entradasDoShow(show).map((e) => e.meta.item)
const itensDoSlide = (show: any, item: string) => show.slides[idDoSlide(item)].items
const temImagem = (show: any, item: string) => itensDoSlide(show, item).some((i: any) => i.type === "media")
const textos = (show: any, item: string) =>
    itensDoSlide(show, item)
        .map(textoDaCaixa)
        .filter((t: string) => t.trim())

const linhas = () => [
    { id: "a", ordem: 1, nome: "Maria Souza", extra: "Engenharia Civil", arquivo_id: "x", foto: { versao_id: V(1) } },
    { id: "b", ordem: 2, nome: null, extra: "Pedagogia", foto: { versao_id: V(2) } },
    { id: "c", ordem: 3, nome: "Carlos Henrique", extra: "Direito", foto: null },
    { id: "d", ordem: 4, nome: "Rebeca Nunes", extra: "Enfermagem", curso: "Turma B", foto: { versao_id: V(4) } }
]
const D = () =>
    disco([
        [V(1), "C:/m/a.png"],
        [V(2), "C:/m/b.png"]
    ])

describe("1. metadados", () => {
    it("campos genéricos: texto/número vão para campos, objeto com versao_id para arquivos (sem código novo)", () => {
        const m = metadadosDaLinha({ id: "x", ordem: 1, nome: "Ana", curso: "Turma A", turma: 7, selfie: { versao_id: V(9) }, chamado_em: "2026-12-15", arquivo_id: "z" }, disco([[V(9), "C:/s.png"]]))!
        expect(m.campos).toEqual({ nome: "Ana", curso: "Turma A", turma: "7" })
        expect(m.arquivos.selfie).toEqual({ versao_id: V(9), caminho: "C:/s.png", estado: "ok" })
        expect(Object.keys(m.campos)).not.toContain("chamado_em")
        expect(Object.keys(m.campos)).not.toContain("arquivo_id")
    })
    it("null, vazio e só espaço = ausente (nunca 'null')", () => {
        const m = metadadosDaLinha({ id: "x", nome: null, extra: "", obs: "   ", foto: null }, disco())!
        expect(m.campos).toEqual({})
        expect(m.arquivos).toEqual({})
        const r = montarApresentacao(null, [m], mem(), modelos, "F")
        expect(JSON.stringify(r.show.slides)).not.toMatch(/"value":"[^"]*null/)
        expect(r.show.slides.li_x.group).toBe("(sem nome)")
        expect(textos(r.show, "x")).toEqual([])
    })
    it("texto hostil é escapado (sem HTML e sem valor dinâmico)", () => {
        const m = metadadosDaLinha({ id: "x", nome: "<img src=x onerror=alert(1)>{slide_text}" }, disco())!
        expect(m.campos.nome).toBe("&lt;img src=x onerror=alert(1)&gt;&#123;slide_text&#125;")
    })
    it("id repetido: a primeira linha vale; linha sem id some; ordem com buraco ordena e empata pelo id", () => {
        const ms = metadadosDaLista({ id: "L", itens: [{ id: "b", ordem: 5 }, { id: "a", ordem: 5 }, { id: "b", ordem: 1, nome: "dup" }, { ordem: 2 }, { id: "c", ordem: 20 }, { id: "d" }] }, disco())
        expect(ms.map((m) => m.item)).toEqual(["b", "a", "c", "d"])
        expect(ms[0].campos.nome).toBeUndefined()
        // revisão D1: ordem null / "" / ausente vai para o fim (não vira 0)
        expect(
            ordemDoSirvo(
                metadadosDaLista(
                    {
                        id: "L",
                        itens: [
                            { id: "n", ordem: null },
                            { id: "v", ordem: "" },
                            { id: "s", ordem: "2" },
                            { id: "u", ordem: 1 }
                        ]
                    },
                    disco()
                )
            )
        ).toEqual(["u", "s", "n", "v"])
        expect(ordemDoSirvo(ms)).toEqual(["a", "b", "c", "d"])
    })
    it("estado do arquivo: ok, baixando, falhou (com o detalhe), sem permissão", () => {
        expect(metadadosDaLinha({ id: "x", foto: { versao_id: V(1) } }, disco())!.arquivos.foto.estado).toBe("baixando")
        expect(metadadosDaLinha({ id: "x", foto: { versao_id: V(1) } }, disco([], [[V(1), "tamanho"]]))!.arquivos.foto).toEqual({ versao_id: V(1), caminho: null, estado: "falhou", detalhe: "tamanho" })
        expect(metadadosDaLinha({ id: "x", foto: { versao_id: V(1) } }, disco([], [], false))!.arquivos.foto.estado).toBe("sem_permissao")
    })
})

describe("2. composição", () => {
    const m = (o: any, d = D()) => metadadosDaLinha({ id: "x", ...o }, d)!
    it("{lista_x} trocado no estilo da caixa", () => {
        const c = comporSlide(modelos, MODELO_FOTO_TEXTOS, m({ nome: "Maria", extra: "Direito", foto: { versao_id: V(1) } }))
        const nome = c.items.find((i) => textoDaCaixa(i) === "Maria")
        expect(nome.lines[0].text[0].style).toContain("font-size: 104px")
        expect(nome.lines[0].text[0].style).toContain("CMGSans")
        expect(c.usado).toBe(MODELO_FOTO_TEXTOS)
    })
    it("caixa de campo ausente some; texto fixo e arte ficam", () => {
        const c = comporSlide(modelos, MODELO_FOTO_TEXTOS, m({ nome: "Maria", foto: { versao_id: V(1) } }))
        expect(c.items.map(textoDaCaixa).filter((t) => t.trim())).toEqual(["Maria"])
        expect(c.items.length).toBe(4) // fundo, foto, traço, nome
    })
    it("caixa só {lista_foto} vira imagem com a mesma geometria, raio e sombra", () => {
        const c = comporSlide(modelos, MODELO_FOTO_TEXTOS, m({ nome: "Maria", foto: { versao_id: V(1) } }))
        const img = c.items.find((i) => i.type === "media")
        expect(img.src).toBe("C:/m/a.png")
        expect(img.fit).toBe("cover")
        expect(img.style).toContain("top:150px;left:170px;width:660px;height:780px")
        expect(img.style).toContain("border-radius: 28px")
        expect(img.style).toContain("box-shadow")
        expect(img.style).toContain("overflow: hidden")
    })
    it("'se faltar': sem foto usa o irmão sem foto; sem nome usa o sem nome; sem os dois, o sem foto sem caixa de nome", () => {
        expect(comporSlide(modelos, MODELO_FOTO_TEXTOS, m({ nome: "Carlos", extra: "Direito" })).usado).toBe(MODELO_SEM_FOTO)
        const semNome = comporSlide(modelos, MODELO_FOTO_TEXTOS, m({ extra: "Pedagogia", foto: { versao_id: V(1) } }))
        expect(semNome.usado).toBe(MODELO_SEM_NOME)
        expect(semNome.items.map(textoDaCaixa).filter((t) => t.trim())).toEqual(["Pedagogia"])
        const nada = comporSlide(modelos, MODELO_FOTO_TEXTOS, m({ extra: "Só extra" }))
        expect(nada.usado).toBe(MODELO_SEM_FOTO)
        expect(nada.items.map(textoDaCaixa).filter((t) => t.trim())).toEqual(["Só extra"])
    })
    it("'Arte em tela cheia': uma imagem 1920×1080 caber, sem caixa de nome", () => {
        const c = comporSlide(modelos, MODELO_ARTE, m({ nome: "Ana", foto: { versao_id: V(1) } }))
        expect(c.items.length).toBe(1)
        expect(c.items[0]).toMatchObject({ type: "media", src: "C:/m/a.png", fit: "contain" })
        expect(c.items[0].style).toContain("width:1920px;height:1080px")
        expect(c.cor).toBe("#000000")
    })
    it("caixa mista 'Formando: {lista_nome}' e campo novo {lista_curso} sem código novo; nenhum {lista_…} sobra", () => {
        const modelo = {
            name: "x",
            settings: { aliancaLista: true },
            items: [
                { style: "", lines: [{ align: "", text: [{ value: "Formando: {lista_nome}", style: "" }] }] },
                { style: "", lines: [{ align: "", text: [{ value: "{lista_curso}", style: "" }] }] },
                { style: "", lines: [{ align: "", text: [{ value: "{lista_turma}", style: "" }] }] }
            ]
        }
        const c = comporSlide({ x: modelo }, "x", m({ nome: "Ana", curso: "Turma B" }))
        expect(c.items.map(textoDaCaixa)).toEqual(["Formando: Ana", "Turma B"])
        expect(JSON.stringify(c.items)).not.toMatch(/\{lista_/)
    })
    it("autoFontSize do modelo não vai para o slide", () => {
        const f = modelosDeFabrica()
        f[MODELO_FOTO_TEXTOS].items[3].autoFontSize = 77
        const c = comporSlide(modelosDaLista(f), MODELO_FOTO_TEXTOS, m({ nome: "Ana", foto: { versao_id: V(1) } }))
        expect(JSON.stringify(c.items)).not.toContain("autoFontSize")
    })
    it("os modelos de fábrica usam foto, nome e extra", () => {
        expect(codigosDoModelo(modelos[MODELO_FOTO_TEXTOS])).toEqual(["foto", "nome", "extra"])
        expect(codigosDoModelo(modelos[MODELO_ARTE])).toEqual(["foto"])
    })
})

describe("3. sincronizar", () => {
    const montar = (atual: any, itens: any[], d = D(), o: any = {}, memoria?: any) => montarApresentacao(atual, metadadosDaLista({ id: "L", itens }, d, atual ? anteriores(atual) : {}), memoria || atual?.settings?.aliancaLista || mem(), modelos, "Formandos 2026", { agora: 1000, ...o })
    const anteriores = (show: any) => Object.fromEntries(metadadosGuardados(show).map((m) => [m.item, m]))

    it("nasce: categoria presentation, template null, ids fixos, ordem do Sirvo", () => {
        const r = montar(null, linhas())
        expect(r.show.category).toBe("presentation")
        expect(r.show.settings.template).toBeNull()
        expect(ordemDoShow(r.show)).toEqual(["a", "b", "c", "d"])
        expect(Object.keys(r.show.slides).sort()).toEqual(["li_a", "li_b", "li_c", "li_d"])
        expect(textoDoShow(r.show)).not.toContain(">null<")
        expect(r.show.slides.li_b.group).toBe("(sem nome)")
    })
    it("idempotente: rodar de novo não muda nada (mesmo objeto)", () => {
        const r1 = montar(null, linhas())
        const r2 = montar(r1.show, linhas())
        expect(r2.mudou).toBe(false)
        expect(r2.show).toBe(r1.show)
    })
    it("entrou, saiu e reordenou, com os ids fixos; os slides que não mudaram são o mesmo objeto", () => {
        const r1 = montar(null, linhas())
        const novas = [...linhas().filter((l) => l.id !== "b"), { id: "e", ordem: 0, nome: "Ana Paula", extra: "Arquitetura" }]
        novas.find((l) => l.id === "d")!.ordem = 1.5
        const r2 = montar(r1.show, novas)
        expect(ordemDoShow(r2.show)).toEqual(["e", "a", "d", "c"])
        expect(r2.show.slides.li_b).toBeUndefined()
        expect(r2.show.slides.li_a).toEqual(r1.show.slides.li_a)
        expect(r2.resumo).toEqual(expect.arrayContaining(["entrou Ana Paula", "saiu Maria Souza".replace("Maria Souza", "uma entrada")]))
    })
    it("foto trocada fica com a anterior e ⏳ até baixar", () => {
        const r1 = montar(null, linhas())
        const l2 = linhas()
        l2[0].foto = { versao_id: V(11) }
        const r2 = montar(r1.show, l2)
        expect(itensDoSlide(r2.show, "a").find((i: any) => i.type === "media").src).toBe("C:/m/a.png")
        expect(r2.show.slides.li_a.aliancaLista.situacao.s).toBe("esp")
        // revisão M1: as passadas seguintes (a fila de download dispara várias) continuam com a anterior, sem cair no "sem foto"
        let rn = r2
        for (let i = 0; i < 4; i++) {
            rn = montar(rn.show, l2)
            expect(itensDoSlide(rn.show, "a").find((x: any) => x.type === "media")?.src).toBe("C:/m/a.png")
            expect(rn.show.slides.li_a.aliancaLista.usado).toBe(MODELO_FOTO_TEXTOS)
            expect(rn.show.slides.li_a.aliancaLista.situacao.s).toBe("esp")
            expect(rn.mudou).toBe(false)
        }
        const r3 = montar(
            r2.show,
            l2,
            disco([
                [V(11), "C:/m/a2.png"],
                [V(2), "C:/m/b.png"]
            ])
        )
        expect(itensDoSlide(r3.show, "a").find((i: any) => i.type === "media").src).toBe("C:/m/a2.png")
        expect(r3.show.slides.li_a.aliancaLista.situacao.s).toBe("ok")
    })
    it("foto muda de entrada sem lista.rev: cada entrada compara o próprio versao_id e as duas recompõem", () => {
        const r1 = montar(null, linhas())
        const l2 = linhas()
        l2[0].foto = { versao_id: V(2) }
        l2[1].foto = { versao_id: V(1) }
        const r2 = montar(r1.show, l2)
        expect(itensDoSlide(r2.show, "a").find((i: any) => i.type === "media").src).toBe("C:/m/b.png")
        expect(itensDoSlide(r2.show, "b").find((i: any) => i.type === "media").src).toBe("C:/m/a.png")
    })
    it("slide editado à mão não é sobrescrito (✎), mas os metadados andam; Refazer recompõe", () => {
        const r1 = montar(null, linhas())
        const s = JSON.parse(JSON.stringify(r1.show))
        s.slides.li_a.items.push({ style: "top:0px;", lines: [{ align: "", text: [{ value: "à mão", style: "" }] }] })
        expect(slideEditado(s.slides.li_a)).toBe(true)
        const l2 = linhas()
        l2[0].extra = "Arquitetura"
        const r2 = montar(s, l2)
        expect(textos(r2.show, "a")).toContain("à mão")
        expect(textos(r2.show, "a")).not.toContain("Arquitetura")
        expect(r2.show.slides.li_a.aliancaLista.campos.extra).toBe("Arquitetura")
        const r3 = montar(r2.show, l2, D(), { refazer: ["a"] })
        expect(textos(r3.show, "a")).toEqual(["Maria Souza", "Arquitetura"])
        expect(slideEditado(r3.show.slides.li_a)).toBe(false)
    })
    it("autoFontSize gravado pelo Textbox não conta como edição", () => {
        const r1 = montar(null, linhas())
        const s = JSON.parse(JSON.stringify(r1.show))
        s.slides.li_a.items[3].autoFontSize = 88
        expect(slideEditado(s.slides.li_a)).toBe(false)
        expect(hashDosItens(s.slides.li_a.items)).toBe(r1.show.slides.li_a.aliancaLista.gerado)
    })
    it("troca de modelo recompõe todos (inclusive o editado)", () => {
        const r1 = montar(null, linhas())
        const s = JSON.parse(JSON.stringify(r1.show))
        s.slides.li_a.items.push({ style: "", lines: [{ align: "", text: [{ value: "à mão", style: "" }] }] })
        const r2 = montar(s, linhas(), D(), { recomporTudo: true }, { ...s.settings.aliancaLista, modelo: MODELO_ARTE })
        expect(itensDoSlide(r2.show, "a")).toHaveLength(1)
        expect(itensDoSlide(r2.show, "a")[0].fit).toBe("contain")
        expect(r2.show.settings.aliancaLista.modelo).toBe(MODELO_ARTE)
    })
    it("modelo editado recompõe os slides não editados", () => {
        const r1 = montar(null, linhas())
        const f = modelosDeFabrica()
        f[MODELO_FOTO_TEXTOS].items[3].lines[0].text[0].style = "font-size: 90px;"
        const r2 = montarApresentacao(r1.show, metadadosDaLista({ id: "L", itens: linhas() }, D()), r1.show.settings.aliancaLista, modelosDaLista(f), "x", { agora: 2 })
        expect(r2.mudou).toBe(true)
        expect(itensDoSlide(r2.show, "a").find((i: any) => textoDaCaixa(i) === "Maria Souza").lines[0].text[0].style).toBe("font-size: 90px;")
    })
    it("campo novo {lista_curso} num modelo aparece sem mudança de código", () => {
        const f: any = modelosDeFabrica()
        f[MODELO_FOTO_TEXTOS].items.push({ style: "top:960px;", lines: [{ align: "", text: [{ value: "{lista_curso}", style: "" }] }] })
        const r = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, disco([[V(4), "C:/m/d.png"]])), mem(), modelosDaLista(f), "x", { agora: 1 })
        expect(textos(r.show, "d")).toContain("Turma B")
        expect(JSON.stringify(r.show.slides)).not.toMatch(/\{lista_/)
    })
})

describe("4. ordem manual (D1)", () => {
    it("ordemFinal: sem manual = Sirvo; entrada nova depois do antecessor do Sirvo; reordenação do Sirvo ignorada", () => {
        expect(ordemFinal(["a", "b", "c"], null)).toEqual(["a", "b", "c"])
        expect(ordemFinal(["a", "b", "x", "c"], ["c", "a", "b"])).toEqual(["c", "a", "b", "x"])
        expect(ordemFinal(["x", "a", "b", "c"], ["c", "a", "b"])).toEqual(["x", "c", "a", "b"])
        expect(ordemFinal(["c", "b", "a"], ["b", "a", "c"])).toEqual(["b", "a", "c"])
        expect(ordemFinal(["a", "c"], ["c", "b", "a"])).toEqual(["c", "a"])
        expect(ordemFinal(["a", "x", "y", "b"], ["b", "a"])).toEqual(["b", "a", "x", "y"])
    })
    it("ordemArrastada: só o layout diferente do gravado vira manual", () => {
        expect(ordemArrastada(["a", "b", "c"], ["a", "b", "c"])).toBeNull()
        expect(ordemArrastada(["b", "a", "c"], ["a", "b", "c"])).toEqual(["b", "a", "c"])
        expect(ordemArrastada(["a", "c"], ["a", "b", "c"])).toBeNull()
        expect(ordemArrastada(["a"], [])).toBeNull()
    })
    it("arrastar na Apresentação vira a ordem do operador; o Sirvo acrescenta → entra depois do antecessor; 'Voltar à ordem do Sirvo'", () => {
        const r1 = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 })
        const s = JSON.parse(JSON.stringify(r1.show))
        const lay = s.layouts[s.settings.activeLayout].slides
        s.layouts[s.settings.activeLayout].slides = [lay[3], lay[2], lay[1], lay[0]] // d c b a
        const l2 = [...linhas(), { id: "e", ordem: 2.5, nome: "Novo" }] // Sirvo: a b e c d
        const r2 = montarApresentacao(s, metadadosDaLista({ id: "L", itens: l2 }, D()), s.settings.aliancaLista, modelos, "x", { agora: 2 })
        expect(ordemDoShow(r2.show)).toEqual(["d", "c", "b", "e", "a"])
        expect(r2.show.settings.aliancaLista.ordemManual).toEqual(["d", "c", "b", "e", "a"])
        const l3 = l2.map((l) => ({ ...l, ordem: -l.ordem })) // o Sirvo inverte: ignorado
        const r3 = montarApresentacao(r2.show, metadadosDaLista({ id: "L", itens: l3 }, D()), r2.show.settings.aliancaLista, modelos, "x", { agora: 3 })
        expect(ordemDoShow(r3.show)).toEqual(["d", "c", "b", "e", "a"])
        const r4 = montarApresentacao(r3.show, metadadosDaLista({ id: "L", itens: l2 }, D()), { ...r3.show.settings.aliancaLista, ordemManual: null, ordemGravada: ordemDoShow(r3.show) }, modelos, "x", { agora: 4 })
        expect(ordemDoShow(r4.show)).toEqual(["a", "b", "e", "c", "d"])
        expect(r4.show.settings.aliancaLista.ordemManual).toBeNull()
    })
    it("slide do operador fica preso à entrada que vinha antes", () => {
        const r1 = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 })
        const s = JSON.parse(JSON.stringify(r1.show))
        s.slides.meu = { group: "Intervalo", items: [], settings: {}, notes: "", color: null }
        s.layouts[s.settings.activeLayout].slides.splice(2, 0, { id: "meu" }) // a b meu c d
        const l2 = linhas().map((l) => (l.id === "b" ? { ...l, ordem: 10 } : l)) // Sirvo: a c d b
        const r2 = montarApresentacao(s, metadadosDaLista({ id: "L", itens: l2 }, D()), s.settings.aliancaLista, modelos, "x", { agora: 2 })
        expect(r2.show.layouts[r2.show.settings.activeLayout].slides.map((r: any) => r.id)).toEqual(["li_a", "li_c", "li_d", "li_b", "meu"])
        expect(r2.show.slides.meu).toBeTruthy()
    })
})

describe("revisão M4: entrada que o operador apagou não volta", () => {
    const passar = (atual: any, itens = linhas(), memoria?: any, o: any = {}) => montarApresentacao(atual, metadadosDaLista({ id: "L", itens }, D()), memoria || atual.settings.aliancaLista, modelos, "x", { agora: 5, ...o })
    const apagar = (show: any, item: string, soDoLayout = false) => {
        const s = JSON.parse(JSON.stringify(show))
        s.layouts[s.settings.activeLayout].slides = s.layouts[s.settings.activeLayout].slides.filter((r: any) => r.id !== idDoSlide(item))
        if (!soDoLayout) delete s.slides[idDoSlide(item)]
        return s
    }
    it("apagado (slide e layout) ou só tirado do layout: lembrado em `tiradas`, não volta em várias passadas", () => {
        for (const soDoLayout of [false, true]) {
            const r1 = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 })
            let r = passar(apagar(r1.show, "b", soDoLayout))
            expect(ordemDoShow(r.show)).toEqual(["a", "c", "d"])
            expect(r.show.slides.li_b).toBeUndefined()
            expect(r.show.settings.aliancaLista.tiradas).toEqual(["b"])
            expect(r.resumo.join(" ")).not.toContain("saiu")
            for (let i = 0; i < 3; i++) {
                const l = linhas().map((x) => (x.id === "a" ? { ...x, extra: `Mudou ${i}` } : x)) // o Sirvo continua mandando "b"
                r = passar(r.show, l)
                expect(ordemDoShow(r.show)).toEqual(["a", "c", "d"])
                expect(r.show.settings.aliancaLista.tiradas).toEqual(["b"])
            }
            expect(r.show.settings.aliancaLista.ordemManual).toBeNull() // apagar não é arrastar
        }
    })
    it("o Sirvo tira a entrada: some da memória; gesto pelos guardados mantém; limpar `tiradas` + passada do Sirvo traz de volta", () => {
        const r1 = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 })
        const r2 = passar(apagar(r1.show, "b"))
        // gesto do operador (metadados dos slides, sem o "b"): a lembrança fica
        const g = montarApresentacao(r2.show, metadadosGuardados(r2.show), { ...r2.show.settings.aliancaLista, modelo: MODELO_ARTE }, modelos, "x", { agora: 6, forcar: true, guardados: true })
        expect(g.show.settings.aliancaLista.tiradas).toEqual(["b"])
        // restaurar: sem `tiradas`, a passada do Sirvo recria o "b" no lugar do Sirvo
        const sem = { ...g.show.settings.aliancaLista }
        delete sem.tiradas
        const r3 = passar(g.show, linhas(), sem)
        expect(ordemDoShow(r3.show)).toEqual(["a", "b", "c", "d"])
        expect(r3.show.settings.aliancaLista.tiradas).toBeUndefined()
        // o Sirvo deixou de mandar o "b": esquece
        const r4 = passar(
            r2.show,
            linhas().filter((x) => x.id !== "b")
        )
        expect(r4.show.settings.aliancaLista.tiradas).toBeUndefined()
    })
    it("no ar: a lembrança anda mesmo com a escrita parcial", () => {
        const r1 = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 })
        const r2 = passar(apagar(r1.show, "c"), linhas(), undefined, { noAr: { itens: new Set(["a"]) } })
        expect(r2.show.settings.aliancaLista.tiradas).toEqual(["c"])
        expect(ordemDoShow(r2.show)).toEqual(["a", "b", "d"])
    })
    it("layout trocado pelo operador não conta como apagar", () => {
        const r1 = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 })
        const s = JSON.parse(JSON.stringify(r1.show))
        s.layouts.meu = { name: "Meu", notes: "", slides: [] }
        s.settings.activeLayout = "meu"
        const r2 = passar(s)
        expect(r2.show.settings.aliancaLista.tiradas).toBeUndefined()
    })
})

describe("5. quando aplica (D2) e o avanço", () => {
    const base = () => montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, D()), mem(), modelos, "x", { agora: 1 }).show
    const de = (show: any, itens: any[], o: any) => montarApresentacao(show, metadadosDaLista({ id: "L", itens }, D(), Object.fromEntries(metadadosGuardados(show).map((m) => [m.item, m]))), show.settings.aliancaLista, modelos, "x", { agora: 2, ...o })
    it("fora do ar aplica na hora", () => {
        const r = de(base(), [...linhas(), { id: "e", ordem: 9, nome: "Ana" }], {})
        expect(r.pendente).toBe(false)
        expect(ordemDoShow(r.show)).toContain("e")
    })
    it("no ar: entrada nova fica pendente e nada muda", () => {
        const s = base()
        const r = de(s, [...linhas(), { id: "e", ordem: 0.5, nome: "Ana" }], { noAr: { itens: new Set(["b"]) } })
        expect(r.pendente).toBe(true)
        expect(r.mudou).toBe(false)
        expect(ordemDoShow(r.show)).toEqual(["a", "b", "c", "d"])
        expect(r.resumo).toContain("entrou Ana")
    })
    it("no ar: foto ou texto de OUTRA entrada, sem mudar posição, entra; a do slide no ar espera", () => {
        const s = base()
        const l2 = linhas()
        l2[0].extra = "Arquitetura" // a: não está no ar
        l2[1].extra = "Letras" // b: está no ar
        const r = de(s, l2, { noAr: { itens: new Set(["b"]) } })
        expect(textos(r.show, "a")).toContain("Arquitetura")
        expect(textos(r.show, "b")).toContain("Pedagogia")
        expect(r.pendente).toBe(true)
        expect(r.mudou).toBe(true)
    })
    it("sair do ar aplica o pendente; 'Aplicar' aplica mesmo no ar", () => {
        const s = base()
        const l2 = [...linhas(), { id: "e", ordem: 0.5, nome: "Ana" }]
        const noAr = de(s, l2, { noAr: { itens: new Set(["b"]) } })
        expect(noAr.pendente).toBe(true)
        const saiu = de(noAr.show, l2, { noAr: null })
        expect(saiu.pendente).toBe(false)
        expect(ordemDoShow(saiu.show)).toEqual(["e", "a", "b", "c", "d"])
        const aplicar = de(s, l2, { noAr: { itens: new Set(["b"]) }, forcar: true })
        expect(ordemDoShow(aplicar.show)).toEqual(["e", "a", "b", "c", "d"])
        expect(aplicar.pendente).toBe(false)
    })
    it("avanço sozinho: nextTimer em cada slide, end no último; a entrada nova herda", () => {
        const s = base()
        s.settings.aliancaLista.avanco = { segundos: 8, voltar: true }
        const r = de(s, [...linhas(), { id: "e", ordem: 9, nome: "Ana" }], {})
        const refs = r.show.layouts[r.show.settings.activeLayout].slides
        expect(refs.every((x: any) => x.nextTimer === 8)).toBe(true)
        expect(refs.map((x: any) => !!x.end)).toEqual([false, false, false, false, true])
    })
})

describe("6. símbolos do roteiro", () => {
    it("3✓ 1⏳ 1⚠; tudo ✓ não mostra nada", () => {
        const ok = { nome: "x", situacao: { s: "ok" as const, dica: "" } }
        expect(simbolosDaLista([ok, ok, ok, { nome: "João", situacao: { s: "esp", dica: "a foto está baixando" } }, { nome: null, situacao: { s: "fal", dica: "a foto não baixou" } }]).texto).toBe("3✓ 1⏳ 1⚠")
        expect(simbolosDaLista([ok, ok]).texto).toBe("")
        expect(simbolosDaLista([ok, { nome: null, situacao: { s: "fal", dica: "a foto não baixou" } }]).dica).toBe("⚠ (sem nome): a foto não baixou")
    })
    it("do show: ⏳ baixando, ⚠ falhou e chave sem download; sem foto com 'se faltar' é ✓", () => {
        const d = disco([[V(1), "C:/a.png"]], [[V(2), "tamanho"]])
        const r = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, d), mem(), modelos, "x", { agora: 1 })
        const s = simbolosDoShow(r.show)!
        expect(s.texto).toBe("2✓ 1⏳ 1⚠")
        expect(s.dica).toContain("⏳ Rebeca Nunes")
        expect(s.dica).toContain("(sem nome): a foto não baixou (tamanho diferente)")
        const sem = montarApresentacao(null, metadadosDaLista({ id: "L", itens: linhas() }, disco([], [], false)), mem(), modelos, "x", { agora: 1 })
        expect(simbolosDoShow(sem.show)!.dica).toContain("esta chave do Sirvo não baixa material")
    })
    it("extra ausente não é ⚠ (a caixa some); nome ausente sem 'se faltar' que cubra é ⚠", () => {
        const itens = [
            { id: "p", ordem: 1, nome: "Ana", extra: "Pedagogia" },
            { id: "q", ordem: 2, nome: "Bia", extra: null },
            { id: "r", ordem: 3, nome: null, extra: "Direito" }
        ]
        const r = montarApresentacao(null, metadadosDaLista({ id: "L", itens }, disco()), mem(), modelos, "x", { agora: 1 })
        expect(r.show.slides.li_q.aliancaLista.situacao.s).toBe("ok")
        // sem foto E sem nome: o "sem foto" não tem irmão para a falta de nome; a caixa some e o slide avisa
        expect(r.show.slides.li_r.aliancaLista.situacao).toEqual({ s: "fal", dica: "sem nome" })
        const so: any = { x: { name: "só nome", settings: { aliancaLista: true }, items: [{ style: "", lines: [{ align: "", text: [{ value: "{lista_nome} · {lista_extra}", style: "" }] }] }] } }
        const r2 = montarApresentacao(null, metadadosDaLista({ id: "L", itens }, disco()), mem({ modelo: "x" }), modelosDaLista(so), "x", { agora: 1 })
        expect(r2.show.slides.li_r.aliancaLista.situacao).toEqual({ s: "fal", dica: "sem nome" })
        expect(r2.show.slides.li_q.aliancaLista.situacao.s).toBe("ok")
    })
    it("fichas do editor: Foto · Nome · Extra e o campo novo", () => {
        const f = fichasDosCampos(metadadosDaLista({ id: "L", itens: linhas() }, D()))
        expect(f.map((x) => `${x.campo}:${x.conta}${x.arquivo ? "▣" : ""}${x.novo ? "*" : ""}`)).toEqual(["foto:3▣", "nome:3", "extra:4", "curso:1*"])
        expect([...camposDaLista(metadadosDaLista({ id: "L", itens: linhas() }, D()))].sort()).toEqual(["curso", "extra", "foto", "nome"])
    })
})

describe("o item no roteiro (a trava do material)", () => {
    const cab = (b: string): ItemDoRoteiro => ({ id: "sirvo_" + b, type: "section", name: b })
    const ondeNoBloco = (lista: ItemDoRoteiro[], blocoId: string) => {
        const i = lista.findIndex((x) => x.id === "sirvo_" + blocoId)
        if (i < 0) return -1
        let j = i + 1
        while (j < lista.length && lista[j].type !== "section") j++
        return j
    }
    const alcanca = (antes: ItemDoRoteiro[], depois: ItemDoRoteiro[], ativos: number[]) => {
        let p = 0
        while (p < depois.length && depois[p] === antes[p]) p++
        return p <= Math.max(-1, ...ativos)
    }
    const op = (ativos: number[] = [], o: any = {}) => ({ ondeNoBloco, alcancaPonteiro: (a: any, d: any) => alcanca(a, d, ativos), ativos, protegido: false, forcar: false, existeShow: () => true, jaPostas: new Set<string>(), ...o })
    const blocos = [{ id: "b1" }, { id: "b2", lista: { id: "L", titulo: "F", itens: [] } }]

    it("listasDoRoteiro: bloco com lista válida; a mesma lista em dois blocos vale o primeiro", () => {
        expect(listasDoRoteiro([...blocos, { id: "b3", lista: { id: "L" } }, { id: "b4", lista: { titulo: "sem id" } }])).toEqual([{ blocoId: "b2", listaId: "L" }])
    })
    it("entra no fim do bloco, com a marca; idempotente", () => {
        const itens = [cab("b1"), { id: "m1", type: "show" }, cab("b2"), { id: "m2", type: "show" }, { id: "sirvo_fim", type: "section" }]
        const r = conciliarListasNoRoteiro(itens, listasDoRoteiro(blocos), op())
        expect(r.itens.map((i) => i.id)).toEqual(["sirvo_b1", "m1", "sirvo_b2", "m2", idDoShow("L"), "sirvo_fim"])
        expect(r.itens[4]).toMatchObject({ type: "show", data: { sirvoLista: "L", sirvoBloco: "b2" } })
        expect(r.postas).toEqual(["L"])
        const r2 = conciliarListasNoRoteiro(r.itens, listasDoRoteiro(blocos), op())
        expect(r2.itens).toBe(r.itens)
    })
    it("no momento protegido, a entrada antes de um ponteiro vivo fica pendente; o Aplicar passa", () => {
        const itens = [cab("b2"), { id: "m2", type: "show" }, cab("b3"), { id: "m3", type: "show" }]
        const r = conciliarListasNoRoteiro(itens, listasDoRoteiro(blocos), op([3], { protegido: true }))
        expect(r.pendente).toBe(true)
        expect(r.itens).toBe(itens)
        expect(r.texto).toBe("Lista nova no roteiro")
        const f = conciliarListasNoRoteiro(itens, listasDoRoteiro(blocos), op([3], { protegido: true, forcar: true }))
        expect(f.itens.map((i) => i.id)).toEqual(["sirvo_b2", "m2", "sl_L", "sirvo_b3", "m3"])
    })
    it("Lista tirada do bloco: o item sai sem uso (o show fica); em uso fica; o operador tirou = não volta", () => {
        const item = { id: "sl_L", type: "show", data: { sirvoLista: "L", sirvoBloco: "b2" } }
        const itens = [cab("b2"), item]
        expect(conciliarListasNoRoteiro(itens, [], op()).itens.map((i) => i.id)).toEqual(["sirvo_b2"])
        expect(conciliarListasNoRoteiro(itens, [], op([1])).itens).toBe(itens)
        expect(conciliarListasNoRoteiro([cab("b2")], listasDoRoteiro(blocos), op([], { jaPostas: new Set(["L"]) })).postas).toEqual([])
    })
    it("Lista mudou de bloco: o item muda sob a trava", () => {
        const item = { id: "sl_L", type: "show", data: { sirvoLista: "L", sirvoBloco: "b1" } }
        const itens = [cab("b1"), item, cab("b2"), { id: "m2", type: "show" }]
        const r = conciliarListasNoRoteiro(itens, listasDoRoteiro(blocos), op())
        expect(r.itens.map((i) => i.id)).toEqual(["sirvo_b1", "sirvo_b2", "m2", "sl_L"])
        expect(item.data.sirvoBloco).toBe("b2")
    })
})

describe("modelos da Lista (leva 41: Novo modelo posto na categoria)", () => {
    it("modelo novo na categoria 'Modelos da Lista' entra no seletor; fora dela e sem marca, não", () => {
        const novo = { name: "Meu batismo", category: CATEGORIA_MODELOS, items: [], settings: {} }
        const outro = { name: "Música", category: "song", items: [], settings: {} }
        const copia = { ...modelos[MODELO_FOTO_TEXTOS], category: "song" }
        const r = modelosDaLista({ ...modelosDeFabrica(), novo, outro, copia })
        expect(Object.keys(r)).toContain("novo")
        expect(Object.keys(r)).toContain("copia")
        expect(Object.keys(r)).not.toContain("outro")
        expect(ehModeloDaLista(novo)).toBe(true)
        expect(ehModeloDaLista(outro)).toBe(false)
        expect(ehModeloDaLista({ category: CATEGORIA_MODELOS })).toBe(false)
    })
})
