// AliancaShow (leva K): a regra do empate sigla x nome ("jo" = sigla de João e nome de Jó) mora aqui, sozinha, para o painel da Bíblia
// (aliancaBibliaLivrosLogica, que tambem a exporta) e o Ctrl+K (aliancaSpotlightLogica) lerem a MESMA chave sem import circular.

/**
 * PERGUNTA RESPONDIDA (André 15/dez): sigla curta e nome exato empatam ("jo" = sigla de João e nome de Jó). Uma chave so.
 * - "listarFora": painel e Ctrl+K como na leva J (sigla primeiro); de fora (celular, API) o empate vira lista e nada vai ao ar;
 * - "nomeFora": painel e Ctrl+K como na leva J; de fora o nome vem primeiro;
 * - "nomeSempre": o nome vem primeiro em todo lugar (a decisao).
 */
export type RegraDoEmpate = "listarFora" | "nomeFora" | "nomeSempre"
export const REGRA_DO_EMPATE: RegraDoEmpate = "nomeSempre"
