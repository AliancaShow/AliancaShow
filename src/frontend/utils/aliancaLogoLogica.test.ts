import { describe, expect, it } from "vitest"
import * as L from "./aliancaLogoLogica"

const logo: L.Logo = { caminho: "C:/dados/Logo/logo-1.png", nome: "igreja.png" }
const saida = (out: any, extra: any = {}) => ({ enabled: true, active: true, out, ...extra })
const fundoLogo = L.fundoDoLogo(logo)

describe("extensao", () => {
    it("1: png, JPG, jpeg, webp, gif, bmp e svg sao aceitas", () => {
        for (const c of ["a.png", "C:\\x\\B.JPG", "a.jpeg", "a.webp", "a.gif", "a.bmp", "/x/y.svg"]) expect(L.extensaoAceita(c), c).toBe(true)
    })
    it("2: heic, tif, tiff, avif, jfif, mp4, mkv, pdf e sem extensao sao recusadas", () => {
        for (const c of ["a.heic", "a.tif", "a.tiff", "a.avif", "a.jfif", "a.mp4", "a.mkv", "a.pdf", "C:/x/semextensao", "C:/x.png/arquivo", ".png"]) expect(L.extensaoAceita(c), c).toBe(false)
    })
})

describe("fundoDoLogo / ehLogo", () => {
    it("3: imagem, contain, ignoreLayer false, marca aliancaLogo; sem loop nem muted", () => {
        expect(fundoLogo).toEqual({ path: logo.caminho, name: logo.nome, type: "image", fit: "contain", ignoreLayer: false, aliancaLogo: true })
        expect(fundoLogo).not.toHaveProperty("loop")
        expect(fundoLogo).not.toHaveProperty("muted")
    })
    it("4: so aliancaLogo === true", () => {
        expect(L.ehLogo({ aliancaLogo: true })).toBe(true)
        for (const f of [{ aliancaLogo: "true" }, {}, null, undefined, { path: "x.png", type: "image" }]) expect(L.ehLogo(f)).toBe(false)
    })
})

describe("decodificacaoOk (A11)", () => {
    it("imagem comum precisa de tamanho", () => {
        expect(L.decodificacaoOk({ largura: 64, altura: 32, svg: false })).toBe(true)
        expect(L.decodificacaoOk({ largura: 0, altura: 0, svg: false })).toBe(false)
    })
    it("SVG so com viewBox (tamanho natural 0) e aceito: o decode ja deu certo", () => {
        expect(L.decodificacaoOk({ largura: 0, altura: 0, svg: true })).toBe(true)
        expect(L.ehSvg("C:/a/LOGO.SVG")).toBe(true)
        expect(L.ehSvg("C:/a/logo.png")).toBe(false)
    })
})

describe("idsAtivos", () => {
    it("so saidas normais ligadas e ativas, sem efeito colateral", () => {
        const o = { b: saida({}), a: saida({}), r: saida({}, { stageOutput: true }), d: saida({}, { enabled: false }), i: saida({}, { active: false }) }
        expect(L.idsAtivos(o)).toEqual(["a", "b"])
        expect(L.idsAtivos(null as any)).toEqual([])
    })
})

