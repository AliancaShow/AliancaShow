// Leva J (André 14/dez), fatia 2: "Pôr no culto…" das marcações da gaveta (Preparar). Antes eram "depois do item selecionado" ou "no fim do
// culto" (porNoCulto, aliancaGaveta, que fica sem chamador); agora o seletor "Adicionar em qual bloco?" pergunta o bloco e tudo entra no FIM
// dele, pela porta única (porNoBloco). Módulo livre: usa só o que aliancaGaveta já exporta.
//
// Entradas do histórico: a Bíblia vira show novo (uma entrada `SHOWS`, sem `replace`, `semLimpar`) e a entrada do projeto (UPDATE): 2 Ctrl+Z,
// como antes. O bloco é conferido ANTES de criar os shows da Bíblia (soConfere): se o roteiro mudou, nada é criado.
import { get } from "svelte/store"
import { uid } from "uid"
import type { Show } from "../../types/Show"
import { getScriptureShow } from "../components/drawer/bible/scripture"
import { history } from "../components/helpers/history"
import { removeExtension } from "../components/helpers/media"
import { activeProject, shows } from "../stores"
import { newToast } from "./common"
import { escolherBloco } from "./aliancaEscolherBloco"
import { ausentes, marcados, motivoSemCulto } from "./aliancaGaveta"
import { chaveDe, fotos, paraItensDoProjeto, remover, type Marcado } from "./aliancaGavetaLogica"
import { montarApresentacaoDeMidias } from "./aliancaApresentacao"
import { gravarNoDisco } from "./aliancaGravarShow"
import { porNoBloco, type RefDoRoteiro } from "./aliancaPortaRoteiro"
import { falhaAlta } from "./aliancaFalha"

export type ResumoNoBloco = {
    entraram: number
    pulados: number
    motivo?: string
}

const NADA: ResumoNoBloco = { entraram: 0, pulados: 0 }

/** as marcações (menos a Bíblia) como itens do roteiro */
function refsDe(lista: Marcado[]): RefDoRoteiro[] {
    return paraItensDoProjeto(lista, removeExtension).map((r: any) => ({
        id: r.id,
        type: r.type,
        name: r.name ?? (r.type === "show" ? get(shows)[r.id]?.name || "" : "")
    }))
}

export async function porMarcadosNoBloco(): Promise<ResumoNoBloco> {
    const motivo = motivoSemCulto()
    if (motivo) {
        newToast(`Não entrou no roteiro: ${motivo}`)
        return { ...NADA, motivo }
    }
    const lista = [...get(marcados)]
    if (!lista.length) return NADA
    const escolha = await escolherBloco({
        subtitulo: lista.length === 1 ? "1 item marcado" : `${lista.length} itens marcados`
    })
    if (!escolha) return NADA
    const projetoId = escolha.projetoId

    const sumidos = await ausentes(lista)
    const vai = lista.filter((m) => !sumidos.has(chaveDe(m)))

    // a Bíblia vira show (um versículo por slide, como o "＋ roteiro"); falha ao montar é ALTA e o item fica marcado
    const aCriar: { id: string; show: Show; chave: string }[] = []
    for (const m of vai.filter((x) => x.tipo === "scripture")) {
        try {
            const show = await getScriptureShow(m.dado, true)
            if (!show) {
                newToast("Um versículo marcado não montou: ele continua marcado.")
                continue
            }
            aCriar.push({ id: uid(), show, chave: chaveDe(m) })
        } catch (erro) {
            falhaAlta("marcados-no-bloco", erro)
        }
    }

    // o culto ou o bloco podem ter mudado enquanto a Bíblia montava: nada é criado, nada entra
    if (get(activeProject) !== projetoId || motivoSemCulto()) {
        newToast("Não entrou no roteiro: o culto aberto mudou")
        return {
            entraram: 0,
            pulados: lista.length,
            motivo: "o culto aberto mudou"
        }
    }
    const conferir = porNoBloco([], escolha.destino, { soConfere: true })
    if (conferir.motivo) return { entraram: 0, pulados: lista.length, motivo: conferir.motivo }

    const refs: RefDoRoteiro[] = []
    for (const m of vai) {
        if (m.tipo === "scripture") {
            const c = aCriar.find((x) => x.chave === chaveDe(m))
            if (c) refs.push({ id: c.id, type: "show", name: c.show.name || "" })
        } else refs.push(...refsDe([m]))
    }
    if (!refs.length) {
        marcados.update((l) => remover(l, [...sumidos]))
        newToast("Nada entrou no roteiro: os marcados não existem mais.")
        return { entraram: 0, pulados: lista.length }
    }

    if (aCriar.length) {
        history({
            id: "SHOWS",
            newData: {
                data: aCriar.map(({ id, show }) => ({ id, show })),
                semLimpar: true
            },
            location: { page: "show" }
        })
        for (const c of aCriar) gravarNoDisco(c.id)
    }
    const r = porNoBloco(refs, escolha.destino, { semAvisoDeEntrada: true })
    if (!r.entrou) return { entraram: 0, pulados: lista.length, motivo: r.motivo }

    // saem das marcações os que entraram e os que não existem mais
    const entraram = vai.filter((m) => m.tipo !== "scripture" || aCriar.some((c) => c.chave === chaveDe(m))).map(chaveDe)
    marcados.update((l) => remover(l, [...entraram, ...sumidos]))

    const pulados = lista.length - refs.length
    const onde = r.bloco ? `em “${r.bloco}”` : "no roteiro"
    newToast(pulados > 0 ? `${refs.length} ${refs.length === 1 ? "entrou" : "entraram"} ${onde} · ${pulados} não entraram` : `${refs.length} ${refs.length === 1 ? "item entrou" : "itens entraram"} ${onde}`)
    return { entraram: refs.length, pulados }
}

