// Leva K (revisao D4): a barreira da recarga embrulha o UNICO ouvinte do canal OUTPUT, o do index.ts, achado pela identidade da funcao. Se um dia
// o index.ts mudar a forma (arrow, outro nome) ou alguem ligar/tirar outro ouvinte de OUTPUT, a barreira deixaria passar (ou sumiria) calada:
// este teste quebra antes.
import { readdirSync, readFileSync, statSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"

const RAIZ = join(__dirname, "..")
function arquivos(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
        const p = join(dir, n)
        if (statSync(p).isDirectory()) return arquivos(p)
        return /\.ts$/.test(n) && !/\.test\.ts$/.test(n) ? [p] : []
    })
}
const semComentario = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")

describe("o gancho da barreira no canal OUTPUT", () => {
    it("o index.ts liga exatamente ipcMain.on(OUTPUT, OutputHelper.receiveOutput)", () => {
        expect(semComentario(readFileSync(join(RAIZ, "index.ts"), "utf8"))).toMatch(/ipcMain\.on\(OUTPUT, OutputHelper\.receiveOutput\)/)
    })
    it("fora do index.ts e do embrulho, ninguem liga nem tira ouvinte do OUTPUT no ipcMain", () => {
        const achados = arquivos(RAIZ).flatMap((f) => {
            const t = semComentario(readFileSync(f, "utf8"))
            const n = (t.match(/ipcMain\.(on|once|addListener|prependListener|removeListener|off|removeAllListeners)\(\s*OUTPUT\b/g) || []).length
            return n
                ? [
                      [
                          f
                              .slice(RAIZ.length + 1)
                              .split("\\")
                              .join("/"),
                          n
                      ]
                  ]
                : []
        })
        expect(achados).toEqual([
            ["index.ts", 1],
            ["utils/aliancaRecargaTela.ts", 2]
        ])
    })
})
