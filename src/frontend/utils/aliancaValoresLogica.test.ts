import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
import { ABA_TUDO, OBSOLETOS, catalogoDeValores, fechadosIniciais, filtrarValores, previaDaLista, primeiroValor } from "./aliancaValoresLogica"

const tudo = catalogoDeValores({
    emModeloDeBiblia: true,
    emModeloDaLista: true,
    cronometros: ["Culto"],
    variaveis: { ids: ["$placar", "variable_set_sorteio", "$sorteio_history", "$frases", "$frases__boa_noite"], nomes: { placar: "Placar", sorteio: "Sorteio", frases: "Frases" } },
    metadados: ["title", "CCLI", "Pastor"],
    rss: ["G1"],
    camposDaLista: [
        { campo: "foto", arquivo: true },
        { campo: "nome", arquivo: false },
        { campo: "turma", arquivo: false },
        { campo: "certificado", arquivo: true }
    ]
})
const codigos = tudo.flatMap((g) => g.valores.map((v) => v.codigo))

/** as chaves de um objeto `const nome = { chave: ... }` em showActions.ts (o que o FreeShow oferece) */
function chavesDoFreeShow(nome: string): string[] {
    const src = readFileSync(join(__dirname, "../components/helpers/showActions.ts"), "utf8").replace(/\r\n/g, "\n")
    const ini = src.indexOf(`const ${nome} = {`)
    expect(ini).toBeGreaterThan(0)
    const fim = src.indexOf("\n}", ini)
    return [...src.slice(ini, fim).matchAll(/^ {4}([a-z_0-9]+):/gm)].map((m) => m[1])
}

