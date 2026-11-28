// AliancaShow (revisao 27/nov, "aprovo css-base"): public/global.css e a BASE que toda janela carrega (saida, miniatura, exportacao) e fica
// identica a da ancora; a pele Luz de Projecao mora em public/luz.css, que so a janela principal carrega (utils/aliancaTema.ts).
// Esta guarda reprova:
//   1) o global.css com qualquer coisa da pele (token --luz-, data-tema, marcador LUZ) ou com @import (puxaria outro arquivo para a saida);
//   2) um arquivo do fecho da janela de saida que cite uma animacao ou a fonte da pele (elas so existem na principal agora);
//   3) o luz.css sem o bloco inteiro (marcadores) ou com regra fora de body[data-tema="luz"] (a guarda aliancaTemaNaoVaza prova os seletores).
//
// O QUE ESTA GUARDA NAO COBRE: a ordem real da cascata na janela (fumaca/prova de aparencia) e o estilo computado da saida (Prova do Culto).
import { readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
// @ts-ignore modulo .mjs sem tipos
import { fecho } from "../../../scripts/prova-culto/ancora.mjs"

const RAIZ = join(__dirname, "..", "..", "..")
const ler = (rel: string): string | null => {
    try {
        return readFileSync(join(RAIZ, rel), "utf8").replace(/\r\n/g, "\n")
    } catch {
        return null
    }
}
const base = ler("public/global.css") as string
const pele = ler("public/luz.css") as string

export function nomesDaPele(css: string): string[] {
    const animacoes = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1])
    const fontes = [...css.matchAll(/font-family:\s*"([^"]+)"/g)].map((m) => m[1]).filter((f) => f.startsWith("AliancaUI"))
    return [...new Set([...animacoes, ...fontes])]
}

export function baseComPele(css: string): string[] {
    const achados: string[] = []
    if (/--luz-/.test(css)) achados.push("token --luz-")
    if (/data-tema/.test(css)) achados.push("data-tema")
    if (/LUZ:(INICIO|FIM)/.test(css)) achados.push("marcador LUZ")
    if (/@import\b/.test(css)) achados.push("@import")
    return achados
}

describe("css-base: a base nao leva a pele", () => {
    it("global.css sem token, atributo, marcador da pele nem @import", () => {
        expect(baseComPele(base)).toEqual([])
    })
    it("luz.css tem o bloco inteiro", () => {
        expect(pele.indexOf("/* LUZ:INICIO */")).toBeGreaterThan(-1)
        expect(pele.indexOf("/* LUZ:FIM */")).toBeGreaterThan(pele.indexOf("/* LUZ:INICIO */"))
        expect(nomesDaPele(pele).length).toBeGreaterThan(1)
    })
    it("nenhum arquivo do fecho da saida cita animacao ou fonte da pele", () => {
        const nomes = nomesDaPele(pele)
        const doFecho: Set<string> = fecho("src/frontend/MainOutput.svelte", ler)
        expect(doFecho.size).toBeGreaterThan(300)
        const citam = [...doFecho].flatMap((arq) => {
            const t = ler(arq) || ""
            return nomes.filter((n) => new RegExp(`(^|[^\\w-])${n.replace(/[-]/g, "\\-")}([^\\w-]|$)`).test(t)).map((n) => `${arq}: ${n}`)
        })
        expect(citam).toEqual([])
    })
    it("mutacao: a base com a pele e acusada; nomes da pele sao achados", () => {
        expect(baseComPele('body[data-tema="luz"] { --luz-x: 1px; }')).toEqual(["token --luz-", "data-tema"])
        expect(baseComPele("@import url(./luz.css);")).toEqual(["@import"])
        expect(nomesDaPele('@keyframes luz-a {} .x { font-family: "AliancaUI Archivo"; }')).toEqual(["luz-a", "AliancaUI Archivo"])
    })
})
