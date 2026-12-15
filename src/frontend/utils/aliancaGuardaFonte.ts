// ----- AliançaShow · leva K (revisão G1/B3/B4): leitura leve de fonte para as guardas -----
// As guardas (aliancaRoteiroFimGuarda, aliancaBookSearchGuarda) liam linha por linha com regex: comentário enganava, e colchetes, aspas
// simples, apelido e várias linhas escapavam. Aqui um lexer pequeno (sem dependência, sem AST completo) separa comentário, texto e regex do
// código, mantendo o MESMO comprimento e as MESMAS quebras de linha (os índices e as linhas continuam valendo no fonte original).
// Só para testes: nada do app importa este arquivo.

type Modo = "codigo" | "linha" | "bloco" | "aspas" | "crase" | "regex"

/** antes de `/`, estes fecham uma expressão: aí `/` é divisão; senão é regex */
const FECHA_EXPRESSAO = /[\w$)\]}'"`]/

function percorrer(fonte: string, apagarTextos: boolean): string {
    const s = String(fonte ?? "")
    const out = s.split("")
    const apagar = (i: number) => {
        if (out[i] !== "\n" && out[i] !== "\r") out[i] = " "
    }
    let modo: Modo = "codigo"
    let aspa = ""
    let emClasse = false
    // pilha de chaves para `${ ... }` dentro de crase
    const pilhaCrase: number[] = []
    let chaves = 0
    let ultimoSignificativo = ""
    for (let i = 0; i < s.length; i++) {
        const c = s[i]
        const d = s[i + 1]
        if (modo === "codigo") {
            if (c === "/" && d === "/") {
                modo = "linha"
                apagar(i)
                continue
            }
            if (c === "/" && d === "*") {
                modo = "bloco"
                apagar(i)
                continue
            }
            if (c === "/" && (!FECHA_EXPRESSAO.test(ultimoSignificativo) || depoisDePalavraChave(s, i))) {
                modo = "regex"
                emClasse = false
                ultimoSignificativo = "/"
                continue
            }
            if (c === '"' || c === "'") {
                modo = "aspas"
                aspa = c
                ultimoSignificativo = c
                continue
            }
            if (c === "`") {
                modo = "crase"
                ultimoSignificativo = c
                continue
            }
            if (c === "{") chaves++
            if (c === "}") {
                if (pilhaCrase.length && pilhaCrase[pilhaCrase.length - 1] === chaves) {
                    pilhaCrase.pop()
                    modo = "crase"
                    continue
                }
                chaves--
            }
            if (!/\s/.test(c)) ultimoSignificativo = c
            continue
        }
        if (modo === "linha") {
            if (c === "\n") modo = "codigo"
            else apagar(i)
            continue
        }
        if (modo === "bloco") {
            apagar(i)
            if (c === "*" && d === "/") {
                apagar(i + 1)
                i++
                modo = "codigo"
            }
            continue
        }
        if (modo === "aspas") {
            if (c === "\\") {
                if (apagarTextos) (apagar(i), apagar(i + 1))
                i++
                continue
            }
            if (c === aspa || c === "\n") {
                modo = "codigo"
                continue
            }
            if (apagarTextos) apagar(i)
            continue
        }
        if (modo === "crase") {
            if (c === "\\") {
                if (apagarTextos) (apagar(i), apagar(i + 1))
                i++
                continue
            }
            if (c === "`") {
                modo = "codigo"
                ultimoSignificativo = "`"
                continue
            }
            if (c === "$" && d === "{") {
                pilhaCrase.push(chaves)
                i++
                modo = "codigo"
                ultimoSignificativo = "{"
                continue
            }
            if (apagarTextos) apagar(i)
            continue
        }
        // regex
        if (c === "\\") {
            if (apagarTextos) (apagar(i), apagar(i + 1))
            i++
            continue
        }
        if (c === "[") emClasse = true
        else if (c === "]") emClasse = false
        else if ((c === "/" && !emClasse) || c === "\n") {
            modo = "codigo"
            ultimoSignificativo = ")"
            continue
        }
        if (apagarTextos) apagar(i)
    }
    return out.join("")
}

/** `return /x/`, `typeof /x/`...: depois destas palavras, `/` abre regex */
function depoisDePalavraChave(s: string, i: number): boolean {
    let j = i - 1
    while (j >= 0 && /\s/.test(s[j])) j--
    const fim = j + 1
    while (j >= 0 && /[\w$]/.test(s[j])) j--
    return /^(return|typeof|case|in|of|delete|void|throw|new|else|do|yield|await)$/.test(s.slice(j + 1, fim))
}

/** o fonte sem comentários (viram espaço; quebras de linha ficam). Textos e regex ficam */
export const semComentarios = (fonte: string): string => percorrer(fonte, false)
/** o fonte sem comentários e sem o CONTEÚDO de textos e regex (as aspas ficam) */
export const soCodigo = (fonte: string): string => percorrer(fonte, true)

/** a linha (1ª = 1) do índice */
export const linhaDe = (fonte: string, indice: number): number => fonte.slice(0, indice).split("\n").length

/** as linhas inteiras do fonte que um trecho [ini, fim) toca, com "\n" no fim */
export function linhasDoTrecho(fonte: string, ini: number, fim: number): string {
    const a = fonte.lastIndexOf("\n", ini - 1) + 1
    let b = fonte.indexOf("\n", Math.max(ini, fim - 1))
    if (b < 0) b = fonte.length
    return fonte.slice(a, b).replace(/\r/g, "") + "\n"
}

/**
 * Os `return` que saem da PRÓPRIA função cujo corpo é `corpo` (o texto entre as chaves dela), não os de funções de dentro (callback de
 * `projects.update`, arrow, `function`, método). `corpo` deve vir de `soCodigo`. Devolve os índices.
 */
export function returnsDoNivel(corpo: string): number[] {
    const pilha: ("fn" | "bloco")[] = []
    const achados: number[] = []
    for (let i = 0; i < corpo.length; i++) {
        const c = corpo[i]
        if (c === "{") {
            pilha.push(tipoDaChave(corpo, i))
            continue
        }
        if (c === "}") {
            pilha.pop()
            continue
        }
        if (c === "r" && corpo.startsWith("return", i) && !/[\w$]/.test(corpo[i - 1] || "") && !/[\w$]/.test(corpo[i + 6] || "")) {
            if (!pilha.includes("fn")) achados.push(i)
        }
    }
    // arrow sem chaves ("(p) => p") nao tem return
    return achados
}

function tipoDaChave(t: string, i: number): "fn" | "bloco" {
    let j = i - 1
    while (j >= 0 && /\s/.test(t[j])) j--
    if (t[j] === ">" && t[j - 1] === "=") return "fn"
    if (t[j] !== ")") return "bloco" // objeto, else, try, finally, bloco solto
    // acha o "(" que fecha com este ")"
    let n = 0
    for (; j >= 0; j--) {
        if (t[j] === ")") n++
        else if (t[j] === "(") {
            n--
            if (n === 0) break
        }
    }
    let k = j - 1
    while (k >= 0 && /\s/.test(t[k])) k--
    let fimNome = k + 1
    while (k >= 0 && /[\w$]/.test(t[k])) k--
    const nome = t.slice(k + 1, fimNome)
    if (/^(if|for|while|switch|catch|with)$/.test(nome)) return "bloco"
    return "fn" // function (...), function nome(...), metodo(...) {
}
