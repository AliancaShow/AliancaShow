// Leva F (F4): casos de musicas de louvor em portugues (letras inventadas para o teste, no estilo das reais).
import { describe, expect, it } from "vitest"
import {
    analisarTextoDaInternet,
    casarComInternet,
    decidir,
    jaTemPartes,
    linhaDeAcordes,
    backupEhOMeu,
    backupEhOMeu,
    melhorResultado,
    motivoParaPular,
    nomeDoBackup,
    separarParaGravar,
    motivoParaPular,
    nomeDoBackup,
    separarParaGravar,
    mudancasDe,
    normalizarLinha,
    oQueDesfazer,
    pareceMedley,
    resumoDoLote,
    rotuloDoCabecalho,
    sugestaoPelaLetra,
    type EntradaDoDiario,
    type MusicaParaPartes,
    type PaiDaMusica
} from "./aliancaPartesLogica"

const V1 = "Quando eu me levanto pela manhã\nTua graça já está lá\nTeu amor me alcança outra vez\nE eu posso respirar"
const V2 = "Nos vales escuros eu não temo\nTua vara me consola\nMesmo quando tudo vai mal\nTua mão me segura agora"
const C = "Santo, santo é o Senhor\nDigno de todo louvor\nO céu e a terra cantam\nGrande é o nosso Deus"
const PC = "E o meu coração se rende\nSe rende a Ti"
const P = "Nada vai nos separar\nDo amor que nos salvou\nNada vai nos separar\nJesus é o Senhor"

const pai = (id: string, texto: string, extra: Partial<PaiDaMusica> = {}): PaiDaMusica => ({ id, texto, group: "", ...extra })
const musica = (nome: string, pais: PaiDaMusica[], arranjo: string[]): MusicaParaPartes => ({ nome, pais, arranjo })

// a musica tipica: V1 C V2 C C (o mesmo pai do refrao repetido no arranjo)
const tipica = musica("Santo é o Senhor", [pai("a", V1, { group: "Verso" }), pai("b", C), pai("c", V2)], ["a", "b", "c", "b", "b"])

const GENIUS = `[Verse 1: Ministério Teste]\n${V1}\n\n[Chorus]\n${C}\n\n[Verse 2]\n${V2}\n\n[Chorus]\n${C}\n\n[Bridge]\n${P}\n\n[Chorus]\n${C} (2x)`

describe("texto: normalizar e reconhecer", () => {
    it("tira acento, pontuacao e marcas de repeticao", () => {
        expect(normalizarLinha("Santo, santo é o Senhor! (2x)")).toBe("santo santo e o senhor")
        expect(normalizarLinha("Grande é o nosso Deus x2")).toBe("grande e o nosso deus")
        expect(normalizarLinha("Aleluia (Bis)")).toBe("aleluia")
    })
    it("cabecalhos em ingles e portugues (Genius, UG, Cifra Club)", () => {
        expect(rotuloDoCabecalho("Verse 1")).toEqual({ rotulo: "verse", certeza: "certa" })
        expect(rotuloDoCabecalho("Chorus: Ministério Teste")).toEqual({ rotulo: "chorus", certeza: "certa" })
        expect(rotuloDoCabecalho("Refrão")).toEqual({ rotulo: "chorus", certeza: "certa" })
        expect(rotuloDoCabecalho("Coro")?.rotulo).toBe("chorus")
        expect(rotuloDoCabecalho("Pré-Refrão")?.rotulo).toBe("pre_chorus")
        expect(rotuloDoCabecalho("Pre-Chorus")?.rotulo).toBe("pre_chorus")
        expect(rotuloDoCabecalho("Ponte")?.rotulo).toBe("bridge")
        expect(rotuloDoCabecalho("Final")?.rotulo).toBe("outro")
        expect(rotuloDoCabecalho("Estrofe 2")?.rotulo).toBe("verse")
        expect(rotuloDoCabecalho("Primeira Parte")).toEqual({ rotulo: "verse", certeza: "media" })
        expect(rotuloDoCabecalho("Segunda Parte")).toEqual({ rotulo: "verse", certeza: "media" })
        expect(rotuloDoCabecalho("Tab - Intro")).toEqual({ rotulo: null, certeza: "certa" })
        expect(rotuloDoCabecalho("Qualquer Coisa")).toBeNull()
    })
    it("linhas so de acordes e tablatura saem", () => {
        expect(linhaDeAcordes("G  D/F#  Em7  C9")).toBe(true)
        expect(linhaDeAcordes("   A2      E/G#   F#m7(11)  ")).toBe(true)
        expect(linhaDeAcordes("E|-----3---2---|")).toBe(true)
        expect(linhaDeAcordes("Grande é o nosso Deus")).toBe(false)
        // "E" sozinho e acorde; uma linha de letra com "E" nao e so acorde
        expect(linhaDeAcordes("E o meu coração se rende")).toBe(false)
    })
    it("Cifra Club: cabecalho solto, acordes no meio, secao de tablatura vazia sai", () => {
        const s = analisarTextoDaInternet(`[Intro] G D Em C\n\n[Primeira Parte]\nG        D\n${V1}\n\nRefrão:\nC      G\n${C}\n\n[Tab - Solo]\nE|---3---|`)
        expect(s.map((x) => [x.original, x.rotulo, x.linhas.length])).toEqual([
            ["Primeira Parte", "verse", 4],
            ["Refrão", "chorus", 4]
        ])
    })
})

