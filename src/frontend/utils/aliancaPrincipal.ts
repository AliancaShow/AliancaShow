// AliancaShow (Onda 3, corte C1, "aprovo corte" 28/nov): a UNICA porta do startup.ts (fecho) para os modulos do AliancaShow que so a janela
// PRINCIPAL liga. So o `startupMain` chama o que esta aqui; a janela de saida passa por `startupOutput` e nunca chama nada daqui.
// Por isso a ancora poda este arquivo (PODAS): o que ele importa nao entra no fecho da saida. O efeito de TOPO desses modulos (o pacote de
// producao e um arquivo so, o topo de todo modulo roda em toda janela) e vigiado a parte, na lista TOPO_FORA_DO_FECHO da ancora.
//
// A ORDEM dos reexports e a ordem dos imports antigos do startup.ts: a ordem de avaliacao dos modulos no pacote fica a mesma.
// Regra: nada aqui roda no topo; nada de logica. So reexporta e, a partir do C3, registra os ganchos (aliancaGanchos) no comeco do startupMain.
export { entrarSalvo } from "./aliancaRemote"
export { iniciarSirvo } from "./aliancaSirvo"
export { iniciarCatalogoSirvo } from "./aliancaSirvoCatalogo"
export { iniciarMontagemSirvo } from "./aliancaSirvoMontar"
export { iniciarPonteiros } from "./aliancaPonteiros"
export { iniciarAbasDoEditor } from "./aliancaAbasEditor"
export { iniciarTemaAlianca } from "./aliancaTema"
export { iniciarTelaAlianca } from "./aliancaTelaEfeitos"
export { configurarRegistroDeFalha } from "./aliancaFalha"

// ---------------------------------------------------------------- ganchos (Onda 3, C3 em diante)
// Os arquivos do FreeShow do fecho chamam `gancho(nome, reserva)`; a implementacao real e registrada aqui, PRIMEIRA coisa do startupMain.
import { acaoDoMenuAlianca, itensDoMenuAlianca, mostrarMandarSoNoMenu, tagsDeMidiaDoMenu } from "../components/context/aliancaMenusItens"
import { abaEscondidaNaContagem, dividirAbertoAgora, fecharDividirOuLista, listaDaGavetaAberta } from "./aliancaAtalhos"
import { marcarConferidoSeFicar } from "./aliancaConferir"
import { chaveDeMusica } from "./aliancaLista"
import { cancelarEdicao, cortarAoMeio, cortarNoCursor, guardarRetrato, juntarSelecao } from "./aliancaTesoura"
// efeito de topo (TOPO_FORA_DO_FECHO): os itens de Editar nos mapas de contextMenus.ts (antes o ContextMenu.svelte importava; C6)
import "../components/context/aliancaMenusEditar"
import { cargaDoDropNoCulto, marcadoDoArrasto } from "./aliancaGaveta"
import { juntarFotosPeloGancho as juntarFotos } from "./aliancaMarcadosNoBloco"
import { colarNoRoteiro } from "./aliancaColarRoteiro"
import { showNovoNoRoteiro } from "./aliancaShowNovoNoBloco"
import { resolverReferencia as resolverReferenciaBiblica } from "./aliancaBibliaLivrosLogica"
import { apagarDoDiscoSeGravado, regravarSeGravado } from "./aliancaGravarShow"
import { ajusteProprio, alvosDoMenu, moverArrastados } from "./aliancaPastasMidia"
import { aplicarNosStores } from "./aliancaPastasMidiaEstado"
import { registrarGanchos, type Ganchos } from "./aliancaGanchos"
import { registrarRemocaoDeMusicasSirvo } from "./aliancaSirvoDispensar"
import { copiaSemSirvo } from "./aliancaSirvoMontagem"
import { cabecalhoTrancado, naoSaiDoProjeto } from "./aliancaSirvoProjeto"
import { registrarTirados } from "./aliancaTirados"

export function registrarGanchosDaPrincipal(): void {
    // `Ganchos` inteiro (nao Partial): o compilador reprova gancho declarado e nao registrado
    const todos: Ganchos = {
        // C3: Sirvo e roteiro
        naoSaiDoProjeto,
        cabecalhoTrancado,
        registrarRemocaoDeMusicasSirvo,
        registrarTirados,
        copiaSemSirvo,
        marcarConferidoSeFicar,
        // C4: biblioteca, gaveta e menus
        itensDoMenuAlianca,
        tagsDeMidiaDoMenu,
        mostrarMandarSoNoMenu,
        acaoDoMenuAlianca,
        juntarFotos,
        marcadoDoArrasto,
        cargaDoDropNoCulto,
        moverArrastados,
        ajusteProprio,
        alvosDoMenu,
        aplicarNosStores,
        apagarDoDiscoSeGravado,
        regravarSeGravado,
        // C5: atalhos de teclado
        dividirAbertoAgora,
        listaDaGavetaAberta,
        fecharDividirOuLista,
        abaEscondidaNaContagem,
        // C6: tesoura do Preparar e nome de musica
        cortarNoCursor,
        guardarRetrato,
        cancelarEdicao,
        cortarAoMeio,
        juntarSelecao,
        chaveDeMusica,
        // leva J: Ctrl+V e Ctrl+D no roteiro
        colarNoRoteiro,
        // leva K (B1): show novo pergunta o bloco
        showNovoNoRoteiro,
        // leva K (A2): referencia biblica de fora
        resolverReferenciaBiblica
    }
    registrarGanchos(todos)
}
