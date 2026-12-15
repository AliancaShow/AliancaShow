// Leva H: blocos, repetidos, rodar de novo e o Desfazer da estrutura (letras inventadas, no estilo das reais).
import { describe, expect, it } from "vitest"
import { aplicarEstrutura, aplicarFoto, blocosPelaInternet, chaveDoRepetido, decidirComBlocos, estaComoAFoto, fotosDaMudanca, juntarFotos, MOTIVO_BLOQUEADO, MOTIVO_MUDADA_A_MAO, MOTIVO_NOME_A_MAO, MOTIVO_PEDACOS, musicaDoShow, nomeDadoAMao, podarDiario, rascunhoDe, rotuloPorLinha, type Rascunho } from "./aliancaPartesBlocos"
import { analisarTextoDaInternet } from "./aliancaPartesLogica"

const txt = (t: string) => [{ type: "text", style: "top:0;", lines: t.split("\n").map((l) => ({ align: "", text: [{ value: l, style: "" }] })) }]
type Def = string | { t: string; [k: string]: any }
/** slides: id -> texto (ou { t, ...campos }); layouts: id -> entradas (id ou { id, ...dados }) */
function show(slides: { [id: string]: Def }, layouts: { [id: string]: (string | { id: string; [k: string]: any })[] }, ativo = "L") {
    const s: any = {}
    Object.entries(slides).forEach(([id, d]) => {
        const { t, ...resto } = typeof d === "string" ? { t: d } : d
        s[id] = { group: "Verso", color: null, settings: {}, notes: "", items: txt(t), ...resto }
    })
    const l: any = {}
    Object.entries(layouts).forEach(([id, e]) => (l[id] = { name: id, notes: "", slides: e.map((x) => (typeof x === "string" ? { id: x } : x)) }))
    return { name: "Santo", meta: {}, settings: { activeLayout: ativo }, slides: s, layouts: l }
}
/** a ordem achatada (o que as setas percorrem): [id, texto] por slide */
function achatado(r: { slides: any; layouts: any }, layout = "L"): string[] {
    const out: string[] = []
    for (const e of r.layouts[layout].slides) {
        const ids = [e.id, ...(r.slides[e.id].children || [])]
        ids.forEach((id) => out.push(id + "=" + r.slides[id].items[0].lines.map((x: any) => x.text[0].value).join("/")))
    }
    return out
}
const internet = (texto: string) => ({ secoes: analisarTextoDaInternet(texto), titulo: "Santo" })
const decidirShow = (sh: any, opcoes: any = {}) => {
    const r = rascunhoDe(sh)
    return { r, d: decidirComBlocos(musicaDoShow(sh), r, { internet: internet(SITE), ...opcoes }) }
}

const SITE = `[Verse 1]
Quando eu me levanto pela manhã
Tua graça já está lá
[Chorus]
Santo santo santo
Deus poderoso
Santo santo santo
Digno de louvor
[Verse 2]
Nos vales escuros eu não temo
Tua mão me segura agora
[Chorus]
Santo santo santo
Deus poderoso
Santo santo santo
Digno de louvor`

const LINHAS = {
    a1: "Quando eu me levanto pela manhã",
    a2: "Tua graça já está lá",
    c1: "Santo santo santo",
    c2: "Deus poderoso",
    c3: "Santo santo santo",
    c4: "Digno de louvor",
    b1: "Nos vales escuros eu não temo",
    b2: "Tua mão me segura agora"
}
const REFRAO = ["c1", "c2", "c3", "c4"]

