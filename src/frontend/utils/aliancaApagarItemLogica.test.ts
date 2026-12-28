import { describe, expect, it } from "vitest"
import { textoDeApagarItem } from "./aliancaApagarItemLogica"

describe("leva 47: a pergunta antes de apagar", () => {
    it("categoria com músicas diz que elas ficam", () => {
        expect(textoDeApagarItem("categoria-musicas", ["Louvor"], 158)).toBe('Apagar a categoria "Louvor"?<br><br>158 músicas ficam na biblioteca, em "Sem categoria". Ctrl+Z desfaz.')
        expect(textoDeApagarItem("categoria-musicas", ["Louvor"], 1)).toContain("1 música fica na biblioteca")
        expect(textoDeApagarItem("categoria-modelos", ["X", "Y"], 0)).toContain("Elas estão vazias")
    })
    it("vários: lista até 12 nomes; o nome vai escapado", () => {
        const t = textoDeApagarItem(
            "efeito",
            Array.from({ length: 14 }, (_, i) => "<b>" + i),
            0
        )
        expect(t).toContain("Apagar 14 efeitos?")
        expect(t).toContain("e mais 2")
        expect(t).not.toContain("<b>")
    })
    it("pasta de áudio: os arquivos ficam", () => expect(textoDeApagarItem("pasta-audio", ["Vinhetas"], 0)).toBe('Apagar a pasta "Vinhetas"?<br><br>Os arquivos continuam no computador. Ctrl+Z desfaz.'))
    it("playlist: os áudios ficam", () => expect(textoDeApagarItem("playlist", ["Pré-culto"], 9)).toContain("Os áudios continuam na biblioteca"))
})
