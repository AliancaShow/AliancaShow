import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, expect, it } from "vitest"

// Leva J (André 14/dez): o operador sempre escolhe o bloco. Nada entra no roteiro (project.shows) fora da porta única `porNoBloco`, a não ser
// pelos caminhos desta lista, cada um com o motivo. Revisão M1: a guarda antiga só procurava nomes de função e liberava arquivos inteiros
// (a porta viva `juntarFotos` passou no meio). Agora cada linha que grava `shows` é conferida: linha nova fora da lista REPROVA; entrada da lista
// que não acha mais a linha também reprova (a lista não envelhece).
//
// O que conta como "gravar no roteiro": `key: "shows"` (histórico do projeto), `.shows.push(`, `addToPos(…shows`, `remember: { project` (o
// "criar show e pôr no projeto" do FreeShow; também `remember: open ? { project`), `.shows = [` e `.shows.splice(`/`.shows.unshift(` (leva K, B5:
// regravar a lista à mão), e os caminhos velhos do "fim do roteiro" (porNoFimDoRoteiro, porShowNoFim, porNoCulto, posicaoDeEntradaNoCulto("fim"/"depois")).
// Leva K (B1/B5): o "criar show" com remember não põe mais no roteiro: historyHelpers.select só põe no SOLTAR (`replacePlaceholder`) e manda todo
// o resto ao gancho showNovoNoRoteiro (aliancaShowNovoNoBloco: fila, seletor sem marca). Não sobra nenhum PENDENTE.

