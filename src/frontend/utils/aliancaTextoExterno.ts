// AliancaShow (revisao 27/nov, "aprovo segurança-sirvo"): a porta de entrada do texto que vem de FORA (Sirvo: letra, nome da musica,
// grupo, titulo). O FreeShow guarda o texto do slide como HTML (negrito e cor moram no proprio valor) e desenha com {@html}; o nome do
// grupo tambem. Texto de terceiro nunca pode chegar la cru: `<img onerror=...>` numa letra executaria na janela principal e no telao, e
// "{x}" viraria valor dinamico. Pura, sem dependencias, para o teste.

const CONTROLE = /[\u0000-\u001f\u007f]/g

/**
 * Texto que vai DENTRO de um slide (valor desenhado como HTML): & < > viram entidades (aparecem como o operador digitou) e { } viram
 * entidades numericas (aparecem como chaves, mas nao disparam valor dinamico).
 */
export function textoExternoParaSlide(t: string | null | undefined, max = 300): string {
    return String(t ?? "")
        .replace(CONTROLE, " ")
        .slice(0, max)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\{/g, "&#123;")
        .replace(/\}/g, "&#125;")
}

/**
 * Texto curto que vira NOME (musica, grupo, variavel do palco): sem HTML e sem chaves, trocados por sinais visualmente parecidos, porque
 * esses nomes aparecem tanto como texto puro quanto como HTML (e o da musica vira nome de arquivo).
 */
export function textoExternoSimples(t: string | null | undefined, max = 200): string {
    return String(t ?? "")
        .replace(CONTROLE, " ")
        .replace(/</g, "‹")
        .replace(/>/g, "›")
        .replace(/\{/g, "(")
        .replace(/\}/g, ")")
        .slice(0, max)
}
