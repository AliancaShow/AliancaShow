import { writable } from "svelte/store"
import { CHAVE_VISTA, gravarVista, lerVista, type VistaMostrar } from "./aliancaMostrarLogica"

// Leva F (F2): o tamanho dos slides e o modo de ver do Mostrar, guardados POR MAQUINA no armazenamento do app (localStorage, como
// aliancaBlocosEstado). Nunca em `special` (vai inteiro para a janela de saida) nem em `slidesOptions` (salvo e compartilhado).
// Janela principal so. Perfil novo = automatico e Grade.

function ler(): VistaMostrar {
    try {
        return lerVista(localStorage.getItem(CHAVE_VISTA))
    } catch {
        return lerVista(null)
    }
}

export const vistaMostrar = writable<VistaMostrar>(ler())

vistaMostrar.subscribe((v) => {
    try {
        localStorage.setItem(CHAVE_VISTA, gravarVista(v))
    } catch {
        // sem armazenamento: a escolha vale so ate fechar
    }
})
