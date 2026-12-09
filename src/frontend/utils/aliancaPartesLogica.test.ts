// Leva F (F4): casos de musicas de louvor em portugues (letras inventadas para o teste, no estilo das reais).
import { describe, expect, it } from "vitest"
import {
    candidatosDaBusca,
    consultarLetra,
    motivoDaConsulta,
    seloDaConsulta,
    analisarTextoDaInternet,
    anotarNaMemoria,
    classificarBusca,
    classificarPegar,
    juntarRevisar,
    lerMemoria,
    lerRevisar,
    MOTIVO_DA_CONSULTA,
    chaveDoBackup,
    contarFaltam,
    desistiu,
    gravarComPrioridade,
    memoriaDoPulo,
    TENTATIVAS_MAX,
    mudouDesde,
    proximaRodada,
    pulaPelaMemoria,
    resumoDaRodada,
    rodadaCheia,
    seloDaConsulta,
    type ItemGuardado,
    type MemoriaDasConsultas,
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
        expect(d.motivos).toContain("consulta desligada")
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

// ---------------------------------------------------------------- leva G (G1/G8) e a revisao
describe("leva G: o motivo e o selo de cada musica", () => {
    it("consultou e nao achou: 'a internet não achou', nunca 'sem consulta'", () => {
        const d = decidir(tipica, { consulta: "nao-achou" })
        expect(d.motivos).toContain("a internet não achou")
        expect(d.motivos.join(" ")).not.toMatch(/sem consulta/)
        expect(seloDaConsulta("nao-achou", d.origem)).toBe("a internet não achou")
    })
    it("falhou: 'não respondeu (tenta de novo na próxima rodada)'", () => {
        const d = decidir(tipica, { consulta: "falhou" })
        expect(d.motivos).toContain(MOTIVO_DA_CONSULTA.falhou)
        expect(seloDaConsulta("falhou", d.origem)).toBe("a internet não respondeu (tenta de novo na próxima rodada)")
    })
    it("revisao 7: 'sem-rotulos' diz que achou a letra sem as partes marcadas (sem se contradizer)", () => {
        expect(MOTIVO_DA_CONSULTA["sem-rotulos"]).toBe("a internet achou a letra, mas sem as partes marcadas")
        expect(seloDaConsulta("sem-rotulos", "letra")).not.toMatch(/não achou/)
    })
    it("bloqueado, desligada, desistiu e nao-consultada tem a frase propria", () => {
        expect(seloDaConsulta("bloqueado", "letra")).toBe("o site recusou (excesso de pedidos)")
        expect(seloDaConsulta("desligada", "letra")).toBe("consulta desligada")
        expect(seloDaConsulta(undefined, "letra")).toBe("consulta desligada")
        expect(seloDaConsulta("nao-consultada", null)).toBe("não consultada ainda (próxima rodada)")
        expect(seloDaConsulta("desistiu", "letra")).toBe(`não respondeu (${TENTATIVAS_MAX} tentativas)`)
        expect(seloDaConsulta("achou", "internet")).toBe("pela internet")
    })
})

describe("leva G: classificar a consulta (revisao 2 e 6)", () => {
    it("0 fontes responderam = falhou, nunca 'nao achou'", () => {
        expect(classificarBusca({ respondeu: 0, falhou: 2 }, false)).toBe("falhou")
        expect(classificarBusca(null, false)).toBe("falhou")
        expect(classificarBusca({ respondeu: 0, indisponivel: 1, falhou: 0 }, false)).toBe("falhou")
    })
    it("'nao achou' so se nenhuma fonte falhou: uma respondeu e a outra deu prazo/5xx = falhou (volta)", () => {
        expect(classificarBusca({ respondeu: 1, falhou: 1 }, false)).toBe("falhou")
        expect(classificarBusca({ respondeu: 2, falhou: 0 }, false)).toBe("nao-achou")
    })
    it("Genius indisponivel por recusa (fora do ar na sessao) nao impede 'nao achou' quando o UG respondeu", () => {
        expect(classificarBusca({ respondeu: 1, falhou: 0, indisponivel: 1 }, false)).toBe("nao-achou")
    })
    it("UG recusou (403/429): sem resultado = bloqueado (volta); com resultado do Genius = segue para pegar", () => {
        expect(classificarBusca({ respondeu: 1, bloqueado: true }, false)).toBe("bloqueado")
        expect(classificarBusca({ respondeu: 1, bloqueado: true }, true)).toBeNull()
    })
    it("pegar: rede caiu = falhou; pagina certa sem letra = nao achou; com rotulos = achou; sem rotulos = sem-rotulos", () => {
        expect(classificarPegar(null, [])).toBe("falhou")
        expect(classificarPegar({ texto: "", estado: "falhou" }, [])).toBe("falhou")
        expect(classificarPegar({ texto: "", estado: "indisponivel" }, [])).toBe("falhou")
        expect(classificarPegar({ texto: "", estado: "respondeu" }, [])).toBe("nao-achou")
        expect(classificarPegar({ texto: "x", estado: "bloqueado", bloqueado: true }, [])).toBe("bloqueado")
        expect(classificarPegar({ texto: GENIUS, estado: "respondeu" }, analisarTextoDaInternet(GENIUS))).toBe("achou")
        expect(classificarPegar({ texto: V1, estado: "respondeu" }, analisarTextoDaInternet(V1))).toBe("sem-rotulos")
    })
})

describe("leva G: rodadas de 20 e a memoria", () => {
    const ANO = 365 * 24 * 3600 * 1000
    const cand = (n: number, modificado: number | null = 100) => Array.from({ length: n }, (_, i) => ({ id: "m" + String(i).padStart(2, "0"), modificado }))
    it("pula as consultadas; 'nao achou' nunca volta, nem depois de 1 ano nem com a musica mudada", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "nao-achou", 100, 0)
        mem = anotarNaMemoria(mem, "m01", "achou", 100, 0, undefined, 1)
        mem = anotarNaMemoria(mem, "m02", "sem-rotulos", 100, 0)
        expect(pulaPelaMemoria(mem.m00, 100 + ANO)).toBe(true)
        expect(pulaPelaMemoria(mem.m00, 100, true)).toBe(true)
        expect(proximaRodada(cand(5), mem).map((c) => c.id)).toEqual(["m03", "m04"])
    })
    it("leva H (H3): 'achou' de antes da regra de blocos volta uma vez; lido sem o padrão sai; com o padrão é contado para consultar", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "achou", 100, 0)
        mem = anotarNaMemoria(mem, "m01", "achou", 100, 0, undefined, 0)
        mem = anotarNaMemoria(mem, "m02", "achou", 100, 0, undefined, 1)
        expect(pulaPelaMemoria(mem.m00, 100)).toBe(false)
        expect(pulaPelaMemoria(mem.m02, 100)).toBe(true)
        expect(proximaRodada(cand(3), mem).map((c) => c.id)).toEqual(["m00", "m01"])
        const f = contarFaltam(cand(3), mem)
        expect(f.paraConsultar.map((c) => c.id)).toEqual(["m01"])
        expect(f.naoLidas.map((c) => c.id)).toEqual(["m00"])
        const lida = lerMemoria(JSON.stringify(mem))
        expect([lida.m00.juntou, lida.m01.juntou, lida.m02.juntou]).toEqual([undefined, 0, 1])
        // H3 que falha conta tentativa e, como as demais, sai da fila depois de TENTATIVAS_MAX
        let h: MemoriaDasConsultas = {}
        for (let t = 0; t < TENTATIVAS_MAX; t++) h = anotarNaMemoria(h, "m", "achou", 100, t, undefined, 0, true)
        expect(h.m.tentativas).toBe(TENTATIVAS_MAX)
        expect(pulaPelaMemoria(h.m, 100)).toBe(true)
        expect(lerMemoria(JSON.stringify(h)).m.tentativas).toBe(TENTATIVAS_MAX)
        // o "juntou" so vale para "achou"
        expect(anotarNaMemoria({}, "x", "nao-achou", 1, 0, undefined, 1).x.juntou).toBeUndefined()
    })
    it("bloqueado nao entra na memoria; 'precisa' e a fila (nao pula)", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "bloqueado", 100, 0)
        expect(mem).toEqual({})
        mem = anotarNaMemoria(mem, "m01", "precisa", 100, 0)
        expect(proximaRodada(cand(2), mem).length).toBe(2)
    })
    it("revisao 3: falhou volta, conta tentativas e depois de 3 rodadas seguidas sai da fila automatica", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "falhou", 100, 0)
        expect(mem.m00.tentativas).toBe(1)
        expect(pulaPelaMemoria(mem.m00, 100)).toBe(false)
        mem = anotarNaMemoria(mem, "m00", "falhou", 100, 1)
        expect(desistiu(mem.m00)).toBe(false)
        mem = anotarNaMemoria(mem, "m00", "falhou", 100, 2)
        expect(mem.m00.tentativas).toBe(TENTATIVAS_MAX)
        expect(desistiu(mem.m00)).toBe(true)
        expect(pulaPelaMemoria(mem.m00, 100)).toBe(true)
    })
    it("revisao 3: uma resposta no meio zera as tentativas", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "falhou", 100, 0)
        mem = anotarNaMemoria(mem, "m00", "falhou", 100, 1)
        mem = anotarNaMemoria(mem, "m00", "precisa", 100, 2)
        mem = anotarNaMemoria(mem, "m00", "falhou", 100, 3)
        expect(mem.m00.tentativas).toBe(1)
    })
    it("revisao 3: as que falharam vao para o fim da fila", () => {
        const mem = anotarNaMemoria({}, "m00", "falhou", 100, 0)
        expect(proximaRodada(cand(3), mem).map((c) => c.id)).toEqual(["m01", "m02", "m00"])
    })
    it("'sem-precisar' volta se a musica mudou depois (ou com 'refazer'); 'nao-musica' so se mudou", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "sem-precisar", 100, 0)
        mem = anotarNaMemoria(mem, "m01", "nao-musica", 100, 0)
        expect(proximaRodada(cand(2, 100), mem)).toEqual([])
        expect(proximaRodada(cand(2, 200), mem).map((c) => c.id)).toEqual(["m00", "m01"])
        expect(proximaRodada(cand(2, 100), mem, true).map((c) => c.id)).toEqual(["m00"])
    })
    it("revisao 1: pulada agora nao volta na mesma sessao, mas tambem nao vai para a memoria", () => {
        expect(proximaRodada(cand(3), {}, false, new Set(["m01"])).map((c) => c.id)).toEqual(["m00", "m02"])
        expect(memoriaDoPulo({ aberta: true })).toBeNull()
        expect(memoriaDoPulo({ noRoteiro: true })).toBeNull()
        expect(memoriaDoPulo({ noAr: true })).toBeNull()
        expect(memoriaDoPulo({ rascunho: true })).toBeNull()
        expect(memoriaDoPulo({ somenteLeitura: true })).toBeNull()
        expect(memoriaDoPulo({ travada: true })).toBeNull() // segunda revisao 5: travada e passageira
        expect(memoriaDoPulo({ referencia: "scripture" })).toBe("nao-musica")
    })
    it("revisao 7: 'faltam' conta so as que vao para a internet; as nao lidas ficam a parte; puladas agora fora", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "m00", "precisa", 100, 0)
        mem = anotarNaMemoria(mem, "m01", "falhou", 100, 0)
        mem = anotarNaMemoria(mem, "m02", "sem-precisar", 100, 0)
        const f = contarFaltam(cand(5), mem, false, new Set(["m04"]))
        expect(f.paraConsultar.map((c) => c.id)).toEqual(["m00", "m01"])
        expect(f.naoLidas.map((c) => c.id)).toEqual(["m03"])
    })
    it("rodada de 20: cheia nas 20 consultas", () => {
        expect(rodadaCheia(19)).toBe(false)
        expect(rodadaCheia(20)).toBe(true)
    })
    it("45 musicas: rodada 1 = 20, rodada 2 = as 20 seguintes, rodada 3 = as 5 ultimas; nenhuma repetida", () => {
        const todas = cand(45)
        let mem: MemoriaDasConsultas = {}
        const rodadas: string[][] = []
        for (let r = 0; r < 4; r++) {
            const feitas = proximaRodada(todas, mem).slice(0, 20)
            feitas.forEach((c) => (mem = anotarNaMemoria(mem, c.id, "nao-achou", c.modificado, r)))
            rodadas.push(feitas.map((c) => c.id))
        }
        expect(rodadas.map((r) => r.length)).toEqual([20, 20, 5, 0])
        expect(new Set(rodadas.flat()).size).toBe(45)
    })
    it("teto da memoria: saem as mais antigas das que se refazem so lendo", () => {
        let mem: MemoriaDasConsultas = {}
        for (let i = 0; i < 6; i++) mem = anotarNaMemoria(mem, "m" + i, "sem-precisar", 1, i, 4)
        expect(Object.keys(mem).sort()).toEqual(["m2", "m3", "m4", "m5"])
    })
    it("segunda revisao 4: o que custou consulta (nao-achou, achou, desistiu) nunca e podado por idade", () => {
        let mem: MemoriaDasConsultas = {}
        mem = anotarNaMemoria(mem, "velha-nao-achou", "nao-achou", 1, 0, 3)
        for (let t = 0; t < TENTATIVAS_MAX; t++) mem = anotarNaMemoria(mem, "velha-desistiu", "falhou", 1, 1, 3)
        mem = anotarNaMemoria(mem, "velha-achou", "achou", 1, 2, 3)
        for (let i = 0; i < 5; i++) mem = anotarNaMemoria(mem, "leitura" + i, i % 2 ? "nao-musica" : "precisa", 1, 10 + i, 3)
        expect(mem["velha-nao-achou"]?.resultado).toBe("nao-achou")
        expect(desistiu(mem["velha-desistiu"])).toBe(true)
        expect(mem["velha-achou"]?.resultado).toBe("achou")
        expect(Object.keys(mem).filter((k) => k.startsWith("leitura"))).toEqual([])
    })
    it("memoria ilegivel ou com lixo: recomeca limpa; falhou guarda as tentativas", () => {
        expect(lerMemoria("{")).toEqual({})
        expect(lerMemoria("[]")).toEqual({})
        expect(lerMemoria(JSON.stringify({ a: { em: 1, resultado: "bloqueado" }, b: { em: 2, resultado: "achou", modificado: 5 }, c: { em: 3, resultado: "falhou", tentativas: 2 } }))).toEqual({
            b: { em: 2, resultado: "achou", modificado: 5 },
            c: { em: 3, resultado: "falhou", modificado: null, tentativas: 2 }
        })
    })
})

