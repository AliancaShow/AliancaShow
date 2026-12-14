import { describe, expect, it } from "vitest"
import { ehAudioDaBiblioteca, ehDaBiblioteca, ehVideoOuImagem } from "./aliancaBibliotecaMidiaLogica"
import { audioAceitaSoltar, avisoDaCategoria, avisoDaPastaVazia, avisoDoAudio, avisoDoImportar, CATEGORIA_NO_MOSTRAR, categoriaDoAlvo, separarSoltos } from "./aliancaSoltarArquivoLogica"

describe("leva J (4): o que a biblioteca aceita", () => {
    it("música entra (qualquer caixa); MIDI e pdf não", () => {
        for (const c of ["C:/m/a.mp3", "C:/m/B.WAV", "x.flac", "x.m4a", "x.wma", "x.opus", "x.ogg", "x.aac", "x.aiff", "x.aif", "x.weba"]) {
            expect(ehAudioDaBiblioteca(c), c).toBe(true)
            expect(ehDaBiblioteca(c), c).toBe(true)
        }
        for (const c of ["x.mid", "x.pdf", "x", "x.mp3.txt"]) expect(ehDaBiblioteca(c), c).toBe(false)
        expect(ehDaBiblioteca("x.jpg")).toBe(true)
        expect(ehDaBiblioteca("x.mp4")).toBe(true)
    })
    it("a migração de pastas do disco continua só vídeo/imagem", () => {
        expect(ehVideoOuImagem("x.mp3")).toBe(false)
        expect(ehVideoOuImagem("x.wav")).toBe(false)
    })
})

describe("leva J (4): separar o que foi solto", () => {
    it("pastas, músicas, mídias e o resto", () => {
        const r = separarSoltos([
            { caminho: "C:/a/louvor.mp3", pasta: false },
            { caminho: "C:/a/Hino.WAV", pasta: false },
            { caminho: "C:/a/x.flac", pasta: false },
            { caminho: "C:/a/foto.jpg", pasta: false },
            { caminho: "C:/a/v.mp4", pasta: false },
            { caminho: "C:/a/doc.pdf", pasta: false },
            { caminho: "C:/a/t.mid", pasta: false },
            { caminho: "C:/a/Musicas", pasta: true },
            { caminho: "C:/a/pasta.mp3", pasta: true },
            { caminho: "", pasta: false }
        ])
        expect(r).toEqual({
            pastas: ["C:/a/Musicas", "C:/a/pasta.mp3"],
            audios: ["C:/a/louvor.mp3", "C:/a/Hino.WAV", "C:/a/x.flac"],
            midias: ["C:/a/foto.jpg", "C:/a/v.mp4"],
            outros: ["C:/a/doc.pdf", "C:/a/t.mid"]
        })
    })
})

describe("leva J (4): avisos da Mídia", () => {
    it("singular, plural e mistura", () => {
        expect(avisoDoImportar({ audios: 1, midias: 0, tentou: true })).toBe("1 música importada (o arquivo fica onde está)")
        expect(avisoDoImportar({ audios: 0, midias: 1, tentou: true })).toBe("1 mídia importada (o arquivo fica onde está)")
        expect(avisoDoImportar({ audios: 2, midias: 3, tentou: true })).toBe("2 músicas e 3 mídias importadas (os arquivos ficam onde estão)")
        expect(avisoDoImportar({ audios: 1, midias: 1, tentou: true })).toBe("1 música e 1 mídia importadas (os arquivos ficam onde estão)")
    })
    it("nada entrou: recusa dizendo o que serve; só pasta vazia (já avisada): calado", () => {
        expect(avisoDoImportar({ audios: 0, midias: 0, tentou: true })).toBe("Nada importado: solte vídeo, imagem ou música")
        expect(avisoDoImportar({ audios: 0, midias: 0, tentou: false })).toBe("")
        expect(avisoDaPastaVazia("Docs")).toBe('A pasta "Docs" não tem vídeo, imagem nem música')
    })
})

describe("leva J (4): avisos do Áudio", () => {
    const z = { favoritos: 0, jaEram: 0, pastas: 0, pastasRepetidas: 0, recusados: 0 }
    it("músicas em Favoritos, dizendo que não copiou para a pasta aberta", () => {
        expect(avisoDoAudio({ ...z, favoritos: 1 })).toBe("1 música em Favoritos do Áudio")
        expect(avisoDoAudio({ ...z, favoritos: 2, pastaAberta: "Hinos" })).toBe('2 músicas em Favoritos do Áudio (não copiei para a pasta "Hinos")')
        expect(avisoDoAudio({ ...z, jaEram: 1 })).toBe("1 música já estava em Favoritos")
    })
    it("pastas, pasta repetida e recusa juntas", () => {
        expect(avisoDoAudio({ ...z, pastas: 1 })).toBe("1 pasta de áudio adicionada")
        expect(avisoDoAudio({ ...z, pastasRepetidas: 1 })).toBe("Esta pasta já está no Áudio")
        expect(avisoDoAudio({ ...z, favoritos: 1, recusados: 2 })).toBe("1 música em Favoritos do Áudio · Aqui só entra música ou pasta. Fotos e vídeos vão na Mídia")
        expect(avisoDoAudio(z)).toBe("")
    })
    it("quando o Áudio aceita o soltar (M5.1: a playlist aberta já tratou; só leitura não)", () => {
        const base = { jaTratado: false, playlist: false, aba: "all", soLeitura: false }
        expect(audioAceitaSoltar(base)).toBe(true)
        expect(audioAceitaSoltar({ ...base, aba: "favourites" })).toBe(true)
        expect(audioAceitaSoltar({ ...base, aba: "pasta-do-disco" })).toBe(true)
        expect(audioAceitaSoltar({ ...base, jaTratado: true })).toBe(false)
        expect(audioAceitaSoltar({ ...base, playlist: true })).toBe(false)
        expect(audioAceitaSoltar({ ...base, soLeitura: true })).toBe(false)
        for (const aba of ["inputs", "metronome", "effects_library"]) expect(audioAceitaSoltar({ ...base, aba })).toBe(false)
    })
})

describe("leva J (4, M4): música solta numa categoria da árvore de Shows", () => {
    const cats = { c1: { name: "Louvor" }, c2: {} }
    it("acha a categoria do alvo pelo data-item", () => {
        expect(categoriaDoAlvo('"c1"', cats)).toEqual({ id: "c1", nome: "Louvor" })
        expect(categoriaDoAlvo('"c2"', cats)).toEqual({ id: "c2", nome: "(sem nome)" })
        expect(categoriaDoAlvo('"unlabeled"', cats)).toEqual({ id: null, nome: null })
        expect(categoriaDoAlvo('"all"', cats)).toBe(null)
        expect(categoriaDoAlvo('"xx"', cats)).toBe(null)
        expect(categoriaDoAlvo("{", cats)).toBe(null)
        expect(categoriaDoAlvo(null, cats)).toBe(null)
        expect(categoriaDoAlvo('{"index":1}', cats)).toBe(null)
    })
    it("o aviso diz para onde foi e que Ctrl+Z desfaz", () => {
        expect(avisoDaCategoria(1, "Louvor")).toBe('Música movida para a categoria "Louvor" · Ctrl+Z desfaz')
        expect(avisoDaCategoria(3, null)).toBe('3 músicas movidas para "Sem categoria" · Ctrl+Z desfaz')
        expect(CATEGORIA_NO_MOSTRAR).toMatch(/Mostrar/)
    })
})
