// AliancaShow (revisao 27/nov, "aprovo dados-atomicos"): o processo principal manda ToMain.SHOW2 quando nao consegue gravar uma musica
// (disco cheio, sem permissao) ou quando recusa sobrescrever um arquivo que ja guarda OUTRA musica (shows.ts saveShowFile). O FreeShow nao
// tinha quem ouvisse esse canal: a gravacao falhava calada. Aqui ele vira ERRO fixo na linha de avisos do pe.
// So a janela principal liga (AliancaTela); o IPC/responsesMain.ts e do fecho e fica como esta.
import { get } from "svelte/store"
import { ToMain } from "../../types/IPC/ToMain"
import { destroyMain, receiveToMain } from "../IPC/main"
import { shows } from "../stores"
import { avisar } from "./aliancaAvisos"
import { textoDaGravacao } from "./aliancaGravacaoAvisosLogica"

export function ligarGravacaoNosAvisos(): () => void {
    const ouvinte = receiveToMain(ToMain.SHOW2, (dados) => {
        // o SHOW2 "no_write" tambem vem da gravacao da Biblia (save.ts) e da nuvem (drive.ts): id fora de `shows` = arquivo de dados
        const show = get(shows)[dados?.id]
        avisar(textoDaGravacao(dados?.error, show?.name || "", !show), "erro", "gravar-musica:" + (dados?.id || ""), { soma: false, unicoNoHistorico: true })
    })
    return () => destroyMain(ouvinte)
}
