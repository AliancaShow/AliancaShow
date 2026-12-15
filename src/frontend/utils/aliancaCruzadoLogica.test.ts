import { describe, expect, it } from "vitest"
import { ajusteDoFade, atrasoDeSegurar, descreverSaida, FOLGA_DO_ATRASO, porQueNaoSoma, SOMA_CRUZADA_LIGADA, somaCruzadaNoSlide, temMistura, atrasoHerdado, atrasoSemAutoSize, duracaoDeEntrada, ehItemDeFundo, entradaNaVaga, entraSemFade, esperaParaMostrar, FOLGA_DO_ALINHAMENTO, fundoDoIndice, planoDoFundo, quemSomeDeVez, seguradasCobertas, TETO_SEGURAR, trocaDeFundo, trocaSoDeOpacidade } from "./aliancaCruzadoLogica"

describe("esperaParaMostrar (E3)", () => {
    it("sem fadeInOffset gravado: cruzado (0)", () => {
        expect(esperaParaMostrar(500, undefined)).toBe(0)
        expect(esperaParaMostrar(500, null)).toBe(0)
    })
    it("fadeInOffset gravado é respeitado, inclusive 50", () => {
        expect(esperaParaMostrar(500, 50)).toBe(250)
        expect(esperaParaMostrar(800, 25)).toBe(200)
        expect(esperaParaMostrar(500, 0)).toBe(0)
    })
    it("duração 0, torta ou fora da faixa", () => {
        expect(esperaParaMostrar(0, 50)).toBe(0)
        expect(esperaParaMostrar(undefined, 50)).toBe(0)
        expect(esperaParaMostrar(400, 150)).toBe(400)
        expect(esperaParaMostrar(400, -10)).toBe(0)
    })
})

describe("atrasoSemAutoSize (E3)", () => {
    it("pré-cálculo pronto: tira a parte do autosize da saída (500) e da entrada (490)", () => {
        expect(atrasoSemAutoSize(500, 500, true)).toBe(0)
        expect(atrasoSemAutoSize(490, 490, true)).toBe(0)
    })
    it("caminho legado (sem pré-cálculo): os dois atrasados juntos, como antes", () => {
        expect(atrasoSemAutoSize(500, 500, false)).toBe(500)
        expect(atrasoSemAutoSize(490, 490, false)).toBe(490)
    })
    it("atraso do usuário (showTimer/hideTimer) não é descontado", () => {
        expect(atrasoSemAutoSize(2000, 0, true)).toBe(2000)
        expect(atrasoSemAutoSize(300, 500, true)).toBe(0)
    })
})

describe("quemSomeDeVez (E3, cliques rápidos)", () => {
    it("o terceiro clique apaga de vez o que já saía", () => {
        expect(quemSomeDeVez([0], 200)).toEqual([0])
        expect(quemSomeDeVez([0, 150], 300)).toEqual([0, 1])
    })
    it("caixas do mesmo slide que saíram juntas ficam", () => {
        expect(quemSomeDeVez([1000, 1002], 1003)).toEqual([])
    })
    it("sem ninguém saindo, nada some", () => {
        expect(quemSomeDeVez([], 10)).toEqual([])
    })
})

const img = (style: string, extra: any = {}) => ({ type: "media", src: "C:/x/a.png", style, ...extra })
const CHEIA = "top:0px;left:0px;width:1920px;height:1080px;"
const texto = { type: "text", style: "top:700px;left:100px;width:1720px;height:300px;", lines: [] }

