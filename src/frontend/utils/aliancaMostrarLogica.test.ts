import { describe, expect, it } from "vitest"
import {
    cancelaNumero,
    COLUNAS_MAX,
    COLUNAS_MIN,
    colunasEfetivas,
    confirmar,
    digitar,
    faixasDoArranjo,
    folhaDeAtalhos,
    gravarVista,
    indiceDoNumero,
    indicesDosRefroes,
    lerVista,
    letraAutomatica,
    letraEfetiva,
    LETRA_MAX,
    LETRA_MIN,
    mudarLetra,
    podeMudarLetra,
    MODOS,
    mudarTamanho,
    partesDoArranjo,
    podeMudar,
    PRAZO_NUMERO_MS,
    proximoRefrao,
    rolagemPara,
    selosDasMiniaturas,
    teclaDoMostrar,
    teclasOcupadas,
    type ItemDoArranjo,
    type SlideDaParte
} from "./aliancaMostrarLogica"

// arranjo de uma musica tipica: V1 (2 filhos) C V2 C P C C
const slides: { [id: string]: SlideDaParte } = {
    v1: { group: "Verso", globalGroup: "verse" },
    v1a: { group: null },
    c: { group: "Refrão", globalGroup: "chorus" },
    v2: { group: "Verso", globalGroup: "verse" },
    p: { group: "Ponte", globalGroup: "bridge" }
}
const pai = (id: string, data: ItemDoArranjo["data"] = {}): ItemDoArranjo => ({ type: "parent", id, data })
const filho = (id: string, de: string): ItemDoArranjo => ({ type: "child", id, parent: { id: de } })
const arranjo: ItemDoArranjo[] = [pai("v1"), filho("v1a", "v1"), pai("c"), pai("v2"), pai("c"), pai("p"), pai("c"), pai("c")]

describe("F2: tamanho e modo guardados por maquina", () => {
    it("perfil novo: automatico e Grade", () => {
        expect(lerVista(null)).toEqual({ colunas: null, modo: "grade", letra: null })
        expect(lerVista("lixo{")).toEqual({ colunas: null, modo: "grade", letra: null })
    })
    it("le de volta o que gravou e limita a faixa", () => {
        expect(lerVista(gravarVista({ colunas: 5, modo: "texto", letra: 36 }))).toEqual({ colunas: 5, modo: "texto", letra: 36 })
        expect(lerVista('{"colunas":40,"modo":"x"}')).toEqual({ colunas: COLUNAS_MAX, modo: "grade", letra: null })
        expect(lerVista('{"colunas":1}').colunas).toBe(COLUNAS_MIN)
    })
    it("leva G (G5): o Por partes saiu; quem tinha partes guardado abre no So texto", () => {
        expect(MODOS.map((m) => m.id)).toEqual(["grade", "texto"])
        expect(lerVista('{"colunas":null,"modo":"partes"}').modo).toBe("texto")
        expect(gravarVista(lerVista('{"modo":"partes"}'))).not.toContain("partes")
    })
    it("automatico ate o operador mexer; o primeiro clique parte do automatico", () => {
        const v = { colunas: null, modo: "grade" as const, letra: null }
        expect(colunasEfetivas(v, 6)).toBe(6)
        expect(mudarTamanho(v, 6, "maior").colunas).toBe(5)
        expect(mudarTamanho(v, 6, "menor").colunas).toBe(7)
        // automatico fora da faixa (tela larga = 12): o "menor" para em 10
        expect(mudarTamanho(v, 12, "menor").colunas).toBe(COLUNAS_MAX)
    })
    it("nas pontas o botao fica parado", () => {
        expect(podeMudar({ colunas: 3, modo: "grade", letra: null }, 6, "maior")).toBe(false)
        expect(podeMudar({ colunas: 10, modo: "grade", letra: null }, 6, "menor")).toBe(false)
        expect(mudarTamanho({ colunas: 3, modo: "grade", letra: null }, 6, "maior").colunas).toBe(3)
    })
})