describe("leva G: 'Para revisar' acumula e volta ao reabrir", () => {
    const g = (showId: string, modificado = 100): ItemGuardado => ({ showId, nome: showId, consulta: "nao-achou", origem: "letra", rotulos: { a: "chorus" }, modificado })
    it("a rodada nova acrescenta; o mesmo show fica so uma vez (o mais novo); o resolvido sai", () => {
        let l = juntarRevisar([], [g("a"), g("b")])
        l = juntarRevisar(l, [g("c"), { ...g("a"), nome: "A nova" }], ["b"])
        expect(l.map((x) => x.showId)).toEqual(["c", "a"])
        expect(l[1].nome).toBe("A nova")
    })
    it("guarda os ultimos do teto", () => {
        expect(juntarRevisar([g("a"), g("b")], [g("c")], [], 2).map((x) => x.showId)).toEqual(["b", "c"])
    })
    it("show mudado depois da sugestao: marcado 'mudou'", () => {
        expect(mudouDesde(g("a", 100), 100)).toBe(false)
        expect(mudouDesde(g("a", 100), 150)).toBe(true)
        expect(mudouDesde(g("a", 100), undefined)).toBe(false)
    })
    it("revisao 4: guarda so o necessario (sem motivos, avisos nem texto); lista ilegivel = vazia", () => {
        expect(lerRevisar("x")).toEqual([])
        const lido = lerRevisar(JSON.stringify([{ ...g("a"), motivos: ["longo"], avisos: ["x"], texto: "letra inteira" }, { showId: "b" }]))
        expect(lido).toEqual([g("a")])
    })
    it("leva H: guarda as cadeias e os repetidos (listas de ids) e descarta o lixo", () => {
        const rep = { tipo: "copia", cabeca: "d1", ocorrencia: 0, nome: "Refrão", depoisDe: "Verso", noFim: true, slides: 4, linhas: ["Santo", "Digno"] }
        const lido = lerRevisar(JSON.stringify([{ ...g("a"), cadeias: [["c1", "c2"], ["x", 3], "lixo"], repetidos: [rep, { tipo: "outro", cabeca: "z" }], soRepetidos: true, arranjo: ["c1", "v"] }]))
        expect(lido).toEqual([{ ...g("a"), cadeias: [["c1", "c2"]], repetidos: [rep], soRepetidos: true, arranjo: ["c1", "v"] }])
    })
})