describe("H1: blocos pela internet (casamento sequencial)", () => {
    it("refrão em 4 slides de 1 linha, com a linha repetida dentro dele, vira UM bloco; Verso 1 e Verso 2 ficam separados", () => {
        const sh = show(LINHAS, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO] })
        const { r, d } = decidirShow(sh)
        expect(d.estrutura?.cadeias).toEqual([["a1", "a2"], REFRAO, ["b1", "b2"]])
        expect(d.acao).toBe("aplicar")
        expect(d.rotulos).toEqual({ a1: "verse", c1: "chorus", b1: "verse" })
        const antes = achatado(r)
        expect(aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: [] })).toBeNull()
        expect(achatado(r)).toEqual(antes)
        expect(r.layouts.L.slides.map((e) => e.id)).toEqual(["a1", "c1", "b1", "c1"])
        expect(r.slides.c1.children).toEqual(["c2", "c3", "c4"])
        expect(r.slides.c3.group).toBeNull()
        expect(d.estrutura?.partes).toEqual([
            { nome: "Verso", slides: 2 },
            { nome: "Refrão", slides: 4 },
            { nome: "Verso", slides: 2 },
            { nome: "Refrão", slides: 4 }
        ])
    })

    it("linha comum ao fim do verso e ao começo do refrão não corta o refrão", () => {
        const site = `[Verse]\nEu canto ao Rei\nAleluia\n[Chorus]\nAleluia\nGlória ao Rei\nPra sempre amém`
        const sh = show({ v1: "Eu canto ao Rei", v2: "Aleluia", r1: "Aleluia", r2: "Glória ao Rei", r3: "Pra sempre amém" }, { L: ["v1", "v2", "r1", "r2", "r3"] })
        const m = musicaDoShow(sh)
        const b = blocosPelaInternet(m, analisarTextoDaInternet(site))
        expect(b.map((x) => [x.ids, x.rotulo])).toEqual([
            [["v1", "v2"], "verse"],
            [["r1", "r2", "r3"], "chorus"]
        ])
    })

    it('refrão "A B C A B C" em 6 slides é um bloco só (não vira cópia de si mesmo)', () => {
        const site = `[Verse]\nUm dois três quatro\nCinco seis sete\n[Chorus]\nGrande é o Senhor\nDigno de louvor\nEle reina\nGrande é o Senhor\nDigno de louvor\nEle reina`
        const sh = show({ v1: "Um dois três quatro", v2: "Cinco seis sete", a: "Grande é o Senhor", b: "Digno de louvor", c: "Ele reina", a2: "Grande é o Senhor", b2: "Digno de louvor", c2: "Ele reina" }, { L: ["v1", "v2", "a", "b", "c", "a2", "b2", "c2"] })
        const { d } = decidirComBlocosDe(sh, site)
        expect(d.estrutura?.cadeias).toEqual([
            ["v1", "v2"],
            ["a", "b", "c", "a2", "b2", "c2"]
        ])
        expect(d.estrutura?.repetidos).toEqual([])
    })

    it("a 1a linha do refrão repetida no fim do verso no texto achado: o slide começa o refrão", () => {
        const site = `[Verse]
Eu vou
Cantar
Santo santo
[Chorus]
Santo santo
Deus forte
Digno és`
        const sh = show({ v1: "Eu vou", v2: "Cantar", c1: "Santo santo", c2: "Deus forte", c3: "Digno és" }, { L: ["v1", "v2", "c1", "c2", "c3"] })
        const b = blocosPelaInternet(musicaDoShow(sh), analisarTextoDaInternet(site))
        expect(b.map((x) => [x.ids, x.rotulo])).toEqual([
            [["v1", "v2"], "verse"],
            [["c1", "c2", "c3"], "chorus"]
        ])
    })

    it("o mesmo pai seguido (x x x) nunca vira filho de si mesmo", () => {
        const site = `[Chorus]\nAleluia\nAleluia\nAleluia`
        const sh = show({ x: "Aleluia" }, { L: ["x", "x", "x"] })
        const b = blocosPelaInternet(musicaDoShow(sh), analisarTextoDaInternet(site))
        expect(b.every((x) => x.ids.length === 1)).toBe(true)
    })

    it("refrão por referência: os dados de CADA ocorrência vão para os filhos da entrada certa; nada de chave vazia", () => {
        const sh = show(LINHAS, {
            L: ["a1", { id: "a2", nextTimer: 4 }, ...REFRAO, "b1", "b2", "c1", "c2", { id: "c3", background: "fundo2" }, { id: "c4", end: true, disabled: false }]
        })
        const { r, d } = decidirShow(sh)
        aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: [] })
        const e = r.layouts.L.slides
        expect(e[0]).toEqual({ id: "a1", children: { a2: { nextTimer: 4 } } })
        expect(e[1]).toEqual({ id: "c1" })
        expect(e[3]).toEqual({ id: "c1", children: { c3: { background: "fundo2" }, c4: { end: true } } })
    })

    it("refrão inteiro e depois só a metade: não junta, vai para revisar com o motivo", () => {
        const sh = show(LINHAS, { L: ["a1", "a2", ...REFRAO, "b1", "b2", "c1", "c2"] })
        const { d } = decidirShow(sh)
        expect(d.estrutura?.cadeias || []).not.toContainEqual(REFRAO)
        expect(d.acao).toBe("revisar")
        expect(d.motivos).toContain(MOTIVO_PEDACOS)
    })

    it("outro leiaute usa um slide do refrão sozinho: o refrão não é juntado", () => {
        const sh = show(LINHAS, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO], Curto: ["c3"] })
        const { d } = decidirShow(sh)
        expect(d.estrutura?.cadeias).toEqual([
            ["a1", "a2"],
            ["b1", "b2"]
        ])
        expect(d.acao).toBe("revisar")
    })

    it("outro leiaute com o refrão inteiro: junta nos dois", () => {
        const sh = show(LINHAS, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO], Curto: [...REFRAO] })
        const { r, d } = decidirShow(sh)
        expect(d.acao).toBe("aplicar")
        aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: [] })
        expect(r.layouts.Curto.slides).toEqual([{ id: "c1" }])
    })

    it("slide bloqueado no bloco: não junta", () => {
        const sh = show({ ...LINHAS, c2: { t: LINHAS.c2, locked: true } }, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO] })
        const { d } = decidirShow(sh)
        expect(d.motivos).toContain(MOTIVO_BLOQUEADO)
        expect(d.estrutura?.cadeias).not.toContainEqual(REFRAO)
    })

    it("pai que já tem filhos, como cabeça e como membro: os filhos ficam na ordem", () => {
        const sh = show({ ...LINHAS, c2: { t: LINHAS.c2, children: ["c3"] }, c3: { t: LINHAS.c3, group: null } }, { L: ["a1", "a2", "c1", "c2", "c4", "b1", "b2", "c1", "c2", "c4"] })
        const { r, d } = decidirShow(sh)
        expect(d.estrutura?.cadeias).toContainEqual(["c1", "c2", "c4"])
        const antes = achatado(r)
        aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: [] })
        expect(r.slides.c1.children).toEqual(["c2", "c3", "c4"])
        expect(achatado(r)).toEqual(antes)
    })

    it("bloco gigante (o site põe tudo num [Verse] só): revisar", () => {
        const linhas = Array.from({ length: 10 }, (_, i) => `Linha número ${i} da canção bonita`)
        const site = "[Verse]\n" + linhas.join("\n")
        const slides: any = {}
        linhas.forEach((l, i) => (slides["s" + i] = l))
        const sh = show(slides, { L: Object.keys(slides) })
        const { d } = decidirComBlocosDe(sh, site)
        expect(d.acao).toBe("revisar")
        expect(d.motivos.join(" ")).toMatch(/bloco ficou grande/)
    })

    it("estrofe inteira por slide (como no perfil de teste): sem blocos, a decisão de sempre", () => {
        const sh = show({ v1: `${LINHAS.a1}\n${LINHAS.a2}`, c: `${LINHAS.c1}\n${LINHAS.c2}\n${LINHAS.c3}\n${LINHAS.c4}`, v2: `${LINHAS.b1}\n${LINHAS.b2}` }, { L: ["v1", "c", "v2", "c"] })
        const { d } = decidirShow(sh)
        expect(d.estrutura?.cadeias).toEqual([])
        expect(d.rotulos).toEqual({ v1: "verse", c: "chorus", v2: "verse" })
        expect(d.acao).toBe("aplicar")
        // resposta 2 do dono: o refrão chamado de novo é oferecido (nunca tirado sozinho)
        expect(d.estrutura?.repetidos.map(chaveDoRepetido)).toEqual(["referencia:c:1"])
        const sem = show(
            {
                v1: `${LINHAS.a1}
${LINHAS.a2}`,
                c: `${LINHAS.c1}
${LINHAS.c2}
${LINHAS.c3}
${LINHAS.c4}`,
                v2: `${LINHAS.b1}
${LINHAS.b2}`
            },
            { L: ["v1", "c", "v2"] }
        )
        expect(decidirShow(sem).d.estrutura).toBeNull()
    })
})

