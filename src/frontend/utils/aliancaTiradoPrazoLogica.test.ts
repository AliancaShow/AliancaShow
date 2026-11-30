import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { ProjectShowRef } from "../../types/Projects"
import { PRAZO_TIRADO_MS, linhasPorPosicao, linhasTiradas, nomeDoItem, restante, segundosRestantes } from "./aliancaTiradoPrazoLogica"
import { novosRastros, type Tirado } from "./aliancaTiradosLogica"

const show = (id: string, marca?: string): ProjectShowRef => ({ id, type: "show", ...(marca ? { data: { sirvoMusica: marca } } : {}) })
let n = 0
/** rastros que sairam em `em` de `itens` (lista de antes), ja armados */
const tirar = (itens: ProjectShowRef[], indexes: number[], em: number, noAr = false): Tirado[] => novosRastros("p1", itens, indexes, { agora: em, chaves: () => `c${++n}`, noAr: () => noAr }).map((r) => ({ ...r, armado: true }))

describe("restante / segundosRestantes", () => {
    it("conta do `em` ate PRAZO_TIRADO_MS", () => {
        expect(PRAZO_TIRADO_MS).toBe(5000)
        expect(restante(1000, 1000)).toBe(5000)
        expect(restante(1000, 1000 + 4999)).toBe(1)
        expect(restante(1000, 1000 + 5000)).toBe(0)
        expect(restante(1000, 99999)).toBe(0)
    })
    it("relogio que anda para tras nao passa do prazo", () => {
        expect(restante(1000, 0)).toBe(5000)
    })
    it("segundos arredondados para cima", () => {
        expect(segundosRestantes(5000)).toBe(5)
        expect(segundosRestantes(4001)).toBe(5)
        expect(segundosRestantes(4000)).toBe(4)
        expect(segundosRestantes(1)).toBe(1)
    })
})

describe("nomeDoItem", () => {
    it("show pelo nome da biblioteca; midia pelo arquivo sem extensao", () => {
        expect(nomeDoItem(show("s1"), { s1: { name: "Grande é o Senhor" } })).toBe("Grande é o Senhor")
        expect(nomeDoItem(show("s1"), {})).toBe("s1")
        expect(nomeDoItem({ id: "C:\\midia\\abertura.mp4", type: "video" }, {})).toBe("abertura")
        expect(nomeDoItem({ id: "x/y.png", type: "image", name: "Logo" }, {})).toBe("Logo")
    })
})