describe("F3: partes por posicao (Q W E R T Y U I O P)", () => {
    it("parte = pai distinto pela 1a aparicao: V1 C V2 C P C C da Q W E R", () => {
        const p = partesDoArranjo(arranjo, slides)
        expect(p.map((x) => [x.slideId, x.indice, x.letra])).toEqual([
            ["v1", 0, "Q"],
            ["c", 2, "W"],
            ["v2", 3, "E"],
            ["p", 5, "R"]
        ])
        expect(p.find((x) => x.slideId === "c")!.refrao).toBe(true)
    })
    it("mais de 10 partes: as demais ficam sem letra", () => {
        const muitos: { [id: string]: SlideDaParte } = {}
        const arr: ItemDoArranjo[] = []
        for (let i = 0; i < 12; i++) {
            muitos["s" + i] = { group: i === 1 ? "Refrão" : "Verso" }
            arr.push(pai("s" + i))
        }
        const p = partesDoArranjo(arr, muitos)
        expect(p.filter((x) => x.letra).length).toBe(10)
        expect(p[10].letra).toBeNull()
    })
    it("importada com todo slide 'Verso' (sem nome de parte de verdade): letras desligadas", () => {
        const s = { a: { group: "Verso" }, b: { group: "Verso" }, c: { group: "" } }
        expect(partesDoArranjo([pai("a"), pai("b"), pai("c")], s).every((x) => x.letra === null)).toBe(true)
    })
    it("letra usada por uma acao ou atalho a mao: a parte fica sem letra (as outras nao andam)", () => {
        const p = partesDoArranjo(arranjo, slides, new Set(["W"]))
        expect(p.map((x) => x.letra)).toEqual(["Q", null, "E", "R"])
    })
    it("refrao pelo nome, sem grupo global", () => {
        const s = { a: { group: "Verso 1" }, b: { group: "Refrão 2" }, c: { group: "Coro" } }
        expect(indicesDosRefroes([pai("a"), pai("b"), pai("c")], s)).toEqual([1, 2])
    })
})

describe("F3: Z = proximo refrao", () => {
    const refroes = indicesDosRefroes(arranjo, slides)
    it("acha todas as aparicoes", () => expect(refroes).toEqual([2, 4, 6, 7]))
    it("a partir da posicao atual", () => {
        expect(proximoRefrao(refroes, 0)).toBe(2)
        expect(proximoRefrao(refroes, 2)).toBe(4)
        expect(proximoRefrao(refroes, 5)).toBe(6)
    })
    it("depois do ultimo, ou sem posicao (show aberto nao e o do ar): o primeiro", () => {
        expect(proximoRefrao(refroes, 7)).toBe(2)
        expect(proximoRefrao(refroes, null)).toBe(2)
    })
    it("sem refrao: nada", () => expect(proximoRefrao([], 3)).toBeNull())
    it("refrao desativado nao conta", () => expect(indicesDosRefroes([pai("c", { disabled: true }), pai("v1"), pai("c")], slides)).toEqual([2]))
})

describe("F3: numero + Enter", () => {
    it("1, 2, Enter = 12", () => {
        let n = digitar(null, "1", 0)
        n = digitar(n, "2", 500)
        expect(n?.texto).toBe("12")
        expect(confirmar(n, 1000)).toBe(12)
    })
    it("2 s sem tecla: o numero some", () => {
        const n = digitar(null, "4", 0)
        expect(confirmar(n, PRAZO_NUMERO_MS + 1)).toBeNull()
        // e o proximo digito comeca de novo
        expect(digitar(n, "5", PRAZO_NUMERO_MS + 1)?.texto).toBe("5")
    })
    it("zero a esquerda nao conta e o numero tem no maximo 3 digitos", () => {
        expect(digitar(null, "0", 0)).toBeNull()
        let n = digitar(null, "1", 0)
        for (const d of "2345") n = digitar(n, d, 10)
        expect(n?.texto).toBe("345")
    })
    it("o numero aponta para a posicao do arranjo (filhos contam) e pula desativado", () => {
        expect(indiceDoNumero(2, arranjo)).toBe(1)
        expect(indiceDoNumero(9, arranjo)).toBeNull()
        expect(indiceDoNumero(0, arranjo)).toBeNull()
        expect(indiceDoNumero(1, [pai("a", { disabled: true })])).toBeNull()
    })
})