describe("ehItemDeFundo (G2)", () => {
    it("imagem de tela cheia na base 1920x1080 sim; sem left/top (0/0) sim", () => {
        expect(ehItemDeFundo(img(CHEIA))).toBe(true)
        expect(ehItemDeFundo(img("width:1920px;height:1080px;"))).toBe(true)
        expect(ehItemDeFundo(img("top:-20px;left:-40px;width:2000px;height:1120px;"))).toBe(true)
    })
    it("logo pequeno, texto, câmera e sem tamanho não", () => {
        expect(ehItemDeFundo(img("top:40px;left:40px;width:300px;height:200px;"))).toBe(false)
        expect(ehItemDeFundo(texto)).toBe(false)
        expect(ehItemDeFundo({ type: "camera", style: CHEIA })).toBe(false)
        expect(ehItemDeFundo(img(""))).toBe(false)
        expect(ehItemDeFundo(null)).toBe(false)
    })
    it("caixa que passa da borda é recortada no quadro", () => {
        expect(ehItemDeFundo(img("top:0px;left:960px;width:1920px;height:1080px;"))).toBe(false)
        expect(ehItemDeFundo(img("top:0px;left:100px;width:1920px;height:1080px;"))).toBe(true)
    })
    it("girada, semitransparente, com condição ou clique para revelar: não", () => {
        expect(ehItemDeFundo(img(CHEIA + "transform: rotate(3deg);"))).toBe(false)
        expect(ehItemDeFundo(img(CHEIA + "opacity:0.5;"))).toBe(false)
        expect(ehItemDeFundo(img(CHEIA + "opacity:1;"))).toBe(true)
        expect(ehItemDeFundo(img(CHEIA, { blend: "multiply" }))).toBe(false)
        expect(ehItemDeFundo(img(CHEIA, { blend: "normal" }))).toBe(true)
        expect(ehItemDeFundo(img(CHEIA, { filter: "opacity(0.6)" }))).toBe(false)
        expect(ehItemDeFundo(img(CHEIA, { conditions: { showItem: [] } }))).toBe(false)
        expect(ehItemDeFundo(img(CHEIA, { clickReveal: true }))).toBe(false)
    })
})

describe("trocaDeFundo (G2)", () => {
    it("o mesmo índice com imagem de tela cheia nos dois slides", () => {
        expect(trocaDeFundo([img(CHEIA), texto], [img(CHEIA), texto], false)).toEqual([0])
    })
    it("índice diferente, sem fundo de um dos lados ou limpando: nenhum", () => {
        expect(trocaDeFundo([texto, img(CHEIA)], [img(CHEIA), texto], false)).toEqual([])
        expect(trocaDeFundo([img(CHEIA), texto], [texto], false)).toEqual([])
        expect(trocaDeFundo([texto], [img(CHEIA), texto], false)).toEqual([])
        expect(trocaDeFundo([img(CHEIA), texto], [img(CHEIA), texto], true)).toEqual([])
        expect(trocaDeFundo(null, [img(CHEIA)], false)).toEqual([])
    })
})

describe("atrasoDeSegurar e entraSemFade (G2)", () => {
    it("espera + atraso de entrada + fade (no mínimo os 500 ms do fade da imagem) + 250", () => {
        expect(atrasoDeSegurar(0, 800, 0)).toBe(1050)
        expect(atrasoDeSegurar(0, 800, 500)).toBe(1550)
        expect(atrasoDeSegurar(400, 800, 0)).toBe(1450)
        expect(atrasoDeSegurar(0, 0, 0)).toBe(750)
        expect(atrasoDeSegurar(0, 200, 0)).toBe(750)
    })
    it("fade curto: a entrada termina com o fade da imagem", () => {
        expect(planoDoFundo([img(CHEIA)], [img(CHEIA)], { entre: true, limpando: false, duracao: 200, duracaoGlobal: 200, espera: 0, atrasoEntrada: 0, agora: 0, fimAnterior: null }).fimEntrada).toBe(500)
    })
    it("sem fade só enquanto a anterior ainda entrava (+100 ms)", () => {
        expect(entraSemFade(1000, null)).toBe(false)
        expect(entraSemFade(1000, 1500)).toBe(true)
        expect(entraSemFade(1599, 1500)).toBe(true)
        expect(entraSemFade(1600, 1500)).toBe(false)
    })
})

