// ----- AliançaShow · leva 33: o botão direito da categoria de mídia (saiu o painel ⚙) -----
// Só os textos (sem store, sem tela), para testar. As ações moram em components/context/aliancaMenuCategoria.ts.
import type { AliancaPasta } from "../../types/Show"

const NOME_DO_AJUSTE: { [k: string]: string } = { contain: "encaixar", cover: "preencher", fill: "esticar", blur: "fundo desfocado" }

/** "repete · fundo · encaixar": o resumo do cabeçalho da categoria e da linha do Mostrar */
export function resumoDaPasta(p: Partial<AliancaPasta> | null | undefined): string {
    if (!p) return ""
    const ajuste = p.ajuste && NOME_DO_AJUSTE[p.ajuste] ? " · " + NOME_DO_AJUSTE[p.ajuste] : ""
    return (p.fim === "repetir" ? "repete" : "para no último quadro") + " · " + (p.camada === "frente" ? "frente" : "fundo") + ajuste
}

const midias = (n: number) => `${n} ${n === 1 ? "mídia" : "mídias"}`

/** a pergunta antes de apagar a categoria (nenhum arquivo é apagado) */
export function textoDeApagarCategoria(nome: string, n: number): string {
    const volta = n === 0 ? "Ela não tem mídias." : n === 1 ? "A mídia volta para Mídias." : `As ${n} mídias voltam para Mídias.`
    return `Apagar a categoria "${nome}"? ${volta} Nenhum arquivo é apagado do computador. Ctrl+Z desfaz.`
}

/** o toast depois de apagar */
export function textoDeCategoriaApagada(nome: string, n: number): string {
    return `Categoria "${nome}" apagada` + (n ? ` · ${midias(n)} ${n === 1 ? "voltou" : "voltaram"} para Mídias` : "") + " · Ctrl+Z desfaz"
}

/** o rótulo do "Tirar o ajuste próprio" (0 = linha apagada, sem ação) */
export function rotuloDosAjustes(n: number): string {
    if (!n) return "Nenhuma mídia com ajuste próprio"
    return `Tirar o ajuste próprio de ${midias(n)}`
}

export type CampoDaCategoria = "fim" | "camada" | "ajuste" | "repetirAudio"

const VALOR: { [campo: string]: { [v: string]: string } } = {
    fim: { repetir: "repete", parar: "para no último quadro" },
    camada: { fundo: "fundo (sem som)", frente: "frente (com som, limpa os slides)" },
    ajuste: { "": "segue a tela da saída", contain: "encaixar", cover: "preencher", fill: "esticar", blur: "encaixar com fundo desfocado" },
    repetirAudio: { true: "repete também os áudios", false: "o áudio para no fim" }
}

/** o toast de quem muda fim, camada, ajuste ou áudio. Com mídia da categoria no ar: vale só na próxima vez que tocar */
export function textoDoToastDeComportamento(nome: string, campo: CampoDaCategoria, valor: string | boolean | undefined, noAr: boolean): string {
    const v = VALOR[campo]?.[String(valor ?? "")] ?? String(valor ?? "")
    return `Categoria "${nome}": ${v}. Ctrl+Z desfaz` + (noAr ? " · vale na próxima vez que tocar" : "")
}

/** leva 46: a pergunta antes de mudar o jeito da categoria inteira (o nome ja vem escapado) */
export function textoDeMudarCategoria(nome: string, campo: CampoDaCategoria, valor: string | boolean | undefined, n: number, noAr: boolean): string {
    const v = VALOR[campo]?.[String(valor ?? "")] ?? String(valor ?? "")
    const slides = campo === "camada" ? ", inclusive as que são fundo de slide em shows" : ""
    const ar = noAr ? " O que está no ar agora não muda." : ""
    return `Mudar a categoria "${nome}" inteira?<br><br>Passa a ser: ${v}.<br>Vale para ${n === 1 ? "a mídia" : `as ${n} mídias`} dela${slides}.${ar}<br><br>Ctrl+Z desfaz.`
}

/** leva 46: a pergunta antes de tirar os ajustes proprios */
export function textoDeTirarAjustes(nome: string, n: number): string {
    return `Tirar o ajuste próprio de ${midias(n)} da categoria "${nome}"?<br><br>${n === 1 ? "Ela volta" : "Elas voltam"} a seguir a categoria. Ctrl+Z desfaz.`
}

/** a camada mudou numa categoria com mídias: avisa que vale também para os fundos de slide em shows */
export function textoDaCamadaComMidias(n: number, noAr: boolean): string {
    return `${n} ${n === 1 ? "mídia muda" : "mídias mudam"} de camada, inclusive as que são fundo de slide em shows` + (noAr ? " · vale na próxima vez que tocar" : "") + " · Ctrl+Z desfaz"
}

/** "Tirar o ajuste próprio" feito */
export function textoDosAjustesTirados(n: number): string {
    return `${midias(n)} ${n === 1 ? "volta" : "voltam"} a seguir a categoria · Ctrl+Z desfaz`
}