function decidirComBlocosDe(sh: any, site: string, opcoes: any = {}) {
    const r = rascunhoDe(sh)
    return { r, d: decidirComBlocos(musicaDoShow(sh), r, { internet: internet(site), ...opcoes }) }
}

describe("H2: repetidos", () => {
    // cópia: o refrão colado de novo em slides novos (d1..d4)
    const COPIA = { ...LINHAS, d1: LINHAS.c1, d2: LINHAS.c2, d3: LINHAS.c3, d4: LINHAS.c4 }
    const COM_COPIA = ["a1", "a2", ...REFRAO, "b1", "b2", "d1", "d2", "d3", "d4"]

    it("cópia inteira: oferecida (nunca tirada sozinha); a música é aplicada", () => {
        const { d } = decidirShow(show(COPIA, { L: COM_COPIA }))
        expect(d.acao).toBe("aplicar")
        expect(d.estrutura?.repetidos.map((x) => [x.tipo, x.cabeca, x.nome, x.depoisDe, x.noFim, x.slides, x.linhas])).toEqual([["copia", "d1", "Refrão", "Verso", true, 4, ["Santo santo santo", "Deus poderoso"]]])
    })

    it("leva K (revisao 12): cópia com segunda língua diferente da do original não é oferecida (a tradução não some)", () => {
        const sh: any = show(COPIA, { L: COM_COPIA })
        sh.slides.d1.aliancaLinguas = { en: { linhas: ["Holy holy holy"] } }
        expect(decidirShow(sh).d.estrutura?.repetidos || []).toEqual([])
        // a mesma tradução nos dois: continua oferecida
        sh.slides.c1.aliancaLinguas = { en: { linhas: ["Holy holy holy"] } }
        expect((decidirShow(sh).d.estrutura?.repetidos || []).length).toBe(1)
    })

    it("o mesmo refrão chamado de novo: oferecido como referência (sai do leiaute, o slide fica)", () => {
        const sh = show(LINHAS, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO] })
        const { r, d } = decidirShow(sh)
        const rep = d.estrutura!.repetidos
        expect(rep.map(chaveDoRepetido)).toEqual(["referencia:c1:1"])
        expect(aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: rep })).toBeNull()
        expect(r.layouts.L.slides.map((e) => e.id)).toEqual(["a1", "c1", "b1"])
        expect(r.slides.c4).toBeTruthy()
    })

    it("tirar a cópia: some do show e de todos os leiautes; o original fica", () => {
        const sh = show(COPIA, { L: COM_COPIA, Outro: ["c1", "c2", "c3", "c4", "d1", "d2", "d3", "d4"] })
        const { r, d } = decidirShow(sh)
        expect(aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: d.estrutura!.repetidos })).toBeNull()
        expect(["d1", "d2", "d3", "d4"].some((id) => r.slides[id])).toBe(false)
        expect(r.layouts.Outro.slides.map((e) => e.id)).toEqual(["c1"])
        expect(r.slides.c1.children).toEqual(["c2", "c3", "c4"])
    })

    it("só uma linha a mais, ou só duas linhas, ou uma marca '(2x)': não é repetido", () => {
        const umaAMais = show({ ...COPIA, d4: LINHAS.c4 + "\nE mais uma" } as any, { L: COM_COPIA })
        expect(decidirShow(umaAMais).d.estrutura?.repetidos.length || 0).toBe(0)
        const site2 = `[Verse]\nUm dois três\n[Chorus]\nSanto santo\nDigno`
        const duas = show({ v: "Um dois três", c1: "Santo santo", c2: "Digno", d1: "Santo santo", d2: "Digno" }, { L: ["v", "c1", "c2", "d1", "d2"] })
        expect(decidirComBlocosDe(duas, site2).d.estrutura?.repetidos || []).toEqual([])
        const bis = show({ ...COPIA, d4: LINHAS.c4 + " (2x)" }, { L: COM_COPIA })
        expect(decidirShow(bis).d.estrutura?.repetidos || []).toEqual([])
    })

    it("linha com formatação diferente (uma palavra destacada) não é cópia", () => {
        const sh: any = show(COPIA, { L: COM_COPIA })
        sh.slides.d2.items[0].lines[0].text = [
            { value: "Deus ", style: "" },
            { value: "poderoso", style: "font-weight:bold;" }
        ]
        expect(decidirShow(sh).d.estrutura?.repetidos || []).toEqual([])
    })

    it("o arranjo mudou depois da sugestão: o 'Tirar' recusa", () => {
        const sh = show(LINHAS, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO] })
        const { r, d } = decidirShow(sh)
        const plano = { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: d.estrutura!.repetidos, arranjo: d.estrutura!.arranjo }
        const igual = JSON.parse(JSON.stringify(r))
        expect(aplicarEstrutura(igual, plano)).toBeNull()
        r.layouts.L.slides.splice(2, 0, { id: "b1" }, { id: "b2" })
        expect(aplicarEstrutura(r, plano)).toBeTruthy()
    })

    it("variação poética (uma palavra diferente) não é cópia", () => {
        const sh = show({ ...COPIA, d2: "Deus glorioso" }, { L: COM_COPIA })
        expect(decidirShow(sh).d.estrutura?.repetidos || []).toEqual([])
    })

    it("cópia com notas, com fundo/ação na entrada, com estilo diferente, ou num leiaute sem o original: não é oferecida", () => {
        const notas = show({ ...COPIA, d2: { t: LINHAS.c2, notes: "subir o tom" } }, { L: COM_COPIA })
        expect(decidirShow(notas).d.estrutura?.repetidos || []).toEqual([])
        const fundo = show(COPIA, { L: [...COM_COPIA.slice(0, -1), { id: "d4", background: "x" }] })
        expect(decidirShow(fundo).d.estrutura?.repetidos || []).toEqual([])
        const estilo: any = show(COPIA, { L: COM_COPIA })
        estilo.slides.d3.items[0].style = "top:0;color:red;"
        expect(decidirShow(estilo).d.estrutura?.repetidos || []).toEqual([])
        const curto = show(COPIA, { L: COM_COPIA, Curto: ["d1", "d2", "d3", "d4"] })
        expect(decidirShow(curto).d.estrutura?.repetidos || []).toEqual([])
    })

    it("repetido que já não é mais oferecido na hora de tirar: não grava (mudou)", () => {
        const sh = show(COPIA, { L: COM_COPIA })
        const { r, d } = decidirShow(sh)
        r.slides.d2.notes = "anotação nova"
        expect(aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: d.estrutura!.repetidos })).toBeTruthy()
    })
})