describe("planoDoFundo (G2)", () => {
    const base = { entre: true, limpando: false, duracao: 800, duracaoGlobal: 800, espera: 0, atrasoEntrada: 0, agora: 10000, fimAnterior: null as number | null }
    const A = [img(CHEIA), texto]
    it("Bíblia (mesma imagem): segura a velha e a nova dissolve por cima no ritmo normal", () => {
        expect(planoDoFundo(A, A, base)).toEqual({ segurar: { indices: [0], atraso: 1050, semFade: false }, fimEntrada: 10800 })
    })
    it("clique rápido: a nova entra sem fade", () => {
        expect(planoDoFundo(A, A, { ...base, fimAnterior: 10500 }).segurar?.semFade).toBe(true)
        expect(planoDoFundo(A, A, { ...base, fimAnterior: 9800 }).segurar?.semFade).toBe(false)
    })
    it("autosize e showTimer da imagem nova entram na conta", () => {
        expect(planoDoFundo(A, A, { ...base, atrasoEntrada: 500 })).toEqual({ segurar: { indices: [0], atraso: 1550, semFade: false }, fimEntrada: 11300 })
        const comTempo = [img(CHEIA, { actions: { showTimer: 2 } }), texto]
        expect(planoDoFundo(A, comTempo, base).segurar?.atraso).toBe(2750) // 2000 + 800 passa do teto (2500)
    })
    it("sem fundo no novo, limpando, sem fade ou duração 0: o cruzado de sempre", () => {
        expect(planoDoFundo(A, [texto], base)).toEqual({ segurar: null, fimEntrada: null })
        expect(planoDoFundo(A, A, { ...base, limpando: true })).toEqual({ segurar: null, fimEntrada: null })
        expect(planoDoFundo(A, A, { ...base, duracao: 0, duracaoGlobal: 0 })).toEqual({ segurar: null, fimEntrada: null })
    })
    it("sem fundo no velho (ou vindo do vazio): nada a segurar, mas a entrada fica marcada para o clique seguinte", () => {
        expect(planoDoFundo([texto], A, base)).toEqual({ segurar: null, fimEntrada: 10800 })
        expect(planoDoFundo([], A, base)).toEqual({ segurar: null, fimEntrada: 10800 })
    })
    it("o mesmo slide atualizado (entre falso): nada muda e o fim guardado continua", () => {
        expect(planoDoFundo(A, A, { ...base, entre: false, fimAnterior: 123 })).toEqual({ segurar: null, fimEntrada: 123 })
    })
})

describe("revisão do G2", () => {
    const base = { entre: true, limpando: false, duracao: 800, duracaoGlobal: 800, espera: 0, atrasoEntrada: 0, agora: 10000, fimAnterior: null as number | null }
    const A = [img(CHEIA), texto]
    it("duracaoDeEntrada: a transição própria da imagem, senão a global", () => {
        expect(duracaoDeEntrada(img(CHEIA), 1200)).toBe(1200)
        expect(duracaoDeEntrada(img(CHEIA, { actions: { transition: { type: "fade", duration: 300 } } }), 1200)).toBe(300)
        expect(duracaoDeEntrada(img(CHEIA, { actions: { transition: { type: "none", duration: 300 } } }), 1200)).toBe(0)
        expect(duracaoDeEntrada(img(CHEIA, { actions: { transition: { type: "fade", between: { type: "fade", duration: 900 } } } }), 1200)).toBe(900)
        expect(duracaoDeEntrada(img(CHEIA, { actions: { transition: { type: "fade" } } }), 1200)).toBe(500)
    })
    it("achado 2: só o TEXTO com transição curta (300) e global 1200: segura pela entrada da imagem (1200)", () => {
        expect(planoDoFundo(A, A, { ...base, duracao: 300, duracaoGlobal: 1200 }).segurar?.atraso).toBe(1450)
        const imgCurta = [img(CHEIA, { actions: { transition: { type: "fade", duration: 300 } } }), texto]
        expect(planoDoFundo(A, imgCurta, { ...base, duracaoGlobal: 1200 }).segurar?.atraso).toBe(750)
    })
    it("achado 4: teto no atraso de entrada + fade (showTimer longo não segura por segundos)", () => {
        expect(atrasoDeSegurar(0, 800, 5000)).toBe(TETO_SEGURAR + 250)
        expect(atrasoDeSegurar(400, 800, 5000)).toBe(400 + TETO_SEGURAR + 250)
        const comTempo = [img(CHEIA, { actions: { showTimer: 5 } }), texto]
        expect(planoDoFundo(A, comTempo, base)).toEqual({ segurar: { indices: [0], atraso: TETO_SEGURAR + 250, semFade: false }, fimEntrada: 10000 + TETO_SEGURAR })
    })
    it("achado 1: fundoDoIndice avisa todos os índices que a troca segura algo; só o índice certo segura", () => {
        const plano = { indices: [0], atraso: 1050, semFade: true }
        expect(fundoDoIndice(plano, 0)).toEqual({ atraso: 1050, semFade: true, aqui: true })
        expect(fundoDoIndice(plano, 2)).toEqual({ atraso: 1050, semFade: true, aqui: false })
        expect(fundoDoIndice(null, 0)).toBe(null)
    })
    it("achado 4: seguradasCobertas some com as anteriores à mais nova inteira", () => {
        expect(seguradasCobertas([true, false, false])).toEqual([])
        expect(seguradasCobertas([true, true])).toEqual([0])
        expect(seguradasCobertas([false, true, false, true, false])).toEqual([0, 1, 2])
        expect(seguradasCobertas([false, false])).toEqual([])
        expect(seguradasCobertas([])).toEqual([])
    })
    it("duração 0 no slide mas fade global na imagem: ainda segura", () => {
        expect(planoDoFundo(A, A, { ...base, duracao: 0 }).segurar?.indices).toEqual([0])
        expect(planoDoFundo(A, A, { ...base, duracao: 0, duracaoGlobal: 0 }).segurar).toBe(null)
    })
})

