// Leva K: recarregar a tela sem apagar o telao. O canal OUTPUT de verdade e um EventEmitter (o ipcMain falso) com o ouvinte do index.ts
// (OutputHelper.receiveOutput) ja ligado, como no app. Prova: retrato, barreira so para a tela principal, PEDIR/PRONTA/LIBERAR, e o caminho alto
// quando nao ha barreira.
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ recebidas: [] as any[], saidas: [] as any[], resposta: 1, caixas: [] as any[] }))
vi.mock("electron", async () => {
    const { EventEmitter } = await import("node:events")
    return {
        ipcMain: new EventEmitter(),
        dialog: {
            showMessageBox: async (...a: any[]) => {
                m.caixas.push(a.at(-1))
                return { response: m.resposta }
            }
        }
    }
})
vi.mock("../output/OutputHelper", () => ({
    OutputHelper: {
        receiveOutput: (_e: any, msg: any) => m.recebidas.push(msg),
        getAllOutputs: () => m.saidas
    }
}))

const tela = { id: 3 }
const saida = { id: 9 }
function principal(url = "http://localhost:3000/") {
    const enviados: any[] = []
    return {
        isDestroyed: () => false,
        webContents: { id: 3, getURL: () => url, reload: vi.fn(), loadURL: vi.fn(async () => {}), send: (c: string, d: any) => enviados.push([c, d]) },
        enviados
    }
}
const evento = (sender: any) => ({ sender: { ...sender, send: (c: string, d: any) => (sender.enviados ? sender.enviados.push([c, d]) : null) } })

async function preparar(comOuvinte = true) {
    vi.resetModules()
    m.recebidas = []
    m.caixas = []
    m.resposta = 1
    m.saidas = [{ id: "default", window: { isDestroyed: () => false, isVisible: () => true, webContents: { isCrashed: () => false } } }]
    const electron: any = await import("electron")
    electron.ipcMain.removeAllListeners()
    const { OutputHelper } = await import("../output/OutputHelper")
    if (comOuvinte) electron.ipcMain.on("OUTPUT", (OutputHelper as any).receiveOutput)
    const mod = await import("./aliancaRecargaTela")
    const win = principal()
    const registros: any[] = []
    const temBarreira = mod.ligarRecargaDaTela({ principal: () => win as any, registrar: (ev, d) => registros.push([ev, d]) })
    return { electron, mod, win, registros, temBarreira }
}

beforeEach(() => vi.useRealTimers())

