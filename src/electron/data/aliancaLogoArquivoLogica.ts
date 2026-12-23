// "Limpar para logo" (leva 31): a arte do logo da igreja mora em <pasta de dados>/Logo. Este arquivo so usa fs/path (testavel com pasta
// temporaria). A escolha e gravada AQUI, no mesmo clique, em Logo/logo.json (fora do settings.json): nao depende de autosave, Salvar,
// fechar normalmente nem do Descartar.
//
//  - guardar: copia a arte para logo-<agora>.<ext>.tmp (COPYFILE_EXCL), confere o tamanho, escreve logo.json.tmp, renomeia a copia e por
//    ultimo renomeia o registro (troca atomica). Qualquer erro depois da copia apaga a copia: nunca fica orfao (A8).
//  - ler: logo.json ausente mas logo.json.tmp valido com a copia presente = a ultima escolha caiu no meio: o .tmp e promovido (A8).
//    logo.json ausente com copias logo-* na pasta = o registro sumiu (erro alto). Pasta vazia = nunca escolhido.
//  - limparVelhas (so na 1a leitura da sessao): apaga so copias MAIS VELHAS que a registrada, pelo numero do nome (o copyFile do Windows
//    preserva a data do original, entao a data do arquivo nao serve). Copia mais nova (vinda de outro PC por pasta sincronizada, antes do
//    logo.json dele) fica (A9). Depois do [Tirar], o limite e a hora do tirar; .tmp de copia com mais de 1 dia tambem sai (revisao M1).
//  - tirar: grava {"arquivo": null} (nao apaga o logo.json: assim "sem registro + copias" continua significando "registro sumiu").
import fs from "fs"
import path from "path"

/** a MESMA lista do frontend (aliancaLogoLogica.ts); a guarda aliancaLogoGuarda confere */
export const EXTENSOES_DO_LOGO = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"]
export const PASTA_DO_LOGO = "Logo"
export const REGISTRO = "logo.json"
export const LIMITE_BYTES = 50 * 1024 * 1024

export type Resposta = { ok: true; logo: { caminho: string; nome: string } | null } | { ok: false; erro: string }
type Registro = { arquivo: string; nome: string; escolhidoEm?: string }

const RE_COPIA = new RegExp(`^logo-(\\d+)\\.(${EXTENSOES_DO_LOGO.join("|")})$`)
const RE_COPIA_OU_TMP = new RegExp(`^logo-(\\d+)\\.(${EXTENSOES_DO_LOGO.join("|")})(\\.tmp)?$`)

export const nomeDaCopia = (ext: string, agora: number) => `logo-${agora}.${ext}`

/** o numero do nome (logo-<n>.<ext>[.tmp]) ou null se nao e copia nossa */
export function numeroDaCopia(nome: string): number | null {
    const m = RE_COPIA_OU_TMP.exec(nome)
    return m ? Number(m[1]) : null
}

