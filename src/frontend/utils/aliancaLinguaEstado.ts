// Leva K (segunda lingua): o estado em memoria. NAO e gravado: o app abre sempre com a lingua desligada (D1).
// Quem escreve no estilo das saidas e o aplicador do Visual (aliancaVisualAplicador.ts), que vigia `segundaLingua`.
import { derived, writable } from "svelte/store"
import type { CodigoLingua } from "./aliancaLinguaSaida"

/** a lingua ligada no projetor (uma por vez) ou null (desligada) */
export const segundaLingua = writable<CodigoLingua | null>(null)
/** a ultima usada: o texto da pilula desligada ("EN") */
export const ultimaLingua = writable<CodigoLingua>("en")
/** "Ver cobertura no roteiro (sem ligar)": selos e chips aparecem sem mexer no projetor */
export const verCobertura = writable(false)
/** a lingua cuja cobertura aparece (ligada, ou a ultima com "Ver cobertura"); null = nada aparece */
export const linguaDaCobertura = derived([segundaLingua, ultimaLingua, verCobertura], ([l, u, v]) => l || (v ? u : null))
/** o editor de alinhamento aberto: a musica e a lingua; null = fechado */
export const editorDaLingua = writable<{ showId: string; codigo: CodigoLingua } | null>(null)

/** leva 42: a fila "Buscar as letras que faltam": as musicas a completar e a posicao; null = sem fila */
export const filaDaLingua = writable<{ itens: { showId: string; nome: string }[]; i: number; codigo: CodigoLingua } | null>(null)

/** o filtro "Sem EN" / "Com EN" da biblioteca (so vale com a lingua ligada ou "Ver cobertura"); "" = sem filtro */
export type FiltroDeLingua = "" | "sem" | "com"
export const linguaNaBiblioteca = writable<FiltroDeLingua>("")