describe("assinaturaDoAr", () => {
    const base = () => ({ a: saida({ slide: { id: "s", layout: "l", index: 2, line: 0, revealCount: 1, projectIndex: 3, foto: "x" }, background: { path: "f.mp4" }, overlays: ["o1", "o2"], effects: ["e1"] }) })
    it("5: mesmo conteudo -> igual", () => expect(L.assinaturaDoAr(base(), ["a"])).toBe(L.assinaturaDoAr(base(), ["a"])))
    it("6: projectIndex e foto nao contam", () => {
        const b = base()
        b.a.out.slide.projectIndex = 9
        b.a.out.slide.foto = "y"
        expect(L.assinaturaDoAr(b, ["a"])).toBe(L.assinaturaDoAr(base(), ["a"]))
    })
    it("A7: line e revealCount contam (avancar uma linha muda a tela)", () => {
        const b = base()
        b.a.out.slide.line = 1
        expect(L.assinaturaDoAr(b, ["a"])).not.toBe(L.assinaturaDoAr(base(), ["a"]))
        const c = base()
        c.a.out.slide.revealCount = 2
        expect(L.assinaturaDoAr(c, ["a"])).not.toBe(L.assinaturaDoAr(base(), ["a"]))
    })
    it("7: slide, fundo, sobreposicao ou efeito diferente -> diferente; a ordem das sobreposicoes nao conta", () => {
        const ref = L.assinaturaDoAr(base(), ["a"])
        const mudar = (fn: (o: any) => void) => {
            const b = base()
            fn(b.a.out)
            return L.assinaturaDoAr(b, ["a"])
        }
        expect(mudar((o) => (o.slide.index = 3))).not.toBe(ref)
        expect(mudar((o) => (o.background = { path: "g.png" }))).not.toBe(ref)
        expect(mudar((o) => (o.overlays = ["o1"]))).not.toBe(ref)
        expect(mudar((o) => (o.effects = []))).not.toBe(ref)
        expect(mudar((o) => (o.overlays = ["o2", "o1"]))).toBe(ref)
    })
    it("8: saida fora de ids nao conta", () => {
        const b: any = base()
        b.z = saida({ slide: { id: "outro", index: 0 } })
        expect(L.assinaturaDoAr(b, ["a"])).toBe(L.assinaturaDoAr(base(), ["a"]))
    })
})

describe("soLogoNoAr", () => {
    const sobre = { t: { locked: true }, s: { locked: false } }
    it("9: logo em todas, sem slide, sem efeito, so travadas -> true", () => {
        const o = { a: saida({ background: fundoLogo, slide: null, overlays: ["t"], effects: [] }), b: saida({ background: fundoLogo }) }
        expect(L.soLogoNoAr(o, ["a", "b"], sobre)).toBe(true)
    })
    it("9: com slide, sobreposicao solta, efeito ou logo so numa saida -> false", () => {
        expect(L.soLogoNoAr({ a: saida({ background: fundoLogo, slide: { id: "s" } }) }, ["a"], sobre)).toBe(false)
        expect(L.soLogoNoAr({ a: saida({ background: fundoLogo, overlays: ["s"] }) }, ["a"], sobre)).toBe(false)
        expect(L.soLogoNoAr({ a: saida({ background: fundoLogo, effects: ["e"] }) }, ["a"], sobre)).toBe(false)
        expect(L.soLogoNoAr({ a: saida({ background: fundoLogo }), b: saida({}) }, ["a", "b"], sobre)).toBe(false)
        expect(L.soLogoNoAr({}, [], sobre)).toBe(false)
    })
    it("A6: com o caminho, a arte velha no ar nao conta como 'so o logo'", () => {
        const o = { a: saida({ background: fundoLogo }) }
        expect(L.soLogoNoAr(o, ["a"], {}, logo.caminho)).toBe(true)
        expect(L.soLogoNoAr(o, ["a"], {}, "C:/dados/Logo/logo-2.png")).toBe(false)
    })
    it("algumLogoNoAr", () => {
        expect(L.algumLogoNoAr({ a: saida({ background: fundoLogo }), b: saida({}) }, ["a", "b"])).toBe(true)
        expect(L.algumLogoNoAr({ a: saida({ background: { path: "x.png" } }) }, ["a"])).toBe(false)
    })
})

describe("decidirAntes", () => {
    it("10: sem -> avisar (Configuracoes › Preferencias, o Esc deixa preto)", () => {
        const r = L.decidirAntes({ estado: { fase: "sem" }, soLogo: false })
        expect(r.acao).toBe("avisar")
        if (r.acao === "avisar") {
            expect(r.aviso.texto).toContain("Configurações › Preferências")
            expect(r.aviso.texto).toContain("o Esc deixa preto")
        }
    })
    it("11: ilegivel e invalido -> avisar; carregando -> avisar (ainda esta carregando)", () => {
        const il = L.decidirAntes({ estado: { fase: "ilegivel", logo, motivo: "x" }, soLogo: false })
        expect(il.acao).toBe("avisar")
        const inv = L.decidirAntes({ estado: { fase: "invalido", motivo: "torto" }, soLogo: false })
        expect(inv.acao === "avisar" && inv.aviso.nivel).toBe("erro")
        const car = L.decidirAntes({ estado: { fase: "carregando" }, soLogo: false })
        expect(car.acao === "avisar" && car.aviso.texto).toContain("ainda está carregando")
        expect(car.acao === "avisar" && car.aviso.texto).toContain("O telão não mudou")
    })
    it("12: pronto com so o logo no ar -> nada; pronto ou sumido -> conferir", () => {
        expect(L.decidirAntes({ estado: { fase: "pronto", logo }, soLogo: true })).toEqual({ acao: "nada" })
        expect(L.decidirAntes({ estado: { fase: "pronto", logo }, soLogo: false })).toEqual({ acao: "conferir", logo })
        expect(L.decidirAntes({ estado: { fase: "sumido", logo }, soLogo: true })).toEqual({ acao: "conferir", logo })
    })
})