describe("revisao 4: o diario do Desfazer tem prioridade no localStorage", () => {
    it("grava de primeira", () => {
        let gravou = 0
        expect(gravarComPrioridade(() => void gravou++)).toBe(true)
        expect(gravou).toBe(1)
    })
    it("sem espaco: libera o 'Para revisar' e grava", () => {
        let livre = false
        const liberou: string[] = []
        const ok = gravarComPrioridade(() => {
            if (!livre) throw new Error("QuotaExceededError")
        }, [() => (liberou.push("revisar"), (livre = true))])
        expect(ok).toBe(true)
        expect(liberou).toEqual(["revisar"])
    })
    it("nem liberando cabe: false (quem chama nao aplica a musica)", () => {
        expect(
            gravarComPrioridade(() => {
                throw new Error("QuotaExceededError")
            }, [() => {}, () => {}])
        ).toBe(false)
    })
})

describe("revisao 8: backup novo a cada rodada", () => {
    it("a chave muda com a rodada", () => {
        expect(chaveDoBackup("L", 1)).not.toBe(chaveDoBackup("L", 2))
        expect(chaveDoBackup("L", 2)).toBe(chaveDoBackup("L", 2))
    })
})

describe("leva G: o resumo da rodada", () => {
    it("com os numeros do desenho", () => {
        expect(resumoDaRodada({ rodada: 2, consultadas: 20, achadas: 6, aplicadas: 4, paraRevisar: 2, jaCertas: 0, naoAchou: 13, falhou: 1, jaTinham: 31, faltam: 140 })).toBe("Rodada 2: 20 consultadas — 6 achadas (4 aplicadas, 2 para revisar), 13 a internet não achou, 1 sem resposta (tenta de novo na próxima). 31 já tinham partes. Faltam 140 músicas para consultar na internet.")
    })
    it("revisao 1 e 7: puladas agora por motivo, desistencias e as ainda nao lidas a parte", () => {
        expect(resumoDaRodada({ rodada: 1, consultadas: 3, achadas: 0, aplicadas: 0, paraRevisar: 0, jaCertas: 0, naoAchou: 1, falhou: 1, desistiu: 1, jaTinham: 0, faltam: 2, naoLidas: 5, puladas: { "está aberta no centro": 1, "não deu para ler": 1 } })).toBe(
            "Rodada 1: 3 consultadas — 0 achadas, 1 a internet não achou, 1 sem resposta (tenta de novo na próxima), 1 sem resposta 3 vezes (arrume à mão). 2 puladas agora (está aberta no centro: 1; não deu para ler: 1); voltam na próxima vez que abrir a janela. Faltam 2 músicas para consultar na internet (e 5 ainda não lidas)."
        )
    })
    it("sem nada faltando", () => {
        expect(resumoDaRodada({ rodada: 3, consultadas: 5, achadas: 0, aplicadas: 0, paraRevisar: 0, jaCertas: 0, naoAchou: 5, falhou: 0, jaTinham: 0, faltam: 0 })).toBe("Rodada 3: 5 consultadas — 0 achadas, 5 a internet não achou. Não falta nenhuma música.")
        // segunda revisao 6: com puladas (em uso na hora do clique) nunca "Não falta nenhuma música"
        const comPuladas = resumoDaRodada({ rodada: 3, consultadas: 0, achadas: 0, aplicadas: 0, paraRevisar: 0, jaCertas: 0, naoAchou: 0, falhou: 0, jaTinham: 0, faltam: 0, puladas: { "está aberta no centro": 1 } })
        expect(comPuladas).not.toContain("Não falta nenhuma música")
        expect(comPuladas).toContain("Só faltam as puladas agora.")
    })
    it("leva H: as reorganizadas em blocos aparecem no resumo", () => {
        const r = resumoDaRodada({ rodada: 1, consultadas: 2, achadas: 2, aplicadas: 2, paraRevisar: 0, jaCertas: 0, naoAchou: 0, falhou: 0, jaTinham: 0, faltam: 0, reorganizadas: 2 })
        expect(r).toContain("2 músicas reorganizadas em blocos (já tinham partes).")
    })
})