describe("a) sugestao pela propria letra", () => {
    it("refrao repetido no arranjo = Refrão; o resto Verso", () => {
        const s = sugestaoPelaLetra(tipica)
        expect(s.rotulos).toEqual({ a: "verse", b: "chorus", c: "verse" })
    })
    it("refrao em slides DIFERENTES com o mesmo texto (rascunho do Sirvo, ProPresenter): os dois viram Refrão, com aviso", () => {
        const m = musica("Santo é o Senhor", [pai("a", V1), pai("b", C), pai("c", V2), pai("d", C.replace("Senhor", "Senhor!"))], ["a", "b", "c", "d"])
        const s = sugestaoPelaLetra(m)
        expect(s.rotulos).toEqual({ a: "verse", b: "chorus", c: "verse", d: "chorus" })
        expect(s.avisos.join()).toContain("Refrão 1")
    })
    it("pre-refrao: repetido, menor e sempre logo antes do refrao", () => {
        const m = musica("Rendido", [pai("v1", V1), pai("pc", PC), pai("c", C), pai("v2", V2)], ["v1", "pc", "c", "v2", "pc", "c", "c"])
        expect(sugestaoPelaLetra(m).rotulos).toEqual({ v1: "verse", pc: "pre_chorus", c: "chorus", v2: "verse" })
    })
    it("musica sem refrao (hino de estrofes): tudo Verso, com o motivo", () => {
        const m = musica("Hino 42", [pai("a", V1), pai("b", V2), pai("c", P)], ["a", "b", "c"])
        const s = sugestaoPelaLetra(m)
        expect(Object.values(s.rotulos)).toEqual(["verse", "verse", "verse"])
        expect(s.motivos.join()).toContain("nenhum bloco se repete")
    })
    it("hino com o refrao DENTRO de cada estrofe: avisa", () => {
        const fim = "\nGlória, glória, aleluia\nGlória ao Rei Jesus"
        const m = musica("Hino 7", [pai("a", V1 + fim), pai("b", V2 + fim), pai("c", P + fim)], ["a", "b", "c"])
        expect(sugestaoPelaLetra(m).motivos.join()).toContain("refrão parece estar dentro")
    })
    it("musica que comeca pelo refrao e com bloco diferente no fim: so motivos (nunca vira Ponte sem a internet)", () => {
        const m = musica("Grande é o Senhor", [pai("c", C), pai("v", V1), pai("p", P)], ["c", "v", "c", "p"])
        const s = sugestaoPelaLetra(m)
        expect(s.rotulos.p).toBe("verse")
        expect(s.motivos.join()).toContain("começa pelo refrão")
        expect(s.motivos.join()).toContain("depois do último refrão")
    })
    it("medley pelo nome", () => {
        expect(pareceMedley("Grande é o Senhor / Digno é o Senhor")).toBe(true)
        expect(pareceMedley("Medley Hinos")).toBe(true)
        expect(pareceMedley("Santo + Digno")).toBe(true)
        expect(pareceMedley("Santo é o Senhor")).toBe(false)
    })
    it("medley: dois refroes que se repetem igual = duvida", () => {
        const C2 = "Digno é o Cordeiro\nQue foi morto e vive\nDigno é o Cordeiro\nPara sempre reinará"
        const m = musica("Santo / Digno", [pai("v", V1), pai("c1", C), pai("w", V2), pai("c2", C2)], ["v", "c1", "c1", "w", "c2", "c2"])
        const s = sugestaoPelaLetra(m)
        expect(s.motivos.join()).toContain("medley")
        expect(s.motivos.join()).toContain("mais de um bloco se repete")
    })
})