describe("F3: qual tecla e do Mostrar", () => {
    const k = (code: string, key: string, extra = {}) => teclaDoMostrar({ code, key, ...extra }, false)
    it("digitos da fileira e do Numpad com NumLock", () => {
        expect(k("Digit1", "1")).toEqual({ tipo: "digito", digito: "1" })
        expect(k("Numpad7", "7")).toEqual({ tipo: "digito", digito: "7" })
    })
    it("Numpad com NumLock desligado (End, setas) nao e numero: fica com o telao como hoje", () => expect(k("Numpad1", "End")).toBeNull())
    it("Enter so com numero pendente", () => {
        expect(k("Enter", "Enter")).toBeNull()
        expect(teclaDoMostrar({ code: "NumpadEnter", key: "Enter" }, true)).toEqual({ tipo: "enter" })
    })
    it("letras por e.code: CapsLock e o teclado nao mudam (key 'q' ou 'Q')", () => {
        expect(k("KeyQ", "Q")).toEqual({ tipo: "parte", n: 0 })
        expect(k("KeyP", "p")).toEqual({ tipo: "parte", n: 9 })
        expect(k("KeyZ", "z")).toEqual({ tipo: "refrao" })
        expect(k("KeyA", "a")).toBeNull()
    })
    it("Ctrl, Alt, Meta e AltGr (Ctrl+Alt) ficam de fora; Shift + letra e inerte", () => {
        expect(k("KeyZ", "z", { ctrlKey: true })).toBeNull()
        expect(k("KeyQ", "/", { ctrlKey: true, altKey: true })).toBeNull()
        expect(k("KeyQ", "q", { metaKey: true })).toBeNull()
        expect(k("KeyQ", "Q", { shiftKey: true })).toBeNull()
        expect(k("Digit1", "!", { shiftKey: true })).toBeNull()
    })
    it("tecla segurada nao repete o pulo", () => expect(k("KeyW", "w", { repeat: true })).toEqual({ tipo: "segurada" }))
    it("Esc e Backspace nunca sao do Mostrar (o Esc continua limpando o telao)", () => {
        expect(teclaDoMostrar({ code: "Escape", key: "Escape" }, true)).toBeNull()
        expect(teclaDoMostrar({ code: "Backspace", key: "Backspace" }, true)).toBeNull()
    })
})

describe("F3: conflitos e selos", () => {
    it("acoes e atalhos a mao ocupam a tecla (comparando em maiuscula)", () => {
        const s = teclasOcupadas(["q", "", null, { x: 1 }], [pai("c", { actions: { slide_shortcut: { key: "w" } } })])
        expect([...s].sort()).toEqual(["Q", "W"])
    })
    it("selos: letra no 1o slide da parte, Z nos refroes, atalho a mao", () => {
        const arr = [...arranjo]
        arr[3] = pai("v2", { actions: { slide_shortcut: { key: "e" } } })
        const ocupadas = teclasOcupadas([], arr)
        const selos = selosDasMiniaturas(arr, partesDoArranjo(arr, slides, ocupadas), true)
        expect(selos).toEqual({ 0: ["Q"], 2: ["W", "Z"], 3: ["E"], 5: ["R"] })
    })
    it("a folha do ? esconde o que uma acao ocupa", () => {
        const livre = folhaDeAtalhos(new Set())
        expect(livre.some((l) => l.teclas.startsWith("número"))).toBe(true)
        expect(livre.some((l) => l.teclas === "Z")).toBe(true)
        const ocupada = folhaDeAtalhos(new Set(["Z", "1", "Q"]))
        expect(ocupada.some((l) => l.teclas === "Z")).toBe(false)
        expect(ocupada.some((l) => l.teclas.startsWith("número"))).toBe(false)
        expect(ocupada.find((l) => l.faz.startsWith("1ª"))!.teclas.startsWith("W")).toBe(true)
    })
})

describe("F2: faixas do modo So texto", () => {
    it("uma faixa por aparicao, com os filhos; numero = posicao + 1; nomes numerados como o FreeShow", () => {
        const f = faixasDoArranjo(arranjo, { ...slides, v1: { ...slides.v1, color: "#5825f5" } })
        expect(f.map((x) => [x.nome, x.linhas.map((l) => l.numero)])).toEqual([
            ["Verso 1", [1, 2]],
            ["Refrão", [3]],
            ["Verso 2", [4]],
            ["Refrão", [5]],
            ["Ponte", [6]],
            ["Refrão", [7]],
            ["Refrão", [8]]
        ])
        expect(f[0].cor).toBe("#5825f5")
    })
    it("desativado continua com o seu numero (marcado)", () => {
        const f = faixasDoArranjo([pai("v1"), pai("c", { disabled: true })], slides)
        expect(f[1].linhas[0]).toMatchObject({ numero: 2, desativado: true })
    })
})

