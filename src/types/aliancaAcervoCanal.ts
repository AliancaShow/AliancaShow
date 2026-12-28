// AliancaShow (leva 46): o canal IPC do "guardar no acervo" (copia a midia do Sirvo ou dos Downloads para a pasta da categoria). Fora de
// Channels.ts/IPC/Main.ts de proposito, como aliancaPartesCanal.ts: o preload repassa qualquer canal. So tipos e constantes.
export const ALIANCA_ACERVO = "ALIANCA_ACERVO"

export type PedidoDoAcervo = { origem: string; pasta: string }
/** `reaproveitado`: o mesmo conteudo ja estava na pasta, nada foi copiado */
export type RespostaDoAcervo = { ok: true; caminho: string; reaproveitado: boolean } | { ok: false; erro: string }