describe("b) casar com o texto da internet", () => {
    it("Genius com [Verse 1]/[Chorus]: tudo casa, confianca ALTA", () => {
        const r = casarComInternet(tipica, analisarTextoDaInternet(GENIUS), { titulo: "Santo é o Senhor" })
        expect(r.rotulos).toEqual({ a: "verse", b: "chorus", c: "verse" })
        expect(r.cobertura).toBe(1)
        expect(r.alta).toBe(true)
    })
    it("musica parcial (o show so tem parte da musica do site): continua ALTA, so as linhas do show contam", () => {
        const m = musica("Santo é o Senhor", [pai("a", V1), pai("b", C)], ["a", "b", "b"])
        expect(casarComInternet(m, analisarTextoDaInternet(GENIUS)).alta).toBe(true)
    })
    it("estrofe quebrada em pai + filhos (o texto do pai inclui os filhos) casa inteira", () => {
        const m = musica("Santo é o Senhor", [pai("a", V1), pai("b", C), pai("c", V2), pai("d", P)], ["a", "b", "c", "b", "d", "b"])
        const r = casarComInternet(m, analisarTextoDaInternet(GENIUS))
        expect(r.rotulos).toEqual({ a: "verse", b: "chorus", c: "verse", d: "bridge" })
        expect(r.alta).toBe(true)
    })
    it("fronteira no meio de um slide pai (fim do verso + comeco do refrao juntos) -> revisar", () => {
        const misturado = V1.split("\n").slice(2).join("\n") + "\n" + C.split("\n").slice(0, 2).join("\n")
        const m = musica("Santo é o Senhor", [pai("a", V1.split("\n").slice(0, 2).join("\n")), pai("x", misturado), pai("b", C)], ["a", "x", "b"])
        const r = casarComInternet(m, analisarTextoDaInternet(GENIUS))
        expect(r.fronteiraNoMeio).toEqual(["x"])
        expect(r.alta).toBe(false)
        expect(decidir(m, { internet: { secoes: analisarTextoDaInternet(GENIUS) } }).acao).toBe("revisar")
    })
    it("outra musica com linhas parecidas -> revisar (cobertura baixa e titulo diferente)", () => {
        const outra = `[Verse 1]\nQuando eu me deito pela noite\nTua paz já está aqui\n\n[Chorus]\nSanto, santo é o Cordeiro\nDigno de toda honra`
        const r = casarComInternet(tipica, analisarTextoDaInternet(outra), { titulo: "Cordeiro Santo" })
        expect(r.alta).toBe(false)
        expect(r.tituloOk).toBe(false)
        expect(r.cobertura).toBeLessThan(0.8)
        expect(decidir(tipica, { internet: { secoes: analisarTextoDaInternet(outra), titulo: "Cordeiro Santo" } }).origem).toBe("letra")
    })
    it("mesma letra mas o titulo achado e de outra musica: nao aplica sozinho", () => {
        const r = casarComInternet(tipica, analisarTextoDaInternet(GENIUS), { titulo: "Oceanos" })
        expect(r.cobertura).toBe(1)
        expect(r.alta).toBe(false)
    })
    it('"Primeira Parte/Segunda Parte" (Cifra Club) -> revisar, com a sugestao', () => {
        const cifra = `[Primeira Parte]\n${V1}\n\n[Refrão]\n${C}\n\n[Segunda Parte]\n${V2}`
        const d = decidir(tipica, { internet: { secoes: analisarTextoDaInternet(cifra), titulo: "Santo é o Senhor" } })
        expect(d.acao).toBe("revisar")
        expect(d.origem).toBe("internet")
        expect(d.rotulos).toEqual({ a: "verse", b: "chorus", c: "verse" })
        expect(d.motivos.join()).toContain("Primeira/Segunda Parte")
    })
    it("ordem diferente do texto achado -> revisar", () => {
        const invertido = `[Chorus]\n${C}\n\n[Verse 1]\n${V1}\n\n[Verse 2]\n${V2}`
        const m = musica("Santo é o Senhor", [pai("a", V1), pai("c", V2), pai("b", C)], ["a", "c", "b"])
        const r = casarComInternet(m, analisarTextoDaInternet(invertido))
        expect(r.ordemOk).toBe(false)
        expect(r.alta).toBe(false)
    })
    it("texto sem rotulo nenhum (Letras.mus.br): nao serve, cai na letra", () => {
        const d = decidir(tipica, { internet: { secoes: analisarTextoDaInternet(`${V1}\n\n${C}\n\n${V2}`) } })
        expect(d.origem).toBe("letra")
        expect(d.acao).toBe("revisar")
    })
})

