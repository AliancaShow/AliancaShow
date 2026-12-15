// AliancaShow (Onda 3, cortes C3 a C6, "aprovo corte" 28/nov): ganchos. Os arquivos do FreeShow que estao no fecho da janela de saida
// (clipboard, dropActions, menuClick, shortcuts, popup...) chamavam modulos do AliancaShow DIRETO, e cada import puxava esse modulo (e tudo
// o que ele importa) para o fecho: toda correcao no Sirvo ou na biblioteca pedia aprovo. Agora eles chamam `gancho(nome, reserva)(...)`, e a
// implementacao e REGISTRADA pela janela principal no comeco do startupMain (aliancaPrincipal.registrarGanchosDaPrincipal).
//
// Regras:
//   - Este arquivo so importa TIPOS dos modulos do AliancaShow (`import type`): a ancora nao segue import de tipo, entao nada entra no fecho.
//     O unico import de valor e o aliancaFalha (ja no fecho; so svelte/store).
//   - Gancho chamado SEM registro (janela de saida, ou antes da partida) nunca lanca: avisa ALTO (falhaAlta, uma origem por gancho) e roda a
//     RESERVA que quem chama passou: o comportamento seguro daquele ponto (FreeShow, ou recusar), sem o AliancaShow (mesma assinatura da funcao real).
//   - Registrar o mesmo gancho duas vezes e erro (falhaAlta): uma implementacao so.
import type { acaoDoMenuAlianca, itensDoMenuAlianca, mostrarMandarSoNoMenu, tagsDeMidiaDoMenu } from "../components/context/aliancaMenusItens"
import type { abaEscondidaNaContagem, dividirAbertoAgora, fecharDividirOuLista, listaDaGavetaAberta } from "./aliancaAtalhos"
import type { marcarConferidoSeFicar } from "./aliancaConferir"
import type { chaveDeMusica } from "./aliancaLista"
import type { cancelarEdicao, cortarAoMeio, cortarNoCursor, guardarRetrato, juntarSelecao } from "./aliancaTesoura"
import type { cargaDoDropNoCulto, marcadoDoArrasto } from "./aliancaGaveta"
import type { juntarFotosPeloGancho } from "./aliancaMarcadosNoBloco"
import type { colarNoRoteiro } from "./aliancaColarRoteiro"
import type { showNovoNoRoteiro } from "./aliancaShowNovoNoBloco"
import type { resolverReferencia } from "./aliancaBibliaLivrosLogica"
import type { apagarDoDiscoSeGravado, regravarSeGravado } from "./aliancaGravarShow"
import type { ajusteProprio, alvosDoMenu, moverArrastados } from "./aliancaPastasMidia"
import type { aplicarNosStores } from "./aliancaPastasMidiaEstado"
import type { registrarRemocaoDeMusicasSirvo } from "./aliancaSirvoDispensar"
import type { copiaSemSirvo } from "./aliancaSirvoMontagem"
import type { cabecalhoTrancado, naoSaiDoProjeto } from "./aliancaSirvoProjeto"
import type { registrarTirados } from "./aliancaTirados"
import { falhaAlta } from "./aliancaFalha"

// O tipo de cada gancho e o da funcao real (so tipo). A lista cresce um corte por vez.
export type Ganchos = {
    // C3: Sirvo e roteiro
    naoSaiDoProjeto: typeof naoSaiDoProjeto
    cabecalhoTrancado: typeof cabecalhoTrancado
    registrarRemocaoDeMusicasSirvo: typeof registrarRemocaoDeMusicasSirvo
    registrarTirados: typeof registrarTirados
    copiaSemSirvo: typeof copiaSemSirvo
    marcarConferidoSeFicar: typeof marcarConferidoSeFicar
    // C4: biblioteca, gaveta e menus
    itensDoMenuAlianca: typeof itensDoMenuAlianca
    tagsDeMidiaDoMenu: typeof tagsDeMidiaDoMenu
    mostrarMandarSoNoMenu: typeof mostrarMandarSoNoMenu
    acaoDoMenuAlianca: typeof acaoDoMenuAlianca
    // leva J (revisão M1): o "Juntar fotos" pergunta o bloco (aliancaMarcadosNoBloco); o da gaveta ficou sem chamador
    juntarFotos: typeof juntarFotosPeloGancho
    marcadoDoArrasto: typeof marcadoDoArrasto
    cargaDoDropNoCulto: typeof cargaDoDropNoCulto
    moverArrastados: typeof moverArrastados
    ajusteProprio: typeof ajusteProprio
    alvosDoMenu: typeof alvosDoMenu
    aplicarNosStores: typeof aplicarNosStores
    apagarDoDiscoSeGravado: typeof apagarDoDiscoSeGravado
    regravarSeGravado: typeof regravarSeGravado
    // C5: atalhos de teclado
    dividirAbertoAgora: typeof dividirAbertoAgora
    listaDaGavetaAberta: typeof listaDaGavetaAberta
    fecharDividirOuLista: typeof fecharDividirOuLista
    abaEscondidaNaContagem: typeof abaEscondidaNaContagem
    // C6: tesoura do Preparar e nome de musica
    cortarNoCursor: typeof cortarNoCursor
    guardarRetrato: typeof guardarRetrato
    cancelarEdicao: typeof cancelarEdicao
    cortarAoMeio: typeof cortarAoMeio
    juntarSelecao: typeof juntarSelecao
    chaveDeMusica: typeof chaveDeMusica
    // leva J: Ctrl+V e Ctrl+D no roteiro (clipboard.ts)
    colarNoRoteiro: typeof colarNoRoteiro
    // leva K (B1): o show criado com remember pergunta o bloco (historyHelpers.select → fila, seletor sem marca)
    showNovoNoRoteiro: typeof showNovoNoRoteiro
    // leva K (A2): referencia biblica de fora (API, Companion, celular, importacao): a mesma conta do painel, sem bookSearch
    resolverReferenciaBiblica: typeof resolverReferencia
}
export type NomeDoGancho = keyof Ganchos

const registrados: Partial<Ganchos> = {}

/** a janela principal registra as implementacoes (uma vez, no comeco do startupMain) */
export function registrarGanchos(g: Partial<Ganchos>): void {
    for (const nome of Object.keys(g) as NomeDoGancho[]) {
        if (registrados[nome]) {
            falhaAlta("gancho-duplo:" + nome, "o gancho " + nome + " foi registrado duas vezes; fica o primeiro")
            continue
        }
        ;(registrados as any)[nome] = g[nome]
    }
}

/** a funcao do gancho; sem registro, avisa alto e roda a `reserva` (mesma assinatura): o comportamento seguro daquele ponto (FreeShow, ou recusar) */
export function gancho<N extends NomeDoGancho>(nome: N, reserva: Ganchos[N]): Ganchos[N] {
    const f = registrados[nome]
    if (f) return f as Ganchos[N]
    return ((...args: unknown[]) => {
        falhaAlta("gancho-sem-registro:" + nome, "o gancho " + nome + " foi chamado sem a janela principal ter registrado; usei o comportamento seguro daquele ponto (FreeShow, ou recusar)")
        return (reserva as (...a: unknown[]) => unknown)(...args)
    }) as unknown as Ganchos[N]
}

/** quantos ganchos estao registrados (teste e conferencia da partida) */
export const ganchosRegistrados = (): NomeDoGancho[] => Object.keys(registrados) as NomeDoGancho[]

/** so testes */
export function _zerarGanchos(): void {
    for (const k of Object.keys(registrados)) delete (registrados as any)[k]
}