// ---------------------------------------------------------------- "Juntar fotos" (revisão M1)

/**
 * "Juntar N fotos" (marcações) e "Criar apresentação" do cartão de mídia no Preparar (gancho `juntarFotos`, menuClick). Antes a apresentação
 * entrava depois do último item clicado, ou no fim, calada (aliancaGaveta.juntarFotos, vigiado, fica sem chamador). Agora, com culto aberto,
 * o seletor pergunta o bloco ANTES de criar: cancelou = nada criado, as fotos continuam marcadas. Sem culto: só cria na biblioteca, como antes.
 * Entradas do histórico: SHOWS (criar) e UPDATE (no bloco): 2 Ctrl+Z, o 1º tira do roteiro.
 */
export async function juntarFotosNoBloco(dados?: any[]): Promise<{ id: string; noCulto: boolean } | null> {
    const usadas = dados ? dados : fotos(get(marcados)).map((m) => m.dado)
    if (usadas.length < 2) {
        newToast("Marque pelo menos 2 fotos para juntar.")
        return null
    }
    const comCulto = !motivoSemCulto()
    const escolha = comCulto
        ? await escolherBloco({
              subtitulo: `Apresentação com ${usadas.length} fotos`
          })
        : null
    if (comCulto && !escolha) return null
    if (escolha) {
        const conferir = porNoBloco([], escolha.destino, { soConfere: true })
        if (conferir.motivo) return null
    }
    const { id, show } = montarApresentacaoDeMidias(usadas, {
        automatico: false
    })
    history({
        id: "SHOWS",
        newData: { data: [{ id, show }], semLimpar: true },
        location: { page: "show" }
    })
    gravarNoDisco(id)
    marcados.update((l) =>
        remover(
            l,
            usadas.map((d) => chaveDe({ tipo: "media", chave: d.path || d.id } as Marcado))
        )
    )
    if (!escolha) {
        newToast(`“${show.name}” criada na biblioteca`)
        return { id, noCulto: false }
    }
    const r = porNoBloco([{ id, type: "show", name: show.name }], escolha.destino, { semAvisoDeEntrada: true })
    newToast(r.entrou ? `“${show.name}” entrou ${r.bloco ? `em “${r.bloco}”` : "no roteiro"}` : `“${show.name}” criada na biblioteca; não entrou no roteiro: ${r.motivo || "o roteiro mudou"}`)
    return { id, noCulto: r.entrou > 0 }
}

/** o gancho `juntarFotos` (menuClick, vigiado, chama síncrono e não usa a resposta): roda o de cima e devolve null na hora */
export function juntarFotosPeloGancho(dados?: any[]): { id: string; noCulto: boolean } | null {
    juntarFotosNoBloco(dados).catch((erro) => falhaAlta("juntar-fotos", erro))
    return null
}
