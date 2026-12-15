// AliancaShow (riscos do fechar, A2; decisao do André): o Windows desligando/reiniciando/saindo, ou o Restart Manager (close-app), com o
// app aberto. Segura so enquanto grava; depois FECHA SEMPRE (mesmo com falha), para o Windows seguir sozinho. Sem nuvem nesse fechar.
import { app } from "electron"
import { getMainWindow, isWindows } from ".."
import { decidirFimDeSessao, TETO_FIM_DE_SESSAO_MS } from "./aliancaFimDeSessaoLogica"
import { exitApp, saveAndClose } from "./close"
import { marcarFechar, vaiSairDeVez } from "./aliancaMigalhas"

let jaPediu = false
/** B6: a janela que ja tem os ouvintes (o LOADED pode chegar de novo com reload do renderer: nunca liga duas vezes) */
let janelaLigada: unknown = null
function pedirFechar(origem: string) {
    if (jaPediu) return
    jaPediu = true
    marcarFechar("sistema:" + origem)
    saveAndClose() // Main.CLOSE com true: o front grava tudo e fecha sempre (save.ts, fechar do sistema)
    setTimeout(() => {
        console.error("[fim-de-sessao] o app nao fechou em " + TETO_FIM_DE_SESSAO_MS / 1000 + " s (" + origem + "); fecho assim mesmo")
        exitApp()
        setTimeout(() => {
            vaiSairDeVez("fim-de-sessao app.exit")
            app.exit(0)
        }, 5000)
    }, TETO_FIM_DE_SESSAO_MS)
}
export function ligarFimDeSessao() {
    const w = getMainWindow()
    if (!w || !isWindows || w === janelaLigada) return
    janelaLigada = w
    w.on("query-session-end", (e) => {
        const motivos = e.reasons || []
        const d = decidirFimDeSessao(jaPediu, motivos)
        console.info("[fim-de-sessao] o Windows quer encerrar (" + (motivos.join(",") || "shutdown") + "): bloquear=" + d.bloquear)
        if (d.pedirFechar) pedirFechar("query-session-end")
        if (d.bloquear) e.preventDefault()
    })
    w.on("session-end", (e) => {
        console.warn("[fim-de-sessao] o Windows vai encerrar agora (" + (e.reasons || []).join(",") + "); fechar ja pedido: " + jaPediu)
        pedirFechar("session-end") // ultima chance, sem garantia de tempo
    })
}
/** so testes */
export function _zerarFimDeSessao() {
    jaPediu = false
    janelaLigada = null
}