describe("revisao: o numero pendente e cancelado por qualquer outra tecla (A1) e as letras pulam o desativado (B3)", () => {
    it("Esc, setas, Espaco, letras e F-keys cancelam; digito, Enter e modificador sozinho nao", () => {
        for (const key of ["Escape", "ArrowRight", "ArrowLeft", " ", "PageDown", "q", "F2", "Backspace"]) expect(cancelaNumero({ key })).toBe(true)
        for (const key of ["1", "Enter", "Shift", "Control", "Alt", "NumLock"]) expect(cancelaNumero({ key })).toBe(false)
        expect(cancelaNumero({ key: "1", ctrlKey: true })).toBe(true)
    })
    it("a parte cuja 1a aparicao esta desativada vai para a 1a aparicao ativa", () => {
        const arr = [pai("v1"), pai("c", { disabled: true }), pai("v2"), pai("c")]
        const p = partesDoArranjo(arr, slides)
        expect(p.find((x) => x.slideId === "c")).toMatchObject({ indice: 3, letra: "E" })
        expect(p.find((x) => x.slideId === "v2")).toMatchObject({ indice: 2, letra: "W" })
    })
})

describe("leva G (G4): a lista do So texto rola so ela", () => {
    it("ja visivel: nao rola", () => {
        expect(rolagemPara(100, 80, 0, 600)).toBeNull()
        expect(rolagemPara(500, 80, 0, 600)).toBeNull()
    })
    it("acima da faixa: sobe ate o topo dele (com margem), nunca negativo", () => {
        expect(rolagemPara(300, 80, 1000, 600)).toBe(288)
        expect(rolagemPara(4, 80, 1000, 600)).toBe(0)
    })
    it("abaixo da faixa: desce o bastante para mostrar o fim dele", () => {
        expect(rolagemPara(1700, 80, 1000, 600)).toBe(1192)
    })
    it("maior que a faixa: alinha o topo", () => {
        expect(rolagemPara(2000, 900, 1000, 600)).toBe(1988)
    })
})

describe("leva G (G3): o tamanho da letra do So texto", () => {
    const v = { colunas: null, modo: "texto" as const, letra: null }
    it("automatico pela largura, entre 22 e 34 (largura / 38)", () => {
        expect(letraAutomatica(1274)).toBe(34)
        expect(letraEfetiva(v, 1274)).toBe(34)
        expect(letraEfetiva(v, 1140)).toBe(30)
        expect(letraEfetiva(v, 400)).toBe(22)
        expect(letraEfetiva(v, 3000)).toBe(34)
        expect(letraEfetiva({ ...v, letra: 40 }, 400)).toBe(40)
    })
    it("+ e − de 2 em 2, partindo do automatico; param nas pontas", () => {
        expect(mudarLetra(v, 1140, "maior").letra).toBe(32)
        expect(mudarLetra(v, 1140, "menor").letra).toBe(28)
        expect(mudarLetra({ ...v, letra: LETRA_MAX }, 1140, "maior").letra).toBe(LETRA_MAX)
        expect(mudarLetra({ ...v, letra: LETRA_MIN }, 1140, "menor").letra).toBe(LETRA_MIN)
        expect(podeMudarLetra({ ...v, letra: LETRA_MAX }, 1140, "maior")).toBe(false)
        expect(podeMudarLetra({ ...v, letra: LETRA_MIN }, 1140, "menor")).toBe(false)
        expect(podeMudarLetra(v, 1140, "maior")).toBe(true)
    })
    it("a letra nao mexe nas colunas da Grade (cada modo guarda o seu)", () => {
        expect(mudarLetra({ ...v, colunas: 5 }, 1140, "maior").colunas).toBe(5)
        expect(mudarTamanho({ ...v, letra: 40 }, 6, "maior").letra).toBe(40)
    })
    it("guardado antigo, sem letra: automatico; letra fora da faixa e limitada", () => {
        expect(lerVista('{"colunas":5,"modo":"texto"}').letra).toBeNull()
        expect(lerVista('{"modo":"texto","letra":200}').letra).toBe(LETRA_MAX)
        expect(lerVista('{"modo":"texto","letra":"x"}').letra).toBeNull()
    })
})
