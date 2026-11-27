// AliancaShow (revisao 27/nov, Onda 2): o "+ roteiro" tem UMA porta (aliancaPortaRoteiro.porNoFimDoRoteiro): antes do rodape do Sirvo, uma
// entrada de historico, sem abrir o item, aviso sem culto. O addProjectItem do FreeShow (converters/project.ts) entra depois do rodape, abre o
// item e grava em modelo de projeto; ele so pode ser chamado pelo proprio conversor. Esta guarda reprova qualquer outro arquivo que o importe.
//
// O QUE ESTA GUARDA NAO COBRE: a chamada por outro nome (reexport) e o comportamento em execucao (fumaca t21, CDP).
import { readdirSync, readFileSync, statSync } from "fs"
import { join, relative } from "path"
import { describe, expect, it } from "vitest"

const FRONTEND = join(__dirname, "..")
const DONO = "converters/project.ts"

function arquivos(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
        const p = join(dir, n)
        if (statSync(p).isDirectory()) return arquivos(p)
        return /\.(ts|svelte)$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : []
    })
}

export function usaPortaParalela(texto: string): boolean {
    return /\baddProjectItem\b/.test(texto.replace(/\/\/[^\n]*/g, ""))
}

describe("porta unica do + roteiro (Onda 2)", () => {
    it("so o conversor usa addProjectItem", () => {
        const fora = arquivos(FRONTEND)
            .map((p) => relative(FRONTEND, p).split("\\").join("/"))
            .filter((rel) => rel !== DONO && usaPortaParalela(readFileSync(join(FRONTEND, rel), "utf8")))
        expect(fora).toEqual([])
    })
    it("mutacao: uma chamada nova e acusada; um comentario nao", () => {
        expect(usaPortaParalela("addProjectItem({ id })")).toBe(true)
        expect(usaPortaParalela("// antes usava addProjectItem")).toBe(false)
    })
})
