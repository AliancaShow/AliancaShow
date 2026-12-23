// Leva 44: a galeria de modelos e a gaveta de fotos sao UMA de cada, montadas uma vez (galeria em AliancaTela, gaveta em AliancaEditarCentro).
// Quem quer abrir chama estas funcoes; ninguem monta outra. So estado de tela: nada aqui escreve em `outputs`.
import { writable } from "svelte/store"

export type TipoDeModelo = "letra" | "biblia" | "listas"
/** saidaId: a tela cujo modelo se escolhe (Biblia, e Letra vinda de Configuracoes). showId: a musica que recebe o modelo da letra. */
export type PedidoDaGaleria = { tipo: TipoDeModelo; saidaId?: string; showId?: string; ancora?: HTMLElement | null }

export const galeria = writable<PedidoDaGaleria | null>(null)
export const abrirGaleria = (p: PedidoDaGaleria) => galeria.set(p)
export const fecharGaleria = () => galeria.set(null)

/** a biblioteca embaixo do Editar: fechada ate alguem pedir. E nela que se arruma a biblioteca (mover, renomear, apagar), que em Mostrar nao muda */
export const bibliotecaNoEditar = writable(false)

/** gaveta de fotos do Editar: "novos" = cria um slide por foto; "fundo" = usa no slide aberto */
export const gaveta = writable<{ modo: "novos" | "fundo" } | null>(null)
