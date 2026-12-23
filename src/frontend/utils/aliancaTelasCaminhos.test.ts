import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

// Leva J (14/dez), TELAS: guarda dos CAMINHOS. A regra da cabine vale no gesto que escolhe/move uma saida, recusando ANTES de gravar. Um caminho
// novo que mande UPDATE_BOUNDS, abra "Valores manuais", desenhe o mapa do FreeShow ou capture uma tela reprova aqui ate alguem conferir a
// cabine nele (e acrescentar a lista com o motivo).
const RAIZ = join(__dirname, "..", "..", "..")
const ler = (p: string) => readFileSync(join(RAIZ, p), "utf8").replace(/\r\n/g, "\n")

function arquivos(dir: string, saida: string[] = []): string[] {
    for (const n of readdirSync(dir)) {
        const p = join(dir, n)
        if (statSync(p).isDirectory()) arquivos(p, saida)
        else if (/\.(ts|svelte)$/.test(n) && !/\.test\.ts$/.test(n)) saida.push(p)
    }
    return saida
}
const FRONT = arquivos(join(RAIZ, "src", "frontend")).map((p) => relative(RAIZ, p).replace(/\\/g, "/"))
const quemTem = (re: RegExp) => FRONT.filter((f) => re.test(ler(f))).sort()