describe("leva G, segunda revisao: a consulta de uma musica (consultarLetra, o caminho do lote)", () => {
    const genius = { source: "Genius", key: "https://genius.com/santo-lyrics", title: "Santo", artist: "A" }
    const ug = { source: "Ultimate Guitar", key: "https://tabs.ultimate-guitar.com/tab/a/santo", title: "Santo", artist: "A" }
    const internet = (busca: any, paginas: { [key: string]: any }) => {
        const pedidos: any[] = []
        const perguntar = async (p: any) => {
            pedidos.push(p)
            return p.acao === "buscar" ? busca : (paginas[p.resultado.key] ?? null)
        }
        return { perguntar, pedidos }
    }
    it("1: UG recusou (bloqueado:true) e o Genius achou: vale o que o Genius achou", async () => {
        const { perguntar } = internet({ resultados: [genius], respondeu: 1, falhou: 0, bloqueado: true, fontes: { Genius: "respondeu", "Ultimate Guitar": "bloqueado" } }, { [genius.key]: { texto: "[Chorus]\nSanto santo", estado: "respondeu" } })
        const r = await consultarLetra({ nome: "Santo", artista: "A" }, perguntar)
        expect(r.resultado).toBe("achou")
        expect(r.titulo).toBe("Santo")
        expect(r.fontes?.["Ultimate Guitar"]).toBe("bloqueado")
    })
    it("1: UG em pausa (indisponivel) e o Genius respondeu sem achar: nao achou (como o Genius indisponivel)", async () => {
        const { perguntar } = internet({ resultados: [], respondeu: 1, falhou: 0, indisponivel: 1, bloqueado: false, fontes: { Genius: "respondeu", "Ultimate Guitar": "indisponivel" } }, {})
        expect((await consultarLetra({ nome: "Santo" }, perguntar)).resultado).toBe("nao-achou")
    })
    it("1: UG recusou e o Genius nada achou: bloqueado (volta)", async () => {
        const { perguntar } = internet({ resultados: [], respondeu: 1, falhou: 0, bloqueado: true, fontes: { Genius: "respondeu", "Ultimate Guitar": "bloqueado" } }, {})
        expect((await consultarLetra({ nome: "Santo" }, perguntar)).resultado).toBe("bloqueado")
    })
    it("3: o Genius sem letra ainda tenta o resultado do UG", async () => {
        const { perguntar, pedidos } = internet({ resultados: [genius, ug], respondeu: 2, falhou: 0, bloqueado: false }, { [genius.key]: { texto: "", estado: "respondeu" }, [ug.key]: { texto: "[Verse 1]\nLinha\n[Chorus]\nSanto", estado: "respondeu" } })
        const r = await consultarLetra({ nome: "Santo", artista: "A" }, perguntar)
        expect(r.resultado).toBe("achou")
        expect(pedidos.filter((p) => p.acao === "pegar").map((p) => p.resultado.source)).toEqual(["Genius", "Ultimate Guitar"])
    })
    it("3: as duas paginas sem letra: nao achou; uma falhou: falhou (volta)", async () => {
        const vazia = { texto: "", estado: "respondeu" }
        const a = internet({ resultados: [genius, ug], respondeu: 2, falhou: 0 }, { [genius.key]: vazia, [ug.key]: vazia })
        expect((await consultarLetra({ nome: "Santo" }, a.perguntar)).resultado).toBe("nao-achou")
        const b = internet({ resultados: [genius, ug], respondeu: 2, falhou: 0 }, { [genius.key]: vazia, [ug.key]: { texto: "", estado: "falhou" } })
        expect((await consultarLetra({ nome: "Santo" }, b.perguntar)).resultado).toBe("falhou")
    })
    it("3: pagina do Genius sem letra e o UG tinha falhado na busca: falhou (nunca nao achou)", async () => {
        const { perguntar } = internet({ resultados: [genius], respondeu: 1, falhou: 1 }, { [genius.key]: { texto: "", estado: "respondeu" } })
        expect((await consultarLetra({ nome: "Santo" }, perguntar)).resultado).toBe("falhou")
    })
    it("candidatos: o melhor e o melhor da outra fonte, nada que nao bata o titulo", () => {
        expect(candidatosDaBusca("Santo", "", [genius, { ...genius, key: "x" }, ug]).map((r) => r.source)).toEqual(["Genius", "Ultimate Guitar"])
        expect(candidatosDaBusca("Santo", "", [{ ...ug, title: "Outra Coisa" }])).toEqual([])
    })
    it("6: no ⋮ (so esta musica) os textos nao falam de rodada nem de arrumar a mao", () => {
        for (const c of ["falhou", "desistiu", "bloqueado"] as const) {
            expect(motivoDaConsulta(c, true)).not.toMatch(/rodada|à mão/)
            expect(seloDaConsulta(c, "letra", true)).not.toMatch(/rodada|à mão|3 tentativas/)
        }
        expect(motivoDaConsulta("falhou")).toMatch(/próxima rodada/)
    })
})