describe("a decisao", () => {
    it("ALTA e muda algo: aplicar", () => {
        const d = decidir(tipica, { internet: { secoes: analisarTextoDaInternet(GENIUS), titulo: "Santo é o Senhor" } })
        expect(d.acao).toBe("aplicar")
        expect(d.origem).toBe("internet")
    })
    it("sem internet nunca aplica sozinho: revisar com a sugestao da letra", () => {
        const d = decidir(tipica)
        expect(d.acao).toBe("revisar")
        expect(d.rotulos.b).toBe("chorus")
        expect(d.motivos).toContain("sem consulta à internet")
    })
    it("ja certa: sem mudanca", () => {
        const certa = musica("Santo é o Senhor", [pai("a", V1, { globalGroup: "verse" }), pai("b", C, { globalGroup: "chorus" }), pai("c", V2, { globalGroup: "verse" })], ["a", "b", "c", "b"])
        expect(decidir(certa, { internet: { secoes: analisarTextoDaInternet(GENIUS) }, refazer: true }).acao).toBe("sem-mudanca")
    })
    it("ja tem partes: pula, a nao ser com 'refazer'", () => {
        const com = musica("X", [pai("a", V1, { globalGroup: "verse" }), pai("b", C, { globalGroup: "chorus" })], ["a", "b", "b"])
        expect(jaTemPartes(com)).toBe(true)
        expect(decidir(com).acao).toBe("pular")
        expect(decidir(com, { refazer: true }).acao).not.toBe("pular")
    })
    it("'ja tem partes': nome proprio conta; Verso, Verse 1, '—', vazio e Slide nao", () => {
        expect(jaTemPartes(musica("X", [pai("a", V1, { group: "Verso" }), pai("b", C, { group: "" })], []))).toBe(false)
        expect(jaTemPartes(musica("X", [pai("a", V1, { group: "Verse 1" }), pai("b", C, { group: "—" }), pai("c", V2, { group: "Slide" })], []))).toBe(false)
        expect(jaTemPartes(musica("X", [pai("a", V1, { group: "Refrão" })], []))).toBe(true)
        expect(jaTemPartes(musica("X", [pai("a", V1, { group: "Verso", globalGroup: "verse" })], []))).toBe(false)
    })
})