describe("leva J: caminhos que escolhem ou movem a janela de uma saida", () => {
    it("UPDATE_BOUNDS sai so destes, e todos recusam a cabine antes", () => {
        expect(quemTem(/"UPDATE_BOUNDS"/)).toEqual([
            "src/frontend/components/main/janelas/JanelaMonitor.svelte", // escolher(): recusaDaCabine antes de gravar
            "src/frontend/components/main/popups/ChangeOutputValues.svelte", // recusarCabine do popupData; sem ela, recusa alta
            "src/frontend/components/settings/AliancaMapaTelas.svelte", // podeMover (mesma recusaDaCabine)
            "src/frontend/components/settings/Screens.svelte" // prop recusar (a JanelaMonitor passa)
        ])
        expect(ler("src/frontend/components/main/janelas/JanelaMonitor.svelte")).toMatch(/recusa = recusaDaCabine\(saida, \{ monitorId: m\.id \}/)
        expect(ler("src/frontend/components/settings/AliancaMapaTelas.svelte")).toMatch(/TEXTO_CABINE_DESCONHECIDA/)
        expect(ler("src/frontend/components/settings/Screens.svelte")).toMatch(/recusado = \(recusar && \(await recusar\(e\.detail\)\)\) \|\| ""/)
    })

    it("'Valores manuais' (change_output_values) abre so destes; a JanelaMonitor poe a recusa no popupData", () => {
        expect(quemTem(/change_output_values/)).toEqual([
            "src/frontend/components/main/janelas/JanelaMonitor.svelte",
            "src/frontend/components/settings/Screens.svelte", // o Avancado: herda o popupData da JanelaMonitor
            "src/frontend/components/settings/tabs/Outputs.svelte", // so saidas invisible (NDI): a recusa nem e consultada
            "src/frontend/utils/popup.ts" // o registro
        ])
        expect(ler("src/frontend/components/main/janelas/JanelaMonitor.svelte")).toMatch(/popupData\.set\(\{ recusarCabine:/)
        const valores = ler("src/frontend/components/main/popups/ChangeOutputValues.svelte")
        expect(valores).toMatch(/falhaAlta\("valores-sem-recusa"/)
        expect(valores).not.toMatch(/recusarCabine\?\.\(/)
        // o unico botao de Outputs.svelte que abre o popup esta dentro do bloco das saidas so de rede
        const outputs = ler("src/frontend/components/settings/tabs/Outputs.svelte")
        const bloco = outputs.indexOf("{#if currentOutput.invisible && !currentOutput.blackmagic}")
        expect(bloco).toBeGreaterThan(-1)
        const abre = [...outputs.matchAll(/change_output_values/g)].map((m) => m.index!)
        expect(abre).toHaveLength(1)
        expect(abre[0]).toBeGreaterThan(bloco)
        expect(outputs.slice(bloco, abre[0])).not.toContain("{/if}")
    })

    it("o mapa do FreeShow (settings/Screens.svelte) so e desenhado pela JanelaMonitor, com a recusa; o ChooseScreen esta morto", () => {
        expect(quemTem(/import Screens from "\.\.\/\.\.\/settings\/Screens\.svelte"/)).toEqual(["src/frontend/components/main/janelas/JanelaMonitor.svelte", "src/frontend/components/main/popups/ChooseScreen.svelte"])
        expect(ler("src/frontend/components/main/janelas/JanelaMonitor.svelte")).toMatch(/<Screens activateOutput=\{ativar\} recusar=\{recusarTela\} \/>/)
        // choose_screen desenha a JanelaMonitor (NATIVAS da moldura), nunca o ChooseScreen
        expect(ler("src/frontend/components/main/Popup.svelte")).toMatch(/choose_screen: JanelaMonitor/)
    })

    it("abrir o popup nunca grava screen = cabine (o 'acha pelo retangulo' consulta a recusa)", () => {
        expect(ler("src/frontend/components/main/janelas/JanelaMonitor.svelte")).toMatch(/if \(m && !recusaDaCabine\(saida, \{ monitorId: m\.id \}, monitores, cabineId\)\) outputs\.update/)
        expect(ler("src/frontend/components/settings/Screens.svelte")).toMatch(/if \(recusar && \(await recusar\(match\)\)\) return/)
    })

    it("revisao B5: quem GRAVA `.screen` de uma saida no store (lista fechada)", () => {
        expect(quemTem(/\.screen\s*=[^=]/)).toEqual([
            "src/frontend/components/main/janelas/JanelaMonitor.svelte", // escolher() e o 'acha pelo retangulo': recusaDaCabine antes
            "src/frontend/components/settings/AliancaMapaTelas.svelte", // aplicar(): podeMover antes; Desfazer: recusaDaCabine (B4)
            "src/frontend/components/settings/Screens.svelte", // prop recusar (changeOutputScreen e casarPeloRetangulo)
            "src/frontend/components/show/ppt/ScreenCapture.svelte", // out.slide.screen: a janela do PowerPoint no slide, nao o monitor
            "src/frontend/utils/aliancaMonitorVigia.ts", // renumerar: G9, o numero novo do MESMO monitor (nunca a cabine: renumeracoes exclui)
            "src/frontend/utils/receivers.ts" // MOVE do processo principal (Alinhar: alinharNaCabine antes)
        ])
    })

    it("revisao B5: quem chama setBounds numa janela de saida no processo principal (lista fechada)", () => {
        const pasta = join(RAIZ, "src", "electron", "output")
        const quem = arquivos(pasta)
            .map((p) => relative(RAIZ, p).replace(/\\/g, "/"))
            .filter((f) => /setBounds\(/.test(ler(f)))
            .sort()
        expect(quem).toEqual([
            "src/electron/output/helpers/OutputBounds.ts", // updateBounds (UPDATE_BOUNDS: o gesto ja recusou) e alignWithScreens (alinharNaCabine)
            "src/electron/output/helpers/OutputIdentify.ts" // a janelinha do numero do monitor (Identificar), nao a saida
        ])
        // o arrasto recusado volta pelo `posicionar` (OutputBounds), nunca setBounds direto em aliancaMonitorSaida
        expect(ler("src/electron/output/aliancaMonitorSaida.ts")).not.toMatch(/setBounds\(/)
        expect(ler("src/electron/output/aliancaMonitorSaida.ts")).not.toMatch(/\.flashFrame\(/) // revisao G1
    })

    it("a cabine vem do processo principal: ninguem calcula pela window.screenX", () => {
        expect(quemTem(/window\.screenX/)).toEqual(["src/frontend/utils/aliancaCabine.ts"]) // so no comentario que proibe
    })

    it("OutputVisibility nao decide mais por amountCovered (cobrir a principal nunca esconde no toggle)", () => {
        const v = ler("src/electron/output/helpers/OutputVisibility.ts")
        const toggle = v.slice(v.indexOf("static toggleOutput("), v.indexOf("static resolveOutputBounds("))
        expect(toggle).not.toMatch(/amountCovered|windowNotCoveringMain|error\.display/)
        expect(toggle).toMatch(/aoAlternar\(output as any, state === true, \{ forcada: forcadaPeloOperador, partida: !!autoStartup \}\)/)
    })
})

describe("leva J: capturas de tela (a cabine como fonte vira espelho)", () => {
    it("chromeMediaSource desktop so nestes", () => {
        expect(quemTem(/chromeMediaSource: "desktop"/)).toEqual([
            "src/frontend/audio/routing/audioInputCapture.ts", // audio
            "src/frontend/components/drawer/live/Capture.svelte", // a gaveta de Telas/Janelas: a cabine vem marcada e e recusada em live/Screens.svelte
            "src/frontend/components/drawer/live/NDIStream.svelte", // NDI
            "src/frontend/components/output/Window.svelte", // janela de programa no slide (I1: sem as nossas)
            "src/frontend/utils/aliancaCaptura.ts" // previas das saidas (janela da saida, pelo id)
        ])
    })
    it("a gaveta de Telas recusa a cabine com aviso (clique, ▶ e Mostrar agora) e nao a captura ao vivo (revisao M4, B11)", () => {
        const t = ler("src/frontend/components/drawer/live/Screens.svelte")
        expect(t).toMatch(/if \(screen\.cabine\) return avisar\(TEXTO_CABINE/)
        const cabine = t.slice(t.indexOf("{#if screen.cabine}"), t.indexOf("{:else}"))
        // o ▶ ligado (o "Mostrar agora" clica nele): nunca `desligado: true`, que calava a recusa
        expect(cabine).not.toMatch(/desligado/)
        expect(cabine).toMatch(/on:click=\{\(\) => tocar\(screen\)\}/)
        // cartao parado: sem <Capture> (sem stream) e sem SelectElem (sem arrasto)
        expect(cabine).not.toMatch(/<Capture|SelectElem|draggable/)
        // a cabine lida de novo no clique (revisao B3)
        expect(t).toMatch(/await recusaAgora\(screen\)/)
    })
})
