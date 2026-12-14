<script context="module" lang="ts">
    // Leva I1: a "fonte ao vivo" de UMA janela (principal, saida, retorno). Camera NDI (item do slide e fundo) e janela de programa (item).
    // Protocolo no canal NDI (processo principal: src/electron/ndi/talk.ts e aliancaFontesNdi.ts). Tudo vai por window.api.send direto,
    // nunca pelo send() de request.ts: o quadro e a confirmacao nao passam pelo gravador da Prova do Culto.
    // - `pagina`: uma por carga da janela. O principal recusa token de pagina velha.
    // - token: um por componente montado. A janela quem diz e o processo principal (e.sender), nunca a tela: soltar aqui nao tira nada
    //   de outra janela (o B1: a miniatura da principal desmontando tirava o Painel LED e o telao congelava).
    // - um ouvinte por janela. O quadro chega UMA vez por janela e e desenhado na hora (putImageData sincrono, sem requestAnimationFrame:
    //   NDI-FullScreen e NDI-Alpha sao janelas escondidas) em todos os canvases daquela chave; a confirmacao (seq) vai logo depois.
    // - 2 s sem quadro: o canvas e limpo (fica transparente, aparece o que esta atras). O aviso vai so a cabine, nunca texto no telao.
    // - troca de slide com a mesma fonte (revisao M6): o ultimo quadro da chave fica 2 s depois do ultimo canvas sair e e desenhado no
    //   canvas novo na hora; a captura de janela fica 2 s viva sem dono e a resolucao recente (5 s) e reusada: sem buraco no telao.
    import { NDI } from "../../../../types/Channels"
    import { falhaAlta } from "../../../utils/aliancaFalha"

    const SEGURA_MS = 2000
    const pagina = `${typeof performance !== "undefined" ? performance.timeOrigin : Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    let ultimoToken = 0
    const novoToken = () => pagina + ":" + ++ultimoToken

    type Alvo = { canvases: Set<HTMLCanvasElement>; ultimo: number; limpo: boolean; img: ImageData | null; vazioDesde: number | null }
    const porChave = new Map<string, Alvo>()
    const respostas = new Map<string, (r: any) => void>()
    let escutando = false
    const qps: Record<string, number> = {}
    const contagem: Record<string, number> = {}

    function mandar(channel: string, data: any) {
        try {
            ;(window as any).api.send(NDI, { channel, data })
        } catch (err) {
            falhaAlta("fonte-ao-vivo-envio " + channel, err)
        }
    }

    /** a chave igual a do processo principal (aliancaFontesLogica.chaveDaFonte): fica aqui para nao trazer arquivo novo ao fecho */
    function chaveDe(f: any): string {
        if (f?.tipo === "janela") return "janela:" + (f.janela || "")
        if (f?.nome) return "nome:" + f.nome
        return "end:" + (f?.endereco || "")
    }

    function escutar() {
        if (escutando) return
        const api = (window as any).api
        if (!api?.receive) return falhaAlta("fonte-ao-vivo-sem-api", "window.api.receive ausente: a camera ao vivo nao chega a esta janela")
        escutando = true
        api.receive(NDI, receber, "alianca-fonte-" + pagina)
        setInterval(segurar, 500)
        if (import.meta.env.DEV) {
            ;(window as any).__ndiQps = qps
            setInterval(() => {
                Object.keys(contagem).forEach((k) => {
                    qps[k] = contagem[k]
                    contagem[k] = 0
                })
            }, 1000)
        }
    }

    function receber(msg: any) {
        if (msg?.channel === "ALIANCA_QUADRO") return desenhar(msg.data)
        if (msg?.channel !== "ALIANCA_JANELA_RESOLVER") return
        let r: any
        try {
            r = JSON.parse(msg.data)
        } catch (err) {
            return falhaAlta("fonte-ao-vivo-resposta", err)
        }
        respostas.get(r?.token)?.(r)
    }

    function desenhar(d: any) {
        const chave = d?.chave
        try {
            const alvo = porChave.get(chave)
            if (!alvo || !alvo.canvases.size) return
            const { xres, yres, data } = d
            if (!data || data.length !== xres * yres * 4) throw new Error(`quadro com tamanho errado (${xres}x${yres}, ${data?.length} bytes)`)
            const img = new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), xres, yres)
            alvo.canvases.forEach((c) => {
                if (c.width !== xres || c.height !== yres) {
                    c.width = xres
                    c.height = yres
                }
                c.getContext("2d")?.putImageData(img, 0, 0)
            })
            alvo.ultimo = Date.now()
            alvo.limpo = false
            alvo.img = img
            if (import.meta.env.DEV) contagem[chave] = (contagem[chave] || 0) + 1
        } catch (err) {
            falhaAlta("fonte-ao-vivo-desenho", err)
        } finally {
            mandar("ALIANCA_QUADRO_OK", { pagina, chave, seq: d?.seq })
        }
    }

    function segurar() {
        const agora = Date.now()
        porChave.forEach((alvo, chave) => {
            if (alvo.vazioDesde !== null && agora - alvo.vazioDesde >= SEGURA_MS) {
                porChave.delete(chave)
                return
            }
            if (alvo.limpo || agora - alvo.ultimo < SEGURA_MS) return
            alvo.canvases.forEach((c) => c.getContext("2d")?.clearRect(0, 0, c.width, c.height))
            alvo.limpo = true
            alvo.img = null
        })
    }

    function registrar(chave: string, canvas: HTMLCanvasElement) {
        let alvo = porChave.get(chave)
        if (!alvo) {
            alvo = { canvases: new Set(), ultimo: Date.now(), limpo: true, img: null, vazioDesde: null }
            porChave.set(chave, alvo)
        }
        alvo.vazioDesde = null
        alvo.canvases.add(canvas)
        // a mesma fonte no slide anterior: o ultimo quadro ja aparece (o proximo chega em ate 1/30 s)
        if (alvo.img && !alvo.limpo) {
            canvas.width = alvo.img.width
            canvas.height = alvo.img.height
            canvas.getContext("2d")?.putImageData(alvo.img, 0, 0)
        }
    }

    function desregistrar(chave: string, canvas: HTMLCanvasElement | undefined) {
        const alvo = porChave.get(chave)
        if (!alvo || !canvas) return
        alvo.canvases.delete(canvas)
        if (!alvo.canvases.size) alvo.vazioDesde = Date.now()
    }

    // a resolucao recente (M6): o slide seguinte com a mesma janela nao paga o getSources de novo. So a que achou a janela
    const resolucoes = new Map<string, { r: any; em: number }>()
    const RESOLUCAO_MS = 5000
    function pedirResolucao(token: string, janela: any, reusar = false): Promise<any> {
        const k = JSON.stringify([janela?.name || "", janela?.fonteId || "", janela?.icone || ""])
        const recente = resolucoes.get(k)
        if (reusar && recente && Date.now() - recente.em < RESOLUCAO_MS && streamVivo(recente.r.fonteId)) return Promise.resolve({ ...recente.r, token })
        return new Promise<any>((resolve) => {
            const prazo = setTimeout(() => {
                respostas.delete(token)
                resolve({ token, fonteId: null, motivo: "sem_resposta" })
            }, 8000)
            respostas.set(token, (r) => {
                clearTimeout(prazo)
                respostas.delete(token)
                resolve(r)
            })
            mandar("ALIANCA_JANELA_RESOLVER", { pagina, token, janela })
        }).then((r) => {
            if (r?.fonteId) resolucoes.set(k, { r, em: Date.now() })
            else resolucoes.delete(k)
            return r
        })
    }

    // a mesma janela de programa na mesma janela do app divide UM stream (contagem)
    const streams = new Map<string, { stream: Promise<MediaStream>; n: number; parar: ReturnType<typeof setTimeout> | null; s: MediaStream | null }>()
    /** o stream da janela existe e nao terminou (BAIXO-1 da revisao B: a janela pode fechar nos 2 s sem dono, sem ninguem ouvindo o ended) */
    function streamVivo(fonteId: string): boolean {
        const atual = streams.get(fonteId)
        if (!atual) return false
        return !atual.s || atual.s.getVideoTracks()[0]?.readyState === "live"
    }
    function pegarStream(fonteId: string, maxFrameRate: number): Promise<MediaStream> {
        if (streams.has(fonteId) && !streamVivo(fonteId)) esquecerStream(fonteId)
        const atual = streams.get(fonteId)
        if (atual) {
            atual.n++
            if (atual.parar) clearTimeout(atual.parar)
            atual.parar = null
            return atual.stream
        }
        const constraints: any = { audio: false, video: { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: fonteId, maxWidth: 1920, maxHeight: 1080, maxFrameRate } } }
        const stream = navigator.mediaDevices.getUserMedia(constraints)
        const novo = { stream, n: 1, parar: null, s: null as MediaStream | null }
        streams.set(fonteId, novo)
        stream.then(
            (s) => (novo.s = s),
            () => streams.get(fonteId) === novo && streams.delete(fonteId)
        )
        return stream
    }
    function soltarStream(fonteId: string) {
        const atual = streams.get(fonteId)
        if (!atual) return
        atual.n--
        if (atual.n > 0 || atual.parar) return
        // M6: 2 s sem dono antes de parar (o slide seguinte com a mesma janela pega o mesmo stream)
        atual.parar = setTimeout(() => {
            if (streams.get(fonteId) !== atual || atual.n > 0) return
            streams.delete(fonteId)
            atual.stream.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {})
        }, SEGURA_MS)
    }
    /** um stream que terminou (janela fechada) sai do mapa: a proxima resolucao abre outro */
    function esquecerStream(fonteId: string) {
        const atual = streams.get(fonteId)
        if (atual?.parar) clearTimeout(atual.parar)
        streams.delete(fonteId)
    }
</script>

<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { currentWindow, outputs } from "../../../stores"
    import { findMatchingOut } from "../../helpers/output"
    import Card from "../Card.svelte"
    import SelectElem from "../../system/SelectElem.svelte"

    interface Screen {
        id: string
        name: string
    }
    export let screen: Screen = { id: "", name: "" }
    export let background = false
    export let mirror = false
    /** item do slide (leva I1): o `device` do item, {tipo: "ndi", name} ou {tipo: "janela", name, fonteId, icone} */
    export let fonte: any = null
    /** estilo do item (encaixe, filtro, recorte): o mesmo do Cam */
    export let estilo = ""
    /** a vista grande de um "show" NDI na principal (Show.svelte, revisao B8): todo quadro, como antes da leva I1 (as miniaturas ficam a 2) */
    export let vistaGrande = false

    const token = novoToken()
    const ehJanela = fonte?.tipo === "janela"
    // B4: fonte sem nome nem endereco quebra alto e nao assina (antes: chave "end:" vazia e item vazio em silencio)
    const semIdentidade = (!!fonte && !fonte.name) || (!fonte && background && !screen?.id)
    if (semIdentidade) falhaAlta("fonte-ao-vivo-sem-identidade", "fonte ao vivo sem nome nem endereco: " + JSON.stringify(fonte || screen))
    const aoVivo = (!!fonte || background) && !semIdentidade
    // o que o processo principal precisa para achar a fonte. Item NDI: so o NOME (o SDK acha o endereco). Fundo: o endereco, como sempre
    const fonteMsg = fonte ? (ehJanela ? { tipo: "janela", janela: fonte.name } : { tipo: "ndi", nome: fonte.name }) : { endereco: screen.id }
    const chave = chaveDe(fonteMsg)
    // teto de qps (desenho 2d): saida = o da fonte (0); retorno "saida atual" (mirror na saida) = 10; principal: miniaturas de fundo
    // (MediaLoader, projeto) = 2, previa do ar e editor = 10; vista grande do show NDI = todo quadro (0)
    const naSaida = $currentWindow === "output"
    const teto = naSaida ? (mirror ? 10 : 0) : vistaGrande ? 0 : background && !mirror && !fonte ? 2 : 10

    let canvas: HTMLCanvasElement | undefined
    let video: HTMLVideoElement | undefined
    let destruido = false

    onMount(() => {
        if (!aoVivo) return
        escutar()
        if (!ehJanela && canvas) registrar(chave, canvas)
        mandar("ALIANCA_FONTE_ASSINAR", { pagina, token, fonte: fonteMsg, teto })
        if (ehJanela) resolver(true)
    })

    onDestroy(() => {
        destruido = true
        if (!aoVivo) return
        if (!ehJanela) desregistrar(chave, canvas)
        else desligarJanela()
        mandar("ALIANCA_FONTE_SOLTAR", { pagina, token })
    })

    // ----- janela de programa -----
    let fonteId: string | null = null
    let track: MediaStreamTrack | null = null
    let timerResolver: ReturnType<typeof setTimeout> | null = null
    let timerSegura: ReturnType<typeof setTimeout> | null = null
    let escondido = false

    function local(estado: string, motivo = "") {
        mandar("ALIANCA_FONTE_ESTADO_LOCAL", { pagina, token, estado, motivo })
    }

    function agendarResolver(ms = 3000) {
        if (destruido) return
        if (timerResolver) clearTimeout(timerResolver)
        timerResolver = setTimeout(resolver, ms)
    }

    async function resolver(reusar = false) {
        timerResolver = null
        if (destruido) return
        const r = await pedirResolucao(token, { name: fonte?.name, fonteId: fonte?.fonteId, icone: fonte?.icone }, reusar)
        if (destruido) return
        if (!r?.fonteId) {
            // G1: a janela reaberta (hwnd novo) NAO vai ao ar sozinha; a cabine mostra o botao e o clique grava o fonteId novo no item
            if (r?.motivo === "reabriu") local("reabriu", JSON.stringify(r.candidato || null))
            else local(r?.motivo === "nossa" ? "propria" : r?.motivo === "ambigua" ? "ambigua" : "nao_encontrada")
            return agendarResolver()
        }
        ligar(r.fonteId)
    }

    async function ligar(id: string) {
        try {
            const s = await pegarStream(id, naSaida ? 30 : 10)
            if (destruido) return soltarStream(id)
            fonteId = id
            track = s.getVideoTracks()[0] || null
            if (!track || track.readyState === "ended") {
                // a janela fechou entre a resolucao e a captura (ou nos 2 s sem dono): e "fechada", nao defeito (BAIXO-1)
                esquecerStream(id)
                soltarStream(id)
                track = null
                fonteId = null
                local("fechada")
                return agendarResolver(1000)
            }
            track.addEventListener("ended", aoFechar)
            track.addEventListener("mute", aoMutarEvento)
            track.addEventListener("unmute", aoDesmutar)
            if (timerSegura) clearTimeout(timerSegura)
            escondido = false
            if (video) {
                video.srcObject = s
                await video.play()
            }
            local("ok")
            if (track.muted) aoMutar()
        } catch (err: any) {
            if (destruido) return
            falhaAlta("fonte-ao-vivo-janela " + (fonte?.name || ""), err)
            local("negada", `${err?.name || "Erro"}: ${err?.message || err}`)
            desligarJanela()
            agendarResolver()
        }
    }

    function desligarJanela() {
        if (timerResolver) clearTimeout(timerResolver)
        timerResolver = null
        if (track) {
            track.removeEventListener("ended", aoFechar)
            track.removeEventListener("mute", aoMutarEvento)
            track.removeEventListener("unmute", aoDesmutar)
        }
        track = null
        if (video) video.srcObject = null
        if (fonteId) soltarStream(fonteId)
        fonteId = null
    }

    // fechada: segura a ultima imagem 2 s, limpa, e procura de novo a cada 3 s (so a MESMA janela volta sozinha; a reaberta pede o clique)
    function aoFechar() {
        conferindoMudo++
        escondido = false
        if (fonteId) esquecerStream(fonteId)
        local("fechada")
        if (timerSegura) clearTimeout(timerSegura)
        timerSegura = setTimeout(() => {
            desligarJanela()
            agendarResolver(1000)
        }, SEGURA_MS)
    }
    // minimizada? O `mute` NAO basta (revisao M5, medido 14/dez): o Electron 37 dispara `mute` ao minimizar, mas tambem numa janela
    // PARADA (Paint sem cursor: mute em ~5 s, 0 quadros por 60 s, o <video> segue com a ultima imagem). Quem decide e a lista do
    // desktopCapturer: minimizada SAI da lista; parada continua nela (pela regra 1, o mesmo fonteId). Mudo: confere em 2 s, depois a cada 10 s.
    // Custo (MEDIO-2 da revisao B): cada getSources trava o processo principal ~60 ms. So as SAIDAS conferem (o estado e o aviso vem so
    // delas, B3; a principal segue com a ultima imagem); a lista e dividida no principal por 1,5 s; depois do 1o "ainda listada", 10 s.
    const MUDO_DE_NOVO_MS = 10_000
    let conferindoMudo = 0
    function aoMutar(espera = SEGURA_MS) {
        if (!naSaida) return
        if (timerSegura) clearTimeout(timerSegura)
        const id = fonteId
        const vez = ++conferindoMudo
        timerSegura = setTimeout(async () => {
            if (!track?.muted || destruido || fonteId !== id) return
            const r = await pedirResolucao(token + ":mudo", { name: fonte?.name, fonteId: id, icone: fonte?.icone })
            if (vez !== conferindoMudo || !track?.muted || destruido || fonteId !== id) return
            const listada = r?.fonteId === id
            escondido = !listada
            local(listada ? "ok" : "minimizada")
            // minimizada volta pelo `unmute`; parada continua no ar: os dois so conferem de novo em 10 s
            aoMutar(MUDO_DE_NOVO_MS)
        }, espera)
    }
    const aoMutarEvento = () => aoMutar()
    function aoDesmutar() {
        conferindoMudo++
        if (timerSegura) clearTimeout(timerSegura)
        escondido = false
        local("ok")
    }
</script>

{#if fonte}
    {#if ehJanela}
        <video bind:this={video} style={estilo} class:escondido muted>
            <track kind="captions" />
        </video>
    {:else}
        <canvas bind:this={canvas} style={estilo} />
    {/if}
{:else if background}
    <canvas bind:this={canvas} />
{:else}
    <!-- gaveta NDI (leva I1): so o nome, sem miniatura ao vivo. Cada fonte assinada abre um receptor NDI cheio que vive ate o app fechar
         (o grandiose nao fecha receptor): miniatura de todas as cameras da rede deixaria todas conectadas para sempre -->
    <Card outlineColor={findMatchingOut(screen.id, $outputs)} active={findMatchingOut(screen.id, $outputs) !== null} on:click title={screen.name} label={screen.name} loaded icon="ndi" white showPlayOnHover>
        <SelectElem style="display: flex;" id="ndi" data={{ id: screen.id, type: "ndi", name: screen.name }} draggable>
            <div class="semPrevia" />
        </SelectElem>
    </Card>
{/if}

<style>
    canvas,
    video {
        width: 100%;
        height: 100%;
        /* aspect-ratio: 1920/1080; */

        object-fit: contain;
    }

    video.escondido {
        visibility: hidden;
    }

    .semPrevia {
        width: 100%;
        aspect-ratio: 16/9;
    }
</style>