describe("Desfazer da estrutura (fotos)", () => {
    const COPIA = { ...LINHAS, d1: LINHAS.c1, d2: LINHAS.c2, d3: LINHAS.c3, d4: LINHAS.c4 }
    const preparar = () => {
        const sh = show(COPIA, { L: ["a1", { id: "a2", nextTimer: 3 }, ...REFRAO, "b1", "b2", "d1", "d2", "d3", "d4"] })
        const { r, d } = decidirShow(sh)
        const original = JSON.parse(JSON.stringify(r)) as Rascunho
        aplicarEstrutura(r, { mudancas: [{ slideId: "c1", estado: { group: "Refrão", globalGroup: "chorus", color: "#f00" } }], cadeias: d.estrutura!.cadeias, tirar: d.estrutura!.repetidos })
        return { original, r, fotos: fotosDaMudanca(original, r) }
    }

    it("aplicar e desfazer devolve slides e leiautes idênticos (inclusive os apagados)", () => {
        const { original, r, fotos } = preparar()
        expect(estaComoAFoto(r, fotos.depois)).toBe(true)
        aplicarFoto(r, fotos.antes)
        expect(r).toEqual(original)
    })

    it("escrever = aplicar a foto 'depois' no show como estava", () => {
        const { original, r, fotos } = preparar()
        const alvo = JSON.parse(JSON.stringify(original))
        aplicarFoto(alvo, fotos.depois)
        expect(alvo).toEqual(r)
    })

    it("mexido depois (fundo numa entrada): não está mais como a foto; só o texto corrigido: está", () => {
        const { r, fotos } = preparar()
        const texto = JSON.parse(JSON.stringify(r))
        texto.slides.c2.items[0].lines[0].text[0].value = "Deus todo-poderoso"
        expect(estaComoAFoto(texto, fotos.depois)).toBe(true)
        r.layouts.L.slides[1].background = "outro"
        expect(estaComoAFoto(r, fotos.depois)).toBe(false)
    })

    it("a ordem das chaves e a cor vazia (null ou sem a chave) não fazem parecer 'mudou depois'", () => {
        const { r, fotos } = preparar()
        const e = r.layouts.L.slides[0] as any
        r.layouts.L.slides[0] = Object.fromEntries(Object.entries(e).reverse()) as any
        const s: any = r.slides.a1
        r.slides.a1 = Object.fromEntries(Object.entries(s).reverse()) as any
        expect(estaComoAFoto(r, fotos.depois)).toBe(true)
        delete (r.slides.b1 as any).color
        expect(estaComoAFoto(r, fotos.depois)).toBe(true)
    })

    it("duas gravações seguidas da mesma música viram uma entrada só", () => {
        const sh = show(COPIA, { L: ["a1", "a2", ...REFRAO, "b1", "b2", "d1", "d2", "d3", "d4"] })
        const { r, d } = decidirShow(sh)
        const original = JSON.parse(JSON.stringify(r))
        aplicarEstrutura(r, { mudancas: [], cadeias: d.estrutura!.cadeias, tirar: [] })
        const meio = JSON.parse(JSON.stringify(r))
        const f1 = fotosDaMudanca(original, meio)
        aplicarEstrutura(r, { mudancas: [], cadeias: [], tirar: d.estrutura!.repetidos })
        const f2 = fotosDaMudanca(meio, r)
        const juntas = juntarFotos(f1, f2)
        expect(estaComoAFoto(r, juntas.depois)).toBe(true)
        aplicarFoto(r, juntas.antes)
        expect(r).toEqual(original)
    })

    it("o diário acima do teto perde os lotes mais antigos (o último fica)", () => {
        const lotes = [{ x: "a".repeat(600) }, { x: "b".repeat(600) }, { x: "c".repeat(600) }]
        expect(podarDiario(lotes, 1300)).toEqual(lotes.slice(1))
        expect(podarDiario(lotes, 10)).toEqual(lotes.slice(2))
    })
})