const FRONT = join(__dirname, "..")
const PADROES = [/key: "shows"/, /\.shows\.push\(/, /addToPos\([^)]*shows/, /remember:[^{}]*\{ project/, /\.shows\s*=\s*\[/, /\.shows\.(splice|unshift)\(/, /\bporNoFimDoRoteiro\s*\(/, /\bporShowNoFim\s*\(/, /posicaoDeEntradaNoCulto\s*\(\s*"(fim|depois)"/, /\bporNoCulto\s*\(/]

type Liberado = { trecho: string; motivo: string }
const L = (trecho: string, motivo: string): Liberado => ({ trecho, motivo })
const REORDENA = "regrava a lista que já existe (mover, tirar, trocar): não põe item novo"
const BLOCO = "põe um BLOCO (seção) no lugar que o operador apontou, não um item"
const PEDE_BLOCO = "o select manda ao gancho showNovoNoRoteiro: fila, seletor sem marca; nunca põe sozinho"
const SO_O_SOLTAR = "só o soltar (replacePlaceholder): o lugar é o do soltar"
const SIRVO = "sincronização do Sirvo (já decidida): regrava a lista que o Sirvo montou"

const LIBERADOS: { [arquivo: string]: Liberado[] } = {
    "utils/aliancaPortaRoteiro.ts": [L('newData: { key: "shows", data: r.lista }', "a porta única (porNoBloco)"), L("export function porNoFimDoRoteiro(", "a definição: chamada, falha alto")],
    "utils/aliancaBiblioteca.ts": [L("export function porShowNoFim(", "a definição: falha alto"), L("const r = porNoFimDoRoteiro(", "dentro de porShowNoFim, que falha alto")],
    "utils/aliancaBibliotecaLogica.ts": [L('posicaoDeEntradaNoCulto("fim"', "conta pura sem chamador vivo (era do porShowNoFim)")],
    "utils/aliancaGaveta.ts": [L("export async function porNoCulto(", "vigiado, sem chamador (aliancaMarcadosNoBloco substitui)"), L('newData: { key: "shows", data: nova }, oldData: { id: projetoId }', "porNoCulto e juntarFotos antigos, vigiados e sem chamador (o gancho aponta para juntarFotosPeloGancho)")],
    "utils/aliancaColarRoteiro.ts": [L('newData: { key: "shows", data: nova }', "colar: o lugar é o do botão direito ou da seleção conferida pelo id (destinoDoColar)")],
    "utils/aliancaCultoAtual.ts": [L('newData: { key: "shows", data: nova }', "E4: o bloco vem do seletor (inserirNoBloco)")],
    "utils/aliancaTirados.ts": [L('newData: { key: "shows", data: nova }', 'o Desfazer da linha "removido": volta o item ao lugar de onde saiu')],
    "components/context/aliancaMenuRoteiro.ts": [L('newData: { key: "shows", index: pos }', BLOCO)],
    "components/context/aliancaMenusBiblioteca.ts": [L('newData: { key: "shows", data: nova }, oldData: { id: projetoId }', "TOPO vigiado: mover item/bloco do roteiro (" + REORDENA + ")"), L("const r = porShowNoFim(id)", 'TOPO vigiado: o antigo "＋ Adicionar ao roteiro", substituído pelo submenu (criarItensDoRoteiro); chamado, falha alto'), L("porNoFimDoRoteiro(refs)", "TOPO vigiado: idem, sem chamador vivo"), L('newData: { key: "shows", index: fim }', "TOPO vigiado: " + BLOCO)],
    "components/context/menuClick.ts": [L('newData: { data: show, remember: { project: get(activeProject) } }, location: { page: "show", id: "show" } })\n', PEDE_BLOCO + " (Criar apresentação no Mostrar; Criar show de tela/slides)"), L("newShow: () => history(", PEDE_BLOCO), L("newPrivateShow: () => history(", PEDE_BLOCO), L('newData: { key: "shows", index }, oldData: { id: projectId }', BLOCO)],
    "components/drawer/bible/scripture.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PEDE_BLOCO + " (Ctrl+N da Bíblia)")],
    "components/drawer/calendar/CreateCalendarShow.svelte": [L("remember: { project: $activeProject }", PEDE_BLOCO)],
    "components/drawer/pages/interactionSlides.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PEDE_BLOCO)],
    "components/drawer/pages/Shows.svelte": [L("remember: { project: $activeProject, index: selectedIndex }", PEDE_BLOCO + " (aba Shows antiga do FreeShow: Ctrl+clique no + Novo)")],
    "components/main/janelas/JanelaNovoShow.svelte": [L("remember: { project: $activeProject, index: indice }", PEDE_BLOCO + " (Criar show vazio)")],
    "components/main/popups/createShow/CreateShow.svelte": [L("remember: { project: $activeProject, index: selectedIndex }", PEDE_BLOCO)],
    "converters/canvaPresentation.ts": [L("remember: { project: options.projectId", PEDE_BLOCO + " (Canva)")],
    "converters/importHelpers.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PEDE_BLOCO + " (importar um show)")],
    "converters/txt.ts": [L("remember: open ? { project: get(activeProject), index: selectedIndex } : undefined", PEDE_BLOCO + " (letra colada); open:false (API create_show) não lembra o projeto")],
    "utils/aliancaSirvoMontar.ts": [L("p.shows = [...depois]", SIRVO), L("p.shows = [...lista]", SIRVO + " (desligar do Sirvo)")],
    "utils/aliancaSirvoDispensar.ts": [L("p.shows = [...p.shows]", SIRVO + " (tira a marca dos itens dispensados; mesma lista)")],
    "IPC/responsesMain.ts": [L("projectBase.shows = [...templateItems, ...pcoItems]", "projeto NOVO de provedor (Planning Center): monta o projeto que ainda não existe, com o modelo; não põe no roteiro de um culto aberto")],
    "components/show/project.ts": [L("a[currentProject].shows = [...a[currentProject].shows, ...items]", "clipboardToProject: código morto do FreeShow (sem chamador)")],
    "utils/aliancaRemote.ts": [L("a[projetoId].shows = [...(a[projetoId].shows || []), ref]", "envio da equipe pelo Remote entra solto em Fora do roteiro (decisão do André 15/dez)")],
    "converters/project.ts": [L('const project = { key: "shows", data: [...projectShows, ...newProjectItems] }', "importar projeto inteiro (arquivo)"), L('const project = { key: "shows", data: [...projectShows, data] }', "importar projeto (arquivo)"), L('newData: { key: "shows", index }', BLOCO)],
    "components/helpers/clipboard.ts": [L("data: projectItems.filter((_a, i) => !indexes.includes(i))", "apagar itens (" + REORDENA + ")"), L('remember: { project: id === "show" ? get(activeProject) : null }', "duplicar show: compara o id do show com o texto 'show': project é sempre null (só biblioteca)")],
    "components/helpers/drop.ts": [L('newData: { key: "shows", data }', "soltar arquivos de projeto: o lugar é o do soltar")],
    "components/helpers/dropActions.ts": [L('h.newData = { key: "shows", data: projectShows }', "ação solta no cabeçalho (só muda o data do cabeçalho)"), L("remember: { project: projectId, index, replacePlaceholder: isReplacing }", "soltar no roteiro: o lugar é o do soltar (decisão 5)"), L('h.newData = { key: "shows", data: [] }', "soltar no roteiro: o lugar é o do soltar (decisão 5)")],
    "components/helpers/historyActions.ts": [L('newData: { key: "shows", data: newShows }', REORDENA)],
    "components/helpers/historyHelpers.ts": [L("shows = addToPos(p[data.remember.project].shows", SO_O_SOLTAR), L("shows.push({ id })", SO_O_SOLTAR)],
    "components/inputs/ShowButton.svelte": [L('newData: { key: "shows", data: newShows }', "modelo de projeto (" + REORDENA + ")")],
    "components/main/AliancaFichaMusica.svelte": [L('newData: { key: "shows", data: nova }', "troca a música no mesmo lugar (" + REORDENA + ")")],
    "components/show/placeholder/ProjectShowPlaceholder.svelte": [L('newData: { key: "shows", data: newShows }', "troca o marcador pelo show no mesmo lugar")],
    "components/actions/apiHelper.ts": [L("a[data.projectId].shows.push(", "API remota do FreeShow (fora do operador)"), L('newData: { key: "shows", data: projectItems }', "API remota do FreeShow (fora do operador)")]
}

function arquivos(dir: string): string[] {
    const saida: string[] = []
    for (const nome of readdirSync(dir)) {
        const p = join(dir, nome)
        if (statSync(p).isDirectory()) saida.push(...arquivos(p))
        else if (/\.(svelte|ts)$/.test(nome) && !/\.test\.ts$/.test(nome)) saida.push(p)
    }
    return saida
}

describe("leva J: nada entra no roteiro fora da porta e da lista", () => {
    const achados: { rel: string; linha: number; texto: string }[] = []
    for (const p of arquivos(FRONT)) {
        const rel = relative(FRONT, p).split(sep).join("/")
        readFileSync(p, "utf8")
            .split(/\r?\n/)
            .forEach((l, i) => {
                if (/^\s*(\/\/|\*)/.test(l)) return
                if (PADROES.some((r) => r.test(l))) achados.push({ rel, linha: i + 1, texto: l + "\n" })
            })
    }
    it("toda linha que grava no roteiro está na lista, com motivo", () => {
        const fora = achados.filter((a) => !(LIBERADOS[a.rel] || []).some((x) => a.texto.includes(x.trecho))).map((a) => `${a.rel}:${a.linha}`)
        expect(fora).toEqual([])
    })
    it("toda entrada da lista ainda acha a linha dela (a lista não envelhece)", () => {
        const velhas: string[] = []
        for (const [rel, lista] of Object.entries(LIBERADOS)) for (const x of lista) if (!achados.some((a) => a.rel === rel && a.texto.includes(x.trecho))) velhas.push(`${rel}: ${x.trecho}`)
        expect(velhas).toEqual([])
    })
    it("a porta é a única do operador: as portas da leva J passam por porNoBloco", () => {
        for (const rel of ["utils/aliancaEscolherBloco.ts", "utils/aliancaMarcadosNoBloco.ts", "utils/aliancaVarias.ts", "utils/aliancaBibliaNoCulto.ts", "components/context/aliancaMenuRoteiro.ts", "utils/aliancaShowNovoNoBloco.ts"]) expect(readFileSync(join(FRONT, rel), "utf8"), rel).toMatch(/porNoBloco\(/)
    })
    it("leva K (B5): nenhuma entrada PENDENTE na lista", () => {
        const pendentes = Object.entries(LIBERADOS).flatMap(([rel, l]) => l.filter((x) => /PENDENTE/.test(x.motivo)).map((x) => `${rel}: ${x.trecho}`))
        expect(pendentes).toEqual([])
    })
    it("leva K (B5): o token replacePlaceholder (qualquer forma, inclusive abreviada) só em dropActions.ts e historyHelpers.ts", () => {
        // replacePlaceholders (plural, T.svelte do FreeShow: troca de {} no texto) é outra coisa
        const token = /replace_?(place_?holder(?!s)|placeh(?!older)|ph\b)/i
        const onde = arquivos(FRONT)
            .filter((p) => token.test(readFileSync(p, "utf8")))
            .map((p) => relative(FRONT, p).split(sep).join("/"))
            .sort()
        expect(onde).toEqual(["components/helpers/dropActions.ts", "components/helpers/historyHelpers.ts"])
    })
    it("leva K (B1): o select do show manda ao gancho na última linha e só põe no projeto no ramo do soltar", () => {
        const t = readFileSync(join(FRONT, "components/helpers/historyHelpers.ts"), "utf8").replace(/\r\n/g, "\n")
        const ini = t.indexOf("        select: (id: string, data: any, initializing: boolean) => {\n            // AliancaShow (leva K, B1)")
        expect(ini, "select do show").toBeGreaterThan(0)
        const fim = t.indexOf("\n        deselect:", ini)
        const corpo = t.slice(ini, fim)
        // o ramo do soltar: do `if (r && "replacePlaceholder" in r` até o fim do projects.update
        const soltarIni = corpo.indexOf('if (r && "replacePlaceholder" in r && r.project')
        expect(soltarIni, "ramo do soltar").toBeGreaterThan(0)
        const soltarFim = corpo.indexOf("\n            }\n", soltarIni)
        const foraDoSoltar = corpo.slice(0, soltarIni) + corpo.slice(soltarFim)
        expect(foraDoSoltar).not.toMatch(/\.shows\.push\(|addToPos\(/)
        expect(corpo.slice(soltarIni, soltarFim)).toMatch(/addToPos\(/)
        // a última linha do select é o gancho, só na criação, só sem o soltar
        const linhas = corpo.trimEnd().split("\n")
        const ultima = linhas[linhas.length - 2].trim()
        expect(linhas[linhas.length - 1].trim()).toBe("},")
        expect(ultima).toMatch(/^if \(initializing && r\?\.project && !\("replacePlaceholder" in r\)\) gancho\("showNovoNoRoteiro", /)
    })
})
