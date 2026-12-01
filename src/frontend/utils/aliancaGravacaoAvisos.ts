// AliancaShow (revisao 27/nov, "aprovo dados-atomicos"): o processo principal manda ToMain.SHOW2 quando nao consegue gravar uma musica
// (disco cheio, sem permissao) ou quando recusa sobrescrever um arquivo que ja guarda OUTRA musica (shows.ts saveShowFile). O FreeShow nao
// tinha quem ouvisse esse canal: a gravacao falhava calada. Aqui ele vira ERRO fixo na linha de avisos do pe.
// So a janela principal liga (AliancaTela); o IPC/responsesMain.ts e do fecho e fica como esta.
// Leva B (configuracoes perdidas): este e o "ligar da gravacao" que so a janela principal chama, entao o salvar logo, o vigia do save
// travado e a espera do fechar ligam aqui (nenhum arquivo vigiado muda para liga-los).
import { get } from "svelte/store"
import { ToMain } from "../../types/IPC/ToMain"
import { destroyMain, receiveToMain } from "../IPC/main"
import { saved, shows } from "../stores"
import { avisar } from "./aliancaAvisos"
import { textoDaGravacao } from "./aliancaGravacaoAvisosLogica"
import { ligarAvisoDoFechar, ligarSalvarLogo, vigiarSaveTravado } from "./aliancaSalvarLogo"

export function ligarGravacaoNosAvisos(): () => void {
    const ouvinte = receiveToMain(ToMain.SHOW2, (dados) => {
        // o SHOW2 "no_write" tambem vem da gravacao da Biblia (save.ts) e da nuvem (drive.ts): id fora de `shows` = arquivo de dados
        const show = get(shows)[dados?.id]
        avisar(textoDaGravacao(dados?.error, show?.name || "", !show), "erro", "gravar-musica:" + (dados?.id || ""), { soma: false, unicoNoHistorico: true })
        // leva B (I4): o que nao foi ao disco continua "nao salvo" (o X grava de novo em vez de sair calado). So `no_write`: com `outro_id`,
        // forcar outro save completo poderia gravar por cima da OUTRA musica (electron/data/save.ts grava showsCache por nome).
        // N4: falha da Biblia tambem cai aqui; nao prende o fechar (a Biblia nao entra em aliancaFalhas), so mostra "salvando" no autosave
        if (dados?.error === "no_write") saved.set(false)
    })
    // a configuracao vai ao disco ~3 s depois de mudar
    const pararSalvarLogo = ligarSalvarLogo()
    // A4: save completo sem resposta ha mais de 60 s volta "nao salvo"
    const pararVigia = vigiarSaveTravado()
    // N2: o X com save em voo mostra "Fechando..." durante a espera
    const pararFechar = ligarAvisoDoFechar()
    return () => {
        destroyMain(ouvinte)
        pararSalvarLogo()
        pararVigia()
        pararFechar()
    }
}
