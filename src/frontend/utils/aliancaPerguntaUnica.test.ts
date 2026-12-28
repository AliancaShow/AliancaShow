// leva 47: duas perguntas ao mesmo tempo, um "Sim" valia para as duas. O popup.ts importa todas as janelas (Svelte); aqui so a funcao, lida do arquivo
import { readFileSync } from "node:fs"
import { get, writable } from "svelte/store"
import ts from "typescript"
import { beforeEach, describe, expect, it } from "vitest"

const fonte = readFileSync("src/frontend/utils/popup.ts", "utf8").replace(/\r\n/g, "\n")
const trecho = fonte.slice(fonte.indexOf("const emEspera"), fonte.indexOf("export async function promptCustom")).replace(/^export /gm, "")
const js = ts.transpileModule(trecho + "\nreturn confirmCustom", { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
const popupData = writable<any>({})
const activePopup = writable<any>(null)
const criar = () => new Function("get", "popupData", "activePopup", js)(get, popupData, activePopup) as (p: string) => Promise<boolean>
const sim = () => popupData.set({ ...get(popupData), id: "confirm", value: true })

describe("uma pergunta por vez", () => {
    beforeEach(() => (popupData.set({}), activePopup.set(null)))
    it("a segunda cancela a primeira; o Sim vale so para a que esta na tela", async () => {
        const perguntar = criar()
        const a = perguntar("A?")
        const b = perguntar("B?")
        expect(get(popupData).prompt).toBe("B?")
        sim()
        expect(await Promise.all([a, b])).toEqual([false, true])
    })
    it("em sequencia, cada uma tem a sua resposta", async () => {
        const perguntar = criar()
        const a = perguntar("A?")
        sim()
        expect(await a).toBe(true)
        const b = perguntar("B?")
        activePopup.set(null)
        expect(await b).toBe(false)
    })
})
