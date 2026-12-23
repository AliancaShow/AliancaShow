// Leva 42 (segunda lingua): encaixar a letra original SEM depender dos nomes das partes. As musicas importadas tem quase todo slide marcado
// "Verso" (74 das 75 de dez/2026), e o casamento por parte (aliancaLinguaAlinhar) deixa quase tudo vazio. Aqui os slides e as linhas do
// original sao duas filas na mesma ordem: programacao dinamica da a cada slide um trecho seguido de linhas (ou nada), pelo que os dois lados
// tem em comum: palavras que se correspondem, tamanho e numero de linhas. Slide repetido recebe a traducao da primeira vez. So a conta (puro).
import { alinhar, partesDosCartoes, secoesUnicas, vagas, type Cartao, type ResultadoDoAlinhamento, type SecaoOriginal } from "./aliancaLinguaAlinhar"

const cheio = (t: unknown) => typeof t === "string" && t.trim().length > 0
const palavras = (t: string): string[] =>
    String(t || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/['’]/g, "")
        .split(/[^a-z0-9]+/)
        .filter(Boolean)

/** radicais PT = radicais EN, do vocabulario do louvor. Casa pelo comeco da palavra; "=" no fim pede a palavra inteira */
const DICIONARIO = `deus=:god,gods,lord|senhor:lord|jesus,cristo:jesus,christ|espirito:spirit,ghost|pai=,aba=,abba:father,abba,dad|filho:son=,child,sons=|rei=,reis=,reina:king,reign
santo,santa,santidade:holy,saint,holiness|aleluia:hallelujah,alleluia|gloria,glorio:glor|louv,adora,exalt:prais,worship,ador,exalt,magnif|digno:worthy|graca:grac|misericord:merc|amor,amo=,ama=,amou,amar,amad:love
fiel,fidelidade:faithful|bom=,boa=,bondade:good,kind|cruz:cross,calvary|sangue:blood|morte,morr,morto:death,die,dead,grave|vida,viv:life,live,living,alive|ressusc,ressurr,ressurg:risen,rise,resurrect,rose=|tumulo,sepult:grave,tomb
ceu=,ceus=:heaven,sky,skies|terra:earth,land,ground|mar=,mares=,oceano:sea=,seas=,ocean|agua:water|rio=,rios=:river|fogo,cham:fire,flame|vento,sopr:wind,breath,breeze|luz,brilh:light,shin,bright|trevas,escur,sombra:dark,shadow|noite:night|dia=,dias=:day=,days=|manha:morning,dawn|sol=:sun=|estrela:star
coracao,coracoes:heart|alma:soul|mao=,maos=:hand|olho,olhar,olhos:eye|voz=:voice|nome=,nomes=:name|rosto,face=:face|bracos,abrac:arm=,arms,embrace|pes=:feet|joelho:knee|mente:mind
casa=,morada,lar=:home,house,dwell|mesa=:table|altar:altar|trono:throne|coroa:crown|porta:door,gate|caminho,estrada:way=,road,path|deserto:desert,wilderness|montanha,monte:mountain,hill|vale=,vales=:valley|rocha:rock|muralha,muro:wall|cadeia,corrente,grilh:chain|batalha,guerra,lut:battle,war=,fight|vitori,venc:victor,win=,won=,overc,triumph|inimig:enem|gigante:giant|campeao:champion|leao=:lion|cordeiro:lamb
livre,libert,liberdade:free|salv:sav,salvation,rescue|perd:forg,lost,lose|pecad,culpa:sin=,sins=,sinner,guilt,shame|vergonha:shame|cur=,cura,curad:heal|medo,temer,temor:fear,afraid|paz=:peace|alegr:joy,glad,rejoic|esper:hope,wait|fe=:faith|cre=,creio,crer,cremos:believ|verdad:truth,true|promess:promis|milagre:miracle|poder,podero:power,might|forca,forte:strength,strong|prova:proof,test
cant,cancao:sing,song,sang|grit,clam:shout,cry,call|danc:danc|ouv,escut:hear,listen|ver=,vejo,vi=,veja:see=,saw=,seen|fal,diz=,digo:speak,say,said,tell|corr:run=,runs=,running,chas|and=,andar,anda,caminhar:walk|segu:follow|vem=,vinde,venha,vir=,vindo:come,came|vai=,vou=,ir=,va=:go=,goes,going|volt:return,back,again|abr=,abre,abra,aberto,abert:open|enche,cheio,encher:fill,full|derram:pour|toc:touch|toma,receb,tom=:take,receive|dar=,da=,dou=,deu=,entreg,rend:give,gave,surrend,lay=|confi:trust|preciso,precis:need|quer:want,desire|sei=,conhec,saber:know,known|encontr,ach:find,found|busc,procur:seek,search,chas|quebr:break,broke|lev,ergu:lift,rais|car,desc:fall,fell,down|fica=,ficar,permanec:stay,remain,abide|sempre=,etern:forever,always,etern,ever=|nunca=,jamais=:never|nao=:not=,no=,dont,wont,cant|tudo=,todo=,todos=,toda=,todas=:all=,every,everything|nada=:nothing|novo=,nova=,novas=:new=|grande:great,big|lindo,lindi,bel:beautiful,lovely|maravilh,incrivel:wonder,amaz|presenca:presence|aqui=:here|agora=:now=|so=,somente,unico:only,one=,alone|mais=:more|mundo:world|nac:nation|povo:people|geracao:generation|familia:famil|filhos=:children|tempo:time,season|lugar:place|historia:story,histor|perto:near,close|profund:deep|sede=:thirst|pao=:bread|vinho:wine|oleo,uncao:oil,anoint|sonh:dream|tempestade:storm|chuv:rain|inverno:winter|flor:flower,bloom|amem=:amen=|benca,bencoa,abenc:bless|guard:keep|famil:famil|atras=,tras=:behind=|lado=:beside=|choro=,chor:weep,cry|manha=:morning|pecador:wretch,sinner|eu=,meu=,minha=,mim=:i=,my=,me=,mine=,im=,ill=|tu=,teu=,tua=,ti=,te=,voce,seu=,sua=:you,your,thy=,thee=,thou=|nos=,nosso,nossa:we=,us=,our=|quem=:who=,whos`
const FRACOS = new Set<number>()
type Regra = { inteira: boolean; radical: string; ideia: number }
const [PT, EN] = (() => {
    const pt: Regra[] = []
    const en: Regra[] = []
    const regra = (t: string, ideia: number): Regra => ({ inteira: t.endsWith("="), radical: t.replace("=", ""), ideia })
    DICIONARIO.split(/[|\n]/).forEach((par, ideia) => {
        const [a, b] = par.split(":")
        a.split(",").forEach((t) => pt.push(regra(t, ideia)))
        b.split(",").forEach((t) => en.push(regra(t, ideia)))
        // pronomes e "nao/tudo/ir/vir": estao em toda linha, valem pouco
        if (/^(eu|tu|nos|quem|nao|tudo|vai|vem|ver|so|mais)=/.test(par)) FRACOS.add(ideia)
    })
    return [pt, en]
})()
const ideias = (lista: string[], regras: Regra[]): Set<number> => {
    const r = new Set<number>()
    for (const p of lista) for (const g of regras) if (g.inteira ? p === g.radical : p.startsWith(g.radical)) r.add(g.ideia)
    return r
}

type Lado = { ideias: Set<number>; letras: number; soltas: Set<string> }
const lado = (linhas: string[], regras: Regra[]): Lado => {
    const p = linhas.flatMap(palavras)
    return { ideias: ideias(p, regras), letras: p.join("").length, soltas: new Set(p.filter((x) => x.length > 3)) }
}
const peso = (i: number) => (FRACOS.has(i) ? 0.35 : 1.6)
/** o quanto o slide e o trecho parecem ser a mesma coisa */
function parecenca(a: Lado, b: Lado): number {
    let comum = 0
    let total = 0
    for (const i of a.ideias) ((total += peso(i)), b.ideias.has(i) && (comum += peso(i)))
    for (const i of b.ideias) if (!a.ideias.has(i)) total += peso(i)
    // nome proprio ou palavra igual nas duas linguas (hosana, Abraao nao; "Jireh", "Yeshua" sim)
    for (const s of a.soltas) if (b.soltas.has(s)) ((comum += 1.6), (total += 1.6))
    const tamanho = Math.abs(Math.log((b.letras + 6) / (a.letras * 0.95 + 6)))
    return comum + (total ? (2 * comum) / total : 0) - 0.25 * (total - comum) - 1.6 * tamanho
}

const MAX_PEDACOS = 8
const PARTE_LINHA = -0.6
/** "oh, oh-oh" e linhas inteiras entre parenteses (segunda voz): nao sao a letra do slide */
const soVoz = (t: string) => /^\s*\(.*\)\s*$/.test(t) || palavras(t).every((p) => /^(o+h*|a+h*|e+h*|h?e+y+|ye+a+h*|wh?oa+h*|na|la|uh+|mm+)$/.test(p))
/** a linha em pedacos nas virgulas (2+ palavras de cada lado): a linha longa em ingles as vezes cobre dois slides curtos */
function pedacosDaLinha(t: string): string[] {
    const r: string[] = []
    for (const p of t.split(/(?<=[,;])\s+/)) {
        const ultimo = r[r.length - 1]
        if (ultimo !== undefined && (palavras(ultimo).length < 2 || palavras(p).length < 2)) r[r.length - 1] = `${ultimo} ${p}`
        else r.push(p)
    }
    return r
}
const PULA_SLIDE = -1
const PULA_LINHA = -0.45
const ATRAVESSA = -1.2
/** nota minima para o palpite aparecer: na ordem da musica e fora dela */
const CERTO = -0.3
const CERTO_FORA = 3

/** a sugestao pela ordem. Nada rotulado: vale para a musica inteira em "Verso" */
export function alinharPorSequencia(cartoesBase: Cartao[], secoes: SecaoOriginal[]): ResultadoDoAlinhamento {
    const cartoes: Cartao[] = cartoesBase.map((c) => ({ ...c, pt: [...c.pt], trad: Array(vagas(c)).fill(""), maquina: Array(vagas(c)).fill(false), bloco: false }))
    const unicas = secoesUnicas(secoes)
    let numero = 0
    const linhas = unicas.flatMap((s) => secoes[s].linhas.filter((t) => !soVoz(t)).flatMap((t) => (numero++, pedacosDaLinha(t).map((texto) => ({ texto, secao: s, linha: numero })))))
    /** os pedacos seguidos da mesma linha voltam a ser uma linha */
    const juntar = (parte: typeof linhas): string[] => {
        const r: string[] = []
        parte.forEach((p, y) => (y && p.linha === parte[y - 1].linha ? (r[r.length - 1] += ` ${p.texto}`) : r.push(p.texto)))
        return r
    }
    // slide repetido (o refrao que volta como slides novos) entra uma vez so
    const chave = (c: Cartao) => palavras(c.pt.join(" ")).join(" ")
    const primeiro = new Map<string, number>()
    cartoes.forEach((c, i) => vagas(c) && !primeiro.has(chave(c)) && primeiro.set(chave(c), i))
    const fila = [...primeiro.values()]
    const n = fila.length
    const m = linhas.length
    const ladoPT = fila.map((i) => lado(cartoes[i].pt, PT))
    const nota: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(-Infinity))
    const passo: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(-1)) // k linhas neste slide; 0 = slide sem nada; -1 = linha pulada
    nota[0] = nota[0].map((_, j) => j * PULA_LINHA)
    // trecho [j-k, j): so depende das linhas
    const trechos = Array.from({ length: m + 1 }, (_, j) =>
        Array.from({ length: Math.min(MAX_PEDACOS, j) }, (_v, x) => {
            const parte = linhas.slice(j - x - 1, j)
            const partidas = Number(linhas[j - x - 2]?.linha === parte[0].linha) + Number(linhas[j]?.linha === parte[x].linha)
            return {
                lado: lado(
                    parte.map((l) => l.texto),
                    EN
                ),
                linhas: juntar(parte).length,
                custo: parte.filter((l, y) => y && l.secao !== parte[y - 1].secao).length * ATRAVESSA + (partidas * PARTE_LINHA) / 2
            }
        })
    )
    for (let i = 1; i <= n; i++) {
        const v = vagas(cartoes[fila[i - 1]])
        for (let j = 0; j <= m; j++) {
            let melhor = nota[i - 1][j] + PULA_SLIDE
            let qual = 0
            if (j && nota[i][j - 1] + PULA_LINHA > melhor) ((melhor = nota[i][j - 1] + PULA_LINHA), (qual = -1))
            trechos[j].forEach((t, x) => {
                const k = x + 1
                const p = nota[i - 1][j - k] + parecenca(ladoPT[i - 1], t.lado) + t.custo + (t.linhas === v ? 0.5 : 0)
                if (p > melhor) ((melhor = p), (qual = k))
            })
            nota[i][j] = melhor
            passo[i][j] = qual
        }
    }
    // leva 43 (André, 22/dez): o que nao parece ser a mesma coisa fica VAZIO (preencher e mais facil que achar e tirar o errado)
    const pos = new Map<number, [number, number]>()
    for (let i = n, j = m; i > 0; ) {
        const k = passo[i][j]
        if (k === -1) {
            j--
            continue
        }
        if (k > 0 && parecenca(ladoPT[i - 1], trechos[j][k - 1].lado) >= CERTO) pos.set(i - 1, [j - k, j])
        i--
        j -= k
    }
    // o que ficou vazio procura a letra inteira (a versao em portugues as vezes volta a um trecho fora da ordem), so com muita certeza
    fila.forEach((_c, i) => {
        if (pos.has(i)) return
        let melhor = CERTO_FORA
        trechos.forEach((lista, j) =>
            lista.forEach((t, x) => {
                const p = parecenca(ladoPT[i], t.lado) + t.custo
                if (p > melhor) ((melhor = p), pos.set(i, [j - x - 1, j]))
            })
        )
    })
    const usadas = new Set<number>()
    const secaoDo = new Map<string, number>()
    const textoDo = new Map<string, string[]>()
    for (const [i, [de, ate]] of pos) {
        const c = chave(cartoes[fila[i]])
        const parte = linhas.slice(de, ate)
        textoDo.set(c, juntar(parte))
        secaoDo.set(c, parte[0].secao)
        parte.forEach((l) => usadas.add(l.secao))
    }
    for (const c of cartoes) {
        const t = textoDo.get(chave(c))
        if (!t || !vagas(c)) continue
        c.trad = [...t]
        c.bloco = t.length > vagas(c)
        while (c.trad.length < vagas(c)) c.trad.push("")
        c.maquina = c.trad.map(() => false)
    }
    const pares = partesDosCartoes(cartoes).map((p) => ({ pai: p.pai, secao: p.cartoes.map((i) => secaoDo.get(chave(cartoes[i]))).find((s) => s !== undefined) ?? null }))
    // o refrao que volta so com uma segunda voz a mais nao e sobra: toda a letra dele ja entrou
    const entrou = new Set([...usadas].flatMap((x) => secoes[x].linhas.map((t) => palavras(t).join(" "))))
    return { cartoes, pares, sobrando: unicas.filter((x) => !usadas.has(x) && !secoes[x].linhas.every((t) => soVoz(t) || entrou.has(palavras(t).join(" ")))) }
}

export const slidesCheios = (cartoes: Cartao[]): number => cartoes.filter((c) => c.trad.some(cheio)).length

/** a sugestao do editor: pelas partes quando elas dao conta da musica; senao pela ordem (a que preencher mais slides) */
export function sugerir(cartoes: Cartao[], secoes: SecaoOriginal[]): ResultadoDoAlinhamento & { pelaOrdem: boolean } {
    const partes = alinhar(cartoes, secoes)
    const total = cartoes.filter((c) => vagas(c)).length
    if (slidesCheios(partes.cartoes) >= total * 0.8) return { ...partes, pelaOrdem: false }
    const ordem = alinharPorSequencia(cartoes, secoes)
    return slidesCheios(ordem.cartoes) > slidesCheios(partes.cartoes) ? { ...ordem, pelaOrdem: true } : { ...partes, pelaOrdem: false }
}