/** {arquivo,nome} | null (tirado de proposito) | string (erro) */
export function lerRegistro(texto: string): Registro | null | string {
    let obj: any
    try {
        obj = JSON.parse(texto)
    } catch {
        return "o logo.json não é um JSON válido"
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return "o logo.json não tem o formato esperado"
    if (obj.arquivo === null) return null
    if (typeof obj.arquivo !== "string" || !RE_COPIA.test(obj.arquivo)) return "o logo.json aponta para um arquivo que não é uma cópia do logo"
    const nome = typeof obj.nome === "string" && obj.nome ? obj.nome : obj.arquivo
    return { arquivo: obj.arquivo, nome, ...(typeof obj.escolhidoEm === "string" ? { escolhidoEm: obj.escolhidoEm } : {}) }
}

/** copias logo-<n>.* e .tmp com n MENOR que `limite` (o numero da copia registrada). Sem limite, nada. Nunca o logo.json nem outros arquivos */
export function velhasParaApagar(nomes: string[], limite: number | null): string[] {
    if (limite === null || !Number.isFinite(limite)) return []
    return nomes.filter((n) => {
        const k = numeroDaCopia(n)
        return k !== null && k < limite
    })
}

/** revisao M1: .tmp de copia (logo-<n>.<ext>.tmp) com mais de 1 dia = uma escolha que caiu no meio; nunca o de uma escolha em curso */
export const DIA_MS = 24 * 60 * 60 * 1000
export function tmpsAbandonados(nomes: string[], agora: number): string[] {
    return nomes.filter((n) => {
        if (!n.endsWith(".tmp")) return false
        const k = numeroDaCopia(n)
        return k !== null && k < agora - DIA_MS
    })
}

/** revisao M1: depois do [Tirar] o limite e a hora do tirar (escolhidoEm): copias escolhidas ANTES dele saem; mais nova (outro PC) fica */
export function limiteDoTirado(texto: string): number | null {
    try {
        const t = Date.parse(JSON.parse(texto)?.escolhidoEm)
        return Number.isFinite(t) ? t : null
    } catch {
        return null
    }
}

/** copias de verdade (sem .tmp) presentes na pasta */
export const copiasNaPasta = (nomes: string[]) => nomes.filter((n) => RE_COPIA.test(n))

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** rename com 3 tentativas extras (100 ms) em EPERM/EBUSY/EACCES: antivirus e OneDrive seguram o arquivo por instantes no Windows */
export async function renomearComInsistencia(de: string, para: string, tentativas = 3, intervalo = 100, renomear: (a: string, b: string) => Promise<void> = fs.promises.rename): Promise<void> {
    for (let i = 0; ; i++) {
        try {
            await renomear(de, para)
            return
        } catch (e: any) {
            if (i >= tentativas || !["EPERM", "EBUSY", "EACCES"].includes(e?.code)) throw e
            await espera(intervalo)
        }
    }
}

const existe = (p: string) =>
    fs.promises.stat(p).then(
        () => true,
        () => false
    )
const apagar = (p: string) => fs.promises.unlink(p).catch(() => {})

async function lerArquivoDeRegistro(reg: string): Promise<Registro | null | string> {
    return lerRegistro(await fs.promises.readFile(reg, "utf8"))
}

async function gravarRegistro(reg: string, obj: object): Promise<void> {
    await fs.promises.mkdir(path.dirname(reg), { recursive: true })
    await fs.promises.writeFile(reg + ".tmp", JSON.stringify(obj, null, 2))
    await renomearComInsistencia(reg + ".tmp", reg) // troca atomica (MoveFileEx com REPLACE_EXISTING no Windows)
}

export async function tratarLogo(data: any, raiz: string, agora: () => number = Date.now): Promise<Resposta> {
    const pasta = path.join(raiz, PASTA_DO_LOGO)
    const reg = path.join(pasta, REGISTRO)
    try {
        if (data?.acao === "ler") {
            let r: Registro | null | string
            if (await existe(reg)) r = await lerArquivoDeRegistro(reg)
            else {
                // A8: a ultima escolha caiu entre "copia renomeada" e "registro renomeado": o .tmp tem a escolha inteira
                const tmp = reg + ".tmp"
                const doTmp = (await existe(tmp)) ? await lerArquivoDeRegistro(tmp).catch(() => "ilegivel") : "ausente"
                if (doTmp !== null && typeof doTmp === "object" && (await existe(path.join(pasta, doTmp.arquivo)))) {
                    await renomearComInsistencia(tmp, reg)
                    r = doTmp
                } else {
                    const nomes = (await existe(pasta)) ? await fs.promises.readdir(pasta) : []
                    if (copiasNaPasta(nomes).length) return { ok: false, erro: `o registro do logo (${reg}) sumiu; escolha a arte de novo em Configurações › Preferências` }
                    return { ok: true, logo: null }
                }
            }
            if (typeof r === "string") return { ok: false, erro: r }
            if (data.limparVelhas) {
                const limite = r ? numeroDaCopia(r.arquivo) : limiteDoTirado(await fs.promises.readFile(reg, "utf8").catch(() => ""))
                const nomes = await fs.promises.readdir(pasta)
                const lixo = new Set([...velhasParaApagar(nomes, limite), ...tmpsAbandonados(nomes, agora())])
                if (r) lixo.delete(r.arquivo) // nunca a registrada
                for (const n of lixo) await apagar(path.join(pasta, n))
            }
            return { ok: true, logo: r ? { caminho: path.join(pasta, r.arquivo), nome: r.nome } : null }
        }

        if (data?.acao === "tirar") {
            await gravarRegistro(reg, { arquivo: null, escolhidoEm: new Date(agora()).toISOString() })
            return { ok: true, logo: null }
        }

        if (data?.acao === "guardar") {
            const origem = String(data.origem || "")
            const ext = path.extname(origem).slice(1).toLowerCase()
            if (!path.isAbsolute(origem) || !EXTENSOES_DO_LOGO.includes(ext)) return { ok: false, erro: "formato não aceito" }
            const st = await fs.promises.stat(origem).catch(() => null)
            if (!st?.isFile()) return { ok: false, erro: "arquivo não encontrado" }
            if (!st.size) return { ok: false, erro: "arquivo vazio" }
            if (st.size > LIMITE_BYTES) return { ok: false, erro: "arquivo maior que 50 MB" }

            await fs.promises.mkdir(pasta, { recursive: true })
            const arquivo = nomeDaCopia(ext, agora())
            const destino = path.join(pasta, arquivo)
            const nome = path.basename(origem)
            // o que ESTA chamada criou (so isso e desfeito no erro: com COPYFILE_EXCL recusando, o .tmp que ja existia nao e nosso)
            const feito = { copia: false, registroTmp: false, renomeada: false }
            try {
                // COPYFILE_EXCL: duas escolhas no mesmo milissegundo nao se sobrescrevem (a 2a falha alto)
                await fs.promises.copyFile(origem, destino + ".tmp", fs.constants.COPYFILE_EXCL)
                feito.copia = true
                if ((await fs.promises.stat(destino + ".tmp")).size !== st.size) throw new Error("a cópia saiu incompleta")
                await fs.promises.writeFile(reg + ".tmp", JSON.stringify({ arquivo, nome, escolhidoEm: new Date(agora()).toISOString() }, null, 2))
                feito.registroTmp = true
                await renomearComInsistencia(destino + ".tmp", destino)
                feito.renomeada = true
                await renomearComInsistencia(reg + ".tmp", reg)
            } catch (e) {
                // nunca deixa orfao (nem a copia nem o .tmp do registro): a proxima partida nao acusa "registro sumiu" a toa
                if (feito.copia) await apagar(destino + ".tmp")
                if (feito.renomeada) await apagar(destino)
                if (feito.registroTmp) await apagar(reg + ".tmp")
                throw e
            }
            return { ok: true, logo: { caminho: destino, nome } }
        }

        return { ok: false, erro: "ação desconhecida" }
    } catch (e: any) {
        return { ok: false, erro: "erro de disco: " + String(e?.message || e) }
    }
}
