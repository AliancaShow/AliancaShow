// AliancaShow (cabine 27/nov, "geral de codigo"): a logica pura do campo de cor da pele Luz (AliancaCampoCor). O campo segue o mesmo
// padrao dos outros campos do editor (rotulo em cima, valor embaixo); a paleta abre numa AliancaJanelinha.

/** o que o campo escreve ao lado da pastilha: "#FFFFFF", "#000000 · 50%", "Degradê" ou "Sem cor" */
export function descreverCor(valor: string | null | undefined): string {
    const v = (valor || "").trim()
    if (!v || v === "transparent") return "Sem cor"
    if (v.includes("gradient")) return "Degradê"
    if (v.startsWith("#")) {
        const hex = v.slice(1)
        if (hex.length === 8) return `#${hex.slice(0, 6).toUpperCase()} · ${Math.round((parseInt(hex.slice(6), 16) / 255) * 100)}%`
        return `#${(hex.length === 3 ? hex.replace(/(.)/g, "$1$1") : hex).toUpperCase()}`
    }
    const rgb = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i)
    if (rgb) {
        const hex =
            "#" +
            [rgb[1], rgb[2], rgb[3]]
                .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0"))
                .join("")
                .toUpperCase()
        if (rgb[4] === undefined) return hex
        const a = rgb[4].endsWith("%") ? Number(rgb[4].slice(0, -1)) / 100 : Number(rgb[4])
        return a >= 1 ? hex : `${hex} · ${Math.round(a * 100)}%`
    }
    return v
}