describe("aplicar e desfazer", () => {
    const grupos = { chorus: { name: "chorus", color: "#f525d2", default: true }, verse: { name: "verse", color: "#5825f5", default: true } }
    const traduzir = (n: string) => ({ chorus: "Refrão", verse: "Verso" })[n] || n
    it("so os pais que mudam; nome e cor do grupo global (o numero o FreeShow poe)", () => {
        const m = musica("X", [pai("a", V1, { group: "Verso", globalGroup: "verse", color: "#5825f5" }), pai("b", C, { group: "", color: null })], ["a", "b", "b"])
        expect(mudancasDe(m, { a: "verse", b: "chorus" }, grupos, traduzir)).toEqual([{ slideId: "b", antes: { group: "", globalGroup: undefined, color: null }, depois: { group: "Refrão", globalGroup: "chorus", color: "#f525d2" } }])
    })
    it("desfazer o lote: so onde o slide ainda esta como o lote deixou", () => {
        const depois = { group: "Refrão", globalGroup: "chorus", color: "#f525d2" }
        const diario: EntradaDoDiario[] = [
            { showId: "s1", slideId: "b", antes: { group: "", globalGroup: null, color: null }, depois },
            { showId: "s2", slideId: "b", antes: { group: "", globalGroup: null, color: null }, depois }
        ]
        // em s2 o operador mudou o slide depois do lote
        const atual = (show: string) => (show === "s1" ? depois : { ...depois, globalGroup: "bridge" })
        expect(oQueDesfazer(diario, atual).map((e) => e.showId)).toEqual(["s1"])
    })
    it("resumo do lote", () => expect(resumoDoLote(["aplicar", "aplicar", "revisar", "pular", "sem-mudanca"])).toBe("2 organizadas, 1 para revisar, 1 sem mudança, 1 puladas"))
})

describe("escolher o resultado da busca", () => {
    it("o de titulo certo; artista desempata", () => {
        const r = [
            { title: "Oceanos", artist: "Hillsong", source: "Genius" },
            { title: "Santo é o Senhor (Ao Vivo)", artist: "Outro", source: "Genius" },
            { title: "Santo é o Senhor", artist: "Ministério Teste", source: "Ultimate Guitar" }
        ]
        expect(melhorResultado("Santo é o Senhor", "Ministério Teste", r)?.source).toBe("Ultimate Guitar")
        expect(melhorResultado("Nada a ver", "", r)).toBeNull()
    })
})

describe("quem fica de fora (revisao M1/A2)", () => {
    it("travada, so leitura, rascunho, nao musica e no ar ficam sempre de fora", () => {
        expect(motivoParaPular({ travada: true }, false)).toContain("bloqueada")
        expect(motivoParaPular({ somenteLeitura: true }, false)).toContain("só de leitura")
        expect(motivoParaPular({ rascunho: true }, false)).toContain("rascunho")
        expect(motivoParaPular({ referencia: "scripture" }, false)).toContain("não é música")
        expect(motivoParaPular({ noAr: true }, false)).toContain("no ar")
    })
    it("aberta e no roteiro: so no lote de todas", () => {
        expect(motivoParaPular({ aberta: true, noRoteiro: true }, false)).toBeNull()
        expect(motivoParaPular({ aberta: true }, true)).toContain("aberta")
        expect(motivoParaPular({ noRoteiro: true }, true)).toContain("roteiro")
    })
    it("na hora de gravar: a que entrou no ar ou foi aberta no meio do lote sai", () => {
        const sit: { [id: string]: object } = { a: {}, b: { noAr: true }, c: { aberta: true } }
        const r = separarParaGravar(["a", "b", "c"], (id) => sit[id], true)
        expect(r.gravar).toEqual(["a"])
        expect(r.fora.map((f) => f.id)).toEqual(["b", "c"])
    })
})

describe("o backup que o lote pediu (revisao B2)", () => {
    it("aceita o zip automatico do minuto do pedido; recusa outro minuto e o manual", () => {
        const t = new Date(2026, 11, 8, 19, 30, 10).getTime()
        const meu = "C:/dados/backups/" + nomeDoBackup(new Date(t)) + ".zip"
        expect(backupEhOMeu(meu, t, t + 20000)).toBe(true)
        expect(backupEhOMeu(meu.replace("_auto", ""), t, t + 20000)).toBe(false)
        expect(backupEhOMeu("C:/dados/backups/" + nomeDoBackup(new Date(t - 3600000)) + ".zip", t, t + 20000)).toBe(false)
        expect(backupEhOMeu(undefined, t, t)).toBe(false)
    })
})