describe("decidirDepois", () => {
    const e = { resposta: "ao-ar" as L.RespostaDoDisco, travada: false, assinaturaAntes: "x", assinaturaAgora: "x" }
    it("13: tempo -> avisar (o disco demorou, o telao ficou como estava)", () => {
        const r = L.decidirDepois({ ...e, resposta: "tempo" })
        expect(r.acao === "avisar" && r.aviso.texto).toContain("o disco demorou")
        expect(r.acao === "avisar" && r.aviso.texto).toContain("O telão ficou como estava")
    })
    it("14: offline -> sumido (sem outro aviso)", () => expect(L.decidirDepois({ ...e, resposta: "offline" })).toEqual({ acao: "sumido" }))
    it("A10: ilegivel no F6 -> ilegivel", () => expect(L.decidirDepois({ ...e, resposta: "ilegivel" })).toEqual({ acao: "ilegivel" }))
    it("15: travada -> nada; assinatura mudou -> avisar (a tela mudou); tudo certo -> mostrar", () => {
        expect(L.decidirDepois({ ...e, travada: true })).toEqual({ acao: "nada" })
        const m = L.decidirDepois({ ...e, assinaturaAgora: "y" })
        expect(m.acao === "avisar" && m.aviso.texto).toContain("a tela mudou")
        expect(L.decidirDepois(e)).toEqual({ acao: "mostrar" })
    })
    it("16: ordem das guardas: tempo > offline > ilegivel > travada > assinatura", () => {
        const tudo = { resposta: "tempo" as L.RespostaDoDisco, travada: true, assinaturaAntes: "x", assinaturaAgora: "y" }
        expect(L.decidirDepois(tudo).acao).toBe("avisar")
        expect(L.decidirDepois({ ...tudo, resposta: "offline" }).acao).toBe("sumido")
        expect(L.decidirDepois({ ...tudo, resposta: "ilegivel" }).acao).toBe("ilegivel")
        expect(L.decidirDepois({ ...tudo, resposta: "ao-ar" }).acao).toBe("nada")
    })
})

describe("estadoDoBotaoLogo", () => {
    const b = (estado: L.EstadoLogo, extra: any = {}) => L.estadoDoBotaoLogo({ travada: false, estado, offline: false, logoNoAr: false, ...extra })
    it("17: travada -> desabilitada (vence tudo)", () => {
        expect(b({ fase: "pronto", logo }, { travada: true, logoNoAr: true }).desabilitada).toBe(true)
        expect(b({ fase: "invalido", motivo: "x" }, { travada: true }).rotulo).toBe("Telão congelado")
    })
    it("18: sem -> habilitada, pendente, rotulo com Configuracoes › Preferencias", () => {
        const r = b({ fase: "sem" })
        expect(r.desabilitada).toBe(false)
        expect(r.marca).toBe("pendente")
        expect(r.rotulo).toContain("Configurações › Preferências")
        expect(r.rotulo.startsWith("Sem logo")).toBe(true)
    })
    it("A13: carregando -> pendente", () => expect(b({ fase: "carregando" }).marca).toBe("pendente"))
    it("19: pronto e offline -> problema; sumido, ilegivel e invalido -> problema", () => {
        expect(b({ fase: "pronto", logo }, { offline: true }).marca).toBe("problema")
        expect(b({ fase: "sumido", logo }).marca).toBe("problema")
        expect(b({ fase: "sumido", logo, motivo: "o disco não respondeu" }).rotulo).toContain("sem resposta do disco")
        expect(b({ fase: "ilegivel", logo, motivo: "m" }).marca).toBe("problema")
        expect(b({ fase: "invalido", motivo: "m" }).marca).toBe("problema")
    })
    it("20: logo no ar -> aceso 'Logo no ar · F6'; pronto -> 'Limpar para logo · F6'", () => {
        const a = b({ fase: "pronto", logo }, { logoNoAr: true })
        expect(a.aceso).toBe(true)
        expect(a.rotulo).toBe("Logo no ar · F6")
        expect(b({ fase: "pronto", logo }).rotulo).toBe("Limpar para logo · F6")
        expect(b({ fase: "pronto", logo }).aceso).toBe(false)
    })
    it("21: rotulos e avisos sem nome de marca de outro programa", () => {
        const textos = [L.textoSemLogo(), L.textoCarregando(), L.textoIlegivel(logo, "m"), L.textoInvalido("e"), L.textoDiscoDemorou(), L.textoTelaMudou(), L.textoCargaLenta(logo), ...(["carregando", "sem"] as const).map((f) => b({ fase: f } as L.EstadoLogo).rotulo), b({ fase: "pronto", logo }).rotulo, b({ fase: "pronto", logo }, { logoNoAr: true }).rotulo]
        for (const t of textos) expect(t).not.toMatch(/propresenter|freeshow|easyworship|holyrics|proclaim/i)
    })
})

