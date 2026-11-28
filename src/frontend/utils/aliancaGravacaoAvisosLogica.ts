// O texto do aviso quando a musica nao foi gravada (ver aliancaGravacaoAvisos.ts). Puro, com teste.
import { textoExternoSimples } from "./aliancaTextoExterno"

export function textoDaGravacao(erro: string | undefined, nome: string): string {
    const musica = nome ? `“${textoExternoSimples(nome, 80)}”` : "a música"
    if (erro === "outro_id") return `Não salvei ${musica}: já existe outra música com esse nome no disco. Renomeie uma das duas.`
    return `Não consegui salvar ${musica} no disco. Confira o espaço livre e a pasta de dados.`
}