describe("H3: as já aplicadas com rótulo por linha", () => {
    const porLinha = () => {
        const s: any = {}
        Object.entries(LINHAS).forEach(([id, t]) => (s[id] = { t, globalGroup: id.startsWith("c") ? "chorus" : "verse", group: id.startsWith("c") ? "Refrão" : "Verso" }))
        return show(s, { L: ["a1", "a2", ...REFRAO, "b1", "b2", ...REFRAO] })
    }

    it("rotuloPorLinha: verdadeiro para 'Refrão 1, 2' vizinhos; falso para pai+filhos, rótulos diferentes e o mesmo pai repetido", () => {
        const sh = porLinha()
        expect(rotuloPorLinha(musicaDoShow(sh), rascunhoDe(sh))).toBe(true)
        const organizada = show({ v: { t: "a", globalGroup: "verse", children: ["v2"] }, v2: { t: "b", group: null }, c: { t: "c", globalGroup: "chorus" } }, { L: ["v", "c", "c"] })
        expect(rotuloPorLinha(musicaDoShow(organizada), rascunhoDe(organizada))).toBe(false)
    })

    it("reagrupar: os rótulos batem com a internet → aplica só a junção (sem mudar rótulo)", () => {
        const sh = porLinha()
        const r = rascunhoDe(sh)
        const d = decidirComBlocos(musicaDoShow(sh), r, { internet: internet(SITE), reagrupar: true })
        expect(d.acao).toBe("aplicar")
        expect(d.estrutura?.cadeias).toEqual([["a1", "a2"], REFRAO, ["b1", "b2"]])
    })

    it("reagrupar: o dono mudou um rótulo à mão → revisar com o motivo", () => {
        const sh: any = porLinha()
        sh.slides.b2.globalGroup = "bridge"
        const d = decidirComBlocos(musicaDoShow(sh), rascunhoDe(sh), { internet: internet(SITE), reagrupar: true })
        expect(d.acao).toBe("revisar")
        expect(d.motivos).toContain(MOTIVO_MUDADA_A_MAO)
    })

    it("nome de parte posto à mão ('Final do coro' sem grupo global, 'Coro da igreja'): revisar, nada sozinho", () => {
        const sh: any = porLinha()
        sh.slides.c4.group = "Final do coro"
        delete sh.slides.c4.globalGroup
        const d = decidirComBlocos(musicaDoShow(sh), rascunhoDe(sh), { internet: internet(SITE), reagrupar: true })
        expect(d.acao).toBe("revisar")
        expect(d.motivos).toContain(MOTIVO_NOME_A_MAO)
        const coro: any = porLinha()
        Object.keys(coro.slides)
            .filter((k) => k.startsWith("c"))
            .forEach((k) => (coro.slides[k].group = "Coro da igreja"))
        const d2 = decidirComBlocos(musicaDoShow(coro), rascunhoDe(coro), { internet: internet(SITE), reagrupar: true })
        expect(d2.acao).toBe("revisar")
        expect(nomeDadoAMao({ group: "Coro da igreja", globalGroup: "chorus" })).toBe(true)
        expect(nomeDadoAMao({ group: "Refrão", globalGroup: "chorus" })).toBe(false)
        expect(nomeDadoAMao({ group: "Verso", globalGroup: null })).toBe(false)
        expect(nomeDadoAMao({ group: "Final do coro", globalGroup: null })).toBe(true)
    })

    it("reagrupar sem a internet achar: sem mudança (nunca a sugestão da letra por cima das partes)", () => {
        const sh = porLinha()
        const d = decidirComBlocos(musicaDoShow(sh), rascunhoDe(sh), { internet: null, consulta: "nao-achou", reagrupar: true })
        expect(d.acao).toBe("sem-mudanca")
    })
})
