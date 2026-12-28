// AliancaShow (leva 46, André 27/dez): copia UMA midia para a pasta da categoria no acervo. Nunca move, nunca apaga e nunca escreve por cima:
//  - o mesmo conteudo ja na pasta e reaproveitado; outro arquivo de mesmo nome vira "nome (2).ext";
//  - copia primeiro para um .part e so troca o nome depois de conferir o tamanho (o acervo nunca fica com arquivo pela metade);
//  - cria no maximo UMA pasta (a da categoria), e so se a de cima ja existe (OneDrive fora do ar nao vira pasta nova).
import { createHash, randomBytes } from "crypto"
import fs from "fs"
import path from "path"
import type { PedidoDoAcervo, RespostaDoAcervo } from "../../types/aliancaAcervoCanal"

const MIDIA = /\.(mp4|mov|mkv|avi|webm|m4v|mpg|mpeg|wmv|ogv|flv|3gp|ts|mts|m2ts|jpg|jpeg|png|gif|webp|bmp|svg|tif|tiff|jfif|avif|heic|mp3|wav|m4a|flac|wma|aac|ogg|opus)$/i

/** o nome no acervo: o do Sirvo vem com o codigo da versao no fim ("Avisos__0b17e937.png" -> "Avisos.png") */
export function nomeNoAcervo(origem: string): string {
    const nome = path.basename(origem)
    if (!/[\\/]online[\\/]sirvo[\\/]/i.test(origem)) return nome
    return nome.replace(/__[0-9a-f]{8}(\.[a-z0-9]+)$/i, "$1")
}

const resumo = (arquivo: string) =>
    new Promise<string>((resolve, reject) => {
        const h = createHash("sha256")
        fs.createReadStream(arquivo)
            .on("error", reject)
            .on("data", (d) => h.update(d))
            .on("end", () => resolve(h.digest("hex")))
    })

const estado = (c: string) => fs.promises.stat(c).catch(() => null)

export async function copiarParaAcervo(pedido: PedidoDoAcervo): Promise<RespostaDoAcervo> {
    const origem = path.resolve(String(pedido?.origem || ""))
    const pasta = path.resolve(String(pedido?.pasta || ""))
    if (!pedido?.origem || !pedido?.pasta || !path.isAbsolute(pedido.pasta)) return { ok: false, erro: "pedido sem arquivo ou sem pasta" }
    if (!MIDIA.test(origem)) return { ok: false, erro: "não é vídeo, imagem nem música" }
    const de = await estado(origem)
    if (!de?.isFile()) return { ok: false, erro: "o arquivo não está mais no computador" }
    if (!(await estado(path.dirname(pasta)))?.isDirectory()) return { ok: false, erro: `a pasta do acervo não respondeu: ${path.dirname(pasta)}` }

    let parcial = ""
    try {
        await fs.promises.mkdir(pasta).catch((e) => {
            if (e?.code !== "EEXIST") throw e
        })
        const { name, ext } = path.parse(nomeNoAcervo(origem))
        let daOrigem = ""
        let destino = ""
        for (let n = 1; !destino; n++) {
            const c = path.join(pasta, n === 1 ? name + ext : `${name} (${n})${ext}`)
            const ja = await estado(c)
            if (!ja) destino = c
            else if (ja.isFile() && ja.size === de.size) {
                daOrigem = daOrigem || (await resumo(origem))
                if ((await resumo(c)) === daOrigem) return { ok: true, caminho: c, reaproveitado: true }
            }
        }
        parcial = path.join(pasta, `~${randomBytes(6).toString("hex")}.part`)
        await fs.promises.copyFile(origem, parcial, fs.constants.COPYFILE_EXCL)
        if ((await estado(parcial))?.size !== de.size) throw new Error("a cópia ficou incompleta")
        await fs.promises.rename(parcial, destino)
        return { ok: true, caminho: destino, reaproveitado: false }
    } catch (e: any) {
        // so o .part que nos mesmos criamos
        if (parcial) await fs.promises.unlink(parcial).catch(() => {})
        return { ok: false, erro: e?.code === "ENOSPC" ? "não há espaço no disco" : String(e?.message || e) }
    }
}