describe("trocaSoDeOpacidade (leva K)", () => {
    it("fade, none, sem duração ou sem transição: soma", () => {
        expect(trocaSoDeOpacidade({ type: "fade", duration: 500 })).toBe(true)
        expect(trocaSoDeOpacidade({ type: "none", duration: 0 })).toBe(true)
        expect(trocaSoDeOpacidade({ duration: 500 })).toBe(true)
        expect(trocaSoDeOpacidade({ type: "slide", duration: 0 })).toBe(true)
        expect(trocaSoDeOpacidade(null)).toBe(true)
    })
    it("slide, escala, giro e desfoque com duração: não soma", () => {
        for (const type of ["slide", "scale", "spin", "blur"]) expect(trocaSoDeOpacidade({ type, duration: 500 })).toBe(false)
    })
})

describe("atrasoHerdado (leva K, setas rápidas)", () => {
    const fade = { type: "fade", duration: 500, easing: "sine" }
    // o anterior entrou no instante 1000 com a espera do autosize (490): o fade dele vai de 1490 a 1990
    const anterior = entradaNaVaga({ ...fade, delay: 490 }, 1000)
    it("entradaNaVaga: início e fim do fade", () => {
        expect(anterior).toEqual({ inicioFade: 1490, fim: 1990, duracao: 500, easing: "sine", tipo: "fade", fundo: false })
    })
    it("o anterior ainda na espera: o novo começa o fade no mesmo instante que ele começaria", () => {
        expect(atrasoHerdado({ ...fade, delay: 490 }, anterior, 1150)).toBe(340)
    })
    it("o anterior no meio do fade: atraso negativo (o novo começa no meio, na mesma opacidade)", () => {
        expect(atrasoHerdado({ ...fade, delay: 490 }, anterior, 1700)).toBe(-210)
    })
    it("o anterior já entrou inteiro: troca nova, sem herança", () => {
        expect(atrasoHerdado({ ...fade, delay: 490 }, anterior, 1990)).toBe(null)
        expect(atrasoHerdado({ ...fade, delay: 490 }, anterior, 2500)).toBe(null)
    })
    it("outra duração, outro jeito, outro tipo ou troca que não é só de opacidade: sem herança", () => {
        expect(atrasoHerdado({ ...fade, duration: 800 }, anterior, 1150)).toBe(null)
        expect(atrasoHerdado({ ...fade, easing: "linear" }, anterior, 1150)).toBe(null)
        const slide = entradaNaVaga({ type: "slide", duration: 500, easing: "sine" }, 1000)
        expect(atrasoHerdado({ type: "slide", duration: 500, easing: "sine" }, slide, 1150)).toBe(null)
    })
    it("a imagem segurada do G2 (de um lado ou do outro) não herda: o G2 cuida dela", () => {
        expect(atrasoHerdado(fade, anterior, 1150, true)).toBe(null)
        expect(atrasoHerdado(fade, entradaNaVaga(fade, 1000, true), 1150)).toBe(null)
    })
    it("sem anterior ou sem transição: sem herança", () => {
        expect(atrasoHerdado(fade, null, 1150)).toBe(null)
        expect(atrasoHerdado(null, anterior, 1150)).toBe(null)
    })
    it("valores padrão do custom (fade, 500, sine) contam como iguais", () => {
        expect(atrasoHerdado({ delay: 490 }, entradaNaVaga({ delay: 490 }, 1000), 1100)).toBe(390)
    })
})