describe("linhasTiradas", () => {
    const antes = [show("a"), show("b"), show("c")]
    const vivos = [show("a"), show("c")]

    it("mostra o rastro dentro do prazo, com o que falta, e some depois dele", () => {
        const rs = tirar(antes, [1], 1000)
        const no = (agora: number) => linhasTiradas("p1", { shows: vivos }, { p1: rs }, {}, false, agora)
        expect(no(1000)).toEqual([{ chave: rs[0].chave, pos: 1, itemId: "b", nome: "b", noAr: false, semBotao: false, resta: 5000 }])
        expect(no(1000 + 4999)[0].resta).toBe(1)
        expect(no(1000 + 5000)).toEqual([])
    })
    it("voltar ao projeto depois do prazo nao revive a linha (o `agora` e de quem chama)", () => {
        const rs = tirar(antes, [1], 1000)
        expect(linhasTiradas("p1", { shows: vivos }, { p1: rs }, {}, false, 1000 + 30000)).toEqual([])
    })
    it("rastro dormindo (o item voltou) nao tem linha", () => {
        const rs = tirar(antes, [1], 1000).map((r) => ({ ...r, dormindo: true }))
        expect(linhasTiradas("p1", { shows: antes }, { p1: rs }, {}, false, 1000)).toEqual([])
    })
    it("sem projeto, ou projeto sem rastros: nada", () => {
        const rs = tirar(antes, [1], 1000)
        expect(linhasTiradas(null, { shows: vivos }, { p1: rs }, {}, false, 1000)).toEqual([])
        expect(linhasTiradas("p1", null, { p1: rs }, {}, false, 1000)).toEqual([])
        expect(linhasTiradas("p2", { shows: vivos }, { p1: rs }, {}, false, 1000)).toEqual([])
    })
    it("so leitura: sem botao", () => {
        const rs = tirar(antes, [1], 1000)
        expect(linhasTiradas("p1", { shows: vivos }, { p1: rs }, {}, true, 1000)[0].semBotao).toBe(true)
    })
    it("leva noAr e itemId (a lista confere se continua no telao)", () => {
        const rs = tirar(antes, [1], 1000, true)
        const [l] = linhasTiradas("p1", { shows: vivos }, { p1: rs }, { b: { name: "Bem" } }, false, 1000)
        expect(l.noAr).toBe(true)
        expect(l.itemId).toBe("b")
        expect(l.nome).toBe("Bem")
    })
    it("varios na mesma posicao: pelo indice de antes, depois por quem saiu primeiro", () => {
        const itens = [show("a"), show("b"), show("c"), show("d")]
        const juntos = tirar(itens, [1, 2], 1000)
        const depois = tirar([show("a"), show("d")], [1], 2000)
        const ls = linhasTiradas("p1", { shows: [show("a")] }, { p1: [depois[0], juntos[1], juntos[0]] }, {}, false, 2000)
        expect(ls.map((l) => l.itemId)).toEqual(["b", "d", "c"])
        expect(linhasPorPosicao(ls).get(1)?.map((l) => l.itemId)).toEqual(["b", "d", "c"])
    })
    it("o primeiro item tirado fica na posicao 0", () => {
        const rs = tirar(antes, [0], 1000)
        expect(linhasPorPosicao(linhasTiradas("p1", { shows: [show("b"), show("c")] }, { p1: rs }, {}, false, 1000)).get(0)?.length).toBe(1)
    })
})

// Regressao: o roteiro so mostra o que o operador acabou de tirar. As linhas sinteticas do Sirvo (dispensas guardadas) faziam
// itens tirados voltarem depois de reabrir o app; o AliancaRoteiro nao pode voltar a montar a lista por esse caminho.
// O caminho sai do __dirname (como aliancaPeleLuzGuarda.test.ts): rodar o vitest de outra pasta nao pode quebrar a guarda.
const RAIZ = join(__dirname, "..", "..", "..")

/** o codigo sem comentarios (HTML, bloco e linha): um comentario de historico citando os nomes antigos nao reprova a guarda */
function semComentarios(fonte: string): string {
    return fonte
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1")
}

describe("guarda: AliancaRoteiro nao usa mais as linhas sinteticas do Sirvo", () => {
    const fonte = semComentarios(readFileSync(join(RAIZ, "src", "frontend", "components", "main", "AliancaRoteiro.svelte"), "utf8").replace(/\r\n/g, "\n"))
    it("os comentarios saem antes da conferencia (historico citando os nomes antigos nao reprova)", () => {
        const exemplo = "<!-- antes: lerDispensas -->\n/* sinteticosDoSirvo */\nconst a = 1 // rastrosParaLista\nconst url = \"http://x\"\n"
        const limpo = semComentarios(exemplo)
        for (const nome of ["lerDispensas", "sinteticosDoSirvo", "rastrosParaLista"]) expect(limpo).not.toContain(nome)
        expect(limpo).toContain("const a = 1")
        expect(limpo).toContain('"http://x"')
    })
    it("usa linhasTiradas", () => expect(fonte).toMatch(/\blinhasTiradas\b/))
    for (const nome of ["lerDispensas", "sinteticosDoSirvo", "rastrosParaLista"]) {
        it(`nao usa ${nome}`, () => expect(fonte).not.toMatch(new RegExp(`\\b${nome}\\b`)))
    }
})
