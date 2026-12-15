import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, expect, it } from "vitest"

// Leva J (André 14/dez): o operador sempre escolhe o bloco. Nada entra no roteiro (project.shows) fora da porta única `porNoBloco`, a não ser
// pelos caminhos desta lista, cada um com o motivo. Revisão M1: a guarda antiga só procurava nomes de função e liberava arquivos inteiros
// (a porta viva `juntarFotos` passou no meio). Agora cada linha que grava `shows` é conferida: linha nova fora da lista REPROVA; entrada da lista
// que não acha mais a linha também reprova (a lista não envelhece).
//
// O que conta como "gravar no roteiro": `key: "shows"` (histórico do projeto), `.shows.push(`, `addToPos(…shows`, `remember: { project` (o
// "criar show e pôr no projeto" do FreeShow), e os caminhos velhos do "fim do roteiro" (porNoFimDoRoteiro, porShowNoFim, porNoCulto,
// posicaoDeEntradaNoCulto("fim"/"depois")).

const FRONT = join(__dirname, "..")
const PADROES = [/key: "shows"/, /\.shows\.push\(/, /addToPos\([^)]*shows/, /remember: \{ project/, /\bporNoFimDoRoteiro\s*\(/, /\bporShowNoFim\s*\(/, /posicaoDeEntradaNoCulto\s*\(\s*"(fim|depois)"/, /\bporNoCulto\s*\(/]

type Liberado = { trecho: string; motivo: string }
const L = (trecho: string, motivo: string): Liberado => ({ trecho, motivo })
const REORDENA = "regrava a lista que já existe (mover, tirar, trocar): não põe item novo"
const BLOCO = "põe um BLOCO (seção) no lugar que o operador apontou, não um item"
const PENDENTE = 'PENDENTE da leva J (arquivo vigiado/FreeShow): o "criar show" com remember entra no índice lembrado ou no fim; precisa de gancho em historyHelpers.select (aprovo)'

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
    "components/context/menuClick.ts": [L('newData: { data: show, remember: { project: get(activeProject) } }, location: { page: "show", id: "show" } })\n', PENDENTE + " (Criar apresentação no Mostrar; Criar show de tela/slides)"), L("newShow: () => history(", PENDENTE), L("newPrivateShow: () => history(", PENDENTE), L('newData: { key: "shows", index }, oldData: { id: projectId }', BLOCO)],
    "components/drawer/bible/scripture.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PENDENTE + " (Ctrl+N da Bíblia)")],
    "components/drawer/calendar/CreateCalendarShow.svelte": [L("remember: { project: $activeProject }", PENDENTE)],
    "components/drawer/pages/interactionSlides.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PENDENTE)],
    "components/drawer/pages/Shows.svelte": [L("remember: { project: $activeProject, index: selectedIndex }", PENDENTE + " (aba Shows antiga do FreeShow)")],
    "components/main/janelas/JanelaNovoShow.svelte": [L("remember: { project: $activeProject, index: indice }", PENDENTE + " (Criar show vazio)")],
    "components/main/popups/createShow/CreateShow.svelte": [L("remember: { project: $activeProject, index: selectedIndex }", PENDENTE)],
    "converters/canvaPresentation.ts": [L("remember: { project: options.projectId", PENDENTE + " (importar)")],
    "converters/importHelpers.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PENDENTE + " (importar)")],
    "converters/txt.ts": [L("remember: { project: get(activeProject), index: selectedIndex }", PENDENTE + " (letra colada)")],
    "converters/project.ts": [L('const project = { key: "shows", data: [...projectShows, ...newProjectItems] }', "importar projeto inteiro (arquivo)"), L('const project = { key: "shows", data: [...projectShows, data] }', "importar projeto (arquivo)"), L('newData: { key: "shows", index }', BLOCO)],
    "components/helpers/clipboard.ts": [L("data: projectItems.filter((_a, i) => !indexes.includes(i))", "apagar itens (" + REORDENA + ")"), L('remember: { project: id === "show" ? get(activeProject) : null }', PENDENTE + " (duplicar show fora do roteiro)")],
    "components/helpers/drop.ts": [L('newData: { key: "shows", data }', "soltar arquivos de projeto: o lugar é o do soltar")],
    "components/helpers/dropActions.ts": [L('h.newData = { key: "shows", data: projectShows }', "ação solta no cabeçalho (só muda o data do cabeçalho)"), L("remember: { project: projectId, index, replacePlaceholder: isReplacing }", "soltar no roteiro: o lugar é o do soltar (decisão 5)"), L('h.newData = { key: "shows", data: [] }', "soltar no roteiro: o lugar é o do soltar (decisão 5)")],
    "components/helpers/historyActions.ts": [L('newData: { key: "shows", data: newShows }', REORDENA)],
    "components/helpers/historyHelpers.ts": [L("shows = addToPos(p[data.remember.project].shows", PENDENTE + " (o destino de todo remember)"), L("shows.push({ id })", PENDENTE + " (o destino de todo remember)")],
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
        for (const rel of ["utils/aliancaEscolherBloco.ts", "utils/aliancaMarcadosNoBloco.ts", "utils/aliancaVarias.ts", "utils/aliancaBibliaNoCulto.ts", "components/context/aliancaMenuRoteiro.ts"]) expect(readFileSync(join(FRONT, rel), "utf8"), rel).toMatch(/porNoBloco\(/)
    })
})