describe("valores dinâmicos (leva 41)", () => {
    it("guarda: TODO código do FreeShow (menos os obsoletos) está no catálogo", () => {
        const chaves = [...chavesDoFreeShow("dynamicValues"), ...chavesDoFreeShow("scriptureDynamicValues")]
        expect(chaves.length).toBeGreaterThan(80)
        const faltam = chaves.filter((k) => !OBSOLETOS.includes(k)).filter((k) => !codigos.some((c) => new RegExp(`\\{${k}[}+-]`).test(c)))
        expect(faltam).toEqual([])
    })

    it('toda linha tem exemplo: a prévia nunca some (André 16/dez: "só quero que isso não suma")', () => {
        const sem = tudo.flatMap((g) => g.valores.filter((v) => !v.exemplo?.trim()).map((v) => v.codigo))
        expect(sem).toEqual([])
    })

    it("nenhum código obsoleto é oferecido", () => {
        for (const k of OBSOLETOS) expect(codigos.some((c) => c.includes(`{${k}}`))).toBe(false)
    })

    it("Lista: foto, nome e extra sempre; campos novos do Sirvo entram sozinhos, sem repetir", () => {
        const lista = tudo.find((g) => g.id === "lista")!
        expect(lista.valores.map((v) => v.codigo)).toEqual(["{lista_foto}", "{lista_nome}", "{lista_extra}", "{lista_turma}", "{lista_certificado}"])
        expect(lista.valores[4].rotulo).toBe("Certificado (arquivo)")
        const vazia = catalogoDeValores({ emModeloDeBiblia: false }).find((g) => g.id === "lista")!
        expect(vazia.valores.map((v) => v.codigo)).toEqual(["{lista_foto}", "{lista_nome}", "{lista_extra}"])
    })

    it("fora do modelo da Lista a Lista vai para o fim (antes de EXIF); no modelo da Lista, para o topo", () => {
        expect(catalogoDeValores({ emModeloDeBiblia: false }).map((g) => g.id)).toEqual(["slide", "hora", "culto", "variaveis", "midia", "lista", "exif", "interacao"])
        expect(tudo[0].id).toBe("lista")
    })

    it("código repetido vira uma linha só (cronômetros que dão o mesmo id, variável repetida)", () => {
        const c = catalogoDeValores({ emModeloDeBiblia: false, cronometros: ["Culto", "culto "], variaveis: { ids: ["$x_history", "$x_history"], nomes: { x: "X" } } })
        const cron = c.find((g) => g.id === "cronometros")!.valores.map((v) => v.codigo)
        expect(cron.filter((x) => x === "{timer_culto}")).toHaveLength(1)
        expect(c.find((g) => g.id === "variaveis")!.valores).toHaveLength(1)
        for (const g of tudo) expect(new Set(g.valores.map((v) => v.id)).size).toBe(g.valores.length)
    })

    it("Bíblia só em modelo de Bíblia; cronômetros, metadados e RSS só se existirem; variáveis sempre (com dica)", () => {
        const simples = catalogoDeValores({ emModeloDeBiblia: false })
        const ids = simples.map((g) => g.id)
        expect(ids).not.toContain("biblia")
        expect(ids).not.toContain("cronometros")
        expect(ids).not.toContain("metadados")
        expect(ids).not.toContain("rss")
        expect(simples.find((g) => g.id === "variaveis")!.dica).toMatch(/Nenhuma variável/)
        expect(tudo.map((g) => g.id)).toEqual(["lista", "slide", "biblia", "hora", "culto", "cronometros", "variaveis", "midia", "metadados", "rss", "exif", "interacao"])
    })

    it("cronômetro, variáveis, metadados e RSS com o código que o FreeShow entende e nome claro", () => {
        expect(codigos).toEqual(expect.arrayContaining(["{timer_culto}", "{timer_m_culto}", "{timer_s_culto}", "{timer_mp_culto}", "{timer_sp_culto}", "{meta_title}", "{meta_ccli}", "{meta_pastor}", "{rss_g1}"]))
        const rot = Object.fromEntries(tudo.find((g) => g.id === "variaveis")!.valores.map((v) => [v.codigo, v.rotulo]))
        expect(rot).toEqual({ "{$placar}": "Placar", "{variable_set_sorteio}": "Sorteio (nome do conjunto sorteado)", "{$sorteio_history}": "Sorteio (números já sorteados)", "{$frases}": "Frases", "{$frases__boa_noite}": "Frases · boa noite" })
        expect(tudo.find((g) => g.id === "metadados")!.valores.map((v) => v.rotulo)).toEqual(["Título", "CCLI", "Pastor"])
    })

    it("busca procura em tudo (ignora a aba), sem acento, por nome, grupo ou código; 1 letra não filtra", () => {
        expect(filtrarValores(tudo, "slide", "hora").flatMap((g) => g.valores.map((v) => v.codigo))).toContain("{time_hours}:{time_minutes}")
        expect(filtrarValores(tudo, ABA_TUDO, "lista_foto").flatMap((g) => g.valores.map((v) => v.codigo))).toEqual(["{lista_foto}"])
        expect(filtrarValores(tudo, ABA_TUDO, "PROXIMO slide").flatMap((g) => g.valores.map((v) => v.codigo))).toContain("{slide_text+1}")
        expect(filtrarValores(tudo, "culto", "x")).toEqual(tudo.filter((g) => g.id === "culto"))
        expect(filtrarValores(tudo, ABA_TUDO, "")).toBe(tudo)
        expect(filtrarValores(tudo, ABA_TUDO, "zzzz")).toEqual([])
    })

    it("grupos fechados: os pouco usados começam fechados; o guardado vence; Enter pula grupo fechado", () => {
        const f = fechadosIniciais(tudo, { exif: false, slide: true, lixo: "x" })
        expect(f.exif).toBe(false)
        expect(f.interacao).toBe(true)
        expect(f.slide).toBe(true)
        expect(f.lista).toBe(false)
        expect(fechadosIniciais(tudo, null).exif).toBe(true)
        expect(primeiroValor(tudo, {}, ABA_TUDO, "")).toBeNull()
        expect(primeiroValor(filtrarValores(tudo, "hora", ""), {}, "hora", "")!.codigo).toBe("{time_hours}:{time_minutes}")
        expect(primeiroValor(filtrarValores(tudo, ABA_TUDO, "ano"), { hora: true }, ABA_TUDO, "ano")).not.toBeNull()
    })

    it("prévia da Lista: texto do campo, nome do arquivo, ou arquivo ainda não baixado", () => {
        const meta = { campos: { nome: "Ana Souza" }, arquivos: { foto: { caminho: "C:\\m\\ana.jpg", estado: "ok" }, cert: { caminho: null, estado: "esp" } } }
        expect(previaDaLista("{lista_nome}", meta)).toBe("Ana Souza")
        expect(previaDaLista("{lista_foto}", meta)).toBe("(ana.jpg)")
        expect(previaDaLista("{lista_cert}", meta)).toBe("(arquivo ainda não baixado)")
        expect(previaDaLista("{lista_extra}", meta)).toBe("")
        expect(previaDaLista("{slide_text}", meta)).toBe("")
        expect(previaDaLista("{lista_nome}", null)).toBe("")
    })
})
