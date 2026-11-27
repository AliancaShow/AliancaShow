// AliancaShow (revisao 27/nov): todo campo de texto/escolha dos componentes proprios tem a classe `edit`. shortcuts.ts so deixa a tecla com o
// campo em foco quando ele tem `.edit` (a convencao do FreeShow, seguida pelos Material*); sem ela o ESPACO manda o proximo slide ao telao,
// o Backspace apaga o item selecionado e as setas andam o slide ou movem a caixa no editor. Foi o bug da "Nova musica" (26/nov) e de mais
// 12 campos achados na revisao. Esta guarda reprova campo novo sem a classe.
//
// O QUE ESTA GUARDA NAO COBRE: campos criados por componentes do FreeShow (Material*, ja tem `edit`) e campos montados por JS.
import { readdirSync, readFileSync, statSync } from "fs"
import { join, relative } from "path"
import { describe, expect, it } from "vitest"

const COMPONENTES = join(__dirname, "..", "components")
// do fecho da saida: so mudam com aprovo do dono (pendentes na revisao de 27/nov). Cada entrada e o arquivo e QUANTOS campos faltam:
// consertar um sem tirar daqui (ou aparecer outro) reprova.
const PENDENTES_DO_FECHO: { [arquivo: string]: number } = { "main/popups/AliancaVarias.svelte": 3 }
const SEM_TEXTO = /type\s*=\s*"(checkbox|radio|range|button|file|hidden|submit)"/

function arquivos(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
        const p = join(dir, n)
        if (statSync(p).isDirectory()) return arquivos(p)
        return /^(Alianca|Sirvo|Janela|SeletorDeCulto).*\.svelte$/.test(n) ? [p] : []
    })
}

/** a tag inteira a partir de "<input", respeitando {...} e aspas dos atributos Svelte (on:input={(e) => ...} tem ">" dentro) */
function tagInteira(texto: string, inicio: number): string {
    let chaves = 0
    let aspas = ""
    for (let i = inicio; i < texto.length; i++) {
        const c = texto[i]
        if (aspas) {
            if (c === aspas) aspas = ""
        } else if (c === "{") chaves++
        else if (c === "}") chaves--
        else if (chaves === 0 && (c === '"' || c === "'")) aspas = c
        else if (c === ">" && chaves === 0) return texto.slice(inicio, i + 1)
    }
    return texto.slice(inicio)
}

/** tags <input|select|textarea ...> sem a classe edit (fora os tipos que nao recebem texto) */
export function camposSemEdit(texto: string): string[] {
    const erros: string[] = []
    const fonte = texto.replace(/\r\n/g, "\n")
    const tags = [...fonte.matchAll(/<(input|select|textarea)\b/g)].map((m) => tagInteira(fonte, m.index || 0))
    for (const tag of tags) {
        if (tag.startsWith("<input") && SEM_TEXTO.test(tag)) continue
        const temClasse = /\bclass\s*=\s*"[^"]*\bedit\b[^"]*"/.test(tag) || /\bclass:edit\b/.test(tag)
        if (!temClasse) erros.push(tag.slice(0, 90))
    }
    return erros
}

describe("campos proprios com a classe edit (revisao 27/nov)", () => {
    it("nenhum campo de texto/escolha sem `edit` nos componentes Alianca*, Sirvo* e Janela*", () => {
        const falhas: string[] = []
        for (const p of arquivos(COMPONENTES)) {
            const rel = relative(COMPONENTES, p).split("\\").join("/")
            const sem = camposSemEdit(readFileSync(p, "utf8"))
            const pendente = PENDENTES_DO_FECHO[rel]
            if (pendente !== undefined) {
                if (sem.length !== pendente) falhas.push(`${rel}: ${sem.length} campos sem edit (a lista de pendentes diz ${pendente}; atualize)`)
                continue
            }
            falhas.push(...sem.map((t) => `${rel}: ${t}`))
        }
        expect(falhas).toEqual([])
    })
    describe("mutacoes", () => {
        it("input de texto sem edit e acusado", () => expect(camposSemEdit('<input type="text" value={x} />')).toHaveLength(1))
        it("select sem edit e acusado", () => expect(camposSemEdit("<select value={x}>")).toHaveLength(1))
        it("checkbox e range nao precisam", () => expect(camposSemEdit('<input type="checkbox" /><input class="reg" type="range" />')).toEqual([]))
        it("handler com => antes da classe nao confunde a leitura", () => expect(camposSemEdit('<input on:input={(e) => (x = e.currentTarget.value)} class="edit" />')).toEqual([]))
        it("class com edit e class:edit passam", () => expect(camposSemEdit('<input class="nome edit" /><textarea class:edit={true}>')).toEqual([]))
    })
})
