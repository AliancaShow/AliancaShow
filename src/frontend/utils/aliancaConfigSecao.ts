// Configuracoes (leva 44): cinco secoes no lugar das dez paginas. O tipo `SettingsTabs` (loja `settingsTab`) e do fecho da saida e nao muda:
// quem abre Configuracoes de fora continua escrevendo as chaves de antes (menu, popups, pilulas, busca) e aqui cada chave vira uma secao.
import { writable, type Writable } from "svelte/store"
import type { SettingsTabs } from "../../types/Tabs"

/** o pedaco pedido por quem abre de fora: "visual" (modelos de cada tela), "sirvo" e "remote" (dentro de Conexoes) */
export type SecaoDeConexao = "" | "sirvo" | "remote" | "visual"
export const configSecao: Writable<SecaoDeConexao> = writable("")

export type Secao = "telas" | "audio" | "conexoes" | "preferencias" | "sistema"
/** `aba` = a chave que a secao grava em settingsTab; `chaves` = as chaves antigas que moram nela (e as que um perfil pode esconder) */
export const SECOES: {
    id: Secao
    nome: string
    aba: SettingsTabs
    chaves: SettingsTabs[]
}[] = [
    {
        id: "telas",
        nome: "Telas",
        aba: "display_settings",
        chaves: ["display_settings", "styles"]
    },
    { id: "audio", nome: "Áudio", aba: "audio", chaves: ["audio"] },
    {
        id: "conexoes",
        nome: "Conexões",
        aba: "connection",
        chaves: ["connection"]
    },
    {
        id: "preferencias",
        nome: "Preferências",
        aba: "general",
        chaves: ["general", "theme"]
    },
    {
        id: "sistema",
        nome: "Backup e sistema",
        aba: "files",
        chaves: ["files", "profiles", "other"]
    }
]
export const secaoDaAba = (aba: SettingsTabs | string): Secao => SECOES.find((s) => (s.chaves as string[]).includes(aba))?.id || "preferencias"

type Acesso = { [chave: string]: string } | undefined
/** o perfil ativo esconde esta parte? */
export const chaveLiberada = (acesso: Acesso, chave: SettingsTabs): boolean => acesso?.[chave] !== "none"
/** as secoes que o perfil ativo ve: basta uma parte liberada ("theme" nao tem mais pagina e nao segura Preferencias aberta) */
export const secoesDoPerfil = (acesso: Acesso) => SECOES.filter((s) => s.chaves.some((c) => c !== "theme" && chaveLiberada(acesso, c)))

/** a linha achada pela busca (fica marcada por uns segundos) */
export const ajusteAchado: Writable<string> = writable("")
/** telas destravadas NESTA visita (o bloco Saida trava com a tela no ar); zera ao abrir a pagina */
export const telasDestravadas: Writable<{ [saida: string]: boolean }> = writable({})
/** Visual que esta sendo editado sem estar valendo ("" = edita o que vale) */
export const visualEmEdicao: Writable<string> = writable("")