describe("ajusteDoFade (leva K)", () => {
    it("o novo começa depois do velho (montagem lenta): adianta o novo", () => {
        expect(ajusteDoFade(1055, 1000)).toEqual({ novo: 55, velho: 0 })
    })
    it("o novo começa antes (490 contra 500): adianta o velho", () => {
        expect(ajusteDoFade(990, 1000)).toEqual({ novo: 0, velho: 10 })
    })
    it("juntos: nada; diferença de propósito (fadeInOffset 50 %, showTimer): nada", () => {
        expect(ajusteDoFade(1000, 1000)).toEqual({ novo: 0, velho: 0 })
        expect(ajusteDoFade(1250, 1000)).toEqual({ novo: 0, velho: 0 })
        expect(ajusteDoFade(1000, 1000 + FOLGA_DO_ALINHAMENTO + 1)).toEqual({ novo: 0, velho: 0 })
        expect(ajusteDoFade(NaN, 1000)).toEqual({ novo: 0, velho: 0 })
    })
})

// ---------------------------------------------------------------- leva K, revisão (M2, D2): quando somar
describe("temMistura (D2)", () => {
    it("campo blend ou mix-blend-mode no estilo", () => {
        expect(temMistura({ blend: "screen" })).toBe(true)
        expect(temMistura({ blend: "normal" })).toBe(false)
        expect(temMistura({ style: "top:0;mix-blend-mode: multiply;" })).toBe(true)
        expect(temMistura({ style: "mix-blend-mode:normal;" })).toBe(false)
        expect(temMistura({ style: "top:0" })).toBe(false)
        expect(temMistura(null)).toBe(false)
    })
})

describe("porQueNaoSoma (M2: a regra documentada)", () => {
    const fade = { type: "fade", duration: 500, easing: "sine", delay: 0 }
    const saida = descreverSaida(fade, 0)
    const base = { naCaixa: true }
    it("mesmo fade nos dois lados: soma", () => {
        expect(porQueNaoSoma(fade, saida, base)).toBeNull()
        expect(porQueNaoSoma({ ...fade, delay: 490 }, descreverSaida({ ...fade, delay: 500 }), base)).toBeNull() // autosize
        expect(porQueNaoSoma({ ...fade, delay: -200 }, saida, { ...base, herdou: true, anteriorSomava: true })).toBeNull()
    })
    it("D1: com herança, só soma se a anterior somava", () => {
        expect(porQueNaoSoma(fade, saida, { ...base, herdou: true, anteriorSomava: false })).toEqual({ motivo: expect.stringMatching(/não somava/), avisar: false })
        expect(porQueNaoSoma(fade, saida, { ...base, herdou: true })?.avisar).toBe(false)
    })
    it("só na Bíblia: gaveta (temp) ou show com referência scripture", () => {
        expect(somaCruzadaNoSlide({ id: "temp" }, null)).toBe(SOMA_CRUZADA_LIGADA)
        expect(somaCruzadaNoSlide({ id: "abc" }, { reference: { type: "scripture" } })).toBe(SOMA_CRUZADA_LIGADA)
        expect(somaCruzadaNoSlide({ id: "abc" }, {})).toBe(false)
        expect(somaCruzadaNoSlide({ id: "abc" }, { reference: { type: "calendar" } })).toBe(false)
        expect(somaCruzadaNoSlide(null, null)).toBe(false)
    })
    it("recusas, cada uma com o motivo", () => {
        expect(porQueNaoSoma(fade, saida, { ...base, fundo: true })?.avisar).toBe(false)
        expect(porQueNaoSoma(fade, null, base)?.avisar).toBe(false)
        expect(porQueNaoSoma(fade, saida, { naCaixa: false })?.avisar).toBe(true)
        expect(porQueNaoSoma(fade, saida, { ...base, mistura: true })?.motivo).toMatch(/mix-blend/)
        expect(porQueNaoSoma({ ...fade, duration: 300 }, descreverSaida({ ...fade, duration: 900 }), base)?.motivo).toMatch(/durações/)
        expect(porQueNaoSoma({ ...fade, easing: "linear" }, saida, base)?.motivo).toMatch(/easings/)
        expect(porQueNaoSoma(fade, descreverSaida(fade, 1), base)?.motivo).toMatch(/hideTimer/)
        expect(porQueNaoSoma({ ...fade, delay: FOLGA_DO_ATRASO + 1 }, saida, base)?.motivo).toMatch(/atrasos/)
        expect(porQueNaoSoma({ type: "fly", duration: 500 }, descreverSaida({ type: "fly", duration: 500 }), base)?.motivo).toMatch(/opacidade/)
        expect(porQueNaoSoma({ ...fade, duration: 0 }, descreverSaida({ ...fade, duration: 0 }), base)?.avisar).toBe(false)
    })
})
