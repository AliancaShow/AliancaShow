import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, expect, it } from "vitest"

// Leva J (André 14/dez): nada mais entra "no fim do roteiro" calado, fora de bloco. Toda entrada pergunta o bloco (seletor, submenu, arrasto).
// Esta guarda impede que um chamador novo volte a usar os caminhos antigos. Ficam de fora só os que DEFINEM esses caminhos e o código morto
// dos arquivos vigiados (o TOPO ainda importa porShowNoFim/porNoFimDoRoteiro, sem chamador vivo; o porNoCulto da gaveta ficou sem botão).

const FRONT = join(__dirname, "..")
const LIBERADOS = [
    "components/context/aliancaMenusBiblioteca.ts", // TOPO (vigiado): imports mortos
    "utils/aliancaBiblioteca.ts", // define porShowNoFim (falha alto)
    "utils/aliancaBibliotecaLogica.ts",
    "utils/aliancaGavetaLogica.ts", // define posicaoDeEntradaNoCulto
    "utils/aliancaGaveta.ts", // porNoCulto (vigiado, sem chamador)
    "utils/aliancaPortaRoteiro.ts", // define porNoFimDoRoteiro (falha alto)
    "utils/aliancaPortaRoteiroLogica.ts"
]
const PROIBIDOS = [/\bporNoFimDoRoteiro\s*\(/, /\bporShowNoFim\s*\(/, /\bposicaoDeEntradaNoCulto\s*\(\s*["'](fim|depois)["']/, /\bporNoCulto\s*\(/]

function arquivos(dir: string): string[] {
    const saida: string[] = []
    for (const nome of readdirSync(dir)) {
        const p = join(dir, nome)
        if (statSync(p).isDirectory()) saida.push(...arquivos(p))
        else if (/\.(svelte|ts)$/.test(nome) && !/\.test\.ts$/.test(nome)) saida.push(p)
    }
    return saida
}

describe("leva J: ninguém põe no fim do roteiro fora de bloco", () => {
    it("os caminhos antigos só nos arquivos liberados", () => {
        const achados: string[] = []
        for (const p of arquivos(FRONT)) {
            const rel = relative(FRONT, p).split(sep).join("/")
            if (LIBERADOS.includes(rel)) continue
            const linhas = readFileSync(p, "utf8").split(/\r?\n/)
            linhas.forEach((l, i) => {
                if (/^\s*(\/\/|\*)/.test(l)) return
                if (PROIBIDOS.some((r) => r.test(l))) achados.push(`${rel}:${i + 1}`)
            })
        }
        expect(achados).toEqual([])
    })
})