describe("recarga da tela sem apagar o telao", () => {
    it("o embrulho troca o ouvinte do OUTPUT (um so), repassa tudo e guarda o retrato da tela", async () => {
        const a = await preparar()
        expect(a.temBarreira).toBe(true)
        expect(a.electron.ipcMain.listenerCount("OUTPUT")).toBe(1)
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: { out: { slide: { id: "s1" } } } } })
        a.electron.ipcMain.emit("OUTPUT", evento(saida), { channel: "OUTPUTS", data: { outra: {} } })
        expect(m.recebidas.map((x) => x.channel)).toEqual(["OUTPUTS", "OUTPUTS"])
        expect(a.mod.estadoDaRecarga().retrato).toEqual({ default: { out: { slide: { id: "s1" } } } })
    })

    it("recarregar: barreira so para a tela principal; PEDIR devolve o retrato e quem esta no ar; PRONTA solta", async () => {
        const a = await preparar()
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: { out: { slide: { id: "s1" } } } } })
        m.recebidas = []
        expect(a.mod.recarregarSemApagarOTelao(a.win as any)).toEqual({ ok: true })
        expect(a.win.webContents.loadURL).toHaveBeenCalledWith("http://localhost:3000/#alianca-recarga")
        expect(a.win.webContents.reload).not.toHaveBeenCalled()
        // a partida da tela nova (lojas vazias, CREATE) nao chega as saidas; o que vem das saidas passa
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "SHOWS", data: {} })
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: {} } })
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "CREATE", data: { id: "default" } })
        a.electron.ipcMain.emit("OUTPUT", evento(saida), { channel: "REQUEST_DATA_MAIN" })
        expect(m.recebidas.map((x) => x.channel)).toEqual(["REQUEST_DATA_MAIN"])
        expect(a.mod.estadoDaRecarga().retrato).toEqual({ default: { out: { slide: { id: "s1" } } } }) // o vazio da partida nao virou retrato
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PEDIR", evento({ ...tela, enviados: a.win.enviados }))
        expect(a.win.enviados[0]).toEqual(["ALIANCA_RECARGA_DADOS", { ok: true, outputs: { default: { out: { slide: { id: "s1" } } } }, estados: [{ id: "default", active: true }], reenviarTudo: true }])
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PRONTA", evento(tela), { ok: true })
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: { out: { slide: { id: "s1" } } } } })
        expect(m.recebidas.map((x) => x.channel)).toEqual(["REQUEST_DATA_MAIN", "OUTPUTS"])
        expect(a.registros.map((r) => r[0])).toEqual(["recarga-pedido", "recarga-barreira-solta"])
        expect(a.registros[1][1]).toMatchObject({ barradas: 3 })
    })

    it("a tela nao reconectou: a barreira FICA (o telao nao apaga) ate o operador pedir Retomar o telao", async () => {
        const a = await preparar()
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: {} } })
        a.mod.recarregarSemApagarOTelao(a.win as any)
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PRONTA", evento(tela), { ok: false, motivo: "não carreguei o show" })
        expect(a.mod.estadoDaRecarga().barreira).toBe(true)
        expect(a.registros.at(-1)).toEqual(["recarga-sem-reconectar", { motivo: "não carreguei o show", barradas: 0 }])
        a.electron.ipcMain.emit("ALIANCA_RECARGA_LIBERAR", evento(saida)) // so a tela principal libera
        expect(a.mod.estadoDaRecarga().barreira).toBe(true)
        a.electron.ipcMain.emit("ALIANCA_RECARGA_LIBERAR", evento(tela))
        expect(a.mod.estadoDaRecarga().barreira).toBe(false)
    })

    it("sem retrato (a tela nunca mandou OUTPUTS): PEDIR responde ok:false com o motivo", async () => {
        const a = await preparar()
        a.mod.recarregarSemApagarOTelao(a.win as any)
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PEDIR", evento({ ...tela, enviados: a.win.enviados }))
        expect(a.win.enviados[0][1]).toMatchObject({ ok: false })
        expect(a.win.enviados[0][1].motivo).toMatch(/retrato/)
    })

    it("PEDIR fora de uma recarga: ok:false (nunca manda um retrato velho a uma tela que fez a partida normal)", async () => {
        const a = await preparar()
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: {} } })
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PEDIR", evento({ ...tela, enviados: a.win.enviados }))
        expect(a.win.enviados[0][1]).toEqual({ ok: false, motivo: "não há recarga em curso" })
    })

    it("sem o ouvinte do OUTPUT: registra, recarrega como antes e devolve o motivo (quem chama avisa alto)", async () => {
        const a = await preparar(false)
        expect(a.temBarreira).toBe(false)
        expect(a.registros[0]).toEqual(["recarga-sem-barreira", { motivo: "o ouvinte do canal OUTPUT nao foi achado" }])
        const r = a.mod.recarregarSemApagarOTelao(a.win as any)
        expect(r.ok).toBe(false)
        expect(a.win.webContents.reload).toHaveBeenCalled()
        expect(a.win.webContents.loadURL).not.toHaveBeenCalled()
    })

    it("sem PRONTA nenhum em 30 s (a tela nao montou o gancho): registra e abre a caixa nativa; Deixar mantem, Retomar solta", async () => {
        vi.useFakeTimers()
        const a = await preparar()
        a.mod.recarregarSemApagarOTelao(a.win as any)
        await vi.advanceTimersByTimeAsync(30_000)
        expect(a.registros.find((r) => r[0] === "recarga-sem-resposta")?.[1]).toMatchObject({ respondeu: false })
        expect(m.caixas).toHaveLength(1)
        expect(m.caixas[0]).toMatchObject({ message: "O telão não está recebendo desta tela.", buttons: ["Retomar o telão", "Deixar como está"] })
        expect(a.registros.at(-1)).toEqual(["recarga-caixa", { resposta: "deixar", barreira: true }])
        expect(a.mod.estadoDaRecarga().barreira).toBe(true)
        // segunda recarga, agora o operador retoma pela caixa
        m.resposta = 0
        a.mod.recarregarSemApagarOTelao(a.win as any)
        await vi.advanceTimersByTimeAsync(30_000)
        expect(m.caixas).toHaveLength(2)
        expect(a.mod.estadoDaRecarga().barreira).toBe(false)
        expect(a.registros.at(-1)?.[0]).toBe("recarga-barreira-solta")
    })

    it("a tela respondeu que nao conseguiu: aos 30 s so registra (o aviso fixo da tela ja fala), sem caixa", async () => {
        vi.useFakeTimers()
        const a = await preparar()
        a.mod.recarregarSemApagarOTelao(a.win as any)
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PRONTA", evento(tela), { ok: false, motivo: "prazo" })
        await vi.advanceTimersByTimeAsync(30_000)
        expect(a.registros.find((r) => r[0] === "recarga-sem-resposta")?.[1]).toMatchObject({ respondeu: true })
        expect(m.caixas).toHaveLength(0)
    })

    it("estado das saidas: invisible (so captura/NDI) e monitor desconectado (ligada) preservados", async () => {
        const a = await preparar()
        m.saidas = [
            { id: "ndi", invisible: true, window: { isDestroyed: () => false, isVisible: () => false, webContents: { isCrashed: () => false } } },
            { id: "default", window: { isDestroyed: () => false, isVisible: () => true, webContents: { isCrashed: () => false } } }
        ]
        a.electron.ipcMain.emit("OUTPUT", evento(tela), { channel: "OUTPUTS", data: { default: {}, ndi: { invisible: true } } })
        a.mod.recarregarSemApagarOTelao(a.win as any)
        a.electron.ipcMain.emit("ALIANCA_RECARGA_PEDIR", evento({ ...tela, enviados: a.win.enviados }))
        expect(a.win.enviados[0][1].estados).toEqual([
            { id: "ndi", active: "invisible" },
            { id: "default", active: true }
        ])
        expect(a.win.enviados[0][1].reenviarTudo).toBe(false)
    })
})