describe("correcoes da revisao", () => {
    it("I1: slide temp (Biblia) com outro versiculo -> assinatura muda; o mesmo versiculo -> igual", () => {
        const temp = (texto: string) => ({ a: saida({ slide: { id: "temp", tempItems: [{ lines: [{ text: [{ value: texto }] }] }], attributionString: "NVI" } }) })
        expect(L.assinaturaDoAr(temp("Jo 3:16"), ["a"])).toBe(L.assinaturaDoAr(temp("Jo 3:16"), ["a"]))
        expect(L.assinaturaDoAr(temp("Jo 3:16"), ["a"])).not.toBe(L.assinaturaDoAr(temp("Jo 3:17"), ["a"]))
    })
    it("I2: algumaSaidaMostraFundo segue o estilo da saida (sem estilo ou sem layers = padrao com Fundo)", () => {
        const styles = { semFundo: { layers: ["slide", "overlays"] }, comFundo: { layers: ["background", "slide"] }, semCampo: { name: "x" } }
        const o = { a: saida({}, { style: "semFundo" }), b: saida({}, { style: "semFundo" }), c: saida({}, { style: "comFundo" }), d: saida({}), e: saida({}, { style: "semCampo" }) }
        expect(L.algumaSaidaMostraFundo(o, styles, ["a", "b"])).toBe(false)
        expect(L.algumaSaidaMostraFundo(o, styles, ["a", "c"])).toBe(true)
        expect(L.algumaSaidaMostraFundo(o, styles, ["d"])).toBe(true)
        expect(L.algumaSaidaMostraFundo(o, styles, ["e"])).toBe(true)
        expect(L.algumaSaidaMostraFundo(o, styles, [])).toBe(false)
    })
    it("I3: grandeDemais acima de 16 megapixels (SVG nunca); lento-abrir tem mensagem propria (nao culpa o disco)", () => {
        expect(L.grandeDemais({ largura: 4000, altura: 4000, svg: false })).toBe(false)
        expect(L.grandeDemais({ largura: 7680, altura: 4320, svg: false })).toBe(true)
        expect(L.grandeDemais({ largura: 7680, altura: 4320, svg: true })).toBe(false)
        const r = L.decidirDepois({ resposta: "lento-abrir", travada: true, assinaturaAntes: "x", assinaturaAgora: "y" })
        expect(r.acao === "avisar" && r.aviso.texto).toContain("a imagem demorou para abrir")
        expect(r.acao === "avisar" && r.aviso.texto).not.toContain("disco")
    })
    it("M4: sem saida ativa, idsAtivos devolve a 1a saida normal por nome (a que o clique liga)", () => {
        const o = { z: saida({}, { active: false, name: "Telão 10" }), y: saida({}, { active: false, name: "Telão 2" }), r: saida({}, { active: false, stageOutput: true, name: "A retorno" }) }
        expect(L.idsAtivos(o)).toEqual(["y"])
        expect(L.idsAtivos({ r: saida({}, { stageOutput: true }) })).toEqual([])
    })
})
