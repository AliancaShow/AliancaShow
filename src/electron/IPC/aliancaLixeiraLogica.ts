// ----- AliançaShow · leva 33: "Apagar do computador" de vários arquivos com UMA caixa nativa -----
// A conta (sem Electron, sem disco): quem pode ir para a Lixeira e o texto da caixa. O processo principal (responsesMain.ts) abre a caixa e apaga.

/** só vídeo e imagem vão para a Lixeira pela biblioteca (cabine-5, aprovado pelo André 19/nov) */
export const MIDIA_LIXEIRA = /\.(mp4|mov|mkv|avi|webm|m4v|mpg|mpeg|wmv|ogv|flv|3gp|jpg|jpeg|png|gif|webp|bmp|svg|tif|tiff|jfif|avif|heic)$/i

export type Recusado = { caminho: string; mensagem: string }

/**
 * Separa o que pode ir para a Lixeira. Deduplica pela forma normalizada (barra e maiúsculas: o mesmo arquivo do Windows) e guarda o texto
 * ORIGINAL do primeiro de cada grupo: é ele que a tela usa como chave do `media` para tirar da biblioteca depois.
 */
export function separarParaLixeira(caminhos: string[], ehArquivo: (abs: string) => boolean, resolver: (c: string) => string): { validos: string[]; recusados: Recusado[] } {
    const vistos = new Set<string>()
    const validos: string[] = []
    const recusados: Recusado[] = []
    for (const c of caminhos || []) {
        if (typeof c !== "string" || !c) continue
        const abs = resolver(c)
        const chave = abs.replace(/\\/g, "/").toLowerCase()
        if (vistos.has(chave)) continue
        vistos.add(chave)
        if (!MIDIA_LIXEIRA.test(abs) || !ehArquivo(abs)) recusados.push({ caminho: c, mensagem: "Recusado: não é um vídeo ou imagem que exista: " + c })
        else validos.push(c)
    }
    return { validos, recusados }
}

const partes = (c: string) => c.split(/[\\/]/).filter(Boolean)
const nomeDe = (c: string) => partes(c).pop() || c
const pastaDe = (c: string) => {
    const p = partes(c)
    p.pop()
    return p.pop() || ""
}
const pastaInteira = (c: string) => c.slice(0, Math.max(c.lastIndexOf("/"), c.lastIndexOf("\\"))) || c

const NOMES_NA_CAIXA = 8

export type CaixaDaLixeira = { type: "warning"; title: string; message: string; detail: string; buttons: string[]; defaultId: number; cancelId: number }

/** a caixa nativa: com um arquivo, o texto de sempre; com vários, uma caixa só com até 8 nomes. Enter cancela (defaultId = cancelId = 1) */
export function caixaDaLixeira(validos: string[], recusados: Recusado[], usos: { noRoteiroOuShows: number; noAr?: number } | undefined): CaixaDaLixeira {
    const n = validos.length
    const u = usos?.noRoteiroOuShows || 0
    const ar = usos?.noAr || 0
    const linhas: string[] = []
    // revisao M7: a tela tira do lote o que esta no ar antes da caixa; a caixa diz quantos ficaram de fora
    if (ar > 0) linhas.push(`${ar} ${ar === 1 ? "está no ar e ficou de fora (não vai para a Lixeira)." : "estão no ar e ficaram de fora (não vão para a Lixeira)."}`)
    if (u > 0) linhas.push(n === 1 ? "Está no roteiro ou em shows e vai ficar OFFLINE lá." : `${u} ${u === 1 ? "está no roteiro ou em shows e vai ficar OFFLINE lá." : "estão no roteiro ou em shows e vão ficar OFFLINE lá."}`)
    if (recusados.length) linhas.push(`${recusados.length} ${recusados.length === 1 ? "não pode ser apagado (não existe ou não é vídeo/imagem) e fica onde está." : "não podem ser apagados (não existem ou não são vídeo/imagem) e ficam onde estão."}`)
    const base = { type: "warning" as const, title: "Apagar do computador", defaultId: 1, cancelId: 1 }
    if (n === 1) {
        const c = validos[0]
        return { ...base, message: `Mandar "${nomeDe(c)}" para a Lixeira?`, detail: [pastaInteira(c), ...linhas].join("\n\n"), buttons: ["Apagar (vai para a Lixeira)", "Cancelar"] }
    }
    const contagem = new Map<string, number>()
    for (const c of validos) contagem.set(nomeDe(c).toLowerCase(), (contagem.get(nomeDe(c).toLowerCase()) || 0) + 1)
    const nomes = validos.slice(0, NOMES_NA_CAIXA).map((c) => ((contagem.get(nomeDe(c).toLowerCase()) || 0) > 1 ? `${nomeDe(c)} (${pastaDe(c)})` : nomeDe(c)))
    if (n > NOMES_NA_CAIXA) nomes.push(`… e mais ${n - NOMES_NA_CAIXA}`)
    linhas.push("Vão para a Lixeira do Windows (dá para restaurar de lá).")
    return { ...base, message: `Mandar ${n} arquivos para a Lixeira?`, detail: nomes.join("\n") + "\n\n" + linhas.join("\n"), buttons: [`Mandar os ${n} para a Lixeira`, "Cancelar"] }
}
